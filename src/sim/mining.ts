// Post-victory mining run (DUNGEON_MINING.md). Phaser-free and wall-clock-free: advance it
// with the same fixed steps as the encounter. One miner walks the authored floor, breaks
// crystal nodes, carries up to its capacity back to the entrance and unloads. The run ends
// when the mining timer expires, with a reward of delivered plus carried crystals.
import { clipLengthMs, impactTimeMs, type ClipDef, type Direction } from './clips';
import { facingFromGridDelta, type GridPoint } from './iso';
import { nextRandom } from './rng';
import { cellKey, cellOf, floorCells, isFloor, type Cell, type RoomDef } from './room';
import minerKit from '../../assets/characters/miner/modular/animation-and-equipment.json';

export type CrystalColor = 'cyan' | 'purple';
export const CRYSTAL_COLORS: readonly CrystalColor[] = ['cyan', 'purple'];
export type Crystals = Record<CrystalColor, number>;

/** Provisional defaults, except unload (>= 5 s) and respawn (60 s), which the spec fixes. */
export const MINING_RULES = {
  workers: 1,
  durationMs: 3 * 60_000,
  nodeHp: 12,
  damage: 4,
  yield: 1,
  capacity: 3,
  unloadMs: 5_000,
  respawnMs: 60_000,
  /** Miner walk speed in tiles per second. */
  moveSpeed: 1.4,
} as const;

export type MinerAction = 'idle' | 'walk' | 'mine';
export interface MinerAnimDef {
  id: string;
  frameSize: { width: number; height: number };
  groundAnchor: { x: number; y: number };
  rowOrder: Direction[];
  clips: Record<MinerAction, ClipDef>;
}
export const MINER_ANIM: MinerAnimDef = {
  id: 'miner',
  frameSize: minerKit.frameSize,
  groundAnchor: minerKit.groundAnchor,
  rowOrder: minerKit.rowOrder as Direction[],
  clips: minerKit.clips as Record<MinerAction, ClipDef>,
};
export const MINE_IMPACT_MS = impactTimeMs(MINER_ANIM.clips.mine); // 490
export const MINE_SWING_MS = clipLengthMs(MINER_ANIM.clips.mine); // 760

export interface CrystalNode {
  id: string;
  color: CrystalColor;
  cell: Cell;
  hp: number;
  maxHp: number;
}

export type CrystalState = 'full' | 'medium' | 'fragments';
/** Art state from HP: full above two-thirds, medium above one-third, fragments above zero. */
export function crystalState(node: Pick<CrystalNode, 'hp' | 'maxHp'>): CrystalState {
  const f = node.hp / node.maxHp;
  if (f > 2 / 3) return 'full';
  if (f > 1 / 3) return 'medium';
  return 'fragments';
}

type Goal = { kind: 'node'; nodeId: string; stand: Cell } | { kind: 'entrance' };

export type WorkerTask = 'entering' | 'to-node' | 'mining' | 'returning' | 'unloading' | 'waiting';

export interface Worker {
  id: string;
  pos: GridPoint;
  facing: Direction;
  action: MinerAction;
  task: WorkerTask;
  /** Remaining waypoints (cell centres or the entrance). */
  path: GridPoint[];
  goal: Goal | null;
  walkMs: number;
  /** Time into the current swing; the hit lands at MINE_IMPACT_MS. */
  swingMs: number;
  swingHit: boolean;
  unloadMs: number;
  carry: Crystals;
}

export interface PendingRespawn {
  color: CrystalColor;
  dueMs: number;
  /** The destroyed node that scheduled it. */
  sourceId: string;
}

export type MiningEvent =
  | { t: number; type: 'deploy'; workerId: string }
  | { t: number; type: 'mine-hit'; workerId: string; nodeId: string; damage: number; hpAfter: number }
  | { t: number; type: 'node-destroyed'; workerId: string; nodeId: string; color: CrystalColor; cell: Cell; carryAfter: number }
  | { t: number; type: 'unload-start'; workerId: string }
  | { t: number; type: 'unload-complete'; workerId: string; delivered: Crystals }
  | { t: number; type: 'respawn'; nodeId: string; color: CrystalColor; cell: Cell }
  | { t: number; type: 'expired'; reward: Crystals };

