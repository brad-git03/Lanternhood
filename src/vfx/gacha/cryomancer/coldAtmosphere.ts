// Cold Atmosphere System (Phases 1–7 + post-reveal ambient idle).
// Provides falling snow (with time-frozen drift for Absolute Zero), horizontal cold mist,
// dark frozen reveal environment, floating ice crystals, and orbiting Cryomancer aura crystals.

import { QUALITY_PARTICLE_SCALE, type VfxQuality } from '../shared/particleSystem';
import { clamp, fbm2D, randHash, SeededRandom } from '../shared/seededRandom';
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
import type { CompiledCryoPalette } from './cryomancerConfig';

interface SnowFlakeSpec {
  readonly x0: number;
  readonly y0: number;
  readonly vx: number;
  readonly vy: number;
  readonly swayAmp: number;
  readonly swayFreq: number;
  readonly phase: number;
  readonly size: 1 | 2;
  readonly layer: 'back' | 'front';
  readonly bright: boolean;
}

interface FloatingCrystalSpec {
  readonly xNorm: number;
  readonly yNorm: number;
  readonly bobAmp: number;
  readonly bobFreq: number;
  readonly phase: number;
  readonly size: number;
}

export class ColdAtmosphereSystem {
  readonly width: number;
  readonly height: number;
  private readonly snow: readonly SnowFlakeSpec[];
  private readonly crystals: readonly FloatingCrystalSpec[];
  private readonly seed: number;

  constructor(width: number, height: number, seed: number, density: number, quality: VfxQuality) {
    this.width = width;
    this.height = height;
    this.seed = seed;

    const qScale = QUALITY_PARTICLE_SCALE[quality];
    const snowCount = Math.max(18, Math.round(95 * clamp(density, 0.2, 2.0) * qScale));
    const rng = new SeededRandom(seed ^ 0x1c4e9b);

    const snow: SnowFlakeSpec[] = [];
    for (let i = 0; i < snowCount; i++) {
      const isFront = rng.chance(0.32);
      snow.push({
        x0: rng.range(0, width),
        y0: rng.range(0, height),
        vx: rng.range(-14, -4) * (isFront ? 1.3 : 0.8),
        vy: rng.range(16, 36) * (isFront ? 1.35 : 0.85),
        swayAmp: rng.range(3, 11),
        swayFreq: rng.range(1.2, 2.8),
        phase: rng.range(0, Math.PI * 2),
        size: isFront && rng.chance(0.5) ? 2 : 1,
        layer: isFront ? 'front' : 'back',
        bright: isFront || rng.chance(0.4),
      });
    }
    this.snow = snow;

    const crystalCount = Math.max(5, Math.round(14 * qScale));
    const crystals: FloatingCrystalSpec[] = [];
    for (let i = 0; i < crystalCount; i++) {
      // Keep central character silhouette clear: place floating crystals on left/right flanks
      const side = i % 2 === 0 ? -1 : 1;
      const xNorm = 0.5 + side * rng.range(0.18, 0.45);
      const yNorm = rng.range(0.18, 0.78);
      crystals.push({
        xNorm,
        yNorm,
        bobAmp: rng.range(3, 8),
        bobFreq: rng.range(0.9, 1.8),
        phase: rng.range(0, Math.PI * 2),
        size: rng.range(2.5, 5.0),
      });
    }
    this.crystals = crystals;
  }

  /** Render background or foreground falling snow using an effective drift clock (which halts in Phase 4). */
  renderSnow(
    surface: PixelSurface,
    palette: CompiledCryoPalette,
    layer: 'back' | 'front',
    driftTime: number,
    opacity: number,
    glowIntensity: number,
  ): void {
    const a = clamp(opacity);
    if (a <= 0.01) return;
    const w = this.width;
    const h = this.height;
    const glow = clamp(glowIntensity, 0, 1.8);

    for (let i = 0; i < this.snow.length; i++) {
      const f = this.snow[i];
      if (f.layer !== layer) continue;
      const rawX = f.x0 + f.vx * driftTime + Math.sin(driftTime * f.swayFreq + f.phase) * f.swayAmp;
      const rawY = f.y0 + f.vy * driftTime;
      const x = ((rawX % w) + w) % w;
      const y = ((rawY % h) + h) % h;
      const col = f.bright ? palette.frostWhite : palette.crystalLight;
      putPixel(surface, x, y, col, a * (f.bright ? 0.92 : 0.68));
      if (f.size === 2) {
        putPixel(surface, x + 1, y, palette.crystalLight, a * 0.65);
        putPixel(surface, x, y + 1, palette.glowCyan, a * 0.55);
      }
      if (f.bright && glow > 0.1) {
        addLight(surface, x, y, palette.glowCyan, 0.25 * a * glow);
      }
    }
  }

