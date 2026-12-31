// Effect D: Dragon-to-Energy Transformation & Convergence (Phase 4 — Draconic Convergence).
// Emits curved golden-orange energy ribbons and ember streams directly from the dissolving
// spectral dragon's position, spiraling upward into the upper-center spear manifestation point.

import { clamp, easeInOutCubic, randHash } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  drawPixelLine,
  drawSparkle,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledDragoonPalette } from './dragoonConfig';

export interface ConvergenceParams {
  /** Dragon's dissolving origin coordinates. */
  sourceX: number;
  sourceY: number;
  /** Target spear manifestation center above the screen midpoint. */
  targetX: number;
  targetY: number;
  /** 0..1 across Phase 4 (Draconic Convergence). */
  progress: number;
  /** Convergence glow/ribbon intensity multiplier. */
  intensity: number;
  /** Current timestamp. */
  time: number;
  /** Deterministic seed. */
  seed: number;
}

export function renderDragonEnergyConvergence(
  surface: PixelSurface,
  palette: CompiledDragoonPalette,
  p: ConvergenceParams,
): void {
  const prog = clamp(p.progress);
  if (prog <= 0.01) return;

  const glow = clamp(p.intensity, 0.2, 1.8);
  const fade = prog < 0.85 ? 1 : clamp(1 - (prog - 0.85) / 0.15);

  // 1. 6 spiraling golden-orange energy ribbons streaming from dragon -> spear target
  const ribbonCount = 6;
  const segs = 18;
  for (let r = 0; r < ribbonCount; r++) {
    const delay = (r / ribbonCount) * 0.22;
    const localT = clamp((prog - delay) / Math.max(0.2, 0.85 - delay));
    if (localT <= 0.01) continue;

    const headU = easeInOutCubic(localT);
    const tailU = Math.max(0, headU - 0.48);
    const spiralDir = r % 2 === 0 ? 1 : -1;
    const archSpread = (26 + r * 14) * spiralDir;

    let prevX = 0;
    let prevY = 0;
    let hasPrev = false;

    for (let s = 0; s <= segs; s++) {
      const f = s / segs;
      const u = tailU + (headU - tailU) * f;
      const bx = p.sourceX + (p.targetX - p.sourceX) * u;
      const by = p.sourceY + (p.targetY - p.sourceY) * u;
      const swirl = Math.sin(u * Math.PI * 2.5 + p.time * 6 + r * 1.1) * archSpread * Math.sin(u * Math.PI);
      const lift = -Math.sin(u * Math.PI) * 34;
      const x = bx + swirl;
      const y = by + lift;

      if (hasPrev) {
        const col = f > 0.72 ? palette.peakImpact : f > 0.42 ? palette.energyHighlight : palette.goldenFlame;
        drawPixelLine(
          surface,
          prevX,
          prevY,
          x,
          y,
          col,
          f * fade,
          palette.dragonfire,
          (0.4 + 0.45 * f) * fade * glow,
        );
      }
      prevX = x;
      prevY = y;
      hasPrev = true;
    }

    if (hasPrev && headU < 0.98) {
      drawSparkle(surface, prevX, prevY, 2, palette.peakImpact, palette.goldenFlame, 0.7 * fade * glow);
    }
  }

  // 2. Concentrating ember swarm pulled into the spear axis
  const emberCount = 34;
  for (let i = 0; i < emberCount; i++) {
    const u = (prog * 1.45 + randHash(p.seed, i, 3)) % 1;
    const easeU = easeInOutCubic(u);
    const sx = p.sourceX + (randHash(p.seed, i, 7) * 2 - 1) * 70;
    const sy = p.sourceY + (randHash(p.seed, i, 11) * 2 - 1) * 45;
    const x = sx + (p.targetX - sx) * easeU;
    const y = sy + (p.targetY - sy) * easeU;
    const a = Math.sin(u * Math.PI) * fade;
    putPixel(surface, x, y, i % 3 === 0 ? palette.energyHighlight : palette.goldenFlame, a);
    addLight(surface, x, y, palette.dragonfire, 0.4 * a * glow);
  }

  // 3. Building golden halo at the spear manifestation point
  addRadialGlow(
    surface,
    p.targetX,
    p.targetY,
    24 + 44 * prog,
    palette.goldenFlame,
    0.58 * prog * fade * glow,
  );
}
