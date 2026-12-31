// Effect B: Black Eclipse Generator (Phases 2–5 transition eclipse & Phase 7 background eclipse).
// Renders a pitch-black circular void core surrounded by an irregular crawling violet corona,
// jagged spectral flames, rotating energy currents, and subtle concentric distortion rings.
// Always retains a perfect circle regardless of viewport aspect ratio.

import { clamp, fbm2D, randHash } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  BAYER4,
  drawSparkle,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledReaperPalette } from './reaperConfig';

export interface EclipseRenderParams {
  cx: number;
  cy: number;
  /** Core black sphere radius in virtual pixels (derived from min(w, h) to stay circular). */
  radius: number;
  /** Corona flame heat / height multiplier (0..1.8). */
  coronaIntensity: number;
  /** 0..1 single corona pulse (used in Phase 4 The Last Moment). */
  pulse: number;
  /** Current animation time for rotating currents & flickering flames. */
  time: number;
  /** Overall opacity (0..1). */
  opacity: number;
  /** Deterministic seed. */
  seed: number;
  /** Show concentric subtle distortion rings around the eclipse. */
  showRings?: boolean;
}

export function renderBlackEclipse(
  surface: PixelSurface,
  palette: CompiledReaperPalette,
  p: EclipseRenderParams,
): void {
  const r = p.radius;
  const opacity = clamp(p.opacity);
  if (r < 1.5 || opacity <= 0.01) return;

  const { cx, cy, time, seed } = p;
  const heat = clamp(p.coronaIntensity, 0.15, 2.0) * (1 + 0.45 * clamp(p.pulse));
  const flameReach = Math.max(10, r * 0.62 * heat);
  const outerR = r + flameReach + 4;

  const w = surface.w;
  const h = surface.h;
  const colBuf = surface.color;
  const lightBuf = surface.light;

  const x0 = Math.max(0, Math.floor(cx - outerR));
  const x1 = Math.min(w - 1, Math.ceil(cx + outerR));
  const y0 = Math.max(0, Math.floor(cy - outerR));
  const y1 = Math.min(h - 1, Math.ceil(cy + outerR));

  const cAbs = palette.absDark;
  const cVoid = palette.deepVoid;
  const cDarkSpec = palette.darkSpectral;
  const cEnergy = palette.reaperEnergy;
  const cEdge = palette.dimEdge;
  const cLight = palette.spectralLight;
  const cPeak = palette.peakImpact;

  const edgeR = cEdge & 255;
  const edgeG = (cEdge >>> 8) & 255;
  const edgeB = (cEdge >>> 16) & 255;

  // Soft outer spectral halo in the light buffer (subdued so black core stays dominant)
  addRadialGlow(
    surface,
    cx,
    cy,
    r + flameReach * 1.15,
    palette.reaperEnergy,
    (0.32 + 0.28 * p.pulse) * opacity * clamp(p.coronaIntensity, 0.2, 1.5),
  );

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const dy2 = dy * dy;
    const row = y * w;
    const bayerRow = (y & 3) << 2;

    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const d2 = dx * dx + dy2;
      if (d2 > outerR * outerR) continue;
      const d = Math.sqrt(d2);
      const bayer = BAYER4[bayerRow | (x & 3)];

      // 1. Pitch-black central event-horizon core
      if (d < r - 0.8) {
        if (opacity < 1 && opacity <= bayer) continue;
        // Subtle inner edge shadow rim right inside the event horizon
        if (r - d < 2.2) {
          const ang = Math.atan2(dy, dx);
          const rimWave = Math.sin(ang * 5 - time * 1.4);
          colBuf[row + x] = rimWave > 0.35 ? cVoid : cAbs;
        } else {
          colBuf[row + x] = cAbs;
        }
        // Eclipse consumes light inside its core!
        lightBuf[row + x] = 0;
        continue;
      }

      const distOut = d - (r - 0.8);
      const ang = Math.atan2(dy, dx);

      // 2. Razor-thin glowing purple-white corona rim right on the eclipse perimeter
      if (distOut < 2.1) {
        const flicker = Math.sin(ang * 9 + time * 6.5) * 0.5 + 0.5;
        const c = distOut < 1.05 && (flicker > 0.35 || p.pulse > 0.3) ? cPeak : cLight;
        if (opacity >= 1 || opacity > bayer) {
          colBuf[row + x] = c;
        }
        const k = (0.55 + 0.35 * p.pulse) * opacity;
        const idx = row + x;
        const l = lightBuf[idx];
        const lr = Math.min(255, (l & 255) + edgeR * k) | 0;
        const lg = Math.min(255, ((l >>> 8) & 255) + edgeG * k) | 0;
        const lb = Math.min(255, ((l >>> 16) & 255) + edgeB * k) | 0;
        lightBuf[idx] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
        continue;
      }

      // 3. Irregular jagged spectral flames & rotating energy currents crawling outward
      const swirlA = ang - time * 0.65 - distOut * 0.015;
      const counterA = ang + time * 1.15 + distOut * 0.012;
      const tongue1 = Math.pow(0.5 + 0.5 * Math.cos(swirlA * 7 + seed * 0.1), 2.4);
      const tongue2 = Math.pow(0.5 + 0.5 * Math.cos(counterA * 13 + seed * 0.3), 3.0);
      const turb = fbm2D(Math.cos(swirlA) * 2.2 + time * 0.9, Math.sin(swirlA) * 2.2, seed + 29, 2);
      const localReach =
        flameReach * (0.28 + 0.48 * tongue1 + 0.32 * tongue2 + 0.25 * clamp(turb + 0.4));

      if (distOut > localReach) continue;

      const u = (distOut - 2.1) / Math.max(1, localReach - 2.1); // 0 inner corona -> 1 flame tip
      const flameAlpha = (u < 0.62 ? 1 : (1 - u) / 0.38) * opacity;
      if (flameAlpha <= bayer) continue;

      let c: number;
      let lk = 0;
      if (u < 0.16) {
        c = cLight;
        lk = 0.42;
      } else if (u < 0.36) {
        c = cEdge;
        lk = 0.28;
      } else if (u < 0.62) {
        c = cEnergy;
        lk = 0.14;
      } else if (u < 0.84) {
        c = cDarkSpec;
      } else {
        c = cVoid;
      }

      colBuf[row + x] = c;
      if (lk > 0) {
        const k = lk * opacity * clamp(p.coronaIntensity, 0.2, 1.5);
        const idx = row + x;
        const l = lightBuf[idx];
        const lr = Math.min(255, (l & 255) + edgeR * k) | 0;
        const lg = Math.min(255, ((l >>> 8) & 255) + edgeG * k) | 0;
        const lb = Math.min(255, ((l >>> 16) & 255) + edgeB * k) | 0;
        lightBuf[idx] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
      }
    }
  }

  // 4. Subtle concentric distortion rings around the eclipse
  if (p.showRings ?? true) {
    for (let ringIdx = 0; ringIdx < 2; ringIdx++) {
      const phase = ((time * 0.42 + ringIdx * 0.5) % 1);
      // Inward-contracting void pull ring
      const ringR = r * (2.25 - 1.15 * phase);
      const ringAlpha = Math.sin(phase * Math.PI) * 0.42 * opacity;
      if (ringAlpha <= 0.04) continue;
      const steps = Math.max(36, Math.round(ringR * 2.2));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2 + time * (ringIdx === 0 ? 0.35 : -0.25);
        const wobble = Math.sin(a * 6 + time * 3) * 1.5;
        const rx = cx + Math.cos(a) * (ringR + wobble);
        const ry = cy + Math.sin(a) * (ringR + wobble);
        putPixel(surface, rx, ry, ringIdx === 0 ? cEdge : cDarkSpec, ringAlpha);
        if (ringIdx === 0) addLight(surface, rx, ry, cEnergy, ringAlpha * 0.35);
      }
    }
  }

  // 5. Occasional magical violet sparks popping off the corona rim
  const sparkCount = 10;
  for (let i = 0; i < sparkCount; i++) {
    const cycle = (time * 1.6 + randHash(seed, i, 7)) % 1;
    if (cycle > 0.45) continue;
    const a = randHash(seed, i, 13) * Math.PI * 2 + time * 0.35;
    const sr = r + 3 + cycle * flameReach * 1.25;
    const sx = cx + Math.cos(a) * sr;
    const sy = cy + Math.sin(a) * sr;
    const fade = 1 - cycle / 0.45;
    drawSparkle(surface, sx, sy, 1, cPeak, cEdge, 0.45 * fade * opacity);
  }
}
