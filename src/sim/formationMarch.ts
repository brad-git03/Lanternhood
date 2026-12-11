import type { Direction } from './clips';
import type { FormationTrail } from './formation';
import { FORMATION_HALF_WIDTH, formationPoint, isSingleFile, type FormationCell } from './formationPattern';
import type { GridPoint } from './iso';
import { findPath } from './pathing';
import { cellCenter, cellKey, cellOf, isFloor, type Cell, type RoomDef } from './room';

type Floor = Pick<RoomDef, 'bounds' | 'walls'>;
type Walkable = (cell: Cell) => boolean;
const unblocked = () => false;

function isNarrowBottleneck(leader: GridPoint, facing: Direction, walkable: Walkable, next?: GridPoint): boolean {
  const pinched = (origin: GridPoint, row: number) =>
    !walkable(cellOf(formationPoint(origin, facing, { side: -1, row }))) &&
    !walkable(cellOf(formationPoint(origin, facing, { side: 1, row })));
  if (pinched(leader, 0) || pinched(leader, 1)) return true;
  return Boolean(next && pinched(next, 0));
}

function nearestWalkablePoint(pt: GridPoint, walkable: Walkable, taken?: Set<string>): GridPoint | null {
  const c = cellOf(pt);
  if (walkable(c) && !taken?.has(cellKey(c))) return pt;
  for (let r = 1; r <= 3; r++) {
    let best: Cell | null = null;
    let bestDist = Infinity;
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const cand = { gx: c.gx + dx, gy: c.gy + dy };
        if (!walkable(cand) || taken?.has(cellKey(cand))) continue;
        const d = Math.hypot(cand.gx + 0.5 - pt.gx, cand.gy + 0.5 - pt.gy);
        if (d < bestDist) {
          bestDist = d;
          best = cand;
        }
      }
    }
    if (best) return cellCenter(best.gx, best.gy);
  }
  return null;
}

function tuckCandidates(cell: FormationCell, maxRow: number): FormationCell[] {
  const out: FormationCell[] = [];
  const sign = cell.side >= 0 ? -1 : 1;
  const sameRowSides = [0, 1, -1, 2, -2]
    .filter((s) => Math.abs(s) <= FORMATION_HALF_WIDTH && s !== cell.side)
    .sort((a, b) => Math.abs(a - cell.side) - Math.abs(b - cell.side) || (a - cell.side) * sign - (b - cell.side) * sign);
  for (const side of sameRowSides) out.push({ side, row: cell.row });
  for (let row = cell.row + 1; row <= maxRow + 2; row++) {
    for (const side of [0, -1, 1, -2, 2]) {
      if (Math.abs(side) <= FORMATION_HALF_WIDTH) out.push({ side, row });
    }
  }
  return out;
}

/** Keep unobstructed followers in their boxes, tuck around obstacles, and file into 1-tile bottlenecks. */
export function marchGoals(
  trail: FormationTrail, leader: GridPoint, facing: Direction, pattern: readonly FormationCell[],
  grid: Floor, blocked: Walkable = unblocked, next?: GridPoint,
): GridPoint[] {
  if (!pattern.length) return [];
  if (isSingleFile(pattern)) return pattern.map((_, index) => trail.position(index + 1));

  const walkable: Walkable = (cell) => isFloor(grid, cell) && !blocked(cell);
  const order = pattern.map((_, index) => index).sort(
    (a, b) => pattern[a].row - pattern[b].row || Math.abs(pattern[a].side) - Math.abs(pattern[b].side),
  );

  if (isNarrowBottleneck(leader, facing, walkable, next)) {
    const goals: GridPoint[] = [];
    order.forEach((index, rank) => { goals[index] = trail.position(rank + 1); });
    return goals;
  }

  const maxRow = Math.max(...pattern.map((c) => c.row));
  const taken = new Set<string>([cellKey(cellOf(leader))]);
  const goals: GridPoint[] = new Array(pattern.length);

  order.forEach((index, rank) => {
    const cell = pattern[index];
    const primary = formationPoint(leader, facing, cell);
    const primaryKey = cellKey(cellOf(primary));
    let chosen: GridPoint | null = walkable(cellOf(primary)) && !taken.has(primaryKey) ? primary : null;

    if (!chosen) {
      for (const alt of tuckCandidates(cell, maxRow)) {
        const pt = formationPoint(leader, facing, alt);
        const key = cellKey(cellOf(pt));
        if (walkable(cellOf(pt)) && !taken.has(key)) {
          chosen = pt;
          break;
        }
      }
    }

    if (!chosen) {
      const trailPt = trail.position(rank + 1);
      chosen = nearestWalkablePoint(trailPt, walkable, taken) ?? trailPt;
    }

    taken.add(cellKey(cellOf(chosen)));
    goals[index] = chosen;
  });

  return goals;
}

function clearSegment(from: GridPoint, to: GridPoint, walkable: Walkable): boolean {
  const dx = to.gx - from.gx;
  const dy = to.gy - from.gy;
  const samples = Math.ceil(Math.hypot(dx, dy) * 4);
  let previous = cellOf(from);
  for (let i = 1; i <= samples; i++) {
    const cell = cellOf({ gx: from.gx + dx * i / samples, gy: from.gy + dy * i / samples });
    if (!walkable(cell)) return false;
    if (cell.gx !== previous.gx && cell.gy !== previous.gy &&
        (!walkable({ gx: cell.gx, gy: previous.gy }) || !walkable({ gx: previous.gx, gy: cell.gy }))) return false;
    previous = cell;
  }
  return true;
}

/** Follow changing box targets, routing around walls without freezing or jittering on edge flips. */
export class FormationFollower {
  private targetCell = '';
  private route: GridPoint[] = [];
  private routeCooldown = 0;

  step(from: GridPoint, target: GridPoint, distance: number, grid: Floor, blocked: Walkable = unblocked): GridPoint {
    const walkable = (cell: Cell) => isFloor(grid, cell) && !blocked(cell);
    const safeTarget = nearestWalkablePoint(target, walkable) ?? target;
    let next = safeTarget;
    const key = cellKey(cellOf(safeTarget));
    if (this.routeCooldown > 0) this.routeCooldown--;

    if (clearSegment(from, safeTarget, walkable)) {
      this.targetCell = '';
      this.route = [];
      this.routeCooldown = 0;
    } else {
      if (key !== this.targetCell && (this.route.length === 0 || this.routeCooldown === 0)) {
        const found = findPath(grid, cellOf(from), cellOf(safeTarget), blocked, 1024);
        if (found) {
          this.targetCell = key;
          this.route = found;
          this.routeCooldown = 4;
        }
      }
      if (!this.route.length) return from;
      next = this.route[0];
    }
    const dx = next.gx - from.gx;
    const dy = next.gy - from.gy;
    const remaining = Math.hypot(dx, dy);
    if (remaining <= distance) {
      if (this.route.length) this.route.shift();
      return next;
    }
    return { gx: from.gx + distance * dx / remaining, gy: from.gy + distance * dy / remaining };
  }
}
