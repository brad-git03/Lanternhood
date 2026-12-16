// Emberstead: a hand-authored 36 × 36 open home village (no outer stone wall, no builder).
// Wide 10 × 10 central flagstone Market Plaza with props tucked on the upper rim so characters
// stay clearly visible in the middle. Amphitheater layout: tall civic buildings & interactive
// shops frame the NW/NE/SW quadrants, while the SE quadrant stays low-profile with cottages
// and open yards. Four cardinal gravel raid entrances flanked by watchtowers and a slim
// wooded border ring the village.
import type { GridPoint } from './iso';
import type { MapStructure, MapTile, OverworldMap, StructureKind } from './overworld';
import { cellKey, type Cell } from './room';
import { applySavedOverworldLayout, getSavedTownLayout } from './townOverride';

export const HOME_NAME = 'Emberstead';
export const HOME_SIZE = 36;
export const HOME_RALLY: Cell = { gx: 17, gy: 18 };

/** Main Town Hall footprint center (raid siege target). */
export const HOME_TOWN_HALL_POS: GridPoint = { gx: 12, gy: 6.5 };

/** Gravel raid approach cells at the four cardinal village entrances. */
export const HOME_RAID_SPAWNS: readonly Cell[] = [
  // North path
  { gx: 17, gy: 0 }, { gx: 18, gy: 0 }, { gx: 17, gy: 1 }, { gx: 18, gy: 1 },
  // South path
  { gx: 17, gy: 35 }, { gx: 18, gy: 35 }, { gx: 17, gy: 34 }, { gx: 18, gy: 34 },
  // West path
  { gx: 0, gy: 17 }, { gx: 0, gy: 18 }, { gx: 1, gy: 17 }, { gx: 1, gy: 18 },
  // East path
  { gx: 35, gy: 17 }, { gx: 35, gy: 18 }, { gx: 34, gy: 17 }, { gx: 34, gy: 18 },
];

export type HomeStructureKind =
  | 'hall' | 'guild-hall' | 'storage-house' | 'workshop' | 'training'
  | 'cottage' | 'cottage-townhouse' | 'cottage-thatch' | 'watchtower'
  | 'tool-shop' | 'blacksmith-forgery' | 'alchemy-house'
  | 'stall' | 'well' | 'plaza-fountain' | 'lantern-post' | 'wooden-bench'
  | 'notice-board' | 'crates-barrels' | 'flower-bed' | 'signpost' | 'hay-log-pile'
  | 'wood-fence' | 'oak' | 'scenery';

const NON_BLOCKING_HOME_KINDS: ReadonlySet<HomeStructureKind> = new Set(['flower-bed']);

const SIZES: Record<Exclude<HomeStructureKind, 'scenery' | 'oak'>, { w: number; h: number; scale: number }> = {
  hall: { w: 4, h: 3, scale: 1.35 },
  'guild-hall': { w: 4, h: 4, scale: 1 },
  'storage-house': { w: 3, h: 3, scale: 1 },
  'tool-shop': { w: 4, h: 4, scale: 1 },
  'blacksmith-forgery': { w: 4, h: 4, scale: 1 },
  'alchemy-house': { w: 4, h: 4, scale: 1 },
  workshop: { w: 2, h: 2, scale: 1.1 },
  training: { w: 2, h: 2, scale: 1.1 },
  cottage: { w: 2, h: 2, scale: 1 },
  'cottage-townhouse': { w: 2, h: 2, scale: 1 },
  'cottage-thatch': { w: 2, h: 2, scale: 1 },
  watchtower: { w: 1, h: 1, scale: 1.15 },
  stall: { w: 1, h: 1, scale: 1.25 },
  well: { w: 1, h: 1, scale: 1.2 },
  'plaza-fountain': { w: 2, h: 2, scale: 1 },
  'lantern-post': { w: 1, h: 1, scale: 1 },
  'wooden-bench': { w: 1, h: 1, scale: 1 },
  'notice-board': { w: 1, h: 1, scale: 1 },
  'crates-barrels': { w: 1, h: 1, scale: 1 },
  'flower-bed': { w: 1, h: 1, scale: 1 },
  signpost: { w: 1, h: 1, scale: 1 },
  'hay-log-pile': { w: 1, h: 1, scale: 1 },
  'wood-fence': { w: 1, h: 1, scale: 1 },
};

