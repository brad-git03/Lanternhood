// Sacred Light-Ray Generator (Phases 1, 4, 5, 6).
// Renders warm, finely Bayer-dithered golden volumetric cathedral god rays with
// animated sunlit dust motes drifting inside each shaft, avoiding coarse dotted grids.

import { clamp, randHash } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
  addLight,
  blendPixel,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { CrusaderConfig, CrusaderPaletteU32 } from './crusaderConfig';

export function renderDivineLightRays(
  surface: PixelSurface,
  time: number,
  intensity: number,
  spreadFrac: number,
  cfg: CrusaderConfig,
  pal: CrusaderPaletteU32,
): void {
  if (intensity <= 0.02) return;
  const { w, h } = surface;
  const cx = w * 0.5;
  const rayCount = cfg.quality === 'low' ? 3 : 5;
  const widthMul = clamp(cfg.lightRayWidth, 0.4, 2.0);
  const strength = intensity * cfg.divineGlow * (cfg.reducedMotion ? 0.65 : 1);

  for (let i = 0; i < rayCount; i++) {
    const norm = (i / (rayCount - 1)) * 2 - 1;
    const topX = cx + norm * w * 0.24 * spreadFrac;
    const tilt = norm * w * 0.16;
    const baseHalfW = (14 + (1 - Math.abs(norm)) * 16) * widthMul * (0.45 + spreadFrac * 0.55);
    const shimmer = 0.84 + 0.16 * Math.sin(time * 2.1 + i * 1.7);

    // 1px per-pixel volumetric alpha-blended light shaft with subtle Bayer shimmer
    for (let y = 0; y < h; y++) {
      const ny = y / h;
      const rayCenter = topX + tilt * ny;
      const halfW = baseHalfW * (0.55 + ny * 0.95);
      const vertFade = clamp((1 - ny * 0.75) * Math.min(1, ny * 6));
      const x0 = Math.max(0, Math.floor(rayCenter - halfW));
      const x1 = Math.min(w - 1, Math.ceil(rayCenter + halfW));

      for (let x = x0; x <= x1; x++) {
        const dx = Math.abs(x - rayCenter) / Math.max(1, halfW);
        const profile = Math.pow(1 - dx * dx, 1.4) * vertFade * shimmer;
        const a = profile * 0.22 * strength;
        if (a <= 0.012) continue;

        // Soft translucent glaze + additive glow (no harsh checkerboard dots!)
        const col = dx < 0.35 ? mixU32(pal.divine, pal.peak, 0.5) : pal.divine;
        if (a > 0.06 || a * 2.2 > BAYER4[((y & 3) << 2) | (x & 3)]) {
          blendPixel(surface, x, y, col, a * 0.72);
        }
        addLight(surface, x, y, pal.radiant, profile * 0.24 * strength);
      }
    }

    // Sparkling sunlit dust motes floating inside this shaft
    const moteCount = cfg.quality === 'low' ? 3 : 6;
    for (let m = 0; m < moteCount; m++) {
      const cycle = (randHash(cfg.seed + i * 197 + m * 31) + time * 0.12) % 1;
      const my = cycle * h * 0.88;
      const ny = my / h;
      const rayCenter = topX + tilt * ny;
      const halfW = baseHalfW * (0.55 + ny * 0.95) * 0.65;
      const mx = rayCenter + Math.sin(time * 2.2 + m * 2.1 + i) * halfW;
      const tw = 0.4 + 0.6 * Math.sin(time * 5.5 + m * 1.9 + i);
      const ma = Math.sin(cycle * Math.PI) * tw * strength * 0.85;
      if (ma > 0.08) {
        putPixel(surface, mx, my, pal.peak, ma);
        addLight(surface, mx, my, pal.divine, ma * 0.55);
      }
    }
  }
}
