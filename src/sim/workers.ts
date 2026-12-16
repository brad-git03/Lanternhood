// Rented workers: tiered non-renewable contracts, unique traits, map-gated specialized work sites,
// and unified real-time/offline gathering across all towns and The Crypt.
import { isFeatureUnlocked } from './featureGates';
import { nextRandom, seedFromString } from './rng';
import type { GoodsId, WorkerBonus } from './townWork';

export type WorkerKind = 'farmer' | 'fisherman' | 'miner';
export type ContractTier = 'short' | 'standard' | 'fullday';
export type WorkMaterial = GoodsId | 'cyanCrystal' | 'purpleCrystal';
export const WORK_MATERIALS: readonly WorkMaterial[] = [
  'redHerb', 'blueHerb', 'woodLog', 'oakLog', 'salmon', 'goldSalmon', 'cyanCrystal', 'purpleCrystal',
];

export const WORKER_KINDS: readonly WorkerKind[] = ['farmer', 'fisherman', 'miner'];
export const WORKER_KIND_LABELS: Record<WorkerKind, string> = { farmer: 'Farmer', fisherman: 'Fisherman', miner: 'Miner' };

export const CONTRACT_TIERS: readonly ContractTier[] = ['short', 'standard', 'fullday'];
export const CONTRACT_TIER_LABELS: Record<ContractTier, string> = {
  short: '2h Shift',
  standard: '8h Shift',
  fullday: '24h Shift',
};

/** Base worker capacity at Chapter III, scaling +2 per newly unlocked town up to 8. */
export const BASE_WORKER_CAPACITY = 4;
export const MAX_WORKER_CAPACITY = 8;
/** Kept for backwards compatibility; use `workerCapacity(p)` for dynamic scaling. */
export const WORKER_CAPACITY = BASE_WORKER_CAPACITY;
/** Items a worker carries before walking them to the town storage house. */
export const CARRY_LIMIT = 3;
/** Maps whose sites deliver loads to a storage house or cart. */
export const STORAGE_MAPS: ReadonlySet<string> = new Set(['town', 'steppetown', 'frostveiltown', 'miningsite']);
/** Chance a newly rented worker arrives with a unique trait. */
export const TRAIT_CHANCE = 0.2;
/** Free starter contracts granted when Workers unlocks at Chapter III. */
export const STARTER_CONTRACT_MS = 24 * 60 * 60_000;

export interface RentalOffer {
  kind: WorkerKind;
  tier: ContractTier;
  price: number;
  durationMs: number;
  gathers: string;
  discountLabel?: string;
}

/** Tiered non-renewable contracts with better value per Grave Mark on longer shifts. */
export const TIERED_RENTAL_OFFERS: Record<WorkerKind, Record<ContractTier, RentalOffer>> = {
  farmer: {
    short: { kind: 'farmer', tier: 'short', price: 20, durationMs: 2 * 60 * 60_000, gathers: 'Herbs & Logs' },
    standard: { kind: 'farmer', tier: 'standard', price: 60, durationMs: 8 * 60 * 60_000, gathers: 'Herbs & Logs', discountLabel: 'Save 25%' },
    fullday: { kind: 'farmer', tier: 'fullday', price: 144, durationMs: 24 * 60 * 60_000, gathers: 'Herbs & Logs', discountLabel: 'Save 40%' },
  },
  fisherman: {
    short: { kind: 'fisherman', tier: 'short', price: 24, durationMs: 2 * 60 * 60_000, gathers: 'Salmon' },
    standard: { kind: 'fisherman', tier: 'standard', price: 72, durationMs: 8 * 60 * 60_000, gathers: 'Salmon', discountLabel: 'Save 25%' },
    fullday: { kind: 'fisherman', tier: 'fullday', price: 172, durationMs: 24 * 60 * 60_000, gathers: 'Salmon', discountLabel: 'Save 40%' },
  },
  miner: {
    short: { kind: 'miner', tier: 'short', price: 40, durationMs: 2 * 60 * 60_000, gathers: 'Crystals' },
    standard: { kind: 'miner', tier: 'standard', price: 120, durationMs: 8 * 60 * 60_000, gathers: 'Crystals', discountLabel: 'Save 25%' },
    fullday: { kind: 'miner', tier: 'fullday', price: 288, durationMs: 24 * 60 * 60_000, gathers: 'Crystals', discountLabel: 'Save 40%' },
  },
};

