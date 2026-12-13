// Lanternhold: a hand-authored town map (no districts or unlocking). One 36 × 36 grid:
// the walled town north of the river, one stone bridge carrying the avenue south, and
// fenced work lots (an herb field and an oak grove) on the farmland. Built only from the
// existing art: Lanternhold tiles and props, Emberstead buildings and fence pieces, the
// storage house, the river and pond water features, forest pines, oaks and herb crops.
import waterCells from '../../assets/generated/town/water-cells.json';
import type { GridPoint } from './iso';
import { cellKey, type Cell } from './room';
import { applySavedTownLayout, getSavedTownLayout } from './townOverride';

export const TOWN_SIZE = 44;
/** The walled town and farmland fill gx 0..35 and gy 0..35; woods ring the east and south. */
const SETTLED = 36;
export const TOWN_GATE: Cell = { gx: 19, gy: 1 };
export const TOWN_PLAZA: Cell = { gx: 19, gy: 10 };

export type TownGround = 'road' | 'grass' | 'earth';

export type TownFeatureKind =
  | 'hall' | 'workshop' | 'training' | 'watchtower' | 'storage' | 'tool-shop' | 'blacksmith-forgery' | 'alchemy-house'
  | 'cottage' | 'stall' | 'well'
  | 'wood-fence' | 'stone-fence'
  | 'pine' | 'grove'
  | 'river' | 'river-bridge' | 'pond';

export interface TownFeature {
  id?: number;
  kind: TownFeatureKind;
  /** Minimum grid corner of the footprint. */
  at: Cell;
  w: number;
  h: number;
  /** Visual scale multiplier (default 1). */
  scale?: number;
  /** Fences: 0 runs along gx, 1 runs along gy. */
  facing?: 0 | 1;
  flipped?: boolean;
}

export type LotKind = 'crop' | 'wood' | 'fish';
export interface WorkLot {
  id: string;
  name: string;
  kind: LotKind;
  /** Fenced area, inclusive. */
  min: Cell;
  max: Cell;
  /** Opening in the fence where farmers enter. */
  gate: Cell;
  /** Herb plots (crop lots) or oak trees (wood lots). */
  spots: Cell[];
}

export interface TownLayout {
  size: number;
  ground: TownGround[][]; // [gy][gx]
  features: TownFeature[];
  lots: WorkLot[];
  /** Cells nothing walks onto: buildings, fences, props, trees and water. */
  blocked: Set<string>;
  /** Cells covered by water art (no ground tile is drawn under them). */
  waterArt: Set<string>;
}

export const TOWN_CATALOG: Record<TownFeatureKind, { name: string; w: number; h: number; group: 'building' | 'prop' | 'fence' | 'water' }> = {
  hall: { name: 'Main Town Hall', w: 3, h: 2, group: 'building' },
  workshop: { name: 'Workshop', w: 2, h: 2, group: 'building' },
  training: { name: 'Training Yard', w: 2, h: 2, group: 'building' },
  storage: { name: 'Storage House', w: 3, h: 3, group: 'building' },
  'tool-shop': { name: 'Tool Shop', w: 4, h: 4, group: 'building' },
  'blacksmith-forgery': { name: 'Blacksmith Forgery', w: 4, h: 4, group: 'building' },
  'alchemy-house': { name: 'Alchemy House', w: 4, h: 4, group: 'building' },
  watchtower: { name: 'Watchtower', w: 1, h: 1, group: 'building' },
  cottage: { name: 'Cottage', w: 1, h: 1, group: 'prop' },
  stall: { name: 'Market Stall', w: 1, h: 1, group: 'prop' },
  well: { name: 'Stone Well', w: 1, h: 1, group: 'prop' },
  pine: { name: 'Pine Tree', w: 1, h: 1, group: 'prop' },
  grove: { name: 'Pine Grove', w: 1, h: 1, group: 'prop' },
  'wood-fence': { name: 'Wood Fence', w: 1, h: 1, group: 'fence' },
  'stone-fence': { name: 'Stone Fence', w: 1, h: 1, group: 'fence' },
  pond: { name: 'Woodland Pond', w: 6, h: 6, group: 'water' },
  river: { name: 'River Segment', w: 8, h: 5, group: 'water' },
  'river-bridge': { name: 'River Bridge', w: 8, h: 5, group: 'water' },
};

const FOOTPRINT: Partial<Record<TownFeatureKind, [number, number]>> = {
  hall: [3, 2], workshop: [2, 2], training: [2, 2], storage: [3, 3], 'tool-shop': [4, 4],
  'blacksmith-forgery': [4, 4], 'alchemy-house': [4, 4],
};

