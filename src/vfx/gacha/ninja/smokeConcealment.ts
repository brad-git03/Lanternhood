// Fullscreen Smoke Concealment Mask (Phase 5 expansion -> Phase 6 directional reveal).
// Combines volumetric pixel-art smoke clusters with a matching dark midnight backing
// veil to guarantee 100% fullscreen scene concealment during the switch (~3.44s),
// then parts organically left & right with upward curling wisps under the wind gust.

import { clamp, easeInOutCubic, easeOutCubic } from '../shared/seededRandom';
import { BAYER4, PixelSurface, mixU32 } from '../shared/screenEffects';
import type { NinjaConfig, NinjaPaletteU32 } from './ninjaConfig';
import { SmokeCluster, drawSmokeCluster } from './smokeSimulator';

export interface ConcealmentState {
  /** 0..1 fullscreen opacity coverage (guaranteed 1.0 at scene switch). */
  coverage: number;
  /** 0..1 center-outward reveal opening progress in Phase 6. */
  openProgress: number;
}

export function renderSmokeConcealment(
  surface: PixelSurface,
  clusters: readonly SmokeCluster[],
  time: number,
  p5Start: number,
  p5End: number,
  p6End: number,
  cfg: NinjaConfig,
  pal: NinjaPaletteU32,
): ConcealmentState {
  const { w, h } = surface;
  const eruptStart = p5Start + (p5End - p5Start) * 0.28;
  if (time < eruptStart || time > p6End + 0.15) {
    return { coverage: 0, openProgress: time > p6End ? 1 : 0 };
  }

  const cx = w * 0.5;
  const cy = h * 0.52;
  const minDim = Math.min(w, h);
  const maxDist = Math.hypot(w * 0.56, h * 0.56);

  const expSpeed = clamp(cfg.smokeExpansionSpeed, 0.5, 2.0);
  const windMul = clamp(cfg.windIntensity, 0.5, 2.0);
  const density = clamp(cfg.smokeDensity, 0.5, 1.6);

  // Expansion: 0 -> 1 from eruptStart to p5End
  const expandT = easeOutCubic(clamp(((time - eruptStart) / Math.max(0.12, p5End - eruptStart)) * expSpeed));
  // Dispersal: 0 -> 1 across Phase 6 (p5End..p6End)
  const openT = time <= p5End
    ? 0
    : easeInOutCubic(clamp(((time - p5End) / Math.max(0.15, p6End - p5End)) * (0.85 + windMul * 0.25)));

  // 1. Underlying organic midnight-charcoal smoke backing veil (guarantees 0 gaps at switch!)
  const fullCoverWindow = time >= p5End - 0.14 && time <= p5End + 0.08;
  let coveredSamples = 0;
  const totalSamples = Math.ceil(w / 2) * Math.ceil(h / 2);

  if (fullCoverWindow) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const wave = Math.sin(x * 0.032 + time * 2.1) * Math.cos(y * 0.038 - time * 1.7) * 0.5 + 0.5;
        surface.color[row + x] = wave > 0.65 ? pal.midnight : wave > 0.25 ? pal.shadow : pal.dark;
      }
    }
    coveredSamples = totalSamples;
  } else {
    const outerR = expandT * maxDist * 1.28;
    const innerOpenR = openT * maxDist * 1.15;
    for (let y = 0; y < h; y += 2) {
      const dy = y - cy;
      for (let x = 0; x < w; x += 2) {
        const dx = x - cx;
        // Horizontally elliptical opening as wind parts the veil left & right
        const dist = Math.hypot(dx * 0.88, dy * 1.12);
        if (dist > outerR) continue;

        const swirl =
          Math.sin(x * 0.038 + time * 2.4) * 14 +
          Math.cos(y * 0.044 - time * 2.0) * 12;
        const effOpen = innerOpenR + swirl * 0.8;
        if (openT > 0 && dist < effOpen) continue;

        const feather =
          openT > 0
            ? clamp((dist - effOpen) / 34)
            : clamp((outerR - dist + swirl * 0.75) / 32);
        const a = clamp(feather * density * (1 - openT * 0.28));
        if (a <= 0.05) continue;
        if (a < 0.96 && a <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;

        const isEdge = openT > 0 && dist < effOpen + 16;
        const col = isEdge
          ? mixU32(pal.silhouette, pal.steel, 0.45)
          : swirl > 6
            ? pal.midnight
            : pal.shadow;
        const idx = y * w + x;
        surface.color[idx] = col;
        if (x + 1 < w) surface.color[idx + 1] = col;
        if (y + 1 < h) {
          surface.color[idx + w] = col;
          if (x + 1 < w) surface.color[idx + w + 1] = col;
        }
        coveredSamples++;
      }
    }
  }

  // 2. Layered volumetric multi-lobed smoke clusters erupting & parting left/right
  const clusterOpacity = clamp((1 - openT * 0.82) * density);
  if (clusterOpacity > 0.04) {
    for (const cl of clusters) {
      const tx = cl.targetNx * w;
      const ty = cl.targetNy * h;

      // Expand outward from center substitution point during Phase 5
      let px = cx + (tx - cx) * expandT;
      let py = cy + (ty - cy) * expandT;

      // Directional wind dispersal in Phase 6: left portion moves left, right moves right, wisps curl up
      if (openT > 0) {
        px += cl.side * openT * w * 0.62 * cl.speed * windMul;
        py -= openT * h * 0.26 * cl.lift + Math.sin(openT * Math.PI * 2 + cl.lobePhase) * 10;
      }

      const rad = cl.radiusFrac * minDim * (0.45 + 0.72 * expandT) * (1 - openT * 0.28);
      drawSmokeCluster(
        surface,
        px,
        py,
        rad,
        cl.lobePhase + time * 1.4,
        clusterOpacity * (0.78 + cl.depth * 0.22),
        pal,
      );
    }
  }

  return {
    coverage: clamp(coveredSamples / Math.max(1, totalSamples)),
    openProgress: openT,
  };
}
