// Pixel-buffer screen effects: desaturation/darkening, vignette, camera zoom/shake,
// radial shockwaves, localized flashes, and PixelFX-style pixel drawing primitives.

import { clamp, randHash } from './seededRandom';

/** 4x4 Bayer ordered dithering thresholds in (0, 1). */
export const BAYER4 = new Float32Array(
  [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16),
);

/** Pack R,G,B (0..255) into a little-endian RGBA Uint32 (opaque). */
export function packRgb(r: number, g: number, b: number, a = 255): number {
  return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
}

/** Parse "#rrggbb" into packed little-endian RGBA Uint32. */
export function hexToU32(hexStr: string): number {
  const s = hexStr.startsWith('#') ? hexStr.slice(1) : hexStr;
  const v = parseInt(s.slice(0, 6), 16);
  return packRgb((v >> 16) & 255, (v >> 8) & 255, v & 255, 255);
}

/** Mix two packed opaque Uint32 colors. */
export function mixU32(a: number, b: number, t: number): number {
  const k = clamp(t);
  const r = (a & 255) + ((b & 255) - (a & 255)) * k;
  const g = ((a >>> 8) & 255) + (((b >>> 8) & 255) - ((a >>> 8) & 255)) * k;
  const bl = ((a >>> 16) & 255) + (((b >>> 16) & 255) - ((a >>> 16) & 255)) * k;
  return packRgb(r | 0, g | 0, bl | 0, 255);
}

/** Dual-buffer pixel surface matching PixelFX's color + additive light architecture. */
export interface PixelSurface {
  readonly w: number;
  readonly h: number;
  readonly color: Uint32Array;
  readonly light: Uint32Array;
}

export function createPixelSurface(w: number, h: number): PixelSurface {
  return {
    w,
    h,
    color: new Uint32Array(w * h),
    light: new Uint32Array(w * h),
  };
}

export function clearPixelSurface(s: PixelSurface): void {
  s.color.fill(0);
  s.light.fill(0);
}

/** Put an opaque or Bayer-dithered pixel into the color buffer. */
export function putPixel(s: PixelSurface, x: number, y: number, c: number, alpha = 1): void {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || iy < 0 || ix >= s.w || iy >= s.h || alpha <= 0) return;
  if (alpha < 1 && alpha <= BAYER4[((iy & 3) << 2) | (ix & 3)]) return;
  s.color[iy * s.w + ix] = c;
}

/** Alpha-blend a pixel into the color buffer (for translucent mist/glazes). */
export function blendPixel(s: PixelSurface, x: number, y: number, c: number, alpha: number): void {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || iy < 0 || ix >= s.w || iy >= s.h || alpha <= 0.004) return;
  const idx = iy * s.w + ix;
  const d = s.color[idx];
  const da = (d >>> 24) / 255;
  const a = clamp(alpha);
  if (da <= 0.001) {
    s.color[idx] = (((a * 255) | 0) << 24) | (c & 0xffffff);
    return;
  }
  const oa = a + da * (1 - a);
  const k = a / oa;
  const r = ((c & 255) * k + (d & 255) * (1 - k)) | 0;
  const g = (((c >>> 8) & 255) * k + ((d >>> 8) & 255) * (1 - k)) | 0;
  const b = (((c >>> 16) & 255) * k + ((d >>> 16) & 255) * (1 - k)) | 0;
  s.color[idx] = (((oa * 255) | 0) << 24) | (b << 16) | (g << 8) | r;
}

/** Add additive light to a pixel in the light buffer. */
export function addLight(s: PixelSurface, x: number, y: number, c: number, strength = 1): void {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || iy < 0 || ix >= s.w || iy >= s.h || strength <= 0.004) return;
  const idx = iy * s.w + ix;
  const d = s.light[idx];
  const r = Math.min(255, (d & 255) + (c & 255) * strength) | 0;
  const g = Math.min(255, ((d >>> 8) & 255) + ((c >>> 8) & 255) * strength) | 0;
  const b = Math.min(255, ((d >>> 16) & 255) + ((c >>> 16) & 255) * strength) | 0;
  s.light[idx] = (255 << 24) | (b << 16) | (g << 8) | r;
}