/** River rows: the river runs along gx through these five rows (banks on the outer two). */
export const RIVER_GY = 20;
/** The bridge piece starts here. Its walkable lane is in local column 3. */
export const BRIDGE_GX = 16;
export const BRIDGE_LANE_GX = BRIDGE_GX + 3;
export const RIVER_PIECE = 8;

/** A full-size river piece can repeat into the scenery if it meets an outer edge. */
export function riverContinuation(feature: TownFeature, size: number): -1 | 1 | undefined {
  if (feature.kind !== 'river' && feature.kind !== 'river-bridge') return;
  if (feature.w !== RIVER_PIECE || feature.h !== 5 || (feature.scale ?? 1) !== 1) return;
  if (feature.at.gy < 0 || feature.at.gy + feature.h > size) return;
  if (feature.at.gx === 0) return -1;
  if (feature.at.gx + feature.w >= size) return 1;
}

/** Nudge the logical lane center onto the painted deck, tapering at both approaches. */
export function townWalkerGround(point: GridPoint): GridPoint {
  const intoDeck = Math.min(point.gx - BRIDGE_LANE_GX, BRIDGE_LANE_GX + 1 - point.gx,
    point.gy - RIVER_GY, RIVER_GY + 5 - point.gy);
  const inset = 0.28 * Math.min(1, Math.max(0, 2 * intoDeck));
  return { gx: point.gx + inset, gy: point.gy };
}

export const HERB_FIELD: WorkLot = {
  id: 'herb-field', name: 'Herb Field', kind: 'crop',
  min: { gx: 8, gy: 26 }, max: { gx: 15, gy: 32 }, gate: { gx: 15, gy: 29 },
  spots: [28, 30].flatMap((gy) => [9, 10, 11, 12, 13, 14].map((gx) => ({ gx, gy }))),
};
export const OAK_GROVE: WorkLot = {
  id: 'oak-grove', name: 'Oak Grove', kind: 'wood',
  min: { gx: 23, gy: 26 }, max: { gx: 31, gy: 34 }, gate: { gx: 23, gy: 29 },
  spots: [{ gx: 25, gy: 28 }, { gx: 28, gy: 28 }, { gx: 25, gy: 31 }, { gx: 28, gy: 31 }, { gx: 30, gy: 29 }, { gx: 30, gy: 32 }],
};
export const RIVER_BANK: WorkLot = {
  id: 'river-bank', name: 'River Bank', kind: 'fish',
  min: { gx: 10, gy: 19 }, max: { gx: 15, gy: 20 }, gate: { gx: 13, gy: 19 },
  spots: [{ gx: 12, gy: 20 }, { gx: 14, gy: 20 }],
};
export const WORK_LOTS: WorkLot[] = [HERB_FIELD, OAK_GROVE, RIVER_BANK];

