// Effect F: Accelerated Heaven-Piercing Spear Descent (Phase 5).
// Suspends the oversized spectral spear briefly in mid-air while charging its spearhead,
// then accelerates it nonlinearly (t^3.4) straight into the exact ground impact point
// with golden-orange speed trails, spiraling flames, and downward-dragged embers.

import { clamp, randHash } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  drawPixelLine,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledDragoonPalette } from './dragoonConfig';
import { renderSpectralSpear } from './spectralSpear';

export interface SpearDescentParams {
  cx: number;
  impactY: number;
  /** 0..1 across Phase 5 (Heaven-Piercing Descent). */
  progress: number;
  spearScale: number;
  startHeightScale: number;
  accelPower: number;
  time: number;
  seed: number;
}

/** Deterministic spear tip Y calculation (shared so impact timing is frame-rate independent). */
export function computeSpearTipY(
  height: number,
  impactY: number,
  progress: number,
  startHeightScale: number,
  accelPower: number,
): { tipY: number; velocityNorm: number; suspended: boolean } {
  const hoverY = height * (0.34 - 0.14 * clamp(startHeightScale - 1, -0.5, 0.6));
  const suspendFrac = 0.28;
  if (progress <= suspendFrac) {
    // Brief dramatic aerial suspension with tiny upward anticipation lift
    const lift = Math.sin((progress / suspendFrac) * Math.PI) * 8;
    return { tipY: hoverY - lift, velocityNorm: 0, suspended: true };
  }
  const dropT = clamp((progress - suspendFrac) / (1 - suspendFrac));
  const exp = 2.6 + clamp(accelPower, 0.4, 2.0) * 0.9;
  const curved = Math.pow(dropT, exp);
  const tipY = hoverY + (impactY - hoverY) * curved;
  const velocityNorm = clamp(exp * Math.pow(dropT, exp - 1) / exp);
  return { tipY, velocityNorm, suspended: false };
}

export function renderSpearDescent(
  surface: PixelSurface,
  palette: CompiledDragoonPalette,
  p: SpearDescentParams,
): { tipY: number; velocityNorm: number } {
  const h = surface.h;
  const state = computeSpearTipY(h, p.impactY, p.progress, p.startHeightScale, p.accelPower);

  // 1. Long vertical golden-orange speed trails & compressed air cone behind the accelerating spear
  if (!state.suspended && state.velocityNorm > 0.04) {
    const trailLen = Math.round(h * (0.28 + 0.65 * state.velocityNorm));
    const spreadW = Math.round(28 * clamp(p.spearScale, 0.5, 1.6));
    const streakCount = 12;

    for (let i = 0; i < streakCount; i++) {
      const offX = ((i / (streakCount - 1)) * 2 - 1) * spreadW;
      const lenMul = 0.45 + 0.55 * (1 - Math.abs(offX) / (spreadW + 1));
      const y1 = state.tipY - 12;
      const y0 = Math.max(0, y1 - trailLen * lenMul);
      const col = Math.abs(offX) < spreadW * 0.35 ? palette.energyHighlight : palette.dragonfire;
      drawPixelLine(
        surface,
        p.cx + offX,
        y0,
        p.cx + offX,
        y1,
        col,
        0.78 * state.velocityNorm,
        palette.goldenFlame,
        0.52 * state.velocityNorm,
      );
    }

    // Compressed air & heat chevron around spearhead
    const coneW = 18 + 18 * state.velocityNorm;
    const coneH = 26 + 16 * state.velocityNorm;
    drawPixelLine(
      surface,
      p.cx,
      state.tipY + 2,
      p.cx - coneW,
      state.tipY - coneH,
      palette.peakImpact,
      0.85 * state.velocityNorm,
      palette.goldenFlame,
      0.65 * state.velocityNorm,
    );
    drawPixelLine(
      surface,
      p.cx,
      state.tipY + 2,
      p.cx + coneW,
      state.tipY - coneH,
      palette.peakImpact,
      0.85 * state.velocityNorm,
      palette.goldenFlame,
      0.65 * state.velocityNorm,
    );
  }

  // 2. Embers dragged downward along the falling airstream
  const emberCount = 26;
  for (let i = 0; i < emberCount; i++) {
    const ex = p.cx + (randHash(p.seed, i, 3) * 2 - 1) * 64;
    const ey = ((randHash(p.seed, i, 7) * h + p.progress * h * 1.45) % h + h) % h;
    const streak = 3 + Math.round(12 * state.velocityNorm);
    drawPixelLine(
      surface,
      ex,
      ey - streak,
      ex,
      ey,
      i % 2 === 0 ? palette.goldenFlame : palette.dragonfire,
      0.8,
      palette.dragonfire,
      0.35,
    );
    putPixel(surface, ex, ey, palette.energyHighlight, 0.85);
    addLight(surface, ex, ey, palette.goldenFlame, 0.35);
  }

  // 3. Render the descending oversized spectral spear itself
  renderSpectralSpear(surface, palette, {
    cx: p.cx,
    tipY: state.tipY,
    scale: p.spearScale,
    construct: 1,
    charge: state.suspended ? 0.5 + 0.5 * (p.progress / 0.28) : 1.0,
    time: p.time,
    opacity: 1,
  });

  // 4. Target-ground anticipation glow building right under impactY
  if (p.progress > 0.45) {
    const g = (p.progress - 0.45) / 0.55;
    addRadialGlow(surface, p.cx, p.impactY, 16 + 38 * g, palette.dragonfire, 0.55 * g);
  }

  return { tipY: state.tipY, velocityNorm: state.velocityNorm };
}
