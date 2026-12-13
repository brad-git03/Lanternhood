// Farmers working Lanternhold's lots. Phaser-free and stepped on a fixed clock.
// Crop lots: plant an empty plot (plant clip, seeds land on frame 3), the crop grows
// seeds → small → large sprout, then the farmer harvests it (chop clip, cut on frame 3)
// and the chopped sprouts become an herb. Wood lots: three chops take an oak to half-cut,
// three more to logs, the logs become a log item, and the oak regrows. Timings and yields
// are provisional.
import farmerKit from '../../assets/characters/farmer/farmer-animation.json';
import fishermanKit from '../../assets/characters/fisherman/fisherman-animation.json';
import { clipLengthMs, impactTimeMs, type ClipDef, type Direction } from './clips';
import { facingFromGridDelta, type GridPoint } from './iso';
import { findPath } from './pathing';
import { nextRandom } from './rng';
import { cellKey, type Cell } from './room';
import { TOWN, type TownLayout, type WorkLot } from './town';

export type FarmerAction = 'idle' | 'walk' | 'plant' | 'chop';
export type FishermanAction = 'idle' | 'walk' | 'cast' | 'fish' | 'caught' | 'reel';
export const FARMER_CLIPS = farmerKit.clips as unknown as Record<FarmerAction, ClipDef & { releaseIndex?: number }>;
export const FISHERMAN_CLIPS = fishermanKit.clips as unknown as Record<FishermanAction, ClipDef>;
export const PLANT_MS = clipLengthMs(FARMER_CLIPS.plant);
export const PLANT_CUE_MS = impactTimeMs({ ...FARMER_CLIPS.plant, impactIndex: FARMER_CLIPS.plant.releaseIndex });
export const CHOP_MS = clipLengthMs(FARMER_CLIPS.chop);
export const CHOP_CUE_MS = impactTimeMs(FARMER_CLIPS.chop);

export const WORK_RULES = {
  /** Farmers living in Lanternhold. */
  farmers: 2,
  /** Fishermen living in Lanternhold. */
  fishermen: 1,
  /** Time in each visual growth stage (actual gathering runs on the unified clock in workers.ts). */
  growStageMs: 12_000,
  /** Chopped sprouts or logs wait this long before the item is collected. */
  pickupMs: 700,
  chopsPerStage: 3,
  regrowMs: 12_000,
  moveSpeed: 1.6,
  carryLimit: 3,
  /** Paid contracts no longer take random 10-30 min rests. */
  restChance: 0,
  restMinMs: 10 * 60_000,
  restMaxMs: 30 * 60_000,
  /** Time spent waiting for a bite before a fish is hooked. */
  fishWaitMs: 4000,
  /** Caught wiggle duration (matches fisherman-animation.json line.caught.durationMs). */
  caughtMs: fishermanKit.line.caught.durationMs,
} as const;

export type GoodsId = 'redHerb' | 'blueHerb' | 'woodLog' | 'oakLog' | 'salmon' | 'goldSalmon';
export interface WorkerBonus { yieldPct: number; speedPct: number; }
export interface WorkerRest { startedAtMs: number; endsAtMs: number }
type WorkerGoods = { lotId: string; spot: number; item: GoodsId };
interface WorkerLoad {
  carried: WorkerGoods[];
  returning: boolean;
  rest: WorkerRest | null;
}
export type PlotState = 'empty' | 'seeds' | 'small-sprout' | 'large-sprout' | 'sprout-chops';
export type TreeState = 'full' | 'half-cut' | 'logs' | 'regrowing';

export interface Plot { cell: Cell; state: PlotState; stateMs: number; herb: 'redHerb' | 'blueHerb' }
export interface Tree { cell: Cell; state: TreeState; stateMs: number; hits: number; log: 'woodLog' | 'oakLog' }

