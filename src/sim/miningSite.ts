// Standalone Raid Mining Site: a 24 × 24 safe, explorable cavern map (smaller than Lanternhold)
// with a central 2.5 × 2.5 isometric Storage Cart, 12 respawning crystal clusters, and deterministic
// real-time/offline miner poses + crystal depletion stages synchronized with `workers.ts`.
import minerKit from '../../assets/characters/miner/modular/animation-and-equipment.json';
import { clipLengthMs, type ClipDef, type Direction } from './clips';
import { facingFromGridDelta } from './iso';
import type { MapStructure, MapTile, OverworldMap } from './overworld';
import { findPath } from './pathing';
import { cellKey, type Cell } from './room';
import {
  CARRY_LIMIT,
  RAID_MINING_SITE_ID,
  workerBonus,
  type MiningSiteState,
  type RentedWorker,
  type WorkMaterial,
} from './workers';

export const MINING_SITE_SIZE = 24;
export const MINING_SITE_ENTRANCE: Cell = { gx: 12, gy: 5 };

/** Central 2.5 × 2.5 Storage Cart footprint (occupies 3 × 3 collision cells 11..13, 11..13). */
export const MINING_SITE_CART = {
  min: { gx: 11, gy: 11 } as Cell,
  max: { gx: 13, gy: 13 } as Cell,
  center: { gx: 12.5, gy: 12.5 } as Cell,
  /** Drop-off cells along the visible front/side edges of the cart where miners deposit. */
  dropCells: [
    { gx: 12, gy: 14, facing: 'ne' as Direction },
    { gx: 11, gy: 14, facing: 'ne' as Direction },
    { gx: 13, gy: 14, facing: 'ne' as Direction },
    { gx: 14, gy: 12, facing: 'nw' as Direction },
    { gx: 14, gy: 11, facing: 'nw' as Direction },
    { gx: 14, gy: 13, facing: 'nw' as Direction },
    { gx: 10, gy: 12, facing: 'se' as Direction },
    { gx: 10, gy: 13, facing: 'se' as Direction },
  ] as const,
};

export interface MiningSiteCrystalDef {
  id: string;
  cell: Cell;
  /** Stand cell in front of the crystal so the miner is never hidden behind it. */
  stand: Cell;
  facing: Direction;
  color: 'cyan' | 'purple';
}

/** 12 crystal cluster nodes arranged in 4 rich pockets around the central Storage Cart. */
export const MINING_SITE_CRYSTALS: readonly MiningSiteCrystalDef[] = [
  // North-West pocket
  { id: 'ms-nw-1', cell: { gx: 5, gy: 6 }, stand: { gx: 5, gy: 7 }, facing: 'ne', color: 'cyan' },
  { id: 'ms-nw-2', cell: { gx: 7, gy: 8 }, stand: { gx: 7, gy: 9 }, facing: 'ne', color: 'purple' },
  { id: 'ms-nw-3', cell: { gx: 5, gy: 10 }, stand: { gx: 6, gy: 10 }, facing: 'nw', color: 'cyan' },
  // North-East pocket
  { id: 'ms-ne-1', cell: { gx: 17, gy: 6 }, stand: { gx: 17, gy: 7 }, facing: 'ne', color: 'purple' },
  { id: 'ms-ne-2', cell: { gx: 16, gy: 8 }, stand: { gx: 16, gy: 9 }, facing: 'ne', color: 'cyan' },
  { id: 'ms-ne-3', cell: { gx: 18, gy: 10 }, stand: { gx: 17, gy: 10 }, facing: 'se', color: 'purple' },
  // South-West pocket
  { id: 'ms-sw-1', cell: { gx: 5, gy: 15 }, stand: { gx: 6, gy: 15 }, facing: 'nw', color: 'purple' },
  { id: 'ms-sw-2', cell: { gx: 7, gy: 17 }, stand: { gx: 7, gy: 18 }, facing: 'ne', color: 'cyan' },
  { id: 'ms-sw-3', cell: { gx: 9, gy: 19 }, stand: { gx: 9, gy: 20 }, facing: 'ne', color: 'purple' },
  // South-East pocket
  { id: 'ms-se-1', cell: { gx: 18, gy: 15 }, stand: { gx: 17, gy: 15 }, facing: 'se', color: 'cyan' },
  { id: 'ms-se-2', cell: { gx: 16, gy: 17 }, stand: { gx: 16, gy: 18 }, facing: 'ne', color: 'purple' },
  { id: 'ms-se-3', cell: { gx: 14, gy: 19 }, stand: { gx: 14, gy: 20 }, facing: 'ne', color: 'cyan' },
];

