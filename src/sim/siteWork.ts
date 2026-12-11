// Where and how rented workers visibly work at the time-based town sites (Steppe Town and
// Frostveil Town). Gathering itself stays on elapsed real time in `workers.ts`; this module only
// derives a pose from the same clock, so the animation and the saved yield agree: workers carry
// each load to the town's storage house, and it counts the moment they hand it in at the door.
import farmerKit from '../../assets/characters/farmer/farmer-animation.json';
import fishermanKit from '../../assets/characters/fisherman/fisherman-animation.json';
import minerKit from '../../assets/characters/miner/modular/animation-and-equipment.json';
import { clipLengthMs, type ClipDef, type Direction } from './clips';
import { facingFromGridDelta } from './iso';
import { findPath } from './pathing';
import { FROSTVEIL_LOTS, FROSTVEIL_QUARRY, FROSTVEIL_STORAGE, FROSTWOOD_OAKS } from './frostveilTown';
import type { OverworldMap } from './overworld';
import { cellKey, type Cell } from './room';
import { STEPPE_TOWN_FARMS, STEPPE_TOWN_QUARRY, STEPPE_TOWN_STORAGE, type FarmLot } from './steppeTown';
import { CARRY_LIMIT, SITE_BY_ID, usesStorage, workerBonus, type RentedWorker, type SiteKind } from './workers';

/** One place a worker stands: a cell centre, the facing, and what they work on there. */
export interface SiteSpot { pos: Cell; facing: Direction; target: Cell }
/** A worker's beat: the spots it cycles through, one per gathered item. */
export type SiteLane = SiteSpot[];

const DIRS: readonly [Direction, number, number][] = [['se', 1, 0], ['sw', 0, 1], ['nw', -1, 0], ['ne', 0, -1]];
const center = (c: Cell): Cell => ({ gx: c.gx + 0.5, gy: c.gy + 0.5 });

/** Furrows between crop rows: each furrow is a lane of three spots facing the row behind it. */
function fieldLanes(lot: Pick<FarmLot, 'min' | 'max'>): SiteLane[] {
  const { min, max } = lot;
  const alongX = max.gx - min.gx >= max.gy - min.gy;
  const lanes: SiteLane[] = [];
  if (alongX) {
    for (let y = min.gy + 2; y < max.gy; y += 2) {
      const xs = [min.gx + 2, Math.round((min.gx + max.gx) / 2), max.gx - 2];
      lanes.push(xs.map((x) => ({ pos: center({ gx: x, gy: y }), facing: 'ne', target: { gx: x, gy: y - 1 } })));
    }
  } else {
    for (let x = min.gx + 2; x < max.gx; x += 2) {
      const ys = [min.gy + 2, Math.round((min.gy + max.gy) / 2), max.gy - 2];
      lanes.push(ys.map((y) => ({ pos: center({ gx: x, gy: y }), facing: 'nw', target: { gx: x - 1, gy: y } })));
    }
  }
  return lanes;
}

/**
 * Shore spots around a body of water: open cells whose next two cells in the facing direction
 * are water, so the cast lands in it. Spread at least two cells apart; one lane each.
 */
function shoreLanes(map: OverworldMap, area: { at: Cell; w: number; h: number }, max = 4): SiteLane[] {
  const inArea = (gx: number, gy: number) => gx >= area.at.gx && gy >= area.at.gy && gx < area.at.gx + area.w && gy < area.at.gy + area.h;
  const water = (gx: number, gy: number) => inArea(gx, gy) && map.props.has(cellKey({ gx, gy }));
  const open = (gx: number, gy: number) => gx >= 0 && gy >= 0 && gx < map.size && gy < map.size && !map.props.has(cellKey({ gx, gy }));
  const spots: SiteSpot[] = [];
  for (let gy = area.at.gy - 1; gy <= area.at.gy + area.h; gy++) {
    for (let gx = area.at.gx - 1; gx <= area.at.gx + area.w; gx++) {
      if (!open(gx, gy)) continue;
      // Prefer facing the camera (SE / SW) so the line and catch read clearly.
      const dir = DIRS.find(([, dx, dy]) => water(gx + dx, gy + dy) && water(gx + 2 * dx, gy + 2 * dy));
      if (!dir) continue;
      const [facing, dx, dy] = dir;
      if (spots.some((s) => Math.abs(s.pos.gx - 0.5 - gx) + Math.abs(s.pos.gy - 0.5 - gy) < 3)) continue;
      spots.push({ pos: center({ gx, gy }), facing, target: { gx: gx + 2 * dx, gy: gy + 2 * dy } });
      if (spots.length >= max) return spots.map((s) => [s]);
    }
  }
  return spots.map((s) => [s]);
}