export interface Farmer extends WorkerLoad {
  id: string;
  lotId: string | null;
  pos: GridPoint;
  facing: Direction;
  action: FarmerAction;
  actionMs: number;
  walkMs: number;
  route: GridPoint[];
  /** Spot index being worked in the lot. */
  target: number | null;
  cueDone: boolean;
  pickup: (WorkerGoods & { atMs: number }) | null;
}

export interface Fisherman extends WorkerLoad {
  id: string;
  lotId: string | null;
  pos: GridPoint;
  facing: Direction;
  action: FishermanAction;
  actionMs: number;
  walkMs: number;
  route: GridPoint[];
  spot: number;
  catches: number;
  caughtItem: 'salmon' | 'goldSalmon';
  cueDone: boolean;
}

export type WorkEvent =
  | { t: number; type: 'plant'; farmer: string; lotId: string; spot: number }
  | { t: number; type: 'harvest-cut'; farmer: string; lotId: string; spot: number }
  | { t: number; type: 'chop'; farmer: string; lotId: string; spot: number; stateAfter: TreeState }
  | ({ t: number; type: 'pickup' } & WorkerGoods)
  | ({ t: number; type: 'goods'; workerId: string } & WorkerGoods)
  | { t: number; type: 'rest'; workerId: string; rest: WorkerRest };

export interface TownWork {
  timeMs: number;
  nowMs: number;
  rngState: number;
  plots: Record<string, Plot[]>;
  trees: Record<string, Tree[]>;
  farmers: Farmer[];
  fishermen: Fisherman[];
  events: WorkEvent[];
}

/** Where farmers wait when unassigned: beside the storage house door. */
export const FARMER_HOME: Cell = { gx: 17, gy: 15 };
export const FISHERMAN_HOME: Cell = { gx: 17, gy: 16 };

export function createTownWork(
  assignments: Record<string, string | null> = {}, town: TownLayout = TOWN,
  { rests = {}, nowMs = 0, seed = 1, roster }: {
    rests?: Readonly<Record<string, WorkerRest>>; nowMs?: number; seed?: number;
    /** Worker ids living in town. Defaults to the starter crew plus any assigned ids. */
    roster?: readonly string[];
  } = {},
): TownWork {
  const plots: Record<string, Plot[]> = {};
  const trees: Record<string, Tree[]> = {};
  for (const lot of town.lots) {
    if (lot.kind === 'crop') {
      plots[lot.id] = lot.spots.map((cell, i) => ({ cell, state: 'empty', stateMs: 0, herb: i % 2 ? 'blueHerb' : 'redHerb' }));
    } else if (lot.kind === 'wood') {
      trees[lot.id] = lot.spots.map((cell, i) => ({ cell, state: 'full', stateMs: 0, hits: 0, log: i % 2 ? 'oakLog' : 'woodLog' }));
    }
  }
  const ids = roster ?? [...new Set([...DEFAULT_CREW, ...Object.keys(assignments)])];
  const work: TownWork = { timeMs: 0, nowMs, rngState: seed, plots, trees, farmers: [], fishermen: [], events: [] };
  for (const id of ids) addWorker(work, id, assignments[id] ?? null, rests[id]?.endsAtMs > nowMs ? rests[id] : null);
  return work;
}

const DEFAULT_CREW = [
  ...Array.from({ length: WORK_RULES.farmers }, (_, i) => `farmer-${i + 1}`),
  ...Array.from({ length: WORK_RULES.fishermen }, (_, i) => `fisherman-${i + 1}`),
];

/** Farmers fill the storage yard from FARMER_HOME east, wrapping onto the next row. */
const farmerHomeAt = (i: number): Cell => ({ gx: FARMER_HOME.gx + (i % 2), gy: FARMER_HOME.gy + Math.floor(i / 2) });

