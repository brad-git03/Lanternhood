import type { Applied, Progression, Rejection } from './progression';
import { cellKey, type Cell } from './room';

export const HOME_NAME = 'Emberstead';
export const LOT_SIZE = 6;
export const HOME_SIZE = LOT_SIZE * 3;
export const HOME_RALLY: Cell = { gx: 9, gy: 9 };
export const HOME_LOTS = [
  { id: 'hearth', name: 'Hearth Lot', x: 1, y: 1, price: 0 },
  { id: 'upper', name: 'Upper Lot', x: 0, y: 0, price: 15 },
  { id: 'upper-right', name: 'Upper Right Lot', x: 1, y: 0, price: 10 },
  { id: 'east', name: 'East Lot', x: 2, y: 0, price: 15 },
  { id: 'lower-right', name: 'Lower Right Lot', x: 2, y: 1, price: 10 },
  { id: 'lower', name: 'Lower Lot', x: 2, y: 2, price: 15 },
  { id: 'lower-left', name: 'Lower Left Lot', x: 1, y: 2, price: 10 },
  { id: 'west', name: 'West Lot', x: 0, y: 2, price: 15 },
  { id: 'upper-left', name: 'Upper Left Lot', x: 0, y: 1, price: 10 },
] as const;

export type HomeLot = typeof HOME_LOTS[number];
type PieceDefinition = { name: string; w: number; h: number; cost: number; recruits: number; group: 'building' | 'fence' | 'tile' };
export const HOME_CATALOG = {
  hall: { name: 'Main Town Hall', w: 3, h: 2, cost: 30, recruits: 0, group: 'building' },
  watchtower: { name: 'Watchtower', w: 1, h: 1, cost: 10, recruits: 1, group: 'building' },
  workshop: { name: 'Production Workshop', w: 2, h: 2, cost: 15, recruits: 1, group: 'building' },
  training: { name: 'Training Facility', w: 2, h: 2, cost: 20, recruits: 2, group: 'building' },
  'wood-fence': { name: 'Wood Fence', w: 1, h: 1, cost: 2, recruits: 0, group: 'fence' },
  'stone-fence': { name: 'Stone Fence', w: 1, h: 1, cost: 4, recruits: 0, group: 'fence' },
  flagstone: { name: 'Flagstone Tile', w: 1, h: 1, cost: 1, recruits: 0, group: 'tile' },
  planks: { name: 'Timber Tile', w: 1, h: 1, cost: 1, recruits: 0, group: 'tile' },
  gravel: { name: 'Gravel Tile', w: 1, h: 1, cost: 1, recruits: 0, group: 'tile' },
} as const satisfies Record<string, PieceDefinition>;

export type PieceKind = keyof typeof HOME_CATALOG;
export type Facing = 0 | 1;
export interface HomePiece extends Cell {
  id: number;
  kind: PieceKind;
  facing: Facing;
}
export interface Home {
  lots: string[];
  pieces: HomePiece[];
  nextId: number;
  inventory?: Partial<Record<PieceKind, number>>;
}
export type HomeEdit =
  | { type: 'expand'; lot: string }
  | { type: 'buy'; kind: PieceKind }
  | { type: 'place'; kind: PieceKind; at: Cell; facing: Facing }
  | { type: 'place-from-inventory'; kind: PieceKind; at: Cell; facing: Facing }
  | { type: 'move'; id: number; at: Cell; facing: Facing }
  | { type: 'remove'; id: number };

export const HOME_TILE_ROWS: Partial<Record<PieceKind, number>> = { flagstone: 1, planks: 2, gravel: 3 };
export const isTile = (kind: PieceKind) => HOME_CATALOG[kind].group === 'tile';
export const canTurn = (kind: PieceKind) => HOME_CATALOG[kind].group === 'fence';
const isKind = (v: unknown): v is PieceKind => typeof v === 'string' && Object.hasOwn(HOME_CATALOG, v);
const keyAt = (gx: number, gy: number) => cellKey({ gx, gy });

