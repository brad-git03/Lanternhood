// Fencer Ambient Aura & Grand Moonlit Dueling Salon Backdrop (Phase 7 + post-idle).
// Richly textured aristocratic dark-navy dueling hall: tall arched leaded cathedral
// windows casting volumetric silver moonlight shafts, fluted stone pilasters with
// carved capitals, royal-navy heraldic banners trimmed in champagne gold, perspective
// checkered marble floor with reflections, ornamental dueling seal behind & beneath
// the Fencer, drifting silver/gold motes, and animated rapier reflection glint.

import { clamp, randHash } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
  addLight,
  addRadialGlow,
  blendPixel,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { FencerConfig, FencerPaletteU32 } from './fencerConfig';
import { renderDuelistSeal } from './duelistSeal';

/** Render the richly textured aristocratic dueling hall backdrop (Layers 3 & 5). */
export function renderFencerBackdrop(
  surface: PixelSurface,
  time: number,
  revealAlpha: number,
  cfg: FencerConfig,
  pal: FencerPaletteU32,
): void {
  if (revealAlpha <= 0.01) return;
  const { w, h } = surface;
  const cx = w * 0.5;
  const cy = h * 0.48;
  const floorY = Math.round(h * 0.68);
  const maxD = Math.hypot(w * 0.56, h * 0.56);

  // 1. Textured stone salon wall with arched moonlit leaded windows + checkered marble floor
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const isFloor = y >= floorY;
    for (let x = 0; x < w; x++) {
      const dist = Math.hypot(x - cx, (y - cy) * 1.08) / maxD;
      const g = clamp(1 - dist);
      const bayer = BAYER4[((y & 3) << 2) | (x & 3)];
      const grain = (randHash(cfg.seed + (x >> 1) * 19 + (y >> 1) * 37) - 0.5) * 0.12;

      if (!isFloor) {
        // Three tall arched cathedral windows behind the salon colonnade
        const winCenters = [0.22, 0.50, 0.78];
        let inWindow = false;
        let isMullion = false;
        for (const wc of winCenters) {
          const wx = Math.abs(x - w * wc);
          const winHalfW = w * 0.055;
          const archTopY = h * 0.14;
          const archSpringY = h * 0.28;
          if (wx < winHalfW && y > archTopY && y < floorY - 8) {
            const inArch =
              y >= archSpringY ||
              Math.hypot(wx / winHalfW, (archSpringY - y) / (archSpringY - archTopY)) <= 1;
            if (inArch) {
              inWindow = true;
              if (wx < 1.5 || y % 20 < 2) isMullion = true;
              break;
            }
          }
        }

        if (inWindow) {
          if (isMullion) {
            surface.color[row + x] = pal.dark;
          } else {
            const wy = 1 - y / floorY;
            const col = wy > 0.55 + bayer * 0.15 ? pal.steel : pal.shadow;
            surface.color[row + x] = col;
            addLight(surface, x, y, pal.silver, wy * 0.16 * revealAlpha);
          }
        } else {
          // Chiseled dark-navy stone masonry wall courses
          const mortar = y % 18 === 0 || ((x + ((y / 18) | 0) * 12) % 30 === 0);
          const shade = clamp(g * 0.85 + grain);
          if (mortar) surface.color[row + x] = pal.dark;
          else if (shade > 0.58 + bayer * 0.15) surface.color[row + x] = pal.shadow;
          else if (shade > 0.24 + bayer * 0.15) surface.color[row + x] = pal.navy;
          else surface.color[row + x] = pal.dark;
        }
      } else {
        // Polished perspective checkered marble dueling floor with silver reflections
        const fy = (y - floorY) / Math.max(1, h - floorY);
        const persp = 1 / (0.34 + fy * 1.42);
        const gx = (x - cx) * persp * 0.068;
        const gy = persp * 3.1;
        const tx = Math.floor(gx);
        const ty = Math.floor(gy);
        const grout = Math.abs(gx - Math.round(gx)) < 0.05 || Math.abs(gy - Math.round(gy)) < 0.06;
        const isLightTile = ((tx + ty) & 1) === 0;
        const shade = clamp(g * 0.92 + (isLightTile ? 0.12 : -0.08) + grain);

        if (grout) {
          surface.color[row + x] = mixU32(pal.dark, pal.steel, g * 0.35);
        } else if (shade > 0.72 + bayer * 0.15) {
          surface.color[row + x] = pal.steel;
        } else if (shade > 0.44 + bayer * 0.15) {
          surface.color[row + x] = pal.shadow;
        } else if (shade > 0.22 + bayer * 0.14) {
          surface.color[row + x] = pal.navy;
        } else {
          surface.color[row + x] = pal.dark;
        }
      }
    }
  }

  // 2. Soft volumetric silver moonlight shafts descending from the arched windows
  const rayOrigins = [0.22, 0.50, 0.78];
  for (let ri = 0; ri < rayOrigins.length; ri++) {
    const topX = w * rayOrigins[ri];
    const tilt = (ri - 1) * w * 0.06;
    for (let y = Math.round(h * 0.12); y < h; y += 2) {
      const ny = y / h;
      const rcx = topX + tilt * ny;
      const hw = (14 + ny * 26);
      const vf = clamp(1 - ny * 0.65) * 0.16 * revealAlpha;
      const x0 = Math.max(0, Math.floor(rcx - hw));
      const x1 = Math.min(w - 1, Math.ceil(rcx + hw));
      for (let x = x0; x <= x1; x += 2) {
        const dx = Math.abs(x - rcx) / hw;
        const a = (1 - dx * dx) * vf;
        if (a <= 0.015) continue;
        blendPixel(surface, x, y, pal.silver, a);
        addLight(surface, x, y, pal.blade, a * 0.85);
      }
    }
  }

  // 3. Fluted salon stone pilasters with carved capitals + champagne-gold trimmed banners
  const cols = [0.11, 0.33, 0.67, 0.89];
  for (let ci = 0; ci < cols.length; ci++) {
    const frac = cols[ci];
    const px = Math.round(w * frac);
    const hw = Math.max(5, Math.round(w * 0.022));
    const capH = Math.round(h * 0.07);
    const baseH = Math.round(h * 0.05);
    const dir = frac < 0.5 ? 1 : -1;

    for (let y = 0; y <= floorY + 2; y++) {
      const wNow = y < capH || y > floorY - baseH ? hw + 3 : hw;
      for (let x = px - wNow; x <= px + wNow; x++) {
        if (x < 0 || x >= w) continue;
        const nx = (x - px) / wNow;
        const flute = Math.sin(nx * Math.PI * 3) * 0.18;
        const isOut = Math.abs(x - px) >= wNow - 1;
        const isLit = nx * dir > 0.58;
        const col = isOut ? pal.dark : isLit ? pal.steel : flute > 0.05 ? pal.shadow : pal.navy;
        putPixel(surface, x, y, col, 0.92 * revealAlpha);
      }
    }

    // Royal-navy heraldic dueling banner trimmed in champagne gold on inner pillars
    if (ci === 1 || ci === 2) {
      const bx = px - dir * (hw + 8);
      const bh = Math.round(h * 0.36);
      const bw = Math.max(5, Math.round(w * 0.014));
      for (let y = Math.round(h * 0.14); y < Math.round(h * 0.14) + bh; y++) {
        const ny = (y - h * 0.14) / bh;
        const sway = Math.round(Math.sin(time * 2.2 + ny * 3 + ci) * 1.2);
        const taper = ny > 0.82 ? Math.round((1 - (ny - 0.82) / 0.18) * bw) : bw;
        for (let dx = -taper; dx <= taper; dx++) {
          const isTrim = Math.abs(dx) >= taper - 1 || ny > 0.94;
          putPixel(surface, bx + dx + sway, y, isTrim ? pal.gold : pal.navy, 0.88 * revealAlpha);
        }
      }
    }
  }

  // 4. Faded ornamental dueling seal behind the Fencer
  renderDuelistSeal(surface, cx, h * 0.45, time, 1, cfg, pal, {
    opacity: 0.36 * revealAlpha,
    scaleMul: 1.18,
  });

  // 5. Soft silver-champagne rim backlight behind the Fencer
  addRadialGlow(surface, cx, cy + 4, Math.min(w, h) * 0.32, pal.steel, 0.40 * revealAlpha);
  addRadialGlow(surface, cx, cy, Math.min(w, h) * 0.16, pal.silver, 0.30 * revealAlpha);

  // 6. Flattened ornamental concentric medallion beneath the Fencer's feet (Layer 5)
  renderDuelistSeal(surface, cx, h * 0.69, time, 1, cfg, pal, {
    opacity: 0.78 * revealAlpha,
    scaleMul: 0.92,
    flatAspect: 0.32,
  });
}

