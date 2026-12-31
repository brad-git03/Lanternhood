// Effect C: Shadow Corruption Mask (Phases 3–6).
// Precomputes an organic living-shadow arrival map growing inward from multiple perimeter
// origins so that by the end of Phase 5 (Dominion of Darkness) 100% of the viewport is
// obscured before the underlying scene switches. Also renders brief ghostly reaching hands
// inside the darkness during Phase 5.

import { clamp, fbm2D, randHash } from '../shared/seededRandom';
import {
  addLight,
  BAYER4,
  drawPixelLine,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledNecroPalette } from './necromancerConfig';

export class ShadowCorruptionMask {
  readonly width: number;
  readonly height: number;
  /** Organic arrival time in [0, 1]: 0 = outer corners/edges, 1 = central core. */
  readonly arrival: Float32Array;
  /** Swirling dark texture grain for volumetric living darkness. */
  readonly swirl: Float32Array;
  private readonly seed: number;

  constructor(width: number, height: number, seed: number) {
    this.width = width;
    this.height = height;
    this.seed = seed;
    const total = width * height;
    this.arrival = new Float32Array(total);
    this.swirl = new Float32Array(total);

    const cx = width * 0.5;
    const cy = height * 0.5;
    const scaleA = 1 / Math.max(24, Math.min(width, height) * 0.11);
    const scaleB = scaleA * 2.7;

    for (let y = 0; y < height; y++) {
      const ny = (y - cy) / (cy || 1);
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const nx = (x - cx) / (cx || 1);
        const radial = Math.hypot(nx, ny); // 0 center, ~1.414 corners
        const n1 = fbm2D(x * scaleA, y * scaleA, seed + 13, 3);
        const n2 = fbm2D(x * scaleB, y * scaleB, seed + 71, 2);

        // Organic invasion from all edges and corners, reaching center around 0.94
        const base = clamp(1.06 - radial * 0.78 + n1 * 0.22 + n2 * 0.08, 0.01, 1.0);
        const idx = row + x;
        this.arrival[idx] = base;
        this.swirl[idx] = clamp(0.5 + n2 * 0.55);
      }
    }
  }

  /** Fraction of viewport obscured at a given corruption level (0..1.25). */
  coverageAt(level: number): number {
    let covered = 0;
    const n = this.arrival.length;
    for (let i = 0; i < n; i++) {
      if (this.arrival[i] <= level) covered++;
    }
    return covered / n;
  }

  /**
   * Render the organic shadow corruption mask onto `surface`.
   * @param level 0..1.25 (at >= 1.08 guarantees 100% opaque coverage with zero gaps)
   * @param handsIntensity 0..1 ghostly reaching hands silhouetted inside Phase 5 darkness
   */
  render(
    surface: PixelSurface,
    palette: CompiledNecroPalette,
    level: number,
    opacity: number,
    handsIntensity: number,
    time: number,
  ): void {
    const op = clamp(opacity);
    if (level <= 0.01 || op <= 0.01) return;

    const w = this.width;
    const h = this.height;
    const arr = this.arrival;
    const sw = this.swirl;
    const colBuf = surface.color;
    const lightBuf = surface.light;
    const fullClosed = level >= 1.08 && op >= 0.98;
    const edgeW = 0.11;

    const cAbs = palette.absShadow;
    const cAtmo = palette.darkAtmo;
    const cLiv = palette.livingDark;
    const cHi = palette.tendrilHi;
    const cEnergy = palette.necroEnergy;

    const enR = cEnergy & 255;
    const enG = (cEnergy >>> 8) & 255;
    const enB = (cEnergy >>> 16) & 255;

    for (let y = 0; y < h; y++) {
      const row = y * w;
      const bayerRow = (y & 3) << 2;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const delta = level - arr[i];
        if (delta <= 0) continue;

        const bayer = BAYER4[bayerRow | (x & 3)];
        if (!fullClosed && delta < edgeW) {
          const edgeAlpha = (delta / edgeW) * op;
          if (edgeAlpha <= bayer) continue;
        } else if (op < 1 && op <= bayer) {
          continue;
        }

        const v = sw[i];
        if (!fullClosed && delta < edgeW * 0.42) {
          // Subtle eerie emerald rim on creeping shadow boundary
          colBuf[i] = v > 0.55 ? cEnergy : cHi;
          const l = lightBuf[i];
          const lr = Math.min(255, (l & 255) + (enR * 0.28) | 0);
          const lg = Math.min(255, ((l >>> 8) & 255) + (enG * 0.28) | 0);
          const lb = Math.min(255, ((l >>> 16) & 255) + (enB * 0.28) | 0);
          lightBuf[i] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
        } else {
          // Volumetric living shadow interior
          colBuf[i] = v > 0.78 ? cLiv : v > 0.45 ? cAtmo : cAbs;
        }
      }
    }

    // Brief ghostly reaching hands silhouetted inside Phase 5 darkness reaching toward the soul core
    if (handsIntensity > 0.04) {
      this.renderGhostlyHands(surface, palette, handsIntensity * op, time);
    }
  }

  private renderGhostlyHands(
    surface: PixelSurface,
    palette: CompiledNecroPalette,
    alpha: number,
    time: number,
  ): void {
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const minDim = Math.min(this.width, this.height);
    const handCount = 6;

    for (let i = 0; i < handCount; i++) {
      const baseA = (i / handCount) * Math.PI * 2 + 0.35;
      const reach = minDim * (0.28 - 0.06 * Math.sin(time * 3 + i));
      const wx = cx + Math.cos(baseA) * (reach + 26);
      const wy = cy + Math.sin(baseA) * (reach + 26);
      const px = cx + Math.cos(baseA) * reach;
      const py = cy + Math.sin(baseA) * reach;
      const dirA = Math.atan2(cy - py, cx - px);

      // Forearm & palm
      drawPixelLine(surface, wx, wy, px, py, palette.tendrilHi, alpha * 0.72, palette.necroEnergy, 0.22 * alpha);
      drawPixelLine(surface, wx + 1, wy, px + 1, py, palette.livingDark, alpha * 0.75);

      // 4 splayed spectral claw fingers reaching toward the central core
      for (let f = -1.5; f <= 1.5; f += 1) {
        const fa = dirA + f * 0.24;
        const fLen = 10 + (1.5 - Math.abs(f)) * 4;
        const fx = px + Math.cos(fa) * fLen;
        const fy = py + Math.sin(fa) * fLen;
        drawPixelLine(
          surface,
          px,
          py,
          fx,
          fy,
          palette.spectralGreen,
          alpha * 0.75,
          palette.necroEnergy,
          0.32 * alpha,
        );
        putPixel(surface, fx, fy, palette.soulLight, alpha * 0.8);
        addLight(surface, fx, fy, palette.spectralGreen, 0.25 * alpha);
      }
    }
  }

  /** Helper for ShadowRetraction to sample deterministic edge grain. */
  edgeHash(x: number, y: number): number {
    return randHash(x, y, this.seed + 555);
  }
}
