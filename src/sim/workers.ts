// Rented workers: contracts, unique traits, work sites across maps, and time-based gathering.
// Lanternhold's lots are worked live by the on-map simulation (townWork.ts) while the town is
// on screen. Every other site gathers on elapsed real time, so it also catches up offline.
// Prices, durations, intervals, capacity and trait values are provisional balance defaults.
import { nextRandom, seedFromString } from './rng';
import type { GoodsId, WorkerBonus } from './townWork';

export type WorkerKind = 'farmer' | 'fisherman' | 'miner';
export type WorkMaterial = GoodsId | 'cyanCrystal' | 'purpleCrystal';
export const WORK_MATERIALS: readonly WorkMaterial[] = [
  'redHerb', 'blueHerb', 'woodLog', 'oakLog', 'salmon', 'goldSalmon', 'cyanCrystal', 'purpleCrystal',
];

export const WORKER_KINDS: readonly WorkerKind[] = ['farmer', 'fisherman', 'miner'];
export const WORKER_KIND_LABELS: Record<WorkerKind, string> = { farmer: 'Farmer', fisherman: 'Fisherman', miner: 'Miner' };

/** Maximum workers under contract at once. */
export const WORKER_CAPACITY = 5;
/** Items a worker carries before walking them to the town storage house (matches Lanternhold). */
export const CARRY_LIMIT = 3;
/** Maps whose time-based sites deliver to a storage house (Lanternhold's live lots do it in `townWork`). */
export const STORAGE_MAPS: ReadonlySet<string> = new Set(['steppetown', 'frostveiltown']);
/** Chance a newly rented worker arrives with a unique trait. */
export const TRAIT_CHANCE = 0.2;
/** Free starter contracts given to new and migrated saves. */
export const STARTER_CONTRACT_MS = 24 * 60 * 60_000;

export interface RentalOffer { kind: WorkerKind; price: number; durationMs: number; gathers: string }
export const RENTAL_OFFERS: Record<WorkerKind, RentalOffer> = {
  farmer: { kind: 'farmer', price: 20, durationMs: 2 * 60 * 60_000, gathers: 'Herbs & Logs' },
  fisherman: { kind: 'fisherman', price: 24, durationMs: 2 * 60 * 60_000, gathers: 'Salmon' },
  miner: { kind: 'miner', price: 40, durationMs: 2 * 60 * 60_000, gathers: 'Crystals' },
};

export interface WorkerTrait {
  id: string;
  name: string;
  description: string;
  kinds: readonly WorkerKind[];
  bonus: WorkerBonus;
}

export const WORKER_TRAITS: readonly WorkerTrait[] = [
  { id: 'green-thumb', name: 'Green Thumb', description: 'Coaxes extra herbs and logs out of every lot.', kinds: ['farmer'], bonus: { yieldPct: 30, speedPct: 0 } },
  { id: 'early-riser', name: 'Early Riser', description: 'Starts before dawn and works noticeably faster.', kinds: ['farmer'], bonus: { yieldPct: 0, speedPct: 25 } },
  { id: 'lucky-angler', name: 'Lucky Angler', description: 'Fish practically leap into the basket.', kinds: ['fisherman'], bonus: { yieldPct: 40, speedPct: 0 } },
  { id: 'patient-line', name: 'Patient Line', description: 'Reads the water well and lands catches sooner.', kinds: ['fisherman'], bonus: { yieldPct: 0, speedPct: 30 } },
  { id: 'prospector', name: 'Prospector', description: 'Finds the richest seams in any vein.', kinds: ['miner'], bonus: { yieldPct: 40, speedPct: 0 } },
  { id: 'iron-arms', name: 'Iron Arms', description: 'Swings the pick harder and longer.', kinds: ['miner'], bonus: { yieldPct: 0, speedPct: 30 } },
  { id: 'tireless', name: 'Tireless', description: 'Never seems to slow down. Faster and more productive.', kinds: ['farmer', 'fisherman', 'miner'], bonus: { yieldPct: 15, speedPct: 15 } },
];
export const TRAIT_BY_ID: Readonly<Record<string, WorkerTrait>> = Object.fromEntries(WORKER_TRAITS.map((t) => [t.id, t]));