/**
 * An open cell beside each rock, facing it; one lane per rock. The rock's front faces (south-west,
 * then south-east on screen) come first, so the miner stands in view instead of behind the boulder.
 */
function rockLanes(map: OverworldMap, rocks: readonly Cell[], size: number): SiteLane[] {
  const lanes: SiteLane[] = [];
  for (const r of rocks) {
    const options: SiteSpot[] = [];
    for (let i = 0; i < size; i++) {
      options.push({ pos: { gx: r.gx + i + 0.5, gy: r.gy + size + 0.5 }, facing: 'ne', target: { gx: r.gx + i, gy: r.gy + size - 1 } });
    }
    for (let i = 0; i < size; i++) {
      options.push({ pos: { gx: r.gx + size + 0.5, gy: r.gy + i + 0.5 }, facing: 'nw', target: { gx: r.gx + size - 1, gy: r.gy + i } });
    }
    const spot = options.find((o) => !map.props.has(cellKey({ gx: Math.floor(o.pos.gx), gy: Math.floor(o.pos.gy) })));
    if (spot) lanes.push([spot]);
  }
  return lanes;
}

const memo = new Map<string, SiteLane[]>();

/** Lanes for a time-based site on its built map; empty for sites drawn elsewhere (Lanternhold, the Crypt). */
export function siteLanes(map: OverworldMap, siteId: string): SiteLane[] {
  const site = SITE_BY_ID[siteId];
  if (!site || site.live || site.mapId !== map.id) return [];
  const key = `${map.id}:${siteId}`;
  const hit = memo.get(key);
  if (hit) return hit;
  let lanes: SiteLane[] = [];
  const farm = (name: string) => STEPPE_TOWN_FARMS.find((f) => f.name === name);
  switch (siteId) {
    case 'steppe-sunroot': lanes = fieldLanes(farm('Sunroot Field')!); break;
    case 'steppe-saffron': lanes = fieldLanes(farm('Saffron Field')!); break;
    case 'steppe-terraces': lanes = fieldLanes(farm('East Terraces')!); break;
    case 'frost-herb': lanes = fieldLanes(FROSTVEIL_LOTS.find((l) => l.kind === 'crop')!); break;
    case 'frost-grove':
      lanes = FROSTWOOD_OAKS.map((t) => [{ pos: center({ gx: t.gx, gy: t.gy + 1 }), facing: 'ne' as Direction, target: t }]);
      break;
    case 'steppe-oasis': {
      // The palm park inside the wall: the oasis closest to the plaza.
      const oasis = map.features?.find((f) => f.kind === 'oasis' && f.at.gx === 27 && f.at.gy === 13);
      if (oasis) lanes = shoreLanes(map, oasis);
      break;
    }
    case 'frost-pond': {
      const pond = map.features?.find((f) => f.kind === 'ice-lake');
      if (pond) lanes = shoreLanes(map, pond);
      break;
    }
    case 'steppe-quarry': lanes = rockLanes(map, STEPPE_TOWN_QUARRY.rocks, 1); break;
    case 'frost-quarry': lanes = rockLanes(map, FROSTVEIL_QUARRY.rocks, 2); break;
  }
  memo.set(key, lanes);
  return lanes;
}

// ---------- Poses ----------

