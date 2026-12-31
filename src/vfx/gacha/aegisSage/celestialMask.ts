// Celestial Concealment Mask (Phase 5 expansion -> Phase 6 lotus reveal).
// Provides a matching deep-sapphire celestial veil beneath the translucent barrier
// panels, guaranteeing 100% fullscreen opacity during the scene switch (~3.62s)
// before opening in a symmetrical 6-petal geometric lotus contour synchronized with
// the unfolding hexagonal barriers.

import { clamp, easeInOutCubic, easeOutCubic } from '../shared/seededRandom';
import { BAYER4, PixelSurface, addLight, mixU32 } from '../shared/screenEffects';
import type { AegisPaletteU32, AegisSageConfig } from './aegisSageConfig';

export interface CelestialMaskState {
  /** 0..1 fullscreen opacity coverage (guaranteed 1.0 at scene switch). */
  coverage: number;
  /** True once 100% concealment is achieved and the underlying scene can switch. */
  readyForSceneSwitch: boolean;
  /** 0..1 lotus opening progress in Phase 6. */
  openProgress: number;
}

export function renderCelestialMask(
  surface: PixelSurface,
  time: number,
  p5Start: number,
  p5End: number,
  p6End: number,
  cfg: AegisSageConfig,
  pal: AegisPaletteU32,
): CelestialMaskState {
  const { w, h } = surface;
  if (time < p5Start || time > p6End + 0.12) {
    return {
      coverage: 0,
      readyForSceneSwitch: time >= p5End - 0.2,
      openProgress: time > p6End ? 1 : 0,
    };
  }

  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxDist = Math.hypot(w * 0.55, h * 0.55);

  const expDur = Math.max(0.15, p5End - p5Start);
  const expandT = easeOutCubic(clamp(((time - p5Start) / (expDur * 0.68)) * cfg.expansionSpeed));
  const openT = time <= p5End
    ? 0
    : easeInOutCubic(clamp(((time - p5End) / Math.max(0.15, p6End - p5End)) * cfg.unfoldSpeed));

  const readyForSceneSwitch = time >= p5Start + expDur * 0.66;

  // Guaranteed 100% seamless sapphire concealment window during scene switch
  if (time >= p5Start + expDur * 0.65 && time <= p5End + 0.04) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const dy = y - cy;
      for (let x = 0; x < w; x++) {
        const d = Math.hypot(x - cx, dy) / maxDist;
        const col = d < 0.35 ? pal.sapphire : d < 0.72 ? pal.shadow : pal.dark;
        surface.color[row + x] = col;
      }
    }
    return { coverage: 1, readyForSceneSwitch: true, openProgress: 0 };
  }

  // Geometric 6-petal celestial lotus contour expanding in Phase 5 & opening in Phase 6
  const outerR = expandT * maxDist * 1.24;
  const openR = openT * maxDist * 1.18;
  let covered = 0;
  const total = Math.ceil(w / 2) * Math.ceil(h / 2);

  for (let y = 0; y < h; y += 2) {
    const dy = y - cy;
    for (let x = 0; x < w; x += 2) {
      const dx = x - cx;
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // 6-fold symmetrical lotus petal modulation
      const petalMod = 1 + 0.14 * Math.cos(ang * 6 + openT * 0.9);
      const effDist = dist / petalMod;

      if (effDist > outerR) continue;
      if (openT > 0 && effDist < openR) continue;

      const edge =
        openT > 0
          ? clamp((effDist - openR) / 24)
          : clamp((outerR - effDist) / 24);
      if (edge < 0.96 && edge <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;

      const isRim = openT > 0 && effDist < openR + 10;
      const col = isRim
        ? mixU32(pal.highlight, pal.gold, 0.35)
        : effDist < maxDist * 0.45
          ? pal.sapphire
          : pal.shadow;

      const idx = y * w + x;
      surface.color[idx] = col;
      if (x + 1 < w) surface.color[idx + 1] = col;
      if (y + 1 < h) {
        surface.color[idx + w] = col;
        if (x + 1 < w) surface.color[idx + w + 1] = col;
      }
      if (isRim) {
        addLight(surface, x, y, pal.highlight, 0.55 * cfg.glowIntensity);
      }
      covered++;
    }
  }

  return {
    coverage: clamp(covered / Math.max(1, total)),
    readyForSceneSwitch,
    openProgress: openT,
  };
}
