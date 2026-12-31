// Natural Energy Circulation (Phase 4 — The Wilds Awaken, 2.50s–3.30s).
// Streams warm golden-green restorative energy strictly along the Worldtree's
// actual roots -> trunk -> primary branches -> terminal branches, illuminating
// bark grooves and signaling attached leaves & flowers to flourish progressively!

import { clamp, easeInOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  mixU32,
} from '../shared/screenEffects';
import type { DruidConfig, DruidPaletteU32 } from './druidConfig';
import type { RootSegment } from './rootGrowth';
import type { WorldtreeModel } from './ancientTreeGrowth';

/** Compute 0..1 energy activation on a given tree branch depth at timestamp `time`. */
export function getBranchEnergyAt(
  depth: number,
  time: number,
  p4Start: number,
  cfg: DruidConfig,
): number {
  const speed = clamp(cfg.energySpeed, 0.5, 2.0);
  const age = (time - p4Start) * speed;
  if (age <= 0) return 0;
  // Energy climbs: roots (0.00s) -> trunk (0.12s) -> primary (0.30s) -> secondary (0.48s) -> terminal (0.64s)
  const delay = 0.12 + depth * 0.17;
  return easeInOutCubic(clamp((age - delay) / 0.28));
}

export function renderNatureEnergyCirculation(
  surface: PixelSurface,
  roots: readonly RootSegment[],
  tree: WorldtreeModel,
  time: number,
  p4Start: number,
  fadeOut: number,
  cfg: DruidConfig,
  pal: DruidPaletteU32,
): void {
  if (time < p4Start || fadeOut <= 0.02) return;
  const speed = clamp(cfg.energySpeed, 0.5, 2.0);
  const elapsed = (time - p4Start) * speed;

  // 1. Energy gathering inward from roots toward the trunk base
  const rootT = clamp(elapsed / 0.34);
  if (rootT > 0 && rootT < 1.2) {
    const ra = Math.sin(clamp(rootT) * Math.PI) * fadeOut;
    for (const r of roots) {
      if (r.depth > 0) continue;
      const pts = r.points;
      const idx = Math.floor((1 - clamp(rootT)) * (pts.length - 1));
      const p = pts[clamp(idx, 0, pts.length - 1)];
      fillDisc(surface, p.x, p.y, 2.2, pal.sunlight, ra);
      addRadialGlow(surface, p.x, p.y, 10, pal.nature, ra * 0.65);
    }
  }

  // 2. Visible golden-green pulses climbing the trunk & dividing into every branch!
  for (const b of tree.branches) {
    const delay = 0.10 + b.depth * 0.16;
    const localU = (elapsed - delay) / 0.42;
    if (localU <= 0 || localU >= 1.35) continue;

    const pts = b.points;
    const totalSegs = pts.length - 1;
    const head = clamp(localU) * totalSegs;
    const tail = clamp(localU - 0.45) * totalSegs;
    const env = localU <= 1 ? 1 : clamp(1 - (localU - 1) / 0.35);
    const a = env * fadeOut;

    for (let s = 0; s < totalSegs; s++) {
      if (s + 1 < tail || s > head) continue;
      const f0 = clamp(tail - s);
      const f1 = clamp(head - s);
      if (f1 <= f0) continue;
      const x0 = pts[s].x + (pts[s + 1].x - pts[s].x) * f0;
      const y0 = pts[s].y + (pts[s + 1].y - pts[s].y) * f0;
      const x1 = pts[s].x + (pts[s + 1].x - pts[s].x) * f1;
      const y1 = pts[s].y + (pts[s + 1].y - pts[s].y) * f1;

      const col = mixU32(pal.nature, pal.sunlight, f1);
      drawLine(surface, x0, y0, x1, y1, col, b.depth === 0 ? 3 : 2, a * 0.92);
      addLight(surface, x1, y1, pal.sunlight, a * 0.65);
    }

    if (localU <= 1) {
      const segIdx = Math.min(totalSegs - 1, Math.floor(head));
      const frac = head - segIdx;
      const hx = pts[segIdx].x + (pts[segIdx + 1].x - pts[segIdx].x) * frac;
      const hy = pts[segIdx].y + (pts[segIdx + 1].y - pts[segIdx].y) * frac;
      fillDisc(surface, hx, hy, b.depth === 0 ? 3.5 : 2.2, pal.sunlight, a);
      addRadialGlow(surface, hx, hy, b.depth === 0 ? 18 : 11, pal.nature, a * 0.72);
    }
  }
}