export type SiteActor = 'farmer' | 'fisherman' | 'miner';
export type SitePhase = 'work' | 'to-storage' | 'unloading' | 'to-site';
export interface SitePose {
  actor: SiteActor;
  /** Clip name in the actor's kit (`idle`, `walk`, `plant`, `chop`, `cast`, `fish`, `caught`, `reel`, `mine`). */
  action: string;
  /** Time into that clip. */
  actionMs: number;
  pos: Cell;
  facing: Direction;
  spot: SiteSpot;
  phase: SitePhase;
  /** Items gathered so far at this site (each new one pops into the worker's pack). */
  gathered: number;
  /** Items stored (counted) so far; a full load lands at the storage house door. */
  delivered: number;
  /** Items in the pack right now. */
  carrying: number;
  /** The storage house door, at towns that have one. */
  door: Cell | null;
}

type Clip = ClipDef;
const FARMER = farmerKit.clips as Record<string, Clip>;
const FISHER = fishermanKit.clips as Record<string, Clip>;
const MINER = minerKit.clips as Record<string, Clip>;
const len = (c: Clip) => clipLengthMs(c);
const PLANT_MS = len(FARMER.plant);
const CHOP_MS = len(FARMER.chop);
const CAST_MS = len(FISHER.cast);
const REEL_MS = len(FISHER.reel);
const CAUGHT_MS = fishermanKit.line.caught.wiggle.length * fishermanKit.line.caught.frameMs;
const MINE_MS = len(MINER.mine);
const WALK_TILES_PER_S = 1.2;
const PLANT_GAP_MS = 1400;
const CHOP_GAP_MS = 700;
const MINE_GAP_MS = 380;

export const SITE_ACTOR: Record<SiteKind, SiteActor> = { crop: 'farmer', wood: 'farmer', fish: 'fisherman', ore: 'miner' };

/** Effective ms per item for a worker at its site, after its speed trait. */
export function siteIntervalMs(w: Pick<RentedWorker, 'siteId' | 'traitId'>): number {
  const site = w.siteId ? SITE_BY_ID[w.siteId] : undefined;
  return site ? site.intervalMs / (1 + workerBonus(w).speedPct / 100) : Infinity;
}

/** Repeat `clipMs` with `gapMs` of idle between swings; returns the pose at `t`. */
function loopWork(t: number, clipMs: number, gapMs: number, action: string): { action: string; actionMs: number } {
  const m = t % (clipMs + gapMs);
  return m < clipMs ? { action, actionMs: m } : { action: 'idle', actionMs: m - clipMs };
}

/** Walk speed for storage trips, tiles per second (Lanternhold workers use 1.6). */
const TRIP_TILES_PER_S = 1.6;
/** How far into the door cell (along gx) the doorstep is. */
const DOORSTEP_GX = 0.2;
/** Time at the storage door handing the load in. */
export const UNLOAD_MS = 2200;
/** Trips may use at most this share of a load's time, so most of it is spent working. */
const MAX_TRIP_SHARE = 0.45;

/** The storage house door on each town map that has one. */
export const STORAGE_DOORS: Readonly<Record<string, Cell>> = {
  steppetown: STEPPE_TOWN_STORAGE.door,
  frostveiltown: FROSTVEIL_STORAGE.door,
};
/** Each storage house's footprint (both are 4 × 4), so the view can draw workers at its front in front of it. */
export const STORAGE_HOUSES: Readonly<Record<string, { at: Cell; w: number; h: number }>> = {
  steppetown: { at: STEPPE_TOWN_STORAGE.at, w: 4, h: 4 },
  frostveiltown: { at: FROSTVEIL_STORAGE.at, w: 4, h: 4 },
};

/**
 * Whether a ground point stands just off a storage house's front (south-east or south-west)
 * faces, where it must draw in front of the building even though the building's depth (its
 * front corner) is lower on screen.
 */
export function beforeStorageFront(mapId: string, pos: Cell): boolean {
  const h = STORAGE_HOUSES[mapId];
  if (!h) return false;
  const x1 = h.at.gx + h.w;
  const y1 = h.at.gy + h.h;
  const alongSe = pos.gx >= x1 && pos.gx < x1 + 2 && pos.gy >= h.at.gy && pos.gy < y1 + 1;
  const alongSw = pos.gy >= y1 && pos.gy < y1 + 2 && pos.gx >= h.at.gx && pos.gx < x1 + 1;
  return alongSe || alongSw;
}

