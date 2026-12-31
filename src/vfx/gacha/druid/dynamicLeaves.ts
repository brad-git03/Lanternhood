// Dynamic Leaf Generation (Phase 3–7).
// Generates layered pixel-art foliage clusters attached to the Worldtree's actual
// branches, unfolding progressively as nature energy reaches them, swaying gently
// in the wind, and parting organically during the Sanctuary Opening.

import { SeededRandom, clamp, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { DruidConfig, DruidPaletteU32 } from './druidConfig';
import type { WorldtreeModel } from './ancientTreeGrowth';
import { getBranchEnergyAt } from './natureEnergyCirculation';

export interface LeafCluster {
  readonly id: number;
  readonly branchId: number;
  readonly branchDepth: number;
  readonly side: -1 | 0 | 1;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly spawnAt: number;
  readonly shade: number; // 0 = dark back foliage, 1 = sunlit crown highlight
  readonly phase: number;
}

export function buildLeafClusters(
  tree: WorldtreeModel,
  cfg: DruidConfig,
): LeafCluster[] {
  const rng = new SeededRandom(cfg.seed ^ 0x3a7b2d);
  const qualMul = cfg.quality === 'low' ? 0.55 : cfg.quality === 'medium' ? 0.8 : 1;
  const dens = clamp(cfg.leafDensity, 0.4, 1.6) * qualMul;
  const clusters: LeafCluster[] = [];
  let id = 0;

  for (const b of tree.branches) {
    if (b.depth === 0) continue; // foliage attaches to canopy branches, not lower trunk
    const perBranch = Math.max(1, Math.round((b.depth === 1 ? 3 : b.depth === 2 ? 4 : 5) * dens));
    for (let i = 0; i < perBranch; i++) {
      const ptIdx = Math.min(
        b.points.length - 1,
        Math.max(1, Math.floor((0.4 + (i / perBranch) * 0.6) * b.points.length)),
      );
      const pt = b.points[ptIdx];
      const ox = rng.range(-18, 18);
      const oy = rng.range(-14, 12);
      clusters.push({
        id: id++,
        branchId: b.id,
        branchDepth: b.depth,
        side: b.side,
        x: pt.x + ox,
        y: pt.y + oy,
        radius: rng.range(8, 17) * (b.depth === 3 ? 0.85 : 1.05),
        spawnAt: b.startAt + b.duration * 0.65 + rng.range(0, 0.25),
        shade: clamp(0.25 + rng.next() * 0.75 - (oy > 0 ? 0.2 : 0)),
        phase: rng.range(0, Math.PI * 2),
      });
    }
  }

  return clusters;
}

export function renderDynamicLeaves(
  surface: PixelSurface,
  clusters: readonly LeafCluster[],
  time: number,
  p4Start: number,
  cfg: DruidConfig,
  pal: DruidPaletteU32,
  opts: {
    opacity?: number;
    partingT?: number;
  } = {},
): void {
  const alpha = opts.opacity ?? 1;
  if (alpha <= 0.02) return;
  const parting = clamp(opts.partingT ?? 0);
  const wind = cfg.reducedMotion ? 0.25 : cfg.windIntensity;

  for (const cl of clusters) {
    const age = time - cl.spawnAt;
    if (age <= 0) continue;

    // Progressive unfolding + extra lush surge when Phase 4 energy reaches this branch!
    const baseGrow = easeOutCubic(clamp(age / 0.35));
    const energy = getBranchEnergyAt(cl.branchDepth, time, p4Start, cfg);
    const r = cl.radius * (0.55 + baseGrow * 0.45 + energy * 0.22);

    const swayX = Math.sin(time * 2.1 + cl.phase) * 2.5 * wind + cl.side * parting * 26;
    const swayY = Math.cos(time * 1.7 + cl.phase) * 1.4 * wind - parting * 10;
    const cx = cl.x + swayX;
    const cy = cl.y + swayY;

    // 3-tone pixel-art foliage cluster (shadowed base -> living forest green -> sunlit top leaf)
    const shadowCol = pal.shadow;
    const midCol = cl.shade > 0.5 ? pal.foliage : pal.forest;
    const hiCol = energy > 0.25
      ? mixU32(pal.nature, pal.sunlight, energy * 0.7)
      : cl.shade > 0.65
        ? pal.nature
        : pal.foliage;

    fillDisc(surface, cx + 1, cy + 2, r, shadowCol, alpha * 0.92);
    fillDisc(surface, cx, cy, r * 0.88, midCol, alpha * 0.96);
    fillDisc(surface, cx - r * 0.24, cy - r * 0.26, r * 0.56, hiCol, alpha);
    if (cl.shade > 0.55 || energy > 0.3) {
      putPixel(surface, cx - r * 0.3, cy - r * 0.35, pal.highlight, alpha);
      if (energy > 0.2) {
        addLight(surface, cx, cy - r * 0.2, pal.nature, energy * 0.38 * alpha);
      }
    }
  }
}