export function createHome(): Home {
  const defaults: (readonly [PieceKind, number, number, Facing])[] = [
    ['hall', 7, 6, 0], ['flagstone', 8, 8, 0], ['flagstone', 8, 9, 0], ['flagstone', 9, 9, 0],
    ['flagstone', 10, 9, 0], ['flagstone', 11, 9, 0], ['wood-fence', 10, 6, 1], ['wood-fence', 11, 6, 1],
  ];
  return { lots: [], pieces: defaults.map(([kind, gx, gy, facing], i) => ({ id: i + 1, kind, gx, gy, facing })), nextId: defaults.length + 1 };
}

export const homeRecruits = (home: Home) => home.pieces.reduce((n, p) => n + HOME_CATALOG[p.kind].recruits, 0);

export const ownsLot = (lot: HomeLot, home: Home) => lot.price === 0 || home.lots.includes(lot.id);
export const homeLotAt = ({ gx, gy }: Cell) => HOME_LOTS.find((p) =>
  p.x === Math.floor(gx / LOT_SIZE) && p.y === Math.floor(gy / LOT_SIZE));
export const canBuyLot = (lot: HomeLot, home: Home) => !ownsLot(lot, home) &&
  HOME_LOTS.some((other) => ownsLot(other, home) && Math.abs(lot.x - other.x) + Math.abs(lot.y - other.y) === 1);

export function footprint(kind: PieceKind, cell: Cell): Cell[] {
  const { w, h } = HOME_CATALOG[kind];
  return Array.from({ length: w * h }, (_, i) => ({ gx: cell.gx + i % w, gy: cell.gy + Math.floor(i / w) }));
}

export function pieceAt(home: Home, c: Cell, floor: boolean): HomePiece | undefined {
  return home.pieces.find((p) => {
    const def = HOME_CATALOG[p.kind];
    return isTile(p.kind) === floor && c.gx >= p.gx && c.gx < p.gx + def.w &&
      c.gy >= p.gy && c.gy < p.gy + def.h;
  });
}

export function placementIssue(home: Home, kind: PieceKind, at: Cell, ignore?: number): string | undefined {
  if (!Number.isInteger(at.gx) || !Number.isInteger(at.gy)) return 'invalid-cell';
  const floor = isTile(kind);
  if (kind === 'hall' && home.pieces.some((p) => p.kind === 'hall' && p.id !== ignore)) return 'hall-exists';
  for (const c of footprint(kind, at)) {
    const lot = homeLotAt(c);
    if (!lot || !ownsLot(lot, home)) return 'unowned-cell';
    if (!floor && c.gx === HOME_RALLY.gx && c.gy === HOME_RALLY.gy) return 'rally-cell';
    const piece = pieceAt(home, c, floor);
    if (piece && piece.id !== ignore) return 'occupied-cell';
  }
}

export const inventoryCount = (home: Home, kind: PieceKind) => home.inventory?.[kind] ?? 0;
export const totalInventoryCount = (home: Home) =>
  Object.values(home.inventory ?? {}).reduce((sum, n) => sum + (n ?? 0), 0);

