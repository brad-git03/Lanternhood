// Shadow Clone Generator (Phase 1 brief vanish, Phase 2 staggered replication,
// Phase 5 central decoy). Renders crisp hooded shinobi pixel-art silhouettes with
// flowing scarves, silver rim highlights, and compact smoke poof bursts.

import { clamp, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { NinjaConfig, NinjaPaletteU32 } from './ninjaConfig';

export type NinjaPose = 'ready' | 'crouch' | 'dash';

/** Pre-extracted 48x48 pixel alpha mask of the real Lanternhood Ninja sprite. */
export interface NinjaSilhouetteMask {
  readonly width: number;
  readonly height: number;
  readonly anchorX: number;
  readonly anchorY: number;
  /** 0 = empty, 1 = interior shadow body, 2 = outer 1px rim edge. */
  readonly pixels: Uint8Array;
  /** Approximate distance (0..1) from outer silhouette edge for smooth dissolve. */
  readonly edgeDist: Float32Array;
}

export type NinjaSilhouetteMaskSet = Partial<Record<NinjaPose, NinjaSilhouetteMask>>;

/** Extract a crisp pixel-art silhouette + rim-edge mask from a real Ninja spritesheet. */
export function extractNinjaSilhouetteMask(
  img: HTMLImageElement,
  frameWidth = 48,
  frameHeight = 48,
  frameIndex = 0,
  rowIndex = 0,
  anchorX = 24,
  anchorY = 45,
): NinjaSilhouetteMask | null {
  if (typeof document === 'undefined' || !img.width || !img.height) return null;
  const c = document.createElement('canvas');
  c.width = frameWidth;
  c.height = frameHeight;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const cols = Math.max(1, Math.floor(img.width / frameWidth));
  const fx = (frameIndex % cols) * frameWidth;
  const fy = rowIndex * frameHeight;
  ctx.clearRect(0, 0, frameWidth, frameHeight);
  ctx.drawImage(img, fx, fy, frameWidth, frameHeight, 0, 0, frameWidth, frameHeight);
  const data = ctx.getImageData(0, 0, frameWidth, frameHeight).data;

  const pixels = new Uint8Array(frameWidth * frameHeight);
  const alphaMask = new Uint8Array(frameWidth * frameHeight);
  for (let i = 0; i < frameWidth * frameHeight; i++) {
    alphaMask[i] = data[i * 4 + 3] > 32 ? 1 : 0;
  }

  // Classify interior (1) vs 1px rim edge (2)
  const edgeDist = new Float32Array(frameWidth * frameHeight);
  for (let y = 0; y < frameHeight; y++) {
    for (let x = 0; x < frameWidth; x++) {
      const idx = y * frameWidth + x;
      if (!alphaMask[idx]) continue;
      const isEdge =
        x === 0 ||
        y === 0 ||
        x === frameWidth - 1 ||
        y === frameHeight - 1 ||
        !alphaMask[idx - 1] ||
        !alphaMask[idx + 1] ||
        !alphaMask[idx - frameWidth] ||
        !alphaMask[idx + frameWidth];
      pixels[idx] = isEdge ? 2 : 1;

      // Distance from sprite bounding center for clean edge-inward dissolve
      const nx = (x - anchorX) / (frameWidth * 0.42);
      const ny = (y - (anchorY - 16)) / (frameHeight * 0.45);
      edgeDist[idx] = isEdge ? 1.0 : clamp(Math.hypot(nx, ny));
    }
  }

  return { width: frameWidth, height: frameHeight, anchorX, anchorY, pixels, edgeDist };
}

export interface ShadowCloneSpec {
  id: string;
  /** Normalized viewport position (0..1). */
  nx: number;
  ny: number;
  facing: -1 | 1;
  pose: NinjaPose;
  scale: number;
  spawnAt: number;
  vanishAt: number;
  /** Depth layer: 'back' or 'front'. */
  layer: 'back' | 'front';
}

export function getShadowCloneSchedule(cfg: NinjaConfig): ShadowCloneSpec[] {
  const all: ShadowCloneSpec[] = [
    // Phase 1: Brief mysterious central silhouette that vanishes in a fast smoke burst
    {
      id: 'p1-center-vanish',
      nx: 0.50,
      ny: 0.54,
      facing: 1,
      pose: 'ready',
      scale: 1.12,
      spawnAt: 0.14,
      vanishAt: 0.44,
      layer: 'front',
    },
    // Phase 2: Staggered Shadow Replication decoys (different timings, poses, depths)
    {
      id: 'clone-ul',
      nx: 0.24,
      ny: 0.36,
      facing: 1,
      pose: 'crouch',
      scale: 0.92,
      spawnAt: 0.64,
      vanishAt: 1.32,
      layer: 'back',
    },
    {
      id: 'clone-ur',
      nx: 0.76,
      ny: 0.34,
      facing: -1,
      pose: 'ready',
      scale: 0.95,
      spawnAt: 0.78,
      vanishAt: 1.18, // vanishes early to create misdirection
      layer: 'back',
    },
    {
      id: 'clone-ll',
      nx: 0.28,
      ny: 0.68,
      facing: 1,
      pose: 'dash',
      scale: 1.08,
      spawnAt: 0.90,
      vanishAt: 1.44,
      layer: 'front',
    },
    {
      id: 'clone-lr',
      nx: 0.72,
      ny: 0.66,
      facing: -1,
      pose: 'crouch',
      scale: 1.06,
      spawnAt: 1.02,
      vanishAt: 1.46,
      layer: 'front',
    },
    {
      id: 'clone-center',
      nx: 0.50,
      ny: 0.52,
      facing: 1,
      pose: 'ready',
      scale: 1.16,
      spawnAt: 1.14,
      vanishAt: 1.50,
      layer: 'front',
    },
  ];
  // Always keep Phase 1 intro clone + up to cfg.cloneCount Phase 2 clones
  const p2Count = clamp(Math.round(cfg.cloneCount), 1, 5);
  return [all[0], ...all.slice(1, 1 + p2Count)];
}

/** Draw a compact irregular pixel-art smoke poof when a clone spawns or vanishes. */
export function renderSmokePoof(
  surface: PixelSurface,
  cx: number,
  cy: number,
  age: number,
  duration: number,
  scale: number,
  seed: number,
  pal: NinjaPaletteU32,
): void {
  if (age < 0 || age > duration) return;
  const t = age / duration;
  const k = 1 - t;
  const count = 11;
  for (let i = 0; i < count; i++) {
    const ang = randHash(seed + i * 29) * Math.PI * 2;
    const radial = (2 + easeOutCubic(t) * (10 + randHash(seed + i * 47) * 18)) * scale;
    const pr = (3.5 + k * (4.5 + randHash(seed + i * 71) * 4.5)) * scale;
    const px = cx + Math.cos(ang) * radial;
    const py = cy + Math.sin(ang) * radial * 0.8 - t * 8 * scale;
    const col = i % 3 === 0 ? pal.silhouette : i % 2 === 0 ? pal.midnight : pal.shadow;
    fillDisc(surface, px, py, pr, col, k * 0.72);
    if (i % 4 === 0) {
      putPixel(surface, px - pr * 0.35, py - pr * 0.35, pal.moonlit, k * 0.55);
    }
  }
  if (t < 0.32) {
    addRadialGlow(surface, cx, cy, 18 * scale, pal.steel, (1 - t / 0.32) * 0.38);
  }
}

/**
 * Draw the real Lanternhood Ninja's pixel-art shadow silhouette (sampled from the
 * actual Ninja spritesheet mask) with midnight-blue interior shading, crisp silver
 * rim edges, directional horizontal flipping, optional dash stretch, and pixel-by-pixel
 * edge dissolution. Falls back cleanly if masks haven't loaded yet (e.g. Node tests).
 */
export function renderNinjaSilhouette(
  surface: PixelSurface,
  cx: number,
  cy: number,
  scale: number,
  facing: -1 | 1,
  pose: NinjaPose,
  alpha: number,
  pal: NinjaPaletteU32,
  opts: {
    tintColor?: number;
    rimColor?: number;
    dissolve?: number; // 0 = solid, 1 = fully dissolved from edges
    seed?: number;
    time?: number;
    stretchX?: number;
    masks?: NinjaSilhouetteMaskSet;
  } = {},
): void {
  if (alpha <= 0.02) return;
  const mask = opts.masks?.[pose] ?? opts.masks?.ready;
  const bodyCol = opts.tintColor ?? pal.dark;
  const innerShadeCol = mixU32(bodyCol, pal.midnight, 0.52);
  const rimCol = opts.rimColor ?? pal.moonlit;
  const dissolve = clamp(opts.dissolve ?? 0);
  const seed = opts.seed ?? 11;
  const sxMul = opts.stretchX ?? 1;

  if (mask) {
    // Match visual size of the actual revealed Ninja sprite (~scale * 1.95x of 48x48)
    const pixelScale = Math.max(1, scale * 1.72);
    const drawW = Math.round(mask.width * pixelScale * sxMul);
    const drawH = Math.round(mask.height * pixelScale);
    const footY = cy + 16 * scale;
    const left = Math.round(cx - (mask.anchorX / mask.width) * drawW);
    const top = Math.round(footY - (mask.anchorY / mask.height) * drawH);

    const x0 = Math.max(0, left);
    const x1 = Math.min(surface.w - 1, left + drawW - 1);
    const y0 = Math.max(0, top);
    const y1 = Math.min(surface.h - 1, top + drawH - 1);

    for (let y = y0; y <= y1; y++) {
      const sy = Math.min(mask.height - 1, Math.floor(((y - top) / drawH) * mask.height));
      const rowOff = sy * mask.width;
      for (let x = x0; x <= x1; x++) {
        let sx = Math.min(mask.width - 1, Math.floor(((x - left) / drawW) * mask.width));
        if (facing === -1) sx = mask.width - 1 - sx;

        const mIdx = rowOff + sx;
        const kind = mask.pixels[mIdx];
        if (!kind) continue;

        // Edge-inward pixel dissolve for Shadow Substitution
        if (dissolve > 0.01) {
          const score = mask.edgeDist[mIdx] + randHash(seed + sx * 19 + sy * 53) * 0.45;
          if (score > 1.25 - dissolve * 1.45) continue;
        }

        if (alpha < 0.96 && alpha <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;

        const isRim = kind === 2;
        // Subtle vertical gradient inside the dark shadow silhouette so it has volume
        const isUpperShade = !isRim && sy < mask.height * 0.45;
        const col = isRim ? rimCol : isUpperShade ? innerShadeCol : bodyCol;

        putPixel(surface, x, y, col, 1);
        if (isRim) {
          addLight(surface, x, y, pal.steel, 0.30 * alpha);
        }
      }
    }
    return;
  }

  // Headless Node test fallback (minimal dark shadow marker)
  fillDisc(surface, cx, cy - 8 * scale, 9 * scale, bodyCol, alpha);
  drawLine(surface, cx - 8 * scale, cy - 12 * scale, cx + 8 * scale, cy - 12 * scale, rimCol, 1, alpha);
}

export function renderShadowClones(
  surface: PixelSurface,
  time: number,
  layer: 'back' | 'front',
  cfg: NinjaConfig,
  pal: NinjaPaletteU32,
  masks?: NinjaSilhouetteMaskSet,
): void {
  const { w, h } = surface;
  const minDim = Math.min(w, h);
  const baseScale = (minDim / 360) * 1.65;
  const clones = getShadowCloneSchedule(cfg);

  for (let i = 0; i < clones.length; i++) {
    const c = clones[i];
    if (c.layer !== layer) continue;

    const cx = c.nx * w;
    const cy = c.ny * h;
    const sc = baseScale * c.scale;

    // Compact spawn smoke poof
    const spawnAge = time - c.spawnAt;
    if (spawnAge >= 0 && spawnAge < 0.26) {
      renderSmokePoof(surface, cx, cy - 6 * sc, spawnAge, 0.26, sc * 0.78, cfg.seed + i * 191, pal);
    }

    // Compact vanish smoke poof
    const vanishAge = time - c.vanishAt;
    if (vanishAge >= 0 && vanishAge < 0.28) {
      renderSmokePoof(surface, cx, cy - 6 * sc, vanishAge, 0.28, sc * 0.92, cfg.seed + i * 277, pal);
    }

    // Clone visibility window
    if (time < c.spawnAt || time > c.vanishAt + 0.06) continue;
    const fadeIn = easeOutCubic(clamp((time - c.spawnAt) / 0.09));
    const fadeOut = time > c.vanishAt ? clamp(1 - (time - c.vanishAt) / 0.06) : 1;
    const alpha = fadeIn * fadeOut * cfg.cloneOpacity * (layer === 'back' ? 0.78 : 0.96);

    renderNinjaSilhouette(surface, cx, cy, sc, c.facing, c.pose, alpha, pal, {
      tintColor: layer === 'back' ? pal.shadow : pal.dark,
      rimColor: layer === 'back' ? pal.steel : pal.moonlit,
      seed: cfg.seed + i * 97,
      time,
      masks,
    });
  }
}