/** Add a crisp radial additive glow in the light buffer. */
export function addRadialGlow(
  s: PixelSurface,
  cx: number,
  cy: number,
  radius: number,
  color: number,
  strength: number,
): void {
  if (radius <= 0.5 || strength <= 0.004) return;
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(s.w - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(s.h - 1, Math.ceil(cy + radius));
  const cr = color & 255;
  const cg = (color >>> 8) & 255;
  const cb = (color >>> 16) & 255;

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const dy2 = dy * dy;
    const row = y * s.w;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const d2 = dx * dx + dy2;
      if (d2 >= r2) continue;
      const t = 1 - Math.sqrt(d2) / radius;
      const k = t * t * strength;
      if (k <= 0.004) continue;
      const idx = row + x;
      const d = s.light[idx];
      const r = Math.min(255, (d & 255) + cr * k) | 0;
      const g = Math.min(255, ((d >>> 8) & 255) + cg * k) | 0;
      const b = Math.min(255, ((d >>> 16) & 255) + cb * k) | 0;
      s.light[idx] = (255 << 24) | (b << 16) | (g << 8) | r;
    }
  }
}

/** Draw a thick pixel line into the color buffer. */
export function drawLine(
  s: PixelSurface,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: number,
  thickness = 1,
  alpha = 1,
): void {
  if (alpha <= 0.004) return;
  const thick = Math.max(1, Math.round(thickness));
  if (thick <= 1) {
    drawPixelLine(s, x0, y0, x1, y1, color, alpha);
    return;
  }
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(len));
  const r = thick * 0.5;
  const r2 = r * r;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x0 + dx * t;
    const cy = y0 + dy * t;
    const ix0 = Math.floor(cx - r);
    const ix1 = Math.ceil(cx + r);
    const iy0 = Math.floor(cy - r);
    const iy1 = Math.ceil(cy + r);
    for (let y = iy0; y <= iy1; y++) {
      for (let x = ix0; x <= ix1; x++) {
        const px = x - cx;
        const py = y - cy;
        if (px * px + py * py <= r2) {
          putPixel(s, x, y, color, alpha);
        }
      }
    }
  }
}

/** Fill a pixel-art disc in the color buffer. */
export function fillDisc(
  s: PixelSurface,
  cx: number,
  cy: number,
  radius: number,
  color: number,
  alpha = 1,
): void {
  if (radius <= 0.25 || alpha <= 0.004) return;
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(s.w - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(s.h - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const dy2 = dy * dy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      if (dx * dx + dy2 <= r2) {
        putPixel(s, x, y, color, alpha);
      }
    }
  }
}

/** Draw a 1-pixel Bresenham line into color and/or light buffer. */
export function drawPixelLine(
  s: PixelSurface,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: number,
  alpha = 1,
  lightColor = 0,
  lightK = 0,
): void {
  let sx = Math.round(x0);
  let sy = Math.round(y0);
  const ex = Math.round(x1);
  const ey = Math.round(y1);
  const dx = Math.abs(ex - sx);
  const dy = -Math.abs(ey - sy);
  const stepX = sx < ex ? 1 : -1;
  const stepY = sy < ey ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    if (color) putPixel(s, sx, sy, color, alpha);
    if (lightColor && lightK > 0) addLight(s, sx, sy, lightColor, lightK);
    if (sx === ex && sy === ey) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; sx += stepX; }
    if (e2 <= dx) { err += dx; sy += stepY; }
  }
}

/** Draw a small pixel-art sparkle cross (+). */
export function drawSparkle(
  s: PixelSurface,
  cx: number,
  cy: number,
  radius: number,
  coreColor: number,
  tipColor: number,
  lightK = 0.55,
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  putPixel(s, x, y, coreColor, 1);
  addLight(s, x, y, coreColor, lightK);
  for (let i = 1; i <= radius; i++) {
    const a = 1 - (i - 0.5) / (radius + 0.5);
    const c = i === 1 ? coreColor : tipColor;
    putPixel(s, x - i, y, c, a);
    putPixel(s, x + i, y, c, a);
    putPixel(s, x, y - i, c, a);
    putPixel(s, x, y + i, c, a);
    if (lightK > 0) {
      addLight(s, x - i, y, tipColor, lightK * a * 0.6);
      addLight(s, x + i, y, tipColor, lightK * a * 0.6);
      addLight(s, x, y - i, tipColor, lightK * a * 0.6);
      addLight(s, x, y + i, tipColor, lightK * a * 0.6);
    }
  }
}

