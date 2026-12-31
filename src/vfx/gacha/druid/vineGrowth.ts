// Flexible Hanging Vine Growth System (Phase 3–7).
// Generates precomputed organic canopy vines draping from the upper viewport and
// primary Worldtree limbs with paired leaves and curled tendrils. In Phase 6
// (Sanctuary Opening), the vines gracefully sway and part outward like a living curtain.

import { SeededRandom, clamp, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { DruidConfig, DruidPaletteU32 } from './druidConfig';

export interface HangingVine {
  readonly id: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly side: -1 | 1;
  readonly length: number;
  readonly segments: number;
  readonly startAt: number;
  readonly duration: number;
  readonly phase: number;
  readonly swayAmp: number;
  readonly hasBlossomTip: boolean;
}

export function buildHangingVines(
  w: number,
  h: number,
  cfg: DruidConfig,
): HangingVine[] {
  const rng = new SeededRandom(cfg.seed ^ 0x91e4a7);
  const qualMul = cfg.quality === 'low' ? 0.65 : cfg.quality === 'medium' ? 0.85 : 1;
  const count = Math.max(4, Math.round(cfg.vineCount * qualMul));
  const vines: HangingVine[] = [];

  for (let i = 0; i < count; i++) {
    const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const slot = (i + 0.5) / count;
    // Distributed across upper canopy so they frame the Druid beautifully when parted
    const anchorX = w * (0.08 + slot * 0.84 + rng.range(-0.04, 0.04));
    const anchorY = -4 + rng.range(0, h * 0.10);
    const centerDist = Math.abs(anchorX - w * 0.5) / (w * 0.5);
    vines.push({
      id: i,
      anchorX,
      anchorY,
      side,
      length: h * (0.38 + (1 - centerDist * 0.35) * 0.32 + rng.range(-0.06, 0.08)),
      segments: 9,
      startAt: 2.35 + rng.range(0, 0.65),
      duration: 0.72 + rng.range(0, 0.25),
      phase: rng.range(0, Math.PI * 2),
      swayAmp: rng.range(5, 11),
      hasBlossomTip: i % 3 === 0,
    });
  }

  return vines;
}

export function renderHangingVines(
  surface: PixelSurface,
  vines: readonly HangingVine[],
  time: number,
  cfg: DruidConfig,
  pal: DruidPaletteU32,
  opts: {
    opacity?: number;
    partingT?: number;
    energyGlow?: number;
  } = {},
): void {
  const alpha = opts.opacity ?? 1;
  if (alpha <= 0.02) return;
  const parting = clamp(opts.partingT ?? 0);
  const glow = clamp(opts.energyGlow ?? 0);
  const wind = cfg.reducedMotion ? 0.25 : cfg.windIntensity;
  const { w } = surface;

  for (const v of vines) {
    const grow = easeOutCubic(clamp((time - v.startAt) / v.duration));
    if (grow <= 0.02) continue;

    // During Sanctuary Opening, vines sweep outward away from the center axis
    const dir = v.anchorX < w * 0.5 ? -1 : 1;
    const centerFactor = 1 - clamp(Math.abs(v.anchorX - w * 0.5) / (w * 0.52));
    const partPull = parting * (42 + centerFactor * 115) * dir;
    const retractLen = 1 - parting * centerFactor * 0.38;

    const totalLen = v.length * grow * retractLen;
    const segLen = totalLen / v.segments;
    const stemCol = mixU32(pal.shadow, pal.forest, 0.65);
    const leafCol = mixU32(pal.foliage, pal.nature, glow * 0.55);

    let px = v.anchorX + dir * parting * 14;
    let py = v.anchorY;

    for (let s = 1; s <= v.segments; s++) {
      const u = s / v.segments;
      const sway = Math.sin(time * 2.0 + v.phase + u * 2.8) * v.swayAmp * u * wind;
      const nx = v.anchorX + sway + partPull * (u * u) + dir * parting * 14;
      const ny = v.anchorY + s * segLen - Math.abs(partPull) * u * 0.16;

      drawLine(surface, px, py, nx, ny, stemCol, u < 0.4 ? 2 : 1, alpha * 0.94);

      // Paired pixel-art vine leaves along the strand
      if (s >= 2 && s < v.segments) {
        const lSide = s % 2 === 0 ? 1 : -1;
        const lx = nx + lSide * 4;
        const ly = ny + 1;
        drawLine(surface, nx, ny, lx, ly, leafCol, 1, alpha * 0.92);
        putPixel(surface, lx, ly - 1, pal.highlight, alpha * (0.45 + glow * 0.45));
        if (glow > 0.2) {
          addLight(surface, lx, ly, pal.nature, alpha * glow * 0.35);
        }
      }

      // Curled tendril & tiny warm blossom at the vine tip
      if (s === v.segments && grow > 0.7) {
        putPixel(surface, nx + dir * 2, ny + 1, leafCol, alpha * 0.9);
        putPixel(surface, nx + dir * 3, ny - 1, leafCol, alpha * 0.85);
        if (v.hasBlossomTip) {
          putPixel(surface, nx, ny, pal.sunlight, alpha);
          addLight(surface, nx, ny, pal.sunlight, alpha * 0.5);
        }
      }

      px = nx;
      py = ny;
    }
  }
}
