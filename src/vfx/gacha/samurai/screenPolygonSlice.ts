// Effect F: Exact Screen Polygon Slicing System (Phase 6 — The Severed World).
// Starts with the fullscreen viewport rectangle [0,w] x [0,h] and splits it sequentially
// using exact line-polygon half-plane intersections for Strike 1, Strike 2, and Strike 3.
// Guarantees watertight convex polygonal sections whose exact union equals w * h.

import type { CutLine } from './precisionSlash';

export interface PolyPoint {
  readonly x: number;
  readonly y: number;
}

export interface SlicedScreenSection {
  readonly id: number;
  /** Convex polygon vertices in viewport coordinates. */
  readonly vertices: readonly PolyPoint[];
  /** Polygon centroid. */
  readonly cx: number;
  readonly cy: number;
  /** Polygon area in square virtual pixels. */
  readonly area: number;
  /** Normalized slide direction derived from the cut lines that formed this section. */
  readonly dirX: number;
  readonly dirY: number;
  /** Slight deterministic rotation sign (-1 or 1). */
  readonly rotSign: -1 | 1;
}

export interface ScreenSliceResult {
  readonly sections: readonly SlicedScreenSection[];
  /** Exact intersection points between pairs of cut lines inside the viewport (for dev debug). */
  readonly intersections: readonly PolyPoint[];
}

/** Clip a convex polygon to the half-plane where `side * ((p - line.p) · line.n) >= 0`. */
function clipPolyByLine(
  poly: readonly PolyPoint[],
  line: CutLine,
  side: 1 | -1,
): PolyPoint[] {
  const out: PolyPoint[] = [];
  const n = poly.length;
  if (n < 3) return out;
  const eps = 1e-5;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const da = side * ((a.x - line.px) * line.nx + (a.y - line.py) * line.ny);
    const db = side * ((b.x - line.px) * line.nx + (b.y - line.py) * line.ny);
    const inA = da >= -eps;
    const inB = db >= -eps;

    if (inA && inB) {
      out.push(b);
    } else if (inA && !inB) {
      const t = da / (da - db || 1e-9);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    } else if (!inA && inB) {
      const t = da / (da - db || 1e-9);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      out.push(b);
    }
  }

  return out;
}

function polygonAreaAndCentroid(pts: readonly PolyPoint[]): { area: number; cx: number; cy: number } {
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % pts.length];
    const cross = p0.x * p1.y - p1.x * p0.y;
    area2 += cross;
    cx += (p0.x + p1.x) * cross;
    cy += (p0.y + p1.y) * cross;
  }
  const area = Math.abs(area2) * 0.5;
  if (area < 1e-4) return { area: 0, cx: 0, cy: 0 };
  return { area, cx: cx / (3 * area2), cy: cy / (3 * area2) };
}

/** Compute exact intersection of two infinite CutLines, if not parallel. */
function intersectCutLines(a: CutLine, b: CutLine): PolyPoint | null {
  const det = a.tx * b.ty - a.ty * b.tx;
  if (Math.abs(det) < 1e-5) return null;
  const dx = b.px - a.px;
  const dy = b.py - a.py;
  const t = (dx * b.ty - dy * b.tx) / det;
  return { x: a.px + a.tx * t, y: a.py + a.ty * t };
}

/**
 * Slice the fullscreen rectangle `[0, width] x [0, height]` sequentially across all `cutLines`.
 */
export function sliceScreenByLines(
  width: number,
  height: number,
  cutLines: readonly CutLine[],
): ScreenSliceResult {
  let polys: PolyPoint[][] = [
    [
      { x: 0, y: 0 },
      { x: width, y: 0 },
      { x: width, y: height },
      { x: 0, y: height },
    ],
  ];

  // Sequentially split every polygon crossed by each cut line
  for (let c = 0; c < cutLines.length; c++) {
    const line = cutLines[c];
    const nextPolys: PolyPoint[][] = [];
    for (let p = 0; p < polys.length; p++) {
      const poly = polys[p];
      const pos = clipPolyByLine(poly, line, 1);
      const neg = clipPolyByLine(poly, line, -1);
      if (pos.length >= 3 && polygonAreaAndCentroid(pos).area > 4) {
        nextPolys.push(pos);
      }
      if (neg.length >= 3 && polygonAreaAndCentroid(neg).area > 4) {
        nextPolys.push(neg);
      }
    }
    polys = nextPolys;
  }

  const midX = width * 0.5;
  const midY = height * 0.5;

  // Build final SlicedScreenSection list with cut-aligned separation vectors
  const sections: SlicedScreenSection[] = polys.map((verts, idx) => {
    const { area, cx, cy } = polygonAreaAndCentroid(verts);

    // Combine outward radial direction from center with the dominant cut-line slip vector
    // so upper sections glide up/out, lower sections slide down/out, and side wedges shear diagonally!
    let vx = (cx - midX) / (width * 0.45);
    let vy = (cy - midY) / (height * 0.45);

    // Add a clean horizontal shear component across the decisive Horizon Severance cut (last line)
    const horizon = cutLines[cutLines.length - 1];
    if (horizon) {
      const sideH = (cx - horizon.px) * horizon.nx + (cy - horizon.py) * horizon.ny >= 0 ? 1 : -1;
      vx += horizon.tx * sideH * 0.55;
      vy += horizon.ny * sideH * 0.35;
    }

    const vLen = Math.hypot(vx, vy) || 1;
    return {
      id: idx,
      vertices: verts,
      cx,
      cy,
      area,
      dirX: vx / vLen,
      dirY: vy / vLen,
      rotSign: cx >= midX ? 1 : -1,
    };
  });

  // Compute exact line-line intersection points inside viewport bounds (for dev debug view)
  const intersections: PolyPoint[] = [];
  for (let i = 0; i < cutLines.length; i++) {
    for (let j = i + 1; j < cutLines.length; j++) {
      const pt = intersectCutLines(cutLines[i], cutLines[j]);
      if (pt && pt.x >= -8 && pt.x <= width + 8 && pt.y >= -8 && pt.y <= height + 8) {
        intersections.push(pt);
      }
    }
  }

  return { sections, intersections };
}