export type WorkMapId = 'town' | 'steppetown' | 'frostveiltown' | 'crypt';
export interface WorkMap { id: WorkMapId; name: string; unlockHint?: string }
export const WORK_MAPS: readonly WorkMap[] = [
  { id: 'town', name: 'Lanternhold' },
  { id: 'steppetown', name: 'Steppe Town' },
  { id: 'frostveiltown', name: 'Frostveil Town' },
  { id: 'crypt', name: 'The Crypt', unlockHint: 'Clear Crypt Level 1' },
];

export type SiteKind = 'crop' | 'wood' | 'fish' | 'ore';
export interface WorkSite {
  id: string;
  mapId: WorkMapId;
  name: string;
  kind: SiteKind;
  /** Lanternhold lots are worked by the live town simulation instead of elapsed time. */
  live?: boolean;
  /** Time-based sites: ms per gathered item before speed bonuses. */
  intervalMs: number;
}

export const SITE_WORKER: Record<SiteKind, WorkerKind> = { crop: 'farmer', wood: 'farmer', fish: 'fisherman', ore: 'miner' };

export const WORK_SITES: readonly WorkSite[] = [
  { id: 'herb-field', mapId: 'town', name: 'Herb Field', kind: 'crop', live: true, intervalMs: 90_000 },
  { id: 'oak-grove', mapId: 'town', name: 'Oak Grove', kind: 'wood', live: true, intervalMs: 75_000 },
  { id: 'river-bank', mapId: 'town', name: 'River Bank', kind: 'fish', live: true, intervalMs: 60_000 },
  { id: 'steppe-sunroot', mapId: 'steppetown', name: 'Sunroot Field', kind: 'crop', intervalMs: 90_000 },
  { id: 'steppe-saffron', mapId: 'steppetown', name: 'Saffron Field', kind: 'crop', intervalMs: 90_000 },
  { id: 'steppe-terraces', mapId: 'steppetown', name: 'East Terraces', kind: 'crop', intervalMs: 90_000 },
  { id: 'steppe-oasis', mapId: 'steppetown', name: 'Palm Oasis', kind: 'fish', intervalMs: 60_000 },
  { id: 'steppe-quarry', mapId: 'steppetown', name: 'Sunstone Quarry', kind: 'ore', intervalMs: 150_000 },
  { id: 'frost-herb', mapId: 'frostveiltown', name: 'Frostherb Field', kind: 'crop', intervalMs: 90_000 },
  { id: 'frost-grove', mapId: 'frostveiltown', name: 'Frostwood Grove', kind: 'wood', intervalMs: 75_000 },
  { id: 'frost-pond', mapId: 'frostveiltown', name: 'Frozen Pond', kind: 'fish', intervalMs: 60_000 },
  { id: 'frost-quarry', mapId: 'frostveiltown', name: 'Rimestone Quarry', kind: 'ore', intervalMs: 150_000 },
  { id: 'crypt-vein', mapId: 'crypt', name: 'Grave-Iron Vein', kind: 'ore', intervalMs: 120_000 },
];
export const SITE_BY_ID: Readonly<Record<string, WorkSite>> = Object.fromEntries(WORK_SITES.map((s) => [s.id, s]));

export interface RentedWorker {
  id: string;
  kind: WorkerKind;
  name: string;
  hiredAtMs: number;
  expiresAtMs: number;
  traitId: string | null;
  mapId: WorkMapId;
  siteId: string | null;
  /** When the worker started at its current time-based site. */
  siteSinceMs: number;
  /** Items already produced at the current site (time-based sites only). */
  produced: number;
  /** Contract ended; kept only until its unclaimed materials are claimed. */
  departed: boolean;
}

const NAMES = ['Bram', 'Odile', 'Tamsin', 'Ewan', 'Marta', 'Pell', 'Roan', 'Isolde', 'Garrick', 'Wren',
  'Hollis', 'Agna', 'Corwin', 'Mabry', 'Sefa', 'Tobin', 'Ysolt', 'Derrin', 'Lark', 'Fenna'];

/** Minimal view of the save the worker rules need (avoids a runtime import of progression). */
export interface WorkerSaveView {
  marks: number;
  cryptHighestCleared: number;
  town: {
    workers: Record<string, RentedWorker>;
    workerSeq: number;
    pendingGoods: Record<string, Partial<Record<WorkMaterial, number>>>;
    pendingStartedAtMs: number | null;
  };
}

