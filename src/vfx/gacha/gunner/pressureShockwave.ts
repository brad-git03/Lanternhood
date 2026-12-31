// Pressure Shockwave (Phase 5 — Ballistic Breakthrough, 3.10s–3.80s).
// Compact ballistic pressure rings, radial dust/spark streaks, and a brief localized
// golden-white impact flash. Intentionally non-fiery to stay distinct from Dragoon.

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
import type { GunnerConfig, GunnerPaletteU32 } from './gunnerConfig';

function drawPressureRing(
  surface: PixelSurface,
  cx: number,
  cy: number,
  radius: number,
  thickness: number,
  color: number,
  lightColor: number,
  alpha: number,
  lightStrength: number,
): void {
  if (radius < 2 || alpha <= 0.01) return;
  const steps = Math.max(48, Math.ceil(radius * 5.2));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    for (let t = 0; t < thickness; t++) {
      const r = radius - t;
      if (r <= 1) continue;
      const x = Math.round(cx + cos * r);
      const y = Math.round(cy + sin * r);
      putPixel(surface, x, y, color, alpha * (1 - t / (thickness + 1)));
      if (lightStrength > 0.02 && t === 0) {
        addLight(surface, x, y, lightColor, lightStrength);
      }
    }
  }
}

export function renderPressureShockwave(
  surface: PixelSurface,
  elapsed: number, // seconds since 3.10s impact
  cx: number,
  cy: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
): void {
  if (elapsed < 0 || elapsed > 0.72) return;
  const maxR = Math.hypot(surface.w, surface.h) * 0.56 * cfg.ruptureSize;

  // 1. Brief localized golden-white ballistic flash (respects reducedMotion)
  const flashDur = cfg.reducedMotion ? 0.14 : 0.16;
  if (elapsed < flashDur) {
    const fk = 1 - elapsed / flashDur;
    const f2 = fk * fk * (cfg.reducedMotion ? 0.55 : 1);
    fillDisc(surface, cx, cy, (14 + (1 - fk) * 26) * cfg.ruptureSize, pal.peak, f2 * 0.92);
    addRadialGlow(surface, cx, cy, 78 * cfg.ruptureSize, pal.energy, f2 * 0.88);
  }

  // 2. Primary crisp pressure ring (white-gold outer edge, steel compression band)
  const p1 = easeOutCubic(clamp(elapsed / 0.42));
  const a1 = clamp(1 - elapsed / 0.46);
  drawPressureRing(
    surface,
    cx,
    cy,
    8 + p1 * maxR,
    Math.max(2, Math.round(4 * a1)),
    mixU32(pal.energy, pal.peak, a1),
    pal.muzzle,
    a1 * 0.92,
    a1 * 0.65,
  );

  // 3. Secondary trailing gunmetal/bronze acoustic ring
  if (elapsed > 0.04) {
    const p2 = easeOutCubic(clamp((elapsed - 0.04) / 0.52));
    const a2 = clamp(1 - (elapsed - 0.04) / 0.56);
    drawPressureRing(
      surface,
      cx,
      cy,
      6 + p2 * maxR * 0.82,
      Math.max(1, Math.round(3 * a2)),
      mixU32(pal.steel, pal.brass, a2 * 0.7),
      pal.brass,
      a2 * 0.68,
      a2 * 0.32,
    );
  }

  // 4. Radial ballistic wind/spark speed streaks
  const streakCount = cfg.quality === 'low' ? 14 : 28;
  const streakA = clamp(1 - elapsed / 0.34);
  if (streakA > 0.02) {
    for (let i = 0; i < streakCount; i++) {
      const ang = (i / streakCount) * Math.PI * 2 + (randHash(cfg.seed + 9100 + i * 19) - 0.5) * 0.14;
      const r0 = 14 + p1 * maxR * (0.25 + randHash(cfg.seed + 9100 + i * 31) * 0.45);
      const r1 = r0 + (18 + randHash(cfg.seed + 9100 + i * 47) * 32) * streakA;
      const col = i % 2 === 0 ? pal.peak : pal.energy;
      drawLine(
        surface,
        cx + Math.cos(ang) * r0,
        cy + Math.sin(ang) * r0,
        cx + Math.cos(ang) * r1,
        cy + Math.sin(ang) * r1,
        col,
        1,
        streakA * 0.85,
      );
      addLight(surface, cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1, pal.muzzle, streakA * 0.45);
    }
  }
}
