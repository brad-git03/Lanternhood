// Effect B: Articulated Spectral Dragon Silhouette Animation (Phase 3 & early Phase 4).
// Original procedural pixel-art dragon with horned head, sinuous neck/body, large flapping
// angular bat-like wings with glowing ember membranes, and a multi-segment whipping tail
// flying diagonally from lower-left through center to upper-right.

import { clamp, randHash } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  BAYER4,
  drawPixelLine,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledDragoonPalette } from './dragoonConfig';

export interface DragonFlightSample {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly speedNorm: number;
}

/**
 * Evaluate the dragon's curved diagonal flight path from outside lower-left -> center -> upper-right.
 * Shared with DraconicFireTrail and DragonEnergyConvergence for exact spatial coherence.
 */
export function evalDragonFlightPoint(
  width: number,
  height: number,
  u: number,
): DragonFlightSample {
  const t = clamp(u, -0.1, 1.15);
  const p0x = -width * 0.14;
  const p0y = height * 0.94;
  const p1x = width * 0.46;
  const p1y = height * 0.44;
  const p2x = width * 0.88;
  const p2y = height * 0.16;

  const inv = 1 - t;
  const x = inv * inv * p0x + 2 * inv * t * p1x + t * t * p2x;
  const y = inv * inv * p0y + 2 * inv * t * p1y + t * t * p2y;
  const dx = 2 * inv * (p1x - p0x) + 2 * t * (p2x - p1x);
  const dy = 2 * inv * (p1y - p0y) + 2 * t * (p2y - p1y);
  const spd = Math.hypot(dx, dy);

  return {
    x,
    y,
    angle: Math.atan2(dy, dx),
    speedNorm: clamp(spd / Math.hypot(width, height)),
  };
}

/** Fill a convex/simple polygon into PixelSurface with optional dissolution and fiery edge glow. */
function fillDragonPoly(
  s: PixelSurface,
  pts: readonly [number, number][],
  fillColor: number,
  rimColor: number,
  lightColor: number,
  dissolve: number,
  glowK: number,
  seed: number,
): void {
  let minX = s.w - 1;
  let maxX = 0;
  let minY = s.h - 1;
  let maxY = 0;
  for (let i = 0; i < pts.length; i++) {
    const [px, py] = pts[i];
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const x0 = Math.max(0, Math.floor(minX));
  const x1 = Math.min(s.w - 1, Math.ceil(maxX));
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(s.h - 1, Math.ceil(maxY));
  const n = pts.length;
  const alpha = clamp(1 - dissolve);
  if (alpha <= 0.03) return;

  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    const xs: number[] = [];
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if ((yi <= py && yj > py) || (yj <= py && yi > py)) {
        xs.push(xi + ((py - yi) / (yj - yi)) * (xj - xi));
      }
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    const bayerRow = (y & 3) << 2;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const sx0 = Math.max(x0, Math.ceil(xs[k] - 0.5));
      const sx1 = Math.min(x1, Math.floor(xs[k + 1] - 0.5));
      for (let x = sx0; x <= sx1; x++) {
        if (dissolve > 0.02) {
          const h = randHash(x, y, seed);
          if (h < dissolve * 1.08) continue;
          // Dissolving pixels flash golden-orange right before breaking into embers
          if (h < dissolve * 1.28) {
            s.color[y * s.w + x] = rimColor;
            addLight(s, x, y, lightColor, 0.55 * glowK);
            continue;
          }
        }
        if (alpha < 1 && alpha <= BAYER4[bayerRow | (x & 3)]) continue;
        s.color[y * s.w + x] = fillColor;
      }
    }
  }

  // Fiery glowing contour around the dragon silhouette
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % n];
    drawPixelLine(s, ax, ay, bx, by, rimColor, alpha, lightColor, 0.55 * glowK * alpha);
  }
}

export interface SpectralDragonParams {
  /** Flight progress along path (0..1 across Phase 3, holds/curves near 0.92 in Phase 4). */
  flightU: number;
  /** Scale multiplier. */
  scale: number;
  /** Wing flap speed multiplier. */
  wingFlapSpeed: number;
  /** Tail wave intensity multiplier. */
  tailIntensity: number;
  /** 0..1 silhouette dissolution into golden embers during Phase 4. */
  dissolve: number;
  /** Current timestamp. */
  time: number;
  /** Deterministic seed. */
  seed: number;
}