export function isMapUnlocked(p: Pick<WorkerSaveView, 'cryptHighestCleared'>, mapId: WorkMapId): boolean {
  return mapId !== 'crypt' || p.cryptHighestCleared >= 1;
}

export function mapsForKind(kind: WorkerKind): WorkMap[] {
  return WORK_MAPS.filter((m) => WORK_SITES.some((s) => s.mapId === m.id && SITE_WORKER[s.kind] === kind));
}

export function sitesFor(kind: WorkerKind, mapId: WorkMapId): WorkSite[] {
  return WORK_SITES.filter((s) => s.mapId === mapId && SITE_WORKER[s.kind] === kind);
}

export function defaultMapFor(kind: WorkerKind): WorkMapId {
  return mapsForKind(kind)[0]?.id ?? 'town';
}

export function workerBonus(w: Pick<RentedWorker, 'traitId'>): WorkerBonus {
  const trait = w.traitId ? TRAIT_BY_ID[w.traitId] : undefined;
  return trait ? { ...trait.bonus } : { yieldPct: 0, speedPct: 0 };
}

export function activeWorkers(workers: Record<string, RentedWorker>): RentedWorker[] {
  return Object.values(workers).filter((w) => !w.departed);
}

export function workerKindOf(id: string): WorkerKind {
  return id.startsWith('fisherman-') ? 'fisherman' : id.startsWith('miner-') ? 'miner' : 'farmer';
}

export function createWorker(
  kind: WorkerKind, seq: number, nowMs: number, durationMs: number, traitId: string | null, name?: string,
): RentedWorker {
  return {
    id: `${kind}-${seq}`,
    kind,
    name: name ?? NAMES[(seq * 7 + kind.length) % NAMES.length],
    hiredAtMs: nowMs,
    expiresAtMs: nowMs + durationMs,
    traitId,
    mapId: defaultMapFor(kind),
    siteId: null,
    siteSinceMs: nowMs,
    produced: 0,
    departed: false,
  };
}

/** The free starter crew: two farmers and a fisherman in Lanternhold. */
export function starterCrew(nowMs: number): RentedWorker[] {
  return [
    createWorker('farmer', 1, nowMs, STARTER_CONTRACT_MS, null, 'Bram'),
    createWorker('farmer', 2, nowMs, STARTER_CONTRACT_MS, null, 'Odile'),
    { ...createWorker('fisherman', 1, nowMs, STARTER_CONTRACT_MS, null, 'Ewan') },
  ];
}

/** Pick a trait for a new rental from two uniform rolls in [0, 1). */
export function rollTrait(kind: WorkerKind, chanceRoll: number, pickRoll: number): string | null {
  if (chanceRoll >= TRAIT_CHANCE) return null;
  const pool = WORKER_TRAITS.filter((t) => t.kinds.includes(kind));
  return pool[Math.min(pool.length - 1, Math.floor(pickRoll * pool.length))]?.id ?? null;
}

type Result<T> = { ok: true; state: T; worker?: RentedWorker } | { ok: false; reason: string };

/** Rent a worker: debit Grave Marks, add the contract and roll its trait. */
export function rentWorker<T extends WorkerSaveView>(
  p: T, kind: WorkerKind, nowMs: number, rolls: [number, number],
): Result<T> {
  const offer = RENTAL_OFFERS[kind];
  if (!offer) return { ok: false, reason: 'unknown-offer' };
  if (activeWorkers(p.town.workers).length >= WORKER_CAPACITY) return { ok: false, reason: 'worker-limit-reached' };
  if (p.marks < offer.price) return { ok: false, reason: 'insufficient-marks' };
  const seq = p.town.workerSeq;
  const worker = createWorker(kind, seq, nowMs, offer.durationMs, rollTrait(kind, rolls[0], rolls[1]));
  return {
    ok: true,
    worker,
    state: {
      ...p,
      marks: p.marks - offer.price,
      town: { ...p.town, workerSeq: seq + 1, workers: { ...p.town.workers, [worker.id]: worker } },
    },
  };
}

