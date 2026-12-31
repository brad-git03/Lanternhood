// Rapier Thrust Renderer (Phase 4 & Phase 5).
// Renders razor-thin straight piercing blade trails with sonic needle-piercing air
// rings perpendicular to the thrust axis, concentrated star-flash tips, and fine
// champagne-gold & silver spark showers (NO broad crescent slashes).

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
import type { FencerConfig, FencerPaletteU32 } from './fencerConfig';

export interface RapierThrustSpec {
  index: number;
  startAt: number;
  hitAt: number;
  startNx: number;
  startNy: number;
  endNx: number;
  endNy: number;
  accent: 'silver' | 'gold' | 'peak';
}

export function getPrecisionThrustSpecs(): RapierThrustSpec[] {
  return [
    { index: 1, startAt: 1.80, hitAt: 1.88, startNx: 0.04, startNy: 0.30, endNx: 0.34, endNy: 0.30, accent: 'silver' },
    { index: 2, startAt: 2.10, hitAt: 2.18, startNx: 0.96, startNy: 0.44, endNx: 0.68, endNy: 0.44, accent: 'gold' },
    { index: 3, startAt: 2.40, hitAt: 2.48, startNx: 0.48, startNy: 0.96, endNx: 0.48, endNy: 0.70, accent: 'peak' },
  ];
}

/** Draw a slender elliptical sonic air-piercing ring perpendicular to the thrust vector. */
function drawPiercingSonicRing(
  surface: PixelSurface,
  cx: number,
  cy: number,
  dirAng: number,
  rx: number,
  ry: number,
  color: number,
  alpha: number,
): void {
  if (ry < 2 || alpha <= 0.03) return;
  const cos = Math.cos(dirAng);
  const sin = Math.sin(dirAng);
  const steps = Math.max(20, Math.ceil(ry * 4.5));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const lx = Math.cos(a) * rx;
    const ly = Math.sin(a) * ry;
    const sx = cx + lx * cos - ly * sin;
    const sy = cy + lx * sin + ly * cos;
    putPixel(surface, sx, sy, color, alpha);
    addLight(surface, sx, sy, color, alpha * 0.45);
  }
}

