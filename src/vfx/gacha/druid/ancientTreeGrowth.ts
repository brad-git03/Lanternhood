// Ancient Tree Growth System (Phase 3–7).
// Precomputes a hierarchical branching Ancient Worldtree (gnarled trunk with bark
// grooves, primary sweeping limbs, secondary & terminal canopy branches) that grows
// progressively from the awakening seed and persists seamlessly into Phase 7!

import { SeededRandom, clamp, easeInOutCubic, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  drawLine,
  mixU32,
} from '../shared/screenEffects';
import type { DruidConfig, DruidPaletteU32 } from './druidConfig';

export interface TreeBranch {
  readonly id: number;
  readonly parentId: number; // -1 for central trunk
  readonly depth: number;    // 0 trunk, 1 primary, 2 secondary, 3 terminal
  readonly side: -1 | 0 | 1; // -1 left canopy, 0 trunk, +1 right canopy
  readonly startAt: number;
  readonly duration: number;
  readonly baseThickness: number;
  readonly tipThickness: number;
  readonly points: readonly { x: number; y: number }[];
}

export interface WorldtreeModel {
  readonly baseX: number;
  readonly baseY: number;
  readonly heartX: number;
  readonly heartY: number;
  readonly branches: readonly TreeBranch[];
}

export function buildAncientWorldtree(
  w: number,
  h: number,
  cfg: DruidConfig,
): WorldtreeModel {
  const rng = new SeededRandom(cfg.seed ^ 0x71c3e5);
  const baseX = w * 0.5;
  const baseY = h * 0.74;
  const minDim = Math.min(w, h);
  const scale = (minDim / 360) * cfg.trunkScale;
  const curv = clamp(cfg.branchCurvature, 0.4, 1.8);

  const branches: TreeBranch[] = [];
  let nextId = 0;

  // 1. Central Ancient Trunk (grows upward from ground baseY to canopy crown at ~0.30h)
  const trunkPts: { x: number; y: number }[] = [];
  const trunkSegs = 8;
  const trunkH = h * 0.46;
  for (let i = 0; i <= trunkSegs; i++) {
    const u = i / trunkSegs;
    const sway = Math.sin(u * Math.PI * 1.4) * 6 * scale * curv;
    trunkPts.push({ x: baseX + sway, y: baseY - u * trunkH });
  }
  const trunkId = nextId++;
  branches.push({
    id: trunkId,
    parentId: -1,
    depth: 0,
    side: 0,
    startAt: 1.38,
    duration: 0.58,
    baseThickness: 24 * scale,
    tipThickness: 11 * scale,
    points: trunkPts,
  });

  // Helper to spawn recursive hierarchical limbs strictly attached to parent points
  const spawnLimb = (
    parentId: number,
    origin: { x: number; y: number },
    angle: number,
    length: number,
    depth: number,
    side: -1 | 1,
    startAt: number,
    baseThick: number,
  ) => {
    const segs = depth === 1 ? 6 : 4;
    const pts: { x: number; y: number }[] = [origin];
    let px = origin.x;
    let py = origin.y;
    let a = angle;
    for (let s = 1; s <= segs; s++) {
      // Gentle upward/outward canopy sweep
      a += (side * -0.05 + rng.range(-0.18, 0.18)) * curv;
      const step = length / segs;
      px += Math.cos(a) * step;
      py += Math.sin(a) * step;
      pts.push({ x: px, y: py });
    }

    const id = nextId++;
    const dur = depth === 1 ? 0.44 : depth === 2 ? 0.34 : 0.26;
    branches.push({
      id,
      parentId,
      depth,
      side,
      startAt,
      duration: dur,
      baseThickness: baseThick,
      tipThickness: Math.max(1.4, baseThick * 0.42),
      points: pts,
    });

    const maxDepth = cfg.quality === 'low' ? 2 : 3;
    if (depth < maxDepth) {
      const childCount = depth === 1 ? 2 : 2;
      for (let c = 0; c < childCount; c++) {
        const attachIdx = Math.min(pts.length - 1, Math.floor(pts.length * (0.55 + c * 0.35)));
        const spread = (c === 0 ? -0.46 : 0.38) + rng.range(-0.14, 0.14);
        spawnLimb(
          id,
          pts[attachIdx],
          a + spread,
          length * rng.range(0.58, 0.72),
          depth + 1,
          side,
          startAt + dur * (0.45 + c * 0.2),
          Math.max(2, baseThick * 0.56),
        );
      }
    }
  };

  // 2. Primary Sweeping Canopy Limbs extending left, right, and upward beyond viewport edges
  const crownTop = trunkPts[trunkPts.length - 1];
  const crownMid = trunkPts[trunkPts.length - 3];
  const primarySpecs: { origin: { x: number; y: number }; ang: number; len: number; side: -1 | 1; delay: number }[] = [
    { origin: crownMid, ang: Math.PI + 0.26, len: w * 0.32, side: -1, delay: 1.72 },
    { origin: crownMid, ang: -0.26, len: w * 0.32, side: 1, delay: 1.74 },
    { origin: crownTop, ang: Math.PI + 0.62, len: w * 0.28, side: -1, delay: 1.82 },
    { origin: crownTop, ang: -0.62, len: w * 0.28, side: 1, delay: 1.84 },
    { origin: crownTop, ang: -Math.PI * 0.5 - 0.32, len: h * 0.30, side: -1, delay: 1.88 },
    { origin: crownTop, ang: -Math.PI * 0.5 + 0.32, len: h * 0.30, side: 1, delay: 1.90 },
  ];

  for (const ps of primarySpecs) {
    spawnLimb(trunkId, ps.origin, ps.ang, ps.len, 1, ps.side, ps.delay, 10.5 * scale);
  }

  return {
    baseX,
    baseY,
    heartX: baseX,
    heartY: baseY - trunkH * 0.52,
    branches,
  };
}

