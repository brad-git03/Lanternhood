// Geometric Barrier Panel Generator.
// Renders individual translucent sapphire hexagonal barrier panels with simulated
// 3D perspective foreshortening, thin luminous cyan borders, restrained golden inner
// runic inscriptions, and smooth energy-propagation illumination (never icy/shattered).

import { clamp, easeOutCubic } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
  addLight,
  blendPixel,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { AegisPaletteU32, AegisSageConfig } from './aegisSageConfig';

export interface BarrierPanelDrawParams {
  cx: number;
  cy: number;
  radius: number;
  rotation: number;
  /** Simulated 3D foreshortening on X and Y (0.25..1.0). */
  scaleX: number;
  scaleY: number;
  /** 0..1 progressive panel construction (border draws first, then interior fills). */
  buildT: number;
  /** 0..1 propagated defensive energy level (brightens border, rune, and sapphire core). */
  energy: number;
  /** 0..1 base opacity. */
  opacity: number;
  /** Optional rune variant index (0..5). */
  runeKind?: number;
  /** True for temporary secondary reinforcement panels. */
  isReinforcement?: boolean;
}

export function renderBarrierPanel(
  surface: PixelSurface,
  p: BarrierPanelDrawParams,
  cfg: AegisSageConfig,
  pal: AegisPaletteU32,
): void {
  if (p.buildT <= 0.01 || p.opacity <= 0.02 || p.radius < 3) return;

  const { w, h } = surface;
  const r = p.radius;
  const sx = clamp(p.scaleX, 0.16, 1.2);
  const sy = clamp(p.scaleY, 0.16, 1.2);
  const cos = Math.cos(p.rotation);
  const sin = Math.sin(p.rotation);
  const energy = clamp(p.energy);
  const glow = cfg.glowIntensity * p.opacity;

  // Compute 6 projected hexagon vertices
  const verts: { x: number; y: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const lx = Math.cos(a) * r * sx;
    const ly = Math.sin(a) * r * sy;
    verts.push({
      x: p.cx + lx * cos - ly * sin,
      y: p.cy + lx * sin + ly * cos,
    });
  }

  // 1. Translucent sapphire interior fill (fills once border passes 30% build)
  const fillT = easeOutCubic(clamp((p.buildT - 0.22) / 0.58));
  if (fillT > 0.03) {
    const bound = Math.ceil(r * Math.max(sx, sy) + 1);
    const x0 = Math.max(0, Math.floor(p.cx - bound));
    const x1 = Math.min(w - 1, Math.ceil(p.cx + bound));
    const y0 = Math.max(0, Math.floor(p.cy - bound));
    const y1 = Math.min(h - 1, Math.ceil(p.cy + bound));

    const fillAlpha =
      fillT *
      p.opacity *
      (p.isReinforcement ? 0.48 : cfg.panelOpacity * 0.55) *
      (1 + energy * 0.55);
    const invCos = cos;
    const invSin = -sin;

    for (let y = y0; y <= y1; y++) {
      const dy = y - p.cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - p.cx;
        // Inverse-rotate into panel local space & test exact hexagon SDF
        const lx = (dx * invCos - dy * invSin) / (r * sx);
        const ly = (dx * invSin + dy * invCos) / (r * sy);
        const ax = Math.abs(lx);
        const ay = Math.abs(ly);
        // Pointy-top hexagon implicit equation
        const hexDist = Math.max(ax * 0.866025 + ay * 0.5, ay);
        if (hexDist > 0.84) continue;

        const isInnerRing = hexDist > 0.66 && hexDist < 0.74;
        const bayer = BAYER4[((y & 3) << 2) | (x & 3)];
        const edgeGrad = clamp((hexDist - 0.25) / 0.6);

        let col: number;
        if (isInnerRing) {
          col = mixU32(pal.barrier, pal.highlight, 0.35 + energy * 0.65);
        } else if (energy > 0.15) {
          col = mixU32(pal.sapphire, pal.illum, clamp(energy * 0.78 + edgeGrad * 0.35));
        } else {
          col = edgeGrad > 0.55 + bayer * 0.18 ? pal.barrier : pal.sapphire;
        }

        blendPixel(surface, x, y, col, clamp(fillAlpha * (0.75 + edgeGrad * 0.35)));
        if (energy > 0.1 || isInnerRing) {
          addLight(surface, x, y, pal.highlight, (energy * 0.32 + (isInnerRing ? 0.08 : 0)) * glow);
        }
      }
    }
  }

  // 2. Progressive luminous cyan/sapphire hexagonal border
  const borderProg = clamp(p.buildT / 0.65) * 6;
  const borderCol = p.isReinforcement
    ? mixU32(pal.highlight, pal.peak, 0.45 + energy * 0.55)
    : mixU32(pal.highlight, pal.peak, energy * 0.85);
  const borderAlpha = p.opacity * clamp(p.buildT * 2.2);

  for (let i = 0; i < 6; i++) {
    const segT = clamp(borderProg - i);
    if (segT <= 0) break;
    const v0 = verts[i];
    const v1 = verts[(i + 1) % 6];
    const ex = v0.x + (v1.x - v0.x) * segT;
    const ey = v0.y + (v1.y - v0.y) * segT;
    drawLine(surface, v0.x, v0.y, ex, ey, borderCol, energy > 0.55 ? 2 : 1, borderAlpha);
    addLight(surface, (v0.x + ex) * 0.5, (v0.y + ey) * 0.5, pal.highlight, (0.28 + energy * 0.58) * glow);
  }

  // 3. Restrained golden runic inscription inside the panel center
  if (fillT > 0.45 && r >= 10) {
    const runeA = easeOutCubic(clamp((fillT - 0.45) / 0.55)) * p.opacity * (0.68 + energy * 0.32);
    const rk = (p.runeKind ?? 0) % 4;
    const gCol = mixU32(pal.gold, pal.peak, energy * 0.65);
    const rr = r * 0.28 * Math.min(sx, sy);

    if (rk === 0) {
      // Inscribed diamond rune
      drawLine(surface, p.cx, p.cy - rr, p.cx + rr, p.cy, gCol, 1, runeA);
      drawLine(surface, p.cx + rr, p.cy, p.cx, p.cy + rr, gCol, 1, runeA);
      drawLine(surface, p.cx, p.cy + rr, p.cx - rr, p.cy, gCol, 1, runeA);
      drawLine(surface, p.cx - rr, p.cy, p.cx, p.cy - rr, gCol, 1, runeA);
    } else if (rk === 1) {
      // Celestial triad rune
      drawLine(surface, p.cx, p.cy - rr, p.cx + rr * 0.9, p.cy + rr * 0.7, gCol, 1, runeA);
      drawLine(surface, p.cx + rr * 0.9, p.cy + rr * 0.7, p.cx - rr * 0.9, p.cy + rr * 0.7, gCol, 1, runeA);
      drawLine(surface, p.cx - rr * 0.9, p.cy + rr * 0.7, p.cx, p.cy - rr, gCol, 1, runeA);
    } else if (rk === 2) {
      // Astrolabe cross-bar rune
      drawLine(surface, p.cx - rr, p.cy, p.cx + rr, p.cy, gCol, 1, runeA);
      drawLine(surface, p.cx, p.cy - rr, p.cx, p.cy + rr, gCol, 1, runeA);
      putPixel(surface, p.cx, p.cy, pal.peak, runeA);
    } else {
      // Twin chevron rune
      drawLine(surface, p.cx - rr * 0.8, p.cy - rr * 0.3, p.cx, p.cy - rr, gCol, 1, runeA);
      drawLine(surface, p.cx, p.cy - rr, p.cx + rr * 0.8, p.cy - rr * 0.3, gCol, 1, runeA);
      drawLine(surface, p.cx - rr * 0.8, p.cy + rr * 0.3, p.cx, p.cy + rr, gCol, 1, runeA);
      drawLine(surface, p.cx, p.cy + rr, p.cx + rr * 0.8, p.cy + rr * 0.3, gCol, 1, runeA);
    }
    addLight(surface, p.cx, p.cy, pal.gold, (0.2 + energy * 0.5) * runeA * cfg.glowIntensity);
  }
}
