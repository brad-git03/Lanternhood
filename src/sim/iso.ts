import type { Direction } from './clips';

export interface GridPoint { gx: number; gy: number }
export interface ScreenPoint { x: number; y: number }

/**
 * Isometric projection from logical grid coordinates to world pixels.
 * +gx runs down-right on screen (SE), +gy runs down-left (SW).
 */
export interface IsoProjection {
  originX: number;
  originY: number;
  halfW: number;
  halfH: number;
}

export function project(p: IsoProjection, g: GridPoint): ScreenPoint {
  return {
    x: p.originX + (g.gx - g.gy) * p.halfW,
    y: p.originY + (g.gx + g.gy) * p.halfH,
  };
}

export function screenDeltaToGrid(p: IsoProjection, dx: number, dy: number): GridPoint {
  const a = dx / p.halfW; // gx - gy
  const b = dy / p.halfH; // gx + gy
  return { gx: (a + b) / 2, gy: (b - a) / 2 };
}

const EPS = 1e-9;

/**
 * Pick one of the four diagonal facings for a grid-space vector by its dominant map
 * axis. Zero vectors keep the previous facing; exact ties prefer the previous facing
 * when it is one of the two candidates.
 */
export function facingFromGridDelta(dgx: number, dgy: number, prev: Direction): Direction {
  const ax = Math.abs(dgx);
  const ay = Math.abs(dgy);
  if (ax < EPS && ay < EPS) return prev;
  const byX: Direction = dgx > 0 ? 'se' : 'nw';
  const byY: Direction = dgy > 0 ? 'sw' : 'ne';
  if (Math.abs(ax - ay) < EPS) {
    if (prev === byX || prev === byY) return prev;
    return byX;
  }
  return ax > ay ? byX : byY;
}

/** Facing for a screen-space vector (down-right = SE, down-left = SW, ...). */
export function facingFromScreenDelta(p: IsoProjection, dx: number, dy: number, prev: Direction): Direction {
  const g = screenDeltaToGrid(p, dx, dy);
  return facingFromGridDelta(g.gx, g.gy, prev);
}

export interface IsoBox {
  minGx: number;
  maxGx: number;
  minGy: number;
  maxGy: number;
  /** Screen-Y tie-breaker when neither box strictly precedes the other. */
  tieY: number;
}

/** A drawable with an iso footprint. Statics keep a cached order; dynamic entries move. */
export interface DepthEntry {
  obj: { depth: number; setDepth(depth: number): unknown };
  box: IsoBox;
  dynamic?: boolean;
}

/** Whether box `a` lies strictly behind box `b` (the relation `sortIsoDepths` orders by). */
export function isoBehind(a: IsoBox, b: IsoBox): boolean {
  const eps = 1e-4;
  const ab =
    (a.maxGx <= b.minGx + eps && a.maxGy <= b.minGy + eps) ||
    (a.maxGx <= b.minGx + eps && a.minGy < b.maxGy - eps) ||
    (a.maxGy <= b.minGy + eps && a.minGx < b.maxGx - eps);
  if (!ab) return false;
  const ba =
    (b.maxGx <= a.minGx + eps && b.maxGy <= a.minGy + eps) ||
    (b.maxGx <= a.minGx + eps && b.minGy < a.maxGy - eps) ||
    (b.maxGy <= a.minGy + eps && b.minGx < a.maxGx - eps);
  return !ba;
}

/**
 * Depth for a small moving box among statics already ranked by `sortIsoDepths`, without
 * re-sorting them. Only statics within `reach` cells are considered, since farther sprites
 * cannot overlap it. Strict iso relations decide first and screen Y decides between
 * unrelated boxes, like the full sort. The result sits between integer ranks, and moving
 * boxes that land in the same gap are ordered by screen Y.
 */
export function placeAmongRanked(item: IsoBox, statics: readonly IsoBox[], ranks: readonly number[], reach = 8): number {
  let lo = -1;
  let hi = Infinity;
  let softLo = -1;
  let softHi = Infinity;
  for (let i = 0; i < statics.length; i++) {
    const s = statics[i];
    if (s.minGx > item.maxGx + reach || s.maxGx < item.minGx - reach ||
        s.minGy > item.maxGy + reach || s.maxGy < item.minGy - reach) continue;
    const r = ranks[i];
    if (isoBehind(s, item)) { if (r > lo) lo = r; } else if (isoBehind(item, s)) { if (r < hi) hi = r; } else if (s.tieY <= item.tieY) { if (r > softLo) softLo = r; } else if (r < softHi) softHi = r;
  }
  // Unrelated neighbours only narrow the gap where they agree with the strict bounds.
  if (softLo > lo && softLo < hi) lo = softLo;
  if (softHi < hi && softHi > lo) hi = softHi;
  // Keep the in-gap offset well under 0.5 so ties never reach the next rank.
  const tie = Math.min(0.4, Math.max(0, item.tieY) * 1e-5);
  return lo + 0.5 + tie;
}

/**
 * Topological depth sort for axis-aligned grid footprints in 2:1 isometric view.
 * Returns an array of integer ranks (0..items.length-1) parallel to `items`, where
 * smaller rank = drawn further back.
 */
export function sortIsoDepths(items: readonly IsoBox[]): number[] {
  const n = items.length;
  if (n === 0) return [];
  const edges: number[][] = Array.from({ length: n }, () => []);
  const inDeg = new Int32Array(n);
  const eps = 1e-4;

  for (let i = 0; i < n; i++) {
    const a = items[i];
    for (let j = i + 1; j < n; j++) {
      const b = items[j];
      const aBehindB =
        (a.maxGx <= b.minGx + eps && a.maxGy <= b.minGy + eps) ||
        (a.maxGx <= b.minGx + eps && a.minGy < b.maxGy - eps) ||
        (a.maxGy <= b.minGy + eps && a.minGx < b.maxGx - eps);
      const bBehindA =
        (b.maxGx <= a.minGx + eps && b.maxGy <= a.minGy + eps) ||
        (b.maxGx <= a.minGx + eps && b.minGy < a.maxGy - eps) ||
        (b.maxGy <= a.minGy + eps && b.minGx < a.maxGx - eps);

      if (aBehindB && !bBehindA) {
        edges[i].push(j);
        inDeg[j]++;
      } else if (bBehindA && !aBehindB) {
        edges[j].push(i);
        inDeg[i]++;
      }
    }
  }

  const ranks = new Array<number>(n);
  const done = new Uint8Array(n);
  const ready: number[] = [];
  for (let i = 0; i < n; i++) {
    if (inDeg[i] === 0) ready.push(i);
  }

  let rank = 0;
  while (rank < n) {
    let pickIdx = -1;
    if (ready.length > 0) {
      let best = 0;
      for (let k = 1; k < ready.length; k++) {
        const a = items[ready[k]];
        const b = items[ready[best]];
        if (a.tieY < b.tieY || (a.tieY === b.tieY && ready[k] < ready[best])) best = k;
      }
      pickIdx = ready[best];
      ready[best] = ready[ready.length - 1];
      ready.pop();
    } else {
      // Break any cycle by choosing the remaining item with smallest tieY.
      for (let i = 0; i < n; i++) {
        if (done[i]) continue;
        if (pickIdx === -1 || items[i].tieY < items[pickIdx].tieY) pickIdx = i;
      }
    }
    done[pickIdx] = 1;
    ranks[pickIdx] = rank++;
    for (const next of edges[pickIdx]) {
      if (done[next]) continue;
      inDeg[next]--;
      if (inDeg[next] === 0) ready.push(next);
    }
  }
  return ranks;
}
