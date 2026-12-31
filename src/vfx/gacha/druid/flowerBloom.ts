// Staged Wildflower Blooming System (Phase 2–7).
// Places wildflowers organically along the Worldtree's roots, mossy floor, and
// canopy branches. Each flower progresses cleanly: bud -> rising stem -> opening
// multi-petal blossom (warm ivory-gold & sage) -> glowing pollen release, reacting
// progressively to Phase 4 branch energy and the Phase 5 restorative bloom wave.

import { SeededRandom, clamp, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { DruidConfig, DruidPaletteU32 } from './druidConfig';
import type { RootSegment } from './rootGrowth';
import type { WorldtreeModel } from './ancientTreeGrowth';

export interface Wildflower {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly side: -1 | 0 | 1;
  readonly kind: 'ground' | 'branch';
  readonly stemLen: number;
  readonly petalCount: number;
  readonly petalRadius: number;
  readonly bloomAt: number;
  readonly phase: number;
  readonly tint: number; // 0 = ivory-sunlight, 1 = soft highlight-sage
}

export function buildWildflowers(
  w: number,
  h: number,
  roots: readonly RootSegment[],
  tree: WorldtreeModel,
  cfg: DruidConfig,
): Wildflower[] {
  const rng = new SeededRandom(cfg.seed ^ 0x5c2f91);
  const qualMul = cfg.quality === 'low' ? 0.6 : cfg.quality === 'medium' ? 0.8 : 1;
  const total = Math.max(6, Math.round(cfg.flowerCount * qualMul));
  const flowers: Wildflower[] = [];
  let id = 0;

  // 60% ground/root wildflowers, 40% canopy branch blossoms
  const groundCount = Math.ceil(total * 0.6);
  const branchCount = Math.max(2, total - groundCount);

  for (let i = 0; i < groundCount; i++) {
    let fx: number;
    let fy: number;
    if (roots.length > 0 && i < roots.length) {
      const r = roots[i % roots.length];
      const pt = r.points[Math.min(r.points.length - 1, 2 + (i % Math.max(1, r.points.length - 2)))];
      fx = pt.x + rng.range(-12, 12);
      fy = pt.y + rng.range(-4, 6);
    } else {
      fx = w * (0.12 + rng.next() * 0.76);
      fy = h * (0.76 + rng.next() * 0.16);
    }
    const side: -1 | 0 | 1 = fx < w * 0.45 ? -1 : fx > w * 0.55 ? 1 : 0;
    const distNorm = Math.hypot(fx - tree.baseX, fy - tree.baseY) / (w * 0.5);
    flowers.push({
      id: id++,
      x: clamp(fx, 14, w - 14),
      y: clamp(fy, h * 0.66, h - 10),
      side,
      kind: 'ground',
      stemLen: rng.range(7, 16),
      petalCount: rng.next() < 0.5 ? 5 : 6,
      petalRadius: rng.range(3.2, 5.4),
      bloomAt: 2.55 + distNorm * 0.75 + rng.range(0, 0.25),
      phase: rng.range(0, Math.PI * 2),
      tint: rng.next(),
    });
  }

  const canopyBranches = tree.branches.filter((b) => b.depth >= 1);
  for (let i = 0; i < branchCount; i++) {
    if (canopyBranches.length === 0) break;
    const b = canopyBranches[(i * 3) % canopyBranches.length];
    const pt = b.points[Math.min(b.points.length - 1, Math.max(1, b.points.length - 2))];
    flowers.push({
      id: id++,
      x: pt.x + rng.range(-10, 10),
      y: pt.y + rng.range(-8, 8),
      side: b.side,
      kind: 'branch',
      stemLen: 0,
      petalCount: 5,
      petalRadius: rng.range(2.8, 4.6),
      bloomAt: 2.75 + b.depth * 0.16 + rng.range(0, 0.25),
      phase: rng.range(0, Math.PI * 2),
      tint: rng.next(),
    });
  }

  return flowers;
}

export function renderWildflowers(
  surface: PixelSurface,
  flowers: readonly Wildflower[],
  time: number,
  waveRadiusPx: number,
  waveOriginX: number,
  waveOriginY: number,
  cfg: DruidConfig,
  pal: DruidPaletteU32,
  opts: {
    opacity?: number;
    partingT?: number;
    groundOnly?: boolean;
    branchOnly?: boolean;
  } = {},
): void {
  const alpha = opts.opacity ?? 1;
  if (alpha <= 0.02) return;
  const parting = clamp(opts.partingT ?? 0);
  const wind = cfg.reducedMotion ? 0.25 : cfg.windIntensity;

  for (const f of flowers) {
    if (opts.groundOnly && f.kind !== 'ground') continue;
    if (opts.branchOnly && f.kind !== 'branch') continue;

    // Bloom either on schedule or accelerated when the Phase 5 restorative wave reaches it!
    const distToWave = Math.hypot(f.x - waveOriginX, f.y - waveOriginY);
    const waveHit = waveRadiusPx > 0 && distToWave <= waveRadiusPx ? 0.45 : 0;
    const age = time - f.bloomAt + waveHit;
    if (age <= 0) continue;

    const stemT = easeOutCubic(clamp(age / 0.22));
    const openT = easeOutCubic(clamp((age - 0.14) / 0.32));
    const sway = Math.sin(time * 2.4 + f.phase) * 2.0 * wind;

    const shiftX = f.kind === 'branch' ? f.side * parting * 26 : 0;
    const shiftY = f.kind === 'branch' ? -parting * 10 : 0;
    const bx = f.x + shiftX;
    const by = f.y + shiftY;
    const headX = bx + sway;
    const headY = by - f.stemLen * stemT;

    // 1. Ground wildflower stem + tiny pair of leaves
    if (f.kind === 'ground' && f.stemLen > 0) {
      drawLine(surface, bx, by, headX, headY, pal.forest, 1, alpha * 0.92);
      if (stemT > 0.5) {
        const mx = (bx + headX) * 0.5;
        const my = (by + headY) * 0.5;
        putPixel(surface, mx - 2, my - 1, pal.foliage, alpha * 0.9);
        putPixel(surface, mx + 2, my - 1, pal.foliage, alpha * 0.9);
      }
    }

    // 2. Closed bud -> opening multi-petal pixel blossom
    const petalCol = mixU32(pal.sunlight, pal.highlight, f.tint * 0.65);
    const petalInner = mixU32(pal.highlight, pal.nature, 0.35);
    if (openT < 0.2) {
      fillDisc(surface, headX, headY, 1.6, pal.nature, alpha);
    } else {
      const pr = f.petalRadius * openT;
      for (let p = 0; p < f.petalCount; p++) {
        const a = (p / f.petalCount) * Math.PI * 2 + f.phase * 0.3;
        const px = headX + Math.cos(a) * pr * 0.72;
        const py = headY + Math.sin(a) * pr * 0.72;
        fillDisc(surface, px, py, Math.max(1.2, pr * 0.42), petalCol, alpha * 0.96);
        putPixel(surface, px, py, petalInner, alpha * 0.45);
      }
      // Golden pollen heart
      fillDisc(surface, headX, headY, Math.max(1.1, pr * 0.32), pal.sunlight, alpha);
      addLight(surface, headX, headY, pal.sunlight, alpha * 0.55);
      if (openT > 0.75) {
        addRadialGlow(surface, headX, headY, pr * 2.2, pal.sunlight, alpha * 0.24);
      }
    }
  }
}