export type CartFillState = 'empty' | 'low' | 'mid' | 'full';
export type CrystalVisualStage = 'full' | 'chipped' | 'root' | 'respawning';

export interface MiningSiteMap extends OverworldMap {
  id: 'miningsite';
  crystals: readonly MiningSiteCrystalDef[];
  entrance: Cell;
}

function tileHash(gx: number, gy: number): number {
  let h = (gx * 374761393 + gy * 668265263 + 911382323) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Build the 24 × 24 hand-authored Mining Site cavern map. */
export function buildMiningSiteMap(): MiningSiteMap {
  const N = MINING_SITE_SIZE;
  const ground: ('grass' | 'earth' | 'moss')[][] = Array.from({ length: N }, () => Array(N).fill('grass'));
  const blocked = new Set<string>();
  const structures: MapStructure[] = [];

  const paint = (g: 'grass' | 'earth' | 'moss', x0: number, y0: number, x1: number, y1: number) => {
    for (let gy = Math.max(0, y0); gy <= Math.min(N - 1, y1); gy++) {
      for (let gx = Math.max(0, x0); gx <= Math.min(N - 1, x1); gx++) ground[gy][gx] = g;
    }
  };
  const blockRect = (x0: number, y0: number, x1: number, y1: number) => {
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) blocked.add(cellKey({ gx, gy }));
    }
  };

  // Outer crystal-veined bedrock rim (2 tiles deep).
  paint('moss', 0, 0, N - 1, 1);
  paint('moss', 0, N - 2, N - 1, N - 1);
  paint('moss', 0, 0, 1, N - 1);
  paint('moss', N - 2, 0, N - 1, N - 1);

  // Crystal pocket bedrock patches.
  paint('moss', 4, 5, 8, 11);
  paint('moss', 15, 5, 19, 11);
  paint('moss', 4, 14, 10, 20);
  paint('moss', 13, 14, 19, 20);

  // Worn miner gravel hub around the central Storage Cart & paths to gate + crystal pockets.
  paint('earth', 9, 9, 15, 15);
  paint('earth', 11, 3, 13, 9);   // North path from Raid Gate Arch to Cart
  paint('earth', 6, 11, 9, 13);   // West branch
  paint('earth', 15, 11, 18, 13); // East branch
  paint('earth', 11, 15, 13, 19); // South branch

  // Block outer perimeter ring so party stays inside the cavern.
  for (let i = 0; i < N; i++) {
    blocked.add(cellKey({ gx: i, gy: 0 }));
    blocked.add(cellKey({ gx: i, gy: N - 1 }));
    blocked.add(cellKey({ gx: 0, gy: i }));
    blocked.add(cellKey({ gx: N - 1, gy: i }));
  }

  // Central Storage Cart collision (3 × 3 cells 11..13, 11..13).
  blockRect(MINING_SITE_CART.min.gx, MINING_SITE_CART.min.gy, MINING_SITE_CART.max.gx, MINING_SITE_CART.max.gy);

  // Crystal node cells block walking (their stand cells remain open).
  for (const c of MINING_SITE_CRYSTALS) {
    blocked.add(cellKey(c.cell));
  }

  // North Raid Gate Arch (4 × 2 footprint; pillars block, center 2 tiles walkable).
  structures.push({ kind: 'scenery', art: 'mining-site/raid-gate-arch', at: { gx: 10, gy: 2 }, w: 4, h: 2 });
  blocked.add(cellKey({ gx: 10, gy: 2 }));
  blocked.add(cellKey({ gx: 10, gy: 3 }));
  blocked.add(cellKey({ gx: 13, gy: 2 }));
  blocked.add(cellKey({ gx: 13, gy: 3 }));

  // Lantern posts lighting the central hub & gate path.
  const lanterns: Cell[] = [
    { gx: 9, gy: 9 },
    { gx: 15, gy: 9 },
    { gx: 9, gy: 15 },
    { gx: 15, gy: 15 },
    { gx: 10, gy: 5 },
    { gx: 14, gy: 5 },
  ];
  for (const l of lanterns) {
    structures.push({ kind: 'scenery', art: 'mining-site/mining-lantern-post', at: l, w: 1, h: 1 });
    blocked.add(cellKey(l));
  }

  // Tool crates near the cart hub.
  const crates: Cell[] = [
    { gx: 8, gy: 12 },
    { gx: 15, gy: 13 },
  ];
  for (const cr of crates) {
    structures.push({ kind: 'scenery', art: 'mining-site/mine-tool-crate', at: cr, w: 2, h: 2 });
    blockRect(cr.gx, cr.gy, cr.gx + 1, cr.gy + 1);
  }

  // Cavern stalagmite boulders framing the corners and walls.
  const stalagmites: Cell[] = [
    { gx: 1, gy: 1 }, { gx: 4, gy: 1 }, { gx: 18, gy: 1 }, { gx: 21, gy: 1 },
    { gx: 1, gy: 6 }, { gx: 1, gy: 12 }, { gx: 1, gy: 18 },
    { gx: 21, gy: 6 }, { gx: 21, gy: 12 }, { gx: 21, gy: 18 },
    { gx: 2, gy: 21 }, { gx: 11, gy: 21 }, { gx: 20, gy: 21 },
  ];
  for (const st of stalagmites) {
    structures.push({ kind: 'scenery', art: 'mining-site/cavern-stalagmite', at: st, w: 2, h: 2 });
    blockRect(st.gx, st.gy, st.gx + 1, st.gy + 1);
  }

  const tiles: MapTile[] = [];
  for (let gy = 0; gy < N; gy++) {
    for (let gx = 0; gx < N; gx++) {
      const h = tileHash(gx, gy);
      tiles.push({ gx, gy, ground: ground[gy][gx], variant: h % 4, flipped: (h >> 3) % 2 === 1 });
    }
  }

  const walls: Cell[] = [...blocked].map((k) => {
    const [gx, gy] = k.split(',').map(Number);
    return { gx, gy };
  });

  return {
    id: 'miningsite',
    size: N,
    tiles,
    props: blocked,
    structures,
    labels: [
      { text: 'Storage Cart', at: { gx: 12.5, gy: 10.6 } },
    ],
    grid: { bounds: { minGx: 0, maxGx: N - 1, minGy: 0, maxGy: N - 1 }, walls },
    crystals: MINING_SITE_CRYSTALS,
    entrance: MINING_SITE_ENTRANCE,
  };
}

