// Crusader Ambient Aura & Ancient Sanctuary Backdrop (Phase 6 + post-completion idle).
// Richly textured dark-bronze cathedral hall with fluted stone pillars, carved capitals,
// warm flickering candlelight sconces, cobbled sanctuary floor tiles, faded sacred crest,
// elliptical ground blessing circle, floating golden motes, and metallic armor glint.

import { clamp, randHash } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { CrusaderConfig, CrusaderPaletteU32 } from './crusaderConfig';
import { renderSacredCrest } from './sacredCrest';

/** Render the richly textured ancient cathedral sanctuary backdrop (Layer 3 + Layer 5). */
export function renderCrusaderBackdrop(
  surface: PixelSurface,
  time: number,
  revealAlpha: number,
  cfg: CrusaderConfig,
  pal: CrusaderPaletteU32,
): void {
  if (revealAlpha <= 0.01) return;
  const { w, h } = surface;
  const cx = w * 0.5;
  const cy = h * 0.50;
  const floorY = Math.round(h * 0.68);
  const maxD = Math.hypot(w * 0.56, h * 0.56);

  // 1. Textured stone sanctuary wall & perspective-tiled floor
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const isFloor = y >= floorY;
    for (let x = 0; x < w; x++) {
      const dist = Math.hypot(x - cx, (y - cy) * 1.08) / maxD;
      const glow = clamp(1 - dist);
      const bayer = BAYER4[((y & 3) << 2) | (x & 3)];
      const grain = (randHash(cfg.seed + (x >> 1) * 19 + (y >> 1) * 41) - 0.5) * 0.14;

      if (!isFloor) {
        // Distant cathedral stone wall courses
        const wallMortar = y % 18 === 0 || ((x + ((y / 18) | 0) * 12) % 28 === 0);
        const shade = clamp(glow * 0.85 + grain);
        if (wallMortar) {
          surface.color[row + x] = pal.dark;
        } else if (shade > 0.62 + bayer * 0.16) {
          surface.color[row + x] = pal.bronze;
        } else if (shade > 0.30 + bayer * 0.16) {
          surface.color[row + x] = pal.stone;
        } else {
          surface.color[row + x] = pal.dark;
        }
      } else {
        // Perspective sanctuary stone floor tiles catching warm golden reflection
        const fy = (y - floorY) / Math.max(1, h - floorY);
        const persp = 1 / (0.35 + fy * 1.4);
        const tx = Math.floor((x - cx) * persp * 0.065);
        const ty = Math.floor(persp * 3.2);
        const tileEdge =
          Math.abs(((x - cx) * persp * 0.065) - Math.round((x - cx) * persp * 0.065)) < 0.06 ||
          Math.abs((persp * 3.2) - Math.round(persp * 3.2)) < 0.08;
        const checker = ((tx + ty) & 1) === 0 ? 0.08 : -0.06;
        const shade = clamp(glow * 0.92 + checker + grain);

        if (tileEdge) {
          surface.color[row + x] = pal.dark;
        } else if (shade > 0.68 + bayer * 0.15) {
          surface.color[row + x] = pal.gold;
        } else if (shade > 0.42 + bayer * 0.15) {
          surface.color[row + x] = pal.bronze;
        } else if (shade > 0.22 + bayer * 0.14) {
          surface.color[row + x] = pal.stone;
        } else {
          surface.color[row + x] = pal.dark;
        }
      }
    }
  }

  // 2. Fluted ancient cathedral stone pillars with carved capitals & flickering sconces
  const colPositions = [0.11, 0.26, 0.74, 0.89];
  for (let ci = 0; ci < colPositions.length; ci++) {
    const frac = colPositions[ci];
    const px = Math.round(w * frac);
    const halfW = Math.max(6, Math.round(w * 0.025));
    const capH = Math.round(h * 0.07);
    const baseH = Math.round(h * 0.05);
    const dirToCenter = frac < 0.5 ? 1 : -1;

    for (let y = 0; y <= floorY + 2; y++) {
      const isCap = y < capH;
      const isBase = y > floorY - baseH;
      const hw = isCap || isBase ? halfW + 3 : halfW;

      for (let x = px - hw; x <= px + hw; x++) {
        if (x < 0 || x >= w) continue;
        const nx = (x - px) / hw;
        const flute = Math.sin(nx * Math.PI * 3) * 0.18;
        const rimLit = nx * dirToCenter > 0.62;
        const isOutline = Math.abs(x - px) >= hw - 1;

        let col: number;
        if (isOutline) col = pal.dark;
        else if (rimLit) col = mixU32(pal.bronze, pal.metal, 0.48);
        else if (flute > 0.06) col = pal.bronze;
        else col = pal.stone;

        putPixel(surface, x, y, col, 0.92 * revealAlpha);
      }
    }

    // Warm flickering sanctuary candle sconce on inner two pillars
    if (ci === 1 || ci === 2) {
      const sx = px + dirToCenter * (halfW + 3);
      const sy = Math.round(h * 0.42);
      const flick = 0.82 + 0.18 * Math.sin(time * 12 + ci * 3);
      putPixel(surface, sx, sy, pal.peak, revealAlpha);
      putPixel(surface, sx, sy - 1, pal.divine, revealAlpha);
      addRadialGlow(surface, sx, sy, 22, pal.divine, 0.55 * flick * revealAlpha);
    }
  }

  // 3. Faded ceremonial Sacred Crest behind the Crusader
  renderSacredCrest(surface, cx, h * 0.45, 1, cfg, pal, {
    opacity: 0.36 * revealAlpha,
    scaleMul: 1.15,
  });

  // 4. Warm golden backlight halo behind the Crusader silhouette
  addRadialGlow(surface, cx, cy - 2, Math.min(w, h) * 0.34, pal.gold, 0.46 * revealAlpha * cfg.divineGlow);
  addRadialGlow(surface, cx, cy - 8, Math.min(w, h) * 0.17, pal.divine, 0.38 * revealAlpha * cfg.divineGlow);

  // 5. Elliptical golden ground blessing circle beneath the Crusader's feet (Layer 5)
  const feetY = Math.round(h * 0.69);
  const rx = Math.min(w, h) * 0.27;
  const ry = rx * 0.30;
  const steps = 72;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2 + time * 0.24;
    const gx = Math.round(cx + Math.cos(a) * rx);
    const gy = Math.round(feetY + Math.sin(a) * ry);
    putPixel(surface, gx, gy, pal.divine, 0.78 * revealAlpha);
    addLight(surface, gx, gy, pal.radiant, 0.42 * revealAlpha * cfg.divineGlow);
    if (i % 9 === 0) {
      const ix = Math.round(cx + Math.cos(a) * rx * 0.64);
      const iy = Math.round(feetY + Math.sin(a) * ry * 0.64);
      drawLine(surface, ix, iy, gx, gy, pal.metal, 1, 0.62 * revealAlpha);
    }
  }
}

