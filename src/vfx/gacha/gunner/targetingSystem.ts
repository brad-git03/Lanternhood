// Precision Targeting System (Phase 1–4 + faded Phase 6 background).
// Dark-fantasy engraved metallic reticles: thin concentric rings, four directional marks,
// angular compass ticks, and restrained brass/gold highlights. Circular across all viewports.

import { clamp, easeInOutCubic, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { GunnerConfig, GunnerPaletteU32 } from './gunnerConfig';

export interface TargetMarker {
  id: string;
  /** Normalized viewport coordinates (0..1). */
  nx: number;
  ny: number;
  /** Base radius as fraction of min(w, h). */
  radiusFrac: number;
  /** Time when marker begins constructing. */
  activateAt: number;
  /** Time when marker locks / contracts. */
  lockAt: number;
  /** Whether this is the primary central reticle. */
  primary: boolean;
}

export function getGunnerTargetMarkers(): TargetMarker[] {
  return [
    { id: 'center', nx: 0.5, ny: 0.49, radiusFrac: 0.25, activateAt: 0.04, lockAt: 1.22, primary: true },
    { id: 'shot-1', nx: 0.72, ny: 0.30, radiusFrac: 0.062, activateAt: 0.22, lockAt: 1.45, primary: false },
    { id: 'shot-2', nx: 0.27, ny: 0.67, radiusFrac: 0.062, activateAt: 0.34, lockAt: 1.75, primary: false },
    { id: 'ricochet', nx: 0.67, ny: 0.72, radiusFrac: 0.042, activateAt: 0.44, lockAt: 1.66, primary: false },
  ];
}

function drawArcRing(
  surface: PixelSurface,
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  sweep: number,
  color: number,
  lightColor: number,
  alpha: number,
  lightStrength: number,
  dashed = false,
): void {
  if (radius < 2 || sweep <= 0.01 || alpha <= 0.01) return;
  const steps = Math.max(24, Math.ceil(radius * sweep * 1.45));
  for (let i = 0; i <= steps; i++) {
    if (dashed && ((i >> 2) & 1) === 1) continue;
    const a = startAngle + (i / steps) * sweep;
    const x = Math.round(cx + Math.cos(a) * radius);
    const y = Math.round(cy + Math.sin(a) * radius);
    putPixel(surface, x, y, color, alpha);
    if (lightStrength > 0.01) {
      addLight(surface, x, y, lightColor, lightStrength);
    }
  }
}

function drawTick(
  surface: PixelSurface,
  cx: number,
  cy: number,
  angle: number,
  r0: number,
  r1: number,
  color: number,
  lightColor: number,
  alpha: number,
  lightStrength: number,
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  drawLine(
    surface,
    cx + cos * r0,
    cy + sin * r0,
    cx + cos * r1,
    cy + sin * r1,
    color,
    1,
    alpha,
  );
  if (lightStrength > 0.05) {
    const mx = Math.round(cx + cos * ((r0 + r1) * 0.5));
    const my = Math.round(cy + sin * ((r0 + r1) * 0.5));
    addLight(surface, mx, my, lightColor, lightStrength);
  }
}

export interface TargetingRenderOptions {
  /** 0..1 opacity multiplier (e.g. faded in Phase 6 background). */
  opacity?: number;
  /** Whether rendering only the background faded reticle (Phase 6). */
  backgroundOnly?: boolean;
  /** Contraction factor (0 = normal, 1 = tight lock around center). */
  contraction?: number;
  /** Lock flash intensity 0..1. */
  lockPulse?: number;
}

export function renderTargetingSystem(
  surface: PixelSurface,
  time: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
  opts: TargetingRenderOptions = {},
): void {
  const { w, h } = surface;
  const minDim = Math.min(w, h);
  const globalAlpha = opts.opacity ?? 1;
  if (globalAlpha <= 0.01) return;

  const markers = getGunnerTargetMarkers();
  const rotSpeed = cfg.reticleRotationSpeed * (cfg.reducedMotion ? 0.35 : 1);
  const contract = clamp(opts.contraction ?? 0);
  const lockPulse = clamp(opts.lockPulse ?? 0);

  for (const m of markers) {
    if (opts.backgroundOnly && !m.primary) continue;

    const age = time - m.activateAt;
    if (age <= 0) continue;
    const build = easeOutCubic(clamp(age / (m.primary ? 0.52 : 0.28)));

    const cx = m.nx * w;
    const cy = m.ny * h;
    const baseR = m.radiusFrac * minDim * cfg.reticleScale;

    if (m.primary) {
      const rScale = 1 - contract * 0.28 + lockPulse * 0.04;
      const outerR = baseR * rScale;
      const midR = outerR * 0.74;
      const innerR = outerR * 0.44;
      const coreR = outerR * 0.16;

      // Outer ring slowly rotates; inner marker stays stationary
      const outerRot = time * 0.38 * rotSpeed;
      const midRot = -time * 0.22 * rotSpeed;

      const brassCol = mixU32(pal.brass, pal.energy, lockPulse * 0.65);
      const darkBronze = mixU32(pal.bronze, pal.brass, 0.35);
      const highlight = mixU32(pal.energy, pal.peak, lockPulse * 0.7);
      const a = globalAlpha * build;
      const glow = (opts.backgroundOnly ? 0.12 : 0.28 + lockPulse * 0.45) * a;

      // Progressive concentric circles
      const fullSweep = Math.PI * 2 * build;
      drawArcRing(surface, cx, cy, outerR, outerRot, fullSweep, brassCol, pal.muzzle, a * 0.9, glow * 0.8);
      drawArcRing(surface, cx, cy, outerR - 3, outerRot + 0.15, fullSweep, darkBronze, pal.brass, a * 0.55, glow * 0.3, true);
      if (build > 0.2) {
        const midSweep = Math.PI * 2 * easeInOutCubic(clamp((build - 0.2) / 0.8));
        drawArcRing(surface, cx, cy, midR, midRot, midSweep, darkBronze, pal.brass, a * 0.75, glow * 0.45);
      }
      if (build > 0.4) {
        const innerSweep = Math.PI * 2 * easeOutCubic(clamp((build - 0.4) / 0.6));
        drawArcRing(surface, cx, cy, innerR, 0, innerSweep, brassCol, pal.energy, a * 0.85, glow * 0.7);
      }
      if (build > 0.55) {
        drawArcRing(surface, cx, cy, coreR, 0, Math.PI * 2, highlight, pal.peak, a * 0.85, glow);
      }

      // 4 cardinal engraved directional crosshairs (stationary)
      if (build > 0.25) {
        const markT = easeOutCubic(clamp((build - 0.25) / 0.55));
        for (let k = 0; k < 4; k++) {
          const ang = (k * Math.PI) / 2;
          // Outer needle
          drawTick(surface, cx, cy, ang, outerR - 6, outerR + 10 * markT, highlight, pal.energy, a, glow);
          // Inner needle pointing toward center
          drawTick(surface, cx, cy, ang, coreR + 3, innerR + 4 * markT, brassCol, pal.muzzle, a * 0.9, glow * 0.7);
        }
      }

      // 8 diagonal engraved angular compass ticks rotating with outer ring
      if (build > 0.45) {
        const tickA = a * clamp((build - 0.45) / 0.45);
        for (let k = 0; k < 12; k++) {
          const ang = outerRot + (k * Math.PI * 2) / 12;
          const isMajor = k % 3 === 0;
          const rIn = isMajor ? outerR - 8 : outerR - 4;
          const rOut = isMajor ? outerR + 3 : outerR + 1;
          drawTick(surface, cx, cy, ang, rIn, rOut, isMajor ? highlight : darkBronze, pal.brass, tickA * 0.85, glow * 0.5);
        }
      }

      // Engraved diamond notches on mid-ring (dark fantasy compass feel, not sci-fi HUD)
      if (build > 0.6 && !opts.backgroundOnly) {
        const notchA = a * clamp((build - 0.6) / 0.4);
        for (let k = 0; k < 4; k++) {
          const ang = midRot + Math.PI / 4 + (k * Math.PI) / 2;
          const nx = cx + Math.cos(ang) * midR;
          const ny = cy + Math.sin(ang) * midR;
          const d = 3;
          drawLine(surface, nx, ny - d, nx + d, ny, highlight, 1, notchA);
          drawLine(surface, nx + d, ny, nx, ny + d, highlight, 1, notchA);
          drawLine(surface, nx, ny + d, nx - d, ny, highlight, 1, notchA);
          drawLine(surface, nx - d, ny, nx, ny - d, highlight, 1, notchA);
        }
      }

      // Subtle golden core dot
      if (build > 0.7) {
        const dotA = a * clamp((build - 0.7) / 0.3);
        putPixel(surface, cx, cy, pal.peak, dotA);
        putPixel(surface, cx - 1, cy, highlight, dotA * 0.8);
        putPixel(surface, cx + 1, cy, highlight, dotA * 0.8);
        putPixel(surface, cx, cy - 1, highlight, dotA * 0.8);
        putPixel(surface, cx, cy + 1, highlight, dotA * 0.8);
        if (!opts.backgroundOnly) {
          addRadialGlow(surface, cx, cy, 8 + lockPulse * 10, pal.muzzle, (0.22 + lockPulse * 0.45) * dotA);
        }
      }
    } else {
      // Secondary target markers around the viewport
      // Fade out slightly after their corresponding shot hits
      const postHit = time > m.lockAt + 0.15 ? clamp(1 - (time - (m.lockAt + 0.15)) / 0.55) : 1;
      if (postHit <= 0.02) continue;

      const lockFlash = Math.exp(-Math.pow((time - m.lockAt) / 0.08, 2));
      const r = baseR * (1.2 - 0.2 * build - lockFlash * 0.22);
      const a = globalAlpha * build * postHit * 0.82;
      const col = mixU32(pal.brass, pal.peak, lockFlash * 0.85);
      const rot = time * 0.65 * rotSpeed * (m.id === 'shot-2' ? -1 : 1);

      drawArcRing(surface, cx, cy, r, rot, Math.PI * 2 * build, col, pal.muzzle, a, 0.25 * a + lockFlash * 0.5, true);
      for (let k = 0; k < 4; k++) {
        const ang = (k * Math.PI) / 2 + Math.PI / 4;
        drawTick(surface, cx, cy, ang, r * 0.45, r + 4, col, pal.energy, a, 0.25 * a + lockFlash * 0.4);
      }
      putPixel(surface, cx, cy, pal.peak, a);
      if (lockFlash > 0.08) {
        addRadialGlow(surface, cx, cy, r * 0.9, pal.muzzle, lockFlash * 0.55);
      }
    }
  }
}
