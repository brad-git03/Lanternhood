// Sanctuary Opening Effects (Phase 6 — 4.00s–4.60s).
// As the living foliage and vines part gracefully around the center, warm golden
// sunlight pours through the opening while detached leaves and golden pollen drift
// outward across the viewport.

import { clamp, easeInOutCubic, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  putPixel,
} from '../shared/screenEffects';
import type { DruidConfig, DruidPaletteU32 } from './druidConfig';

export function renderSanctuaryOpening(
  surface: PixelSurface,
  time: number,
  p6Start: number,
  p6End: number,
  cfg: DruidConfig,
  pal: DruidPaletteU32,
): void {
  if (time < p6Start || time > p6End + 0.35) return;
  const { w, h } = surface;
  const dur = Math.max(0.1, p6End - p6Start);
  const t = clamp((time - p6Start) / dur);
  const fadeAfter = time <= p6End ? 1 : clamp(1 - (time - p6End) / 0.35);
  const sunMul = clamp(cfg.sunlightIntensity, 0.3, 1.8);
  const cx = w * 0.5;
  const cy = h * 0.48;

  // 1. Expanding warm golden sunlight pouring through the parting canopy
  const burstEnv = Math.sin(t * Math.PI) * fadeAfter;
  if (burstEnv > 0.02) {
    const sunR = (45 + easeOutCubic(t) * Math.min(w, h) * 0.58) * sunMul;
    addRadialGlow(surface, cx, cy, sunR, pal.sunlight, burstEnv * 0.48 * sunMul);
    addRadialGlow(surface, cx, cy, sunR * 0.45, pal.highlight, burstEnv * 0.34 * sunMul);
  }

  // 2. Diagonal warm sunbeams streaming down through the opening leaves
  const rayEnv = easeInOutCubic(Math.min(1, t * 1.4)) * fadeAfter * sunMul;
  const rayCount = 5;
  for (let i = 0; i < rayCount; i++) {
    const spread = (i - (rayCount - 1) * 0.5) / rayCount;
    const xTop = cx + spread * w * 0.48 - 22;
    const xBot = cx + spread * w * 0.68 + 26;
    const col = i % 2 === 0 ? pal.sunlight : pal.highlight;
    const ra = (0.14 + (1 - Math.abs(spread) * 1.4) * 0.14) * rayEnv;
    for (let dx = -3; dx <= 3; dx++) {
      const falloff = 1 - Math.abs(dx) / 4;
      drawLine(surface, xTop + dx * 2, 0, xBot + dx * 4, h, col, 2, ra * falloff * 0.5);
    }
  }

  // 3. Detached pixel-art leaves & golden pollen drifting gracefully outward
  const leafCount = cfg.quality === 'low' ? 14 : 26;
  const wind = cfg.reducedMotion ? 0.3 : cfg.windIntensity;
  for (let i = 0; i < leafCount; i++) {
    const ang = randHash(cfg.seed + 821 + i * 37) * Math.PI * 2;
    const speed = 42 + randHash(cfg.seed + 821 + i * 59) * 95;
    const dist = 16 + easeOutCubic(t) * speed * (0.65 + wind * 0.35);
    const wobble = Math.sin(time * 5 + i * 1.7) * 6;
    const lx = cx + Math.cos(ang) * dist + wobble;
    const ly = cy + Math.sin(ang) * dist * 0.72 + t * 18;
    const la = (1 - t * 0.55) * fadeAfter;

    const col = i % 4 === 0 ? pal.sunlight : i % 2 === 0 ? pal.foliage : pal.nature;
    putPixel(surface, lx, ly, col, la);
    putPixel(surface, lx + 1, ly, col, la * 0.9);
    putPixel(surface, lx, ly + 1, pal.forest, la * 0.8);
    if (i % 4 === 0) {
      addLight(surface, lx, ly, pal.sunlight, la * 0.55);
    }
  }
}