/** Render lightweight post-reveal foreground sacred particles, mist, and armor glint. */
export function renderCrusaderForegroundAura(
  surface: PixelSurface,
  time: number,
  revealAlpha: number,
  cfg: CrusaderConfig,
  pal: CrusaderPaletteU32,
): void {
  if (revealAlpha <= 0.01) return;
  const { w, h } = surface;
  const cx = w * 0.5;
  const feetY = h * 0.69;
  const dens = clamp(cfg.ambientDensity, 0.2, 1.8);

  const count = Math.round((cfg.quality === 'low' ? 16 : 32) * dens);
  for (let i = 0; i < count; i++) {
    const sx = randHash(cfg.seed + 8800 + i * 23) * w;
    const baseY = randHash(cfg.seed + 8800 + i * 41) * h;
    const spd = 8 + randHash(cfg.seed + 8800 + i * 67) * 14;
    const y = (baseY - time * spd + h * 4) % h;
    const x = sx + Math.sin(time * 1.4 + i) * 5;
    const tw = 0.45 + 0.55 * Math.sin(time * 4 + i * 1.9);
    const col = i % 3 === 0 ? pal.peak : i % 2 === 0 ? pal.divine : pal.metal;
    putPixel(surface, x, y, col, revealAlpha * tw * 0.8);
    if (i % 2 === 0) addLight(surface, x, y, pal.divine, revealAlpha * tw * 0.35 * cfg.divineGlow);
  }

  const mistY = Math.round(h * 0.76);
  const drift = time * 10;
  for (let y = mistY - 10; y < Math.min(h, mistY + 14); y += 2) {
    const dy = Math.abs(y - mistY) / 14;
    for (let x = 0; x < w; x += 2) {
      const n = 0.5 + 0.5 * Math.sin((x + drift) * 0.025 + y * 0.05);
      const a = (1 - dy) * n * 0.22 * revealAlpha * dens;
      if (a <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;
      putPixel(surface, x, y, pal.bronze, 1);
    }
  }

  const glintCycle = (time * 0.65) % 1;
  const glint = Math.exp(-Math.pow((glintCycle - 0.36) / 0.055, 2)) * revealAlpha;
  if (glint > 0.06) {
    const gx = cx - 10;
    const gy = feetY - 26;
    const arm = 4 + glint * 10;
    drawLine(surface, gx - arm, gy, gx + arm, gy, pal.peak, 1, glint);
    drawLine(surface, gx, gy - arm * 0.75, gx, gy + arm * 0.75, pal.radiant, 1, glint);
    addRadialGlow(surface, gx, gy, 15, pal.divine, glint * 0.55 * cfg.divineGlow);
  }
}
