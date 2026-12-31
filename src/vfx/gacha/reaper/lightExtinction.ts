// Effect A: Light Extinction Controller (Phase 1 & Phase 2 darkening).
// Drains warmth, saturation, and brightness from the summoning scene into a cold monochrome
// void, expands a dark violet vignette inward, adds subtle edge distortion, and floats
// dark/purple shadow particles upward.

import { QUALITY_PARTICLE_SCALE, type VfxQuality } from '../shared/particleSystem';
import { clamp, SeededRandom } from '../shared/seededRandom';
import { addLight, putPixel, type PixelSurface } from '../shared/screenEffects';
import type { CompiledReaperPalette } from './reaperConfig';

interface RisingShadowWisp {
  readonly x0: number;
  readonly y0: number;
  readonly vy: number;
  readonly swayAmp: number;
  readonly swayFreq: number;
  readonly phase: number;
  readonly size: 1 | 2;
  readonly purple: boolean;
}

export class LightExtinctionController {
  readonly width: number;
  readonly height: number;
  private readonly wisps: readonly RisingShadowWisp[];

  constructor(width: number, height: number, seed: number, quality: VfxQuality) {
    this.width = width;
    this.height = height;
    const rng = new SeededRandom(seed ^ 0x41d2e9);
    const count = Math.max(16, Math.round(64 * QUALITY_PARTICLE_SCALE[quality]));
    const wisps: RisingShadowWisp[] = [];
    for (let i = 0; i < count; i++) {
      wisps.push({
        x0: rng.range(0, width),
        y0: rng.range(0, height),
        vy: rng.range(16, 44),
        swayAmp: rng.range(2, 9),
        swayFreq: rng.range(1.4, 3.2),
        phase: rng.range(0, Math.PI * 2),
        size: rng.chance(0.35) ? 2 : 1,
        purple: rng.chance(0.55),
      });
    }
    this.wisps = wisps;
  }

  /**
   * Apply saturation drain, brightness attenuation, radial darkness expansion,
   * and optional subtle edge distortion directly onto the scene's RGBA buffer.
   */
  applyToBuffer(
    rgba: Uint8ClampedArray,
    desaturate: number,
    darkness: number,
    vignette: number,
    edgeDistort: number,
    time: number,
    voidRgb: readonly [number, number, number],
  ): void {
    const w = this.width;
    const h = this.height;
    const desat = clamp(desaturate);
    const dark = clamp(darkness);
    const vig = clamp(vignette);
    const distAmt = clamp(edgeDistort);

    if (desat <= 0.001 && dark <= 0.001 && vig <= 0.001 && distAmt <= 0.001) return;

    const cx = w * 0.5;
    const cy = h * 0.5;
    const invRx = 1 / (w * 0.52);
    const invRy = 1 / (h * 0.52);
    const vr = voidRgb[0];
    const vg = voidRgb[1];
    const vb = voidRgb[2];
    const bright = 1 - dark * 0.96;

    // Optional subtle horizontal wave distortion restricted to outer screen edges
    let src: Uint8ClampedArray = rgba;
    if (distAmt > 0.02) {
      src = new Uint8ClampedArray(rgba);
    }

    for (let y = 0; y < h; y++) {
      const ny = (y - cy) * invRy;
      const ny2 = ny * ny;
      const row = y * w * 4;
      const wave = distAmt > 0.02 ? Math.sin(y * 0.14 + time * 5.5) * distAmt * 3.2 : 0;

      for (let x = 0; x < w; x++) {
        const nx = (x - cx) * invRx;
        const d = Math.sqrt(nx * nx + ny2);
        const edge = clamp((d - 0.32) / 0.85);

        let sx = x;
        if (distAmt > 0.02 && edge > 0.15) {
          sx = clamp(Math.round(x + wave * edge * edge), 0, w - 1);
        }

        const si = row + sx * 4;
        const di = row + x * 4;

        let r = src[si];
        let g = src[si + 1];
        let b = src[si + 2];

        // Drain color warmth into lifeless violet-tinted monochrome
        if (desat > 0) {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          r = r + (lum * 0.92 - r) * desat;
          g = g + (lum * 0.86 - g) * desat;
          b = b + (lum * 1.06 - b) * desat;
        }

        r *= bright;
        g *= bright;
        b *= bright;

        if (vig > 0) {
          const v = clamp(edge * edge * vig * 1.15);
          r = r * (1 - v) + vr * v;
          g = g * (1 - v) + vg * v;
          b = b * (1 - v) + vb * v;
        }

        rgba[di] = r < 0 ? 0 : r > 255 ? 255 : r | 0;
        rgba[di + 1] = g < 0 ? 0 : g > 255 ? 255 : g | 0;
        rgba[di + 2] = b < 0 ? 0 : b > 255 ? 255 : b | 0;
      }
    }
  }

  /** Render small black and spectral purple particles drifting upward as light fades. */
  renderRisingShadows(
    surface: PixelSurface,
    palette: CompiledReaperPalette,
    time: number,
    opacity: number,
    glowIntensity: number,
  ): void {
    const a = clamp(opacity);
    if (a <= 0.01) return;
    const w = this.width;
    const h = this.height;
    const glow = clamp(glowIntensity, 0, 1.8);

    for (let i = 0; i < this.wisps.length; i++) {
      const p = this.wisps[i];
      const rawX = p.x0 + Math.sin(time * p.swayFreq + p.phase) * p.swayAmp;
      const rawY = p.y0 - p.vy * time;
      const x = ((rawX % w) + w) % w;
      const y = ((rawY % h) + h) % h;
      const col = p.purple ? palette.reaperEnergy : palette.absDark;
      putPixel(surface, x, y, col, a * 0.9);
      if (p.size === 2) {
        putPixel(surface, x, y + 1, p.purple ? palette.darkSpectral : palette.shadowBg, a * 0.72);
      }
      if (p.purple && glow > 0.1) {
        addLight(surface, x, y, palette.dimEdge, 0.24 * a * glow);
      }
    }
  }
}
