// Organic Foliage Concealment Mask (Phase 5 -> Phase 6).
// Precomputes overlapping organic leaf-canopy clusters that grow inward across the
// entire viewport during Phase 5, guaranteeing 100% fullscreen coverage at the
// scene-switch moment (~3.85s) so the old summoning room is completely hidden
// before the Sanctuary Opening parts them around the center in Phase 6!

import { SeededRandom, clamp, easeInOutCubic, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { DruidConfig, DruidPaletteU32 } from './druidConfig';

export interface CanopyPatch {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly distNorm: number; // 0 = screen center, 1 = screen corners
  readonly dirX: number;     // outward parting vector X
  readonly dirY: number;     // outward parting vector Y
  readonly shade: number;    // 0 = deep forest shadow, 1 = bright foliage
  readonly phase: number;
}

export interface FoliageMaskModel {
  readonly w: number;
  readonly h: number;
  readonly patches: readonly CanopyPatch[];
}

export function buildFoliageMask(
  w: number,
  h: number,
  cfg: DruidConfig,
): FoliageMaskModel {
  const rng = new SeededRandom(cfg.seed ^ 0x6b8d19);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxDist = Math.hypot(cx, cy);
  const patches: CanopyPatch[] = [];

  // Structured staggered grid + jitter guarantees zero uncovered gaps at full coverage
  const cols = cfg.quality === 'low' ? 11 : 15;
  const rows = cfg.quality === 'low' ? 7 : 10;
  const cellW = w / cols;
  const cellH = h / rows;
  const baseRadius = Math.hypot(cellW, cellH) * 0.72;
  let id = 0;

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const px = c * cellW + rng.range(-cellW * 0.28, cellW * 0.28);
      const py = r * cellH + rng.range(-cellH * 0.28, cellH * 0.28);
      const dx = px - cx;
      const dy = py - cy;
      const dist = Math.hypot(dx, dy);
      const len = Math.max(1, dist);
      patches.push({
        id: id++,
        x: px,
        y: py,
        radius: baseRadius * rng.range(0.92, 1.24),
        distNorm: clamp(dist / maxDist),
        dirX: dx / len,
        dirY: dy / len,
        shade: rng.next(),
        phase: rng.range(0, Math.PI * 2),
      });
    }
  }

  // Sort back-to-front so darker outer leaves sit behind brighter inner foliage
  patches.sort((a, b) => a.shade - b.shade);
  return { w, h, patches };
}

/**
 * Compute concealment state:
 * - `cover`: 0..1 organic fullscreen foliage growth (reaches 1.0 before scene switch at ~3.85s)
 * - `open`:  0..1 graceful parting around center in Phase 6 (4.00s..4.60s)
 */
export function getFoliageMaskState(
  time: number,
  p5Start: number,
  p5End: number,
  p6End: number,
  cfg: DruidConfig,
): { cover: number; open: number; fullyOpaque: boolean } {
  const coverDur = Math.max(0.1, (p5End - p5Start) * 0.68); // reaches 1.0 by ~3.78s
  const cover = time < p5Start ? 0 : easeOutCubic(clamp((time - p5Start) / coverDur));
  const openSpeed = clamp(cfg.openSpeed, 0.5, 1.8);
  const openDur = Math.max(0.1, (p6End - p5End) / openSpeed);
  const open = time <= p5End ? 0 : easeInOutCubic(clamp((time - p5End) / openDur));
  return {
    cover,
    open,
    fullyOpaque: cover >= 0.99 && open <= 0.01,
  };
}

export function renderFoliageConcealment(
  surface: PixelSurface,
  mask: FoliageMaskModel,
  time: number,
  p5Start: number,
  p5End: number,
  p6End: number,
  cfg: DruidConfig,
  pal: DruidPaletteU32,
): void {
  const { cover, open, fullyOpaque } = getFoliageMaskState(time, p5Start, p5End, p6End, cfg);
  if (cover <= 0.01 || open >= 0.995) return;

  const { w, h } = surface;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxDist = Math.hypot(cx, cy);
  const wind = cfg.reducedMotion ? 0.25 : cfg.windIntensity;

  // Guarantee 100% solid deep-forest backing during the critical scene-switch window
  // so no stray pixel of the old summoning room can ever bleed through!
  if (cover > 0.72 && open < 0.18) {
    const backA = clamp((cover - 0.72) / 0.22) * clamp(1 - open / 0.18);
    if (backA >= 0.99) {
      surface.color.fill(pal.dark);
    } else {
      const darkCol = pal.dark;
      for (let i = 0; i < surface.color.length; i++) {
        surface.color[i] = mixU32(surface.color[i], darkCol, backA);
      }
    }
  }

  // Opening aperture radius grows smoothly from center outward during Phase 6
  const openRadius = open * maxDist * 1.18;

  for (const p of mask.patches) {
    // Patches grow inward from edges toward center during Phase 5
    const growThreshold = (1 - p.distNorm) * 0.55;
    const localCover = easeOutCubic(clamp((cover - growThreshold) / 0.45));
    if (localCover <= 0.02) continue;

    // Graceful outward parting in Phase 6
    const push = open * (75 + (1 - p.distNorm) * 145);
    const swayX = Math.sin(time * 2.2 + p.phase) * 2.2 * wind;
    const swayY = Math.cos(time * 1.8 + p.phase) * 1.4 * wind;
    const px = p.x + p.dirX * push + swayX;
    const py = p.y + p.dirY * push + swayY;

    // Fade out patches once they clear past the expanding sanctuary opening
    const distFromCenter = Math.hypot(px - cx, py - cy);
    if (open > 0 && distFromCenter < openRadius - p.radius * 0.6) continue;
    const fadeOut = open > 0.7 ? clamp(1 - (open - 0.7) / 0.3) : 1;
    if (fadeOut <= 0.02) continue;

    const r = p.radius * (0.4 + localCover * 0.68);
    const baseCol =
      p.shade < 0.34
        ? pal.shadow
        : p.shade < 0.72
          ? pal.forest
          : pal.foliage;

    // Layered scalloped pixel-art leaf cluster
    fillDisc(surface, px, py, r, baseCol, fadeOut);
    fillDisc(surface, px - r * 0.28, py - r * 0.22, r * 0.62, mixU32(baseCol, pal.foliage, 0.45), fadeOut * 0.92);

    // Warm sunlit leaf-edge highlights along the parting rim in Phase 6!
    const nearRim = open > 0.02 && Math.abs(distFromCenter - openRadius) < r * 1.35;
    if (nearRim || p.shade > 0.82 || fullyOpaque) {
      const edgeCol = nearRim ? pal.sunlight : pal.nature;
      const edgeA = (nearRim ? 0.85 : 0.45) * fadeOut;
      putPixel(surface, px - r * 0.45, py - r * 0.35, edgeCol, edgeA);
      putPixel(surface, px + r * 0.32, py - r * 0.42, edgeCol, edgeA);
      if (nearRim) {
        addLight(surface, px, py, pal.sunlight, fadeOut * 0.26);
      }
    }
  }
}
