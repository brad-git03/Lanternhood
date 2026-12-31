// Effect C: Katana Unsheathing & Sheathing Presentation (Phase 3 & Phase 5 click trigger).
// Renders a close horizontal shadowed katana & saya (scabbard) unsheathing with a narrow
// traveling metallic highlight and razor horizontal glint, plus the decisive sheathing click
// glint at the climax of Phase 5 that triggers the world separation.

import { clamp, easeInOutCubic, easeOutCubic } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  drawPixelLine,
  drawSparkle,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { CompiledSamuraiPalette } from './samuraiConfig';

export interface KatanaUnsheatheParams {
  /** 0..1 across Phase 3 (The Unsheathed Blade). */
  progress: number;
  /** Unsheathing speed multiplier. */
  speed: number;
  /** Glow multiplier. */
  glowIntensity: number;
  /** Reduced-motion softens peak glint. */
  reducedMotion: boolean;
}

export function renderKatanaUnsheathing(
  surface: PixelSurface,
  palette: CompiledSamuraiPalette,
  p: KatanaUnsheatheParams,
): void {
  const prog = clamp(p.progress * clamp(p.speed, 0.5, 1.8));
  if (prog <= 0.005) return;

  const w = surface.w;
  const h = surface.h;
  const cy = Math.round(h * 0.54);
  const glow = clamp(p.glowIntensity, 0.2, 1.8);

  // Fade in smoothly at start, fade cleanly right as Phase 4 strikes begin
  const fade = prog < 0.12 ? prog / 0.12 : prog > 0.92 ? (1 - prog) / 0.08 : 1;
  if (fade <= 0.02) return;

  // 1. Dark shadowed cinematic letterbox band highlighting the horizontal blade draw
  const bandH = Math.round(Math.min(w, h) * 0.16);
  const yTop = cy - Math.floor(bandH * 0.5);
  const yBot = cy + Math.floor(bandH * 0.5);
  for (let y = yTop; y <= yBot; y++) {
    if (y < 0 || y >= h) continue;
    const edge = y === yTop || y === yBot;
    for (let x = 0; x < w; x++) {
      if (edge) {
        putPixel(surface, x, y, palette.deepCrimson, 0.72 * fade);
      } else {
        putPixel(surface, x, y, palette.darkness, 0.72 * fade);
      }
    }
  }

  // Geometry: Scabbard (saya) sits on the left; katana draws smoothly rightward!
  const drawT = easeInOutCubic(clamp((prog - 0.12) / 0.62));
  const sayaEndX = Math.round(w * 0.34);
  const tsubaX = Math.round(sayaEndX + 8 + drawT * w * 0.36); // Sword guard (tsuba)
  const hiltLen = Math.round(w * 0.16);
  const bladeExposedLen = Math.max(0, tsubaX - sayaEndX - 4);

  // 2. Scabbard (saya) on the left
  for (let dy = -4; dy <= 4; dy++) {
    const col = dy === -4 || dy === 4 ? palette.deepCrimson : palette.darkness;
    drawPixelLine(surface, 0, cy + dy, sayaEndX, cy + dy, col, fade);
  }
  // Scabbard mouth (koiguchi) crimson trim
  drawPixelLine(surface, sayaEndX, cy - 5, sayaEndX, cy + 5, palette.crimsonMoon, fade);

  // 3. Exposed katana blade emerging between sayaEndX and tsubaX
  if (bladeExposedLen > 1) {
    const x0 = sayaEndX + 1;
    const x1 = tsubaX - 2;
    // Steel body + subtle metallic reflection traveling along the blade
    const highlightPos = x0 + bladeExposedLen * easeOutCubic(clamp((prog - 0.25) / 0.55));
    for (let x = x0; x <= x1; x++) {
      const distHi = Math.abs(x - highlightPos);
      const isHi = distHi < 14;
      // Upper spine (mune) dark charcoal, mid steel, lower cutting edge (ha) bright white-pink!
      putPixel(surface, x, cy - 2, palette.darkAtmo, fade);
      putPixel(surface, x, cy - 1, isHi ? palette.bladeReflect : palette.crimsonMoon, fade);
      putPixel(surface, x, cy, isHi ? palette.peakEdge : palette.slashHighlight, fade);
      putPixel(surface, x, cy + 1, palette.peakEdge, fade);
      if (isHi || prog > 0.65) {
        addLight(surface, x, cy + 1, palette.bladeReflect, (isHi ? 0.55 : 0.28) * fade * glow);
      }
    }
  }

  // 4. Sword guard (tsuba) & wrapped hilt (tsuka)
  for (let dx = -2; dx <= 2; dx++) {
    drawPixelLine(surface, tsubaX + dx, cy - 9, tsubaX + dx, cy + 9, dx === 0 ? palette.crimsonMoon : palette.darkness, fade);
  }
  for (let dy = -3; dy <= 3; dy++) {
    drawPixelLine(surface, tsubaX + 3, cy + dy, tsubaX + 3 + hiltLen, cy + dy, palette.darkness, fade);
  }
  // Crimson tsuka-ito diamond wrap markings along the hilt
  for (let wx = tsubaX + 8; wx < tsubaX + hiltLen; wx += 8) {
    putPixel(surface, wx, cy - 1, palette.crimsonMoon, fade);
    putPixel(surface, wx + 1, cy, palette.katanaEnergy, fade);
    putPixel(surface, wx, cy + 1, palette.crimsonMoon, fade);
  }

  // 5. Initial guard reflection (0.04..0.28)
  if (prog > 0.04 && prog < 0.34) {
    const k = Math.sin(clamp((prog - 0.04) / 0.30) * Math.PI);
    drawSparkle(surface, tsubaX, cy, Math.round(4 + 5 * k), palette.peakEdge, palette.bladeReflect, 0.7 * k * glow);
  }

  // 6. Sharp horizontal blade glint cutting across the screen once unsheathed (0.68..0.96)
  if (prog > 0.66) {
    const gT = clamp((prog - 0.66) / 0.30);
    const k = Math.sin(gT * Math.PI);
    const span = w * (0.25 + 0.75 * easeOutCubic(gT));
    const gx0 = Math.round(tsubaX - span * 0.75);
    const gx1 = Math.round(tsubaX + span * 0.35);
    drawPixelLine(
      surface,
      gx0,
      cy + 1,
      gx1,
      cy + 1,
      palette.peakEdge,
      k,
      palette.slashHighlight,
      (p.reducedMotion ? 0.4 : 0.85) * k * glow,
    );
    drawSparkle(
      surface,
      sayaEndX + bladeExposedLen * 0.5,
      cy + 1,
      Math.round(5 + 7 * k),
      palette.peakEdge,
      palette.slashHighlight,
      (p.reducedMotion ? 0.45 : 0.95) * k * glow,
    );
  }
}

