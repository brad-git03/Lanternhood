// Effect I: Samurai Manifestation Background & Ambient Aura (Phase 7 + post-reveal idle).
// Grounded dark-fantasy nocturnal landscape: large crimson moon with drifting clouds,
// distant dark mountain & pine silhouettes, ground mist, subtle red moonlight rim lighting,
// and occasional katana metallic glint.

import { clamp, fbm2D } from '../shared/seededRandom';
import {
  addRadialGlow,
  blendPixel,
  drawPixelLine,
  drawSparkle,
  mixU32,
  type PixelSurface,
} from '../shared/screenEffects';
import { renderCrimsonMoon } from './crimsonMoon';
import type { CompiledSamuraiPalette } from './samuraiConfig';

export class SamuraiAuraSystem {
  readonly width: number;
  readonly height: number;
  private readonly seed: number;

  constructor(width: number, height: number, seed: number) {
    this.width = width;
    this.height = height;
    this.seed = seed;
  }

  /** Render Layer 3: Crimson Moon nocturnal mountain silhouette background. */
  renderBackground(
    surface: PixelSurface,
    palette: CompiledSamuraiPalette,
    time: number,
    moonSize: number,
    mistDensity: number,
    showMoon: boolean,
    showClouds: boolean,
  ): void {
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const colBuf = surface.color;

    // 1. Deep charcoal-to-crimson night sky gradient
    for (let y = 0; y < h; y++) {
      const vy = y / (h || 1);
      const col =
        vy < 0.6
          ? mixU32(palette.darkness, palette.darkAtmo, vy / 0.6)
          : mixU32(palette.darkAtmo, palette.deepCrimson, ((vy - 0.6) / 0.4) * 0.55);
      const row = y * w;
      for (let x = 0; x < w; x++) {
        colBuf[row + x] = col;
      }
    }

    // 2. Large grounded Crimson Moon behind the Samurai
    if (showMoon) {
      const moonR = Math.min(w, h) * 0.30 * clamp(moonSize, 0.5, 1.5);
      renderCrimsonMoon(surface, palette, {
        cx,
        cy: h * 0.44,
        radius: moonR,
        opacity: 1,
        brightBoost: 0.08,
        cloudTime: time * 0.65,
        mistDensity,
        seed: this.seed,
        showClouds,
      });
    }

    // 3. Distant dark mountain ridge silhouettes flanking the moon
    const horizonY = Math.round(h * 0.72);
    for (let x = 0; x < w; x++) {
      const nx = x / (w || 1);
      // Lower valley in center so the Samurai stands clearly framed against the moon!
      const valleyDip = Math.exp(-Math.pow((nx - 0.5) / 0.24, 2)) * h * 0.14;
      const ridge1 =
        horizonY -
        h * 0.16 +
        valleyDip +
        Math.sin(nx * 9.5 + 0.8) * h * 0.05 +
        fbm2D(x * 0.018, 1.5, this.seed + 19, 2) * h * 0.06;
      const yStart = Math.max(0, Math.round(ridge1));
      for (let y = yStart; y < h; y++) {
        colBuf[y * w + x] = y < yStart + 2 ? palette.deepCrimson : palette.darkness;
      }
    }

    // 4. Subtle crimson moonlight ground rim beneath the Samurai's feet
    const floorY = Math.round(h * 0.74);
    drawPixelLine(
      surface,
      cx - w * 0.18,
      floorY,
      cx + w * 0.18,
      floorY,
      palette.crimsonMoon,
      0.7,
      palette.katanaEnergy,
      0.28,
    );
    addRadialGlow(surface, cx, h * 0.58, Math.min(w, h) * 0.24, palette.crimsonMoon, 0.34);
  }

  /** Render Layer 12: Subtle ground mist + occasional calm katana metallic glint. */
  renderForegroundMistAndGlint(
    surface: PixelSurface,
    palette: CompiledSamuraiPalette,
    time: number,
    mistDensity: number,
    showGlint: boolean,
  ): void {
    const w = this.width;
    const h = this.height;
    const aMax = clamp(mistDensity) * 0.42;

    if (aMax > 0.02) {
      const bandH = Math.floor(h * 0.25);
      const yStart = h - bandH;
      const scroll = time * 14;
      for (let y = yStart; y < h; y += 2) {
        const vf = (y - yStart) / (bandH || 1);
        const vFade = vf * vf;
        for (let x = 0; x < w; x += 2) {
          const n = fbm2D((x + scroll) * 0.02, (y - yStart) * 0.05, this.seed + 307, 2);
          const cloud = clamp(0.45 + n * 0.55);
          const a = cloud * vFade * aMax;
          if (a <= 0.025) continue;
          const col = cloud > 0.72 ? palette.deepCrimson : palette.darkAtmo;
          blendPixel(surface, x, y, col, a);
          blendPixel(surface, x + 1, y, col, a);
          blendPixel(surface, x, y + 1, col, a * 0.85);
          blendPixel(surface, x + 1, y + 1, col, a * 0.85);
        }
      }
    }

    // Brief, calm metallic glint along the Samurai's katana during Phase 7
    if (showGlint) {
      const cycle = (time * 0.55) % 1;
      if (cycle > 0.15 && cycle < 0.42) {
        const k = Math.sin(((cycle - 0.15) / 0.27) * Math.PI);
        const gx = Math.round(w * 0.5 + 14);
        const gy = Math.round(h * 0.62);
        drawSparkle(surface, gx, gy, Math.round(3 + 4 * k), palette.peakEdge, palette.bladeReflect, 0.65 * k);
      }
    }
  }
}
