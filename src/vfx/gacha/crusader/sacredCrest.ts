// Sacred Crest Generator (Phase 1 construction + Phase 6 faded sanctuary emblem).
// Renders an ancient ceremonial four-pointed golden dawn emblem (central sun orb,
// 4 tapered diamond cardinal spears, concentric ornate border, and blessing pulse).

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
import type { CrusaderConfig, CrusaderPaletteU32 } from './crusaderConfig';

function drawOrnateRing(
  surface: PixelSurface,
  cx: number,
  cy: number,
  radius: number,
  sweep: number,
  color: number,
  lightColor: number,
  alpha: number,
  glow: number,
): void {
  if (radius < 2 || sweep <= 0.01 || alpha <= 0.01) return;
  const steps = Math.max(32, Math.ceil(radius * sweep * 1.5));
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI * 0.5 + (i / steps) * sweep;
    const x = Math.round(cx + Math.cos(a) * radius);
    const y = Math.round(cy + Math.sin(a) * radius);
    putPixel(surface, x, y, color, alpha);
    if (glow > 0.02) addLight(surface, x, y, lightColor, glow);
  }
}

/** Draw one tapered diamond-beveled cardinal arm of the Crusader sacred crest. */
function drawCardinalArm(
  surface: PixelSurface,
  cx: number,
  cy: number,
  angle: number,
  innerR: number,
  outerR: number,
  halfW: number,
  progress: number,
  pal: CrusaderPaletteU32,
  alpha: number,
  glow: number,
): void {
  if (progress <= 0.01) return;
  const tipR = innerR + (outerR - innerR) * easeOutCubic(progress);
  const midR = innerR + (tipR - innerR) * 0.36;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const px = -sin;
  const py = cos;

  const pIn = { x: cx + cos * innerR, y: cy + sin * innerR };
  const pOut = { x: cx + cos * tipR, y: cy + sin * tipR };
  const pL = { x: cx + cos * midR + px * halfW, y: cy + sin * midR + py * halfW };
  const pR = { x: cx + cos * midR - px * halfW, y: cy + sin * midR - py * halfW };

  // Warm antique-gold inner diamond fill lines
  drawLine(surface, pIn.x, pIn.y, pOut.x, pOut.y, pal.divine, 2, alpha * 0.9);
  drawLine(surface, pIn.x, pIn.y, pL.x, pL.y, pal.metal, 2, alpha);
  drawLine(surface, pL.x, pL.y, pOut.x, pOut.y, pal.radiant, 2, alpha);
  drawLine(surface, pIn.x, pIn.y, pR.x, pR.y, pal.gold, 2, alpha);
  drawLine(surface, pR.x, pR.y, pOut.x, pOut.y, pal.divine, 2, alpha);
  // Central bright spine
  drawLine(surface, pIn.x, pIn.y, pOut.x, pOut.y, pal.peak, 1, alpha * 0.85);

  if (glow > 0.05) {
    const mx = (pIn.x + pOut.x) * 0.5;
    const my = (pIn.y + pOut.y) * 0.5;
    addLight(surface, mx, my, pal.divine, glow * 0.65);
    addLight(surface, pOut.x, pOut.y, pal.peak, glow * 0.75);
  }
}

export function renderSacredCrest(
  surface: PixelSurface,
  cx: number,
  cy: number,
  buildT: number, // 0..1 progressive construction
  cfg: CrusaderConfig,
  pal: CrusaderPaletteU32,
  opts: {
    opacity?: number;
    scaleMul?: number;
    pulseT?: number; // 0..1 expanding blessing pulse
  } = {},
): void {
  const alpha = (opts.opacity ?? 1) * clamp(buildT * 2.5);
  if (alpha <= 0.02) return;

  const minDim = Math.min(surface.w, surface.h);
  const r = minDim * 0.24 * cfg.crestScale * (opts.scaleMul ?? 1);
  const glow = 0.42 * cfg.divineGlow * alpha;
  const speed = clamp(cfg.runeSpeed, 0.5, 2.0);
  const bt = clamp(buildT * speed);

  // 1. Central golden sun orb
  const coreR = r * 0.16 * easeOutCubic(clamp(bt / 0.25));
  fillDisc(surface, cx, cy, coreR, pal.gold, alpha);
  fillDisc(surface, cx, cy, coreR * 0.72, pal.divine, alpha);
  fillDisc(surface, cx, cy, coreR * 0.36, pal.peak, alpha);
  addRadialGlow(surface, cx, cy, coreR * 2.6, pal.divine, glow * 0.95);

  // 2. Four cardinal diamond spear arms (matches Storyboard 01 Sacred Calling)
  if (bt > 0.12) {
    const armT = clamp((bt - 0.12) / 0.42);
    for (let k = 0; k < 4; k++) {
      const ang = -Math.PI * 0.5 + (k * Math.PI) / 2;
      drawCardinalArm(surface, cx, cy, ang, r * 0.24, r * 0.98, r * 0.13, armT, pal, alpha, glow);
    }
  }

  // 3. Concentric ancient ornamental border rings
  if (bt > 0.32) {
    const ringT = easeOutCubic(clamp((bt - 0.32) / 0.42));
    drawOrnateRing(surface, cx, cy, r * 0.62, Math.PI * 2 * ringT, pal.metal, pal.divine, alpha * 0.85, glow * 0.5);
    drawOrnateRing(surface, cx, cy, r * 0.72, Math.PI * 2 * ringT, pal.gold, pal.metal, alpha * 0.65, glow * 0.3);
  }

  // 4. Four diagonal minor sacred diamond markings illuminating sequentially
  if (bt > 0.52) {
    for (let k = 0; k < 4; k++) {
      const markT = easeOutCubic(clamp((bt - (0.52 + k * 0.08)) / 0.16));
      if (markT <= 0.01) continue;
      const ang = Math.PI * 0.25 + (k * Math.PI) / 2;
      drawCardinalArm(surface, cx, cy, ang, r * 0.36, r * 0.76, r * 0.065, markT, pal, alpha * 0.85, glow * 0.65);
    }
  }

  // 5. Faint circular blessing pulse expanding outward upon completion
  const pulseT = opts.pulseT ?? 0;
  if (pulseT > 0.01 && pulseT < 1) {
    const pr = r * (0.65 + easeOutCubic(pulseT) * 1.15);
    const pa = (1 - pulseT) * 0.75 * alpha;
    drawOrnateRing(
      surface,
      cx,
      cy,
      pr,
      Math.PI * 2,
      mixU32(pal.divine, pal.peak, 1 - pulseT),
      pal.radiant,
      pa,
      pa * 0.65,
    );
  }
}
