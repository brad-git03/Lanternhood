// Directional Wind Gust (Phase 6 — Phantom Veil Reveal, 3.50s–4.10s).
// Sweeps crisp silver-blue wind streaks and curling wisps through the parting
// smoke opening to reveal the true Ninja.

import { clamp, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { NinjaConfig, NinjaPaletteU32 } from './ninjaConfig';

export function renderWindGust(
  surface: PixelSurface,
  time: number,
  p6Start: number,
  p6End: number,
  cfg: NinjaConfig,
  pal: NinjaPaletteU32,
): void {
  if (time < p6Start - 0.04 || time > p6End + 0.16) return;
  const { w, h } = surface;
  const dur = Math.max(0.1, p6End - p6Start);
  const t = clamp((time - p6Start) / dur);
  const gustEnv = Math.sin(t * Math.PI) * clamp(cfg.windIntensity, 0.3, 2.0);
  if (gustEnv <= 0.02) return;

  const streakCount = cfg.quality === 'low' ? 10 : cfg.quality === 'medium' ? 16 : 24;
  for (let i = 0; i < streakCount; i++) {
    const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const baseY = h * (0.16 + randHash(cfg.seed + 9200 + i * 29) * 0.68);
    const delay = randHash(cfg.seed + 9200 + i * 43) * 0.35;
    const u = clamp((t - delay) / 0.65);
    if (u <= 0 || u >= 1) continue;

    // Sweeps outward from center to left/right edges with a gentle upward curl
    const startX = w * 0.5 + side * (u * w * 0.58);
    const len = (24 + randHash(cfg.seed + 9200 + i * 61) * 54) * (1 - u * 0.35);
    const endX = startX + side * len;
    const y0 = baseY - u * 18;
    const y1 = y0 - 6 - Math.sin(u * Math.PI) * 10;

    const a = Math.sin(u * Math.PI) * gustEnv * 0.82;
    const col = i % 3 === 0 ? pal.peak : i % 2 === 0 ? pal.moonlit : pal.steel;
    drawLine(surface, startX, y0, endX, y1, col, i % 4 === 0 ? 2 : 1, a);
    addLight(surface, endX, y1, pal.moonlit, a * 0.45);
  }

  // Upward-curling residual shadow flecks swept out of the center
  const fleckCount = cfg.quality === 'low' ? 14 : 28;
  for (let i = 0; i < fleckCount; i++) {
    const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const spd = 85 + randHash(cfg.seed + 9600 + i * 19) * 140;
    const x = w * 0.5 + side * (t * spd * 0.85);
    const y = h * (0.25 + randHash(cfg.seed + 9600 + i * 37) * 0.55) - t * 48;
    const a = (1 - t) * gustEnv * 0.78;
    const col = mixU32(pal.silhouette, pal.moonlit, randHash(cfg.seed + 9600 + i * 53));
    putPixel(surface, x, y, col, a);
  }
}
