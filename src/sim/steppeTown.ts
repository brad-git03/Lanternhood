// Steppe Town: a hand-authored 48 × 48 walled desert town on the Sunscar Steppe. No monsters.
// Built from the Sunscar Steppe tiles, flora, landmarks and oases plus the Emberstead
// buildings, enlarged so cottages fill 2 × 2 cells and the civic buildings read as landmarks.
// A paved avenue and cross street meet at a market plaza inside a stone wall with watchtowers;
// fenced herb farms and oases sit on the open steppe outside the wall.
import oasis from '../../assets/maps/sunscar-steppe/water/desert-oasis-pond.json';
import { cellKey, type Cell } from './room';
import type { MapFeature, MapStructure, MapTile, OverworldMap, StructureKind } from './overworld';
import { STEPPE_BLOCKING_PROPS } from './steppe';

export const STEPPE_TOWN_SIZE = 48;
export const STEPPE_TOWN_PLAZA: Cell = { gx: 22, gy: 24 };
/** The stone wall's corners; the town's lanes and blocks sit inside. */
const WALL_MIN = 6;
const WALL_MAX = 39;
const OASIS = oasis.footprint[0];

/** Art footprint × scale: how many cells each (enlarged) structure covers. */
const SIZES: Record<Exclude<StructureKind, 'scenery' | 'oak'>, { w: number; h: number; scale: number }> = {
  hall: { w: 5, h: 3, scale: 1.5 },
  'guild-hall': { w: 4, h: 5, scale: 1.2 },
  'storage-house': { w: 4, h: 4, scale: 1.25 },
  'tool-shop': { w: 4, h: 4, scale: 1 },
  'blacksmith-forgery': { w: 4, h: 4, scale: 1 },
  'alchemy-house': { w: 4, h: 4, scale: 1 },
  workshop: { w: 3, h: 3, scale: 1.5 },
  training: { w: 3, h: 3, scale: 1.5 },
  cottage: { w: 2, h: 2, scale: 2 },
  watchtower: { w: 1, h: 1, scale: 1.35 },
  stall: { w: 1, h: 1, scale: 1.4 },
  well: { w: 1, h: 1, scale: 1.25 },
  'wood-fence': { w: 1, h: 1, scale: 1 },
  'stone-fence': { w: 1, h: 1, scale: 1 },
  crop: { w: 1, h: 1, scale: 1.5 },
};

export interface FarmLot { name: string; min: Cell; max: Cell; gate: Cell }
export const STEPPE_TOWN_FARMS: FarmLot[] = [
  { name: 'Sunroot Field', min: { gx: 8, gy: 41 }, max: { gx: 19, gy: 46 }, gate: { gx: 19, gy: 43 } },
  { name: 'Saffron Field', min: { gx: 26, gy: 41 }, max: { gx: 37, gy: 46 }, gate: { gx: 26, gy: 43 } },
  { name: 'East Terraces', min: { gx: 41, gy: 8 }, max: { gx: 46, gy: 19 }, gate: { gx: 43, gy: 8 } },
];

/**
 * The storage house (4 × 4, entrance on its south-east face). Workers stand at `door` to unload,
 * matching the art's entrance socket (`approachCell` scaled to the enlarged footprint).
 */
export const STEPPE_TOWN_STORAGE = { at: { gx: 14, gy: 25 } as Cell, door: { gx: 18, gy: 26 } as Cell };

/** A sandstone quarry on the open steppe west of the wall, worked by rented miners. */
export const STEPPE_TOWN_QUARRY = {
  name: 'Sunstone Quarry',
  min: { gx: 1, gy: 27 } as Cell,
  max: { gx: 5, gy: 32 } as Cell,
  rocks: [
    { gx: 2, gy: 28, prop: 'sandstone-boulders-a' },
    { gx: 2, gy: 31, prop: 'sandstone-boulders-b' },
  ] as const,
};

export interface SteppeTownMap extends OverworldMap {
  plaza: Cell;
  farms: FarmLot[];
}