/** Default (short 2h) rental offer per worker kind. */
export const RENTAL_OFFERS: Record<WorkerKind, RentalOffer> = {
  farmer: TIERED_RENTAL_OFFERS.farmer.short,
  fisherman: TIERED_RENTAL_OFFERS.fisherman.short,
  miner: TIERED_RENTAL_OFFERS.miner.short,
};

export function rentalOffer(kind: WorkerKind, tier: ContractTier = 'short'): RentalOffer {
  return TIERED_RENTAL_OFFERS[kind][tier];
}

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

export type WorkMapId = 'town' | 'steppetown' | 'frostveiltown' | 'miningsite';
export interface WorkMap { id: WorkMapId; name: string; unlockHint?: string }
export const WORK_MAPS: readonly WorkMap[] = [
  { id: 'town', name: 'Lanternhold', unlockHint: 'Unlock Lanternhold (Chapter II)' },
  { id: 'steppetown', name: 'Steppe Town', unlockHint: 'Unlock Steppe Town (Chapter IV)' },
  { id: 'frostveiltown', name: 'Frostveil Town', unlockHint: 'Unlock Frostveil Town (Chapter VI)' },
  { id: 'miningsite', name: 'Mining Site', unlockHint: 'Complete a Dungeon Raid to open a Mining Site' },
];

export type MiningSiteStatus = 'ready' | 'active' | 'closed';
export type CrystalMaterial = 'cyanCrystal' | 'purpleCrystal';

export interface MiningSiteState {
  id: string;
  name: string;
  themeId: string;
  tier: number;
  status: MiningSiteStatus;
  /** Total open duration once the first miner is deployed (ms). */
  durationMs: number;
  /** Epoch ms when the raid cleared and opened this site. */
  activatedAtMs: number;
  /** Epoch ms when the first miner was deployed (starts the countdown), or null while ready. */
  startedAtMs: number | null;
  /** Epoch ms when the site closes, or null while ready. */
  endsAtMs: number | null;
  /** Crystal output pattern for this raid difficulty. */
  pattern: readonly CrystalMaterial[];
  /** Base ms per crystal gathered before miner speed bonuses. */
  intervalMs: number;
}

export const DEFAULT_MINING_SITE_DURATION_MS = 2 * 60 * 60_000;
export const DEFAULT_MINING_SITE_INTERVAL_MS = 180_000;
export const RAID_MINING_SITE_ID = 'raid-mining-site';

export type SiteKind = 'crop' | 'wood' | 'fish' | 'ore';
export interface WorkSite {
  id: string;
  mapId: WorkMapId;
  name: string;
  kind: SiteKind;
  /** Lanternhold sites also animate on the town map, while gathering on the unified real-time clock. */
  live?: boolean;
  /** Real-time ms per gathered item before speed bonuses. */
  intervalMs: number;
  /** Repeating output pattern that differentiates this site's specialty. */
  pattern: readonly WorkMaterial[];
  /** Concise player-facing specialty label for UI pickers. */
  specialty: string;
}

export const SITE_WORKER: Record<SiteKind, WorkerKind> = { crop: 'farmer', wood: 'farmer', fish: 'fisherman', ore: 'miner' };

