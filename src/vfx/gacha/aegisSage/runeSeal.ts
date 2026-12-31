// Multi-Layer Rune Seal Generator (Phase 2 construction, Phase 5 expansion,
// Phase 7 faded backdrop & flattened isometric ground seal beneath Aegis Sage).
// Features 3 distinct counter-rotating rings, hexagram geometry, original golden
// runic inscriptions, and 4 synchronized orbiting mini-seals.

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
import type { AegisPaletteU32, AegisSageConfig } from './aegisSageConfig';

function drawEllipseArc(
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
  const steps = Math.max(32, Math.ceil(rx * sweep * 1.45));
  for (let i = 0; i <= steps; i++) {
    if (dashed && ((i >> 2) & 1) === 1) continue;
    const a = startAng + (i / steps) * sweep;
    const x = Math.round(cx + Math.cos(a) * rx);
    const y = Math.round(cy + Math.sin(a) * ry);
    putPixel(surface, x, y, color, alpha);
    if (glow > 0.02) addLight(surface, x, y, lightColor, glow);
  }
}

export interface RuneSealOptions {
  /** 0..1 progressive construction. */
  buildT: number;
  /** 1 = circular front-facing, ~0.32 = flattened isometric ground aura. */
  flatAspect?: number;
  scaleMul?: number;
  opacity?: number;
  /** 0..1 multiplier for ring rotation (0 stops inner ring right before unfolding). */
  spinFactor?: number;
  /** Extra core brightness pulse 0..1. */
  corePulse?: number;
}