  /** Render horizontal moving cold mist across the bottom portion of the viewport. */
  renderColdMist(
    surface: PixelSurface,
    palette: CompiledCryoPalette,
    driftTime: number,
    opacity: number,
    heightFraction = 0.34,
    expandBoost = 0,
  ): void {
    const alphaMax = clamp(opacity) * 0.52;
    if (alphaMax <= 0.008) return;
    const w = this.width;
    const h = this.height;
    const bandH = Math.floor(h * clamp(heightFraction + expandBoost * 0.18, 0.15, 0.65));
    const yStart = h - bandH;
    const scaleX = 1 / Math.max(36, w * 0.13);
    const scaleY = 1 / Math.max(18, bandH * 0.45);
    const scrollA = driftTime * 18;
    const scrollB = driftTime * 31;

    // Step by 2px for fast, authentic pixel-art mist bands
    for (let y = yStart; y < h; y += 2) {
      const vFrac = (y - yStart) / (bandH || 1); // 0 top of mist, 1 bottom
      const vFade = vFrac * vFrac;
      const ny = (y - yStart) * scaleY;
      for (let x = 0; x < w; x += 2) {
        const n1 = fbm2D((x + scrollA) * scaleX, ny, this.seed + 501, 2);
        const n2 = fbm2D((x - scrollB) * scaleX * 1.4, ny * 1.2, this.seed + 809, 2);
        const cloud = clamp(0.45 + n1 * 0.45 + n2 * 0.25);
        const a = cloud * vFade * alphaMax;
        if (a <= 0.025) continue;
        const col = cloud > 0.72 ? palette.crystalLight : cloud > 0.46 ? palette.glowCyan : palette.midIce;
        blendPixel(surface, x, y, col, a);
        blendPixel(surface, x + 1, y, col, a);
        blendPixel(surface, x, y + 1, col, a * 0.9);
        blendPixel(surface, x + 1, y + 1, col, a * 0.9);
      }
    }
  }

  /** Render Layer 4: Dark frozen reveal environment behind the Cryomancer (Phases 4–7). */
  renderRevealEnvironment(
    surface: PixelSurface,
    palette: CompiledCryoPalette,
    time: number,
    glowIntensity: number,
  ): void {
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.52;
    const colBuf = surface.color;
    const glow = clamp(glowIntensity, 0, 1.8);

    // 1. Deep navy-to-black vertical atmospheric gradient with smooth subtle cold aurora glow
    const lightBuf = surface.light;
    const midR = palette.midIce & 255;
    const midG = (palette.midIce >>> 8) & 255;
    const midB = (palette.midIce >>> 16) & 255;

    for (let y = 0; y < h; y++) {
      const vy = y / (h || 1);
      const baseCol =
        vy < 0.64
          ? mixU32(palette.deepDark, palette.bgNavy, vy / 0.64)
          : mixU32(palette.bgNavy, palette.darkIce, ((vy - 0.64) / 0.36) * 0.55);
      const row = y * w;
      const auroraFade = vy < 0.55 ? Math.sin((vy / 0.55) * Math.PI) * 0.18 * glow : 0;
      for (let x = 0; x < w; x++) {
        colBuf[row + x] = baseCol;
        if (auroraFade > 0.005) {
          const wave =
            0.5 +
            0.3 * Math.sin(x * 0.018 + time * 0.55) +
            0.2 * Math.sin(x * 0.043 - time * 0.35 + y * 0.012);
          const k = auroraFade * wave;
          const idx = row + x;
          const d = lightBuf[idx];
          const lr = Math.min(255, (d & 255) + midR * k) | 0;
          const lg = Math.min(255, ((d >>> 8) & 255) + midG * k) | 0;
          const lb = Math.min(255, ((d >>> 16) & 255) + midB * k) | 0;
          lightBuf[idx] = (255 << 24) | (lb << 16) | (lg << 8) | lr;
        }
      }
    }

    // 2. Subtle blue atmospheric spotlight behind Cryomancer
    const spotR = Math.min(w, h) * 0.52;
    addRadialGlow(surface, cx, cy - h * 0.04, spotR, palette.midIce, 0.38 * glow);
    addRadialGlow(surface, cx, cy + h * 0.14, Math.min(w, h) * 0.28, palette.glowCyan, 0.32 * glow);

    // 3. Frozen sanctuary floor pedestal ring under Cryomancer's feet
    const floorY = Math.round(h * 0.69);
    const rx = Math.round(Math.min(w, h) * 0.26);
    const ry = Math.round(rx * 0.26);
    const steps = 48;
    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * Math.PI * 2;
      const a1 = ((i + 1) / steps) * Math.PI * 2;
      drawPixelLine(
        surface,
        cx + Math.cos(a0) * rx,
        floorY + Math.sin(a0) * ry,
        cx + Math.cos(a1) * rx,
        floorY + Math.sin(a1) * ry,
        palette.glowCyan,
        0.72,
        palette.glowCyan,
        0.28 * glow,
      );
      drawPixelLine(
        surface,
        cx + Math.cos(a0) * rx * 0.65,
        floorY + Math.sin(a0) * ry * 0.65,
        cx + Math.cos(a1) * rx * 0.65,
        floorY + Math.sin(a1) * ry * 0.65,
        palette.crystalLight,
        0.52,
        palette.crystalLight,
        0.2 * glow,
      );
    }

