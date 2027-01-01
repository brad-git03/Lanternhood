import type { DurableObjectNamespace, DurableObjectState, WebSocket as ServerSocket } from '@cloudflare/workers-types';
import {
  clearDuelInput, createDuelMatch, duelFrame, duelInput, DUEL_KILLS, DUEL_RECONNECT_MS, DUEL_SIDES, DUEL_THEMES,
  DUEL_TIMERS, stepDuelMatch, validateDuelBuild, type DuelBuild, type DuelEntrant, type DuelInput, type DuelMatch,
  type DuelSettings, type DuelSide,
} from '../sim/duel';
import { BOSS_ARENA_SIZE } from '../sim/bossRaidArena';
import { MAX_ACTIVE_SKILL_SLOTS } from '../sim/progression';
import { STEP_MS, type EncounterEvent } from '../sim/encounter';
import { DUEL_API, DUEL_CODE, type DuelListing, type DuelLobby, type DuelServerMessage } from './duelProtocol';

declare const WebSocketPair: new () => { 0: ServerSocket; 1: ServerSocket };

interface Env {
  DUEL_ROOMS: DurableObjectNamespace;
  DUEL_DIRECTORY: DurableObjectNamespace;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const DIRECTORY_URL = 'https://duel.internal/rooms';
const ROOM_TTL_MS = 90_000;
const HEARTBEAT_LIMIT_MS = 9000;
const LOADING_HEARTBEAT_MS = 45_000;
const MATCH_FRAME_MS = 50;
const LOBBY_SEAT_GRACE_MS = 20_000;
const FINISHED_ROOM_MS = 90_000;
const HANDSHAKE_MS = 8000;
const MAX_MESSAGE = 4096;

type DirectoryItem = DuelListing & { expires: number };

export class DuelDirectory {
  constructor(private readonly state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const code = new URL(request.url).pathname.split('/').at(-1)!;
    if (request.method === 'DELETE') {
      await this.state.storage.delete(code);
      return new Response(null, { status: 204 });
    }
    if (request.method === 'PUT') {
      await this.state.storage.put(code, { ...await request.json() as DuelListing, expires: Date.now() + ROOM_TTL_MS });
      return new Response(null, { status: 204 });
    }
    const now = Date.now();
    const entries = [...(await this.state.storage.list<DirectoryItem>()).values()];
    const expired = entries.filter((entry) => entry.expires <= now).map((entry) => entry.code);
    for (let start = 0; start < expired.length; start += 100) await this.state.storage.delete(expired.slice(start, start + 100));
    return Response.json(entries.filter((entry) => entry.expires > now).slice(0, 100)
      .map(({ code, host, settings }) => ({ code, host, settings })), { headers: { 'Cache-Control': 'no-store' } });
  }
}

interface Peer {
  socket: ServerSocket;
  opened: number;
  lastSeen: number;
  lastMove: number;
  rateStart: number;
  messages: number;
  canCreate: boolean;
  ip: string;
  side?: DuelSide;
}

interface Seat {
  name: string;
  token: string;
  peer?: Peer;
  disconnectedAt?: number;
  build?: DuelBuild;
  loading?: boolean;
  waitsForArena?: boolean;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid duel request.');
  return value as Record<string, unknown>;
}

function playerName(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Enter a display name.');
  const name = value.trim();
  if (!name || [...name].length > 24 || /[\p{Cc}\p{Cf}]/u.test(name)) throw new Error('Enter a display name with 1–24 characters.');
  return name;
}

function roomSettings(value: unknown): DuelSettings {
  const { visibility, theme, target, seconds } = object(value);
  if ((visibility !== 'public' && visibility !== 'private') || typeof theme !== 'string' || !Object.hasOwn(DUEL_THEMES, theme)
      || !DUEL_KILLS.some((limit) => limit === target) || !DUEL_TIMERS.some((limit) => limit === seconds)) {
    throw new Error('Choose valid room settings.');
  }
  return { visibility, theme, target, seconds } as DuelSettings;
}

async function digestPassword(salt: string, password: string): Promise<Uint8Array> {
  const data = new TextEncoder().encode(password);
  const key = await crypto.subtle.importKey('raw', data, 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000,
  }, key, 256));
}