export function renderSpectralDragon(
  surface: PixelSurface,
  palette: CompiledDragoonPalette,
  p: SpectralDragonParams,
): DragonFlightSample {
  const pos = evalDragonFlightPoint(surface.w, surface.h, p.flightU);
  const dissolve = clamp(p.dissolve);
  if (dissolve >= 0.98) return pos;

  const minDim = Math.min(surface.w, surface.h);
  const sc = (minDim / 360) * clamp(p.scale, 0.5, 1.6) * 1.15;
  const cos = Math.cos(pos.angle);
  const sin = Math.sin(pos.angle);
  const toW = (lx: number, ly: number): [number, number] => [
    pos.x + (lx * cos - ly * sin) * sc,
    pos.y + (lx * sin + ly * cos) * sc,
  ];

  // Natural wing flap cycle with strong downstroke & graceful follow-through
  const flapPhase = p.time * 7.2 * clamp(p.wingFlapSpeed, 0.4, 2.0);
  const flap = Math.sin(flapPhase);
  const wingSpread = 0.72 + 0.36 * flap;
  const wingSweep = -18 + 26 * Math.cos(flapPhase);

  const glow = 1 + 0.85 * dissolve;
  const bodyCol = dissolve > 0.45 ? palette.draconicRed : palette.darkness;
  const rimCol = dissolve > 0.35 ? palette.energyHighlight : palette.dragonfire;
  const wingMembraneCol = dissolve > 0.35 ? palette.emberShadow : palette.volcanicBg;

  // Ambient fiery draconic aura behind the body
  addRadialGlow(surface, pos.x, pos.y, 68 * sc, palette.dragonfire, 0.36 * (1 - dissolve * 0.5));

  // 1. Segmented whipping dragon tail (extends backward from -28 to -132)
  const tailSegs = 9;
  const tailAmp = 14 * clamp(p.tailIntensity, 0.3, 1.8);
  let prevTop = toW(-24, -7);
  let prevBot = toW(-24, 7);
  for (let i = 1; i <= tailSegs; i++) {
    const u = i / tailSegs;
    const lx = -24 - u * 110;
    const ly = Math.sin(u * 4.2 - p.time * 9.5) * tailAmp * u;
    const halfH = Math.max(1.2, 7.5 * (1 - u * 0.86));
    const curTop = toW(lx, ly - halfH);
    const curBot = toW(lx, ly + halfH);
    fillDragonPoly(
      surface,
      [prevTop, curTop, curBot, prevBot],
      bodyCol,
      rimCol,
      palette.goldenFlame,
      clamp(dissolve * (0.9 + u * 0.6)),
      glow * 0.75,
      p.seed + i * 13,
    );
    // Fiery spade tip at the end of the tail
    if (i === tailSegs) {
      const tip = toW(lx - 14, ly);
      const barb1 = toW(lx - 4, ly - 8);
      const barb2 = toW(lx - 4, ly + 8);
      fillDragonPoly(surface, [curTop, barb1, tip, barb2, curBot], palette.draconicRed, palette.goldenFlame, palette.dragonfire, dissolve, glow, p.seed + 99);
    }
    prevTop = curTop;
    prevBot = curBot;
  }

  // 2. Two large angular bat-like draconic wings (back wing & front wing)
  for (const side of [-1, 1] as const) {
    const sy = side * wingSpread;
    const shoulder = toW(8, side * 9);
    const wrist = toW(wingSweep + 22, sy * 62);
    const tip1 = toW(wingSweep - 16, sy * 108);
    const tip2 = toW(wingSweep - 48, sy * 84);
    const tip3 = toW(wingSweep - 64, sy * 48);
    const hip = toW(-26, side * 8);

    const wingPoly: [number, number][] = [shoulder, wrist, tip1, tip2, tip3, hip];
    fillDragonPoly(
      surface,
      wingPoly,
      wingMembraneCol,
      rimCol,
      palette.dragonfire,
      clamp(dissolve * 1.2), // Outer wings disintegrate into embers first!
      glow * 0.85,
      p.seed + (side === 1 ? 31 : 67),
    );

    // Glowing wing-finger ribs fanning from wrist to tips
    const ribAlpha = clamp(1 - dissolve * 1.15);
    if (ribAlpha > 0.05) {
      drawPixelLine(surface, wrist[0], wrist[1], tip1[0], tip1[1], palette.goldenFlame, ribAlpha, palette.dragonfire, 0.55);
      drawPixelLine(surface, wrist[0], wrist[1], tip2[0], tip2[1], palette.dragonfire, ribAlpha, palette.dragonfire, 0.45);
      drawPixelLine(surface, wrist[0], wrist[1], tip3[0], tip3[1], palette.emberShadow, ribAlpha, palette.dragonfire, 0.35);
    }
  }

  // 3. Muscular chest, arched neck, and sculpted horned dragon head
  const torsoPoly: [number, number][] = [
    toW(-28, -9),
    toW(16, -13),
    toW(46, -8),
    toW(52, 0),
    toW(44, 9),
    toW(14, 13),
    toW(-28, 9),
  ];
  fillDragonPoly(surface, torsoPoly, bodyCol, rimCol, palette.goldenFlame, dissolve * 0.85, glow, p.seed + 5);

  // Sculpted angular dragon head with snout & sweeping twin horns
  const headPoly: [number, number][] = [
    toW(44, -9),
    toW(68, -11),
    toW(86, -4), // Upper snout tip
    toW(82, 4),  // Jaw tip
    toW(62, 9),
    toW(44, 8),
  ];
  fillDragonPoly(surface, headPoly, bodyCol, palette.goldenFlame, palette.dragonfire, dissolve * 0.75, glow * 1.1, p.seed + 11);

  // Sweeping twin dragon horns curving back from the crown
  const hBase1 = toW(56, -9);
  const hTip1 = toW(30, -26);
  const hBase2 = toW(54, -5);
  const hTip2 = toW(36, -18);
  const hAlpha = clamp(1 - dissolve);
  drawPixelLine(surface, hBase1[0], hBase1[1], hTip1[0], hTip1[1], palette.energyHighlight, hAlpha, palette.goldenFlame, 0.7 * hAlpha);
  drawPixelLine(surface, hBase2[0], hBase2[1], hTip2[0], hTip2[1], palette.goldenFlame, hAlpha, palette.dragonfire, 0.55 * hAlpha);

  // Blazing golden-white dragon eye
  const eyePt = toW(66, -3);
  putPixel(surface, eyePt[0], eyePt[1], palette.peakImpact, hAlpha);
  putPixel(surface, eyePt[0] + 1, eyePt[1], palette.energyHighlight, hAlpha);
  addLight(surface, eyePt[0], eyePt[1], palette.goldenFlame, 0.9 * hAlpha);

  return pos;
}