function addWorker(work: TownWork, id: string, lotId: string | null, rest: WorkerRest | null): void {
  const load: WorkerLoad = { carried: [], returning: false, rest };
  if (id.startsWith('fisherman-')) {
    const i = work.fishermen.length;
    work.fishermen.push({
      ...load, id, lotId,
      pos: { gx: FISHERMAN_HOME.gx + 0.5, gy: FISHERMAN_HOME.gy + 0.5 },
      facing: 'se', action: 'idle', actionMs: 0, walkMs: 0, route: [], spot: i, catches: 0, caughtItem: 'salmon', cueDone: false,
    });
  } else if (id.startsWith('farmer-')) {
    const home = farmerHomeAt(work.farmers.length);
    work.farmers.push({
      ...load, id, lotId,
      pos: { gx: home.gx + 0.5, gy: home.gy + 0.5 },
      facing: 'se', action: 'idle', actionMs: 0, walkMs: 0, route: [], target: null, cueDone: false, pickup: null,
    });
  }
}

/**
 * Match the live workers to the save's roster: add newly hired workers at home, remove
 * dismissed or expired ones (and anything they were carrying), and apply assignments.
 */
export function syncTownRoster(
  work: TownWork, assignments: Readonly<Record<string, string | null>>, rests: Readonly<Record<string, WorkerRest>> = {},
): void {
  work.farmers = work.farmers.filter((f) => f.id in assignments);
  work.fishermen = work.fishermen.filter((f) => f.id in assignments);
  for (const [id, lotId] of Object.entries(assignments)) {
    const known = work.farmers.some((f) => f.id === id) || work.fishermen.some((f) => f.id === id);
    if (!known) addWorker(work, id, lotId, rests[id]?.endsAtMs > work.nowMs ? rests[id] : null);
    else assignFarmer(work, id, lotId);
  }
}

const lotById = (town: TownLayout, id: string | null) => town.lots.find((l) => l.id === id);
const cellOfPos = (p: GridPoint): Cell => ({ gx: Math.floor(p.gx), gy: Math.floor(p.gy) });
const NEIGHBOURS: Cell[] = [{ gx: 0, gy: 1 }, { gx: 0, gy: -1 }, { gx: 1, gy: 0 }, { gx: -1, gy: 0 }];
const farmerHome = (work: TownWork, id: string): Cell => farmerHomeAt(Math.max(0, work.farmers.findIndex((f) => f.id === id)));

/** Assign a farmer or fisherman to a lot (or null to send them home). Takes effect at their next decision. */
export function assignFarmer(work: TownWork, farmerId: string, lotId: string | null): void {
  const f = work.farmers.find((x) => x.id === farmerId) ?? work.fishermen.find((x) => x.id === farmerId);
  if (!f || f.lotId === lotId) return;
  f.lotId = lotId;
  if (f.returning) return;
  if ('target' in f) {
    f.target = null;
    if (f.action === 'idle' || f.action === 'walk') { f.route = []; f.action = 'idle'; }
  } else if (f.action === 'idle' || f.action === 'walk') {
    f.route = []; f.action = 'idle';
  }
}

function walkTo(town: TownLayout, f: { pos: GridPoint; route: GridPoint[]; action: string }, goal: Cell): boolean {
  const here = cellOfPos(f.pos);
  if (here.gx === goal.gx && here.gy === goal.gy) { f.route = []; return true; }
  const path = findPath({ bounds: { minGx: 0, maxGx: town.size - 1, minGy: 0, maxGy: town.size - 1 }, walls: [] },
    here, goal, (c) => town.blocked.has(cellKey(c)));
  if (!path) return false;
  f.route = path;
  f.action = 'walk';
  return true;
}

