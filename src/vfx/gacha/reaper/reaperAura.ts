// Effect H: Reaper Manifestation Environment & Ambient Aura (Phase 7 + post-reveal idle).
// Renders the dark void realm behind the Reaper, a giant slowly rotating Black Eclipse,
// wandering pale-violet soul motes, rising shadow flames, ground-level shadow mist, and
// subtle purple rim lighting around the character.

import { QUALITY_PARTICLE_SCALE, type VfxQuality } from '../shared/particleSystem';
import { clamp, fbm2D, SeededRandom } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  blendPixel,
  drawPixelLine,
  drawSparkle,
  mixU32,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import { renderBlackEclipse } from './eclipsePortal';
import type { CompiledReaperPalette } from './reaperConfig';

interface SoulWispSpec {
  readonly xNorm: number;
  readonly yNorm: number;
  readonly bobAmp: number;
  readonly bobFreq: number;
  readonly driftFreq: number;
  readonly phase: number;
  readonly size: 1 | 2;
}

interface DarkMoteSpec {
  readonly x0: number;
  readonly y0: number;
  readonly vy: number;
  readonly sway: number;
  readonly phase: number;
  readonly bright: boolean;
}

export class ReaperAuraSystem {
  readonly width: number;
  readonly height: number;
  private readonly souls: readonly SoulWispSpec[];
  private readonly motes: readonly DarkMoteSpec[];
  private readonly seed: number;

  constructor(
    width: number,
    height: number,
    seed: number,
    density: number,
    quality: VfxQuality,
  ) {
    this.width = width;
    this.height = height;
    this.seed = seed;

    const qScale = QUALITY_PARTICLE_SCALE[quality];
    const dScale = clamp(density, 0.2, 2.0);
    const rng = new SeededRandom(seed ^ 0x5c2f44);

    // Wandering souls placed on the flanks so the Reaper's silhouette stays crystal clear
    const soulCount = Math.max(4, Math.round(12 * dScale * qScale));
    const souls: SoulWispSpec[] = [];
    for (let i = 0; i < soulCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      souls.push({
        xNorm: 0.5 + side * rng.range(0.18, 0.44),
        yNorm: rng.range(0.24, 0.72),
        bobAmp: rng.range(4, 10),
        bobFreq: rng.range(0.9, 1.8),
        driftFreq: rng.range(0.4, 0.9),
        phase: rng.range(0, Math.PI * 2),
        size: rng.chance(0.45) ? 2 : 1,
      });
    }
    this.souls = souls;

    const moteCount = Math.max(16, Math.round(56 * dScale * qScale));
    const motes: DarkMoteSpec[] = [];
    for (let i = 0; i < moteCount; i++) {
      motes.push({
        x0: rng.range(0, width),
        y0: rng.range(0, height),
        vy: rng.range(12, 34),
        sway: rng.range(3, 10),
        phase: rng.range(0, Math.PI * 2),
        bright: rng.chance(0.4),
      });
    }
    this.motes = motes;
  }

  /** Render Layer 3: Reaper Manifestation dark realm + giant calm background eclipse. */
  renderBackground(
    surface: PixelSurface,
    palette: CompiledReaperPalette,
    time: number,
    eclipseSize: number,
    coronaIntensity: number,
    showEclipse: boolean,
  ): void {
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.48;
    const colBuf = surface.color;
    const lightBuf = surface.light;
    const energyR = palette.darkSpectral & 255;
    const energyG = (palette.darkSpectral >>> 8) & 255;
    const energyB = (palette.darkSpectral >>> 16) & 255;

    // 1. Pitch-black to deep-void vertical gradient with subtle dimensional mist ribbons
    for (let y = 0; y < h; y++) {
      const vy = y / (h || 1);
      const baseCol =
        vy < 0.62
          ? mixU32(palette.absDark, palette.shadowBg, vy / 0.62)
          : mixU32(palette.shadowBg, palette.deepVoid, (vy - 0.62) / 0.38);
      const row = y * w;
      const bandFade = vy < 0.7 ? Math.sin((vy / 0.7) * Math.PI) * 0.24 : 0;
      for (let x = 0; x < w; x++) {
        colBuf[row + x] = baseCol;
        if (bandFade > 0.005) {
          const wave = 0.5 + 0.35 * Math.sin(x * 0.02 + time * 0.45) + 0.15 * Math.cos(y * 0.04 - time * 0.3);
          const k = bandFade * wave;
          const idx = row + x;
          const l = lightBuf[idx];
          const lr = Math.min(255, (l & 255) + energyR * k) | 0;
          const lg = Math.min(255, ((l >>> 8) & 255) + energyG * k) | 0;
          const lb = Math.min(255, ((l >>> 16) & 255) + energyB * k) | 0;
          lightBuf[idx] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
        }
      }
    }

    // 2. Giant calm Black Eclipse hanging behind the Reaper
    if (showEclipse) {
      const bgEclipseR = Math.min(w, h) * 0.25 * clamp(eclipseSize, 0.5, 1.5);
      renderBlackEclipse(surface, palette, {
        cx,
        cy: cy - h * 0.04,
        radius: bgEclipseR,
        coronaIntensity: coronaIntensity * 0.85,
        pulse: 0.08 * Math.sin(time * 1.8),
        time: time * 0.55,
        opacity: 0.92,
        seed: this.seed + 77,
        showRings: true,
      });
    }

    // 3. Dark spectral altar ring beneath the Reaper's feet
    const floorY = Math.round(h * 0.72);
    const rx = Math.round(Math.min(w, h) * 0.25);
    const ry = Math.round(rx * 0.24);
    const steps = 44;
    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * Math.PI * 2 + time * 0.15;
      const a1 = ((i + 1) / steps) * Math.PI * 2 + time * 0.15;
      drawPixelLine(
        surface,
        cx + Math.cos(a0) * rx,
        floorY + Math.sin(a0) * ry,
        cx + Math.cos(a1) * rx,
        floorY + Math.sin(a1) * ry,
        palette.reaperEnergy,
        0.65,
        palette.dimEdge,
        0.24,
      );
    }

