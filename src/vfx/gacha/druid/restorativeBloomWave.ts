// Restorative Bloom Wave (Phase 5 — Bloom of the Wilds, 3.30s–4.00s).
// Expands a warm golden-green wave of natural vitality from the Worldtree's heart
// across the entire viewport, awakening flowers, vines, and golden pollen sparks.

import { clamp, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  putPixel,
} from '../shared/screenEffects';
import type { DruidConfig, DruidPaletteU32 } from './druidConfig';

/** Current pixel radius of the expanding Phase 5 restorative life wave (0 before Phase 5). */
export function getBloomWaveRadius(
  time: number,
  p5Start: number,
  p5End: number,
  w: number,
  h: number,
  cfg: DruidConfig,
): number {
  if (time < p5Start) return 0;
  const dur = Math.max(0.1, p5End - p5Start);
  const u = clamp((time - p5Start) / (dur * 0.82));
  const maxR = Math.hypot(w * 0.55, h * 0.65) * clamp(cfg.waveRadius, 0.6, 1.5);
  return easeOutCubic(u) * maxR;
}

export function renderRestorativeBloomWave(
  surface: PixelSurface,
  originX: number,
  originY: number,
  time: number,
  p5Start: number,
  p5End: number,
  cfg: DruidConfig,
  pal: DruidPaletteU32,
): void {
  if (time < p5Start || time > p5End + 0.25) return;
  const { w, h } = surface;
  const dur = Math.max(0.1, p5End - p5Start);
  const u = clamp((time - p5Start) / dur);
  const radius = getBloomWaveRadius(time, p5Start, p5End, w, h, cfg);
  if (radius <= 2) return;

  const env = Math.sin(clamp(u) * Math.PI) * (time > p5End ? clamp(1 - (time - p5End) / 0.25) : 1);
  if (env <= 0.02) return;

  // 1. Warm golden-green core bloom at the Worldtree's heart
  addRadialGlow(surface, originX, originY, Math.min(110, radius * 0.55), pal.sunlight, env * 0.55);

  // 2. Organic scalloped vitality ring (soft, natural wave — never harsh or electric)
  const steps = Math.max(48, Math.round(radius * 0.85));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const scallop = Math.sin(a * 12 + time * 4) * 3.5;
    const r = radius + scallop;
    const px = Math.round(originX + Math.cos(a) * r);
    const py = Math.round(originY + Math.sin(a) * r);
    putPixel(surface, px, py, pal.highlight, env * 0.72);
    addLight(surface, px, py, pal.sunlight, env * 0.58);

    // Trailing nature-magic mist band slightly behind the leading edge
    if (i % 2 === 0 && r > 12) {
      const bx = Math.round(originX + Math.cos(a) * (r - 6));
      const by = Math.round(originY + Math.sin(a) * (r - 6));
      putPixel(surface, bx, by, pal.nature, env * 0.45);
      addLight(surface, bx, by, pal.nature, env * 0.32);
    }
  }

  // 3. Burst of golden pollen & tiny leaf motes riding the restorative wave
  const moteCount = cfg.quality === 'low' ? 14 : 28;
  for (let i = 0; i < moteCount; i++) {
    const a = randHash(cfg.seed + 701 + i * 31) * Math.PI * 2;
    const jitter = (randHash(cfg.seed + 701 + i * 53) - 0.5) * 24;
    const r = Math.max(6, radius + jitter);
    const mx = originX + Math.cos(a) * r;
    const my = originY + Math.sin(a) * r - u * 10;
    putPixel(surface, mx, my, i % 3 === 0 ? pal.sunlight : pal.highlight, env * 0.9);
    addLight(surface, mx, my, pal.sunlight, env * 0.55);
  }
}