export const WORK_SITES: readonly WorkSite[] = [
  // Lanternhold (Chapter II baseline)
  {
    id: 'herb-field', mapId: 'town', name: 'Herb Field', kind: 'crop', intervalMs: 360_000,
    pattern: ['redHerb', 'blueHerb'], specialty: 'Balanced Red & Blue Herbs',
  },
  {
    id: 'oak-grove', mapId: 'town', name: 'Oak Grove', kind: 'wood', intervalMs: 360_000,
    pattern: ['woodLog', 'oakLog'], specialty: 'Balanced Wood & Oak Logs',
  },
  {
    id: 'river-bank', mapId: 'town', name: 'River Bank', kind: 'fish', intervalMs: 300_000,
    pattern: ['salmon', 'salmon', 'salmon', 'goldSalmon'], specialty: 'Mostly Salmon (25% Gold)',
  },
  // Steppe Town (Chapter IV mid-tier: faster & specialized)
  {
    id: 'steppe-sunroot', mapId: 'steppetown', name: 'Sunroot Field', kind: 'crop', intervalMs: 300_000,
    pattern: ['redHerb', 'redHerb', 'redHerb', 'blueHerb'], specialty: '75% Red Herbs',
  },
  {
    id: 'steppe-saffron', mapId: 'steppetown', name: 'Saffron Field', kind: 'crop', intervalMs: 300_000,
    pattern: ['blueHerb', 'blueHerb', 'blueHerb', 'redHerb'], specialty: '75% Blue Herbs',
  },
  {
    id: 'steppe-terraces', mapId: 'steppetown', name: 'East Terraces', kind: 'crop', intervalMs: 270_000,
    pattern: ['redHerb', 'blueHerb'], specialty: 'Fast balanced Herbs',
  },
  {
    id: 'steppe-oasis', mapId: 'steppetown', name: 'Palm Oasis', kind: 'fish', intervalMs: 240_000,
    pattern: ['salmon', 'salmon', 'goldSalmon'], specialty: '33% Gold Salmon',
  },
  // Frostveil Town (Chapter VI high-tier: fastest town & rarest ratios)
  {
    id: 'frost-herb', mapId: 'frostveiltown', name: 'Frostherb Field', kind: 'crop', intervalMs: 240_000,
    pattern: ['blueHerb', 'blueHerb', 'redHerb'], specialty: '67% Blue Herbs',
  },
  {
    id: 'frost-grove', mapId: 'frostveiltown', name: 'Frostwood Grove', kind: 'wood', intervalMs: 240_000,
    pattern: ['oakLog', 'oakLog', 'oakLog', 'woodLog'], specialty: '75% Oak Logs',
  },
  {
    id: 'frost-pond', mapId: 'frostveiltown', name: 'Frozen Pond', kind: 'fish', intervalMs: 210_000,
    pattern: ['salmon', 'goldSalmon'], specialty: '50% Gold Salmon',
  },
  // Standalone Raid Mining Site (activated by clearing a Dungeon Raid; timer starts on first miner deploy)
  {
    id: RAID_MINING_SITE_ID, mapId: 'miningsite', name: 'Raid Mining Site', kind: 'ore', intervalMs: DEFAULT_MINING_SITE_INTERVAL_MS,
    pattern: ['cyanCrystal', 'purpleCrystal'], specialty: 'Respawning Cyan & Purple Crystals',
  },
];
export const SITE_BY_ID: Readonly<Record<string, WorkSite>> = Object.fromEntries(WORK_SITES.map((s) => [s.id, s]));

export interface RentedWorker {
  id: string;
  kind: WorkerKind;
  name: string;
  hiredAtMs: number;
  expiresAtMs: number;
  /** Miners only: when unassigned or waiting for a Mining Site, remaining contract ms is frozen here. */
  pausedRemainingMs?: number | null;
  traitId: string | null;
  mapId: WorkMapId;
  siteId: string | null;
  /** When the worker started at its current work site. */
  siteSinceMs: number;
  /** Items already produced at the current site. */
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
  journalChapter?: number;
  adventurerRank?: number;
  claimedRankTasks?: readonly string[];
  town: {
    workers: Record<string, RentedWorker>;
    workerSeq: number;
    pendingGoods: Record<string, Partial<Record<WorkMaterial, number>>>;
    pendingStartedAtMs: number | null;
    starterCrewGranted?: boolean;
    miningSite?: MiningSiteState | null;
  };
}

export type WorkerUnlockView = Pick<WorkerSaveView, 'cryptHighestCleared' | 'journalChapter' | 'adventurerRank' | 'claimedRankTasks'> & {
  town?: { miningSite?: MiningSiteState | null };
};

export function isMiningSiteOpen(site: MiningSiteState | null | undefined, nowMs?: number): boolean {
  if (!site) return false;
  if (site.status === 'ready') return true;
  if (site.status === 'active') {
    if (nowMs === undefined || site.endsAtMs === null) return true;
    return nowMs < site.endsAtMs;
  }
  return false;
}