interface Route { points: Cell[]; tiles: number }
export interface StorageTrip { door: Cell; out: Route; back: Route }

const cellAt = (p: Cell): Cell => ({ gx: Math.floor(p.gx), gy: Math.floor(p.gy) });

/** A route of cell centres from `from` to `to`, skirting buildings, water and rocks (and crop rows when it can). */
function route(map: OverworldMap, from: Cell, to: Cell): Route | null {
  const crops = new Set((map.structures ?? []).filter((st) => st.kind === 'crop').map((st) => cellKey(st.at)));
  const start = cellAt(from);
  const goal = cellAt(to);
  const goalKey = cellKey(goal);
  // Keep to furrows and paths where possible; an inner furrow with no gap steps between plants.
  const path = findPath(map.grid, start, goal, (c) => map.props.has(cellKey(c)) || (crops.has(cellKey(c)) && cellKey(c) !== goalKey))
    ?? findPath(map.grid, start, goal, (c) => map.props.has(cellKey(c)));
  if (!path) return null;
  const points = [from, ...path.slice(0, -1), to];
  let tiles = 0;
  for (let i = 1; i < points.length; i++) tiles += Math.hypot(points[i].gx - points[i - 1].gx, points[i].gy - points[i - 1].gy);
  return { points, tiles };
}

const tripMemo = new Map<string, StorageTrip | null>();

/** The walk from the storage door to a lane's first spot, and back from its last, or null without storage. */
export function storageTrip(map: OverworldMap, siteId: string, lane: SiteLane): StorageTrip | null {
  const site = SITE_BY_ID[siteId];
  const doorCell = STORAGE_DOORS[map.id];
  if (!site || !usesStorage(site) || !doorCell || !lane.length) return null;
  const first = lane[0];
  const last = lane[(CARRY_LIMIT - 1) % lane.length];
  const key = `${map.id}:${siteId}:${first.pos.gx},${first.pos.gy}`;
  if (tripMemo.has(key)) return tripMemo.get(key)!;
  // Stand on the doorstep: the enlarged house's front face sits a little inside the door cell.
  const door = { gx: doorCell.gx + DOORSTEP_GX, gy: doorCell.gy + 0.5 };
  const out = route(map, door, first.pos);
  const back = route(map, last.pos, door);
  const trip = out && back ? { door, out, back } : null;
  tripMemo.set(key, trip);
  return trip;
}

/** Position and facing `k` (0..1) of the way along a route. */
function alongRoute(r: Route, k: number, prev: Direction): { pos: Cell; facing: Direction } {
  let left = Math.max(0, Math.min(1, k)) * r.tiles;
  for (let i = 1; i < r.points.length; i++) {
    const a = r.points[i - 1];
    const b = r.points[i];
    const seg = Math.hypot(b.gx - a.gx, b.gy - a.gy);
    if (left <= seg || i === r.points.length - 1) {
      const f = seg > 0 ? Math.min(1, left / seg) : 1;
      return { pos: { gx: a.gx + (b.gx - a.gx) * f, gy: a.gy + (b.gy - a.gy) * f }, facing: facingFromGridDelta(b.gx - a.gx, b.gy - a.gy, prev) };
    }
    left -= seg;
  }
  return { pos: r.points[r.points.length - 1], facing: prev };
}

type ItemPose = Pick<SitePose, 'action' | 'actionMs' | 'pos' | 'facing' | 'spot'>;

/**
 * Working item `k` of a lane, `t` ms into it, with `D` ms per item. Farmers on a crop lane first
 * walk along the furrow from the previous spot when `walkIn` is set.
 */
