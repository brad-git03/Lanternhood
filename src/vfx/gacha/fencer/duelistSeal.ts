// Ornamental Duelist Seal (Phase 1 construction + Phase 7 ceremonial dueling motif).
// Refined formal dueling ground medallion: thin concentric silver & champagne-gold
// borders, symmetrical compass filigree, and delicate ornamental fleur ticks.

import { clamp, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  drawLine,
  putPixel,
} from '../shared/screenEffects';
import type { FencerConfig, FencerPaletteU32 } from './fencerConfig';

function drawRing(
  surface: PixelSurface,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startAng: number,
  sweep: number,
  color: number,
  lightColor: number,
  alpha: number,
  glow: number,
  dashed = false,
): void {
  if (rx < 2 || sweep <= 0.01 || alpha <= 0.01) return;
  const steps = Math.max(36, Math.ceil(rx * sweep * 1.45));
  for (let i = 0; i <= steps; i++) {
    if (dashed && ((i >> 2) & 1) === 1) continue;
    const a = startAng + (i / steps) * sweep;
    const x = Math.round(cx + Math.cos(a) * rx);
    const y = Math.round(cy + Math.sin(a) * ry);
    putPixel(surface, x, y, color, alpha);
    if (glow > 0.02) addLight(surface, x, y, lightColor, glow);
  }
}

export function renderDuelistSeal(
  surface: PixelSurface,
  cx: number,
  cy: number,
  time: number,
  buildT: number,
  cfg: FencerConfig,
  pal: FencerPaletteU32,
  opts: {
    opacity?: number;
    scaleMul?: number;
    flatAspect?: number;
  } = {},
): void {
  const alpha = (opts.opacity ?? 1) * clamp(buildT * 2.2);
  if (alpha <= 0.02) return;

  const minDim = Math.min(surface.w, surface.h);
  const r = minDim * 0.30 * cfg.sealScale * (opts.scaleMul ?? 1);
  const aspect = opts.flatAspect ?? 1;
  const rot = time * (cfg.reducedMotion ? 0.05 : 0.14);
  const sweep = Math.PI * 2 * easeOutCubic(clamp(buildT));
  const glow = 0.24 * alpha;

  // Outer refined silver ring + inner dotted champagne-gold ring
  drawRing(surface, cx, cy, r, r * aspect, rot, sweep, pal.silver, pal.blade, alpha * 0.78, glow * 0.65);
  drawRing(surface, cx, cy, r * 0.88, r * 0.88 * aspect, -rot, sweep, pal.gold, pal.gold, alpha * 0.65, glow * 0.45, true);
  if (buildT > 0.3) {
    const innerSweep = Math.PI * 2 * easeOutCubic(clamp((buildT - 0.3) / 0.7));
    drawRing(surface, cx, cy, r * 0.48, r * 0.48 * aspect, rot * 0.7, innerSweep, pal.steel, pal.silver, alpha * 0.72, glow * 0.4);
  }

  // 4 cardinal fencing compass needles + 4 diagonal champagne-gold diamonds
  if (buildT > 0.42) {
    const tA = alpha * easeOutCubic(clamp((buildT - 0.42) / 0.5));
    for (let k = 0; k < 4; k++) {
      const a = rot + (k * Math.PI) / 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      drawLine(
        surface,
        cx + cos * r * 0.76,
        cy + sin * r * 0.76 * aspect,
        cx + cos * r * 1.08,
        cy + sin * r * 1.08 * aspect,
        pal.gold,
        1,
        tA * 0.9,
      );
      // Small diagonal ornamental diamond
      const da = rot + Math.PI * 0.25 + (k * Math.PI) / 2;
      const dx = cx + Math.cos(da) * r * 0.88;
      const dy = cy + Math.sin(da) * r * 0.88 * aspect;
      const d = 3;
      drawLine(surface, dx, dy - d * aspect, dx + d, dy, pal.silver, 1, tA * 0.8);
      drawLine(surface, dx + d, dy, dx, dy + d * aspect, pal.silver, 1, tA * 0.8);
      drawLine(surface, dx, dy + d * aspect, dx - d, dy, pal.silver, 1, tA * 0.8);
      drawLine(surface, dx - d, dy, dx, dy - d * aspect, pal.silver, 1, tA * 0.8);
    }
  }
}
