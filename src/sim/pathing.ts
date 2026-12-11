// Grid pathfinding over a room's authored floor (bounds minus the `walls` mask).
import type { GridPoint } from './iso';
import { cellKey, isFloor, type Cell, type RoomDef } from './room';

// Fixed neighbour order keeps paths deterministic.
const NEIGHBOURS: Cell[] = [{ gx: 1, gy: 0 }, { gx: 0, gy: 1 }, { gx: -1, gy: 0 }, { gx: 0, gy: -1 }];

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
