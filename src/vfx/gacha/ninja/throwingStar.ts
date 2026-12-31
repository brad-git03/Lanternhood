// Throwing Star Renderer (Phase 4 — Phantom Assault, 2.20s–2.90s).
// Renders coordinated spinning 4-blade angular pixel-art shuriken entering from screen
// edges along diagonal & curved paths (including foreground depth-scaled passes),
// with silver metallic reflections, narrow blue-gray trails, and crisp impact sparks.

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
import type { NinjaConfig, NinjaPaletteU32 } from './ninjaConfig';

export interface ThrowingStarSpec {
  id: number;
  fireAt: number;
  duration: number;
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  /** Peak depth scale (> 1.4 passes close to the camera). */
  depthScale: number;
  spinDir: -1 | 1;
}

export function getThrowingStarSpecs(cfg: NinjaConfig): ThrowingStarSpec[] {
  const all: ThrowingStarSpec[] = [
    // Diagonal upper-left -> lower-right
    { id: 1, fireAt: 2.20, duration: 0.44, x0: -0.05, y0: 0.16, cx: 0.46, cy: 0.42, x1: 0.96, y1: 0.78, depthScale: 1.05, spinDir: 1 },
    // Foreground close-pass right -> left (curved swoop near camera!)
    { id: 2, fireAt: 2.28, duration: 0.48, x0: 1.06, y0: 0.30, cx: 0.52, cy: 0.62, x1: -0.06, y1: 0.56, depthScale: 1.85, spinDir: -1 },
    // Converging star lower-left -> center-right
    { id: 3, fireAt: 2.38, duration: 0.40, x0: -0.04, y0: 0.84, cx: 0.36, cy: 0.54, x1: 0.72, y1: 0.34, depthScale: 1.15, spinDir: 1 },
    // Converging star upper-right -> center-left
    { id: 4, fireAt: 2.46, duration: 0.38, x0: 1.04, y0: 0.18, cx: 0.62, cy: 0.48, x1: 0.28, y1: 0.66, depthScale: 1.25, spinDir: -1 },
    // Foreground sweeping star bottom -> top-right
    { id: 5, fireAt: 2.54, duration: 0.42, x0: 0.22, y0: 1.06, cx: 0.54, cy: 0.50, x1: 0.86, y1: -0.06, depthScale: 1.72, spinDir: 1 },
    // Direct center lock star
    { id: 6, fireAt: 2.60, duration: 0.30, x0: 0.04, y0: 0.44, cx: 0.28, cy: 0.48, x1: 0.50, y1: 0.50, depthScale: 1.35, spinDir: -1 },
  ];
  return all.slice(0, clamp(Math.round(cfg.starCount), 1, 6));
}

export function evalStarPoint(
  s: ThrowingStarSpec,
  t: number,
  w: number,
  h: number,
): { x: number; y: number } {
  const u = clamp(t);
  const inv = 1 - u;
  return {
    x: (inv * inv * s.x0 + 2 * inv * u * s.cx + u * u * s.x1) * w,
    y: (inv * inv * s.y0 + 2 * inv * u * s.cy + u * u * s.y1) * h,
  };
}

/** Rasterize a sharp, spinning 4-blade angular metallic pixel-art shuriken. */
function drawShurikenSprite(
  surface: PixelSurface,
  cx: number,
  cy: number,
  radius: number,
  angle: number,
  pal: NinjaPaletteU32,
  alpha: number,
): void {
  if (radius < 2 || alpha <= 0.02) return;
  const r = Math.ceil(radius);
  const x0 = Math.max(0, Math.floor(cx - r - 1));
  const x1 = Math.min(surface.w - 1, Math.ceil(cx + r + 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1));
  const y1 = Math.min(surface.h - 1, Math.ceil(cy + r + 1));

  const cos = Math.cos(-angle);
  const sin = Math.sin(-angle);
  const holeR = radius * 0.22;

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dist = Math.hypot(dx, dy);
      if (dist > radius || dist < holeR) continue;

      // Rotate into shuriken-local coordinates
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;

      // 4-pointed swept star blade SDF: fold into 1st quadrant with slight sweep twist
      const a = Math.atan2(ly, lx);
      const q = ((a % (Math.PI * 0.5)) + Math.PI * 0.5) % (Math.PI * 0.5);
      // Angular blade width narrows sharply toward outer tip
      const u = dist / radius;
      const bladeHalfAngle = 0.52 * (1 - u * 0.84);
      const bladeCenter = 0.32 + u * 0.24; // curved swept shuriken tip
      const diff = Math.abs(q - bladeCenter);
      const inHub = dist < radius * 0.42;

      if (!inHub && diff > bladeHalfAngle) continue;

      // Cutting edge (leading side of each swept blade) gleams bright silver-white
      const isLeadingEdge = !inHub && q > bladeCenter && diff > bladeHalfAngle * 0.42;
      const isRim = dist < holeR + 1.4 || (!inHub && diff > bladeHalfAngle * 0.72);
      const col = isLeadingEdge
        ? pal.peak
        : isRim
          ? pal.moonlit
          : inHub
            ? pal.midnight
            : mixU32(pal.silhouette, pal.steel, u * 0.75);

      putPixel(surface, x, y, col, alpha);
      if (isLeadingEdge) {
        addLight(surface, x, y, pal.moonlit, 0.55 * alpha);
      }
    }
  }
}