export function buildSteppeTown(): SteppeTownMap {
  const N = STEPPE_TOWN_SIZE;
  const inside = (gx: number, gy: number) => gx >= 0 && gy >= 0 && gx < N && gy < N;
  const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
  const ground: MapTile['ground'][][] = Array.from({ length: N }, () => Array<MapTile['ground']>(N).fill('grass'));
  const paint = (g: MapTile['ground'], x0: number, y0: number, x1: number, y1: number) => {
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) if (inside(gx, gy)) ground[gy][gx] = g;
  };
  const structures: MapStructure[] = [];
  const features: MapFeature[] = [];
  const blocked = new Set<string>();
  /** Cells kept clear of scattered flora (structures, farms, oases, roads). */
  const reserved = new Set<string>();
  const reserve = (x0: number, y0: number, x1: number, y1: number) => {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) reserved.add(cellKey({ gx: x, gy: y }));
  };
  const add = (kind: Exclude<StructureKind, 'scenery' | 'oak'>, gx: number, gy: number, extra: Partial<MapStructure> = {}) => {
    const { w, h, scale } = SIZES[kind];
    const walkable = kind === 'crop';
    for (let x = gx; x < gx + w; x++) for (let y = gy; y < gy + h; y++) {
      const k = cellKey({ gx: x, gy: y });
      if (!inside(x, y) || (!walkable && blocked.has(k))) throw new Error(`Steppe Town: ${kind} at ${gx},${gy} overlaps`);
      if (!walkable) blocked.add(k);
      reserved.add(k);
    }
    structures.push({ kind, at: { gx, gy }, w, h, scale, ...extra });
  };
  const fenceRun = (kind: 'wood-fence' | 'stone-fence', from: Cell, to: Cell, gaps: Cell[] = []) => {
    const facing: 0 | 1 = from.gy === to.gy ? 0 : 1;
    const steps = Math.max(Math.abs(to.gx - from.gx), Math.abs(to.gy - from.gy));
    const sx = Math.sign(to.gx - from.gx);
    const sy = Math.sign(to.gy - from.gy);
    for (let i = 0; i <= steps; i++) {
      const c = { gx: from.gx + sx * i, gy: from.gy + sy * i };
      if (gaps.some((g) => g.gx === c.gx && g.gy === c.gy) || blocked.has(cellKey(c))) continue;
      add(kind, c.gx, c.gy, { facing });
    }
  };
  const addOasis = (gx: number, gy: number) => {
    features.push({ kind: 'oasis', at: { gx, gy }, w: OASIS, h: OASIS });
    reserve(gx, gy, gx + OASIS - 1, gy + OASIS - 1);
    for (const [x, y] of oasis.water) blocked.add(cellKey({ gx: gx + x, gy: gy + y }));
  };

  // ---- Ground: sandy town yards inside the wall, golden steppe with cracked patches outside.
  for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
    const town = gx > WALL_MIN && gx < WALL_MAX && gy > WALL_MIN && gy < WALL_MAX;
    ground[gy][gx] = town ? (hash(gx, gy) % 9 === 0 ? 'grass' : 'earth') : hash(gx >> 2, gy >> 2) % 5 === 0 ? 'moss' : 'grass';
  }

  // ---- Streets: a paved avenue and cross street through the gates, lanes, and the plaza.
  paint('earth', 22, 0, 23, N - 1);               // caravan trail beyond the gates
  paint('earth', 0, 22, N - 1, 23);
  paint('road', 22, WALL_MIN, 23, WALL_MAX);      // the avenue
  paint('road', WALL_MIN, 22, WALL_MAX, 23);      // the cross street
  paint('road', 19, 19, 26, 26);                  // market plaza
  for (const l of [12, 33]) {
    paint('road', l, WALL_MIN + 1, l, WALL_MAX - 1);
    paint('road', WALL_MIN + 1, l, WALL_MAX - 1, l);
  }
  for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) if (ground[gy][gx] === 'road') reserved.add(cellKey({ gx, gy }));
  reserve(22, 0, 23, N - 1);
  reserve(0, 22, N - 1, 23);

  // ---- Oases: a palm park inside the town, three more on the open steppe.
  addOasis(27, 13);
  addOasis(40, 27);
  addOasis(40, 40);
  addOasis(0, 8);
  paint('grass', 26, 12, 32, 18);

  // ---- Quarry: sandstone boulders on cracked earth, kept clear of scrub.
  {
    const { min, max } = STEPPE_TOWN_QUARRY;
    paint('moss', min.gx, min.gy, max.gx, max.gy);
    reserve(min.gx, min.gy, max.gx, max.gy);
  }

  // ---- Town wall: stone fences, watchtowers on the corners and flanking each gate.
  for (const [gx, gy] of [
    [WALL_MIN, WALL_MIN], [WALL_MAX, WALL_MIN], [WALL_MIN, WALL_MAX], [WALL_MAX, WALL_MAX],
    [21, WALL_MIN], [24, WALL_MIN], [21, WALL_MAX], [24, WALL_MAX],
    [WALL_MIN, 21], [WALL_MIN, 24], [WALL_MAX, 21], [WALL_MAX, 24],
  ]) add('watchtower', gx, gy);
  const gates = [22, 23];
  fenceRun('stone-fence', { gx: WALL_MIN + 1, gy: WALL_MIN }, { gx: WALL_MAX - 1, gy: WALL_MIN }, gates.map((gx) => ({ gx, gy: WALL_MIN })));
  fenceRun('stone-fence', { gx: WALL_MIN + 1, gy: WALL_MAX }, { gx: WALL_MAX - 1, gy: WALL_MAX }, gates.map((gx) => ({ gx, gy: WALL_MAX })));
  fenceRun('stone-fence', { gx: WALL_MIN, gy: WALL_MIN + 1 }, { gx: WALL_MIN, gy: WALL_MAX - 1 }, gates.map((gy) => ({ gx: WALL_MIN, gy })));
  fenceRun('stone-fence', { gx: WALL_MAX, gy: WALL_MIN + 1 }, { gx: WALL_MAX, gy: WALL_MAX - 1 }, gates.map((gy) => ({ gx: WALL_MAX, gy })));

  // ---- Civic quarter north of the plaza.
  add('guild-hall', 14, 7);
  add('hall', 26, 7);
  add('workshop', 14, 13);
  add('training', 14, 17);
  add('well', 25, 11);
  for (const gy of [14, 16]) add('stall', 25, gy, { flipped: gy === 16 });

  // ---- Market plaza: wells and stalls around the crossing.
  add('well', 20, 20);
  add('well', 25, 25);
  add('stall', 20, 25);
  add('stall', 25, 20, { flipped: true });
  add('stall', 19, 21, { flipped: true });
  add('stall', 26, 24);

  // ---- South quarter: the storage house (its south-east door opens onto the plaza, with the
  // yard in front kept clear for workers unloading), a market yard and homes.
  add('storage-house', STEPPE_TOWN_STORAGE.at.gx, STEPPE_TOWN_STORAGE.at.gy);
  for (const [gx, gy] of [[28, 25], [30, 25], [28, 28], [30, 28]] as const) add('stall', gx, gy, { flipped: gx === 30 });
  add('well', 29, 30);
  add('tool-shop', 14, 34);
  add('blacksmith-forgery', 14, 29);
  add('alchemy-house', 25, 34);

  // ---- Cottage blocks.
  const cottages: [number, number][] = [
    [7, 7], [10, 7], [7, 10], [10, 10], [19, 8],
    [34, 7], [37, 7], [34, 10], [37, 10],
    [7, 13], [10, 13], [7, 16], [10, 16], [7, 19], [10, 19], [19, 14],
    [34, 13], [37, 13], [34, 16], [37, 16], [34, 19], [37, 19],
    [7, 24], [10, 24], [7, 27], [10, 27], [7, 30], [10, 30],
    [24, 30],
    [34, 24], [37, 24], [34, 27], [37, 27], [34, 30], [37, 30],
    [7, 34], [10, 34], [7, 37], [10, 37], [18, 34], [31, 34],
    [34, 34], [37, 34], [34, 37], [37, 37],
  ];
  for (const [gx, gy] of cottages) add('cottage', gx, gy, { flipped: hash(gx, gy) % 2 === 1 });

  // ---- Farms: wood-fenced herb fields on the steppe, crops in rows on sandy soil.
  for (const farm of STEPPE_TOWN_FARMS) {
    const { min, max, gate } = farm;
    paint('earth', min.gx, min.gy, max.gx, max.gy);
    reserve(min.gx - 1, min.gy - 1, max.gx + 1, max.gy + 1);
    fenceRun('wood-fence', { gx: min.gx, gy: min.gy }, { gx: max.gx, gy: min.gy }, [gate]);
    fenceRun('wood-fence', { gx: min.gx, gy: max.gy }, { gx: max.gx, gy: max.gy }, [gate]);
    fenceRun('wood-fence', { gx: min.gx, gy: min.gy + 1 }, { gx: min.gx, gy: max.gy - 1 }, [gate]);
    fenceRun('wood-fence', { gx: max.gx, gy: min.gy + 1 }, { gx: max.gx, gy: max.gy - 1 }, [gate]);
    const alongX = max.gx - min.gx >= max.gy - min.gy;
    for (let x = min.gx + 1; x < max.gx; x++) for (let y = min.gy + 1; y < max.gy; y++) {
      const row = alongX ? y - min.gy : x - min.gx;
      if (row % 2 === 0) continue; // walkable furrows between crop rows
      if (Math.abs(x - gate.gx) + Math.abs(y - gate.gy) <= 1) continue;
      add('crop', x, y, { stage: hash(x, y) % 4 === 0 ? 'small-sprout' : 'large-sprout' });
    }
  }
  // Paths from the trails to each farm gate.
  paint('earth', 20, 43, 21, 43);
  paint('earth', 24, 43, 25, 43);
  paint('earth', 43, 6, 43, 7);
  paint('earth', 40, 6, 43, 6);

  // ---- Flora: steppe scrub outside the wall, the odd agave and grass tuft in town yards.
  const tiles: MapTile[] = [];
  const props = new Set<string>(blocked);
  const walls: Cell[] = [];
  for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
    const key = cellKey({ gx, gy });
    const h = hash(gx, gy);
    const roll = h % 1000;
    const town = gx >= WALL_MIN && gx <= WALL_MAX && gy >= WALL_MIN && gy <= WALL_MAX;
    let prop: MapTile['prop'] = STEPPE_TOWN_QUARRY.rocks.find((r) => r.gx === gx && r.gy === gy)?.prop;
    if (!prop && !reserved.has(key) && !blocked.has(key)) {
      const edge = Math.min(gx, gy, N - 1 - gx, N - 1 - gy);
      if (town) {
        if (roll < 25) prop = 'desert-agave';
        else if (roll < 90) prop = 'tall-savanna-grass';
      } else if ((gx + gy) % 2 === 0 && roll < (edge < 3 ? 420 : 110)) {
        const pick = (h >> 10) % 100;
        prop = pick < 34 ? 'acacia-tree' : pick < 54 ? 'dry-thornbush' : pick < 70 ? 'desert-agave'
          : pick < 80 ? 'deadwood-stump' : pick < 90 ? 'sandstone-boulders-a' : 'sandstone-boulders-b';
      } else if (roll > 860) prop = 'tall-savanna-grass';
    }
    if (prop && STEPPE_BLOCKING_PROPS.has(prop)) props.add(key);
    if (props.has(key)) walls.push({ gx, gy });
    tiles.push({ gx, gy, ground: ground[gy][gx], variant: h % 4, flipped: (h >> 3) % 2 === 1, ...(prop ? { prop } : {}) });
  }

  const labels = [...STEPPE_TOWN_FARMS, STEPPE_TOWN_QUARRY]
    .map((f) => ({ text: f.name, at: { gx: (f.min.gx + f.max.gx + 1) / 2, gy: f.min.gy - 0.2 } }));
  return {
    id: 'steppetown', size: N, tiles, props, features, structures, labels,
    plaza: STEPPE_TOWN_PLAZA, farms: STEPPE_TOWN_FARMS,
    grid: { bounds: { minGx: 0, maxGx: N - 1, minGy: 0, maxGy: N - 1 }, walls },
  };
}
