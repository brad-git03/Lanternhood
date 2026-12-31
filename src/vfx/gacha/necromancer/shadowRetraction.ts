// Effect H: Shadow Retraction & Dissolution (Phase 7).
// Organically pulls the fullscreen ShadowCorruptionMask back from the center toward the
// edges in sync with the recoiling living tendrils, dissolving the retreating shadow boundary
// into glowing emerald-rimmed pixel wisps to reveal the Necromancer.

import { clamp, easeInOutCubic } from '../shared/seededRandom';
import { addLight, BAYER4, putPixel, type PixelSurface } from '../shared/screenEffects';
import type { CompiledNecroPalette } from './necromancerConfig';
import type { ShadowCorruptionMask } from './shadowCorruption';

export function renderShadowRetraction(
  surface: PixelSurface,
  mask: ShadowCorruptionMask,
  palette: CompiledNecroPalette,
  retractProgress: number,
  retractionSpeed: number,
  shadowOpacity: number,
  glowIntensity: number,
): void {
  const p = clamp(retractProgress * clamp(retractionSpeed, 0.5, 1.8));
  const op = clamp(shadowOpacity);
  if (p >= 0.99 || op <= 0.01) return;

  // Threshold retreats from 1.15 (full screen covered) -> -0.05 (fully cleared)
  const threshold = 1.15 * (1 - easeInOutCubic(p)) - 0.04;
  const w = mask.width;
  const h = mask.height;
  const arr = mask.arrival;
  const sw = mask.swirl;
  const colBuf = surface.color;
  const lightBuf = surface.light;
  const glow = clamp(glowIntensity, 0.2, 1.8);

  const edgeW = 0.14;
  const cAbs = palette.absShadow;
  const cAtmo = palette.darkAtmo;
  const cLiv = palette.livingDark;
  const cSpec = palette.spectralGreen;
  const cEnergy = palette.necroEnergy;

  const spR = cSpec & 255;
  const spG = (cSpec >>> 8) & 255;
  const spB = (cSpec >>> 16) & 255;

  for (let y = 0; y < h; y++) {
    const row = y * w;
    const bayerRow = (y & 3) << 2;
    for (let x = 0; x < w; x++) {
      const i = row + x;
      const delta = threshold - arr[i];

      if (delta <= 0) {
        // Detached dissolving spectral embers trailing just behind the retreating edge
        if (delta > -0.08 && mask.edgeHash(x, y) > 0.975) {
          const sparkA = (1 - -delta / 0.08) * (1 - p);
          putPixel(surface, x, y, cSpec, sparkA);
          addLight(surface, x, y, cSpec, 0.45 * sparkA * glow);
        }
        continue;
      }

      const bayer = BAYER4[bayerRow | (x & 3)];
      if (delta < edgeW) {
        const edgeA = (delta / edgeW) * op;
        if (edgeA <= bayer) continue;
      } else if (op < 1 && op <= bayer) {
        continue;
      }

      if (delta < edgeW * 0.45) {
        colBuf[i] = sw[i] > 0.5 ? cSpec : cEnergy;
        const l = lightBuf[i];
        const k = 0.35 * glow;
        const lr = Math.min(255, (l & 255) + (spR * k) | 0);
        const lg = Math.min(255, ((l >>> 8) & 255) + (spG * k) | 0);
        const lb = Math.min(255, ((l >>> 16) & 255) + (spB * k) | 0);
        lightBuf[i] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
      } else {
        colBuf[i] = sw[i] > 0.72 ? cLiv : sw[i] > 0.42 ? cAtmo : cAbs;
      }
    }
  }
}