// ---------- Live visual derivation (synced to `workers.ts` clock) ----------

const MINER_CLIPS = minerKit.clips as Record<string, ClipDef>;
const MINE_MS = clipLengthMs(MINER_CLIPS.mine);
const WALK_TILES_PER_S = 1.6;
const DEPOSIT_MS = 2200;

export type MiningSitePhase = 'work' | 'to-cart' | 'depositing' | 'to-node';

export interface MiningSiteMinerPose {
  workerId: string;
  name: string;
  action: 'mine' | 'walk' | 'idle';
  actionMs: number;
  pos: Cell;
  facing: Direction;
  phase: MiningSitePhase;
  nodeId: string;
  /** Progress (0..1) while depositing at the Storage Cart (drives deposit progress bar). */
  depositProgress: number;
  /** Items currently in this miner's bag (0..CARRY_LIMIT). */
  carrying: number;
  /** Total items gathered so far in this shift (for pickup popups). */
  gathered: number;
  /** Total items delivered to the cart so far (for +3 stored popups). */
  delivered: number;
}

export interface MiningSiteVisualSnapshot {
  miners: MiningSiteMinerPose[];
  crystalStages: Map<string, CrystalVisualStage>;
  cartFill: CartFillState;
  storedCrystals: { cyanCrystal: number; purpleCrystal: number; total: number };
}

