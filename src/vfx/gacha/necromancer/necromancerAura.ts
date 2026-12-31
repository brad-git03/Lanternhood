// Effect I: Necromancer Manifestation Environment & Ambient Aura (Phase 7 + post-reveal idle).
// Renders the dark ancient ritual chamber, isometric ground necromancy seal under the
// Necromancer's feet, small living ground tendrils, rising spectral souls, emerald rim light,
// and creeping green shadow mist.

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
import type { CompiledNecroPalette } from './necromancerConfig';
import { renderNecromancySeal } from './necromancySeal';

interface AmbientSoulSpec {
  readonly xNorm: number;
  readonly yNorm: number;
  readonly bobAmp: number;
  readonly bobFreq: number;
  readonly phase: number;
  readonly size: 1 | 2;
}

interface AmbientMoteSpec {
  readonly x0: number;
  readonly y0: number;
  readonly vy: number;
  readonly sway: number;
  readonly phase: number;
  readonly bright: boolean;
}

export class NecromancerAuraSystem {
  readonly width: number;
  readonly height: number;
  private readonly souls: readonly AmbientSoulSpec[];
  private readonly motes: readonly AmbientMoteSpec[];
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
    const rng = new SeededRandom(seed ^ 0x73e19c);

    const soulCount = Math.max(4, Math.round(10 * dScale * qScale));
    const souls: AmbientSoulSpec[] = [];
    for (let i = 0; i < soulCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      souls.push({
        xNorm: 0.5 + side * rng.range(0.18, 0.44),
        yNorm: rng.range(0.24, 0.72),
        bobAmp: rng.range(4, 9),
        bobFreq: rng.range(1.0, 2.0),
        phase: rng.range(0, Math.PI * 2),
        size: rng.chance(0.45) ? 2 : 1,
      });
    }
    this.souls = souls;