export function editHome(p: Progression, edit: HomeEdit): Applied | Rejection {
  const home = p.home;
  let cost = 0;
  let next: Home;
  if (edit.type === 'expand') {
    const lot = HOME_LOTS.find((l) => l.id === edit.lot);
    if (!lot || !canBuyLot(lot, home)) return { ok: false, reason: 'lot-unavailable' };
    cost = lot.price;
    next = { ...home, lots: [...home.lots, lot.id] };
  } else if (edit.type === 'buy') {
    if (!isKind(edit.kind)) return { ok: false, reason: 'invalid-piece' };
    if (edit.kind === 'hall' && (home.pieces.some((x) => x.kind === 'hall') || inventoryCount(home, 'hall') > 0)) {
      return { ok: false, reason: 'hall-exists' };
    }
    cost = HOME_CATALOG[edit.kind].cost;
    const inv = { ...(home.inventory ?? {}) };
    inv[edit.kind] = (inv[edit.kind] ?? 0) + 1;
    next = { ...home, inventory: inv };
  } else if (edit.type === 'place-from-inventory') {
    if (!isKind(edit.kind)) return { ok: false, reason: 'invalid-piece' };
    const count = inventoryCount(home, edit.kind);
    if (count < 1) return { ok: false, reason: 'not-in-inventory' };
    const reason = placementIssue(home, edit.kind, edit.at);
    if (reason) return { ok: false, reason };
    const facing = canTurn(edit.kind) && edit.facing === 1 ? 1 : 0;
    const piece: HomePiece = { id: home.nextId, kind: edit.kind, ...edit.at, facing };
    const inv = { ...(home.inventory ?? {}) };
    if (count === 1) delete inv[edit.kind];
    else inv[edit.kind] = count - 1;
    next = { ...home, nextId: home.nextId + 1, pieces: [...home.pieces, piece], inventory: inv };
  } else {
    const current = edit.type === 'place' ? undefined : home.pieces.find((x) => x.id === edit.id);
    if (edit.type !== 'place' && !current) return { ok: false, reason: 'missing-piece' };
    if (edit.type === 'remove') {
      next = { ...home, pieces: home.pieces.filter((x) => x.id !== edit.id) };
    } else {
      const kind = edit.type === 'place' ? edit.kind : current!.kind;
      if (!isKind(kind)) return { ok: false, reason: 'invalid-piece' };
      const reason = placementIssue(home, kind, edit.at, current?.id);
      if (reason) return { ok: false, reason };
      const facing = canTurn(kind) && edit.facing === 1 ? 1 : 0;
      const piece: HomePiece = { id: current?.id ?? home.nextId, kind, ...edit.at, facing };
      if (current) next = { ...home, pieces: home.pieces.map((x) => x.id === current.id ? piece : x) };
      else {
        cost = HOME_CATALOG[kind].cost;
        next = { ...home, nextId: home.nextId + 1, pieces: [...home.pieces, piece] };
      }
    }
  }
  if (p.marks < cost) return { ok: false, reason: 'insufficient-marks' };
  return { ok: true, state: { ...p, marks: p.marks - cost, home: next } };
}

export function normalizeHome(raw: unknown): Home {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as Home).pieces)) return createHome();
  const saved = raw as Home;
  const inventory: Partial<Record<PieceKind, number>> = {};
  if (saved.inventory && typeof saved.inventory === 'object') {
    for (const [k, v] of Object.entries(saved.inventory)) {
      if (isKind(k) && typeof v === 'number' && Number.isSafeInteger(v) && v > 0) inventory[k] = v;
    }
  }
  const home: Home = { lots: [], pieces: [], nextId: 1, ...(Object.keys(inventory).length ? { inventory } : {}) };
  if (Array.isArray(saved.lots)) {
    const pending = new Set(saved.lots);
    // Admit connected lots in any save order.
    for (let pass = 0; pass < HOME_LOTS.length; pass++) {
      for (const lot of HOME_LOTS) if (pending.has(lot.id) && canBuyLot(lot, home)) home.lots.push(lot.id);
    }
  }
  const used = new Set<number>();
  for (const p of saved.pieces) {
    if (!p || !isKind(p.kind) || !Number.isSafeInteger(p.id) || p.id <= 0 || p.id >= Number.MAX_SAFE_INTEGER ||
      used.has(p.id) || placementIssue(home, p.kind, p)) continue;
    used.add(p.id);
    home.pieces.push({ id: p.id, kind: p.kind, gx: p.gx, gy: p.gy, facing: canTurn(p.kind) && p.facing === 1 ? 1 : 0 });
    home.nextId = Math.max(home.nextId, p.id + 1);
  }
  if (Number.isSafeInteger(saved.nextId) && saved.nextId < Number.MAX_SAFE_INTEGER) home.nextId = Math.max(home.nextId, saved.nextId);
  return home;
}

export function homeObstacles(home: Home): Set<string> {
  const blocked = new Set<string>();
  for (let gy = 0; gy < HOME_SIZE; gy++) for (let gx = 0; gx < HOME_SIZE; gx++) {
    if (!ownsLot(homeLotAt({ gx, gy })!, home)) blocked.add(keyAt(gx, gy));
  }
  for (const p of home.pieces) if (!isTile(p.kind)) {
    for (const c of footprint(p.kind, p)) blocked.add(cellKey(c));
  }
  return blocked;
}
