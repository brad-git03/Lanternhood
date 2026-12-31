// Rapier Manifestation System (Phase 2 — The Gentle Salute, 0.60s–1.30s).
// Renders a richly textured dark-fantasy pixel-art rapier (1px dark forged outline,
// beveled diamond steel-and-silver blade, recessed champagne-gold fuller, baroque
// swept-hilt basket guard with filigree arcs & wire-wrapped grip, salute motion
// flourish ribbon, traveling metallic sheen, and faceted tip glint).

import { clamp, easeInOutCubic, easeOutCubic } from '../shared/seededRandom';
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

export function renderRapierManifestation(
  surface: PixelSurface,
  phaseT: number,
  fadeOut: number,
  cfg: FencerConfig,
  pal: FencerPaletteU32,
): void {
  if (phaseT <= 0.01 || fadeOut <= 0.01) return;
  const { w, h } = surface;
  const minDim = Math.min(w, h);
  const s = (minDim / 360) * 1.10 * cfg.rapierScale;
  const spd = clamp(cfg.rapierSpeed, 0.5, 2.0);
  const bt = clamp(phaseT * spd);

  // Formal fencing salute rotation: sweeps gracefully from -0.86 rad up to -0.36 rad
  const saluteT = easeInOutCubic(clamp((phaseT - 0.30) / 0.54));
  const angle = -0.86 + saluteT * 0.50;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const cx = w * 0.41;
  const cy = h * 0.59 - saluteT * 10 * s;

  const bladeLen = 178 * s;
  const extendT = easeOutCubic(clamp((bt - 0.12) / 0.50));
  const curLen = bladeLen * extendT;

  // Dual traveling silver sheen reflections along the slender blade
  const sheenT = clamp((phaseT - 0.36) / 0.48);
  const sheenPos = sheenT > 0 && sheenT < 1 ? sheenT * bladeLen : -999;
  const sheen2Pos = sheenT > 0.18 && sheenT < 1 ? (sheenT - 0.18) * bladeLen : -999;
  const alpha = clamp(bt * 3.5) * fadeOut;

  const toScreen = (lx: number, ly: number) => ({
    x: cx + lx * cos - ly * sin,
    y: cy + lx * sin + ly * cos,
  });

  // 0. Graceful silver-champagne air-flourish arc trailing the salute rotation!
  if (saluteT > 0.04 && saluteT < 0.96 && curLen > bladeLen * 0.5) {
    const arcAlpha = Math.sin(saluteT * Math.PI) * 0.58 * fadeOut;
    const trailSteps = 18;
    const tipR = curLen * 0.94;
    for (let i = 0; i < trailSteps; i++) {
      const f0 = i / trailSteps;
      const f1 = (i + 1) / trailSteps;
      const a0 = angle - (1 - f0) * 0.42;
      const a1 = angle - (1 - f1) * 0.42;
      const x0 = cx + Math.cos(a0) * tipR;
      const y0 = cy + Math.sin(a0) * tipR;
      const x1 = cx + Math.cos(a1) * tipR;
      const y1 = cy + Math.sin(a1) * tipR;
      const col = mixU32(pal.steel, pal.peak, f1);
      drawLine(surface, x0, y0, x1, y1, col, f1 > 0.7 ? 2 : 1, arcAlpha * f1);
      if (f1 > 0.65) addLight(surface, x1, y1, pal.gold, arcAlpha * f1 * 0.45);
    }
  }

  // 1. Sculpted diamond-bevel slender rapier blade with 1px dark forged outline & gold fuller
  if (curLen > 2) {
    const steps = Math.ceil(curLen);
    for (let i = 0; i <= steps; i++) {
      const u = i / bladeLen;
      const halfW = Math.max(1.0, (3.2 - u * 2.2) * s);
      const s1 = Math.max(0, 1 - Math.abs(i - sheenPos) / (18 * s));
      const s2 = Math.max(0, 1 - Math.abs(i - sheen2Pos) / (10 * s));
      const sheen = Math.max(s1 * s1, s2 * s2 * 0.7);
      const ceilW = Math.ceil(halfW + 1);

      for (let k = -ceilW; k <= ceilW; k++) {
        const absK = Math.abs(k);
        if (absK > halfW + 1) continue;
        const pt = toScreen(i, k);

        // Crisp 1px dark outline so blade pops cleanly against bright dueling seal
        if (absK > halfW) {
          putPixel(surface, pt.x, pt.y, pal.dark, alpha * 0.92);
          continue;
        }

        const isFuller = absK <= 0.65 && u > 0.04 && u < 0.42;
        let col: number;
        if (isFuller) {
          col = mixU32(pal.gold, pal.peak, sheen * 0.85);
        } else if (k < 0) {
          col = mixU32(pal.blade, pal.peak, 0.2 + sheen * 0.8);
        } else if (k === 0) {
          col = mixU32(pal.silver, pal.peak, sheen * 0.92);
        } else {
          col = mixU32(pal.steel, pal.silver, sheen * 0.72);
        }

        putPixel(surface, pt.x, pt.y, col, alpha);
        if (sheen > 0.12 || k < 0) {
          addLight(surface, pt.x, pt.y, isFuller ? pal.gold : pal.blade, (0.20 + sheen * 0.75) * alpha);
        }
      }
    }
  }

  // 2. Baroque swept-hilt champagne-gold basket handguard, filigree rings & wire-wrapped grip
  const guardT = easeOutCubic(clamp(bt / 0.34));
  if (guardT > 0.02) {
    const gA = guardT * alpha;
    const qTop = toScreen(4 * s, -21 * s);
    const qBot = toScreen(-3 * s, 21 * s);
    const qMid = toScreen(0, 0);

    // Dark outline shadow under S-curved quillons
    drawLine(surface, qTop.x + 1, qTop.y + 1, qBot.x + 1, qBot.y + 1, pal.dark, Math.max(3, Math.round(4 * s)), gA);
    drawLine(surface, qTop.x, qTop.y, qBot.x, qBot.y, pal.gold, Math.max(2, Math.round(3 * s)), gA);
    drawLine(surface, qTop.x, qTop.y, qMid.x, qMid.y, pal.peak, 1, gA * 0.9);
    // Decorative curled quillon tips
    fillDisc(surface, qTop.x, qTop.y, 2.4 * s, pal.peak, gA);
    fillDisc(surface, qBot.x, qBot.y, 2.2 * s, pal.gold, gA);

    // Swept cup basket guard with shaded dark navy interior cavity & bright gold filigree rim
    for (let a = -1.3; a <= 1.3; a += 0.10) {
      const inner = toScreen(Math.cos(a) * 6 * s, Math.sin(a) * 9 * s);
      putPixel(surface, inner.x, inner.y, pal.navy, gA * 0.9);
      const mid = toScreen(Math.cos(a) * 10 * s, Math.sin(a) * 12.5 * s);
      putPixel(surface, mid.x, mid.y, a < 0 ? pal.peak : pal.gold, gA);
      const rim = toScreen(Math.cos(a) * 13 * s, Math.sin(a) * 14.5 * s);
      putPixel(surface, rim.x, rim.y, a < 0 ? pal.gold : pal.steel, gA * 0.92);
    }

    // Ribbed silver-wire leather grip
    const pommel = toScreen(-35 * s, 0);
    const gripStart = toScreen(-4 * s, 0);
    drawLine(surface, gripStart.x, gripStart.y, pommel.x, pommel.y, pal.dark, Math.max(3, Math.round(5 * s)), gA);
    drawLine(surface, gripStart.x, gripStart.y, pommel.x, pommel.y, pal.navy, Math.max(2, Math.round(3.2 * s)), gA);
    for (let r = 1; r <= 5; r++) {
      const pA = toScreen(-4 * s - (r / 6) * 29 * s, -2 * s);
      const pB = toScreen(-4 * s - (r / 6) * 29 * s, 2 * s);
      drawLine(surface, pA.x, pA.y, pB.x, pB.y, pal.silver, 1, gA * 0.85);
    }

    // Swept knuckle-guard bow curving cleanly to the pommel
    for (let u = 0; u <= 1; u += 0.04) {
      const lx = -33 * s * u;
      const ly = Math.sin(u * Math.PI) * 16.5 * s;
      const bp = toScreen(lx, ly);
      putPixel(surface, bp.x, bp.y, u < 0.45 ? pal.peak : pal.gold, gA);
      putPixel(surface, bp.x, bp.y + 1, pal.dark, gA * 0.75);
    }

    // Faceted champagne-gold pommel with jewel highlight
    fillDisc(surface, pommel.x, pommel.y, 4.2 * s, pal.gold, gA);
    fillDisc(surface, pommel.x - 1, pommel.y - 1, 2.0 * s, pal.peak, gA);
    addRadialGlow(surface, qMid.x, qMid.y, 20 * s, pal.gold, 0.45 * gA);
  }

  // 3. Crisp golden-ivory star glint at the needle tip
  if (phaseT > 0.58 && curLen > bladeLen * 0.88) {
    const glint = Math.exp(-Math.pow((phaseT - 0.82) / 0.10, 2)) * fadeOut;
    if (glint > 0.04) {
      const tip = toScreen(curLen, 0);
      const arm = (10 + glint * 20) * s;
      drawLine(surface, tip.x - arm, tip.y, tip.x + arm, tip.y, pal.peak, 1, glint);
      drawLine(surface, tip.x, tip.y - arm * 0.8, tip.x, tip.y + arm * 0.8, pal.gold, 1, glint);
      drawLine(surface, tip.x - arm * 0.45, tip.y - arm * 0.45, tip.x + arm * 0.45, tip.y + arm * 0.45, pal.silver, 1, glint * 0.7);
      drawLine(surface, tip.x - arm * 0.45, tip.y + arm * 0.45, tip.x + arm * 0.45, tip.y - arm * 0.45, pal.silver, 1, glint * 0.7);
      fillDisc(surface, tip.x, tip.y, 2.4 * s, pal.peak, glint);
      addRadialGlow(surface, tip.x, tip.y, 24 * s, pal.gold, glint * 0.82);
    }
  }
}