function itemPose(kind: SiteKind, lane: SiteLane, k: number, t: number, D: number, walkIn: boolean): ItemPose {
  const spot = lane[k % lane.length];
  const at = { pos: spot.pos, facing: spot.facing, spot };
  if (kind === 'crop') {
    const prev = lane[(k + lane.length - 1) % lane.length];
    const dist = walkIn ? Math.hypot(spot.pos.gx - prev.pos.gx, spot.pos.gy - prev.pos.gy) : 0;
    const walkMs = Math.min(D * 0.3, (dist / WALK_TILES_PER_S) * 1000);
    if (t < walkMs) {
      const f = t / walkMs;
      const dgx = spot.pos.gx - prev.pos.gx;
      const dgy = spot.pos.gy - prev.pos.gy;
      return { ...at, action: 'walk', actionMs: t, facing: facingFromGridDelta(dgx, dgy, spot.facing), pos: { gx: prev.pos.gx + dgx * f, gy: prev.pos.gy + dgy * f } };
    }
    if (t >= D - CHOP_MS) return { ...at, action: 'chop', actionMs: t - (D - CHOP_MS) };
    return { ...at, ...loopWork(t - walkMs, PLANT_MS, PLANT_GAP_MS, 'plant') };
  }
  if (kind === 'wood') return { ...at, ...loopWork(t, CHOP_MS, CHOP_GAP_MS, 'chop') };
  if (kind === 'ore') return { ...at, ...loopWork(t, MINE_MS, MINE_GAP_MS, 'mine') };
  // Fishing: cast, wait with the line in, the catch wiggles on the hook, then reel it into the basket.
  const reelAt = D - REEL_MS;
  const caughtAt = reelAt - CAUGHT_MS;
  if (t < CAST_MS) return { ...at, action: 'cast', actionMs: t };
  if (t < caughtAt) return { ...at, action: 'fish', actionMs: t - CAST_MS };
  if (t < reelAt) return { ...at, action: 'caught', actionMs: t - caughtAt };
  return { ...at, action: 'reel', actionMs: t - reelAt };
}

/**
 * The pose of a time-based worker at `nowMs` on `map`, or null when it isn't working a drawable
 * site. `slot` picks the lane (each worker at a site gets its own furrow, tree, shore spot or rock).
 *
 * At a town with a storage house, each load of `CARRY_LIMIT` items takes `CARRY_LIMIT` intervals:
 * walk out from the storage door, gather the load, carry it back, and hand it in at the door. The
 * load counts as it is stored, matching `itemsDue`. Elsewhere each item counts as it is gathered.
 */
export function sitePose(w: RentedWorker, map: OverworldMap, slot: number, nowMs: number): SitePose | null {
  const site = w.siteId ? SITE_BY_ID[w.siteId] : undefined;
  if (!site || site.live || w.departed) return null;
  const lanes = siteLanes(map, site.id);
  if (!lanes.length) return null;
  const lane = lanes[slot % lanes.length];
  const actor = SITE_ACTOR[site.kind];
  const D = siteIntervalMs(w);
  const elapsed = Math.max(0, Math.min(nowMs, w.expiresAtMs) - w.siteSinceMs);
  const trip = storageTrip(map, site.id, lane);

  if (!trip) {
    const k = Math.floor(elapsed / D);
    const item = itemPose(site.kind, lane, k, elapsed - k * D, D, k > 0);
    return { actor, ...item, phase: 'work', gathered: k, delivered: k, carrying: 0, door: null };
  }

  const T = D * CARRY_LIMIT;
  const load = Math.floor(elapsed / T);
  const t = elapsed - load * T;
  const speed = TRIP_TILES_PER_S / 1000;
  let outMs = trip.out.tiles / speed;
  let backMs = trip.back.tiles / speed;
  const budget = T * MAX_TRIP_SHARE - UNLOAD_MS;
  if (outMs + backMs > budget) {
    const k = budget / (outMs + backMs);
    outMs *= k;
    backMs *= k;
  }
  const workMs = T - outMs - backMs - UNLOAD_MS;
  const per = workMs / CARRY_LIMIT;
  const done = load * CARRY_LIMIT;
  const common = { actor, door: trip.door, delivered: done };

  if (t < outMs) {
    const at = alongRoute(trip.out, t / outMs, lane[0].facing);
    return { ...common, ...at, spot: lane[0], action: 'walk', actionMs: t, phase: 'to-site', gathered: done, carrying: 0 };
  }
  if (t < outMs + workMs) {
    const local = t - outMs;
    const j = Math.min(CARRY_LIMIT - 1, Math.floor(local / per));
    const item = itemPose(site.kind, lane, j, local - j * per, per, j > 0);
    return { ...common, ...item, phase: 'work', gathered: done + j, carrying: j };
  }
  const last = lane[(CARRY_LIMIT - 1) % lane.length];
  if (t < outMs + workMs + backMs) {
    const tb = t - outMs - workMs;
    const at = alongRoute(trip.back, tb / backMs, last.facing);
    return { ...common, ...at, spot: last, action: 'walk', actionMs: tb, phase: 'to-storage', gathered: done + CARRY_LIMIT, carrying: CARRY_LIMIT };
  }
  // At the door, facing the entrance (the house is north-west of its south-east door).
  const tu = t - outMs - workMs - backMs;
  return {
    ...common, pos: trip.door, facing: 'nw', spot: last, action: 'idle', actionMs: tu,
    phase: 'unloading', gathered: done + CARRY_LIMIT, carrying: CARRY_LIMIT,
  };
}