/** Send a worker to a site on a map, or rest them there with a null site. */
export function assignWorker<T extends WorkerSaveView>(
  p: T, id: string, mapId: WorkMapId, siteId: string | null, nowMs: number,
): Result<T> {
  const w = p.town.workers[id];
  if (!w || w.departed) return { ok: false, reason: 'unknown-worker' };
  if (!WORK_MAPS.some((m) => m.id === mapId) || !mapsForKind(w.kind).some((m) => m.id === mapId)) {
    return { ok: false, reason: 'unknown-map' };
  }
  if (!isMapUnlocked(p, mapId)) return { ok: false, reason: 'map-locked' };
  if (siteId !== null) {
    const site = SITE_BY_ID[siteId];
    if (!site || site.mapId !== mapId) return { ok: false, reason: 'unknown-lot' };
    if (SITE_WORKER[site.kind] !== w.kind) return { ok: false, reason: 'incompatible-lot' };
  }
  if (w.mapId === mapId && w.siteId === siteId) return { ok: true, state: p };
  const next: RentedWorker = { ...w, mapId, siteId, siteSinceMs: nowMs, produced: 0 };
  return { ok: true, state: { ...p, town: { ...p.town, workers: { ...p.town.workers, [id]: next } } } };
}

/** Dismiss a worker now. Their unclaimed materials are lost. */
export function fireWorker<T extends WorkerSaveView>(p: T, id: string): Result<T> {
  if (!p.town.workers[id]) return { ok: false, reason: 'unknown-worker' };
  const workers = { ...p.town.workers };
  delete workers[id];
  const pendingGoods = { ...p.town.pendingGoods };
  delete pendingGoods[id];
  const hasPending = Object.keys(pendingGoods).length > 0;
  return {
    ok: true,
    state: {
      ...p,
      town: { ...p.town, workers, pendingGoods, pendingStartedAtMs: hasPending ? p.town.pendingStartedAtMs : null },
    },
  };
}

/** The item a time-based site yields for its n-th gather (0-based). */
export function siteItem(site: WorkSite, n: number): WorkMaterial {
  switch (site.kind) {
    case 'crop': return n % 2 ? 'blueHerb' : 'redHerb';
    case 'wood': return n % 2 ? 'oakLog' : 'woodLog';
    case 'fish': return n % 4 === 3 ? 'goldSalmon' : 'salmon';
    case 'ore': return n % 2 ? 'purpleCrystal' : 'cyanCrystal';
  }
}

/** Whether a site's gatherers carry loads to a storage house before they count. */
export const usesStorage = (site: WorkSite) => !site.live && STORAGE_MAPS.has(site.mapId);

/**
 * Items a time-based worker has earned by `nowMs`, capped at the contract end. Each item takes
 * one interval. At a town with a storage house, items count once a full load of `CARRY_LIMIT`
 * is stored (one load every `CARRY_LIMIT` intervals); when the contract ends, the load still
 * being carried counts too.
 */
export function itemsDue(w: RentedWorker, nowMs: number): number {
  const site = w.siteId ? SITE_BY_ID[w.siteId] : undefined;
  if (!site || site.live || w.departed) return 0;
  const end = Math.min(nowMs, w.expiresAtMs);
  const worked = Math.max(0, end - w.siteSinceMs);
  const interval = site.intervalMs / (1 + workerBonus(w).speedPct / 100);
  const gathered = Math.floor(worked / interval);
  const counted = usesStorage(site) && nowMs < w.expiresAtMs
    ? CARRY_LIMIT * Math.floor(worked / (interval * CARRY_LIMIT))
    : gathered;
  return Math.max(0, counted - w.produced);
}

/** Progress (0..1) toward a time-based worker's next item, or next stored load at a storage town. */
export function nextItemProgress(w: RentedWorker, nowMs: number): number {
  const site = w.siteId ? SITE_BY_ID[w.siteId] : undefined;
  if (!site || site.live || w.departed) return 0;
  const interval = (site.intervalMs / (1 + workerBonus(w).speedPct / 100)) * (usesStorage(site) ? CARRY_LIMIT : 1);
  const worked = Math.max(0, Math.min(nowMs, w.expiresAtMs) - w.siteSinceMs);
  return (worked % interval) / interval;
}

