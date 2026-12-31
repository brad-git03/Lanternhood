// Living Woodland Sanctuary & Druid Manifestation Aura (Phase 6–7).
// Renders the warm enchanted forest clearing behind and around the revealed Druid:
// sunlit emerald sky mist, mossy forest floor with grass & mushrooms, volumetric
// golden sun shafts, an isometric nature-magic leaf/vine seal beneath the Druid's
// feet, and gently drifting fireflies, pollen, and fluttering forest motes.

import { clamp, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { DruidConfig, DruidPaletteU32 } from './druidConfig';

/** Renders the enchanted woodland sanctuary backdrop (behind the persistent Worldtree & Druid). */
export function renderDruidSanctuaryBackdrop(
  surface: PixelSurface,
  time: number,
  revealT: number,
  cfg: DruidConfig,
  pal: DruidPaletteU32,
): void {
  if (revealT <= 0.01) return;
  const { w, h } = surface;
  const cx = w * 0.5;
  const horizonY = Math.round(h * 0.66);
  const sunMul = clamp(cfg.sunlightIntensity, 0.3, 1.8);

  // 1. Enchanted forest canopy sky gradient & mossy woodland ground
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    if (y < horizonY) {
      const ny = y / Math.max(1, horizonY);
      const col = mixU32(pal.dark, pal.shadow, easeOutCubic(ny) * 0.85);
      for (let x = 0; x < w; x++) {
        surface.color[rowOff + x] = col;
      }
    } else {
      const gy = (y - horizonY) / Math.max(1, h - horizonY);
      const col = mixU32(pal.shadow, pal.dark, gy * 0.55);
      for (let x = 0; x < w; x++) {
        surface.color[rowOff + x] = col;
      }
    }
  }

  // 2. Distant misty woodland tree silhouettes along the horizon for atmospheric depth
  const bgTrees = 12;
  for (let i = 0; i < bgTrees; i++) {
    const tx = (i / (bgTrees - 1)) * w + (randHash(cfg.seed + 901 + i * 19) - 0.5) * 28;
    const tw = 8 + randHash(cfg.seed + 901 + i * 31) * 14;
    const th = h * (0.28 + randHash(cfg.seed + 901 + i * 43) * 0.24);
    const col = mixU32(pal.dark, pal.shadow, 0.45);
    drawLine(surface, tx, horizonY + 8, tx, horizonY - th, col, Math.round(tw), 0.72 * revealT);
  }

  // 3. Warm golden sunlight glow filtering through the upper Worldtree canopy
  addRadialGlow(surface, cx, h * 0.24, Math.min(w, h) * 0.62, pal.sunlight, 0.26 * revealT * sunMul);
  addRadialGlow(surface, cx, h * 0.68, Math.min(w, h) * 0.42, pal.nature, 0.22 * revealT * sunMul);

  // 4. Soft diagonal sunbeams illuminating the clearing
  for (let i = 0; i < 4; i++) {
    const off = (i - 1.5) * (w * 0.14);
    const x0 = cx + off - 28;
    const x1 = cx + off + 24;
    const beamA = (0.08 + (i === 1 || i === 2 ? 0.06 : 0)) * revealT * sunMul;
    for (let dx = -4; dx <= 4; dx++) {
      const f = 1 - Math.abs(dx) / 5;
      drawLine(surface, x0 + dx * 2, 0, x1 + dx * 3, h * 0.88, pal.sunlight, 2, beamA * f);
    }
  }

  // 5. Mossy sanctuary clearing tufts & tiny glowing forest mushrooms along the floor
  const tuftCount = 28;
  for (let i = 0; i < tuftCount; i++) {
    const gx = randHash(cfg.seed + 951 + i * 23) * w;
    const gy = horizonY + 4 + randHash(cfg.seed + 951 + i * 41) * (h - horizonY - 12);
    const sway = Math.sin(time * 2.2 + i) * 1.5;
    drawLine(surface, gx, gy, gx + sway, gy - 5, i % 2 === 0 ? pal.forest : pal.foliage, 1, 0.85 * revealT);
    if (i % 7 === 0) {
      // Tiny glowing woodland mushroom cap
      fillDisc(surface, gx + 4, gy - 2, 2.2, pal.highlight, 0.9 * revealT);
      putPixel(surface, gx + 4, gy, pal.bark, 0.9 * revealT);
      addLight(surface, gx + 4, gy - 2, pal.nature, 0.35 * revealT);
    }
  }
}