/** Workers drawn on `mapId`, each with its lane slot (stable order by id within a site). */
export function siteCrew(workers: readonly RentedWorker[], mapId: string, nowMs: number): { worker: RentedWorker; slot: number }[] {
  const bySite = new Map<string, RentedWorker[]>();
  for (const w of [...workers].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))) {
    const site = w.siteId ? SITE_BY_ID[w.siteId] : undefined;
    if (!site || site.live || site.mapId !== mapId || w.departed || nowMs >= w.expiresAtMs) continue;
    const list = bySite.get(site.id) ?? [];
    list.push(w);
    bySite.set(site.id, list);
  }
  return [...bySite.values()].flatMap((list) => list.map((worker, slot) => ({ worker, slot })));
}

// ---------- Herb plots at the time-based crop fields ----------

/** The herb growth states a plot shows (rows of the gathering kit's `herb-crop` sheet). */
export type HerbStage = 'seeds' | 'small-sprout' | 'large-sprout' | 'cut-sprout';

/** The fenced lot of each time-based crop site. */
function cropLot(siteId: string): Pick<FarmLot, 'min' | 'max' | 'gate'> | undefined {
  const farm = (name: string) => STEPPE_TOWN_FARMS.find((f) => f.name === name);
  switch (siteId) {
    case 'steppe-sunroot': return farm('Sunroot Field');
    case 'steppe-saffron': return farm('Saffron Field');
    case 'steppe-terraces': return farm('East Terraces');
    case 'frost-herb': return FROSTVEIL_LOTS.find((l) => l.kind === 'crop');
    default: return undefined;
  }
}

const sumMs = (c: Clip, n: number) => c.durationMs.slice(0, n).reduce((a, b) => a + b, 0);
/** Seeds land on the plant clip's release frame; the harvest lands on the chop clip's impact frame. */
const PLANT_RELEASE_MS = sumMs(FARMER.plant, (FARMER.plant as Clip & { releaseIndex?: number }).releaseIndex ?? 3);
const CHOP_IMPACT_MS = sumMs(FARMER.chop, FARMER.chop.impactIndex ?? 3);
/** Sowing spreads from the lot's gate across the rest of the field once a farmer starts. */
export const SOW_MS_PER_TILE = 1500;
/** Each growth stage of the field's other plots. */
export const FIELD_STAGE_MS = 25_000;

/** One worked plot's state `t` ms into its item of `D` ms (planted after `walkMs`, harvested at the end). */
function workedPlot(t: number, D: number, walkMs: number): HerbStage | null {
  if (t < 0) return null;
  if (t >= D) return 'cut-sprout';
  const plantAt = walkMs + PLANT_RELEASE_MS;
  const chopAt = D - CHOP_MS + CHOP_IMPACT_MS;
  if (t < plantAt) return null;
  if (t >= chopAt) return 'cut-sprout';
  const f = (t - plantAt) / Math.max(1, chopAt - plantAt);
  return f < 1 / 3 ? 'seeds' : f < 2 / 3 ? 'small-sprout' : 'large-sprout';
}

