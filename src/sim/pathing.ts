// Grid pathfinding over a room's authored floor (bounds minus the `walls` mask).
import type { GridPoint } from './iso';
import { cellKey, cellOf, fitsFootprint, isFloor, type Cell, type RoomDef } from './room';

// Fixed neighbour order keeps paths deterministic.
const NEIGHBOURS: Cell[] = [{ gx: 1, gy: 0 }, { gx: 0, gy: 1 }, { gx: -1, gy: 0 }, { gx: 0, gy: -1 }];

/** Test a shortcut without slipping diagonally between blocked tiles. */
export function walkSegmentClear(
  from: GridPoint, to: GridPoint, walkable: (cell: Cell) => boolean, footprint?: number,
): boolean {
  const dx = to.gx - from.gx;
  const dy = to.gy - from.gy;
  const samples = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 4));
  let previous = cellOf(from);
  for (let i = 1; i <= samples; i++) {
    const point = { gx: from.gx + dx * i / samples, gy: from.gy + dy * i / samples };
    const cell = cellOf(point);
    if (!fitsFootprint(point, footprint, walkable)) return false;
    if (cell.gx !== previous.gx && cell.gy !== previous.gy &&
        (!walkable({ gx: cell.gx, gy: previous.gy }) || !walkable({ gx: previous.gx, gy: cell.gy }))) return false;
    previous = cell;
  }
  return true;
}

/**
 * Shortest 4-neighbour path of cell centres from `start` to `goal` (excluding the start
 * cell), or null if the goal can't be reached. `blocked` adds obstacles to the floor mask.
 * `maxNodes` bounds the search (a chase only needs nearby routes; on a big map an
 * unreachable goal would otherwise flood every cell, every step).
 */
export function findPath(
  room: Pick<RoomDef, 'bounds' | 'walls'>, start: Cell, goal: Cell | ((c: Cell) => boolean), blocked: (c: Cell) => boolean = () => false,
  maxNodes = Infinity,
): GridPoint[] | null {
  const parent = new Map<string, Cell | null>([[cellKey(start), null]]);
  const queue: Cell[] = [start];
  const reached = typeof goal === 'function' ? goal : (c: Cell) => c.gx === goal.gx && c.gy === goal.gy;
  for (let i = 0; i < queue.length && i < maxNodes; i++) {
    const c = queue[i];
    if (reached(c)) {
      const cells: Cell[] = [];
      for (let p: Cell | null = c; p && cellKey(p) !== cellKey(start); p = parent.get(cellKey(p)) ?? null) cells.push(p);
      return cells.reverse().map((p) => ({ gx: p.gx + 0.5, gy: p.gy + 0.5 }));
    }
    for (const o of NEIGHBOURS) {
      const n = { gx: c.gx + o.gx, gy: c.gy + o.gy };
      const k = cellKey(n);
      if (parent.has(k) || !isFloor(room, n) || blocked(n)) continue;
      parent.set(k, c);
      queue.push(n);
    }
  }
  return null;
}
