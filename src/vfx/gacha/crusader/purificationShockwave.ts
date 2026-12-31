// Purification Shockwave (Phase 4 — upon Holy Sword ground strike).
// Renders flattened elliptical golden purification rings, sacred ground markings,
// brief localized ivory flash, and banishes dark particles outward.

import { clamp, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { CrusaderConfig, CrusaderPaletteU32 } from './crusaderConfig';

function drawEllipticalRing(
  surface: PixelSurface,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  thickness: number,
  color: number,
  lightColor: number,
  alpha: number,
  glow: number,
): void {
  if (rx < 2 || alpha <= 0.01) return;
  const steps = Math.max(48, Math.ceil(rx * 5));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    for (let t = 0; t < thickness; t++) {
      const k = 1 - t / (thickness + 1);
      const x = Math.round(cx + cos * (rx - t));
      const y = Math.round(cy + sin * (ry - t * 0.4));
      putPixel(surface, x, y, color, alpha * k);
      if (glow > 0.02 && t === 0) addLight(surface, x, y, lightColor, glow);
    }
  }
}

export function renderPurificationShockwave(
  surface: PixelSurface,
  elapsed: number, // seconds since sword impact
  cx: number,
  cy: number,
  cfg: CrusaderConfig,
  pal: CrusaderPaletteU32,
): void {
  if (elapsed < 0 || elapsed > 0.85) return;
  const maxRx = surface.w * 0.48 * cfg.shockwaveRadius;
  const aspect = 0.34;

  // 1. Brief localized ivory purification flash (restrained for reducedMotion)
  if (elapsed < 0.22) {
    const fk = (1 - elapsed / 0.22) * (cfg.reducedMotion ? 0.55 : 1);
    fillDisc(surface, cx, cy, 12 + (1 - fk) * 28, pal.peak, fk * fk * 0.9);
    addRadialGlow(surface, cx, cy, 85 * cfg.shockwaveRadius, pal.radiant, fk * 0.88 * cfg.divineGlow);
  }

  // 2. Primary golden purification shockwave ellipse
  const p1 = easeOutCubic(clamp(elapsed / 0.52));
  const a1 = clamp(1 - elapsed / 0.62);
  drawEllipticalRing(
    surface,
    cx,
    cy,
    12 + p1 * maxRx,
    (12 + p1 * maxRx) * aspect,
    Math.max(2, Math.round(4 * a1)),
    mixU32(pal.divine, pal.peak, a1),
    pal.radiant,
    a1 * 0.94,
    a1 * 0.72 * cfg.divineGlow,
  );

  // 3. Secondary concentric sacred rune ring + 8 radial ground spokes
  if (elapsed > 0.04) {
    const p2 = easeOutCubic(clamp((elapsed - 0.04) / 0.60));
    const a2 = clamp(1 - (elapsed - 0.04) / 0.70);
    const rx2 = 8 + p2 * maxRx * 0.72;
    drawEllipticalRing(surface, cx, cy, rx2, rx2 * aspect, 2, pal.metal, pal.divine, a2 * 0.8, a2 * 0.45 * cfg.divineGlow);

    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const rIn = rx2 * 0.38;
      const rOut = rx2 * 0.98;
      drawLine(
        surface,
        cx + Math.cos(ang) * rIn,
        cy + Math.sin(ang) * rIn * aspect,
        cx + Math.cos(ang) * rOut,
        cy + Math.sin(ang) * rOut * aspect,
        pal.divine,
        1,
        a2 * 0.72,
      );
    }
  }

  // 4. Rising golden purification motes lifting off the ground plane
  const count = cfg.quality === 'low' ? 16 : 32;
  const mA = clamp(1 - elapsed / 0.75);
  for (let i = 0; i < count; i++) {
    const ang = randHash(cfg.seed + 6400 + i * 29) * Math.PI * 2;
    const dist = (0.2 + randHash(cfg.seed + 6400 + i * 47) * 0.85) * p1 * maxRx;
    const mx = cx + Math.cos(ang) * dist;
    const my = cy + Math.sin(ang) * dist * aspect - elapsed * (28 + randHash(cfg.seed + 6400 + i * 71) * 44);
    const col = i % 2 === 0 ? pal.peak : pal.divine;
    putPixel(surface, mx, my, col, mA);
    addLight(surface, mx, my, pal.divine, mA * 0.45 * cfg.divineGlow);
  }
}