export interface MiningRun {
  room: RoomDef;
  seed: number;
  rngState: number;
  /** Active mining time; the countdown is durationMs - timeMs. */
  timeMs: number;
  durationMs: number;
  deployed: boolean;
  finished: boolean;
  nodes: CrystalNode[];
  respawns: PendingRespawn[];
  nextNodeId: number;
  workers: Worker[];
  delivered: Crystals;
  /** Terminal snapshot: delivered plus carried at expiry, counted once. */
  reward: Crystals | null;
  /** Cells taken by things that aren't crystals (the Warden, a corpse). Not spawnable, not a stand cell. */
  occupied: Cell[];
  events: MiningEvent[];
}

export interface MiningOptions {
  seed: number;
  /** Grid positions of standing actors and corpses left from the fight. */
  occupied?: GridPoint[];
  durationMs?: number;
}

const zero = (): Crystals => ({ cyan: 0, purple: 0 });
const total = (c: Crystals) => c.cyan + c.purple;
const center = (c: Cell): GridPoint => ({ gx: c.gx + 0.5, gy: c.gy + 0.5 });
const same = (a: Cell, b: Cell) => a.gx === b.gx && a.gy === b.gy;
// Fixed neighbour order keeps target and stand selection deterministic.
const NEIGHBOURS: Cell[] = [{ gx: 1, gy: 0 }, { gx: 0, gy: 1 }, { gx: -1, gy: 0 }, { gx: 0, gy: -1 }];

export function createMining(room: RoomDef, opts: MiningOptions): MiningRun {
  const seed = opts.seed >>> 0;
  const run: MiningRun = {
    room, seed, rngState: seed,
    timeMs: 0,
    durationMs: opts.durationMs ?? MINING_RULES.durationMs,
    deployed: false,
    finished: false,
    nodes: [],
    respawns: [],
    nextNodeId: 1,
    workers: [],
    delivered: zero(),
    reward: null,
    occupied: (opts.occupied ?? []).map(cellOf),
    events: [],
  };
  for (const n of room.mining.startNodes) addNode(run, n.color, n.cell);
  return run;
}

function addNode(run: MiningRun, color: CrystalColor, cell: Cell): CrystalNode {
  const node: CrystalNode = { id: `crystal-${run.nextNodeId++}`, color, cell: { ...cell }, hp: MINING_RULES.nodeHp, maxHp: MINING_RULES.nodeHp };
  run.nodes.push(node);
  return node;
}

/** Send the miner in. Returns false (and changes nothing) if already deployed. */
export function deployMiners(run: MiningRun): boolean {
  if (run.deployed || run.finished) return false;
  run.deployed = true;
  const { doorway, entrance } = run.room.mining;
  for (let i = 0; i < MINING_RULES.workers; i++) {
    const w: Worker = {
      id: `miner-${i + 1}`,
      pos: { ...doorway },
      facing: 'se',
      action: 'walk',
      task: 'entering',
      path: [center(entrance)],
      goal: null,
      walkMs: 0, swingMs: 0, swingHit: false, unloadMs: 0,
      carry: zero(),
    };
    run.workers.push(w);
    run.events.push({ t: run.timeMs, type: 'deploy', workerId: w.id });
  }
  return true;
}

export const remainingMs = (run: MiningRun) => Math.max(0, run.durationMs - run.timeMs);
export const carried = (w: Worker) => total(w.carry);

// ---------------------------------------------------------------- grid queries

function isPropBlocked(run: MiningRun, c: Cell): boolean {
  return run.room.mining.blocked.some((b) => same(b, c));
}
function nodeAt(run: MiningRun, c: Cell): CrystalNode | undefined {
  return run.nodes.find((n) => same(n.cell, c));
}
/**
 * Floor a worker can walk through. The Warden and the corpse block walking too, unless
 * `lenient` is set: that fallback lets a worker squeeze past them rather than get stuck.
 */
