// Holy Sword Manifestation & Vertical Descent (Phase 4 — Divine Judgment, 2.50s–3.30s).
// Materializes a richly textured ceremonial pixel-art holy greatsword (forged Damascus
// steel bevels, animated glowing sacred fuller runes, winged antique-gold crossguard
// with central sun-gem, leather-wrapped grip rings), then slams vertically into the ground.

import { clamp, easeInOutCubic, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { CrusaderConfig, CrusaderPaletteU32 } from './crusaderConfig';

export interface HolySwordState {
  impactX: number;
  impactY: number;
  impactTime: number;
  hasImpacted: boolean;
  tipY: number;
}

export function renderHolySword(
  surface: PixelSurface,
  time: number,
  p4Start: number,
  p4End: number,
  fadeOut: number,
  cfg: CrusaderConfig,
  pal: CrusaderPaletteU32,
): HolySwordState {
  const { w, h } = surface;
  const cx = w * 0.5;
  const impactY = h * 0.72;
  const dur = Math.max(0.2, p4End - p4Start);
  const descSpeed = clamp(cfg.swordDescentSpeed, 0.5, 2.0);
  const impactFrac = clamp(0.68 / Math.sqrt(descSpeed), 0.45, 0.82);
  const impactTime = p4Start + dur * impactFrac;

  if (time < p4Start || fadeOut <= 0.01) {
    return { impactX: cx, impactY, impactTime, hasImpacted: time >= impactTime, tipY: impactY };
  }

  const localT = clamp((time - p4Start) / dur);
  const minDim = Math.min(w, h);
  const s = (minDim / 360) * 1.15 * cfg.swordScale;

  const buildT = easeOutCubic(clamp(localT / 0.44));
  const descStart = p4Start + dur * 0.42;
  const descT = time <= descStart
    ? 0
    : clamp((time - descStart) / Math.max(0.08, impactTime - descStart));
  const drop = Math.pow(descT, 2.4);

  const startTipY = h * 0.42;
  const tipY = startTipY + (impactY - startTipY) * drop;
  const bladeLen = 150 * s;
  const halfBladeW = 12 * s;
  const guardY = tipY - bladeLen;
  const hiltLen = 40 * s;

  // 1. Vertical descending golden speed trails & sacred sparks during the slam
  if (descT > 0.05 && descT < 1) {
    const trA = Math.sin(descT * Math.PI) * 0.88 * fadeOut;
    drawLine(surface, cx, Math.max(0, guardY - 65 * s), cx, tipY, pal.divine, Math.max(2, Math.round(5 * s)), trA * 0.68);
    drawLine(surface, cx - 11 * s, Math.max(0, guardY - 45 * s), cx - 11 * s, tipY - 10 * s, pal.radiant, 1, trA * 0.65);
    drawLine(surface, cx + 11 * s, Math.max(0, guardY - 45 * s), cx + 11 * s, tipY - 10 * s, pal.radiant, 1, trA * 0.65);
  }

  // 2. Forged Ceremonial Holy Blade (dark 1px outline, diamond-bevel steel grain, animated fuller runes)
  const yTop = Math.max(0, Math.floor(guardY));
  const yBot = Math.min(h - 1, Math.ceil(tipY));
  for (let y = yTop; y <= yBot; y++) {
    const u = clamp((y - guardY) / bladeLen);
    if (u > buildT * 1.08) continue;
    const matA = clamp((buildT * 1.08 - u) / 0.14) * fadeOut;

    const hw = u > 0.80 ? halfBladeW * (1 - (u - 0.80) / 0.20) : halfBladeW * (1 - u * 0.14);
    const x0 = Math.max(0, Math.floor(cx - hw - 1));
    const x1 = Math.min(w - 1, Math.ceil(cx + hw + 1));

    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const absDx = Math.abs(dx);
      if (absDx > hw + 1) continue;
      if (matA < 0.96 && matA <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;

      const nx = dx / Math.max(1, hw);
      const absNx = Math.abs(nx);
      const grain = (randHash(cfg.seed + (x >> 1) * 17 + (y >> 1) * 43) - 0.5) * 0.16;

      // Crisp 1px dark forged outline so blade separates cleanly from bright shield behind it!
      if (absDx > hw - 0.2) {
        putPixel(surface, x, y, pal.dark, 1);
        continue;
      }

      const isFuller = absNx < 0.24 && u > 0.05 && u < 0.76;
      const isEdge = absNx > 0.74;
      let col: number;
      let lightK = 0;

      if (isFuller) {
        // Animated sacred runes pulsing downward along the recessed fuller
        const pulseWave = Math.sin(u * 26 - time * 11);
        col = pulseWave > 0.35 ? pal.peak : pulseWave > -0.2 ? pal.divine : pal.bronze;
        lightK = pulseWave > 0.15 ? 0.65 : 0.12;
      } else if (isEdge) {
        col = nx < 0 ? pal.peak : pal.radiant;
        lightK = 0.55;
      } else if (nx < 0) {
        // Lit diamond bevel (warm ivory/metal with brushed grain)
        col = grain > 0.02 ? pal.radiant : mixU32(pal.radiant, pal.metal, 0.42);
        lightK = 0.24;
      } else {
        // Shadowed diamond bevel (antique gold & bronze contrast)
        col = grain > 0.02 ? pal.metal : mixU32(pal.gold, pal.bronze, 0.55);
        lightK = 0.08;
      }

      putPixel(surface, x, y, col, 1);
      if (lightK > 0.05) {
        addLight(surface, x, y, pal.divine, lightK * cfg.divineGlow * matA);
      }
    }
  }

  // 3. Ornate winged antique-gold crossguard, glowing sun-gem, wrapped grip, and pommel
  if (buildT > 0.15 && guardY > -40) {
    const gA = easeInOutCubic(clamp((buildT - 0.15) / 0.35)) * fadeOut;
    const guardW = 36 * s;
    // Dark outline shadow under winged guard
    drawLine(surface, cx - guardW, guardY + 5 * s, cx, guardY, pal.dark, Math.max(4, Math.round(6 * s)), gA);
    drawLine(surface, cx + guardW, guardY + 5 * s, cx, guardY, pal.dark, Math.max(4, Math.round(6 * s)), gA);
    // Forged gold guard body + bright top bevel
    drawLine(surface, cx - guardW, guardY + 3 * s, cx, guardY - 2 * s, pal.gold, Math.max(3, Math.round(4.5 * s)), gA);
    drawLine(surface, cx + guardW, guardY + 3 * s, cx, guardY - 2 * s, pal.gold, Math.max(3, Math.round(4.5 * s)), gA);
    drawLine(surface, cx - guardW, guardY + 1 * s, cx, guardY - 4 * s, pal.divine, Math.max(1, Math.round(2 * s)), gA);
    drawLine(surface, cx + guardW, guardY + 1 * s, cx, guardY - 4 * s, pal.divine, Math.max(1, Math.round(2 * s)), gA);
    // Leather-wrapped ribbed grip + golden pommel orb
    drawLine(surface, cx, guardY - 4 * s, cx, guardY - hiltLen, pal.stone, Math.max(3, Math.round(4.5 * s)), gA);
    for (let r = 1; r <= 4; r++) {
      const ry = guardY - (r / 5) * hiltLen;
      drawLine(surface, cx - 2.5 * s, ry, cx + 2.5 * s, ry, pal.metal, 1, gA);
    }
    fillDisc(surface, cx, guardY - hiltLen - 3 * s, 4.5 * s, pal.gold, gA);
    fillDisc(surface, cx - 1, guardY - hiltLen - 4 * s, 2.2 * s, pal.peak, gA);
    // Central crossguard sun-gem
    fillDisc(surface, cx, guardY - 1 * s, 4.2 * s, pal.divine, gA);
    fillDisc(surface, cx, guardY - 1 * s, 2.2 * s, pal.peak, gA);
    addRadialGlow(surface, cx, guardY - 1 * s, 20 * s, pal.radiant, 0.72 * gA * cfg.divineGlow);
  }

  addRadialGlow(surface, cx, tipY, 24 * s, pal.radiant, 0.62 * buildT * fadeOut * cfg.divineGlow);

  return {
    impactX: cx,
    impactY,
    impactTime,
    hasImpacted: time >= impactTime,
    tipY,
  };
}
