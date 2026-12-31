// Effect G: Dragonfall Ground Impact Simulator (Phase 6 — Dragonfall Cataclysm).
// Synchronized at the exact spear landing coordinates (impactX, impactY):
//   - Brief localized golden-white impact flash
//   - Elliptical ground-plane shockwave rings (golden inner, orange flame mid, dark outer smoke)
//   - Radiating angular volcanic ground fractures
//   - Scorched debris chunks & blazing ember eruption

import {
  evalBurstParticle,
  generateBurstSpecs,
  QUALITY_PARTICLE_SCALE,
  type BurstParticleSpec,
  type VfxQuality,
} from '../shared/particleSystem';
import { clamp, easeOutCubic, SeededRandom } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  drawPixelLine,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledDragoonPalette } from './dragoonConfig';

interface FractureRay {
  readonly pts: readonly [number, number][];
}

export class GroundImpactSimulator {
  readonly width: number;
  readonly height: number;
  readonly impactX: number;
  readonly impactY: number;
  private readonly fractures: readonly FractureRay[];
  private readonly debris: readonly BurstParticleSpec[];

  constructor(
    width: number,
    height: number,
    impactX: number,
    impactY: number,
    seed: number,
    fractureDensity: number,
    quality: VfxQuality,
  ) {
    this.width = width;
    this.height = height;
    this.impactX = impactX;
    this.impactY = impactY;

    const rng = new SeededRandom(seed ^ 0xc47e13);
    const qScale = QUALITY_PARTICLE_SCALE[quality];

    // Precompute jagged angular ground fractures projected onto the flattened isometric ground plane
    const rayCount = Math.max(6, Math.round(12 * clamp(fractureDensity, 0.4, 1.8)));
    const maxRx = Math.min(width, height) * 0.62;
    const maxRy = maxRx * 0.34;
    const fractures: FractureRay[] = [];

    for (let i = 0; i < rayCount; i++) {
      const baseA = (i / rayCount) * Math.PI * 2 + rng.range(-0.18, 0.18);
      const segs = 5;
      const pts: [number, number][] = [[impactX, impactY]];
      let curA = baseA;
      for (let s = 1; s <= segs; s++) {
        const u = s / segs;
        curA += rng.range(-0.22, 0.22);
        const px = impactX + Math.cos(curA) * maxRx * u * rng.range(0.82, 1.08);
        const py = impactY + Math.sin(curA) * maxRy * u * rng.range(0.82, 1.08);
        pts.push([px, py]);
      }
      fractures.push({ pts });
    }
    this.fractures = fractures;

    // Scorched rock debris & ember chunks thrown violently upward/outward
    this.debris = generateBurstSpecs(
      Math.max(24, Math.round(88 * qScale)),
      seed ^ 0x5f92a1,
      impactX,
      impactY,
      [95, 310],
      340,
      [0.45, 0.95],
    );
  }

