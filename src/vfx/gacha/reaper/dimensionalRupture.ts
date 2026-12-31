// Effect F: Dimensional Rupture System (Phase 6 — Dimensional Rupture).
// Uses the EXACT SlashCurve from crescentSlash.ts plus jagged fBm edge irregularity to split
// the dark eclipse overlay into two physically separating curved sections, revealing the
// Reaper manifestation scene behind the widening dimensional tear.

import { clamp, easeInOutCubic, fbm2D, randHash } from '../shared/seededRandom';
import {
  BAYER4,
  drawPixelLine,
  type PixelSurface,
} from '../shared/screenEffects';
import { projectOntoSlash, type SlashCurve } from './crescentSlash';
import type { CompiledReaperPalette } from './reaperConfig';

export interface RuptureRenderParams {
  /** 0..1 across Phase 6 (Dimensional Rupture). */
  progress: number;
  /** Opening speed multiplier. */
  openingSpeed: number;
  /** Glow multiplier. */
  glowIntensity: number;
  /** Current timestamp for crackling dimensional lightning. */
  time: number;
  /** Deterministic seed. */
  seed: number;
  /** Reduced-motion mode lowers edge wobble/lightning intensity. */
  reducedMotion: boolean;
}

export class DimensionalRuptureField {
  readonly width: number;
  readonly height: number;
  readonly curve: SlashCurve;
  /**
   * Per-pixel signed distance from the curved jagged slash seam:
   * > 0 = upper-left severed section, <= 0 = lower-right severed section.
   */
  readonly signedDist: Float32Array;
  /** Average separation unit normal (points toward upper-left section). */
  readonly sepNx: number;
  readonly sepNy: number;