/** Determine Storage Cart fill sprite state from total crystals stored in the cart. */
export function cartFillStateFor(totalStored: number): CartFillState {
  if (totalStored <= 0) return 'empty';
  if (totalStored <= 8) return 'low';
  if (totalStored <= 24) return 'mid';
  return 'full';
}

/** Sum unclaimed crystals currently waiting in the Mining Site Storage Cart. */
export function miningSiteStoredCrystals(
  pendingGoods: Record<string, Partial<Record<WorkMaterial, number>>>,
): { cyanCrystal: number; purpleCrystal: number; total: number } {
  let cyanCrystal = 0;
  let purpleCrystal = 0;
  for (const bag of Object.values(pendingGoods)) {
    cyanCrystal += Math.max(0, Math.floor(bag.cyanCrystal ?? 0));
    purpleCrystal += Math.max(0, Math.floor(bag.purpleCrystal ?? 0));
  }
  return { cyanCrystal, purpleCrystal, total: cyanCrystal + purpleCrystal };
}

const routeCache = new Map<string, Cell[]>();

function cachedRoute(map: MiningSiteMap, from: Cell, to: Cell): Cell[] {
  const key = `${from.gx},${from.gy}->${to.gx},${to.gy}`;
  const hit = routeCache.get(key);
  if (hit) return hit;
  const path = findPath(map.grid, from, to);
  const out = path && path.length > 0 ? path : [from, to];
  routeCache.set(key, out);
  return out;
}

function posAlong(path: readonly Cell[], frac: number): { pos: Cell; facing: Direction } {
  if (path.length <= 1) return { pos: { gx: path[0].gx + 0.5, gy: path[0].gy + 0.5 }, facing: 'se' };
  const clamped = Math.max(0, Math.min(1, frac));
  const seg = clamped * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(seg));
  const t = seg - i;
  const a = path[i];
  const b = path[i + 1];
  const gx = a.gx + (b.gx - a.gx) * t + 0.5;
  const gy = a.gy + (b.gy - a.gy) * t + 0.5;
  return { pos: { gx, gy }, facing: facingFromGridDelta(b.gx - a.gx, b.gy - a.gy, 'se') };
}

/**
 * Derive all live Mining Site visuals (miners, deposit bars, crystal depletion/respawn stages,
 * and Storage Cart fill state) deterministically from elapsed real time.
 */