/**
 * Advance time-based gathering and end expired contracts. Returns `changed: false` when nothing
 * is due, so callers can skip saving. Deterministic for a given save and `nowMs`.
 */
export function tickWorkers<T extends WorkerSaveView>(p: T, nowMs: number): { changed: boolean; state: T; expired: RentedWorker[] } {
  let changed = false;
  const workers = { ...p.town.workers };
  const pendingGoods = { ...p.town.pendingGoods };
  let pendingStartedAtMs = p.town.pendingStartedAtMs;
  const expired: RentedWorker[] = [];

  for (const w of Object.values(p.town.workers)) {
    if (w.departed) continue;
    let next = w;
    const due = itemsDue(w, nowMs);
    if (due > 0) {
      const site = SITE_BY_ID[w.siteId!];
      const bag = { ...(pendingGoods[w.id] ?? {}) };
      const yieldPct = workerBonus(w).yieldPct;
      let rng = seedFromString(`${w.id}:${w.siteSinceMs}`) ^ w.produced;
      for (let i = 0; i < due; i++) {
        const n = w.produced + i;
        const item = siteItem(site, n);
        let qty = 1 + Math.floor(yieldPct / 100);
        const rem = yieldPct % 100;
        if (rem > 0) {
          const roll = nextRandom(rng >>> 0);
          rng = roll.state;
          if (roll.value * 100 < rem) qty += 1;
        }
        bag[item] = (bag[item] ?? 0) + qty;
      }
      pendingGoods[w.id] = bag;
      pendingStartedAtMs ??= nowMs;
      next = { ...next, produced: w.produced + due };
      changed = true;
    }
    if (nowMs >= w.expiresAtMs) {
      expired.push(next);
      const hasGoods = Object.values(pendingGoods[w.id] ?? {}).some((q) => (q ?? 0) > 0);
      if (hasGoods) workers[w.id] = { ...next, departed: true, siteId: null };
      else delete workers[w.id];
      changed = true;
    } else if (next !== w) {
      workers[w.id] = next;
    }
  }
  if (!changed) return { changed, state: p, expired };
  return { changed, expired, state: { ...p, town: { ...p.town, workers, pendingGoods, pendingStartedAtMs } } };
}

/** Lanternhold assignments for the live simulation: every active worker based in Lanternhold. */
export function liveAssignments(workers: Record<string, RentedWorker>): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const w of activeWorkers(workers)) {
    if (w.mapId !== 'town' || w.kind === 'miner') continue;
    out[w.id] = w.siteId && SITE_BY_ID[w.siteId]?.live ? w.siteId : null;
  }
  return out;
}

export function liveBonuses(workers: Record<string, RentedWorker>): Record<string, WorkerBonus> {
  const out: Record<string, WorkerBonus> = {};
  for (const w of activeWorkers(workers)) {
    const b = workerBonus(w);
    if (b.yieldPct > 0 || b.speedPct > 0) out[w.id] = b;
  }
  return out;
}

export function normalizeWorker(raw: unknown): RentedWorker | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<RentedWorker>;
  if (typeof r.id !== 'string' || !r.kind || !WORKER_KINDS.includes(r.kind)) return null;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);
  const hiredAtMs = num(r.hiredAtMs, 0);
  const mapId = WORK_MAPS.some((m) => m.id === r.mapId) && mapsForKind(r.kind).some((m) => m.id === r.mapId)
    ? r.mapId! : defaultMapFor(r.kind);
  const site = typeof r.siteId === 'string' ? SITE_BY_ID[r.siteId] : undefined;
  const siteOk = site && site.mapId === mapId && SITE_WORKER[site.kind] === r.kind;
  return {
    id: r.id,
    kind: r.kind,
    name: typeof r.name === 'string' && r.name ? r.name.slice(0, 24) : WORKER_KIND_LABELS[r.kind],
    hiredAtMs,
    expiresAtMs: num(r.expiresAtMs, hiredAtMs),
    traitId: typeof r.traitId === 'string' && TRAIT_BY_ID[r.traitId] ? r.traitId : null,
    mapId,
    siteId: siteOk ? site.id : null,
    siteSinceMs: num(r.siteSinceMs, hiredAtMs),
    produced: num(r.produced, 0),
    departed: r.departed === true,
  };
}
