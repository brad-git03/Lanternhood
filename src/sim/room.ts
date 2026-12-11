import type { GridPoint, IsoProjection } from './iso';

/**
 * The first fixed crypt room. The projection is calibrated against the floor grout in
 * assets/crypt/crypt-room-empty.png after it is halved to the 887 x 444 world
 * (see tools/build_game_assets.py). Cell (0, 0) has its top corner at the origin.
 */
export interface RoomDef {
  id: string;
  world: { width: number; height: number };
  projection: IsoProjection;
  /** Inclusive cell bounds of the floor grid. Not every cell inside is floor: see `walls`. */
  bounds: { minGx: number; maxGx: number; minGy: number; maxGy: number };
  /**
   * Cells inside the bounds whose centre lands on wall art (wall bases, pillars, the front
   * parapet). The back walls don't follow grid lines, so these are authored per cell
   * against the backdrop. Nothing walks, stands or spawns on them.
   */
  walls: Cell[];
  resourceNodes: { id: string; kind: 'grave-iron-vein'; at: GridPoint }[];
  mining: MiningLayout;
}

/** Integer grid cell. */
export interface Cell { gx: number; gy: number }

/** Authored mining layout for a fixed room (DUNGEON_MINING.md). */
export interface MiningLayout {
  /** Floor cell inside the doorway where workers arrive and unload. */
  entrance: Cell;
  /** Grid point in the doorway where a deployed worker first appears. */
  doorway: GridPoint;
  /** Cells covered by props such as the grave-iron vein. Never walkable or spawnable. */
  blocked: Cell[];
  /** Starting crystal nodes. */
  startNodes: { color: 'cyan' | 'purple'; cell: Cell }[];
}

export const CRYPT_ROOM: RoomDef = {
  id: 'crypt-vein-room',
  world: { width: 887, height: 444 },
  projection: { originX: 461.5, originY: 219, halfW: 35.5, halfH: 18.5 },
  bounds: { minGx: -5, maxGx: 5, minGy: -3, maxGy: 5 },
  walls: [
    // Back-left wall: the pillar between the arches and the arch's right column.
    { gx: -5, gy: -3 }, { gx: -5, gy: -2 }, { gx: -5, gy: -1 }, { gx: -5, gy: 0 },
    { gx: -4, gy: -3 }, { gx: -4, gy: -2 }, { gx: -4, gy: -1 },
    { gx: -3, gy: -3 },
    // Front parapet and its corner pillar.
    { gx: 5, gy: 3 }, { gx: 5, gy: 4 }, { gx: 5, gy: 5 }, { gx: 4, gy: 5 },
  ],
  resourceNodes: [{ id: 'vein-1', kind: 'grave-iron-vein', at: { gx: 4, gy: -3 } }],
  mining: {
    // The left back arch's floor is cell (-6, 1); the room floor in front of it is (-5, 1).
    // Workers appear inside the arch and walk straight in along +gx, clear of both columns.
    entrance: { gx: -5, gy: 1 },
    doorway: { gx: -6.3, gy: 1.5 },
    // The vein art covers its own cell and overlaps the two cells in front of it.
    blocked: [{ gx: 4, gy: -3 }, { gx: 3, gy: -3 }, { gx: 4, gy: -2 }],
    startNodes: [
      { color: 'cyan', cell: { gx: 1, gy: 3 } },
      { color: 'purple', cell: { gx: -2, gy: -2 } },
    ],
  },
};

export const cellKey = (c: Cell) => `${c.gx},${c.gy}`;

export function inBounds(room: Pick<RoomDef, 'bounds'>, c: Cell): boolean {
  const b = room.bounds;
  return c.gx >= b.minGx && c.gx <= b.maxGx && c.gy >= b.minGy && c.gy <= b.maxGy;
}

/** Inside the bounds and not wall art. */
export function isFloor(room: Pick<RoomDef, 'bounds' | 'walls'>, c: Cell): boolean {
  return inBounds(room, c) && !wallSet(room.walls).has(cellKey(c));
}

/**
 * Walls as a key set, cached per walls array so path searches on big maps (thousands of
 * walls) stay O(1) per cell. Rebuilt if the array's length changes after caching.
 */
const wallSets = new WeakMap<readonly Cell[], { length: number; keys: Set<string> }>();
function wallSet(walls: readonly Cell[]): Set<string> {
  let cached = wallSets.get(walls);
  if (!cached || cached.length !== walls.length) {
    cached = { length: walls.length, keys: new Set(walls.map(cellKey)) };
    wallSets.set(walls, cached);
  }
  return cached.keys;
}

/** Every floor cell, in a fixed order (gx, then gy). */
export function floorCells(room: RoomDef): Cell[] {
  const out: Cell[] = [];
  const b = room.bounds;
  for (let gx = b.minGx; gx <= b.maxGx; gx++) {
    for (let gy = b.minGy; gy <= b.maxGy; gy++) if (isFloor(room, { gx, gy })) out.push({ gx, gy });
  }
  return out;
}

/** The cell containing a grid point. */
export function cellOf(p: GridPoint): Cell {
  return { gx: Math.floor(p.gx), gy: Math.floor(p.gy) };
}

/** Check every cell touched by a square centered on the actor's ground point. */
export function fitsFootprint(p: GridPoint, width: number | undefined, accepts: (cell: Cell) => boolean): boolean {
  if (width === undefined) return accepts(cellOf(p));
  const half = width / 2;
  for (let gy = Math.floor(p.gy - half); gy < Math.ceil(p.gy + half); gy++) {
    for (let gx = Math.floor(p.gx - half); gx < Math.ceil(p.gx + half); gx++) {
      if (!accepts({ gx, gy })) return false;
    }
  }
  return true;
}

/** Center of a cell in grid coordinates. */
export function cellCenter(gx: number, gy: number): GridPoint {
  return { gx: gx + 0.5, gy: gy + 0.5 };
}