/** Render lightweight post-reveal silver/gold sparkle motes, floor mist, and rapier glint. */
export function renderFencerForegroundAura(
  surface: PixelSurface,
  time: number,
  revealAlpha: number,
  cfg: FencerConfig,
  pal: FencerPaletteU32,
): void {
  if (revealAlpha <= 0.02) return;
  const { w, h } = surface;
  const cx = w * 0.5;
  const feetY = h * 0.69;
  const dens = clamp(cfg.ambientDensity, 0.2, 1.8);

  const count = Math.round((cfg.quality === 'low' ? 16 : 32) * dens);
  for (let i = 0; i < count; i++) {
    const sx = randHash(cfg.seed + 7200 + i * 23) * w;
    const baseY = randHash(cfg.seed + 7200 + i * 41) * h;
    const spd = 7 + randHash(cfg.seed + 7200 + i * 67) * 13;
    const y = (baseY - time * spd + h * 4) % h;
    const x = sx + Math.sin(time * 1.4 + i) * 5;
    const tw = 0.45 + 0.55 * Math.sin(time * 4.5 + i * 1.9);
    const col = i % 3 === 0 ? pal.gold : i % 2 === 0 ? pal.blade : pal.silver;
    putPixel(surface, x, y, col, revealAlpha * tw * 0.82);
    if (i % 3 === 0) addLight(surface, x, y, pal.peak, revealAlpha * tw * 0.38);
  }

  // Soft moonlit floor mist
  const mistY = Math.round(h * 0.76);
  const drift = time * 9;
  for (let y = mistY - 8; y < Math.min(h, mistY + 12); y += 2) {
    const dy = Math.abs(y - mistY) / 12;
    for (let x = 0; x < w; x += 2) {
      const n = 0.5 + 0.5 * Math.sin((x + drift) * 0.025 + y * 0.05);
      const a = (1 - dy) * n * 0.22 * revealAlpha * dens;
      if (a <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;
      putPixel(surface, x, y, pal.shadow, 1);
    }
  }

  // Refined animated metallic star glint sweeping along the Fencer's rapier
  const glintCycle = (time * 0.72) % 1;
  const glint = Math.exp(-Math.pow((glintCycle - 0.34) / 0.05, 2)) * revealAlpha;
  if (glint > 0.06) {
    const gx = cx + 26;
    const gy = feetY - 26;
    const arm = 5 + glint * 12;
    drawLine(surface, gx - arm, gy, gx + arm, gy, pal.peak, 1, glint);
    drawLine(surface, gx, gy - arm * 0.75, gx, gy + arm * 0.75, pal.gold, 1, glint);
    addRadialGlow(surface, gx, gy, 16, pal.silver, glint * 0.58);
  }
}