    const moteCount = Math.max(16, Math.round(52 * dScale * qScale));
    const motes: AmbientMoteSpec[] = [];
    for (let i = 0; i < moteCount; i++) {
      motes.push({
        x0: rng.range(0, width),
        y0: rng.range(0, height),
        vy: rng.range(14, 36),
        sway: rng.range(3, 10),
        phase: rng.range(0, Math.PI * 2),
        bright: rng.chance(0.45),
      });
    }
    this.motes = motes;
  }

  /** Render Layer 3 & 5: Dark ritual chamber + isometric ground ritual + small ground tendrils. */
  renderBackground(
    surface: PixelSurface,
    palette: CompiledNecroPalette,
    time: number,
    ritualSize: number,
    runeIntensity: number,
  ): void {
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const floorY = Math.round(h * 0.70);
    const colBuf = surface.color;
    const lightBuf = surface.light;
    const enR = palette.livingDark & 255;
    const enG = (palette.livingDark >>> 8) & 255;
    const enB = (palette.livingDark >>> 16) & 255;

    // 1. Deep black-to-emerald-shadow chamber atmosphere
    for (let y = 0; y < h; y++) {
      const vy = y / (h || 1);
      const baseCol =
        vy < 0.62
          ? mixU32(palette.absShadow, palette.darkAtmo, vy / 0.62)
          : mixU32(palette.darkAtmo, palette.livingDark, ((vy - 0.62) / 0.38) * 0.65);
      const row = y * w;
      const hazeFade = vy < 0.68 ? Math.sin((vy / 0.68) * Math.PI) * 0.25 : 0;
      for (let x = 0; x < w; x++) {
        colBuf[row + x] = baseCol;
        if (hazeFade > 0.005) {
          const wave = 0.5 + 0.35 * Math.sin(x * 0.02 + time * 0.45) + 0.15 * Math.cos(y * 0.035 - time * 0.3);
          const k = hazeFade * wave;
          const idx = row + x;
          const l = lightBuf[idx];
          const lr = Math.min(255, (l & 255) + enR * k) | 0;
          const lg = Math.min(255, ((l >>> 8) & 255) + enG * k) | 0;
          const lb = Math.min(255, ((l >>> 16) & 255) + enB * k) | 0;
          lightBuf[idx] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
        }
      }
    }

    // 2. Isometric necromancy ritual seal flattened on the floor beneath the Necromancer's feet
    renderNecromancySeal(surface, palette, {
      cx,
      cy: floorY,
      radius: Math.min(w, h) * 0.34 * clamp(ritualSize, 0.6, 1.4),
      construct: 1,
      corePower: 0.45 + 0.12 * Math.sin(time * 2.2),
      pulse: 0,
      opacity: 0.92,
      runeIntensity: runeIntensity * 0.95,
      time: time * 0.65,
      yScale: 0.34,
    });

    // 3. Subtle emerald rim-light halo behind the Necromancer silhouette
    addRadialGlow(surface, cx, h * 0.55, Math.min(w, h) * 0.24, palette.necroEnergy, 0.42);
    addRadialGlow(surface, cx, h * 0.56, Math.min(w, h) * 0.12, palette.spectralGreen, 0.32);

    // 4. Small living ground tendrils rising gently around the ritual perimeter
    const gTendrils = 6;
    const minDim = Math.min(w, h);
    for (let i = 0; i < gTendrils; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const rank = Math.floor(i / 2);
      const rx = cx + side * (minDim * (0.16 + rank * 0.08));
      const ry = floorY + (rank - 1) * 6;
      const hLen = 18 + rank * 7;
      let px = rx;
      let py = ry;
      for (let s = 1; s <= 6; s++) {
        const u = s / 6;
        const sway = Math.sin(time * 2.4 + i * 1.3 - u * 2.5) * (6 * u);
        const nx = rx + sway + side * u * 6;
        const ny = ry - hLen * u;
        drawPixelLine(surface, px, py, nx, ny, palette.absShadow, 0.95);
        drawPixelLine(surface, px + side, py, nx + side, ny, palette.tendrilHi, 0.8, palette.necroEnergy, 0.24);
        px = nx;
        py = ny;
      }
      putPixel(surface, px, py, palette.spectralGreen, 0.85);
    }

    // 5. Floating spectral souls hovering on the flanks
    for (let i = 0; i < this.souls.length; i++) {
      const s = this.souls[i];
      const sx = s.xNorm * w;
      const sy = s.yNorm * h + Math.sin(time * s.bobFreq + s.phase) * s.bobAmp;
      putPixel(surface, sx, sy + 2, palette.necroEnergy, 0.65);
      putPixel(surface, sx, sy + 1, palette.spectralGreen, 0.85);
      drawSparkle(surface, sx, sy, s.size, palette.peakImpact, palette.soulLight, 0.45);
    }
  }

  /** Render Layer 13: Creeping green-black mist along the bottom + rising spectral motes. */
  renderMistAndMotes(
    surface: PixelSurface,
    palette: CompiledNecroPalette,
    time: number,
    opacity: number,
    glowIntensity: number,
  ): void {
    const aMax = clamp(opacity);
    if (aMax <= 0.01) return;
    const w = this.width;
    const h = this.height;
    const glow = clamp(glowIntensity, 0.2, 1.8);

    // Creeping bottom necromantic mist
    const bandH = Math.floor(h * 0.28);
    const yStart = h - bandH;
    const scaleX = 1 / Math.max(32, w * 0.12);
    const scaleY = 1 / Math.max(16, bandH * 0.45);
    const scroll = time * 15;

    for (let y = yStart; y < h; y += 2) {
      const vFrac = (y - yStart) / (bandH || 1);
      const vFade = vFrac * vFrac;
      const ny = (y - yStart) * scaleY;
      for (let x = 0; x < w; x += 2) {
        const n = fbm2D((x + scroll) * scaleX, ny, this.seed + 719, 2);
        const cloud = clamp(0.46 + n * 0.52);
        const a = cloud * vFade * aMax * 0.52;
        if (a <= 0.025) continue;
        const col = cloud > 0.72 ? palette.tendrilHi : cloud > 0.42 ? palette.livingDark : palette.absShadow;
        blendPixel(surface, x, y, col, a);
        blendPixel(surface, x + 1, y, col, a);
        blendPixel(surface, x, y + 1, col, a * 0.9);
        blendPixel(surface, x + 1, y + 1, col, a * 0.9);
      }
    }

    // Rising spectral emerald motes
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const x = ((m.x0 + Math.sin(time * 1.4 + m.phase) * m.sway) % w + w) % w;
      const y = ((m.y0 - m.vy * time) % h + h) % h;
      const col = m.bright ? palette.spectralGreen : palette.tendrilHi;
      putPixel(surface, x, y, col, aMax * (m.bright ? 0.85 : 0.65));
      if (m.bright) {
        addLight(surface, x, y, palette.necroEnergy, 0.34 * aMax * glow);
      }
    }
  }
}
