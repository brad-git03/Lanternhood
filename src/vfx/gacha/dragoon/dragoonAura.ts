// Effect J: Dragoon Manifestation Environment & Ambient Aura (Phase 7 + post-reveal idle).
// Renders the dark volcanic arena, faint glowing ground fractures, subtle golden-orange
// spectral dragon-wing silhouettes framing the Dragoon, floating embers, slow rising smoke,
// and soft orange rim lighting.

import { QUALITY_PARTICLE_SCALE, type VfxQuality } from '../shared/particleSystem';
import { clamp, fbm2D, SeededRandom } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  blendPixel,
  drawPixelLine,
  mixU32,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledDragoonPalette } from './dragoonConfig';
import type { GroundImpactSimulator } from './groundImpact';

interface EmberSpec {
  readonly x0: number;
  readonly y0: number;
  readonly vy: number;
  readonly sway: number;
  readonly phase: number;
  readonly bright: boolean;
}

export class DragoonAuraSystem {
  readonly width: number;
  readonly height: number;
  private readonly embers: readonly EmberSpec[];
  private readonly seed: number;

  constructor(
    width: number,
    height: number,
    seed: number,
    emberDensity: number,
    quality: VfxQuality,
  ) {
    this.width = width;
    this.height = height;
    this.seed = seed;

    const qScale = QUALITY_PARTICLE_SCALE[quality];
    const count = Math.max(18, Math.round(64 * clamp(emberDensity, 0.2, 2.0) * qScale));
    const rng = new SeededRandom(seed ^ 0x22f8d3);
    const embers: EmberSpec[] = [];
    for (let i = 0; i < count; i++) {
      embers.push({
        x0: rng.range(0, width),
        y0: rng.range(0, height),
        vy: rng.range(18, 48),
        sway: rng.range(3, 12),
        phase: rng.range(0, Math.PI * 2),
        bright: rng.chance(0.45),
      });
    }
    this.embers = embers;
  }

  /** Render Layer 3 & 4: Dark volcanic background, glowing fractures, and spectral dragon wings behind Dragoon. */
  renderBackground(
    surface: PixelSurface,
    palette: CompiledDragoonPalette,
    impact: GroundImpactSimulator,
    time: number,
  ): void {
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const colBuf = surface.color;

    // 1. Dark charcoal-to-volcanic-bronze vertical gradient
    for (let y = 0; y < h; y++) {
      const vy = y / (h || 1);
      const col =
        vy < 0.62
          ? mixU32(palette.darkness, palette.volcanicBg, vy / 0.62)
          : mixU32(palette.volcanicBg, palette.draconicRed, ((vy - 0.62) / 0.38) * 0.62);
      const row = y * w;
      for (let x = 0; x < w; x++) {
        colBuf[row + x] = col;
      }
    }

    // 2. Subtle golden-orange spectral dragon-wing silhouettes unfurled behind the Dragoon
    const minDim = Math.min(w, h);
    const wingPulse = 0.65 + 0.15 * Math.sin(time * 1.8);
    const wingCy = h * 0.54;
    for (const side of [-1, 1] as const) {
      const sx = cx + side * 14;
      const sy = wingCy;
      const wx = cx + side * (minDim * 0.24);
      const wy = wingCy - minDim * 0.22;
      const t1x = cx + side * (minDim * 0.42);
      const t1y = wingCy - minDim * 0.10;
      const t2x = cx + side * (minDim * 0.36);
      const t2y = wingCy + minDim * 0.06;
      const t3x = cx + side * (minDim * 0.25);
      const t3y = wingCy + minDim * 0.14;

      const a = 0.52 * wingPulse;
      drawPixelLine(surface, sx, sy, wx, wy, palette.goldenFlame, a, palette.dragonfire, 0.35 * a);
      drawPixelLine(surface, wx, wy, t1x, t1y, palette.goldenFlame, a, palette.dragonfire, 0.35 * a);
      drawPixelLine(surface, wx, wy, t2x, t2y, palette.dragonfire, a * 0.9, palette.dragonfire, 0.28 * a);
      drawPixelLine(surface, wx, wy, t3x, t3y, palette.emberShadow, a * 0.8, palette.dragonfire, 0.22 * a);
      drawPixelLine(surface, t1x, t1y, t2x, t2y, palette.emberShadow, a * 0.7);
      drawPixelLine(surface, t2x, t2y, t3x, t3y, palette.draconicRed, a * 0.7);
      drawPixelLine(surface, t3x, t3y, sx, sy + 12, palette.draconicRed, a * 0.65);
    }

    // 3. Faint glowing volcanic ground fractures beneath the Dragoon's feet
    impact.renderFractures(surface, palette, 1, 0.65 + 0.12 * Math.sin(time * 2.5));

    // 4. Soft golden-orange rim-light halo behind the Dragoon
    addRadialGlow(surface, cx, h * 0.56, minDim * 0.26, palette.dragonfire, 0.38);
    addRadialGlow(surface, cx, h * 0.58, minDim * 0.14, palette.goldenFlame, 0.32);
  }

  /** Render rising glowing embers & dark volcanic smoke (Phases 1, 6, 7 & post-reveal idle). */
  renderEmbersAndSmoke(
    surface: PixelSurface,
    palette: CompiledDragoonPalette,
    time: number,
    emberOpacity: number,
    smokeOpacity: number,
  ): void {
    const w = this.width;
    const h = this.height;

    // 1. Slow dark volcanic smoke across bottom
    const sMax = clamp(smokeOpacity) * 0.45;
    if (sMax > 0.02) {
      const bandH = Math.floor(h * 0.28);
      const yStart = h - bandH;
      const scroll = time * 14;
      for (let y = yStart; y < h; y += 2) {
        const vf = (y - yStart) / (bandH || 1);
        const vFade = vf * vf;
        for (let x = 0; x < w; x += 2) {
          const n = fbm2D((x + scroll) * 0.02, (y - yStart) * 0.05, this.seed + 411, 2);
          const cloud = clamp(0.45 + n * 0.52);
          const a = cloud * vFade * sMax;
          if (a <= 0.025) continue;
          const col = cloud > 0.7 ? palette.draconicRed : cloud > 0.4 ? palette.volcanicBg : palette.darkness;
          blendPixel(surface, x, y, col, a);
          blendPixel(surface, x + 1, y, col, a);
          blendPixel(surface, x, y + 1, col, a * 0.85);
          blendPixel(surface, x + 1, y + 1, col, a * 0.85);
        }
      }
    }

    // 2. Rising glowing draconic embers
    const eMax = clamp(emberOpacity);
    if (eMax > 0.02) {
      for (let i = 0; i < this.embers.length; i++) {
        const e = this.embers[i];
        const x = ((e.x0 + Math.sin(time * 1.8 + e.phase) * e.sway) % w + w) % w;
        const y = ((e.y0 - e.vy * time) % h + h) % h;
        const col = e.bright ? palette.energyHighlight : palette.dragonfire;
        putPixel(surface, x, y, col, eMax * (e.bright ? 0.92 : 0.72));
        addLight(surface, x, y, palette.dragonfire, (e.bright ? 0.45 : 0.25) * eMax);
      }
    }
  }
}