/** Draw an expanding circular shockwave ring into color + light buffers. */
export function drawShockwaveRing(
  s: PixelSurface,
  cx: number,
  cy: number,
  radius: number,
  thickness: number,
  innerColor: number,
  outerColor: number,
  alpha: number,
  lightStrength: number,
): void {
  if (radius <= 1 || thickness <= 0.5 || alpha <= 0.01) return;
  const rOut = radius;
  const rIn = Math.max(0, radius - thickness);
  const rOut2 = rOut * rOut;
  const rIn2 = rIn * rIn;
  const x0 = Math.max(0, Math.floor(cx - rOut - 1));
  const x1 = Math.min(s.w - 1, Math.ceil(cx + rOut + 1));
  const y0 = Math.max(0, Math.floor(cy - rOut - 1));
  const y1 = Math.min(s.h - 1, Math.ceil(cy + rOut + 1));

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const dy2 = dy * dy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const d2 = dx * dx + dy2;
      if (d2 > rOut2 || d2 < rIn2) continue;
      const d = Math.sqrt(d2);
      const u = (d - rIn) / (rOut - rIn || 1); // 0 inner, 1 outer
      const rim = u > 0.72 ? 1 : u / 0.72;
      const col = u > 0.68 ? outerColor : innerColor;
      putPixel(s, x, y, col, alpha * rim);
      addLight(s, x, y, outerColor, lightStrength * rim);
    }
  }
}

/** Apply cold desaturation, darkening, and a blue-tinted vignette directly to an RGBA buffer. */
export function applyColdGradeAndVignette(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  desaturate: number,
  darken: number,
  vignette: number,
  tintRgb: readonly [number, number, number] = [11, 29, 53],
): void {
  if (desaturate <= 0.001 && darken <= 0.001 && vignette <= 0.001) return;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const invRx = 1 / (w * 0.58);
  const invRy = 1 / (h * 0.58);
  const tr = tintRgb[0];
  const tg = tintRgb[1];
  const tb = tintRgb[2];
  const bright = 1 - clamp(darken) * 0.68;
  const desat = clamp(desaturate);
  const vig = clamp(vignette);

  for (let y = 0; y < h; y++) {
    const ny = (y - cy) * invRy;
    const ny2 = ny * ny;
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      const i = row + x * 4;
      let r = rgba[i];
      let g = rgba[i + 1];
      let b = rgba[i + 2];

      if (desat > 0) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        // Cold desaturated look shifts slightly toward steel blue
        r = r + (lum * 0.86 - r) * desat;
        g = g + (lum * 0.96 - g) * desat;
        b = b + (lum * 1.12 - b) * desat;
      }

      r *= bright;
      g *= bright;
      b *= bright;

      if (vig > 0) {
        const nx = (x - cx) * invRx;
        const d = Math.sqrt(nx * nx + ny2);
        const edge = clamp((d - 0.35) / 0.85);
        const v = edge * edge * vig * 0.88;
        r = r * (1 - v) + tr * v;
        g = g * (1 - v) + tg * v;
        b = b * (1 - v) + tb * v;
      }

      rgba[i] = r < 0 ? 0 : r > 255 ? 255 : r | 0;
      rgba[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g | 0;
      rgba[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b | 0;
    }
  }
}

export interface CameraTransform {
  readonly zoom: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

/** Deterministic camera shake offset at a given time (zero when reducedMotion is true). */
export function computeCameraShake(
  time: number,
  intensity: number,
  seed: number,
  frequency = 36,
  reducedMotion = false,
): { x: number; y: number } {
  if (reducedMotion || intensity <= 0.01) return { x: 0, y: 0 };
  const tick = Math.floor(time * frequency);
  const rx = randHash(seed, tick, 11) * 2 - 1;
  const ry = randHash(seed, tick, 23) * 2 - 1;
  return {
    x: Math.round(rx * intensity),
    y: Math.round(ry * intensity),
  };
}