/** The plots one farmer is working on its lane right now, from the same clock as `sitePose`. */
function farmerPlots(w: RentedWorker, map: OverworldMap, slot: number, nowMs: number, out: Map<string, HerbStage | null>): void {
  const site = w.siteId ? SITE_BY_ID[w.siteId] : undefined;
  if (!site || site.kind !== 'crop') return;
  const lanes = siteLanes(map, site.id);
  if (!lanes.length) return;
  const lane = lanes[slot % lanes.length];
  const D = siteIntervalMs(w);
  const elapsed = Math.max(0, Math.min(nowMs, w.expiresAtMs) - w.siteSinceMs);
  const walkIn = (j: number) => {
    if (j === 0) return 0;
    const a = lane[j % lane.length].pos;
    const b = lane[(j + lane.length - 1) % lane.length].pos;
    return Math.min(D * 0.3, (Math.hypot(a.gx - b.gx, a.gy - b.gy) / WALK_TILES_PER_S) * 1000);
  };
  const trip = storageTrip(map, site.id, lane);
  if (!trip) {
    const k = Math.floor(elapsed / D);
    out.set(cellKey(lane[k % lane.length].target), workedPlot(elapsed - k * D, D, walkIn(k > 0 ? 1 : 0)));
    return;
  }
  // Mirrors the load timing in `sitePose`.
  const T = D * CARRY_LIMIT;
  const t = elapsed - Math.floor(elapsed / T) * T;
  const speed = TRIP_TILES_PER_S / 1000;
  let outMs = trip.out.tiles / speed;
  let backMs = trip.back.tiles / speed;
  const budget = T * MAX_TRIP_SHARE - UNLOAD_MS;
  if (outMs + backMs > budget) {
    const k = budget / (outMs + backMs);
    outMs *= k;
    backMs *= k;
  }
  const per = (T - outMs - backMs - UNLOAD_MS) / CARRY_LIMIT;
  for (let j = 0; j < CARRY_LIMIT; j++) {
    out.set(cellKey(lane[j % lane.length].target), workedPlot(t - outMs - j * per, per, walkIn(j)));
  }
}

/**
 * What each herb plot on `map` shows at `nowMs`, keyed by cell; a plot that is absent (or null)
 * is bare soil. A field stays bare until a rented farmer starts working it. From then its plots
 * are sown outward from the gate and grow seeds → small → large sprout, while the plots each
 * farmer is tending follow its own plant, grow and harvest cycle. When the last farmer leaves,
 * the field is bare again.
 */
export function herbPlots(workers: readonly RentedWorker[], map: OverworldMap, nowMs: number): Map<string, HerbStage | null> {
  const out = new Map<string, HerbStage | null>();
  const crew = siteCrew(workers, map.id, nowMs).filter(({ worker }) => SITE_BY_ID[worker.siteId!]?.kind === 'crop');
  if (!crew.length) return out;
  const startBySite = new Map<string, number>();
  for (const { worker } of crew) {
    startBySite.set(worker.siteId!, Math.min(startBySite.get(worker.siteId!) ?? Infinity, worker.siteSinceMs));
  }
  for (const [siteId, since] of startBySite) {
    const lot = cropLot(siteId);
    if (!lot) continue;
    const age = nowMs - since;
    for (const st of map.structures ?? []) {
      if (st.kind !== 'crop') continue;
      const { gx, gy } = st.at;
      if (gx < lot.min.gx || gx > lot.max.gx || gy < lot.min.gy || gy > lot.max.gy) continue;
      const grown = age - (Math.abs(gx - lot.gate.gx) + Math.abs(gy - lot.gate.gy)) * SOW_MS_PER_TILE;
      out.set(cellKey(st.at), grown < 0 ? null
        : grown < FIELD_STAGE_MS ? 'seeds'
          : grown < 2 * FIELD_STAGE_MS ? 'small-sprout' : 'large-sprout');
    }
  }
  for (const { worker, slot } of crew) farmerPlots(worker, map, slot, nowMs, out);
  return out;
}