export function renderRuneSeal(
  surface: PixelSurface,
  cx: number,
  cy: number,
  time: number,
  cfg: AegisSageConfig,
  pal: AegisPaletteU32,
  opts: RuneSealOptions,
): void {
  const alpha = (opts.opacity ?? 1) * clamp(opts.buildT * 2.5);
  if (alpha <= 0.02) return;

  const minDim = Math.min(surface.w, surface.h);
  const baseR = minDim * 0.30 * cfg.runeSealScale * (opts.scaleMul ?? 1);
  const aspect = opts.flatAspect ?? 1;
  const bt = clamp(opts.buildT);
  const spin = cfg.runeSpinSpeed * (cfg.reducedMotion ? 0.3 : 1) * (opts.spinFactor ?? 1);
  const glow = 0.36 * cfg.glowIntensity * alpha;
  const corePulse = clamp(opts.corePulse ?? 0);

  // Independent ring rotations: inner CW, middle CCW, outer slow CW
  const rotInner = time * 0.52 * spin;
  const rotMid = -time * 0.34 * spin;
  const rotOuter = time * 0.18 * spin;

  // 1. Luminous Celestial Core
  const coreR = baseR * 0.11 * easeOutCubic(clamp(bt / 0.22));
  fillDisc(surface, cx, cy, coreR, pal.illum, alpha * 0.9);
  fillDisc(surface, cx, cy, coreR * 0.55, pal.peak, alpha);
  addRadialGlow(surface, cx, cy, coreR * 3.2 + corePulse * 24, pal.highlight, (0.45 + corePulse * 0.5) * glow * 1.6);

  // 2. Inner Ring + inscribed 6-pointed celestial hexagram
  const rIn = baseR * 0.42;
  const inSweep = Math.PI * 2 * easeOutCubic(clamp((bt - 0.08) / 0.32));
  if (inSweep > 0.02) {
    drawEllipseArc(surface, cx, cy, rIn, rIn * aspect, rotInner, inSweep, pal.highlight, pal.illum, alpha * 0.92, glow * 0.8);
    drawEllipseArc(surface, cx, cy, rIn * 0.88, rIn * 0.88 * aspect, rotInner, inSweep, pal.gold, pal.gold, alpha * 0.65, glow * 0.35, true);

    if (bt > 0.28) {
      const hexA = alpha * easeOutCubic(clamp((bt - 0.28) / 0.25));
      for (let tri = 0; tri < 2; tri++) {
        for (let k = 0; k < 3; k++) {
          const a0 = rotInner + (tri * Math.PI) / 3 + (k * Math.PI * 2) / 3;
          const a1 = rotInner + (tri * Math.PI) / 3 + (((k + 1) % 3) * Math.PI * 2) / 3;
          drawLine(
            surface,
            cx + Math.cos(a0) * rIn * 0.86,
            cy + Math.sin(a0) * rIn * 0.86 * aspect,
            cx + Math.cos(a1) * rIn * 0.86,
            cy + Math.sin(a1) * rIn * 0.86 * aspect,
            tri === 0 ? pal.highlight : pal.gold,
            1,
            hexA * 0.78,
          );
        }
      }
    }
  }

  // 3. Middle Ring + sequential golden arcane rune glyphs (counter-rotating)
  if (bt > 0.25) {
    const rMid = baseR * 0.72;
    const midT = easeOutCubic(clamp((bt - 0.25) / 0.36));
    drawEllipseArc(surface, cx, cy, rMid, rMid * aspect, rotMid, Math.PI * 2 * midT, pal.illum, pal.highlight, alpha * 0.88, glow * 0.65);
    drawEllipseArc(surface, cx, cy, rMid * 0.86, rMid * 0.86 * aspect, rotMid, Math.PI * 2 * midT, pal.barrier, pal.illum, alpha * 0.75, glow * 0.4);

    // 12 original golden arcane rune markings illuminating individually around the band
    for (let k = 0; k < 12; k++) {
      const glyphT = clamp((bt - (0.34 + k * 0.03)) / 0.14);
      if (glyphT <= 0.02) continue;
      const a = rotMid + (k / 12) * Math.PI * 2;
      const gx = cx + Math.cos(a) * rMid * 0.93;
      const gy = cy + Math.sin(a) * rMid * 0.93 * aspect;
      const ga = alpha * glyphT;
      const col = mixU32(pal.gold, pal.peak, corePulse * 0.6);
      // Small angular arcane rune glyph (chevron / bar / diamond variation by index)
      if (k % 3 === 0) {
        drawLine(surface, gx - 2, gy - 2 * aspect, gx + 2, gy + 2 * aspect, col, 1, ga);
        drawLine(surface, gx + 2, gy - 2 * aspect, gx - 2, gy + 2 * aspect, col, 1, ga);
      } else if (k % 3 === 1) {
        drawLine(surface, gx - 2, gy, gx + 2, gy, col, 1, ga);
        putPixel(surface, gx, gy - 2 * aspect, pal.peak, ga);
        putPixel(surface, gx, gy + 2 * aspect, pal.peak, ga);
      } else {
        drawLine(surface, gx, gy - 2 * aspect, gx + 2, gy, col, 1, ga);
        drawLine(surface, gx + 2, gy, gx, gy + 2 * aspect, col, 1, ga);
        drawLine(surface, gx, gy + 2 * aspect, gx - 2, gy, col, 1, ga);
      }
      addLight(surface, gx, gy, pal.gold, ga * 0.35 * glow);
    }
  }

  // 4. Outer Celestial Ring + 4 smaller synchronized orbiting satellite seals
  if (bt > 0.48) {
    const rOut = baseR;
    const outT = easeOutCubic(clamp((bt - 0.48) / 0.38));
    drawEllipseArc(surface, cx, cy, rOut, rOut * aspect, rotOuter, Math.PI * 2 * outT, pal.gold, pal.gold, alpha * 0.82, glow * 0.45);
    drawEllipseArc(surface, cx, cy, rOut * 1.06, rOut * 1.06 * aspect, -rotOuter, Math.PI * 2 * outT, pal.highlight, pal.illum, alpha * 0.55, glow * 0.3, true);

    if (bt > 0.64 && aspect > 0.5) {
      const satA = alpha * easeOutCubic(clamp((bt - 0.64) / 0.32));
      const satR = baseR * 0.14;
      for (let k = 0; k < 4; k++) {
        const a = rotOuter + Math.PI * 0.25 + (k * Math.PI) / 2;
        const sx = cx + Math.cos(a) * rOut * 1.04;
        const sy = cy + Math.sin(a) * rOut * 1.04 * aspect;
        drawEllipseArc(surface, sx, sy, satR, satR * aspect, -rotInner * 1.4, Math.PI * 2, pal.highlight, pal.illum, satA * 0.85, glow * 0.5);
        putPixel(surface, sx, sy, pal.gold, satA);
      }
    }
  }
}
