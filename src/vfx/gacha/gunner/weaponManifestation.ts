// Spectral Weapon Manifestation (Phase 2 — Chamber of Steel, 0.60s–1.40s).
// Renders an oversized pixel-art silhouette of Lanternhood's Gunner flintlock carbine
// (long gunmetal barrel, brass muzzle cap, flintlock hammer & brass lockplate, wood stock)
// emerging from smoke with metallic barrel sheen sweep and floating brass cartridges.

import { clamp, easeInOutCubic, easeOutCubic } from '../shared/seededRandom';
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
import type { GunnerConfig, GunnerPaletteU32 } from './gunnerConfig';

/** Fill a rotated rectangle on the pixel surface with metallic shading + optional sheen sweep. */
function drawWeaponBar(
  surface: PixelSurface,
  cx: number,
  cy: number,
  cos: number,
  sin: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  baseCol: number,
  edgeCol: number,
  pal: GunnerPaletteU32,
  revealX: number,
  sheenX: number,
  alpha: number,
): void {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);

  for (let ly = Math.floor(minY); ly <= Math.ceil(maxY); ly++) {
    for (let lx = Math.floor(minX); lx <= Math.ceil(maxX); lx++) {
      if (lx > revealX) continue;
      const sx = Math.round(cx + lx * cos - ly * sin);
      const sy = Math.round(cy + lx * sin + ly * cos);
      if (sx < 0 || sy < 0 || sx >= surface.w || sy >= surface.h) continue;

      // Progressive reveal feather along revealX
      const edgeDist = revealX - lx;
      let a = alpha;
      if (edgeDist < 12) {
        const feather = clamp(edgeDist / 12);
        if (feather <= BAYER4[((sy & 3) << 2) | (sx & 3)]) continue;
      }

      const isTopEdge = ly <= minY + 1.2;
      const isBotEdge = ly >= maxY - 1.2;
      const isEndEdge = lx <= minX + 1.2 || lx >= maxX - 1.2;

      let col = baseCol;
      let lightStr = 0;
      if (isTopEdge) {
        col = edgeCol;
        lightStr = 0.2;
      } else if (isBotEdge || isEndEdge) {
        col = mixU32(baseCol, pal.dark, 0.55);
      }

      // Golden metallic sheen sweep traveling along the barrel
      const sheenDist = Math.abs(lx - sheenX - ly * 0.6);
      if (sheenDist < 16) {
        const s = 1 - sheenDist / 16;
        const s2 = s * s;
        col = mixU32(col, pal.energy, s2 * 0.85);
        lightStr += s2 * 0.72;
      }

      putPixel(surface, sx, sy, col, a);
      if (lightStr > 0.04) {
        addLight(surface, sx, sy, pal.muzzle, lightStr * a);
      }
    }
  }
}

/** Render stylized floating brass cartridges around the manifesting carbine. */
function drawBrassCartridges(
  surface: PixelSurface,
  cx: number,
  cy: number,
  scale: number,
  phaseT: number,
  pal: GunnerPaletteU32,
  alpha: number,
): void {
  if (phaseT < 0.18 || alpha <= 0.02) return;
  const cartT = easeOutCubic(clamp((phaseT - 0.18) / 0.45));

  const specs = [
    { ox: -95, oy: 42, ang: -0.35, drift: -6 },
    { ox: -52, oy: 56, ang: 0.22, drift: -4 },
    { ox: 48, oy: 52, ang: -0.18, drift: -5 },
    { ox: 92, oy: 36, ang: 0.42, drift: -7 },
  ];

  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const localT = easeOutCubic(clamp((cartT - i * 0.12) / 0.55));
    if (localT <= 0.01) continue;

    const px = cx + sp.ox * scale;
    const py = cy + (sp.oy + sp.drift * localT + Math.sin(phaseT * 4 + i * 1.7) * 2.5) * scale;
    const cos = Math.cos(sp.ang);
    const sin = Math.sin(sp.ang);
    const len = 13 * scale;
    const r = Math.max(2, Math.round(2.6 * scale));

    // Brass casing body
    for (let s = -len * 0.5; s <= len * 0.5; s += 1) {
      const tip = s > len * 0.22;
      const halfH = tip ? r * clamp(1 - (s - len * 0.22) / (len * 0.35)) : r;
      for (let k = -halfH; k <= halfH; k += 1) {
        const x = Math.round(px + s * cos - k * sin);
        const y = Math.round(py + s * sin + k * cos);
        const shade = k < 0 ? pal.energy : k > halfH * 0.45 ? pal.bronze : pal.brass;
        const c = tip ? mixU32(pal.muzzle, pal.peak, k < 0 ? 0.5 : 0.1) : shade;
        putPixel(surface, x, y, c, alpha * localT * 0.88);
        if (k < -halfH * 0.35) {
          addLight(surface, x, y, pal.muzzle, 0.22 * alpha * localT);
        }
      }
    }
  }
}

