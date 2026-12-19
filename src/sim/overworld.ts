import type { Direction } from './clips';
import { facingFromGridDelta, type GridPoint } from './iso';
import { findPath, findPath8, smoothPath, walkSegmentClear } from './pathing';
import { cellCenter, cellKey, cellOf, inBounds, type Cell, type RoomDef } from './room';
import { generateFields } from './fields';
import { generateTutorialField } from './tutorialField';
import { generateSteppe } from './steppe';
import { buildSteppeTown } from './steppeTown';
import { generateMirewood } from './mirewood';
import { generateFrostveil } from './frostveil';
import { buildFrostveilTown } from './frostveilTown';
import { generateGloamroot, GLOAMROOT_ENTRANCE, GLOAMROOT_SIZE } from './gloamroot';
import { buildMiningSiteMap } from './miningSite';
import { TOWN, TOWN_PLAZA, TOWN_SIZE as LANTERNHOLD_SIZE, type TownLayout } from './town';

export const MAP_NAMES = {
  town: 'Lanternhold', forest: 'Gloamroot Forest', tutorial: 'Tutorial Field', fields: 'Emberstead Fields', steppe: 'Sunscar Steppe',
  steppetown: 'Steppe Town', mirewood: 'Mirewood Fen',
  frostveil: 'Frostveil Field', frostveiltown: 'Frostveil Town',
  miningsite: 'Mining Site',
} as const;
export type MapId = keyof typeof MAP_NAMES;
/** Open wilderness maps where the active party deploys and fights roaming monsters. */
export const WILD_MAPS = ['tutorial', 'fields', 'forest', 'steppe', 'mirewood', 'frostveil'] as const;
export type WildMapId = (typeof WILD_MAPS)[number];
export const isWildMap = (id: string): id is WildMapId => (WILD_MAPS as readonly string[]).includes(id);
/** Locations where changing the active party or formation is locked. */
export const PARTY_LOCKED_LOCATIONS: ReadonlySet<string> = new Set([
  ...WILD_MAPS, 'crypt', 'bossraid', 'guildwar',
]);
export const isPartyEditLocked = (location: string): boolean => PARTY_LOCKED_LOCATIONS.has(location);
export const DISTRICT_SIZE = 8;
/** Lanternhold is hand-authored (see town.ts); every part of it is open. */
export const TOWN_SIZE = LANTERNHOLD_SIZE;
export const FOREST_SIZE = GLOAMROOT_SIZE;
export const TOWN_CENTER: Cell = TOWN_PLAZA;
export const FOREST_ENTRANCE: Cell = GLOAMROOT_ENTRANCE;

export const DISTRICTS = [
  { id: 'founders-square', name: 'Founders’ Square', x: 1, y: 1, price: 0 },
  { id: 'trade-row', name: 'Trade Row', x: 1, y: 0, price: 10 },
  { id: 'hearthward', name: 'Hearthward', x: 0, y: 1, price: 10 },
  { id: 'watch-quarter', name: 'Watch Quarter', x: 2, y: 1, price: 10 },
  { id: 'well-lane', name: 'Well Lane', x: 1, y: 2, price: 10 },
  { id: 'old-gate', name: 'Old Gate', x: 0, y: 0, price: 20 },
  { id: 'candle-court', name: 'Candle Court', x: 2, y: 0, price: 20 },
  { id: 'stone-end', name: 'Stone End', x: 0, y: 2, price: 20 },
  { id: 'southbank', name: 'Southbank', x: 2, y: 2, price: 20 },
] as const;

export type District = (typeof DISTRICTS)[number];
export const isOpen = (d: District, owned: readonly string[]) => d.price === 0 || owned.includes(d.id);
export const canExpand = (d: District, owned: readonly string[]) =>
  !isOpen(d, owned) && DISTRICTS.some((n) => isOpen(n, owned) && Math.abs(n.x - d.x) + Math.abs(n.y - d.y) === 1);

export function districtAt(c: Cell): District | undefined {
  const x = Math.floor(c.gx / DISTRICT_SIZE);
  const y = Math.floor(c.gy / DISTRICT_SIZE);
  return DISTRICTS.find((d) => d.x === x && d.y === y);
}

/** `plaza` is a fifth ground row (flagstone square); `meadow` is Lanternhold's wildflower grass. */
type Ground = 'road' | 'grass' | 'earth' | 'moss' | 'plaza' | 'meadow';
type Prop = 'cottage' | 'well' | 'stall' | 'wall' | 'pine' | 'grove' | 'ruin' | 'arch' | 'oak'
  // Sunscar Steppe flora and landmarks (assets/maps/sunscar-steppe).
  | 'acacia-tree' | 'dry-thornbush' | 'desert-agave' | 'tall-savanna-grass' | 'deadwood-stump'
  | 'sandstone-boulders-a' | 'sandstone-boulders-b' | 'weathered-sandstone-ruin'
  | 'ancient-sandstone-archway' | 'stone-cairn';