export function buildTown(opts?: { ignoreOverride?: boolean }): TownLayout {
  const N = TOWN_SIZE;
  const ground: TownGround[][] = Array.from({ length: N }, () => Array<TownGround>(N).fill('grass'));
  const features: TownFeature[] = [];
  const blocked = new Set<string>();
  const waterArt = new Set<string>();
  const inside = (c: Cell) => c.gx >= 0 && c.gy >= 0 && c.gx < N && c.gy < N;
  const paint = (g: TownGround, x0: number, y0: number, x1: number, y1: number) => {
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) if (inside({ gx, gy })) ground[gy][gx] = g;
  };
  const occupied = (c: Cell) => blocked.has(cellKey(c));
  const add = (kind: TownFeatureKind, gx: number, gy: number, extra: Partial<TownFeature> = {}) => {
    const [w, h] = FOOTPRINT[kind] ?? [1, 1];
    const cells: Cell[] = [];
    for (let x = gx; x < gx + w; x++) for (let y = gy; y < gy + h; y++) cells.push({ gx: x, gy: y });
    if (cells.some((c) => !inside(c) || occupied(c))) return;
    for (const c of cells) blocked.add(cellKey(c));
    features.push({ id: features.length + 1, kind, at: { gx, gy }, w, h, ...extra });
  };
  const fenceRun = (kind: 'wood-fence' | 'stone-fence', from: Cell, to: Cell, gaps: Cell[] = []) => {
    const facing: 0 | 1 = from.gy === to.gy ? 0 : 1;
    const steps = Math.max(Math.abs(to.gx - from.gx), Math.abs(to.gy - from.gy));
    const sx = Math.sign(to.gx - from.gx);
    const sy = Math.sign(to.gy - from.gy);
    for (let i = 0; i <= steps; i++) {
      const c = { gx: from.gx + sx * i, gy: from.gy + sy * i };
      if (gaps.some((g) => g.gx === c.gx && g.gy === c.gy)) continue;
      add(kind, c.gx, c.gy, { facing });
    }
  };

  // ---- Streets ----------------------------------------------------------------------
  paint('road', 18, 1, 21, RIVER_GY - 1);            // the avenue, N gate to bridge
  paint('road', 19, 0, 20, 0);                       // N gate threshold
  paint('road', 0, 9, SETTLED - 1, 11);              // the high street (W gate to E gate)
  paint('earth', SETTLED, 9, N - 1, 11);             // high street becomes a forest trail east
  paint('road', 12, 7, 27, 13);                      // the market plaza
  paint('earth', 10, 6, 30, 6);                      // north plaza service yard
  paint('earth', 10, 7, 11, 7);
  paint('earth', 28, 7, 30, 7);
  paint('earth', 17, 14, 17, 17);                    // storage house hand-in yard
  paint('road', 18, RIVER_GY + 5, 21, N - 1);        // farm road south of the bridge
  paint('earth', 16, 29, 17, 29);                    // path to the herb field gate
  paint('earth', 22, 29, 22, 29);                    // path to the oak grove gate
  paint('road', 8, 36, 33, 37);                      // south residential cross street
  paint('earth', 8, HERB_FIELD.min.gy, 15, HERB_FIELD.max.gy);
  paint('grass', 23, 26, 31, 34);

  // ---- River and bridge ---------------------------------------------------------------
  for (let gx = 0; gx < N; gx += RIVER_PIECE) {
    features.push({ id: features.length + 1, kind: gx === BRIDGE_GX ? 'river-bridge' : 'river', at: { gx, gy: RIVER_GY }, w: RIVER_PIECE, h: 5 });
    for (let x = gx; x < gx + RIVER_PIECE && x < N; x++) {
      for (let y = RIVER_GY; y < RIVER_GY + 5; y++) {
        waterArt.add(cellKey({ gx: x, gy: y }));
        // The lane beside the deck falls over the near parapet and water.
        const deck = x === BRIDGE_LANE_GX;
        if (y > RIVER_GY && y < RIVER_GY + 4 && !deck) blocked.add(cellKey({ gx: x, gy: y }));
      }
    }
  }

  // ---- Ponds (water cells measured from the art by tools/build_town_assets.py) -------
  const pondArea = new Set<string>();
  const pond = (gx: number, gy: number) => {
    features.push({ id: features.length + 1, kind: 'pond', at: { gx, gy }, w: 6, h: 6 });
    for (let x = gx; x < gx + 6; x++) for (let y = gy; y < gy + 6; y++) pondArea.add(cellKey({ gx: x, gy: y }));
    for (const [x, y] of waterCells.pond.water) blocked.add(cellKey({ gx: gx + x, gy: gy + y }));
  };
  pond(1, 13);
  pond(1, 27);
  pond(37, 27); // woodland pond east of the farms

  // ---- Town wall: slim stone fences with gates and watchtowers ------------------------
  add('watchtower', 0, 0);
  add('watchtower', 18, 0);
  add('watchtower', 21, 0);
  add('watchtower', SETTLED - 1, 0);
  add('watchtower', 0, RIVER_GY - 1);
  add('watchtower', SETTLED - 1, RIVER_GY - 1);
  fenceRun('stone-fence', { gx: 1, gy: 0 }, { gx: SETTLED - 2, gy: 0 }, [{ gx: 18, gy: 0 }, { gx: 19, gy: 0 }, { gx: 20, gy: 0 }, { gx: 21, gy: 0 }]);
  fenceRun('stone-fence', { gx: SETTLED - 1, gy: 1 }, { gx: SETTLED - 1, gy: RIVER_GY - 2 }, [{ gx: SETTLED - 1, gy: 9 }, { gx: SETTLED - 1, gy: 10 }, { gx: SETTLED - 1, gy: 11 }]);
  fenceRun('stone-fence', { gx: 0, gy: 1 }, { gx: 0, gy: RIVER_GY - 2 }, [{ gx: 0, gy: 9 }, { gx: 0, gy: 10 }, { gx: 0, gy: 11 }]);

  // ---- Civic & shop buildings around the plaza ----------------------------------------
  add('alchemy-house', 10, 2);
  add('workshop', 15, 3);
  add('hall', 23, 2);
  add('training', 28, 3);
  add('storage', 14, 14);
  add('tool-shop', 23, 14);
  add('blacksmith-forgery', 28, 14);

  // ---- Market stalls and stone wells --------------------------------------------------
  for (const gx of [23, 26]) add('stall', gx, 5);
  for (const gx of [13, 15, 17]) add('stall', gx, 8, { flipped: true });
  for (const gx of [22, 24, 26]) add('stall', gx, 8);
  for (const gx of [13, 15]) add('stall', gx, 12, { flipped: true });
  add('well', 16, 12);
  add('well', 23, 12);
  for (const gx of [24, 26]) add('stall', gx, 12);
  add('well', 3, 4);
  add('well', 12, 38);
  add('well', 28, 38);

  // ---- Cottage blocks (34 cottages) ---------------------------------------------------
  for (const gy of [2, 5, 7]) {
    for (const gx of [2, 4, 6]) add('cottage', gx, gy, { flipped: (gx + gy) % 2 === 1 });
  }
  for (const gy of [2, 4, 6]) {
    for (const gx of [31, 33]) add('cottage', gx, gy, { flipped: gx === 31 });
  }
  add('cottage', 10, 13, { flipped: true });
  add('cottage', 12, 15);
  add('cottage', 10, 16, { flipped: true });
  add('cottage', 33, 14);
  add('cottage', 33, 16, { flipped: true });

  // ---- Farmland: the two work lots, fenced in wood ------------------------------------
  for (const lot of WORK_LOTS) {
    if (lot.kind === 'fish') continue;
    const { min, max, gate } = lot;
    fenceRun('wood-fence', { gx: min.gx, gy: min.gy }, { gx: max.gx, gy: min.gy }, [gate]);
    fenceRun('wood-fence', { gx: min.gx, gy: max.gy }, { gx: max.gx, gy: max.gy }, [gate]);
    fenceRun('wood-fence', { gx: min.gx, gy: min.gy + 1 }, { gx: min.gx, gy: max.gy - 1 }, [gate]);
    fenceRun('wood-fence', { gx: max.gx, gy: min.gy + 1 }, { gx: max.gx, gy: max.gy - 1 }, [gate]);
    // Oak trees block their cells; herb plots stay walkable.
    if (lot.kind === 'wood') for (const t of lot.spots) blocked.add(cellKey(t));
  }
  // South residential cottages (14 cottages).
  for (const gy of [35, 39]) {
    for (const gx of [9, 12, 15]) add('cottage', gx, gy, { flipped: gy === 39 });
    for (const gx of [24, 27, 30, 33]) add('cottage', gx, gy, { flipped: (gx + gy) % 2 === 1 });
  }

  // ---- Woods: a forest belt east of the wall and south of the cottages ----------------
  // Deterministic scatter on alternating cells, thinning beside trails and water.
  const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
  for (let gy = 0; gy < N; gy++) {
    for (let gx = 0; gx < N; gx++) {
      const woods = gx >= SETTLED || gy >= 41;
      if (!woods || (gx + gy) % 2 !== 0) continue;
      const c = { gx, gy };
      if (ground[gy][gx] !== 'grass' || waterArt.has(cellKey(c)) || pondArea.has(cellKey(c))) continue;
      const nearTrail = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) =>
        inside({ gx: gx + dx, gy: gy + dy }) && ground[gy + dy][gx + dx] !== 'grass');
      const roll = hash(gx, gy) % 100;
      if (roll < (nearTrail ? 20 : 72)) add(roll % 3 === 0 ? 'grove' : 'pine', gx, gy, { flipped: roll % 2 === 1 });
    }
  }

  const base: TownLayout = { size: N, ground, features, lots: WORK_LOTS, blocked, waterArt };
  if (!opts?.ignoreOverride) {
    const saved = getSavedTownLayout('town');
    if (saved) {
      return applySavedTownLayout(base, saved, {
        pondWater: waterCells.pond.water as [number, number][],
        bridgeLaneOffset: BRIDGE_LANE_GX - BRIDGE_GX,
      });
    }
  }
  return base;
}

export const TOWN = buildTown();

/** The lot whose fenced area contains a cell. */
export function lotAt(c: Cell): WorkLot | undefined {
  return WORK_LOTS.find((l) => c.gx >= l.min.gx && c.gx <= l.max.gx && c.gy >= l.min.gy && c.gy <= l.max.gy);
}