/** Legacy save shape kept for backward compatibility with older IndexedDB saves. */
export interface Home {
  lots: string[];
  pieces: unknown[];
  nextId: number;
  inventory?: Record<string, number>;
}

export function createHome(): Home {
  return { lots: [], pieces: [], nextId: 1 };
}

export function normalizeHome(_raw: unknown): Home {
  return createHome();
}

/** Building-based recruits have been retired; troops come from the party and shop hires. */
export const homeRecruits = (_home?: Home): number => 0;

export function buildHomeTown(opts?: { ignoreOverride?: boolean }): OverworldMap {
  const N = HOME_SIZE;
  const inside = (gx: number, gy: number) => gx >= 0 && gy >= 0 && gx < N && gy < N;
  const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

  const ground: MapTile['ground'][][] = Array.from({ length: N }, () => Array<MapTile['ground']>(N).fill('grass'));
  const paint = (g: MapTile['ground'], x0: number, y0: number, x1: number, y1: number) => {
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) if (inside(gx, gy)) ground[gy][gx] = g;
  };

  const structures: MapStructure[] = [];
  const occupied = new Set<string>();
  const blocked = new Set<string>();
  const reserved = new Set<string>();

  const reserve = (x0: number, y0: number, x1: number, y1: number) => {
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      if (inside(gx, gy)) reserved.add(cellKey({ gx, gy }));
    }
  };

  const add = (
    kind: Exclude<HomeStructureKind, 'scenery' | 'oak'>,
    gx: number,
    gy: number,
    extra: Partial<MapStructure> = {},
  ) => {
    const { w, h, scale } = SIZES[kind];
    const walkable = NON_BLOCKING_HOME_KINDS.has(kind);
    for (let x = gx; x < gx + w; x++) {
      for (let y = gy; y < gy + h; y++) {
        const k = cellKey({ gx: x, gy: y });
        if (!inside(x, y) || occupied.has(k)) {
          throw new Error(`Emberstead: ${kind} at ${gx},${gy} overlaps`);
        }
        occupied.add(k);
        if (!walkable) blocked.add(k);
        reserved.add(k);
      }
    }
    structures.push({ kind: kind as StructureKind, at: { gx, gy }, w, h, scale, ...extra });
  };

  const addTree = (kind: 'oak' | 'pine', gx: number, gy: number) => {
    const k = cellKey({ gx, gy });
    if (!inside(gx, gy) || occupied.has(k) || reserved.has(k)) return;
    occupied.add(k);
    blocked.add(k);
    reserved.add(k);
    if (kind === 'oak') {
      structures.push({ kind: 'oak', at: { gx, gy }, w: 1, h: 1, flipped: hash(gx, gy) % 2 === 1 });
    } else {
      structures.push({ kind: 'scenery', art: 'pine', at: { gx, gy }, w: 1, h: 1, flipped: hash(gx, gy) % 2 === 1 });
    }
  };

  // ---- Roads, Raid Entrance Paths & Wide 10 × 10 Central Market Plaza ----
  // Gravel raid approach paths from all 4 cardinal edges
  paint('earth', 17, 0, 18, N - 1);
  paint('earth', 0, 17, N - 1, 18);
  // Inner flagstone avenues
  paint('road', 17, 3, 18, 32);
  paint('road', 3, 17, 32, 18);
  // Central Market Plaza (10 × 10 open flagstone square; stage 14..22, 15..22 unobstructed)
  paint('plaza', 13, 13, 22, 22);

  // Civic & district connecting lanes
  paint('road', 8, 8, 16, 9);    // Town Hall & Guild Hall courtyard
  paint('road', 13, 10, 14, 12); // Plaza-to-Town-Hall approach
  paint('road', 19, 10, 29, 10); // NE craft lane (Blacksmith -> Storage / Alchemy)
  paint('road', 11, 19, 12, 25); // SW Tool Shop frontage connecting West Ave, Plaza & SW lane
  paint('road', 6, 25, 16, 25);  // SW cottage lane
  paint('road', 19, 24, 28, 24); // SE residential lane
  paint('road', 26, 19, 26, 25); // SE village green cross-path from East Ave to well

  // Timber plank porches ('moss' maps to planks row 2 in Emberstead tileset)
  paint('moss', 21, 9, 24, 9);   // Blacksmith Forgery porch
  paint('moss', 26, 11, 26, 14); // Alchemy House west porch
  paint('moss', 27, 15, 30, 15); // Alchemy House south porch
  paint('moss', 11, 21, 11, 24); // Tool Shop east porch

  // Reserve all roads, raid paths, plaza, and approaches
  reserve(16, 0, 19, N - 1);
  reserve(0, 16, N - 1, 19);
  reserve(12, 12, 23, 23);
  reserve(8, 8, 16, 12);

  // ---- Grand Plaza Upper Rim & Perimeter (Stage 14..22, 15..22 100% Clear) ----
  add('plaza-fountain', 17, 13);
  add('stall', 13, 14);
  add('stall', 21, 13, { flipped: true });
  add('stall', 13, 19);
  add('wooden-bench', 15, 13);
  add('wooden-bench', 20, 13, { flipped: true });
  add('flower-bed', 16, 14);
  add('flower-bed', 19, 14, { flipped: true });
  add('lantern-post', 12, 13);
  add('lantern-post', 23, 13, { flipped: true });
  add('lantern-post', 13, 22);
  add('lantern-post', 23, 22, { flipped: true });

  // ---- Watchtowers, Wood Fence Wings & Gate Lanterns at 4 Raid Entrances ----
  // North entrance (lantern-scout 18,3 & approach 19,3 unobstructed)
  add('watchtower', 16, 2);
  add('watchtower', 19, 2);
  add('wood-fence', 14, 2, { facing: 0 });
  add('wood-fence', 15, 2, { facing: 0 });
  add('wood-fence', 20, 2, { facing: 0 });
  add('wood-fence', 21, 2, { facing: 0 });
  add('lantern-post', 16, 4);
  add('lantern-post', 19, 4, { flipped: true });
  // South entrance
  add('watchtower', 16, 33);
  add('watchtower', 19, 33);
  add('wood-fence', 14, 33, { facing: 0 });
  add('wood-fence', 15, 33, { facing: 0 });
  add('wood-fence', 20, 33, { facing: 0 });
  add('wood-fence', 21, 33, { facing: 0 });
  add('lantern-post', 16, 31);
  add('lantern-post', 19, 31, { flipped: true });
  // West entrance
  add('watchtower', 2, 16);
  add('watchtower', 2, 19);
  add('wood-fence', 2, 14, { facing: 1 });
  add('wood-fence', 2, 15, { facing: 1 });
  add('wood-fence', 2, 20, { facing: 1 });
  add('wood-fence', 2, 21, { facing: 1 });
  add('lantern-post', 4, 16);
  add('lantern-post', 4, 19, { flipped: true });
  // East entrance
  add('watchtower', 33, 16);
  add('watchtower', 33, 19);
  add('wood-fence', 33, 14, { facing: 1 });
  add('wood-fence', 33, 15, { facing: 1 });
  add('wood-fence', 33, 20, { facing: 1 });
  add('wood-fence', 33, 21, { facing: 1 });
  add('lantern-post', 31, 16);
  add('lantern-post', 31, 19, { flipped: true });

  // ---- NW Quadrant (Top): Civic Hearth with Generous Forecourt ----
  add('hall', 10, 5);
  add('guild-hall', 4, 4);
  add('training', 4, 11);
  add('workshop', 9, 11);
  add('notice-board', 15, 7);
  add('signpost', 16, 10);
  add('crates-barrels', 8, 12);
  add('flower-bed', 10, 8);
  add('flower-bed', 13, 8, { flipped: true });

  // ---- NE Quadrant (Right): Craft & Alchemy with 3-Tile Lanes ----
  add('blacksmith-forgery', 21, 5);
  add('storage-house', 28, 5);
  add('alchemy-house', 27, 11);
  add('crates-barrels', 27, 7, { flipped: true });
  add('crates-barrels', 31, 7);
  add('signpost', 20, 11);
  add('flower-bed', 25, 12);
  add('flower-bed', 25, 13, { flipped: true });

  // ---- SW Quadrant (Left): Tool Shop & 2 Spacious Garden Homes ----
  add('tool-shop', 7, 21);
  add('crates-barrels', 6, 23);
  add('cottage-thatch', 4, 28);
  add('hay-log-pile', 3, 27);
  add('wood-fence', 6, 27, { facing: 0 });
  add('flower-bed', 6, 29);
  add('cottage-townhouse', 12, 28, { flipped: true });
  add('wooden-bench', 15, 26);
  add('flower-bed', 14, 29, { flipped: true });

  // ---- SE Quadrant (Bottom): Low-Profile Village Green & 4 Spacious Homes ----
  add('cottage-townhouse', 21, 25);
  add('cottage', 29, 21, { flipped: true });
  add('cottage-thatch', 29, 28, { flipped: true });
  add('cottage', 22, 31);
  add('well', 26, 26);
  add('wooden-bench', 25, 25);
  add('signpost', 19, 23);
  add('hay-log-pile', 31, 30, { flipped: true });
  add('wood-fence', 20, 26, { facing: 1 });
  add('wood-fence', 31, 27, { facing: 0 });
  add('flower-bed', 27, 26);
  add('flower-bed', 23, 26);
  add('flower-bed', 28, 22, { flipped: true });
  add('flower-bed', 28, 29);
  add('flower-bed', 24, 32, { flipped: true });

  // Keep the village interior clear of border trees
  reserve(3, 3, N - 4, N - 4);

  // ---- Slim 2-Tile Wooded Meadow Border (Oaks & Pines) ----
  for (let gy = 0; gy < N; gy++) {
    for (let gx = 0; gx < N; gx++) {
      const edgeDist = Math.min(gx, gy, N - 1 - gx, N - 1 - gy);
      if (edgeDist > 1) continue;
      // Keep raid approach lanes wide and clear
      if ((gx >= 15 && gx <= 20) || (gy >= 15 && gy <= 20)) continue;
      const h = hash(gx + 17, gy + 31);
      const density = edgeDist === 0 ? 58 : 34;
      if (h % 100 < density) {
        addTree(h % 3 === 0 ? 'oak' : 'pine', gx, gy);
      }
    }
  }
  // 8 hand-placed village shade oaks in outer grassy corners
  for (const [gx, gy] of [[3, 9], [15, 4], [26, 3], [32, 9], [3, 23], [8, 32], [32, 23], [27, 33]]) {
    const k = cellKey({ gx, gy });
    if (!occupied.has(k)) {
      occupied.add(k);
      blocked.add(k);
      structures.push({ kind: 'oak', at: { gx, gy }, w: 1, h: 1, flipped: hash(gx, gy) % 2 === 1 });
    }
  }

  const tiles: MapTile[] = [];
  const walls: Cell[] = [];
  for (let gy = 0; gy < N; gy++) {
    for (let gx = 0; gx < N; gx++) {
      const h = hash(gx, gy);
      tiles.push({ gx, gy, ground: ground[gy][gx], variant: h % 4, flipped: (h >> 3) % 2 === 1 });
      if (blocked.has(cellKey({ gx, gy }))) walls.push({ gx, gy });
    }
  }

  const base: OverworldMap = {
    id: 'home',
    size: N,
    tiles,
    props: blocked,
    structures,
    grid: { bounds: { minGx: 0, maxGx: N - 1, minGy: 0, maxGy: N - 1 }, walls },
  };
  if (!opts?.ignoreOverride) {
    const saved = getSavedTownLayout('home');
    if (saved) return applySavedOverworldLayout(base, saved);
  }
  return base;
}

export const HOME_TOWN: OverworldMap = buildHomeTown();

export function homeObstacles(_home?: Home): Set<string> {
  return new Set(HOME_TOWN.props);
}
