// Ninja Ambient Aura & Moonlit Night Backdrop (Phase 7 + post-completion idle).
// Dark midnight-blue nighttime atmosphere with a crisp pixel-art crescent moon,
// distant pine/rooftop silhouettes, drifting ground mist, subtle foot shadow wisps,
// sparse blue-gray dust, and occasional moonlit weapon reflection glint.

import { clamp, randHash } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
  addLight,
  addRadialGlow,
  blendPixel,
  drawLine,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { NinjaConfig, NinjaPaletteU32 } from './ninjaConfig';

/** Render the midnight-blue moonlit backdrop (Layer 3) behind the real Ninja sprite. */
export function renderNinjaBackdrop(
  surface: PixelSurface,
  time: number,
  revealAlpha: number,
  cfg: NinjaConfig,
  pal: NinjaPaletteU32,
): void {
  if (revealAlpha <= 0.01) return;
  const { w, h } = surface;
  const cx = w * 0.5;
  const cy = h * 0.54;

  // 1. Midnight-blue night sky gradient (dark zenith -> deep midnight horizon -> charcoal ground)
  for (let y = 0; y < h; y++) {
    const ny = y / h;
    const row = y * w;
    let base: number;
    if (ny < 0.58) {
      base = mixU32(pal.dark, pal.midnight, ny / 0.58);
    } else if (ny < 0.72) {
      base = mixU32(pal.midnight, pal.shadow, (ny - 0.58) / 0.14);
    } else {
      base = mixU32(pal.shadow, pal.dark, (ny - 0.72) / 0.28);
    }
    for (let x = 0; x < w; x++) {
      surface.color[row + x] = base;
    }
  }

  // 2. Crisp pixel-art crescent moon in upper-left sky + moonlit halo
  const moonX = w * 0.22;
  const moonY = h * 0.20;
  const moonR = Math.min(w, h) * 0.085;
  addRadialGlow(surface, moonX, moonY, moonR * 3.4, pal.phantom, 0.34 * revealAlpha);
  for (let y = Math.max(0, Math.floor(moonY - moonR)); y <= Math.min(h - 1, Math.ceil(moonY + moonR)); y++) {
    for (let x = Math.max(0, Math.floor(moonX - moonR)); x <= Math.min(w - 1, Math.ceil(moonX + moonR)); x++) {
      const d1 = Math.hypot(x - moonX, y - moonY);
      if (d1 > moonR) continue;
      // Offset inner circle carves a clean crescent silhouette
      const d2 = Math.hypot(x - (moonX + moonR * 0.42), y - (moonY - moonR * 0.14));
      if (d2 < moonR * 0.88) continue;
      const col = d1 < moonR * 0.82 ? pal.peak : pal.moonlit;
      putPixel(surface, x, y, col, revealAlpha);
      addLight(surface, x, y, pal.moonlit, 0.35 * revealAlpha);
    }
  }

  // 3. Subtle distant nocturnal pine/pagoda silhouettes along the horizon
  const horizonY = Math.round(h * 0.68);
  for (let x = 0; x < w; x += 2) {
    const ridge =
      Math.sin(x * 0.025 + 1.1) * 14 +
      Math.sin(x * 0.085) * 6 +
      Math.cos(x * 0.19) * 4;
    const topY = Math.max(0, Math.round(horizonY - 12 - Math.max(0, ridge)));
    for (let y = topY; y <= horizonY; y++) {
      putPixel(surface, x, y, pal.dark, 0.85 * revealAlpha);
      if (x + 1 < w) putPixel(surface, x + 1, y, pal.dark, 0.85 * revealAlpha);
    }
  }

  // 4. Subtle moonlit backlight halo behind the Ninja silhouette
  addRadialGlow(surface, cx, cy - 6, Math.min(w, h) * 0.28, pal.phantom, 0.42 * revealAlpha);
  addRadialGlow(surface, cx, cy - 10, Math.min(w, h) * 0.15, pal.steel, 0.32 * revealAlpha);

  // 5. Slowly drifting nocturnal ground mist along feet level
  const mistY = Math.round(h * 0.70);
  const drift = time * 12;
  for (let y = mistY - 12; y <= Math.min(h - 1, mistY + 18); y += 2) {
    const dy = Math.abs(y - mistY) / 18;
    for (let x = 0; x < w; x += 2) {
      const n = 0.5 + 0.5 * Math.sin((x + drift) * 0.028 + y * 0.06);
      const a = (1 - dy) * n * 0.32 * revealAlpha * cfg.ambientDensity;
      if (a <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;
      putPixel(surface, x, y, n > 0.6 ? pal.silhouette : pal.midnight, 1);
    }
  }
}

/** Render lightweight post-reveal foreground ambient effects around the Ninja. */
export function renderNinjaForegroundAura(
  surface: PixelSurface,
  time: number,
  revealAlpha: number,
  cfg: NinjaConfig,
  pal: NinjaPaletteU32,
): void {
  if (revealAlpha <= 0.01) return;
  const { w, h } = surface;
  const cx = w * 0.5;
  const feetY = h * 0.69;
  const dens = clamp(cfg.ambientDensity, 0.2, 1.8);

  // 1. Small shadow wisps curling gently around the Ninja's feet
  const wispCount = cfg.quality === 'low' ? 6 : 12;
  for (let i = 0; i < wispCount; i++) {
    const cycle = (time * 0.65 + i / wispCount) % 1;
    const side = i % 2 === 0 ? -1 : 1;
    const wx = cx + side * (10 + cycle * 26) + Math.sin(cycle * 5 + i) * 5;
    const wy = feetY - cycle * 26;
    const wa = Math.sin(cycle * Math.PI) * 0.42 * revealAlpha * dens;
    fillDisc(surface, wx, wy, 1.8, pal.silhouette, wa);
    blendPixel(surface, wx, wy - 1, pal.steel, wa * 0.6);
  }

  // 2. Sparse drifting blue-gray moonlight particles
  const pCount = Math.round((cfg.quality === 'low' ? 14 : 28) * dens);
  for (let i = 0; i < pCount; i++) {
    const px = (randHash(cfg.seed + 7700 + i * 23) * w + time * 14) % w;
    const py = (randHash(cfg.seed + 7700 + i * 41) * h - time * 9 + h) % h;
    const tw = 0.45 + 0.55 * Math.sin(time * 4 + i * 1.7);
    const col = i % 3 === 0 ? pal.peak : i % 2 === 0 ? pal.moonlit : pal.steel;
    putPixel(surface, px, py, col, revealAlpha * tw * 0.72);
    if (i % 3 === 0) addLight(surface, px, py, pal.moonlit, revealAlpha * tw * 0.32);
  }

  // 3. Occasional subtle moonlit weapon reflection glint
  const glintCycle = (time * 0.7) % 1;
  const glint = Math.exp(-Math.pow((glintCycle - 0.35) / 0.055, 2)) * revealAlpha;
  if (glint > 0.06) {
    const gx = cx + 14;
    const gy = feetY - 28;
    const arm = 4 + glint * 10;
    drawLine(surface, gx - arm, gy, gx + arm, gy, pal.peak, 1, glint);
    drawLine(surface, gx, gy - arm * 0.7, gx, gy + arm * 0.7, pal.moonlit, 1, glint);
    addRadialGlow(surface, gx, gy, 14, pal.moonlit, glint * 0.55);
  }
}