function advanceWorker(f: Farmer | Fisherman, dt: number): void {
  f.walkMs += dt;
  let budget = (WORK_RULES.moveSpeed * dt) / 1000;
  while (budget > 0 && f.route.length) {
    const next = f.route[0];
    const dx = next.gx - f.pos.gx;
    const dy = next.gy - f.pos.gy;
    const d = Math.hypot(dx, dy);
    if (d > 1e-9) f.facing = facingFromGridDelta(dx, dy, f.facing);
    if (d <= budget) { f.pos = { ...next }; f.route.shift(); budget -= d; }
    else { f.pos = { gx: f.pos.gx + (dx / d) * budget, gy: f.pos.gy + (dy / d) * budget }; budget = 0; }
  }
  if (!f.route.length) { f.action = 'idle'; f.walkMs = 0; }
}

function collect(work: TownWork, f: WorkerLoad, goods: WorkerGoods): void {
  f.carried.push(goods);
  work.events.push({ ...goods, t: work.timeMs, type: 'pickup' });
}

/** Returns true while the worker is sleeping, delivering a load, or walking to storage. */
function stepDelivery(
  work: TownWork, town: TownLayout, f: Farmer | Fisherman, home: Cell, dt: number, bonus?: WorkerBonus,
): boolean {
  if (f.rest && work.nowMs < f.rest.endsAtMs) return true;
  f.rest = null;
  if (!f.returning) return false;
  if (f.action === 'walk') advanceWorker(f, dt);
  if (f.action === 'walk') return true;
  const here = cellOfPos(f.pos);
  if (here.gx !== home.gx || here.gy !== home.gy) {
    walkTo(town, f, home);
    return true;
  }
  const yieldPct = Math.max(0, bonus?.yieldPct ?? 0);
  for (const goods of f.carried) {
    work.events.push({ ...goods, t: work.timeMs, type: 'goods', workerId: f.id });
    if (yieldPct > 0) {
      let extra = Math.floor(yieldPct / 100);
      const rem = yieldPct % 100;
      if (rem > 0) {
        const roll = nextRandom(work.rngState);
        work.rngState = roll.state;
        if (roll.value * 100 < rem) extra += 1;
      }
      for (let i = 0; i < extra; i++) {
        work.events.push({ ...goods, t: work.timeMs, type: 'goods', workerId: f.id });
      }
    }
  }
  f.carried = [];
  f.returning = false;
  const chance = nextRandom(work.rngState);
  work.rngState = chance.state;
  if (chance.value < WORK_RULES.restChance) {
    const duration = nextRandom(work.rngState);
    work.rngState = duration.state;
    const ms = WORK_RULES.restMinMs + Math.floor(duration.value * (WORK_RULES.restMaxMs - WORK_RULES.restMinMs + 1));
    const rest = { startedAtMs: work.nowMs, endsAtMs: work.nowMs + ms };
    f.rest = rest;
    work.events.push({ t: work.timeMs, type: 'rest', workerId: f.id, rest });
  }
  return true;
}