/**
 * Render the crisp sword-sheathing "click" glint near the Samurai silhouette at the end
 * of Phase 5 (Delayed Severance), visually triggering Phase 6's world separation!
 */
export function renderSheathingCue(
  surface: PixelSurface,
  palette: CompiledSamuraiPalette,
  cx: number,
  cy: number,
  cueProgress: number,
  glowIntensity: number,
  reducedMotion: boolean,
): void {
  const p = clamp(cueProgress);
  if (p <= 0.01 || p >= 0.99) return;
  const k = Math.sin(p * Math.PI);
  const glow = clamp(glowIntensity, 0.2, 1.8) * (reducedMotion ? 0.5 : 1);

  const armLen = Math.round(14 + 34 * easeOutCubic(p));
  // Crisp horizontal + vertical cross glint at the sword guard
  drawPixelLine(surface, cx - armLen, cy, cx + armLen, cy, palette.peakEdge, k, palette.bladeReflect, 0.85 * k * glow);
  drawPixelLine(surface, cx, cy - armLen * 0.45, cx, cy + armLen * 0.45, palette.peakEdge, k, palette.slashHighlight, 0.65 * k * glow);
  addRadialGlow(surface, cx, cy, 18 + 14 * k, palette.slashHighlight, 0.65 * k * glow);
}