function equalDigests(first: Uint8Array, second: Uint8Array): boolean {
  let mismatch = 0;
  for (let i = 0; i < first.length; i++) mismatch |= first[i] ^ second[i];
  return mismatch === 0;
}

function parseInput(raw: unknown): DuelInput {
  const input = object(raw);
  if (input.type === 'move') {
    const { x, y } = object(input.vector);
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)
        || Math.abs(x) > 1 || Math.abs(y) > 1) throw new Error('Invalid movement.');
    return { type: 'move', vector: { x, y } };
  }
  let point: { gx: number; gy: number } | undefined;
  if (input.point !== undefined) {
    const { gx, gy } = object(input.point);
    if (typeof gx !== 'number' || typeof gy !== 'number' || !(gx >= 0 && gx < BOSS_ARENA_SIZE && gy >= 0 && gy < BOSS_ARENA_SIZE)) {
      throw new Error('Aim within the arena.');
    }
    point = { gx, gy };
  }
  if (input.type === 'walk' && point) return { type: 'walk', point };
  if (input.type === 'attack' || input.type === 'dash') return { type: input.type, point };
  if (input.type === 'skill' && typeof input.slot === 'number' && Number.isInteger(input.slot)
      && input.slot >= 0 && input.slot < MAX_ACTIVE_SKILL_SLOTS) return { type: 'skill', slot: input.slot, point };
  throw new Error('Invalid duel input.');
}

export class DuelRoom {
  private readonly seats: [Seat | null, Seat | null] = [null, null];
  private readonly peers = new Set<Peer>();
  private readonly attempts = new Map<string, { count: number; at: number }>();
  private settings?: DuelSettings;
  private code = '';
  private salt = '';
  private password?: Uint8Array;
  private match?: DuelMatch;
  private closed = false;
  private pauseUntil: number | null = null;
  private arenaWaitUntil = 0;
  private readonly waitingForArena = new Set<DuelSide>();
  private timer?: ReturnType<typeof setInterval>;
  private stepAt = 0;
  private nextFrame = 0;
  private nextPresence = 0;
  private finishedAt?: number;
  private frameEvents: EncounterEvent[] = [];

  constructor(_state: DurableObjectState, private readonly env: Env) {}

  fetch(request: Request): Response {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('WebSocket required.', { status: 426 });
    if (this.peers.size >= 12) return new Response('Room is busy.', { status: 429 });
    const url = new URL(request.url);
    this.code = url.pathname.split('/').at(-1)!;
    const { 0: client, 1: server } = new WebSocketPair();
    const now = Date.now();
    const peer: Peer = {
      socket: server, opened: now, lastSeen: now, lastMove: now, rateStart: now, messages: 0,
      canCreate: url.pathname.startsWith('/new/'), ip: request.headers.get('CF-Connecting-IP') ?? 'local',
    };
    this.peers.add(peer);
    server.accept();
    server.addEventListener('message', (event) => { void this.receive(peer, event.data); });
    server.addEventListener('close', () => this.detach(peer));
    server.addEventListener('error', () => this.detach(peer));
    this.startTimer();
    return new Response(null, { status: 101, webSocket: client } as ResponseInit);
  }

  private send(peer: Peer, message: DuelServerMessage): void {
    try {
      if (peer.socket.readyState === 1) peer.socket.send(JSON.stringify(message));
    } catch { peer.socket.close(1011, 'Connection lost'); }
  }

  private broadcast(message: DuelServerMessage): void {
    for (const seat of this.seats) if (seat?.peer) this.send(seat.peer, message);
  }

  private lobby(): DuelLobby {
    const seat = (index: DuelSide) => {
      const entry = this.seats[index];
      return entry && { name: entry.name, ready: Boolean(entry.build), loading: entry.loading, online: Boolean(entry.peer) };
    };
    return { code: this.code, settings: this.settings!, seats: [seat(0), seat(1)] };
  }

  private presence(): void {
    this.nextPresence = Date.now() + ROOM_TTL_MS / 2;
    const host = this.seats[0];
    const available = !this.closed && !this.match && this.settings?.visibility === 'public' && host?.peer && !this.seats[1];
    const directory = this.env.DUEL_DIRECTORY.get(this.env.DUEL_DIRECTORY.idFromName('public-rooms'));
    const uri = `${DIRECTORY_URL}/${this.code}`;
    const update = available
      ? directory.fetch(uri, { method: 'PUT', body: JSON.stringify({ code: this.code, host: host.name, settings: this.settings }) })
      : directory.fetch(uri, { method: 'DELETE' });
    void update.catch(() => { this.nextPresence = Date.now() + 5000; });
  }