export function isMapUnlocked(p: WorkerUnlockView, mapId: WorkMapId): boolean {
  if (mapId === 'miningsite') {
    return isMiningSiteOpen(p.town?.miningSite);
  }
  const chapter = p.journalChapter ?? p.adventurerRank ?? 1;
  const ctx = {
    journalChapter: chapter,
    cryptHighestCleared: p.cryptHighestCleared,
    claimedRankTasks: [...(p.claimedRankTasks ?? [])],
    adventurerRank: p.adventurerRank ?? chapter,
  };
  return isFeatureUnlocked(mapId, ctx);
}

/** Remaining contract ms for a worker (uses frozen `pausedRemainingMs` when a Miner is on standby). */
export function workerRemainingMs(w: RentedWorker, nowMs: number): number {
  if (w.departed) return 0;
  if (w.kind === 'miner' && typeof w.pausedRemainingMs === 'number' && Number.isFinite(w.pausedRemainingMs)) {
    return Math.max(0, w.pausedRemainingMs);
  }
  return Math.max(0, w.expiresAtMs - nowMs);
}

/** True when a Miner's contract timer is currently paused/reserved. */
export function isWorkerPaused(w: RentedWorker): boolean {
  return w.kind === 'miner' && !w.departed && typeof w.pausedRemainingMs === 'number' && w.pausedRemainingMs > 0;
}

/** Dynamic worker slot cap: 4 base, +2 for Steppe Town, +2 for Frostveil Town (max 8). */
export function workerCapacity(p: WorkerUnlockView): number {
  let cap = BASE_WORKER_CAPACITY;
  if (isMapUnlocked(p, 'steppetown')) cap += 2;
  if (isMapUnlocked(p, 'frostveiltown')) cap += 2;
  return Math.min(MAX_WORKER_CAPACITY, cap);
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

/** Pick the fastest unlocked work site for a newly hired worker (or null if none unlocked). */
export function bestUnlockedSiteFor(p: WorkerUnlockView, kind: WorkerKind): WorkSite | null {
  const candidates = WORK_SITES.filter((s) => SITE_WORKER[s.kind] === kind && isMapUnlocked(p, s.mapId));
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.intervalMs - b.intervalMs);
  return candidates[0];
}

/** Expected items per hour for a site, optionally factoring in a worker's trait bonuses. */
export function siteRatePerHour(site: WorkSite, bonus?: WorkerBonus): number {
  const speedMul = 1 + (bonus?.speedPct ?? 0) / 100;
  const yieldMul = 1 + (bonus?.yieldPct ?? 0) / 100;
  return (3_600_000 / site.intervalMs) * speedMul * yieldMul;
}

/** Estimated total items gathered over a contract duration at a site. */
export function estimateContractOutput(site: WorkSite, durationMs: number, bonus?: WorkerBonus): number {
  return Math.floor(siteRatePerHour(site, bonus) * (durationMs / 3_600_000));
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
  mapId?: WorkMapId, siteId: string | null = null,
): RentedWorker {
  const pausedRemainingMs = kind === 'miner' && siteId === null ? durationMs : null;
  return {
    id: `${kind}-${seq}`,
    kind,
    name: name ?? NAMES[(seq * 7 + kind.length) % NAMES.length],
    hiredAtMs: nowMs,
    expiresAtMs: nowMs + durationMs,
    pausedRemainingMs,
    traitId,
    mapId: mapId ?? defaultMapFor(kind),
    siteId,
    siteSinceMs: nowMs,
    produced: 0,
    departed: false,
  };
}

/** The free 24-hour starter crew granted when Workers unlocks: 2 farmers + 1 fisherman already assigned in Lanternhold. */
export function starterCrew(nowMs: number): RentedWorker[] {
  return [
    createWorker('farmer', 1, nowMs, STARTER_CONTRACT_MS, null, 'Bram', 'town', 'herb-field'),
    createWorker('farmer', 2, nowMs, STARTER_CONTRACT_MS, null, 'Odile', 'town', 'oak-grove'),
    createWorker('fisherman', 1, nowMs, STARTER_CONTRACT_MS, null, 'Ewan', 'town', 'river-bank'),
  ];
}

/** Pick a trait for a new rental from two uniform rolls in [0, 1). */
export function rollTrait(kind: WorkerKind, chanceRoll: number, pickRoll: number): string | null {
  if (chanceRoll >= TRAIT_CHANCE) return null;
  const pool = WORKER_TRAITS.filter((t) => t.kinds.includes(kind));
  return pool[Math.min(pool.length - 1, Math.floor(pickRoll * pool.length))]?.id ?? null;
}