export interface MapTile extends Cell {
  ground: Ground;
  variant: number;
  prop?: Prop;
  flipped: boolean;
}

export interface OverworldMap {
  id: MapId | 'home';
  size: number;
  tiles: MapTile[];
  grid: Pick<RoomDef, 'bounds' | 'walls'>;
  props: Set<string>;
  /** Lanternhold's authored layout: buildings, fences, water and work lots. */
  town?: TownLayout;
  /** Multi-cell scenery such as ponds (Emberstead Fields) and oases (Sunscar Steppe). */
  features?: MapFeature[];
  /** Buildings, fences and crops on authored maps (Steppe Town). */
  structures?: MapStructure[];
  /** Place names painted on the ground (farm names). */
  labels?: { text: string; at: GridPoint }[];
}

export interface MapFeature {
  kind: 'pond' | 'oasis' | 'ice-lake' | 'gloam-pool';
  at: Cell;
  w: number;
  h: number;
  /** Art scale (Frostveil Town's pond is the ice-lake art at half size). */
  scale?: number;
}

/** Placed art on authored maps (Steppe Town): enlarged buildings, fences, stalls, wells and crops. */
export type StructureKind =
  | 'hall' | 'guild-hall' | 'storage-house' | 'workshop' | 'training'
  | 'cottage' | 'cottage-townhouse' | 'cottage-thatch'
  | 'watchtower' | 'tool-shop' | 'blacksmith-forgery' | 'alchemy-house'
  | 'stall' | 'well' | 'plaza-fountain' | 'lantern-post' | 'wooden-bench'
  | 'notice-board' | 'crates-barrels' | 'flower-bed' | 'signpost' | 'hay-log-pile'
  | 'wood-fence' | 'stone-fence' | 'crop'
  /** A full-grown oak from the gathering kit (Frostveil Town's Frostwood Grove). */
  | 'oak'
  /** A map-art prop drawn by its manifest anchor at the footprint centre (Mirewood Fen). */
  | 'scenery';
export interface MapStructure {
  kind: StructureKind;
  /** Minimum grid corner of the footprint. */
  at: Cell;
  w: number;
  h: number;
  /** Art scale; buildings are enlarged to fill their footprint. */
  scale?: number;
  flipped?: boolean;
  /** Fences: 0 runs along gx, 1 runs along gy. */
  facing?: 0 | 1;
  /** Scenery: the prop art name (texture `map-prop-<art>`). */
  art?: string;
  /** Crops: which herb growth state to show. */
  stage?: 'small-sprout' | 'large-sprout';
}

/** Lanternhold from its authored layout. Blocked cells (buildings, fences, water) are walls. */
function townMap(layout: TownLayout = TOWN): OverworldMap {
  const t = layout;
  const tiles: MapTile[] = [];
  const walls: Cell[] = [];
  for (let gy = 0; gy < t.size; gy++) {
    for (let gx = 0; gx < t.size; gx++) {
      const h = ((gx * 73856093) ^ (gy * 19349663)) >>> 0;
      tiles.push({ gx, gy, ground: t.ground[gy][gx], variant: h % 4, flipped: (h >> 3) % 2 === 1 });
      if (t.blocked.has(cellKey({ gx, gy }))) walls.push({ gx, gy });
    }
  }
  return {
    id: 'town', size: t.size, tiles, props: new Set(t.blocked), town: t,
    grid: { bounds: { minGx: 0, maxGx: t.size - 1, minGy: 0, maxGy: t.size - 1 }, walls },
  };
}

export function generateMap(id: MapId, worldSeed: number, townLayout?: TownLayout): OverworldMap {
  if (id === 'town') return townMap(townLayout);
  if (id === 'tutorial') return generateTutorialField(worldSeed);
  if (id === 'fields') return generateFields(worldSeed);
  if (id === 'forest') return generateGloamroot(worldSeed);
  if (id === 'steppe') return generateSteppe(worldSeed);
  if (id === 'steppetown') return buildSteppeTown();
  if (id === 'mirewood') return generateMirewood(worldSeed);
  if (id === 'frostveil') return generateFrostveil(worldSeed);
  if (id === 'frostveiltown') return buildFrostveilTown();
  if (id === 'miningsite') return buildMiningSiteMap();
  return generateGloamroot(worldSeed);
}

export interface Walker {
  pos: GridPoint;
  facing: Direction;
  route: GridPoint[];
  pace: number;
  walkMs: number;
  restMs: number;
}

export function createWalker(c: Cell, pace: number): Walker {
  return { pos: cellCenter(c.gx, c.gy), facing: 'se', route: [], pace, walkMs: 0, restMs: 0 };
}