function walkable(run: MiningRun, c: Cell, extraBlocked?: Cell, lenient = false): boolean {
  return isFloor(run.room, c) && !isPropBlocked(run, c) && !nodeAt(run, c) && !(extraBlocked && same(extraBlocked, c))
    && (lenient || !run.occupied.some((o) => same(o, c)));
}
/** A cell a worker may stand on to mine: walkable and not taken by an actor or corpse. */
function standable(run: MiningRun, c: Cell, extraBlocked?: Cell): boolean {
  return walkable(run, c, extraBlocked) && !run.occupied.some((o) => same(o, c));
}

interface Bfs { dist: Map<string, number>; parent: Map<string, Cell> }
function bfs(run: MiningRun, start: Cell, extraBlocked?: Cell, lenient = false): Bfs {
  const dist = new Map<string, number>([[cellKey(start), 0]]);
  const parent = new Map<string, Cell>();
  const queue: Cell[] = [start];
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i];
    const d = dist.get(cellKey(c))!;
    for (const o of NEIGHBOURS) {
      const n = { gx: c.gx + o.gx, gy: c.gy + o.gy };
      const k = cellKey(n);
      if (dist.has(k) || !walkable(run, n, extraBlocked, lenient)) continue;
      dist.set(k, d + 1);
      parent.set(k, c);
      queue.push(n);
    }
  }
  return { dist, parent };
}

function pathTo(search: Bfs, start: Cell, goal: Cell): GridPoint[] {
  const cells: Cell[] = [];
  let c: Cell | undefined = goal;
  while (c && !same(c, start)) {
    cells.push(c);
    c = search.parent.get(cellKey(c));
  }
  return cells.reverse().map(center);
}

/** Nearest reachable node by path length; ties go to the older node, then neighbour order. */
function chooseTarget(run: MiningRun, from: Cell): { node: CrystalNode; stand: Cell; path: GridPoint[] } | null {
  return chooseTargetWith(run, from, false) ?? chooseTargetWith(run, from, true);
}

function chooseTargetWith(
  run: MiningRun, from: Cell, lenient: boolean,
): { node: CrystalNode; stand: Cell; path: GridPoint[] } | null {
  const search = bfs(run, from, undefined, lenient);
  let best: { node: CrystalNode; stand: Cell; d: number } | null = null;
  for (const node of run.nodes) {
    for (const o of NEIGHBOURS) {
      const stand = { gx: node.cell.gx + o.gx, gy: node.cell.gy + o.gy };
      if (!standable(run, stand)) continue;
      const d = search.dist.get(cellKey(stand));
      if (d === undefined) continue;
      if (!best || d < best.d) best = { node, stand, d };
    }
  }
  return best ? { node: best.node, stand: best.stand, path: pathTo(search, from, best.stand) } : null;
}

// ---------------------------------------------------------------- stepping

/** Advance the run by one fixed step. Expiry takes priority over everything in the same tick. */
export function stepMining(run: MiningRun, dt: number): void {
  if (!run.deployed || run.finished) return;
  run.timeMs += dt;
  if (run.timeMs >= run.durationMs) {
    run.timeMs = run.durationMs;
    finish(run);
    return;
  }
  processRespawns(run);
  for (const w of run.workers) stepWorker(run, w, dt);
}

function finish(run: MiningRun): void {
  run.finished = true;
  const reward = { ...run.delivered };
  for (const w of run.workers) {
    for (const c of CRYSTAL_COLORS) reward[c] += w.carry[c];
    w.action = 'idle';
    w.path = [];
  }
  run.reward = reward;
  run.events.push({ t: run.timeMs, type: 'expired', reward: { ...reward } });
}