    // 4. Floating ambient ice crystals on the left/right flanks
    for (let i = 0; i < this.crystals.length; i++) {
      const cr = this.crystals[i];
      const x = cr.xNorm * w;
      const y = cr.yNorm * h + Math.sin(time * cr.bobFreq + cr.phase) * cr.bobAmp;
      const s = cr.size;
      // Elongated vertical diamond shard
      drawPixelLine(surface, x, y - s, x + s * 0.45, y, palette.crystalLight, 0.9, palette.glowCyan, 0.25 * glow);
      drawPixelLine(surface, x + s * 0.45, y, x, y + s, palette.midIce, 0.9);
      drawPixelLine(surface, x, y + s, x - s * 0.45, y, palette.darkIce, 0.9);
      drawPixelLine(surface, x - s * 0.45, y, x, y - s, palette.frostWhite, 0.95, palette.crystalLight, 0.35 * glow);
      putPixel(surface, x, y, palette.glowCyan, 0.85);
    }
  }

  /** Render subtle magical aura + orbiting ice crystals around the centered Cryomancer (Phase 7). */
  renderCharacterAura(
    surface: PixelSurface,
    palette: CompiledCryoPalette,
    cx: number,
    cy: number,
    radius: number,
    time: number,
    layer: 'back' | 'front',
    intensity: number,
    glowIntensity: number,
  ): void {
    const k = clamp(intensity);
    if (k <= 0.01) return;
    const glow = clamp(glowIntensity, 0, 1.8) * k;

    if (layer === 'back') {
      // Subtle cyan rim-light halo behind the Cryomancer silhouette
      addRadialGlow(surface, cx, cy - radius * 0.12, radius * 0.95, palette.glowCyan, 0.42 * glow);
      addRadialGlow(surface, cx, cy - radius * 0.12, radius * 0.46, palette.crystalLight, 0.35 * glow);
    }

    // 5 orbiting crystalline prisms around the character (split back/front by sin(angle))
    const orbitCount = 5;
    const orbitRx = radius * 0.92;
    const orbitRy = radius * 0.30;
    for (let i = 0; i < orbitCount; i++) {
      const a = time * 1.15 + (i / orbitCount) * Math.PI * 2;
      const inFront = Math.sin(a) >= 0;
      if ((layer === 'front') !== inFront) continue;

      const ox = cx + Math.cos(a) * orbitRx;
      const oy = cy - radius * 0.15 + Math.sin(a) * orbitRy + Math.sin(time * 2.4 + i) * 3;
      const sz = inFront ? 3.5 : 2.5;
      const cRim = inFront ? palette.frostWhite : palette.crystalLight;

      drawPixelLine(surface, ox, oy - sz, ox + sz * 0.5, oy, cRim, k, palette.glowCyan, 0.35 * glow);
      drawPixelLine(surface, ox + sz * 0.5, oy, ox, oy + sz, palette.glowCyan, k);
      drawPixelLine(surface, ox, oy + sz, ox - sz * 0.5, oy, palette.midIce, k);
      drawPixelLine(surface, ox - sz * 0.5, oy, ox, oy - sz, palette.peakWhite, k, palette.crystalLight, 0.45 * glow);

      if (inFront && randHash(i, Math.floor(time * 6)) > 0.72) {
        drawSparkle(surface, ox, oy - sz, 2, palette.peakWhite, palette.crystalLight, 0.4 * glow);
      }
    }
  }
}
