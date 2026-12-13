// Frostveil Town: a hand-authored 48 × 48 walled winter town with no monsters. Built from the
// Frostveil town kit (buildings, walls, gate, well, stalls, braziers) and the Frostveil tundra
// art, every piece at 1:1 world scale with its manifest footprint (one 64 × 32 cell per tile).
// Snow-capped stone walls with 3 × 3 watchtowers at the corners and four 4 × 2 gates enclose a
// frost-dusted cobble avenue and cross street that meet at a flagstone market plaza. Civic
// buildings fill the north, a shop row faces the avenue south of the plaza, and cottages line
// the residential lanes, leaving walkways of two or more tiles between buildings. Outside the
// wall, two wood-fenced work lots (Frostherb Field and Frostwood Grove) sit on the south
// farmland beside a frozen pond, and snow-laden pines ring the map edges.
import buildings from '../../assets/maps/frostveil-town/buildings/buildings.json';
import townProps from '../../assets/maps/frostveil-town/props/props.json';
import tundraFlora from '../../assets/maps/frostveil-tundra/flora/flora.json';
import lake from '../../assets/maps/frostveil-tundra/water/frozen-ice-lake.json';
import { cellKey, type Cell } from './room';
import type { MapFeature, MapStructure, MapTile, OverworldMap } from './overworld';
import { applySavedOverworldLayout, getSavedTownLayout } from './townOverride';

export const FROSTVEIL_TOWN_SIZE = 48;
export const FROSTVEIL_TOWN_PLAZA: Cell = { gx: 23, gy: 23 };
export const WALL_MIN = 6;
export const WALL_MAX = 41;
/** The frozen pond is the ice-lake art at half scale (6 × 6), since a 12 × 12 lake can't fit outside the wall. */
const POND_SCALE = 0.5;

type TownArt = keyof typeof buildings | keyof typeof townProps;
type FloraArt = keyof typeof tundraFlora;
const FOOTPRINT: Record<string, number[]> = Object.fromEntries(
  Object.entries({ ...buildings, ...townProps }).map(([id, d]) => [id, d.footprint]),
);
export const townArt = (id: TownArt) => `frostveil-town/${id}`;
const floraArt = (id: FloraArt) => `frostveil-tundra/${id}`;

export interface FrostveilLot { name: string; kind: 'crop' | 'wood'; min: Cell; max: Cell; gate: Cell }
export const FROSTVEIL_LOTS: FrostveilLot[] = [
  { name: 'Frostherb Field', kind: 'crop', min: { gx: 8, gy: 43 }, max: { gx: 19, gy: 47 }, gate: { gx: 19, gy: 45 } },
  { name: 'Frostwood Grove', kind: 'wood', min: { gx: 28, gy: 43 }, max: { gx: 39, gy: 47 }, gate: { gx: 28, gy: 45 } },
];

/** The storage house (4 × 4, entrance on its east face); workers unload standing at `door`. */
export const FROSTVEIL_STORAGE = { at: { gx: 17, gy: 33 } as Cell, door: { gx: 21, gy: 34 } as Cell };

/** Frostwood Grove's three trees (one row inside the lot), chopped by rented farmers. */
export const FROSTWOOD_OAKS: readonly Cell[] = [{ gx: 31, gy: 45 }, { gx: 34, gy: 45 }, { gx: 37, gy: 45 }];
/** A rimestone quarry east of the wall: two 2 × 2 snow-capped boulders, worked by rented miners. */
export const FROSTVEIL_QUARRY = {
  name: 'Rimestone Quarry',
  min: { gx: 42, gy: 12 } as Cell,
  max: { gx: 47, gy: 19 } as Cell,
  // Side by side on screen (same gx + gy), so neither boulder hides the miner at the other.
  rocks: [
    { gx: 43, gy: 16, art: 'snow-capped-boulder-a' },
    { gx: 46, gy: 13, art: 'snow-capped-boulder-b' },
  ] as const,
};

export interface FrostveilTownMap extends OverworldMap {
  plaza: Cell;
  lots: FrostveilLot[];
}