    // 4. Subtle purple rim-light halo behind the Reaper
    addRadialGlow(surface, cx, h * 0.56, Math.min(w, h) * 0.22, palette.dimEdge, 0.36);

    // 5. Small wandering souls floating on the flanks
    for (let i = 0; i < this.souls.length; i++) {
      const s = this.souls[i];
      const sx = s.xNorm * w + Math.sin(time * s.driftFreq + s.phase) * 8;
      const sy = s.yNorm * h + Math.sin(time * s.bobFreq + s.phase) * s.bobAmp;
      // Soft wispy tail beneath each wandering soul
      putPixel(surface, sx, sy + 2, palette.darkSpectral, 0.55);
      putPixel(surface, sx, sy + 1, palette.reaperEnergy, 0.78);
      drawSparkle(surface, sx, sy, s.size, palette.peakImpact, palette.dimEdge, 0.42);
    }
  }

  /** Render Layer 11 foreground ground-level shadow mist & rising dark energy motes. */
  renderForegroundMist(
    surface: PixelSurface,
    palette: CompiledReaperPalette,
    time: number,
    opacity: number,
    glowIntensity: number,
  ): void {
    const aMax = clamp(opacity);
    if (aMax <= 0.01) return;
    const w = this.width;
    const h = this.height;
    const glow = clamp(glowIntensity, 0.2, 1.8);

    // Ground-level swirling shadow mist
    const bandH = Math.floor(h * 0.28);
    const yStart = h - bandH;
    const scaleX = 1 / Math.max(32, w * 0.12);
    const scaleY = 1 / Math.max(16, bandH * 0.45);
    const scroll = time * 16;

    for (let y = yStart; y < h; y += 2) {
      const vFrac = (y - yStart) / (bandH || 1);
      const vFade = vFrac * vFrac;
      const ny = (y - yStart) * scaleY;
      for (let x = 0; x < w; x += 2) {
        const n = fbm2D((x + scroll) * scaleX, ny, this.seed + 613, 2);
        const cloud = clamp(0.48 + n * 0.55);
        const a = cloud * vFade * aMax * 0.55;
        if (a <= 0.025) continue;
        const col = cloud > 0.72 ? palette.darkSpectral : cloud > 0.42 ? palette.deepVoid : palette.absDark;
        blendPixel(surface, x, y, col, a);
        blendPixel(surface, x + 1, y, col, a);
        blendPixel(surface, x, y + 1, col, a * 0.9);
        blendPixel(surface, x + 1, y + 1, col, a * 0.9);
      }
    }

    // Rising ambient dark & violet energy motes
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const x = ((m.x0 + Math.sin(time * 1.5 + m.phase) * m.sway) % w + w) % w;
      const y = ((m.y0 - m.vy * time) % h + h) % h;
      const col = m.bright ? palette.dimEdge : palette.darkSpectral;
      putPixel(surface, x, y, col, aMax * (m.bright ? 0.85 : 0.65));
      if (m.bright) {
        addLight(surface, x, y, palette.reaperEnergy, 0.32 * aMax * glow);
      }
    }
  }
}
