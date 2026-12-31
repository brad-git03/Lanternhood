// Effect I: Fullscreen Combustion & Organic Burn-Away Mask (Phase 6 & Phase 7).
// Expands organically from the spear impact point until 100% of the viewport is engulfed
// in dragonfire (safely hiding the scene switch), then burns away from the center outward
// with jagged ember rims and trailing embers to reveal the Dragoon.

import { clamp, easeInOutCubic, fbm2D, randHash } from '../shared/seededRandom';
import { addLight, BAYER4, putPixel, type PixelSurface } from '../shared/screenEffects';
import type { CompiledDragoonPalette } from './dragoonConfig';

export class CombustionMask {
  readonly width: number;
  readonly height: number;
  readonly impactX: number;
  readonly impactY: number;
  /** Organic flame arrival time from impact point: 0 = impact center, 1 = farthest corners. */
  readonly arrival: Float32Array;
  /** Flame turbulence value per pixel. */
  readonly turb: Float32Array;
  private readonly seed: number;

  constructor(width: number, height: number, impactX: number, impactY: number, seed: number) {
    this.width = width;
    this.height = height;
    this.impactX = impactX;
    this.impactY = impactY;
    this.seed = seed;

    const total = width * height;
    this.arrival = new Float32Array(total);
    this.turb = new Float32Array(total);

    const maxR = Math.max(
      Math.hypot(impactX, impactY),
      Math.hypot(width - impactX, impactY),
      Math.hypot(impactX, height - impactY),
      Math.hypot(width - impactX, height - impactY),
    );
    const scale = 1 / Math.max(22, Math.min(width, height) * 0.11);

    for (let y = 0; y < height; y++) {
      const dy = y - impactY;
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const dx = x - impactX;
        const rNorm = Math.hypot(dx, dy) / (maxR || 1);
        const n1 = fbm2D(x * scale, y * scale, seed + 17, 3);
        const n2 = fbm2D(x * scale * 2.5, y * scale * 2.5, seed + 83, 2);
        const idx = row + x;
        this.arrival[idx] = clamp(rNorm * 0.88 + 0.08 + n1 * 0.18 + n2 * 0.07, 0.01, 1.0);
        this.turb[idx] = clamp(0.5 + n2 * 0.6);
      }
    }
  }

  /** Fraction of viewport engulfed at a given expansion level (0..1.25). */
  coverageAt(expandLevel: number): number {
    let covered = 0;
    const n = this.arrival.length;
    for (let i = 0; i < n; i++) {
      if (this.arrival[i] <= expandLevel) covered++;
    }
    return covered / n;
  }

  /**
   * Render either expanding combustion (Phase 6) or center-outward organic burn-away (Phase 7).
   * @param expandProgress 0..1 expansion during Phase 6 (1 afterward)
   * @param revealProgress 0..1 center-outward burn-away during Phase 7 (0 before Phase 7)
   */
  render(
    surface: PixelSurface,
    palette: CompiledDragoonPalette,
    expandProgress: number,
    revealProgress: number,
    time: number,
  ): void {
    const exp = clamp(expandProgress);
    const rev = clamp(revealProgress);
    if (exp <= 0.01 || rev >= 0.99) return;

    const w = this.width;
    const h = this.height;
    const arr = this.arrival;
    const trb = this.turb;
    const colBuf = surface.color;
    const lightBuf = surface.light;

    const expandThreshold = easeInOutCubic(exp) * 1.18;
    const revealThreshold = rev > 0 ? easeInOutCubic(rev) * 1.18 - 0.04 : -1;
    const fullClosed = expandThreshold >= 1.08 && revealThreshold < 0;

    const edgeW = 0.12;
    const fireR = palette.dragonfire & 255;
    const fireG = (palette.dragonfire >>> 8) & 255;
    const fireB = (palette.dragonfire >>> 16) & 255;
    const flicker = Math.floor(time * 12);

    for (let y = 0; y < h; y++) {
      const row = y * w;
      const bayerRow = (y & 3) << 2;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const aVal = arr[i];

        // Outside expanding flame front
        const expDelta = expandThreshold - aVal;
        if (expDelta <= 0) continue;

        // Already burned away from center during Phase 7 reveal
        const revDelta = aVal - revealThreshold;
        if (revealThreshold >= 0 && revDelta <= 0) {
          // Sparse glowing embers breaking off the retreating burn edge
          if (revDelta > -0.07 && randHash(x, y, this.seed + flicker) > 0.982) {
            putPixel(surface, x, y, palette.goldenFlame, 1 - rev);
            addLight(surface, x, y, palette.dragonfire, 0.45 * (1 - rev));
          }
          continue;
        }

        const bayer = BAYER4[bayerRow | (x & 3)];
        const minEdge = revealThreshold >= 0 ? Math.min(expDelta, revDelta) : expDelta;
        if (!fullClosed && minEdge < edgeW) {
          if (minEdge / edgeW <= bayer) continue;
        }

        const v = trb[i];
        let col: number;
        let lk = 0;

        if (!fullClosed && minEdge < edgeW * 0.48) {
          // Blazing golden-white burn boundary
          col = v > 0.55 ? palette.energyHighlight : palette.goldenFlame;
          lk = 0.65;
        } else if (minEdge < edgeW * 0.95 && !fullClosed) {
          col = palette.dragonfire;
          lk = 0.4;
        } else {
          // Deep volcanic dragonfire body
          col = v > 0.72 ? palette.dragonfire : v > 0.42 ? palette.emberShadow : v > 0.18 ? palette.draconicRed : palette.volcanicBg;
          lk = v > 0.65 ? 0.3 : 0.12;
        }

        colBuf[i] = col;
        if (lk > 0.01) {
          const l = lightBuf[i];
          const lr = Math.min(255, (l & 255) + fireR * lk) | 0;
          const lg = Math.min(255, ((l >>> 8) & 255) + fireG * lk) | 0;
          const lb = Math.min(255, ((l >>> 16) & 255) + fireB * lk) | 0;
          lightBuf[i] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
        }
      }
    }
  }
}