export function renderSingleRapierThrust(
  surface: PixelSurface,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  age: number,
  travelDur: number,
  accent: 'silver' | 'gold' | 'peak',
  cfg: FencerConfig,
  pal: FencerPaletteU32,
  seed: number,
): void {
  const trailLife = 0.32 * clamp(cfg.thrustTrailLength, 0.5, 2.0);
  if (age < 0 || age > travelDur + trailLife) return;

  const u = easeOutCubic(clamp(age / Math.max(0.03, travelDur)));
  const postAge = Math.max(0, age - travelDur);
  const fade = postAge <= 0 ? 1 : clamp(1 - postAge / trailLife);
  if (fade <= 0.02) return;

  const dirAng = Math.atan2(y1 - y0, x1 - x0);
  const perpX = -Math.sin(dirAng);
  const perpY = Math.cos(dirAng);

  const hx = x0 + (x1 - x0) * u;
  const hy = y0 + (y1 - y0) * u;
  const tailU = postAge > 0 ? clamp((postAge / trailLife) * 0.82) : clamp(u - 0.68 * cfg.thrustTrailLength);
  const tx = x0 + (x1 - x0) * tailU;
  const ty = y0 + (y1 - y0) * tailU;

  const outerCol = accent === 'gold' ? pal.gold : pal.steel;
  const coreCol = accent === 'peak' ? pal.peak : pal.blade;

  // 1. Delicate parallel slipstream air threads flanking the needle blade
  const slipA = fade * 0.52;
  drawLine(surface, tx + perpX * 4, ty + perpY * 4, hx + perpX * 1.5, hy + perpY * 1.5, pal.steel, 1, slipA);
  drawLine(surface, tx - perpX * 4, ty - perpY * 4, hx - perpX * 1.5, hy - perpY * 1.5, pal.steel, 1, slipA);

  // 2. Razor-thin outer metallic whisper + bright 1px needle core
  drawLine(surface, tx, ty, hx, hy, outerCol, 2, fade * 0.72);
  drawLine(surface, tx, ty, hx, hy, coreCol, 1, fade);
  addLight(surface, hx, hy, pal.peak, fade * 0.8);

  // 3. Two crisp sonic piercing air rings expanding perpendicular to the blade path
  for (let rIdx = 0; rIdx < 2; rIdx++) {
    const frac = 0.42 + rIdx * 0.34;
    if (u < frac) continue;
    const ringAge = Math.max(0, age - travelDur * frac);
    const rk = clamp(1 - ringAge / 0.22);
    if (rk <= 0.04) continue;
    const rx = 2.5 + (1 - rk) * 3.5;
    const ry = 6 + (1 - rk) * (12 + rIdx * 5);
    const rcx = x0 + (x1 - x0) * frac;
    const rcy = y0 + (y1 - y0) * frac;
    drawPiercingSonicRing(surface, rcx, rcy, dirAng, rx, ry, rIdx === 0 ? pal.silver : pal.gold, rk * 0.78);
  }

  // 4. Concentrated diamond star flash right at contact
  if (age >= travelDur * 0.75 && postAge < 0.16) {
    const fk = clamp(1 - postAge / 0.16);
    const arm = 9 + fk * 18;
    drawLine(surface, x1 - arm, y1, x1 + arm, y1, pal.peak, 1, fk);
    drawLine(surface, x1, y1 - arm * 0.75, x1, y1 + arm * 0.75, accent === 'gold' ? pal.gold : pal.blade, 1, fk);
    drawLine(surface, x1 - arm * 0.45, y1 - arm * 0.45, x1 + arm * 0.45, y1 + arm * 0.45, pal.silver, 1, fk * 0.75);
    drawLine(surface, x1 - arm * 0.45, y1 + arm * 0.45, x1 + arm * 0.45, y1 - arm * 0.45, pal.silver, 1, fk * 0.75);
    fillDisc(surface, x1, y1, 2.8 * fk, pal.peak, fk);
    addRadialGlow(surface, x1, y1, 22, accent === 'gold' ? pal.gold : pal.silver, fk * 0.82);
  }

  // 5. Fine directional metallic sparks & diamond shimmer flecks
  if (postAge >= 0 && postAge < 0.32) {
    const sk = 1 - postAge / 0.32;
    const count = cfg.quality === 'low' ? 6 : 14;
    for (let i = 0; i < count; i++) {
      const ang = randHash(seed + i * 29) * Math.PI * 2;
      const spd = 28 + randHash(seed + i * 53) * 68;
      const sx = x1 + Math.cos(ang) * spd * postAge;
      const sy = y1 + Math.sin(ang) * spd * postAge;
      const c = i % 3 === 0 ? pal.gold : mixU32(pal.silver, pal.peak, sk);
      putPixel(surface, sx, sy, c, sk);
      addLight(surface, sx, sy, pal.blade, sk * 0.5);
    }
  }
}

export function renderPrecisionThrusts(
  surface: PixelSurface,
  time: number,
  cfg: FencerConfig,
  pal: FencerPaletteU32,
): void {
  const { w, h } = surface;
  const specs = getPrecisionThrustSpecs();
  const spd = clamp(cfg.lungeSpeed, 0.5, 2.0);

  for (const s of specs) {
    if (cfg.testThrustIndex > 0 && s.index !== cfg.testThrustIndex) continue;
    const dur = (s.hitAt - s.startAt) / spd;
    renderSingleRapierThrust(
      surface,
      s.startNx * w,
      s.startNy * h,
      s.endNx * w,
      s.endNy * h,
      time - s.startAt,
      dur,
      s.accent,
      cfg,
      pal,
      cfg.seed + s.index * 613,
    );
  }
}