/** Renders the isometric nature-magic seal & warm ground aura beneath the revealed Druid. */
export function renderDruidGroundSeal(
  surface: PixelSurface,
  cx: number,
  footY: number,
  time: number,
  revealT: number,
  cfg: DruidConfig,
  pal: DruidPaletteU32,
): void {
  if (revealT <= 0.02) return;
  const minDim = Math.min(surface.w, surface.h);
  const s = minDim / 360;
  const rx = 68 * s * easeOutCubic(revealT);
  const ry = rx * 0.34;
  const rot = cfg.reducedMotion ? 0 : time * 0.45;

  // Soft warm emerald-gold sanctuary glow on the mossy floor
  addRadialGlow(surface, cx, footY, rx * 1.4, pal.nature, 0.46 * revealT);
  addRadialGlow(surface, cx, footY, rx * 0.75, pal.sunlight, 0.34 * revealT);

  // Outer & inner isometric rings (2px crisp golden-green runes)
  const steps = 64;
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * Math.PI * 2 + rot;
    const a1 = ((i + 1) / steps) * Math.PI * 2 + rot;
    const x0 = cx + Math.cos(a0) * rx;
    const y0 = footY + Math.sin(a0) * ry;
    const x1 = cx + Math.cos(a1) * rx;
    const y1 = footY + Math.sin(a1) * ry;
    drawLine(surface, x0, y0, x1, y1, pal.nature, 2, 0.92 * revealT);
    addLight(surface, x0, y0, pal.sunlight, 0.55 * revealT);

    const ix0 = cx + Math.cos(a0) * rx * 0.68;
    const iy0 = footY + Math.sin(a0) * ry * 0.68;
    const ix1 = cx + Math.cos(a1) * rx * 0.68;
    const iy1 = footY + Math.sin(a1) * ry * 0.68;
    drawLine(surface, ix0, iy0, ix1, iy1, pal.highlight, 1, 0.85 * revealT);
  }

  // 6 organic sunlit leaf-rune nodes orbiting the nature seal + inner hexagram chords
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + rot;
    const lx = cx + Math.cos(a) * rx * 0.84;
    const ly = footY + Math.sin(a) * ry * 0.84;
    fillDisc(surface, lx, ly, 2.4 * s, pal.sunlight, 0.96 * revealT);
    addLight(surface, lx, ly, pal.sunlight, 0.7 * revealT);

    const aNext = ((k + 2) / 6) * Math.PI * 2 + rot;
    const nx = cx + Math.cos(aNext) * rx * 0.68;
    const ny = footY + Math.sin(aNext) * ry * 0.68;
    drawLine(surface, cx + Math.cos(a) * rx * 0.68, footY + Math.sin(a) * ry * 0.68, nx, ny, pal.nature, 1, 0.55 * revealT);
  }
}

/** Renders drifting golden fireflies, pollen, and forest motes across the scene. */
export function renderDruidFireflies(
  surface: PixelSurface,
  time: number,
  intensity: number,
  cfg: DruidConfig,
  pal: DruidPaletteU32,
  attractTo?: { x: number; y: number; pull: number },
): void {
  if (intensity <= 0.02) return;
  const { w, h } = surface;
  const qualMul = cfg.quality === 'low' ? 0.55 : cfg.quality === 'medium' ? 0.8 : 1;
  const count = Math.max(6, Math.round(cfg.fireflyCount * qualMul));

  for (let i = 0; i < count; i++) {
    const bx = randHash(cfg.seed + 313 + i * 29) * w;
    const by = randHash(cfg.seed + 313 + i * 53) * h;
    const ph = randHash(cfg.seed + 313 + i * 71) * Math.PI * 2;
    const spd = 0.65 + randHash(cfg.seed + 313 + i * 89) * 0.85;

    let fx = bx + Math.sin(time * spd + ph) * 18;
    let fy = by + Math.cos(time * spd * 0.85 + ph) * 14 - time * 5 * (i % 2 === 0 ? 1 : 0.4);
    fy = ((fy % h) + h) % h;

    if (attractTo && attractTo.pull > 0) {
      fx += (attractTo.x - fx) * attractTo.pull * 0.35;
      fy += (attractTo.y - fy) * attractTo.pull * 0.35;
    }

    const pulse = 0.45 + 0.55 * Math.sin(time * 3.6 + ph);
    const a = pulse * intensity;
    const col = i % 3 === 0 ? pal.sunlight : pal.highlight;
    putPixel(surface, fx, fy, col, a);
    addLight(surface, fx, fy, pal.sunlight, a * 0.72);
    if (i % 4 === 0) {
      addRadialGlow(surface, fx, fy, 6, pal.nature, a * 0.35);
    }
  }
}