function stepWorker(run: MiningRun, w: Worker, dt: number): void {
  switch (w.action) {
    case 'walk': return walk(run, w, dt);
    case 'mine': return mine(run, w, dt);
    case 'idle':
      if (w.task === 'unloading') return unload(run, w, dt);
      return decide(run, w);
  }
}

function walk(run: MiningRun, w: Worker, dt: number): void {
  w.walkMs += dt;
  let budget = (MINING_RULES.moveSpeed * dt) / 1000;
  while (budget > 0 && w.path.length > 0) {
    const next = w.path[0];
    const dx = next.gx - w.pos.gx;
    const dy = next.gy - w.pos.gy;
    const d = Math.hypot(dx, dy);
    if (d > 1e-9) w.facing = facingFromGridDelta(dx, dy, w.facing);
    if (d <= budget) {
      w.pos = { ...next };
      w.path.shift();
      budget -= d;
    } else {
      w.pos = { gx: w.pos.gx + (dx / d) * budget, gy: w.pos.gy + (dy / d) * budget };
      budget = 0;
    }
  }
  if (w.path.length === 0) arrive(run, w);
}

function arrive(run: MiningRun, w: Worker): void {
  const goal = w.goal;
  if (w.task === 'entering') { decide(run, w); return; }
  if (goal?.kind === 'entrance') {
    w.action = 'idle';
    w.task = 'unloading';
    w.unloadMs = 0;
    w.goal = null;
    run.events.push({ t: run.timeMs, type: 'unload-start', workerId: w.id });
    return;
  }
  if (goal?.kind === 'node') {
    const node = run.nodes.find((n) => n.id === goal.nodeId);
    if (node && carried(w) < MINING_RULES.capacity) {
      w.facing = facingFromGridDelta(node.cell.gx + 0.5 - w.pos.gx, node.cell.gy + 0.5 - w.pos.gy, w.facing);
      w.action = 'mine';
      w.task = 'mining';
      w.swingMs = 0;
      w.swingHit = false;
      return;
    }
  }
  decide(run, w);
}

function mine(run: MiningRun, w: Worker, dt: number): void {
  const goal = w.goal;
  const node = goal?.kind === 'node' ? run.nodes.find((n) => n.id === goal.nodeId) : undefined;
  w.swingMs += dt;
  if (!w.swingHit && w.swingMs >= MINE_IMPACT_MS) {
    w.swingHit = true;
    if (node) {
      node.hp = Math.max(0, node.hp - MINING_RULES.damage);
      run.events.push({ t: run.timeMs, type: 'mine-hit', workerId: w.id, nodeId: node.id, damage: MINING_RULES.damage, hpAfter: node.hp });
      if (node.hp === 0) destroyNode(run, w, node);
    }
  }
  if (w.swingMs >= MINE_SWING_MS) {
    // The swing is over. Start another only if the node stands and the bag has room.
    const still = goal?.kind === 'node' && run.nodes.some((n) => n.id === goal.nodeId);
    if (still && carried(w) < MINING_RULES.capacity) {
      w.swingMs -= MINE_SWING_MS;
      w.swingHit = false;
    } else {
      w.swingMs = 0;
      decide(run, w);
    }
  }
}

function destroyNode(run: MiningRun, w: Worker, node: CrystalNode): void {
  run.nodes = run.nodes.filter((n) => n !== node);
  // Credit the yield now; the pickup icon in the view is purely visual.
  w.carry[node.color] += MINING_RULES.yield;
  run.respawns.push({ color: node.color, dueMs: run.timeMs + MINING_RULES.respawnMs, sourceId: node.id });
  run.events.push({
    t: run.timeMs, type: 'node-destroyed', workerId: w.id, nodeId: node.id, color: node.color,
    cell: { ...node.cell }, carryAfter: carried(w),
  });
}

function unload(run: MiningRun, w: Worker, dt: number): void {
  w.unloadMs += dt;
  if (w.unloadMs < MINING_RULES.unloadMs) return;
  const delivered = { ...w.carry };
  for (const c of CRYSTAL_COLORS) run.delivered[c] += w.carry[c];
  w.carry = zero();
  w.unloadMs = 0;
  w.task = 'waiting';
  run.events.push({ t: run.timeMs, type: 'unload-complete', workerId: w.id, delivered });
  decide(run, w);
}