  /** Draw an elliptical ground-plane shockwave ring centered on (impactX, impactY). */
  private drawEllipticalRing(
    s: PixelSurface,
    rx: number,
    ry: number,
    thickness: number,
    color: number,
    alpha: number,
    lightColor: number,
    lightK: number,
  ): void {
    if (rx < 3 || alpha <= 0.02) return;
    const steps = Math.max(36, Math.round(rx * 2.2));
    for (let t = 0; t < thickness; t++) {
      const rxt = Math.max(1, rx - t * 1.1);
      const ryt = Math.max(1, ry - t * 0.4);
      const a = alpha * (1 - t / (thickness + 1));
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const x = Math.round(this.impactX + Math.cos(ang) * rxt);
        const y = Math.round(this.impactY + Math.sin(ang) * ryt);
        putPixel(s, x, y, color, a);
        if (lightK > 0) addLight(s, x, y, lightColor, lightK * a);
      }
    }
  }

  /** Render glowing ground fractures (also reused faintly in Phase 7 background!). */
  renderFractures(
    surface: PixelSurface,
    palette: CompiledDragoonPalette,
    progress: number,
    glowIntensity: number,
  ): void {
    const p = clamp(progress);
    const glow = clamp(glowIntensity, 0.1, 1.8);
    if (p <= 0.01) return;

    for (let i = 0; i < this.fractures.length; i++) {
      const pts = this.fractures[i].pts;
      const total = pts.length - 1;
      const exact = p * total;
      const full = Math.floor(exact);
      const frac = exact - full;

      for (let s = 0; s <= full && s < total; s++) {
        const [ax, ay] = pts[s];
        const [bx, by] = pts[s + 1];
        const ex = s === full ? ax + (bx - ax) * frac : bx;
        const ey = s === full ? ay + (by - ay) * frac : by;

        drawPixelLine(surface, ax, ay + 1, ex, ey + 1, palette.darkness, 0.9);
        drawPixelLine(
          surface,
          ax,
          ay,
          ex,
          ey,
          s < 2 ? palette.goldenFlame : palette.dragonfire,
          0.95,
          palette.dragonfire,
          (s < 2 ? 0.65 : 0.38) * glow,
        );
      }
    }
  }

  render(
    surface: PixelSurface,
    palette: CompiledDragoonPalette,
    progress: number,
    shockwaveScale: number,
    impactStrength: number,
    reducedMotion: boolean,
  ): void {
    const p = clamp(progress);
    if (p <= 0.005) return;

    const str = clamp(impactStrength, 0.3, 1.8);
    const maxRx = Math.min(this.width, this.height) * 0.78 * clamp(shockwaveScale, 0.5, 1.6);
    const maxRy = maxRx * 0.34;

    // 1. Radiating glowing ground fractures
    this.renderFractures(surface, palette, clamp(p * 2.8), str * (1 - p * 0.35));

    // 2. Three layered elliptical ground shockwave rings:
    //    Dark outer smoke ring -> thick orange flame ring -> bright golden inner energy ring
    const ringT = easeOutCubic(clamp(p / 0.72));
    const ringFade = clamp(1 - p / 0.78);
    if (ringFade > 0.02) {
      this.drawEllipticalRing(
        surface,
        14 + maxRx * 1.12 * ringT,
        5 + maxRy * 1.12 * ringT,
        5,
        palette.volcanicBg,
        ringFade * 0.85,
        0,
        0,
      );
      this.drawEllipticalRing(
        surface,
        12 + maxRx * ringT,
        4 + maxRy * ringT,
        6,
        palette.dragonfire,
        ringFade * 0.95,
        palette.dragonfire,
        0.55 * str,
      );
      this.drawEllipticalRing(
        surface,
        10 + maxRx * 0.76 * ringT,
        3 + maxRy * 0.76 * ringT,
        4,
        palette.energyHighlight,
        ringFade,
        palette.goldenFlame,
        0.78 * str,
      );
    }

    // 3. Scorched debris chunks & embers thrown outward from the impact point
    const elapsedSec = p * 0.9;
    const cols = [palette.peakImpact, palette.goldenFlame, palette.dragonfire, palette.darkness];
    for (let i = 0; i < this.debris.length; i++) {
      const spec = this.debris[i];
      const st = evalBurstParticle(spec, elapsedSec);
      if (!st) continue;
      const col = cols[spec.colorIndex];
      putPixel(surface, st.x, st.y, col, st.alpha);
      if (spec.size > 1) {
        putPixel(surface, st.x + 1, st.y, palette.emberShadow, st.alpha * 0.85);
        putPixel(surface, st.x, st.y + 1, palette.darkness, st.alpha * 0.85);
      }
      if (spec.colorIndex < 3) {
        addLight(surface, st.x, st.y, palette.dragonfire, 0.42 * st.alpha * str);
      }
    }

    // 4. Brief localized golden-white impact flash right at (impactX, impactY)
    const flashWin = reducedMotion ? 0.14 : 0.24;
    if (p < flashWin) {
      const f = 1 - p / flashWin;
      addRadialGlow(
        surface,
        this.impactX,
        this.impactY,
        Math.min(this.width, this.height) * (0.28 + 0.35 * (1 - f)),
        palette.peakImpact,
        (reducedMotion ? 0.48 : 1.15) * f * f * str,
      );
    }
  }
}