type Result<T> = { ok: true; state: T; worker?: RentedWorker } | { ok: false; reason: string };

/** Activate a new Mining Site (called after clearing a Dungeon Raid, or via Admin test trigger). */
export function activateMiningSite<T extends WorkerSaveView>(
  p: T,
  nowMs: number,
  opts?: {
    id?: string;
    name?: string;
    themeId?: string;
    tier?: number;
    durationMs?: number;
    intervalMs?: number;
    pattern?: readonly CrystalMaterial[];
    forceReplace?: boolean;
  },
): { ok: true; state: T; site: MiningSiteState } | { ok: false; reason: string } {
  const existing = p.town.miningSite;
  if (existing && isMiningSiteOpen(existing, nowMs) && !opts?.forceReplace) {
    return { ok: false, reason: 'mining-site-already-open' };
  }
  const tier = Math.max(1, Math.floor(opts?.tier ?? 1));
  const durationMs = Math.max(60_000, Math.floor(opts?.durationMs ?? DEFAULT_MINING_SITE_DURATION_MS));
  const intervalMs = Math.max(15_000, Math.floor(opts?.intervalMs ?? DEFAULT_MINING_SITE_INTERVAL_MS));
  const pattern: readonly CrystalMaterial[] = opts?.pattern && opts.pattern.length > 0
    ? [...opts.pattern]
    : ['cyanCrystal', 'purpleCrystal'];
  const site: MiningSiteState = {
    id: opts?.id ?? `raid-site-${nowMs}`,
    name: opts?.name ?? `Cleared Raid Cavern (Tier ${tier})`,
    themeId: opts?.themeId ?? 'crypt-cavern',
    tier,
    status: 'ready',
    durationMs,
    activatedAtMs: nowMs,
    startedAtMs: null,
    endsAtMs: null,
    pattern,
    intervalMs,
  };
  // If replacing an open site, settle & pause any currently deployed miners back to Standby first.
  const settled = existing && existing.status === 'active'
    ? closeMiningSiteNow(p, nowMs)
    : p;
  return {
    ok: true,
    site,
    state: {
      ...settled,
      town: { ...settled.town, miningSite: site },
    },
  };
}

