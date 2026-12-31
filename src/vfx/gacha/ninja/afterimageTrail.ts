// Afterimage Trail Renderer (Phase 3 — Phantom Movement).
// Renders progressively fading, directionally stretched dark-blue/silver Ninja
// silhouette afterimages positioned directly along the actual dash trajectory.

import { clamp } from '../shared/seededRandom';
import type { PixelSurface } from '../shared/screenEffects';
import type { NinjaConfig, NinjaPaletteU32 } from './ninjaConfig';
import { NinjaSilhouetteMaskSet, renderNinjaSilhouette } from './shadowClones';

export interface AfterimageSample {
  x: number;
  y: number;
  facing: -1 | 1;
  /** 0 = freshest (closest to active ninja), 1 = oldest tail ghost. */
  ageRatio: number;
  scale: number;
}

export function renderAfterimageTrail(
  surface: PixelSurface,
  samples: readonly AfterimageSample[],
  cfg: NinjaConfig,
  pal: NinjaPaletteU32,
  time: number,
  seed: number,
  masks?: NinjaSilhouetteMaskSet,
): void {
  if (samples.length === 0) return;

  // Render oldest -> newest so fresher afterimages layer cleanly over faded tails
  for (let i = samples.length - 1; i >= 0; i--) {
    const sp = samples[i];
    const fade = Math.pow(clamp(1 - sp.ageRatio), 1.45);
    const alpha = fade * (cfg.reducedMotion ? 0.35 : 0.62) * cfg.cloneOpacity;
    if (alpha <= 0.04) continue;

    renderNinjaSilhouette(surface, sp.x, sp.y, sp.scale, sp.facing, 'dash', alpha, pal, {
      tintColor: sp.ageRatio > 0.55 ? pal.midnight : pal.silhouette,
      rimColor: sp.ageRatio > 0.5 ? pal.phantom : pal.steel,
      seed: seed + i * 43,
      time,
      stretchX: cfg.reducedMotion ? 1 : 1.06 + sp.ageRatio * 0.16,
      masks,
    });
  }
}