export function routeWalker(walker: Walker, map: OverworldMap, goal: Cell, _owned: readonly string[] = []): boolean {
  // Lanternhold is fully open; only its walls (buildings, fences, water) block.
  const blocked = (c: Cell) => map.props.has(cellKey(c));
  if (!inBounds(map.grid, goal) || blocked(goal) || map.props.has(cellKey(goal))) return false;
  // Finish the current tile-to-tile step before changing direction.
  const next = walker.route[0];
  const route = findPath(map.grid, cellOf(next ?? walker.pos), goal, blocked);
  if (!route) return false;
  walker.route = next ? [next, ...route] : route;
  return true;
}

/**
 * Route a manually clicked overworld walker using 8-way pathfinding + line-of-sight
 * smoothing. Pivots immediately from `walker.pos`, never cuts corners between blocked
 * tiles, and stops at the exact clicked `goal` point unless `snapToCenter` is true.
 */
export function routeWalkerManual(
  walker: Walker,
  map: OverworldMap,
  goal: GridPoint,
  snapToCenter = false,
): boolean {
  const goalCell = cellOf(goal);
  const blocked = (c: Cell) => map.props.has(cellKey(c));
  const walkable = (c: Cell) => inBounds(map.grid, c) && !blocked(c);
  if (!walkable(goalCell)) return false;

  const target = snapToCenter ? cellCenter(goalCell.gx, goalCell.gy) : goal;
  if (Math.hypot(target.gx - walker.pos.gx, target.gy - walker.pos.gy) < 1e-4) {
    walker.route = [];
    return true;
  }

  if (walkSegmentClear(walker.pos, target, walkable)) {
    walker.route = [target];
    return true;
  }

  const startCell = cellOf(walker.pos);
  const raw = findPath8(map.grid, startCell, goalCell, blocked);
  if (!raw) return false;

  const candidates: GridPoint[] = [];
  if (raw.length > 0 && !walkSegmentClear(walker.pos, raw[0], walkable)) {
    candidates.push(cellCenter(startCell.gx, startCell.gy));
  }
  candidates.push(...raw);
  const last = candidates[candidates.length - 1];
  if (!last || Math.hypot(target.gx - last.gx, target.gy - last.gy) > 1e-4) {
    candidates.push(target);
  }
  walker.route = smoothPath(walker.pos, candidates, walkable);
  return true;
}

export function advanceWalker(walker: Walker, dt: number, onMove?: (pos: GridPoint) => void): void {
  let remaining = dt * walker.pace / 1000;
  if (walker.route.length) walker.walkMs += dt;
  while (remaining > 0 && walker.route.length) {
    const next = walker.route[0];
    const dx = next.gx - walker.pos.gx;
    const dy = next.gy - walker.pos.gy;
    const length = Math.hypot(dx, dy);
    walker.facing = facingFromGridDelta(dx, dy, walker.facing);
    if (length <= remaining) {
      walker.pos = walker.route.shift()!;
      remaining -= length;
    } else {
      walker.pos = { gx: walker.pos.gx + dx * remaining / length, gy: walker.pos.gy + dy * remaining / length };
      remaining = 0;
    }
    onMove?.(walker.pos);
  }
  if (!walker.route.length) walker.walkMs = 0;
}

export function ensureWalkerWalkable(walker: Walker, map: OverworldMap): void {
  if (walker.route.some((p) => map.props.has(cellKey(cellOf(p))))) {
    walker.route = [];
  }
  const here = cellOf(walker.pos);
  if (!inBounds(map.grid, here) || map.props.has(cellKey(here))) {
    let best: Cell | null = null;
    let bestD = Infinity;
    for (const tile of map.tiles) {
      if (map.props.has(cellKey(tile))) continue;
      const d = Math.hypot(tile.gx + 0.5 - walker.pos.gx, tile.gy + 0.5 - walker.pos.gy);
      if (d < bestD) { bestD = d; best = tile; }
    }
    if (best) {
      walker.pos = cellCenter(best.gx, best.gy);
      walker.route = [];
    }
  }
}

export function roamTown(walker: Walker, map: OverworldMap, owned: readonly string[], random: () => number, dt: number): void {
  ensureWalkerWalkable(walker, map);
  if (walker.route.length) {
    advanceWalker(walker, dt);
    return;
  }
  walker.walkMs = 0;
  walker.restMs -= dt;
  if (walker.restMs > 0) return;
  walker.restMs = 1000 + random() * 2000;
  const options = map.tiles.filter((tile) => (tile.ground === 'road' || tile.ground === 'plaza') && !map.props.has(cellKey(tile)) &&
    Math.abs(tile.gx + 0.5 - walker.pos.gx) + Math.abs(tile.gy + 0.5 - walker.pos.gy) <= 9);
  if (options.length) routeWalker(walker, map, options[Math.floor(random() * options.length)], owned);
}