/** Close the active Mining Site immediately, banking any due crystals and pausing deployed Miners. */
export function closeMiningSiteNow<T extends WorkerSaveView>(p: T, nowMs: number, expiredOut?: RentedWorker[]): T {
  const site = p.town.miningSite;
  if (!site) return p;
  const closeAt = site.endsAtMs !== null ? Math.min(nowMs, site.endsAtMs) : nowMs;
  const workers = { ...p.town.workers };
  const pendingGoods = { ...p.town.pendingGoods };
  let pendingStartedAtMs = p.town.pendingStartedAtMs;

  for (const w of Object.values(p.town.workers)) {
    if (w.departed || w.kind !== 'miner' || w.siteId !== RAID_MINING_SITE_ID) continue;
    const due = itemsDue(w, closeAt, site, true);
    let next = w;
    if (due > 0) {
      const bag = { ...(pendingGoods[w.id] ?? {}) };
      const yieldPct = workerBonus(w).yieldPct;
      let rng = seedFromString(`${w.id}:${w.siteSinceMs}`) ^ w.produced;
      for (let i = 0; i < due; i++) {
        const n = w.produced + i;
        const item = site.pattern[n % site.pattern.length];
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
      pendingStartedAtMs ??= closeAt;
      next = { ...next, produced: w.produced + due };
    }
    const remMs = Math.max(0, next.expiresAtMs - closeAt);
    if (remMs > 0) {
      workers[w.id] = {
        ...next,
        siteId: null,
        siteSinceMs: closeAt,
        produced: 0,
        pausedRemainingMs: remMs,
      };
    } else {
      expiredOut?.push(next);
      const hasGoods = Object.values(pendingGoods[w.id] ?? {}).some((q) => (q ?? 0) > 0);
      if (hasGoods) workers[w.id] = { ...next, departed: true, siteId: null, pausedRemainingMs: null };
      else delete workers[w.id];
    }
  }

  return {
    ...p,
    town: {
      ...p.town,
      workers,
      pendingGoods,
      pendingStartedAtMs,
      miningSite: { ...site, status: 'closed', endsAtMs: closeAt },
    },
  };
}

/** Rent a worker: debit Grave Marks, auto-assign to best unlocked site (or Standby for Miners if no site is open), and roll its trait. */
export function rentWorker<T extends WorkerSaveView>(
  p: T, kind: WorkerKind, nowMs: number, rolls: [number, number], tier: ContractTier = 'short',
): Result<T> {
  const offer = TIERED_RENTAL_OFFERS[kind]?.[tier];
  if (!offer) return { ok: false, reason: 'unknown-offer' };
  if (activeWorkers(p.town.workers).length >= workerCapacity(p)) return { ok: false, reason: 'worker-limit-reached' };
  if (p.marks < offer.price) return { ok: false, reason: 'insufficient-marks' };
  const seq = p.town.workerSeq;
  const best = bestUnlockedSiteFor(p, kind);
  // If hiring a miner while a Mining Site is ready, start the site timer automatically on deploy.
  let miningSite = p.town.miningSite ?? null;
  if (kind === 'miner' && best?.id === RAID_MINING_SITE_ID && miningSite && miningSite.status === 'ready') {
    miningSite = {
      ...miningSite,
      status: 'active',
      startedAtMs: nowMs,
      endsAtMs: nowMs + miningSite.durationMs,
    };
  }
  const worker = createWorker(
    kind, seq, nowMs, offer.durationMs, rollTrait(kind, rolls[0], rolls[1]),
    undefined, best?.mapId ?? defaultMapFor(kind), best?.id ?? null,
  );
  return {
    ok: true,
    worker,
    state: {
      ...p,
      marks: p.marks - offer.price,
      town: { ...p.town, miningSite, workerSeq: seq + 1, workers: { ...p.town.workers, [worker.id]: worker } },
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
  if (siteId !== null && !isMapUnlocked(p, mapId)) return { ok: false, reason: 'map-locked' };
  if (siteId !== null) {
    const site = SITE_BY_ID[siteId];
    if (!site || site.mapId !== mapId) return { ok: false, reason: 'unknown-lot' };
    if (SITE_WORKER[site.kind] !== w.kind) return { ok: false, reason: 'incompatible-lot' };
  }
  if (w.mapId === mapId && w.siteId === siteId) return { ok: true, state: p };

  let miningSite = p.town.miningSite ?? null;
  let next: RentedWorker;
  if (w.kind === 'miner') {
    if (siteId === null) {
      // Recall miner to Standby: freeze remaining contract time.
      const remMs = workerRemainingMs(w, nowMs);
      next = { ...w, mapId, siteId: null, siteSinceMs: nowMs, produced: 0, pausedRemainingMs: remMs };
    } else {
      // Deploy miner to Mining Site: resume contract from pausedRemainingMs, and start site timer if 'ready'.
      const remMs = workerRemainingMs(w, nowMs);
      if (remMs <= 0) return { ok: false, reason: 'contract-expired' };
      if (miningSite && miningSite.status === 'ready') {
        miningSite = {
          ...miningSite,
          status: 'active',
          startedAtMs: nowMs,
          endsAtMs: nowMs + miningSite.durationMs,
        };
      }
      next = {
        ...w,
        mapId,
        siteId,
        siteSinceMs: nowMs,
        produced: 0,
        expiresAtMs: nowMs + remMs,
        pausedRemainingMs: null,
      };
    }
  } else {
    next = { ...w, mapId, siteId, siteSinceMs: nowMs, produced: 0 };
  }
  return { ok: true, state: { ...p, town: { ...p.town, miningSite, workers: { ...p.town.workers, [id]: next } } } };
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

/** The item a site yields for its n-th gather (0-based), following the site's specialty pattern. */
export function siteItem(site: WorkSite, n: number): WorkMaterial {
  return site.pattern[n % site.pattern.length];
}

/** Whether a site's gatherers carry loads to a storage house before they count. */
export const usesStorage = (site: WorkSite) => STORAGE_MAPS.has(site.mapId);

/**
 * Items a worker has earned by `nowMs`, capped at the contract end (and Mining Site end for Miners).
 * Each item takes one interval. At a town with a storage house (or Mining Site cart), items count
 * once a full load of `CARRY_LIMIT` is stored (one load every `CARRY_LIMIT` intervals); when the
 * contract or Mining Site ends, the load still being carried counts too.
 */
export function itemsDue(
  w: RentedWorker,
  nowMs: number,
  miningSite?: MiningSiteState | null,
  forceFinalCarry = false,
): number {
  const site = w.siteId ? SITE_BY_ID[w.siteId] : undefined;
  if (!site || w.departed || isWorkerPaused(w)) return 0;
  const isRaidSite = w.siteId === RAID_MINING_SITE_ID;
  const siteEnd = isRaidSite && miningSite?.endsAtMs != null ? miningSite.endsAtMs : Infinity;
  const capEnd = Math.min(w.expiresAtMs, siteEnd);
  const end = Math.min(nowMs, capEnd);
  const worked = Math.max(0, end - w.siteSinceMs);
  const baseInterval = isRaidSite && miningSite ? miningSite.intervalMs : site.intervalMs;
  const interval = baseInterval / (1 + workerBonus(w).speedPct / 100);
  const gathered = Math.floor(worked / interval);
  const settling = forceFinalCarry || nowMs >= capEnd;
  const counted = usesStorage(site) && !settling
    ? CARRY_LIMIT * Math.floor(worked / (interval * CARRY_LIMIT))
    : gathered;
  return Math.max(0, counted - w.produced);
}

/** Progress (0..1) toward a worker's next item, or next stored load at a storage town / Mining Site. */
export function nextItemProgress(w: RentedWorker, nowMs: number, miningSite?: MiningSiteState | null): number {
  const site = w.siteId ? SITE_BY_ID[w.siteId] : undefined;
  if (!site || w.departed || isWorkerPaused(w)) return 0;
  const isRaidSite = w.siteId === RAID_MINING_SITE_ID;
  const baseInterval = isRaidSite && miningSite ? miningSite.intervalMs : site.intervalMs;
  const interval = (baseInterval / (1 + workerBonus(w).speedPct / 100)) * (usesStorage(site) ? CARRY_LIMIT : 1);
  const siteEnd = isRaidSite && miningSite?.endsAtMs != null ? miningSite.endsAtMs : Infinity;
  const worked = Math.max(0, Math.min(nowMs, w.expiresAtMs, siteEnd) - w.siteSinceMs);
  return (worked % interval) / interval;
}

/**
 * Advance unified real-time/offline gathering, close expired Mining Sites (pausing miners' remaining
 * contract time), and end expired contracts. Returns `changed: false` when nothing is due.
 */
export function tickWorkers<T extends WorkerSaveView>(p: T, nowMs: number): { changed: boolean; state: T; expired: RentedWorker[]; siteClosed?: boolean } {
  let changed = false;
  let siteClosed = false;
  let current: T = p;

  const expired: RentedWorker[] = [];

  // If the active Mining Site timer has ended, settle all deployed miners and pause their remaining time.
  const ms = current.town.miningSite;
  if (ms && ms.status === 'active' && ms.endsAtMs !== null && nowMs >= ms.endsAtMs) {
    current = closeMiningSiteNow(current, ms.endsAtMs, expired);
    changed = true;
    siteClosed = true;
  }

  const miningSite = current.town.miningSite ?? null;
  const workers = { ...current.town.workers };
  const pendingGoods = { ...current.town.pendingGoods };
  let pendingStartedAtMs = current.town.pendingStartedAtMs;

  for (const w of Object.values(current.town.workers)) {
    if (w.departed) continue;
    // Paused Miners freeze their contract clock until deployed into a Mining Site.
    if (isWorkerPaused(w)) continue;
    let next = w;
    const due = itemsDue(w, nowMs, miningSite);
    if (due > 0) {
      const site = SITE_BY_ID[w.siteId!];
      const pattern = w.siteId === RAID_MINING_SITE_ID && miningSite ? miningSite.pattern : site.pattern;
      const bag = { ...(pendingGoods[w.id] ?? {}) };
      const yieldPct = workerBonus(w).yieldPct;
      let rng = seedFromString(`${w.id}:${w.siteSinceMs}`) ^ w.produced;
      for (let i = 0; i < due; i++) {
        const n = w.produced + i;
        const item = pattern[n % pattern.length];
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
      if (hasGoods) workers[w.id] = { ...next, departed: true, siteId: null, pausedRemainingMs: null };
      else delete workers[w.id];
      changed = true;
    } else if (next !== w) {
      workers[w.id] = next;
    }
  }
  if (!changed) return { changed, state: current, expired, siteClosed };
  return {
    changed,
    expired,
    siteClosed,
    state: { ...current, town: { ...current.town, workers, pendingGoods, pendingStartedAtMs } },
  };
}

/** Lanternhold visual assignments: every active worker assigned to a Lanternhold lot. */
export function liveAssignments(workers: Record<string, RentedWorker>): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const w of activeWorkers(workers)) {
    if (w.mapId !== 'town' || w.kind === 'miner') continue;
    out[w.id] = w.siteId && SITE_BY_ID[w.siteId]?.mapId === 'town' ? w.siteId : null;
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

export function normalizeMiningSite(raw: unknown): MiningSiteState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<MiningSiteState>;
  if (typeof r.id !== 'string' || !r.id) return null;
  const status: MiningSiteStatus = r.status === 'ready' || r.status === 'active' || r.status === 'closed' ? r.status : 'closed';
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);
  const optNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
  const pattern: CrystalMaterial[] = Array.isArray(r.pattern)
    ? r.pattern.filter((c): c is CrystalMaterial => c === 'cyanCrystal' || c === 'purpleCrystal')
    : [];
  return {
    id: r.id,
    name: typeof r.name === 'string' && r.name ? r.name.slice(0, 48) : 'Cleared Raid Cavern',
    themeId: typeof r.themeId === 'string' && r.themeId ? r.themeId : 'crypt-cavern',
    tier: Math.max(1, num(r.tier, 1)),
    status,
    durationMs: Math.max(60_000, num(r.durationMs, DEFAULT_MINING_SITE_DURATION_MS)),
    activatedAtMs: num(r.activatedAtMs, 0),
    startedAtMs: optNum(r.startedAtMs),
    endsAtMs: optNum(r.endsAtMs),
    pattern: pattern.length > 0 ? pattern : ['cyanCrystal', 'purpleCrystal'],
    intervalMs: Math.max(15_000, num(r.intervalMs, DEFAULT_MINING_SITE_INTERVAL_MS)),
  };
}

export function normalizeWorker(raw: unknown, nowMs = Date.now()): RentedWorker | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<RentedWorker>;
  if (typeof r.id !== 'string' || !r.kind || !WORKER_KINDS.includes(r.kind)) return null;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);
  const hiredAtMs = num(r.hiredAtMs, 0);
  const expiresAtMs = num(r.expiresAtMs, hiredAtMs);
  const mapId = WORK_MAPS.some((m) => m.id === r.mapId) && mapsForKind(r.kind).some((m) => m.id === r.mapId)
    ? r.mapId! : defaultMapFor(r.kind);
  const site = typeof r.siteId === 'string' ? SITE_BY_ID[r.siteId] : undefined;
  const siteOk = site && site.mapId === mapId && SITE_WORKER[site.kind] === r.kind;
  const resolvedSiteId = siteOk ? site.id : null;
  // Migrate retired-quarry miners cleanly into Standby with their remaining time paused.
  let pausedRemainingMs: number | null = null;
  if (r.kind === 'miner' && r.departed !== true && resolvedSiteId === null) {
    if (typeof r.pausedRemainingMs === 'number' && Number.isFinite(r.pausedRemainingMs) && r.pausedRemainingMs >= 0) {
      pausedRemainingMs = Math.floor(r.pausedRemainingMs);
    } else {
      pausedRemainingMs = Math.max(0, expiresAtMs - nowMs);
    }
  }
  return {
    id: r.id,
    kind: r.kind,
    name: typeof r.name === 'string' && r.name ? r.name.slice(0, 24) : WORKER_KIND_LABELS[r.kind],
    hiredAtMs,
    expiresAtMs,
    pausedRemainingMs,
    traitId: typeof r.traitId === 'string' && TRAIT_BY_ID[r.traitId] ? r.traitId : null,
    mapId,
    siteId: resolvedSiteId,
    siteSinceMs: num(r.siteSinceMs, hiredAtMs),
    produced: num(r.produced, 0),
    departed: r.departed === true,
  };
}