  private closeRoom(message: string): void {
    this.closed = true;
    this.presence();
    for (const peer of [...this.peers]) {
      this.send(peer, { type: 'closed', message });
      peer.socket.close(1000, 'Room closed');
    }
    this.seats.fill(null);
    this.peers.clear();
    this.stopTimer();
  }

  private attach(peer: Peer, side: DuelSide, seat: Seat): void {
    const previous = seat.peer;
    peer.side = side;
    seat.peer = peer;
    seat.disconnectedAt = undefined;
    this.seats[side] = seat;
    if (previous && previous !== peer) {
      this.peers.delete(previous);
      previous.socket.close(4001, 'Session replaced');
    }
    this.send(peer, { type: 'welcome', side, token: seat.token, lobby: this.lobby() });
    this.broadcast({ type: 'lobby', lobby: this.lobby() });
    if (this.match) {
      if (this.seats.every((entry) => entry?.peer)) {
        this.pauseUntil = null;
        this.stepAt = performance.now();
      }
      this.send(peer, { type: 'match', seed: this.match.mapSeed, entrants: [...this.match.entrants] });
      this.send(peer, { type: 'frame', frame: { ...duelFrame(this.match, this.pauseUntil, []), waitingForArena: this.waitingForArena.size > 0 } });
    } else {
      this.presence();
    }
  }

  private async enter(peer: Peer, message: Record<string, unknown>): Promise<void> {
    if (this.closed) throw new Error('That room has closed.');
    if (message.type === 'resume') {
      const side = DUEL_SIDES.find((index) => this.seats[index]?.token === message.token);
      const seat = side === undefined ? null : this.seats[side];
      if (side === undefined || !seat || (!this.match && seat.disconnectedAt !== undefined
          && Date.now() - seat.disconnectedAt >= LOBBY_SEAT_GRACE_MS)) {
        throw new Error('Your room session has expired.');
      }
      this.expireReconnect(Date.now());
      if (!this.peers.has(peer)) return;
      this.attach(peer, side, seat);
      return;
    }
    if (message.type === 'create' && peer.canCreate && !this.settings) {
      const settings = roomSettings(message.settings);
      const name = playerName(message.name);
      if (settings.visibility === 'private') {
        if (typeof message.password !== 'string' || !message.password.trim() || message.password.length > 64) {
          throw new Error('Choose a room password with 1–64 characters.');
        }
        this.salt = crypto.randomUUID();
        this.password = await digestPassword(this.salt, message.password);
      }
      if (!this.peers.has(peer) || peer.side !== undefined || this.settings) return;
      this.settings = settings;
      this.attach(peer, 0, { name, token: crypto.randomUUID() });
      return;
    }
    if (message.type !== 'join' || !this.settings || !this.seats[0]?.peer) throw new Error('Room not found.');
    if (this.match || this.seats[1]) throw new Error('This room is full or the duel has started.');
    const name = playerName(message.name);
    if (this.password) {
      const now = Date.now();
      const recent = this.attempts.get(peer.ip);
      const attempt = recent && now - recent.at < 60_000 ? recent : { count: 0, at: now };
      this.attempts.set(peer.ip, attempt);
      if (++attempt.count > 8) throw new Error('Too many password attempts. Try again in a minute.');
      if (typeof message.password !== 'string' || !message.password || message.password.length > 64
          || !equalDigests(this.password, await digestPassword(this.salt, message.password))) throw new Error('Incorrect room password.');
    }
    if (this.closed || !this.peers.has(peer) || !this.seats[0]?.peer || this.seats[1] || this.match) {
      throw new Error('This room is no longer available.');
    }
    this.attach(peer, 1, { name, token: crypto.randomUUID() });
  }