/** A walkable cell beside a spot, nearest to the farmer. */
function standCell(town: TownLayout, f: Farmer, spot: Cell, lot: WorkLot): Cell | null {
  let best: Cell | null = null;
  let bestD = Infinity;
  for (const o of NEIGHBOURS) {
    const c = { gx: spot.gx + o.gx, gy: spot.gy + o.gy };
    if (town.blocked.has(cellKey(c))) continue;
    if (c.gx < lot.min.gx || c.gx > lot.max.gx || c.gy < lot.min.gy || c.gy > lot.max.gy) continue;
    // Crop plots: stand in the furrow between rows, not on another plot.
    if (lot.kind === 'crop' && lot.spots.some((s) => s.gx === c.gx && s.gy === c.gy)) continue;
    const d = Math.abs(c.gx + 0.5 - f.pos.gx) + Math.abs(c.gy + 0.5 - f.pos.gy);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

/** Next spot needing work: plant or harvest a plot; chop a standing oak. */
function nextJob(work: TownWork, lot: WorkLot): number | null {
  if (lot.kind === 'crop') {
    const plots = work.plots[lot.id];
    const ripe = plots.findIndex((p) => p.state === 'large-sprout');
    if (ripe >= 0) return ripe;
    const empty = plots.findIndex((p) => p.state === 'empty');
    return empty >= 0 ? empty : null;
  }
  const trees = work.trees[lot.id];
  const busy = trees.findIndex((t) => t.state === 'half-cut');
  if (busy >= 0) return busy;
  const full = trees.findIndex((t) => t.state === 'full');
  return full >= 0 ? full : null;
}

function claimed(work: TownWork, f: Farmer, idx: number): boolean {
  return work.farmers.some((o) => o !== f && o.lotId === f.lotId && o.target === idx);
}

function decide(work: TownWork, town: TownLayout, f: Farmer): void {
  const lot = lotById(town, f.lotId);
  if (f.pickup) return;
  if (f.carried.length >= WORK_RULES.carryLimit || (!lot && f.carried.length)) {
    f.target = null;
    f.returning = true;
    return;
  }
  if (!lot) {
    f.target = null;
    const here = cellOfPos(f.pos);
    const home = farmerHome(work, f.id);
    if (here.gx !== home.gx || here.gy !== home.gy) walkTo(town, f, home);
    return;
  }
  let job = nextJob(work, lot);
  if (job !== null && claimed(work, f, job)) {
    // Two farmers on one lot take different spots.
    const list = lot.kind === 'crop' ? work.plots[lot.id] : work.trees[lot.id];
    job = null;
    for (let i = 0; i < list.length; i++) {
      const s = list[i] as Plot | Tree;
      const wants = lot.kind === 'crop' ? (s.state === 'empty' || s.state === 'large-sprout') : (s.state === 'full' || s.state === 'half-cut');
      if (wants && !claimed(work, f, i)) { job = i; break; }
    }
  }
  if (job === null) {
    f.target = null;
    if (f.carried.length) { f.returning = true; return; }
    const here = cellOfPos(f.pos);
    if (here.gx !== lot.gate.gx || here.gy !== lot.gate.gy) walkTo(town, f, lot.gate);
    return;
  }
  const spot = lot.spots[job];
  const stand = standCell(town, f, spot, lot);
  if (!stand) return;
  f.target = job;
  const here = cellOfPos(f.pos);
  if (here.gx === stand.gx && here.gy === stand.gy) startWork(work, lot, f, job);
  else walkTo(town, f, stand);
}

function startWork(work: TownWork, lot: WorkLot, f: Farmer, idx: number): void {
  const spot = lot.spots[idx];
  f.facing = facingFromGridDelta(spot.gx + 0.5 - f.pos.gx, spot.gy + 0.5 - f.pos.gy, f.facing);
  const plot = lot.kind === 'crop' ? work.plots[lot.id][idx] : null;
  f.action = plot && plot.state === 'empty' ? 'plant' : 'chop';
  f.actionMs = 0;
  f.cueDone = false;
}

function stepFarmer(work: TownWork, town: TownLayout, f: Farmer, dt: number, bonus?: WorkerBonus): void {
  if (stepDelivery(work, town, f, farmerHome(work, f.id), dt, bonus)) return;
  if (f.pickup && work.timeMs >= f.pickup.atMs) {
    collect(work, f, { lotId: f.pickup.lotId, spot: f.pickup.spot, item: f.pickup.item });
    f.pickup = null;
  }
  if (f.action === 'walk') {
    advanceWorker(f, dt);
    if (!f.route.length) decide(work, town, f);
    return;
  }
  if (f.action === 'plant' || f.action === 'chop') {
    f.actionMs += dt;
    const lot = lotById(town, f.lotId);
    const cue = f.action === 'plant' ? PLANT_CUE_MS : CHOP_CUE_MS;
    if (lot && f.target !== null && !f.cueDone && f.actionMs >= cue) {
      f.cueDone = true;
      resolveCue(work, lot, f, f.target);
    }
    if (f.actionMs >= (f.action === 'plant' ? PLANT_MS : CHOP_MS)) {
      f.action = 'idle';
      decide(work, town, f);
    }
    return;
  }
  decide(work, town, f);
}

function resolveCue(work: TownWork, lot: WorkLot, f: Farmer, idx: number): void {
  if (lot.kind === 'crop') {
    const p = work.plots[lot.id][idx];
    if (f.action === 'plant' && p.state === 'empty') {
      p.state = 'seeds'; p.stateMs = 0;
      work.events.push({ t: work.timeMs, type: 'plant', farmer: f.id, lotId: lot.id, spot: idx });
    } else if (f.action === 'chop' && p.state === 'large-sprout') {
      p.state = 'sprout-chops'; p.stateMs = 0;
      f.pickup = { lotId: lot.id, spot: idx, item: p.herb, atMs: work.timeMs + WORK_RULES.pickupMs };
      work.events.push({ t: work.timeMs, type: 'harvest-cut', farmer: f.id, lotId: lot.id, spot: idx });
      f.target = null;
    }
    return;
  }
  const t = work.trees[lot.id][idx];
  if (t.state !== 'full' && t.state !== 'half-cut') return;
  t.hits++;
  if (t.hits >= WORK_RULES.chopsPerStage) {
    t.hits = 0;
    t.state = t.state === 'full' ? 'half-cut' : 'logs';
    t.stateMs = 0;
    if (t.state === 'logs') {
      f.pickup = { lotId: lot.id, spot: idx, item: t.log, atMs: work.timeMs + WORK_RULES.pickupMs };
      f.target = null;
    }
  }
  work.events.push({ t: work.timeMs, type: 'chop', farmer: f.id, lotId: lot.id, spot: idx, stateAfter: t.state });
}

/** Growth, pickups and regrowth on the fixed clock. */
function stepGrowth(work: TownWork, dt: number): void {
  for (const plots of Object.values(work.plots)) {
    for (const p of plots) {
      p.stateMs += dt;
      if (p.state === 'seeds' && p.stateMs >= WORK_RULES.growStageMs) { p.state = 'small-sprout'; p.stateMs = 0; }
      else if (p.state === 'small-sprout' && p.stateMs >= WORK_RULES.growStageMs) { p.state = 'large-sprout'; p.stateMs = 0; }
      else if (p.state === 'sprout-chops' && p.stateMs >= WORK_RULES.pickupMs) {
        p.state = 'empty'; p.stateMs = 0;
      }
    }
  }
  for (const trees of Object.values(work.trees)) {
    for (const t of trees) {
      t.stateMs += dt;
      if (t.state === 'logs' && t.stateMs >= WORK_RULES.pickupMs) {
        t.state = 'regrowing'; t.stateMs = 0;
      } else if (t.state === 'regrowing' && t.stateMs >= WORK_RULES.regrowMs) {
        t.state = 'full'; t.stateMs = 0;
      }
    }
  }
}

const CAST_MS = clipLengthMs(FISHERMAN_CLIPS.cast);
const REEL_MS = clipLengthMs(FISHERMAN_CLIPS.reel);
const REEL_STOW_MS = impactTimeMs({ ...FISHERMAN_CLIPS.reel, impactIndex: fishermanKit.line.reel.stowIndex });

function stepFisherman(work: TownWork, town: TownLayout, f: Fisherman, dt: number, bonus?: WorkerBonus): void {
  if (stepDelivery(work, town, f, FISHERMAN_HOME, dt, bonus)) return;
  if (f.action === 'walk') {
    advanceWorker(f, dt);
    return;
  }
  const lot = lotById(town, f.lotId);
  if (!lot || lot.kind !== 'fish') {
    if (f.action !== 'idle') { f.action = 'idle'; f.actionMs = 0; }
    if (f.carried.length) { f.returning = true; return; }
    const home = FISHERMAN_HOME;
    const here = cellOfPos(f.pos);
    if (here.gx !== home.gx || here.gy !== home.gy) walkTo(town, f, home);
    return;
  }
  const spotCell = lot.spots[f.spot % lot.spots.length];
  if (f.action === 'idle') {
    const here = cellOfPos(f.pos);
    if (here.gx !== spotCell.gx || here.gy !== spotCell.gy) { walkTo(town, f, spotCell); return; }
    f.facing = 'sw';
    f.action = 'cast';
    f.actionMs = 0;
    f.cueDone = false;
    return;
  }
  f.actionMs += dt;
  if (f.action === 'cast' && f.actionMs >= CAST_MS) {
    f.action = 'fish';
    f.actionMs = 0;
  } else if (f.action === 'fish' && f.actionMs >= WORK_RULES.fishWaitMs) {
    f.catches++;
    f.caughtItem = f.catches % 4 === 0 ? 'goldSalmon' : 'salmon';
    f.action = 'caught';
    f.actionMs = 0;
  } else if (f.action === 'caught' && f.actionMs >= WORK_RULES.caughtMs) {
    f.action = 'reel';
    f.actionMs = 0;
    f.cueDone = false;
  } else if (f.action === 'reel') {
    if (!f.cueDone && f.actionMs >= REEL_STOW_MS) {
      f.cueDone = true;
      collect(work, f, { lotId: lot.id, spot: f.spot % lot.spots.length, item: f.caughtItem });
    }
    if (f.actionMs >= REEL_MS) {
      f.action = 'idle';
      f.actionMs = 0;
      f.returning = f.carried.length >= WORK_RULES.carryLimit;
    }
  }
}

export function stepTownWork(
  work: TownWork,
  dt: number,
  town: TownLayout = TOWN,
  nowMs = work.nowMs + dt,
  bonuses: Record<string, WorkerBonus> = {},
): void {
  work.timeMs += dt;
  work.nowMs = nowMs;
  stepGrowth(work, dt);
  for (const f of work.farmers) {
    const bonus = bonuses[f.id];
    const speedScale = 1 + Math.max(0, bonus?.speedPct ?? 0) / 100;
    stepFarmer(work, town, f, dt * speedScale, bonus);
  }
  for (const fm of work.fishermen) {
    const bonus = bonuses[fm.id];
    const speedScale = 1 + Math.max(0, bonus?.speedPct ?? 0) / 100;
    stepFisherman(work, town, fm, dt * speedScale, bonus);
  }
}

/** Frame index for a farmer's current clip. */
export function farmerFrame(f: Farmer, idleMs = 0): { action: FarmerAction; index: number } {
  const clip = FARMER_CLIPS[f.action];
  const t = f.action === 'walk' ? f.walkMs : f.action === 'idle' ? idleMs : f.actionMs;
  let idx = 0;
  if (clip.framesPerDirection > 1) {
    const len = clipLengthMs(clip);
    let tt = clip.playback === 'loop' ? t % len : Math.min(t, len - 1);
    for (idx = 0; idx < clip.framesPerDirection - 1; idx++) {
      if (tt < clip.durationMs[idx]) break;
      tt -= clip.durationMs[idx];
    }
  }
  return { action: f.action, index: idx };
}

/** Frame index for a fisherman's current clip. */
export function fishermanFrame(f: Fisherman, idleMs = 0): { action: FishermanAction; index: number } {
  const clip = FISHERMAN_CLIPS[f.action];
  const t = f.action === 'walk' ? f.walkMs : f.action === 'idle' ? idleMs : f.actionMs;
  let idx = 0;
  if (clip.framesPerDirection > 1) {
    const len = clipLengthMs(clip);
    let tt = clip.playback === 'loop' ? t % len : Math.min(t, len - 1);
    for (idx = 0; idx < clip.framesPerDirection - 1; idx++) {
      if (tt < clip.durationMs[idx]) break;
      tt -= clip.durationMs[idx];
    }
  }
  return { action: f.action, index: idx };
}
