// Effect A: Crimson Moon Generator (Phases 2–5 foreground & Phase 7 background).
// Grounded dark-fantasy circular crimson moon with pixelated lunar surface maria texture,
// soft atmospheric crimson halo, independently drifting clouds passing in front, and low mist.

import { clamp, fbm2D } from '../shared/seededRandom';
import {
  addRadialGlow,
  BAYER4,
  blendPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledSamuraiPalette } from './samuraiConfig';

export interface CrimsonMoonParams {
  cx: number;
  cy: number;
  /** Moon radius in virtual pixels (derived from min(w, h) to always remain circular). */
  radius: number;
  /** 0..1 emergence / opacity. */
  opacity: number;
  /** Brightness boost during Phase 3 concentration (0..0.4). */
  brightBoost: number;
  /** Cloud drift time (freezes during Phase 3 concentration). */
  cloudTime: number;
  /** Atmospheric mist & cloud density (0..1). */
  mistDensity: number;
  /** Deterministic seed. */
  seed: number;
  /** Render drifting clouds in front of the moon. */
  showClouds?: boolean;
}

export function renderCrimsonMoon(
  surface: PixelSurface,
  palette: CompiledSamuraiPalette,
  p: CrimsonMoonParams,
): void {
  const opacity = clamp(p.opacity);
  const r = p.radius;
  if (opacity <= 0.01 || r < 4) return;

  const { cx, cy, brightBoost, cloudTime, seed } = p;
  const w = surface.w;
  const h = surface.h;
  const colBuf = surface.color;

  // 1. Soft grounded crimson atmospheric halo behind the moon
  addRadialGlow(
    surface,
    cx,
    cy,
    r * 1.95,
    palette.deepCrimson,
    (0.45 + 0.25 * brightBoost) * opacity,
  );
  addRadialGlow(
    surface,
    cx,
    cy,
    r * 1.32,
    palette.crimsonMoon,
    (0.28 + 0.24 * brightBoost) * opacity,
  );

  // 2. Pixelated circular moon disc with subtle lunar maria / crater shading
  const x0 = Math.max(0, Math.floor(cx - r - 1));
  const x1 = Math.min(w - 1, Math.ceil(cx + r + 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1));
  const y1 = Math.min(h - 1, Math.ceil(cy + r + 1));
  const r2 = r * r;
  const texScale = 3.2 / r;

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const dy2 = dy * dy;
    const row = y * w;
    const bayerRow = (y & 3) << 2;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const d2 = dx * dx + dy2;
      if (d2 > r2) continue;

      const dNorm = Math.sqrt(d2) / r;
      const bayer = BAYER4[bayerRow | (x & 3)];
      if (opacity < 1 && opacity <= bayer) continue;

      // Subtle lunar surface maria using 2D fBm
      const n = fbm2D(dx * texScale, dy * texScale, seed + 41, 3);
      // Slight limb darkening toward the bottom-right, gentle crimson rim highlight upper-left
      const limb = (1 - dNorm * 0.42) + (-dx - dy) / (r * 3.8);
      const shade = limb + n * 0.26 + brightBoost * 0.28;

      let col: number;
      if (dNorm > 0.93) {
        col = shade > 0.8 ? palette.katanaEnergy : palette.crimsonMoon;
      } else if (shade > 1.05) {
        col = palette.slashHighlight;
      } else if (shade > 0.78) {
        col = palette.katanaEnergy;
      } else if (shade > 0.48) {
        col = palette.crimsonMoon;
      } else {
        col = palette.deepCrimson;
      }

      colBuf[row + x] = col;
    }
  }

  // 3. Thin dark atmospheric clouds drifting horizontally across the moon face
  if ((p.showClouds ?? true) && p.mistDensity > 0.05) {
    const cloudA = clamp(p.mistDensity) * opacity * 0.72;
    const cy0 = Math.max(0, Math.floor(cy - r * 0.9));
    const cy1 = Math.min(h - 1, Math.ceil(cy + r * 1.15));
    const scrollA = cloudTime * 11;
    const scrollB = cloudTime * 6.5;

    for (let y = cy0; y <= cy1; y += 2) {
      const vNorm = (y - (cy - r)) / (r * 2.1 || 1);
      // Thicker cloud bands across the lower half of the moon
      const bandWeight = clamp(0.35 + vNorm * 0.85);
      for (let x = 0; x < w; x += 2) {
        const n1 = fbm2D((x + scrollA) * 0.015, y * 0.055, seed + 131, 2);
        const n2 = fbm2D((x - scrollB) * 0.025, y * 0.08, seed + 223, 2);
        const cVal = n1 * 0.65 + n2 * 0.35;
        if (cVal < 0.22) continue;
        const a = clamp((cVal - 0.22) * 1.45) * bandWeight * cloudA;
        if (a <= 0.04) continue;
        const col = cVal > 0.48 ? palette.darkness : palette.darkAtmo;
        blendPixel(surface, x, y, col, a);
        blendPixel(surface, x + 1, y, col, a);
        blendPixel(surface, x, y + 1, col, a * 0.85);
        blendPixel(surface, x + 1, y + 1, col, a * 0.85);
      }
    }
  }
}
