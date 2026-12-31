// Effect H: Spectral Dragon-Head Roar Flame (Phase 6 — secondary draconic reinforcement).
// Immediately after the spear strikes the ground, a recognizable horned spectral dragon head
// rises from the exact impact point with opening upper/lower jaws and blazing eyes, releasing
// a final draconic roar before dispersing into embers.

import { clamp, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  BAYER4,
  drawPixelLine,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledDragoonPalette } from './dragoonConfig';

export interface DragonRoarParams {
  impactX: number;
  impactY: number;
  /** 0..1 across the roar window inside Phase 6. */
  progress: number;
  seed: number;
}

function fillRoarPoly(
  s: PixelSurface,
  pts: readonly [number, number][],
  fillCol: number,
  rimCol: number,
  lightCol: number,
  alpha: number,
  dissolve: number,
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
        if (dissolve > 0.02 && randHash(x, y, seed) < dissolve) continue;
        if (alpha < 1 && alpha <= BAYER4[bayerRow | (x & 3)]) continue;
        s.color[y * s.w + x] = fillCol;
        addLight(s, x, y, lightCol, 0.28 * alpha);
      }
    }
  }

  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % n];
    drawPixelLine(s, ax, ay, bx, by, rimCol, alpha, lightCol, 0.65 * alpha);
  }
}

export function renderDragonRoarFlame(
  surface: PixelSurface,
  palette: CompiledDragoonPalette,
  p: DragonRoarParams,
): void {
  const prog = clamp(p.progress);
  if (prog <= 0.01 || prog >= 0.99) return;

  const minDim = Math.min(surface.w, surface.h);
  const sc = (minDim / 360) * (0.78 + 0.35 * easeOutCubic(prog));
  const riseY = p.impactY - (34 + 62 * easeOutCubic(prog)) * sc;
  const cx = p.impactX;

  const alpha = prog < 0.2 ? prog / 0.2 : prog > 0.68 ? (1 - prog) / 0.32 : 1;
  const dissolve = prog > 0.58 ? (prog - 0.58) / 0.42 : 0;
  // Roaring jaw opens wide!
  const jawOpen = Math.sin(clamp(prog * 1.4) * Math.PI * 0.65) * 26 * sc;

  const pt = (lx: number, ly: number): [number, number] => [cx + lx * sc, riseY + ly * sc];

  addRadialGlow(surface, cx, riseY, 75 * sc, palette.dragonfire, 0.58 * alpha);

  // 1. Towering arched flame neck pillar rising from impact point
  const neckPoly: [number, number][] = [
    [cx - 32 * sc, p.impactY],
    pt(-22, 18),
    pt(22, 18),
    [cx + 32 * sc, p.impactY],
  ];
  fillRoarPoly(surface, neckPoly, palette.draconicRed, palette.dragonfire, palette.dragonfire, alpha * 0.85, dissolve, p.seed + 3);

  // 2. Sculpted upper dragon skull & twin sweeping horns (front-3/4 roaring head)
  const upperJawY = -jawOpen * 0.55;
  const skullPoly: [number, number][] = [
    pt(-48, -32 + upperJawY * 0.2), // Left horn tip
    pt(-26, -16 + upperJawY * 0.4),
    pt(-32, 6 + upperJawY),         // Left brow / cheek
    pt(-16, 22 + upperJawY),        // Left snout fang
    pt(0, 14 + upperJawY),          // Center nasal bridge
    pt(16, 22 + upperJawY),         // Right snout fang
    pt(32, 6 + upperJawY),          // Right brow / cheek
    pt(26, -16 + upperJawY * 0.4),
    pt(48, -32 + upperJawY * 0.2),  // Right horn tip
    pt(14, -22 + upperJawY * 0.3),  // Crown
    pt(-14, -22 + upperJawY * 0.3),
  ];
  fillRoarPoly(
    surface,
    skullPoly,
    palette.emberShadow,
    palette.energyHighlight,
    palette.goldenFlame,
    alpha,
    dissolve,
    p.seed + 17,
  );

  // 3. Opening lower roaring jaw
  const lowerJawY = jawOpen * 0.75;
  const jawPoly: [number, number][] = [
    pt(-22, 18 + lowerJawY * 0.5),
    pt(-12, 34 + lowerJawY),
    pt(0, 38 + lowerJawY),
    pt(12, 34 + lowerJawY),
    pt(22, 18 + lowerJawY * 0.5),
    pt(0, 24 + lowerJawY * 0.6),
  ];
  fillRoarPoly(
    surface,
    jawPoly,
    palette.draconicRed,
    palette.goldenFlame,
    palette.dragonfire,
    alpha,
    dissolve,
    p.seed + 29,
  );

  // 4. Blazing roaring fire breath core inside the open maw
  addRadialGlow(surface, cx, riseY + 18 * sc, 24 * sc, palette.peakImpact, 0.85 * alpha);

  // 5. Twin blazing white-gold dragon eyes on the roaring head
  for (const side of [-1, 1] as const) {
    const [ex, ey] = pt(side * 14, -2 + upperJawY * 0.6);
    drawPixelLine(surface, ex - 4 * side, ey - 2, ex + 4 * side, ey + 1, palette.peakImpact, alpha, palette.energyHighlight, 0.9 * alpha);
    putPixel(surface, ex, ey, palette.peakImpact, alpha);
  }
}