export function renderAncientWorldtree(
  surface: PixelSurface,
  tree: WorldtreeModel,
  time: number,
  pal: DruidPaletteU32,
  opts: {
    opacity?: number;
    /** Optional sanctuary opening bend (0 = closed, 1 = upper branches part gently aside). */
    partingT?: number;
    /** Optional wind sway time. */
    windAmp?: number;
  } = {},
): void {
  const alpha = opts.opacity ?? 1;
  if (alpha <= 0.02) return;

  const barkLit = mixU32(pal.bark, pal.sunlight, 0.24);
  const barkDeep = mixU32(pal.bark, pal.dark, 0.52);
  const parting = clamp(opts.partingT ?? 0);
  const windAmp = opts.windAmp ?? 1;

  for (const b of tree.branches) {
    const age = time - b.startAt;
    if (age <= 0) continue;

    const grow = easeOutCubic(clamp(age / b.duration));
    // Trunk thickens progressively over Phases 3–4 as it matures into an ancient Worldtree
    const matureThick = b.depth === 0 ? 0.35 + 0.65 * easeInOutCubic(clamp((time - 1.38) / 0.95)) : 1;

    const totalSegs = b.points.length - 1;
    const active = grow * totalSegs;

    for (let s = 0; s < totalSegs; s++) {
      const segT = clamp(active - s);
      if (segT <= 0) break;

      const u0 = s / totalSegs;
      const u1 = (s + segT) / totalSegs;
      const sway0 = b.depth > 0 ? Math.sin(time * 1.8 + b.id) * 2.2 * u0 * windAmp : 0;
      const sway1 = b.depth > 0 ? Math.sin(time * 1.8 + b.id) * 2.2 * u1 * windAmp : 0;
      const part0 = b.side * parting * 14 * u0 * (b.depth > 0 ? 1 : 0);
      const part1 = b.side * parting * 14 * u1 * (b.depth > 0 ? 1 : 0);

      const x0 = b.points[s].x + sway0 + part0;
      const y0 = b.points[s].y;
      const x1 = b.points[s].x + (b.points[s + 1].x - b.points[s].x) * segT + sway1 + part1;
      const y1 = b.points[s].y + (b.points[s + 1].y - b.points[s].y) * segT;

      const thick = Math.max(
        1,
        Math.round((b.baseThickness + (b.tipThickness - b.baseThickness) * u0) * matureThick),
      );

      // Dark outer bark silhouette + main earthy bark + sunlit groove highlight
      drawLine(surface, x0, y0, x1, y1, pal.dark, thick + 2, alpha * 0.92);
      drawLine(surface, x0, y0, x1, y1, pal.bark, thick, alpha);
      if (thick >= 4) {
        drawLine(surface, x0 - thick * 0.22, y0, x1 - thick * 0.22, y1, barkLit, Math.max(1, Math.round(thick * 0.28)), alpha * 0.8);
        drawLine(surface, x0 + thick * 0.24, y0, x1 + thick * 0.24, y1, barkDeep, Math.max(1, Math.round(thick * 0.22)), alpha * 0.85);
      } else if (thick >= 2) {
        drawLine(surface, x0 - 1, y0 - 1, x1 - 1, y1 - 1, barkLit, 1, alpha * 0.65);
      }
    }
  }
}
