// Grid pathfinding over a room's authored floor (bounds minus the `walls` mask).
import type { GridPoint } from './iso';
import { cellKey, cellOf, fitsFootprint, isFloor, type Cell, type RoomDef } from './room';

// Fixed neighbour order keeps paths deterministic.
const NEIGHBOURS: Cell[] = [{ gx: 1, gy: 0 }, { gx: 0, gy: 1 }, { gx: -1, gy: 0 }, { gx: 0, gy: -1 }];
const NEIGHBOURS_8: { gx: number; gy: number; cost: number }[] = [
  { gx: 1, gy: 0, cost: 1 },
  { gx: 0, gy: 1, cost: 1 },
  { gx: -1, gy: 0, cost: 1 },
  { gx: 0, gy: -1, cost: 1 },
  { gx: 1, gy: 1, cost: Math.SQRT2 },
  { gx: -1, gy: 1, cost: Math.SQRT2 },
  { gx: -1, gy: -1, cost: Math.SQRT2 },
  { gx: 1, gy: -1, cost: Math.SQRT2 },
];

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

function octile(a: Cell, b: Cell): number {
  const dx = Math.abs(a.gx - b.gx);
  const dy = Math.abs(a.gy - b.gy);
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}

/**
 * Shortest 8-neighbour A* (or Dijkstra when `goal` is a predicate without a heuristic)
 * path of cell centres from `start` to `goal` (excluding `start`), or null if unreachable.
 * Diagonal steps require both adjacent cardinal cells to be walkable so paths never cut
 * corners between blocked tiles.
 */
export function findPath8(
  room: Pick<RoomDef, 'bounds' | 'walls'>,
  start: Cell,
  goal: Cell | ((c: Cell) => boolean),
  blocked: (c: Cell) => boolean = () => false,
  maxNodes = Infinity,
  heuristic?: (c: Cell) => number,
): GridPoint[] | null {
  const startKey = cellKey(start);
  const reached = typeof goal === 'function'
    ? goal
    : (c: Cell) => c.gx === goal.gx && c.gy === goal.gy;
  if (reached(start)) return [];

  const h = heuristic ?? (typeof goal === 'function' ? () => 0 : (c: Cell) => octile(c, goal));
  const passable = (c: Cell) => isFloor(room, c) && !blocked(c);
  const parent = new Map<string, Cell | null>([[startKey, null]]);
  const gScore = new Map<string, number>([[startKey, 0]]);
  const closed = new Set<string>();

  type HeapNode = { cell: Cell; key: string; g: number; f: number; order: number };
  const heap: HeapNode[] = [{ cell: start, key: startKey, g: 0, f: h(start), order: 0 }];
  let nextOrder = 1;

  const less = (a: HeapNode, b: HeapNode) => a.f < b.f || (a.f === b.f && a.order < b.order);
  const push = (node: HeapNode) => {
    heap.push(node);
    let idx = heap.length - 1;
    while (idx > 0) {
      const p = (idx - 1) >> 1;
      if (!less(heap[idx], heap[p])) break;
      const tmp = heap[p];
      heap[p] = heap[idx];
      heap[idx] = tmp;
      idx = p;
    }
  };
  const pop = (): HeapNode => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let idx = 0;
      for (;;) {
        const l = idx * 2 + 1;
        const r = l + 1;
        let smallest = idx;
        if (l < heap.length && less(heap[l], heap[smallest])) smallest = l;
        if (r < heap.length && less(heap[r], heap[smallest])) smallest = r;
        if (smallest === idx) break;
        const tmp = heap[idx];
        heap[idx] = heap[smallest];
        heap[smallest] = tmp;
        idx = smallest;
      }
    }
    return top;
  };

  let expanded = 0;
  while (heap.length && expanded < maxNodes) {
    const cur = pop();
    if (closed.has(cur.key)) continue;
    closed.add(cur.key);
    expanded++;

    if (reached(cur.cell)) {
      const cells: Cell[] = [];
      for (let p: Cell | null = cur.cell; p && cellKey(p) !== startKey; p = parent.get(cellKey(p)) ?? null) {
        cells.push(p);
      }
      return cells.reverse().map((p) => ({ gx: p.gx + 0.5, gy: p.gy + 0.5 }));
    }

    for (const o of NEIGHBOURS_8) {
      const n = { gx: cur.cell.gx + o.gx, gy: cur.cell.gy + o.gy };
      const k = cellKey(n);
      if (closed.has(k) || !passable(n)) continue;
      if (o.gx !== 0 && o.gy !== 0) {
        if (!passable({ gx: cur.cell.gx + o.gx, gy: cur.cell.gy }) ||
            !passable({ gx: cur.cell.gx, gy: cur.cell.gy + o.gy })) continue;
      }
      const nextG = cur.g + o.cost;
      const prevG = gScore.get(k);
      if (prevG !== undefined && nextG >= prevG) continue;
      gScore.set(k, nextG);
      parent.set(k, cur.cell);
      push({ cell: n, key: k, g: nextG, f: nextG + h(n), order: nextOrder++ });
    }
  }
  return null;
}

/**
 * Greedy line-of-sight string-pulling over a waypoint list. Each output segment is verified
 * by `walkSegmentClear`, so smoothed routes move in straight lines across open ground without
 * clipping corners between blocked tiles.
 */
export function smoothPath(
  from: GridPoint,
  waypoints: readonly GridPoint[],
  walkable: (cell: Cell) => boolean,
  footprint?: number,
): GridPoint[] {
  if (waypoints.length <= 1) return [...waypoints];
  const out: GridPoint[] = [];
  let anchor = from;
  let i = 0;
  while (i < waypoints.length) {
    let farthest = i;
    for (let j = waypoints.length - 1; j > i; j--) {
      if (walkSegmentClear(anchor, waypoints[j], walkable, footprint)) {
        farthest = j;
        break;
      }
    }
    out.push(waypoints[farthest]);
    anchor = waypoints[farthest];
    i = farthest + 1;
  }
  return out;
}