  private async receive(peer: Peer, body: unknown): Promise<void> {
    if (!this.peers.has(peer)) return;
    const now = Date.now();
    if (now - peer.rateStart >= 1000) {
      peer.rateStart = now;
      peer.messages = 0;
    }
    if (++peer.messages > 75 || typeof body !== 'string' || body.length > MAX_MESSAGE) {
      this.detach(peer);
      peer.socket.close(1008, 'Input limit exceeded');
      return;
    }
    peer.lastSeen = now;
    try {
      const message = object(JSON.parse(body));
      const side = peer.side;
      if (side === undefined) {
        if (peer.messages > 1) throw new Error('Open a new connection to try again.');
        await this.enter(peer, message);
        return;
      }
      const seat = this.seats[side];
      if (!seat || seat.peer !== peer) return;
      switch (message.type) {
        case 'ping': return;
        case 'leave':
          if (this.match && !this.match.result) {
            this.match.result = { winner: side === 0 ? 1 : 0, reason: 'forfeit' };
            this.pauseUntil = null;
            this.publishFrame();
          }
          this.detach(peer, true);
          peer.socket.close(1000, 'Left room');
          return;
        case 'input': {
          if (!this.match || this.pauseUntil !== null) return;
          const input = parseInput(message.input);
          if (input.type === 'move') peer.lastMove = now;
          duelInput(this.match, side, input);
          return;
        }
        case 'loaded':
          if (this.waitingForArena.delete(side) && !this.waitingForArena.size) {
            this.stepAt = performance.now();
            this.publishFrame();
          }
          return;
        case 'loading':
          if (!this.match && !seat.build && typeof message.active === 'boolean' && Boolean(seat.loading) !== message.active) {
            seat.loading = message.active;
            if (message.active) seat.waitsForArena = true;
            this.broadcast({ type: 'lobby', lobby: this.lobby() });
          }
          return;
        case 'ready':
        case 'unready':
          if (this.match) return;
          seat.build = message.type === 'ready' ? validateDuelBuild(message.build) : undefined;
          seat.loading = false;
          this.broadcast({ type: 'lobby', lobby: this.lobby() });
          return;
        case 'start': {
          if (this.match) return;
          const [host, guest] = this.seats;
          if (side !== 0 || !host?.build || !guest?.build || !guest.peer) throw new Error('Both fighters must be ready.');
          const seed = crypto.getRandomValues(new Uint32Array(1))[0];
          const entrants: [DuelEntrant, DuelEntrant] = [{ name: host.name, build: host.build }, { name: guest.name, build: guest.build }];
          this.match = createDuelMatch(this.settings!, entrants, seed);
          for (const index of DUEL_SIDES) if (this.seats[index]?.waitsForArena) this.waitingForArena.add(index);
          this.arenaWaitUntil = Date.now() + 55_000;
          this.stepAt = performance.now();
          this.presence();
          this.broadcast({ type: 'match', entrants, seed });
          this.publishFrame();
          return;
        }
        default: throw new Error('Invalid duel request.');
      }
    } catch (error) {
      this.send(peer, { type: 'error', message: error instanceof Error ? error.message : 'Duel request failed.' });
      if (peer.side === undefined) peer.socket.close(1008, 'Room request failed');
    }
  }

  private detach(peer: Peer, left = false): void {
    this.peers.delete(peer);
    const side = peer.side;
    if (side === undefined || this.seats[side]?.peer !== peer) return;
    const seat = this.seats[side]!;
    seat.peer = undefined;
    seat.disconnectedAt = Date.now();
    if (this.match && !this.match.result) {
      for (const index of DUEL_SIDES) clearDuelInput(this.match, index);
      this.pauseUntil ??= Date.now() + DUEL_RECONNECT_MS;
      this.publishFrame();
    } else if (!this.match) {
      seat.build = undefined;
      seat.loading = false;
      if (left && side === 0) {
        this.closeRoom('The host closed the room.');
        return;
      }
      if (left) this.seats[side] = null;
      this.broadcast({ type: 'lobby', lobby: this.lobby() });
      this.presence();
    }
  }

  private startTimer(): void {
    this.timer ??= setInterval(() => this.tick(), 16);
  }