/** Pick the worker's next job from where it stands (always a cell centre here). */
function decide(run: MiningRun, w: Worker): void {
  const here = cellOf(w.pos);
  w.goal = null;
  w.path = [];
  if (carried(w) >= MINING_RULES.capacity) {
    const entrance = run.room.mining.entrance;
    if (same(here, entrance)) {
      w.goal = { kind: 'entrance' };
      arrive(run, w);
      return;
    }
    let search = bfs(run, here);
    if (!search.dist.has(cellKey(entrance))) search = bfs(run, here, undefined, true);
    w.goal = { kind: 'entrance' };
    w.path = pathTo(search, here, entrance);
    w.task = 'returning';
    w.action = 'walk';
    if (w.path.length === 0) arrive(run, w);
    return;
  }
  const target = chooseTarget(run, here);
  if (!target) {
    w.action = 'idle';
    w.task = 'waiting';
    return;
  }
  w.goal = { kind: 'node', nodeId: target.node.id, stand: target.stand };
  w.path = target.path;
  w.task = 'to-node';
  w.action = 'walk';
  if (w.path.length === 0) arrive(run, w);
}

// ---------------------------------------------------------------- respawns

function processRespawns(run: MiningRun): void {
  run.respawns.sort((a, b) => a.dueMs - b.dueMs || a.sourceId.localeCompare(b.sourceId));
  const kept: PendingRespawn[] = [];
  for (const r of run.respawns) {
    if (r.dueMs > run.timeMs) { kept.push(r); continue; }
    const cell = pickSpawnCell(run);
    if (!cell) { kept.push(r); continue; } // stays pending; retried next step
    const node = addNode(run, r.color, cell);
    run.events.push({ t: run.timeMs, type: 'respawn', nodeId: node.id, color: node.color, cell: { ...cell } });
    // A new node can change the best plan for waiting or walking workers at their next decision.
  }
  run.respawns = kept;
}

/** Cells reserved by workers: where they stand and the cells their current path uses. */
function reservedCells(run: MiningRun): Cell[] {
  const out: Cell[] = [];
  for (const w of run.workers) {
    out.push(cellOf(w.pos));
    for (const p of w.path) out.push(cellOf(p));
    if (w.goal?.kind === 'node') out.push(w.goal.stand);
  }
  return out;
}

/** Eligible respawn cells in a fixed order. */
export function spawnCandidates(run: MiningRun): Cell[] {
  const { entrance } = run.room.mining;
  const reserved = reservedCells(run);
  const out: Cell[] = [];
  for (const c of floorCells(run.room)) {
    if (same(c, entrance) || isPropBlocked(run, c) || nodeAt(run, c)) continue;
    if (run.occupied.some((o) => same(o, c)) || reserved.some((r) => same(r, c))) continue;
    // Needs a mining position reachable from the entrance with this node in place.
    const search = bfs(run, entrance, c);
    const reachable = NEIGHBOURS.some((o) => {
      const s = { gx: c.gx + o.gx, gy: c.gy + o.gy };
      return standable(run, s, c) && search.dist.has(cellKey(s));
    });
    if (reachable) out.push(c);
  }
  return out;
}

function pickSpawnCell(run: MiningRun): Cell | null {
  const candidates = spawnCandidates(run);
  if (candidates.length === 0) return null;
  const { state, value } = nextRandom(run.rngState);
  run.rngState = state;
  return candidates[Math.floor(value * candidates.length)];
}

/** Frame index for the miner's current clip. */
export function minerClipTime(w: Worker, idleMs = 0): { action: MinerAction; ms: number } {
  if (w.action === 'mine') return { action: 'mine', ms: w.swingMs };
  if (w.action === 'walk') return { action: 'walk', ms: w.walkMs };
  return { action: 'idle', ms: idleMs };
}
