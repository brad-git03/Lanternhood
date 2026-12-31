// Precision Lunge Controller (Phases 3–5).
// Uses the real Lanternhood Fencer 96x96 sprite alpha masks (en-garde, piercing-lunge,
// riposte) to render refined dark-navy silhouettes with crisp silver 1px rim outlines
// for Phase 3's measured feint, Phase 4's rapid lunge-and-withdraw thrusts, and Phase 5's
// poised riposte stance.

import { clamp, easeInOutCubic, easeOutCubic } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
  addLight,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { FencerConfig, FencerPaletteU32 } from './fencerConfig';
import { getPrecisionThrustSpecs } from './thrustRenderer';

export type FencerPose = 'enGarde' | 'lunge' | 'riposte';

export interface FencerSilhouetteMask {
  readonly width: number;
  readonly height: number;
  readonly anchorX: number;
  readonly anchorY: number;
  /** 0 = transparent, 1 = interior silhouette, 2 = outer 1px rim edge. */
  readonly pixels: Uint8Array;
}

export type FencerSilhouetteMaskSet = Partial<Record<FencerPose, FencerSilhouetteMask>>;

/** Extract a crisp pixel-art silhouette + 1px rim mask from a real Fencer spritesheet. */
export function extractFencerSilhouetteMask(
  img: HTMLImageElement,
  frameWidth = 96,
  frameHeight = 96,
  frameIndex = 0,
  rowIndex = 0,
  anchorX = 48,
  anchorY = 70,
): FencerSilhouetteMask | null {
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

  const alphaMask = new Uint8Array(frameWidth * frameHeight);
  for (let i = 0; i < frameWidth * frameHeight; i++) {
    alphaMask[i] = data[i * 4 + 3] > 32 ? 1 : 0;
  }

  const pixels = new Uint8Array(frameWidth * frameHeight);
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
    }
  }

  return { width: frameWidth, height: frameHeight, anchorX, anchorY, pixels };
}

export function renderFencerSilhouette(
  surface: PixelSurface,
  cx: number,
  cy: number,
  scale: number,
  facing: -1 | 1,
  pose: FencerPose,
  alpha: number,
  pal: FencerPaletteU32,
  masks?: FencerSilhouetteMaskSet,
  rimOverride?: number,
): void {
  if (alpha <= 0.03) return;
  const mask = masks?.[pose] ?? masks?.enGarde;
  const rimCol = rimOverride ?? pal.silver;
  const bodyCol = pal.dark;
  const upperCol = mixU32(pal.dark, pal.navy, 0.65);

  if (mask) {
    const drawW = Math.round(mask.width * scale);
    const drawH = Math.round(mask.height * scale);
    const left = Math.round(cx - (mask.anchorX / mask.width) * drawW);
    const top = Math.round(cy - (mask.anchorY / mask.height) * drawH);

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

        const kind = mask.pixels[rowOff + sx];
        if (!kind) continue;
        if (alpha < 0.96 && alpha <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;

        const isRim = kind === 2;
        const col = isRim ? rimCol : sy < mask.height * 0.45 ? upperCol : bodyCol;
        putPixel(surface, x, y, col, 1);
        if (isRim) addLight(surface, x, y, pal.blade, 0.25 * alpha);
      }
    }
    return;
  }

  // Headless Node test fallback
  drawLine(surface, cx - 10, cy, cx + 10, cy, rimCol, 1, alpha);
}

/** Render Phase 3 measured feint + Phase 4 rapid lunge-and-withdraw silhouettes. */
export function renderPrecisionLunges(
  surface: PixelSurface,
  time: number,
  p3Start: number,
  p3End: number,
  cfg: FencerConfig,
  pal: FencerPaletteU32,
  masks?: FencerSilhouetteMaskSet,
): void {
  const { w, h } = surface;
  const spriteScale = (Math.min(w, h) / 360) * 1.95;

  // 1. Phase 3: The Duelist's Feint (controlled step from left -> withdraw -> subtle right afterimage)
  if (time >= p3Start && time <= p3End + 0.12) {
    const t = clamp((time - p3Start) / Math.max(0.1, p3End - p3Start));
    // First feint on left (0..0.62)
    if (t < 0.68) {
      const u = clamp(t / 0.62);
      const step = Math.sin(u * Math.PI);
      const fx = w * (0.20 + step * 0.12);
      const fy = h * 0.64;
      renderFencerSilhouette(surface, fx, fy, spriteScale, 1, 'enGarde', step * 0.85, pal, masks, pal.silver);
      // Thin metallic anticipation line toward first target
      drawLine(surface, fx + 18, fy - 24, w * 0.34, h * 0.30, pal.steel, 1, step * 0.42);
    }
    // Second subtle afterimage measuring from right (0.45..1.0)
    if (t > 0.42) {
      const u = clamp((t - 0.42) / 0.58);
      const env = Math.sin(u * Math.PI);
      const rx = w * (0.78 - env * 0.08);
      const ry = h * 0.64;
      renderFencerSilhouette(surface, rx, ry, spriteScale, -1, 'enGarde', env * 0.58, pal, masks, pal.gold);
    }
  }

  // 2. Phase 4: Brief rapid lunge-and-withdraw silhouettes synced to each of the 3 thrusts
  const specs = getPrecisionThrustSpecs();
  const spd = clamp(cfg.lungeSpeed, 0.5, 2.0);
  for (const s of specs) {
    if (cfg.testThrustIndex > 0 && s.index !== cfg.testThrustIndex) continue;
    const dur = (s.hitAt - s.startAt) / spd;
    const age = time - s.startAt;
    const totalWindow = dur + 0.16;
    if (age < 0 || age > totalWindow) continue;

    const ex = s.endNx * w;
    const ey = s.endNy * h;
    const sx = s.startNx * w;
    const sy = s.startNy * h;
    const facing: -1 | 1 = ex >= sx ? 1 : -1;

    // Fast forward extension (0..dur) -> crisp immediate withdrawal (dur..totalWindow)
    const ext = age <= dur
      ? easeOutCubic(clamp(age / dur))
      : 1 - easeInOutCubic(clamp((age - dur) / 0.16));
    const px = sx + (ex - sx) * (0.35 + ext * 0.42);
    const py = sy + (ey - sy) * (0.35 + ext * 0.42) + 20;
    const a = ext * 0.88;
    const rim = s.accent === 'gold' ? pal.gold : pal.blade;
    renderFencerSilhouette(surface, px, py, spriteScale * 0.92, facing, 'lunge', a, pal, masks, rim);
  }
}
