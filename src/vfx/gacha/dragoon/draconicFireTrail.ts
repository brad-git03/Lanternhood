// Effect C: Draconic Fire Trail (Phase 3 & early Phase 4).
// Renders a turbulent curved ribbon of golden-orange dragonfire and cooling embers
// strictly following the spectral dragon's actual flight path.

import { clamp, fbm2D, randHash } from '../shared/seededRandom';
import {
  addLight,
  BAYER4,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledDragoonPalette } from './dragoonConfig';
import { evalDragonFlightPoint } from './spectralDragon';

export interface DraconicFireTrailParams {
  /** Current head progress of the dragon along its flight path (0..1.1). */
  headU: number;
  /** Trail length in path-parameter units (default ~0.58). */
  trailSpan: number;
  /** Trail thickness multiplier. */
  thickness: number;
  /** Overall opacity (fades cleanly as dragon converges into energy in Phase 4). */
  opacity: number;
  /** Current timestamp for flame turbulence. */
  time: number;
  /** Deterministic seed. */
  seed: number;
}

export function renderDraconicFireTrail(
  surface: PixelSurface,
  palette: CompiledDragoonPalette,
  p: DraconicFireTrailParams,
): void {
  const op = clamp(p.opacity);
  if (op <= 0.02 || p.headU <= 0.01) return;

  const w = surface.w;
  const h = surface.h;
  const minDim = Math.min(w, h);
  const maxR = minDim * 0.075 * clamp(p.thickness, 0.4, 2.0);
  const startU = Math.max(0, p.headU - p.trailSpan);
  const endU = Math.min(1.08, p.headU);
  if (endU <= startU) return;

  const steps = 38;
  const colBuf = surface.color;
  const lightBuf = surface.light;
  const fireR = palette.dragonfire & 255;
  const fireG = (palette.dragonfire >>> 8) & 255;
  const fireB = (palette.dragonfire >>> 16) & 255;

  for (let i = 0; i <= steps; i++) {
    const frac = i / steps; // 0 = oldest cooling tail -> 1 = hot leading wake right behind dragon
    const u = startU + (endU - startU) * frac;
    const pt = evalDragonFlightPoint(w, h, u);

    const r = maxR * (0.28 + 0.85 * Math.sin(frac * Math.PI * 0.85)) * (0.75 + 0.45 * pt.speedNorm);
    const turbX = fbm2D(u * 6 - p.time * 3.5, 1.2, p.seed + 19, 2) * r * 0.7;
    const turbY = fbm2D(u * 6 - p.time * 3.5, 4.7, p.seed + 37, 2) * r * 0.7 - (1 - frac) * 14;
    const cx = pt.x + turbX;
    const cy = pt.y + turbY;

    const ir = Math.ceil(r);
    const x0 = Math.max(0, Math.floor(cx - ir));
    const x1 = Math.min(w - 1, Math.ceil(cx + ir));
    const y0 = Math.max(0, Math.floor(cy - ir));
    const y1 = Math.min(h - 1, Math.ceil(cy + ir));
    const r2 = r * r;

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const dy2 = dy * dy;
      const row = y * w;
      const bayerRow = (y & 3) << 2;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const d2 = dx * dx + dy2;
        if (d2 > r2) continue;
        const dNorm = Math.sqrt(d2) / (r || 1);
        const heat = frac * (1 - dNorm * 0.72);
        const alpha = clamp(heat * 1.45) * op;
        if (alpha <= BAYER4[bayerRow | (x & 3)]) continue;

        let col: number;
        let lk = 0;
        if (heat > 0.74) {
          col = palette.energyHighlight;
          lk = 0.65;
        } else if (heat > 0.52) {
          col = palette.goldenFlame;
          lk = 0.45;
        } else if (heat > 0.30) {
          col = palette.dragonfire;
          lk = 0.28;
        } else if (heat > 0.14) {
          col = palette.emberShadow;
        } else {
          col = palette.draconicRed;
        }

        const idx = row + x;
        colBuf[idx] = col;
        if (lk > 0.01) {
          const k = lk * op;
          const l = lightBuf[idx];
          const lr = Math.min(255, (l & 255) + fireR * k) | 0;
          const lg = Math.min(255, ((l >>> 8) & 255) + fireG * k) | 0;
          const lb = Math.min(255, ((l >>> 16) & 255) + fireB * k) | 0;
          lightBuf[idx] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
        }
      }
    }

    // Residual trailing ember sparks shedding off the ribbon
    if (i % 2 === 0) {
      const ex = cx + (randHash(p.seed, i, 5) * 2 - 1) * r * 1.6;
      const ey = cy - (1 - frac) * 18 + (randHash(p.seed, i, 9) * 2 - 1) * r;
      const ea = frac * op * 0.9;
      putPixel(surface, ex, ey, frac > 0.5 ? palette.goldenFlame : palette.dragonfire, ea);
      addLight(surface, ex, ey, palette.dragonfire, 0.35 * ea);
    }
  }
}