export function renderThrowingStars(
  surface: PixelSurface,
  time: number,
  cfg: NinjaConfig,
  pal: NinjaPaletteU32,
): void {
  const { w, h } = surface;
  const minDim = Math.min(w, h);
  const baseR = (minDim / 360) * 14.5;
  const stars = getThrowingStarSpecs(cfg);
  const spinMul = clamp(cfg.starSpinSpeed, 0.3, 2.5) * (cfg.reducedMotion ? 0.35 : 1);

  for (const s of stars) {
    const age = time - s.fireAt;
    if (age < 0 || age > s.duration + 0.30) continue;

    const u = clamp(age / s.duration);
    const postAge = Math.max(0, age - s.duration);
    const trailFade = postAge <= 0 ? 1 : clamp(1 - postAge / 0.24);

    // 1. Narrow metallic blue-gray motion trail along the star's curved path
    if (trailFade > 0.02) {
      const tailU = postAge > 0 ? easeOutCubic(clamp(postAge / 0.22)) : clamp(u - 0.42);
      const segs = 14;
      for (let i = 0; i < segs; i++) {
        const a0 = tailU + (u - tailU) * (i / segs);
        const a1 = tailU + (u - tailU) * ((i + 1) / segs);
        if (a1 <= a0 + 0.001) continue;
        const p0 = evalStarPoint(s, a0, w, h);
        const p1 = evalStarPoint(s, a1, w, h);
        const k = ((i + 1) / segs) * trailFade;
        const col = mixU32(pal.phantom, pal.moonlit, k);
        drawLine(surface, p0.x, p0.y, p1.x, p1.y, col, Math.max(1, Math.round(2.4 * k)), k * 0.85);
        if (k > 0.6) {
          addLight(surface, p1.x, p1.y, pal.steel, k * 0.35);
        }
      }
    }

    // 2. Active spinning shuriken (scales up smoothly during mid-flight depth pass!)
    if (age <= s.duration + 0.02) {
      const pos = evalStarPoint(s, u, w, h);
      const depthBoost = 1 + Math.sin(u * Math.PI) * (s.depthScale - 1);
      const rad = baseR * depthBoost;
      const angle = time * 18 * spinMul * s.spinDir + s.id * 1.1;
      drawShurikenSprite(surface, pos.x, pos.y, rad, angle, pal, 0.96);
      addRadialGlow(surface, pos.x, pos.y, rad * 1.4, pal.steel, 0.28);
    }

    // 3. Crisp metallic impact sparks at convergence endpoint (for on-screen targets)
    if (postAge >= 0 && postAge < 0.26 && s.x1 > 0.05 && s.x1 < 0.95 && s.y1 > 0.05 && s.y1 < 0.95) {
      const endPt = evalStarPoint(s, 1, w, h);
      const sk = 1 - postAge / 0.26;
      if (postAge < 0.09) {
        const arm = 7 + sk * 12;
        drawLine(surface, endPt.x - arm, endPt.y, endPt.x + arm, endPt.y, pal.peak, 1, sk);
        drawLine(surface, endPt.x, endPt.y - arm, endPt.x, endPt.y + arm, pal.moonlit, 1, sk);
        fillDisc(surface, endPt.x, endPt.y, 2.5 * sk, pal.peak, sk);
        addRadialGlow(surface, endPt.x, endPt.y, 18, pal.steel, sk * 0.65);
      }
      const spCount = cfg.quality === 'low' ? 6 : 12;
      for (let i = 0; i < spCount; i++) {
        const ang = randHash(cfg.seed + s.id * 401 + i * 23) * Math.PI * 2;
        const spd = 38 + randHash(cfg.seed + s.id * 401 + i * 41) * 76;
        const sx = endPt.x + Math.cos(ang) * spd * postAge;
        const sy = endPt.y + Math.sin(ang) * spd * postAge;
        putPixel(surface, sx, sy, i % 2 === 0 ? pal.peak : pal.moonlit, sk);
        addLight(surface, sx, sy, pal.steel, sk * 0.45);
      }
    }
  }
}