  private stopTimer(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private publishFrame(): void {
    if (!this.match) return;
    this.nextFrame = Date.now() + MATCH_FRAME_MS;
    this.broadcast({ type: 'frame', frame: { ...duelFrame(this.match, this.pauseUntil, this.frameEvents.splice(0)), waitingForArena: this.waitingForArena.size > 0 } });
  }

  private expireReconnect(now: number): void {
    if (!this.match || this.match.result || this.pauseUntil === null || now < this.pauseUntil) return;
    const winner = DUEL_SIDES.find((side) => this.seats[side]?.peer) ?? null;
    this.match.result = { winner, reason: winner === null ? 'abandoned' : 'forfeit' };
    this.pauseUntil = null;
    this.publishFrame();
  }

  private tick(): void {
    const now = Date.now();
    for (const peer of this.peers) {
      const loading = peer.side !== undefined && (this.seats[peer.side]?.loading || this.waitingForArena.has(peer.side));
      if (now - peer.lastSeen >= (loading ? LOADING_HEARTBEAT_MS : HEARTBEAT_LIMIT_MS)
          || (peer.side === undefined && now - peer.opened >= HANDSHAKE_MS)) {
        this.detach(peer);
        peer.socket.close(4000, 'Connection timed out');
      }
    }
    for (const [ip, attempt] of this.attempts) if (now - attempt.at >= 60_000) this.attempts.delete(ip);
    if (!this.match) {
      for (const side of DUEL_SIDES) {
        const disconnectedAt = this.seats[side]?.disconnectedAt;
        if (disconnectedAt !== undefined && now - disconnectedAt >= LOBBY_SEAT_GRACE_MS) {
          if (side === 0) return this.closeRoom('The host disconnected.');
          this.seats[side] = null;
          this.broadcast({ type: 'lobby', lobby: this.lobby() });
          this.presence();
        }
      }
      if (this.seats[0]?.peer && !this.seats[1] && this.settings?.visibility === 'public' && now >= this.nextPresence) this.presence();
      if (!this.peers.size && !this.seats[0]) this.stopTimer();
      return;
    }
    this.expireReconnect(now);
    if (this.match.result) {
      this.finishedAt ??= now;
      if (now - this.finishedAt >= FINISHED_ROOM_MS) this.closeRoom('The duel has ended.');
      return;
    }
    if (this.waitingForArena.size && now >= this.arenaWaitUntil && this.pauseUntil === null) {
      return this.closeRoom('The arena could not finish loading. Create or join a room to retry.');
    }
    if (!this.waitingForArena.size && this.pauseUntil === null) {
      const stepNow = performance.now();
      this.stepAt = Math.max(this.stepAt, stepNow - 250);
      for (const side of DUEL_SIDES) {
        const peer = this.seats[side]?.peer;
        const fighter = this.match.round.fighters[side].actor;
        if (peer && now - peer.lastMove > 650) this.match.round.controls.get(fighter.id)!.movement = { x: 0, y: 0 };
      }
      while (stepNow - this.stepAt >= STEP_MS && !this.match.result) {
        this.stepAt += STEP_MS;
        const round = this.match.round;
        stepDuelMatch(this.match);
        if (round !== this.match.round) this.frameEvents = [];
        else this.frameEvents.push(...round.encounter.events.splice(0));
      }
    }
    if (now >= this.nextFrame || this.match.result) this.publishFrame();
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === `${DUEL_API}/rooms` && request.method === 'GET') {
      const directory = env.DUEL_DIRECTORY.get(env.DUEL_DIRECTORY.idFromName('public-rooms'));
      const response = await directory.fetch(DIRECTORY_URL);
      const origin = request.headers.get('Origin');
      const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      if (origin && ['https://localhost', 'http://localhost', 'capacitor://localhost', 'app://lanternhood', 'null'].includes(origin)) {
        headers.set('Access-Control-Allow-Origin', origin);
        headers.set('Vary', 'Origin');
      }
      return new Response(await response.text(), { status: response.status, headers });
    }
    const create = url.pathname === `${DUEL_API}/new`;
    const join = url.pathname.startsWith(`${DUEL_API}/rooms/`);
    if (create || join) {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('WebSocket required.', { status: 426 });
      const code = create ? crypto.randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase() : url.pathname.split('/').at(-1)!;
      if (!DUEL_CODE.test(code)) return new Response('Room not found.', { status: 404 });
      const room = env.DUEL_ROOMS.get(env.DUEL_ROOMS.idFromName(code));
      url.pathname = `/${create ? 'new' : 'join'}/${code}`;
      return await room.fetch(url.href, { headers: Object.fromEntries(request.headers) }) as unknown as Response;
    }
    return env.ASSETS.fetch(request);
  },
};

