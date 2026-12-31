// Effect G: Soul Ascension Shockwave (Phase 6 — Soul Ascension).
// The accumulated soul core reaches instability and erupts in a spiritual resurrection
// shockwave: expanding emerald energy rings, localized pale-green flash, erupting spectral
// wisps, dispersing ancient rune fragments, and cold shadow mist (zero fire/orange/red).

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
  drawShockwaveRing,
  drawSparkle,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledNecroPalette } from './necromancerConfig';

interface RuneShardSpec {
  readonly angle: number;
  readonly speed: number;
  readonly rotSpeed: number;
  readonly size: number;
  readonly life: number;
}

export class SoulAscensionEffect {
  readonly width: number;
  readonly height: number;
  private readonly wisps: readonly BurstParticleSpec[];
  private readonly runes: readonly RuneShardSpec[];

  constructor(width: number, height: number, seed: number, quality: VfxQuality) {
    this.width = width;
    this.height = height;
    const qScale = QUALITY_PARTICLE_SCALE[quality];

    this.wisps = generateBurstSpecs(
      Math.max(24, Math.round(92 * qScale)),
      seed ^ 0x3b8c11,
      width * 0.5,
      height * 0.5,
      [75, 290],
      -25, // Spectral wisps drift slightly upward instead of falling like heavy debris!
      [0.45, 1.05],
    );

    const rng = new SeededRandom(seed ^ 0x91e42a);
    const runeCount = Math.max(8, Math.round(20 * qScale));
    const runes: RuneShardSpec[] = [];
    for (let i = 0; i < runeCount; i++) {
      runes.push({
        angle: (i / runeCount) * Math.PI * 2 + rng.range(-0.18, 0.18),
        speed: rng.range(110, 250),
        rotSpeed: rng.sign() * rng.range(2.5, 7.5),
        size: rng.range(3.5, 6.0),
        life: rng.range(0.55, 0.95),
      });
    }
    this.runes = runes;
  }

  /**
   * Render Phase 6 Soul Ascension:
   * - 0.00..0.34: Core charge instability & inward restraint
   * - 0.34..1.00: Spiritual shockwave release, wisps, and rune dispersal
   */
  render(
    surface: PixelSurface,
    palette: CompiledNecroPalette,
    progress: number,
    shockwaveSize: number,
    coreIntensity: number,
    reducedMotion: boolean,
  ): void {
    const p = clamp(progress);
    if (p <= 0.005) return;

    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const minDim = Math.min(this.width, this.height);
    const glow = clamp(coreIntensity, 0.2, 1.8);
    const releaseAt = 0.34;

    if (p < releaseAt) {
      // Charge compression: concentrated soul core flashes brighter & tightens
      const cT = p / releaseAt;
      const r = minDim * (0.14 - 0.05 * cT);
      addRadialGlow(surface, cx, cy, r * 2.8, palette.spectralGreen, (0.55 + 0.65 * cT) * glow);
      addRadialGlow(surface, cx, cy, r * 1.3, palette.peakImpact, (0.45 + 0.7 * cT) * glow);
      drawSparkle(
        surface,
        cx,
        cy,
        Math.round(6 + 10 * cT),
        palette.peakImpact,
        palette.soulLight,
        0.95 * glow,
      );
      return;
    }

    // Release phase (elapsed normalized 0..1 across 0.34..1.00)
    const relT = clamp((p - releaseAt) / (1 - releaseAt));
    const relSec = relT * 0.75;
    const maxR = Math.hypot(cx, cy) * 1.18 * clamp(shockwaveSize, 0.5, 1.6);

    // 1. Primary & secondary expanding emerald spiritual shockwave rings
    const r1 = 14 + (maxR - 14) * easeOutCubic(relT);
    const fade1 = 1 - relT;
    drawShockwaveRing(
      surface,
      cx,
      cy,
      r1,
      6 + 14 * fade1,
      palette.necroEnergy,
      palette.soulLight,
      fade1 * 0.9,
      0.85 * fade1 * glow,
    );

    if (relT > 0.08) {
      const r2T = clamp((relT - 0.08) / 0.92);
      const r2 = 10 + (maxR * 0.78 - 10) * easeOutCubic(r2T);
      const fade2 = 1 - r2T;
      drawShockwaveRing(
        surface,
        cx,
        cy,
        r2,
        4 + 8 * fade2,
        palette.tendrilHi,
        palette.spectralGreen,
        fade2 * 0.72,
        0.55 * fade2 * glow,
      );
    }

    // 2. Brief localized spiritual flash (softened in reducedMotion)
    const flashWin = reducedMotion ? 0.16 : 0.28;
    if (relT < flashWin) {
      const f = 1 - relT / flashWin;
      addRadialGlow(
        surface,
        cx,
        cy,
        minDim * (0.28 + 0.34 * (1 - f)),
        palette.peakImpact,
        (reducedMotion ? 0.45 : 1.05) * f * f * glow,
      );
    }

    // 3. Erupting spectral emerald wisps & scattered shadow energy motes
    const wispCols = [palette.peakImpact, palette.soulLight, palette.spectralGreen, palette.necroEnergy];
    for (let i = 0; i < this.wisps.length; i++) {
      const spec = this.wisps[i];
      const st = evalBurstParticle(spec, relSec);
      if (!st) continue;
      const col = wispCols[spec.colorIndex];
      if (spec.sparkle && st.lifeT < 0.5) {
        drawSparkle(surface, st.x, st.y, spec.size, palette.peakImpact, col, 0.5 * st.alpha * glow);
      } else {
        putPixel(surface, st.x, st.y, col, st.alpha);
        addLight(surface, st.x, st.y, palette.spectralGreen, 0.35 * st.alpha * glow);
      }
    }

    // 4. Ancient glowing rune fragments dispersing outward
    for (let i = 0; i < this.runes.length; i++) {
      const rn = this.runes[i];
      if (relSec > rn.life) continue;
      const u = relSec / rn.life;
      const alpha = 1 - u * u;
      const dist = 16 + rn.speed * relSec * (1 - u * 0.3);
      const rx = cx + Math.cos(rn.angle) * dist;
      const ry = cy + Math.sin(rn.angle) * dist;
      const a = rn.angle + rn.rotSpeed * relSec;
      const s = rn.size;
      const x0 = rx - Math.cos(a) * s;
      const y0 = ry - Math.sin(a) * s;
      const x1 = rx + Math.cos(a) * s;
      const y1 = ry + Math.sin(a) * s;
      drawPixelLine(surface, x0, y0, x1, y1, palette.soulLight, alpha, palette.spectralGreen, 0.5 * alpha * glow);
      drawPixelLine(
        surface,
        rx,
        ry,
        rx - Math.sin(a) * s * 0.65,
        ry + Math.cos(a) * s * 0.65,
        palette.spectralGreen,
        alpha * 0.85,
        palette.necroEnergy,
        0.35 * alpha * glow,
      );
    }
  }
}