export function renderWeaponManifestation(
  surface: PixelSurface,
  phaseT: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
  fadeOut = 1,
): void {
  if (phaseT <= 0 || fadeOut <= 0.01) return;
  const { w, h } = surface;
  const minDim = Math.min(w, h);
  const scale = (minDim / 360) * 1.05 * cfg.weaponScale;

  const speed = clamp(cfg.weaponManifestSpeed, 0.4, 2.2);
  const appear = easeOutCubic(clamp(phaseT * 1.35 * speed));
  const readyMotion = phaseT > 0.48 ? easeInOutCubic(clamp((phaseT - 0.48) / 0.32)) : 0;

  // Brief readying tilt & slight lift (flintlock carbine raised into firing line)
  const angle = -0.14 + readyMotion * 0.12;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const cx = w * 0.5 + (1 - appear) * -18 * scale;
  const cy = h * 0.50 - readyMotion * 6 * scale;

  // Reveal sweeps from stock (-150) to muzzle (+155)
  const revealX = (-155 + appear * 320) * scale;
  // Golden glint sweeps cleanly down the barrel during 0.52..0.95
  const sheenT = clamp((phaseT - 0.48) / 0.44);
  const sheenX = sheenT > 0 && sheenT < 1 ? (-140 + sheenT * 310) * scale : -9999;

  const alpha = clamp(appear * 1.2) * fadeOut;

  // 1. Carbine wooden stock & buttplate (left side, matching gunner-carbine.png)
  drawWeaponBar(surface, cx, cy, cos, sin, -142 * scale, 3 * scale, -78 * scale, 22 * scale, pal.bronze, pal.brass, pal, revealX, sheenX, alpha);
  drawWeaponBar(surface, cx, cy, cos, sin, -146 * scale, 2 * scale, -138 * scale, 24 * scale, pal.brass, pal.energy, pal, revealX, sheenX, alpha);
  // Grip neck
  drawWeaponBar(surface, cx, cy, cos, sin, -82 * scale, 1 * scale, -54 * scale, 14 * scale, pal.bronze, pal.brass, pal, revealX, sheenX, alpha);

  // 2. Receiver & ornate brass flintlock plate
  drawWeaponBar(surface, cx, cy, cos, sin, -58 * scale, -7 * scale, 8 * scale, 10 * scale, pal.gunmetal, pal.steel, pal, revealX, sheenX, alpha);
  drawWeaponBar(surface, cx, cy, cos, sin, -46 * scale, -3 * scale, -4 * scale, 6 * scale, pal.bronze, pal.brass, pal, revealX, sheenX, alpha);

  // 3. Flintlock cocked hammer (sits above lockplate, tilts back slightly during readyMotion)
  const hx = cx + (-30 * scale) * cos - (-15 * scale) * sin;
  const hy = cy + (-30 * scale) * sin + (-15 * scale) * cos;
  if (-30 * scale <= revealX) {
    drawLine(surface, hx - 4 * scale, hy + 8 * scale, hx - (8 + readyMotion * 4) * scale, hy - 8 * scale, pal.brass, Math.max(2, Math.round(3 * scale)), alpha);
    drawLine(surface, hx - (8 + readyMotion * 4) * scale, hy - 8 * scale, hx + 4 * scale, hy - 11 * scale, pal.energy, Math.max(1, Math.round(2 * scale)), alpha);
  }

  // 4. Trigger guard & brass trigger
  if (-52 * scale <= revealX) {
    const gx = cx + (-44 * scale) * cos - (15 * scale) * sin;
    const gy = cy + (-44 * scale) * sin + (15 * scale) * cos;
    drawLine(surface, gx - 12 * scale, gy - 4 * scale, gx - 4 * scale, gy + 5 * scale, pal.brass, 1.5, alpha);
    drawLine(surface, gx - 4 * scale, gy + 5 * scale, gx + 10 * scale, gy + 4 * scale, pal.brass, 1.5, alpha);
    drawLine(surface, gx + 10 * scale, gy + 4 * scale, gx + 14 * scale, gy - 4 * scale, pal.brass, 1.5, alpha);
  }

  // 5. Long dark gunmetal barrel + under-barrel forestock & brass bands
  drawWeaponBar(surface, cx, cy, cos, sin, 4 * scale, -10 * scale, 138 * scale, -1 * scale, pal.gunmetal, pal.steel, pal, revealX, sheenX, alpha);
  drawWeaponBar(surface, cx, cy, cos, sin, 6 * scale, -1 * scale, 96 * scale, 6 * scale, pal.bronze, pal.brass, pal, revealX, sheenX, alpha);
  // Brass barrel bands
  drawWeaponBar(surface, cx, cy, cos, sin, 32 * scale, -11 * scale, 38 * scale, 7 * scale, pal.brass, pal.energy, pal, revealX, sheenX, alpha);
  drawWeaponBar(surface, cx, cy, cos, sin, 86 * scale, -11 * scale, 92 * scale, 7 * scale, pal.brass, pal.energy, pal, revealX, sheenX, alpha);
  // Flared brass muzzle cap & front sight
  drawWeaponBar(surface, cx, cy, cos, sin, 130 * scale, -12 * scale, 144 * scale, 1 * scale, pal.brass, pal.energy, pal, revealX, sheenX, alpha);
  drawWeaponBar(surface, cx, cy, cos, sin, 134 * scale, -16 * scale, 139 * scale, -11 * scale, pal.energy, pal.peak, pal, revealX, sheenX, alpha);

  // Muzzle glint spark at lock-in
  if (phaseT > 0.72) {
    const glint = Math.exp(-Math.pow((phaseT - 0.86) / 0.09, 2)) * fadeOut;
    if (glint > 0.04) {
      const mx = cx + (142 * scale) * cos - (-6 * scale) * sin;
      const my = cy + (142 * scale) * sin + (-6 * scale) * cos;
      const arm = (10 + glint * 18) * scale;
      drawLine(surface, mx - arm, my, mx + arm, my, pal.peak, 1, glint);
      drawLine(surface, mx, my - arm * 0.7, mx, my + arm * 0.7, pal.energy, 1, glint);
      fillDisc(surface, mx, my, 2.5 * scale, pal.peak, glint);
      addRadialGlow(surface, mx, my, 18 * scale, pal.muzzle, glint * 0.75);
    }
  }

  // Floating brass cartridges around the weapon
  drawBrassCartridges(surface, cx, cy, scale, phaseT, pal, alpha * 0.9);
}