export function buildFrostveilTown(opts?: { ignoreOverride?: boolean }): FrostveilTownMap {
  const N = FROSTVEIL_TOWN_SIZE;
  const inside = (gx: number, gy: number) => gx >= 0 && gy >= 0 && gx < N && gy < N;
  const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
  const ground: MapTile['ground'][][] = Array.from({ length: N }, () => Array<MapTile['ground']>(N).fill('grass'));
  const paint = (g: MapTile['ground'], x0: number, y0: number, x1: number, y1: number) => {
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) if (inside(gx, gy)) ground[gy][gx] = g;
  };
  const structures: MapStructure[] = [];
  const features: MapFeature[] = [];
  const blocked = new Set<string>();
  /** Cells kept clear of scattered pines: structures, lots, the pond and the roads. */
  const reserved = new Set<string>();
  const reserve = (x0: number, y0: number, x1: number, y1: number) => {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) reserved.add(cellKey({ gx: x, gy: y }));
  };
  const claim = (gx: number, gy: number, w: number, h: number, what: string, open: (dx: number, dy: number) => boolean = () => false) => {
    for (let x = gx; x < gx + w; x++) for (let y = gy; y < gy + h; y++) {
      const k = cellKey({ gx: x, gy: y });
      if (!inside(x, y) || blocked.has(k)) throw new Error(`Frostveil Town: ${what} at ${gx},${gy} overlaps`);
      if (!open(x - gx, y - gy)) blocked.add(k);
      reserved.add(k);
    }
  };
  /** A town-kit piece at its manifest footprint; `alongY` turns a 2 × 1 wall or 4 × 2 gate to run along gy. */
  const add = (art: TownArt, gx: number, gy: number, opts: { alongY?: boolean; flipped?: boolean } = {}) => {
    const [fw, fh] = FOOTPRINT[art];
    const [w, h] = opts.alongY ? [fh, fw] : [fw, fh];
    // The gate's pillars stand at its two ends; the two middle cells are the open passage.
    const gate = art === 'frostveil-town-gate';
    claim(gx, gy, w, h, art, gate ? (dx, dy) => (opts.alongY ? dy : dx) === 1 || (opts.alongY ? dy : dx) === 2 : undefined);
    structures.push({ kind: 'scenery', art: townArt(art), at: { gx, gy }, w, h, flipped: opts.alongY || opts.flipped || undefined });
  };

  // ---- Ground: snow everywhere, frost-dusted cobble streets, flagstone plaza, packed trails outside.
  for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
    const outside = gx < WALL_MIN || gy < WALL_MIN || gx > WALL_MAX || gy > WALL_MAX;
    if (outside && hash(gx >> 2, gy >> 2) % 6 === 0) ground[gy][gx] = 'moss';
  }
  paint('earth', 23, 0, 24, N - 1);            // caravan trails beyond the gates
  paint('earth', 0, 23, N - 1, 24);
  paint('earth', 17, 1, 30, 4);                // Gate Forecourt north of N gate
  reserve(17, 1, 30, 4);
  paint('road', 22, WALL_MIN + 2, 25, WALL_MAX - 2); // main N-S avenue inside the wall
  paint('road', 23, WALL_MIN, 24, WALL_MAX);   // N and S gate thresholds
  paint('road', WALL_MIN + 2, 22, WALL_MAX - 2, 25); // main W-E cross street inside the wall
  paint('road', WALL_MIN, 23, WALL_MAX, 24);   // W and E gate thresholds
  paint('plaza', 18, 17, 29, 29);              // the market plaza
  paint('road', 15, 9, 16, 39);                // west local lane
  paint('road', 33, 9, 34, 39);                // east local lane
  paint('road', 17, 14, 32, 16);               // north plaza cross lane
  paint('road', 8, 17, 16, 18);                // west residential cross lane
  paint('road', 8, 31, 16, 31);                // south-west cross lane
  paint('road', 33, 31, 39, 31);               // south-east cross lane
  paint('earth', 17, 33, 21, 38);              // storage house service & hand-in yard
  paint('earth', 26, 35, 32, 36);              // shop service yard
  paint('earth', 3, 21, 3, 22);                // path from Frozen Pond to W gate road
  paint('earth', 44, 20, 44, 22);              // path from Rimestone Quarry to E gate road
  for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
    if (ground[gy][gx] === 'road' || ground[gy][gx] === 'plaza' || ground[gy][gx] === 'earth') reserved.add(cellKey({ gx, gy }));
  }

  // ---- The wall: watchtowers on the corners, gates on the four roads, 2 × 1 wall segments between.
  for (const [gx, gy] of [[WALL_MIN - 1, WALL_MIN - 1], [WALL_MAX - 1, WALL_MIN - 1], [WALL_MIN - 1, WALL_MAX - 1], [WALL_MAX - 1, WALL_MAX - 1]]) {
    add('frostveil-watchtower', gx, gy);
  }
  add('frostveil-town-gate', 22, WALL_MIN);
  add('frostveil-town-gate', 22, WALL_MAX - 1);
  add('frostveil-town-gate', WALL_MIN, 22, { alongY: true });
  add('frostveil-town-gate', WALL_MAX - 1, 22, { alongY: true });
  for (const start of [WALL_MIN + 2, 26]) {
    for (let i = start; i < start + 14; i += 2) {
      add('frostveil-snow-capped-stone-wall', i, WALL_MIN);
      add('frostveil-snow-capped-stone-wall', i, WALL_MAX);
      add('frostveil-snow-capped-stone-wall', WALL_MIN, i, { alongY: true });
      add('frostveil-snow-capped-stone-wall', WALL_MAX, i, { alongY: true });
    }
  }

  // ---- Gate Forecourt (north of N gate).
  add('frostveil-winter-market-stall', 18, 2);
  add('frostveil-winter-market-stall', 28, 2, { flipped: true });
  add('frostveil-town-street-brazier', 21, 3);
  add('frostveil-town-street-brazier', 25, 3);

  // ---- Civic quarter (north).
  add('frostveil-guild-hall', 9, 9);
  add('frostveil-training-yard', 17, 9);
  add('frostveil-town-hall', 27, 9);
  add('frostveil-workshop', 35, 9);

  // ---- Market plaza: wells, winter stalls and street braziers around the crossing.
  add('frostveil-winter-market-stall', 18, 18);
  add('frostveil-winter-market-stall', 20, 18);
  add('frostveil-winter-market-stall', 26, 18, { flipped: true });
  add('frostveil-frost-rimmed-stone-well', 28, 19);
  add('frostveil-town-street-brazier', 18, 24);
  add('frostveil-town-street-brazier', 28, 24);
  add('frostveil-frost-rimmed-stone-well', 19, 27);
  add('frostveil-winter-market-stall', 28, 27, { flipped: true });

  // ---- South quarter: storage house (hand-in facing avenue) and shops.
  add('frostveil-storage-house', FROSTVEIL_STORAGE.at.gx, FROSTVEIL_STORAGE.at.gy);
  add('frostveil-tool-shop', 10, 33);
  add('frostveil-alchemy-house', 27, 32);
  add('frostveil-blacksmith-forgery', 26, 37);

  // ---- Residential lanes (14 cottages) and street braziers.
  for (const [gx, gy] of [
    [8, 14], [12, 14], [8, 19], [12, 19],
    [8, 27], [12, 27], [9, 37],
    [35, 13], [35, 19], [38, 18],
    [35, 27], [35, 33], [38, 32], [35, 37],
  ]) add('frostveil-cottage', gx, gy, { flipped: hash(gx, gy) % 2 === 1 });
  add('frostveil-town-street-brazier', 38, 14);
  add('frostveil-town-street-brazier', 30, 30);
  add('frostveil-town-street-brazier', 12, 37);

  // ---- South farmland: wood-fenced work lots with crop rows and frostwood trees.
  for (const lot of FROSTVEIL_LOTS) {
    const { min, max, gate } = lot;
    paint('earth', min.gx, min.gy, max.gx, max.gy);
    reserve(min.gx - 1, min.gy - 1, max.gx + 1, max.gy);
    const fence = (x: number, y: number, facing: 0 | 1) => {
      if (x === gate.gx && y === gate.gy) return;
      claim(x, y, 1, 1, 'wood fence');
      structures.push({ kind: 'wood-fence', at: { gx: x, gy: y }, w: 1, h: 1, facing });
    };
    for (let x = min.gx; x <= max.gx; x++) { fence(x, min.gy, 0); fence(x, max.gy, 0); }
    for (let y = min.gy + 1; y < max.gy; y++) { fence(min.gx, y, 1); fence(max.gx, y, 1); }
    if (lot.kind === 'crop') {
      for (let x = min.gx + 1; x < max.gx; x++) for (let y = min.gy + 1; y < max.gy; y++) {
        if ((y - min.gy) % 2 === 0 || Math.abs(x - gate.gx) + Math.abs(y - gate.gy) <= 1) continue; // furrows
        structures.push({ kind: 'crop', at: { gx: x, gy: y }, w: 1, h: 1, scale: 1.5, stage: hash(x, y) % 3 === 0 ? 'small-sprout' : 'large-sprout' });
      }
    } else {
      for (const { gx: x, gy: y } of FROSTWOOD_OAKS) {
        claim(x, y, 1, 1, 'frostwood tree');
        structures.push({ kind: 'oak', at: { gx: x, gy: y }, w: 1, h: 1 });
      }
    }
  }
  paint('earth', 20, 45, 22, 45); // path from the avenue to the field gate
  paint('earth', 25, 45, 27, 45); // and to the grove gate

  // ---- Quarry east of the wall: snow-capped boulders in the snowfield, clear of the pine ring.
  {
    const { min, max, rocks } = FROSTVEIL_QUARRY;
    reserve(min.gx, min.gy, max.gx, max.gy);
    for (const r of rocks) {
      claim(r.gx, r.gy, 2, 2, 'quarry boulder');
      structures.push({ kind: 'scenery', art: `frostveil-tundra/${r.art}`, at: { gx: r.gx, gy: r.gy }, w: 2, h: 2 });
    }
  }

  // ---- A frozen pond west of the wall, north of W gate (half-scale ice lake; only its open water blocks).
  const pond = { gx: 0, gy: 15 };
  const pondSize = Math.round(lake.footprint[0] * POND_SCALE);
  features.push({ kind: 'ice-lake', at: pond, w: pondSize, h: pondSize, scale: POND_SCALE });
  reserve(pond.gx, pond.gy, pond.gx + pondSize - 1, pond.gy + pondSize - 1);
  for (const [x, y] of lake.water) blocked.add(cellKey({ gx: pond.gx + Math.floor(x * POND_SCALE), gy: pond.gy + Math.floor(y * POND_SCALE) }));

  // ---- Snow-laden pines (and the odd dead tree or scrub) ringing the map edges.
  for (let gy = 0; gy < N - 1; gy++) for (let gx = 0; gx < N - 1; gx++) {
    const ring = Math.min(gx, gy, N - 2 - gx, N - 2 - gy) <= 3 && (gx < WALL_MIN - 1 || gy < WALL_MIN - 1 || gx > WALL_MAX || gy > WALL_MAX);
    if (!ring || (gx + gy) % 2 !== 0 || hash(gx, gy) % 100 >= 58) continue;
    const cells = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => cellKey({ gx: gx + dx, gy: gy + dy }));
    if (cells.some((k) => reserved.has(k) || blocked.has(k))) continue;
    const roll = hash(gy, gx) % 10;
    const art: FloraArt = roll < 7 ? 'snow-laden-pine' : roll < 9 ? 'frost-bitten-dead-tree' : 'snow-capped-scrub';
    for (const k of cells) { blocked.add(k); reserved.add(k); }
    structures.push({ kind: 'scenery', art: floraArt(art), at: { gx, gy }, w: 2, h: 2, flipped: hash(gx, gy) % 2 === 1 || undefined });
  }

  const tiles: MapTile[] = [];
  const walls: Cell[] = [];
  for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
    const h = hash(gx, gy);
    if (blocked.has(cellKey({ gx, gy }))) walls.push({ gx, gy });
    tiles.push({ gx, gy, ground: ground[gy][gx], variant: h % 4, flipped: (h >> 3) % 2 === 1 });
  }
  const labels = [...FROSTVEIL_LOTS, FROSTVEIL_QUARRY]
    .map((l) => ({ text: l.name, at: { gx: (l.min.gx + l.max.gx + 1) / 2, gy: l.min.gy - 0.2 } }));
  const base: FrostveilTownMap = {
    id: 'frostveiltown', size: N, tiles, props: new Set(blocked), features, structures, labels,
    plaza: FROSTVEIL_TOWN_PLAZA, lots: FROSTVEIL_LOTS,
    grid: { bounds: { minGx: 0, maxGx: N - 1, minGy: 0, maxGy: N - 1 }, walls },
  };
  if (!opts?.ignoreOverride) {
    const saved = getSavedTownLayout('frostveiltown');
    if (saved) {
      return applySavedOverworldLayout(base, saved, {
        waterBlockedCells: (f) => {
          if (f.kind !== 'ice-lake') return [];
          const sc = f.scale ?? 1;
          return lake.water.map(([x, y]) => ({ gx: f.at.gx + Math.floor(x * sc), gy: f.at.gy + Math.floor(y * sc) }));
        },
        openStructureCells: (s) => {
          if (s.kind === 'scenery' && s.art === townArt('frostveil-town-gate')) {
            const alongY = s.h > s.w;
            return (dx, dy) => (alongY ? dy : dx) === 1 || (alongY ? dy : dx) === 2;
          }
          return undefined;
        },
      });
    }
  }
  return base;
}
