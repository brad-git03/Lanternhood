// Persistent Puncture System (Phase 4–5).
// Renders refined, detailed circular rapier punctures at the exact endpoints of
// the three precision thrusts: dark needle core, glowing champagne-gold inner ring,
// engraved outer silver filigree circle, rotating 4-point diamond star glint,
// and delicate radial micro-fractures.

import { clamp, easeOutCubic } from '../shared/seededRandom';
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
import { getPrecisionThrustSpecs } from './thrustRenderer';

export interface PuncturePoint {
  index: number;
  x: number;
  y: number;
  activateAt: number;
}

export function getPuncturePoints(w: number, h: number, cfg: FencerConfig): PuncturePoint[] {
  const spd = clamp(cfg.lungeSpeed, 0.5, 2.0);
  return getPrecisionThrustSpecs().map((s) => ({
    index: s.index,
    x: s.endNx * w,
    y: s.endNy * h,
    activateAt: s.startAt + (s.hitAt - s.startAt) / spd,
  }));
}

export function renderPersistentPunctures(
  surface: PixelSurface,
  punctures: readonly PuncturePoint[],
  time: number,
  resonanceGlow: number,
  opacity: number,
  cfg: FencerConfig,
  pal: FencerPaletteU32,
): void {
  if (opacity <= 0.02) return;
  const thirdHit = punctures[2]?.activateAt ?? 2.48;
  const thirdSync = Math.exp(-Math.pow((time - thirdHit) / 0.14, 2));
  const baseR = (Math.min(surface.w, surface.h) / 360) * 7.5 * cfg.punctureRadius;

  for (const pt of punctures) {
    if (cfg.testThrustIndex > 0 && pt.index !== cfg.testThrustIndex) continue;
    const age = time - pt.activateAt;
    if (age < 0) continue;

    const fresh = Math.exp(-age / 0.12);
    const glow = clamp(fresh + thirdSync * 0.65 + resonanceGlow);
    const grow = easeOutCubic(clamp(age / 0.10));
    const r = baseR * grow;

    // 1. Delicate radial silver micro-fracture hairlines around the puncture
    const hairlineA = opacity * (0.45 + glow * 0.45);
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + pt.index * 0.55;
      const len = r * (1.8 + (k % 2) * 0.75);
      drawLine(
        surface,
        pt.x + Math.cos(ang) * r * 0.85,
        pt.y + Math.sin(ang) * r * 0.85,
        pt.x + Math.cos(ang) * len,
        pt.y + Math.sin(ang) * len,
        k % 2 === 0 ? pal.silver : pal.steel,
        1,
        hairlineA,
      );
    }

    // 2. Deep dark needle puncture pit + glowing champagne-gold inner rim
    fillDisc(surface, pt.x, pt.y, r * 0.78, pal.dark, opacity * 0.96);
    fillDisc(surface, pt.x, pt.y, r * 0.36, mixU32(pal.gold, pal.peak, glow), opacity);

    // 3. Double concentric decorative silver & champagne-gold puncture rings
    const ringR = r * (1.18 + glow * 0.32);
    const steps = Math.max(24, Math.ceil(ringR * 4.5));
    const ringCol = mixU32(pal.silver, pal.gold, 0.35 + glow * 0.5);
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const rx = Math.round(pt.x + Math.cos(a) * ringR);
      const ry = Math.round(pt.y + Math.sin(a) * ringR);
      putPixel(surface, rx, ry, ringCol, opacity * (0.78 + glow * 0.22));
      if (glow > 0.08) addLight(surface, rx, ry, pal.peak, glow * 0.52 * opacity);
    }

    // 4. Crisp rotating 4-point diamond star glint seated in the puncture
    const starArm = r * (1.15 + glow * 0.8);
    const spin = time * 1.4 + pt.index;
    const c1 = Math.cos(spin);
    const s1 = Math.sin(spin);
    drawLine(surface, pt.x - c1 * starArm, pt.y - s1 * starArm, pt.x + c1 * starArm, pt.y + s1 * starArm, pal.peak, 1, opacity * (0.55 + glow * 0.45));
    drawLine(surface, pt.x + s1 * starArm, pt.y - c1 * starArm, pt.x - s1 * starArm, pt.y + c1 * starArm, pal.gold, 1, opacity * (0.55 + glow * 0.45));

    addRadialGlow(surface, pt.x, pt.y, r * 2.8, pal.gold, (0.30 + glow * 0.65) * opacity);
  }
}
