// Procedural Root Growth (Phase 2–7).
// Generates precomputed hierarchical branching roots anchored at the Worldtree's
// base, extending naturally across the lower viewport with bark highlights, moss
// touches, and tapered tips.

import { SeededRandom, clamp, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { DruidConfig, DruidPaletteU32 } from './druidConfig';

export interface RootSegment {
  readonly id: number;
  readonly depth: number; // 0 = primary root, 1 = secondary branch
  readonly startAt: number;
  readonly duration: number;
  readonly thickness: number;
  readonly points: readonly { x: number; y: number }[];
}

export function buildProceduralRoots(
  w: number,
  h: number,
  cfg: DruidConfig,
): RootSegment[] {
  const rng = new SeededRandom(cfg.seed ^ 0x42a91c);
  const baseX = w * 0.5;
  const baseY = h * 0.72;
  const count = clamp(Math.round(cfg.rootCount), 4, 10);
  const roots: RootSegment[] = [];
  let id = 0;

  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const tier = Math.floor(i / 2);
    const spread = 0.22 + tier * 0.24 + rng.range(-0.08, 0.08);
    const totalLen = w * (0.18 + tier * 0.14 + rng.range(0, 0.08));
    const segs = 7;
    const pts: { x: number; y: number }[] = [{ x: baseX + side * 4, y: baseY }];

    let px = baseX + side * 4;
    let py = baseY;
    let ang = side === -1 ? Math.PI - spread : spread;

    for (let s = 1; s <= segs; s++) {
      ang += rng.range(-0.22, 0.22);
      // Gently hug the ground contour
      const step = totalLen / segs;
      px += Math.cos(ang) * step;
      py += Math.sin(ang) * step * 0.42 + (s === 1 ? 3 : rng.range(-2, 4));
      py = clamp(py, h * 0.68, h * 0.96);
      pts.push({ x: px, y: py });
    }

    const startAt = 0.85 + tier * 0.22 + rng.range(0, 0.08);
    const thickness = (6.5 - tier * 1.1) * cfg.trunkScale;
    roots.push({
      id: id++,
      depth: 0,
      startAt,
      duration: 0.72 / clamp(cfg.rootGrowthSpeed, 0.5, 2.0),
      thickness: Math.max(2.5, thickness),
      points: pts,
    });

    // Spawn 1–2 hierarchical secondary offshoot roots from mid-root
    const branchIdx = 2 + (i % 3);
    const origin = pts[Math.min(pts.length - 2, branchIdx)];
    const subPts: { x: number; y: number }[] = [origin];
    let spx = origin.x;
    let spy = origin.y;
    let sAng = ang + (rng.next() < 0.5 ? 0.45 : -0.45);
    const subLen = totalLen * 0.42;
    for (let s = 1; s <= 4; s++) {
      sAng += rng.range(-0.25, 0.25);
      spx += Math.cos(sAng) * (subLen / 4);
      spy = clamp(spy + Math.sin(sAng) * (subLen / 4) * 0.45 + 2, h * 0.70, h * 0.98);
      subPts.push({ x: spx, y: spy });
    }
    roots.push({
      id: id++,
      depth: 1,
      startAt: startAt + 0.34,
      duration: 0.55 / clamp(cfg.rootGrowthSpeed, 0.5, 2.0),
      thickness: Math.max(1.5, thickness * 0.52),
      points: subPts,
    });
  }

  return roots;
}

export function renderProceduralRoots(
  surface: PixelSurface,
  roots: readonly RootSegment[],
  time: number,
  pal: DruidPaletteU32,
  opacity = 1,
): void {
  if (opacity <= 0.02) return;
  const barkHighlight = mixU32(pal.bark, pal.sunlight, 0.26);

  for (const r of roots) {
    const age = time - r.startAt;
    if (age <= 0) continue;
    const grow = easeOutCubic(clamp(age / r.duration));
    const totalSegs = r.points.length - 1;
    const active = grow * totalSegs;

    for (let s = 0; s < totalSegs; s++) {
      const segT = clamp(active - s);
      if (segT <= 0) break;
      const p0 = r.points[s];
      const p1 = r.points[s + 1];
      const ex = p0.x + (p1.x - p0.x) * segT;
      const ey = p0.y + (p1.y - p0.y) * segT;
      const taper = 1 - (s / totalSegs) * 0.72;
      const thick = Math.max(1, Math.round(r.thickness * taper));

      // Dark root underside outline + earthy bark body + sunlit top bark edge
      drawLine(surface, p0.x, p0.y + 1, ex, ey + 1, pal.dark, thick + 1, opacity * 0.9);
      drawLine(surface, p0.x, p0.y, ex, ey, pal.bark, thick, opacity);
      if (thick >= 2) {
        drawLine(surface, p0.x, p0.y - 1, ex, ey - 1, barkHighlight, 1, opacity * 0.75);
      }
      // Subtle moss flecks clinging to established root tops
      if (s === 1 && r.depth === 0 && grow > 0.7) {
        putPixel(surface, (p0.x + ex) * 0.5, (p0.y + ey) * 0.5 - thick * 0.5, pal.foliage, opacity * 0.85);
      }
    }
  }
}