export function computeMiningSiteVisuals(
  map: MiningSiteMap,
  site: MiningSiteState | null | undefined,
  workers: readonly RentedWorker[],
  pendingGoods: Record<string, Partial<Record<WorkMaterial, number>>>,
  nowMs: number,
): MiningSiteVisualSnapshot {
  const storedCrystals = miningSiteStoredCrystals(pendingGoods);
  const cartFill = cartFillStateFor(storedCrystals.total);
  const crystalStages = new Map<string, CrystalVisualStage>();
  for (const c of map.crystals) crystalStages.set(c.id, 'full');

  const activeMiners = workers.filter(
    (w) => !w.departed && w.kind === 'miner' && w.siteId === RAID_MINING_SITE_ID,
  );
  const poses: MiningSiteMinerPose[] = [];
  if (!site || site.status !== 'active' || activeMiners.length === 0) {
    return { miners: poses, crystalStages, cartFill, storedCrystals };
  }

  const capEnd = site.endsAtMs ?? Infinity;
  const effectiveNow = Math.min(nowMs, capEnd);

  activeMiners.forEach((w, idx) => {
    const node = map.crystals[idx % map.crystals.length];
    const drop = MINING_SITE_CART.dropCells[idx % MINING_SITE_CART.dropCells.length];
    const worked = Math.max(0, Math.min(effectiveNow, w.expiresAtMs) - w.siteSinceMs);
    const interval = site.intervalMs / (1 + workerBonus(w).speedPct / 100);
    const loadMs = interval * CARRY_LIMIT;
    const completedLoads = Math.floor(worked / loadMs);
    const delivered = completedLoads * CARRY_LIMIT;
    const inLoad = worked - completedLoads * loadMs;

    const toCart = cachedRoute(map, node.stand, drop);
    const toNode = [...toCart].reverse();
    const walkOneWayMs = Math.max(1200, ((toCart.length - 1) / WALK_TILES_PER_S) * 1000);
    // Cap trip + deposit to at most 42% of a load cycle so mining dominates visually.
    const maxTripMs = loadMs * 0.42;
    const rawTripMs = walkOneWayMs * 2 + DEPOSIT_MS;
    const tripScale = rawTripMs > maxTripMs ? maxTripMs / rawTripMs : 1;
    const walkMs = walkOneWayMs * tripScale;
    const depMs = DEPOSIT_MS * tripScale;
    const workBudget = Math.max(1000, loadMs - (walkMs * 2 + depMs));
    const perCrystalWorkMs = workBudget / CARRY_LIMIT;

    let phase: MiningSitePhase = 'work';
    let action: 'mine' | 'walk' | 'idle' = 'mine';
    let actionMs = inLoad % MINE_MS;
    let pos: Cell = { gx: node.stand.gx + 0.5, gy: node.stand.gy + 0.5 };
    let facing: Direction = node.facing;
    let depositProgress = 0;
    let carrying = 0;

    if (inLoad < workBudget) {
      phase = 'work';
      const crystalIdx = Math.min(CARRY_LIMIT - 1, Math.floor(inLoad / perCrystalWorkMs));
      carrying = crystalIdx;
      const frac = (inLoad - crystalIdx * perCrystalWorkMs) / perCrystalWorkMs;
      // Crystal visually depletes: full -> chipped -> root -> brief respawning pop!
      const stage: CrystalVisualStage =
        frac < 0.45 ? 'full' : frac < 0.78 ? 'chipped' : frac < 0.94 ? 'root' : 'respawning';
      crystalStages.set(node.id, stage);
      action = stage === 'respawning' ? 'idle' : 'mine';
      actionMs = inLoad % MINE_MS;
    } else if (inLoad < workBudget + walkMs) {
      phase = 'to-cart';
      carrying = CARRY_LIMIT;
      const frac = (inLoad - workBudget) / walkMs;
      const p = posAlong(toCart, frac);
      pos = p.pos;
      facing = p.facing;
      action = 'walk';
      actionMs = inLoad - workBudget;
    } else if (inLoad < workBudget + walkMs + depMs) {
      phase = 'depositing';
      carrying = CARRY_LIMIT;
      depositProgress = (inLoad - workBudget - walkMs) / depMs;
      pos = { gx: drop.gx + 0.5, gy: drop.gy + 0.5 };
      facing = drop.facing;
      action = 'idle';
      actionMs = inLoad - workBudget - walkMs;
    } else {
      phase = 'to-node';
      carrying = 0;
      const frac = (inLoad - workBudget - walkMs - depMs) / walkMs;
      const p = posAlong(toNode, frac);
      pos = p.pos;
      facing = p.facing;
      action = 'walk';
      actionMs = inLoad - workBudget - walkMs - depMs;
    }

    poses.push({
      workerId: w.id,
      name: w.name,
      action,
      actionMs,
      pos,
      facing,
      phase,
      nodeId: node.id,
      depositProgress,
      carrying,
      gathered: delivered + carrying,
      delivered,
    });
  });

  return { miners: poses, crystalStages, cartFill, storedCrystals };
}