  constructor(
    width: number,
    height: number,
    curve: SlashCurve,
    irregularity: number,
    seed: number,
  ) {
    this.width = width;
    this.height = height;
    this.curve = curve;
    this.signedDist = new Float32Array(width * height);

    const mid = curve.samples[Math.floor(curve.samples.length * 0.5)];
    this.sepNx = mid.nx;
    this.sepNy = mid.ny;

    const jagAmp = Math.min(width, height) * 0.032 * clamp(irregularity, 0.2, 2.0);
    const noiseScale = 1 / Math.max(16, Math.min(width, height) * 0.065);

    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const proj = projectOntoSlash(curve, x, y);
        const jag = fbm2D(x * noiseScale, y * noiseScale, seed + 401, 3) * jagAmp;
        this.signedDist[row + x] = proj.signedDist + jag;
      }
    }
  }

  /**
   * Render the two separating curved sections of the severed screen snapshot + glowing
   * dimensional tear boundaries + crackling spectral lightning across the gap.
   */
  render(
    surface: PixelSurface,
    severedSnapshot: Uint32Array,
    palette: CompiledReaperPalette,
    p: RuptureRenderParams,
  ): void {
    const rawProg = clamp(p.progress * clamp(p.openingSpeed, 0.5, 1.8));
    if (rawProg >= 0.995) return;

    const w = this.width;
    const h = this.height;
    const maxShift = Math.hypot(w, h) * 0.62;
    const openT = easeInOutCubic(rawProg);
    const shift = openT * maxShift;
    const rotAmt = (p.reducedMotion ? 0.04 : 0.11) * openT;

    // Fade both halves out smoothly near the very end as they clear the viewport
    const sectionAlpha = rawProg < 0.72 ? 1 : clamp(1 - (rawProg - 0.72) / 0.28);
    const glow = clamp(p.glowIntensity, 0.2, 1.8);

    const colBuf = surface.color;
    const lightBuf = surface.light;
    const sDist = this.signedDist;

    const cPeak = palette.peakImpact;
    const cSpec = palette.spectralLight;
    const cEdge = palette.dimEdge;
    const cEnergy = palette.reaperEnergy;
    const edgeR = cEdge & 255;
    const edgeG = (cEdge >>> 8) & 255;
    const edgeB = (cEdge >>> 16) & 255;

    const cx = w * 0.5;
    const cy = h * 0.5;
    const rimBand = 5.5 + 3.5 * (1 - openT);

    // Precompute affine inverse transforms for upper-left half (side +1) and lower-right half (side -1)
    const drawHalf = (side: 1 | -1) => {
      const tx = this.sepNx * shift * side;
      const ty = this.sepNy * shift * side;
      const ang = -rotAmt * side;
      const cos = Math.cos(-ang);
      const sin = Math.sin(-ang);

      for (let y = 0; y < h; y++) {
        const row = y * w;
        const bayerRow = (y & 3) << 2;
        const dy0 = y - cy - ty;

        for (let x = 0; x < w; x++) {
          const dx0 = x - cx - tx;
          const ox = Math.round(cx + dx0 * cos - dy0 * sin);
          const oy = Math.round(cy + dx0 * sin + dy0 * cos);
          if (ox < 0 || oy < 0 || ox >= w || oy >= h) continue;

          const srcIdx = oy * w + ox;
          const d = sDist[srcIdx] * side;
          if (d <= 0) continue; // This pixel belongs to the other half (now open rift!)

          // Slight ragged edge erosion as the section disintegrates
          const erode = openT * 7.5;
          if (d < erode) {
            const keepProb = d / (erode || 1);
            if (keepProb <= BAYER4[bayerRow | (x & 3)]) continue;
          }

          if (sectionAlpha < 1 && sectionAlpha <= BAYER4[bayerRow | (x & 3)]) continue;

          const distFromTear = Math.max(0, d - erode);
          const dstIdx = row + x;

          if (distFromTear < rimBand) {
            // Glowing dimensional tear boundary (peak white -> bright violet -> reaper energy)
            const u = distFromTear / rimBand;
            colBuf[dstIdx] = u < 0.28 ? cPeak : u < 0.62 ? cSpec : u < 0.85 ? cEdge : cEnergy;
            const k = (1 - u * 0.65) * 0.78 * sectionAlpha * glow;
            const l = lightBuf[dstIdx];
            const lr = Math.min(255, (l & 255) + edgeR * k) | 0;
            const lg = Math.min(255, ((l >>> 8) & 255) + edgeG * k) | 0;
            const lb = Math.min(255, ((l >>> 16) & 255) + edgeB * k) | 0;
            lightBuf[dstIdx] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
          } else {
            // Exact pixel inherited from the severed dark eclipse overlay
            colBuf[dstIdx] = severedSnapshot[srcIdx] || palette.absDark;
          }
        }
      }
    };

    drawHalf(1);
    drawHalf(-1);

    // Unstable spectral lightning arcs bridging opposite edges while the rift is opening
    if (!p.reducedMotion && rawProg > 0.03 && rawProg < 0.68) {
      const boltFade = Math.sin(clamp((rawProg - 0.03) / 0.65) * Math.PI);
      const tick = Math.floor(p.time * 18);
      const boltCount = 5;
      const samples = this.curve.samples;
      for (let b = 0; b < boltCount; b++) {
        const sIdx = Math.floor(randHash(p.seed, tick, b, 5) * (samples.length - 6)) + 3;
        const base = samples[sIdx];
        // Opposite edge points on the two separating halves
        const ax = base.x + this.sepNx * shift;
        const ay = base.y + this.sepNy * shift;
        const bx = base.x - this.sepNx * shift;
        const by = base.y - this.sepNy * shift;

        const mx = (ax + bx) * 0.5 + (randHash(p.seed, tick, b, 11) * 2 - 1) * 18;
        const my = (ay + by) * 0.5 + (randHash(p.seed, tick, b, 17) * 2 - 1) * 18;

        drawPixelLine(surface, ax, ay, mx, my, cSpec, boltFade * 0.9, cEdge, 0.65 * boltFade * glow);
        drawPixelLine(surface, mx, my, bx, by, cSpec, boltFade * 0.9, cEdge, 0.65 * boltFade * glow);
      }
    }
  }
}
