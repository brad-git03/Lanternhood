// Procedural Smoke Simulator (Phase 5–6).
// Generates organic multi-lobed pixel-art volumetric smoke clusters with dark charcoal
// interiors, midnight-blue secondary shading, and subtle moonlit silver-blue rim edges.

import { clamp, randHash } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { NinjaConfig, NinjaPaletteU32 } from './ninjaConfig';

export interface SmokeCluster {
  id: number;
  /** Target normalized coordinates at full expansion. */
  targetNx: number;
  targetNy: number;
  /** Base radius fraction of min(w, h). */
  radiusFrac: number;
  /** Dispersal side (-1 left, +1 right). */
  side: -1 | 1;
  /** Upward curl factor during Phase 6 wind gust. */
  lift: number;
  speed: number;
  depth: number; // 0 = back, 1 = foreground
  lobePhase: number;
}

export function buildSmokeClusters(cfg: NinjaConfig): SmokeCluster[] {
  const qualScale = cfg.quality === 'low' ? 0.55 : cfg.quality === 'medium' ? 0.78 : 1;
  const count = clamp(Math.round(cfg.smokeClusterCount * qualScale), 14, 48);
  const clusters: SmokeCluster[] = [];

  for (let i = 0; i < count; i++) {
    // Distribute evenly across viewport using golden-angle spiral + jitter so no gaps remain
    const frac = (i + 0.5) / count;
    const ang = i * 2.399963 + randHash(cfg.seed + 8100 + i * 17) * 0.4;
    const r = Math.sqrt(frac) * 0.68;
    const nx = clamp(0.5 + Math.cos(ang) * r * 1.12, -0.08, 1.08);
    const ny = clamp(0.5 + Math.sin(ang) * r * 1.05, -0.08, 1.08);

    clusters.push({
      id: i,
      targetNx: nx,
      targetNy: ny,
      radiusFrac: 0.16 + randHash(cfg.seed + 8100 + i * 31) * 0.18,
      side: nx < 0.5 ? -1 : 1,
      lift: 0.35 + randHash(cfg.seed + 8100 + i * 53) * 0.85,
      speed: 0.72 + randHash(cfg.seed + 8100 + i * 71) * 0.58,
      depth: randHash(cfg.seed + 8100 + i * 97),
      lobePhase: randHash(cfg.seed + 8100 + i * 113) * Math.PI * 2,
    });
  }
  return clusters;
}

/** Rasterize one multi-lobed volumetric pixel-art smoke cluster. */
export function drawSmokeCluster(
  surface: PixelSurface,
  cx: number,
  cy: number,
  radius: number,
  phase: number,
  opacity: number,
  pal: NinjaPaletteU32,
): void {
  if (radius < 3 || opacity <= 0.03) return;
  const { w, h } = surface;
  const maxR = radius * 1.24;
  const x0 = Math.max(0, Math.floor(cx - maxR));
  const x1 = Math.min(w - 1, Math.ceil(cx + maxR));
  const y0 = Math.max(0, Math.floor(cy - maxR));
  const y1 = Math.min(h - 1, Math.ceil(cy + maxR));

  // Step by 2px for crisp chunky pixel-art volumetric cloud puffs & fast frame times
  for (let y = y0; y <= y1; y += 2) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x += 2) {
      const dx = x - cx;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) continue;

      const ang = Math.atan2(dy, dx);
      // Irregular billowing multi-lobe silhouette
      const lobe =
        1 +
        0.16 * Math.sin(ang * 4 + phase) +
        0.10 * Math.cos(ang * 7 - phase * 1.3);
      const effR = radius * lobe;
      if (dist > effR) continue;

      const u = dist / effR; // 0 core -> 1 outer edge
      const a = clamp((1 - u * 0.55) * opacity);
      if (a < 0.95 && a <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;

      // Top-left moonlit silver-blue rim, midnight-blue body, charcoal core
      const topLit = (-dx * 0.45 - dy * 0.88) / Math.max(1, dist);
      let col: number;
      if (u > 0.78 && topLit > 0.25) {
        col = mixU32(pal.steel, pal.moonlit, clamp(topLit));
      } else if (u > 0.62) {
        col = topLit > 0 ? pal.silhouette : pal.midnight;
      } else if (u > 0.34) {
        col = pal.midnight;
      } else {
        col = pal.shadow;
      }

      putPixel(surface, x, y, col, 1);
      if (x + 1 < w) putPixel(surface, x + 1, y, col, 1);
      if (y + 1 < h) {
        putPixel(surface, x, y + 1, col, 1);
        if (x + 1 < w) putPixel(surface, x + 1, y + 1, col, 1);
      }
    }
  }
}
