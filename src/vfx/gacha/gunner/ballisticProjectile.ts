// Ballistic Projectile Renderer (Phase 3 — Precision Barrage).
// Renders high-speed golden bullet tracers, compact muzzle flashes at entry edges,
// drifting gun-smoke ribbons, and directional metallic spark showers.

import { clamp, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  blendPixel,
  drawLine,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { GunnerConfig, GunnerPaletteU32 } from './gunnerConfig';

export interface BallisticShotSpec {
  id: string;
  index: number;
  fireAt: number;
  travelDuration: number;
  /** Normalized start & target coordinates (0..1). */
  startNx: number;
  startNy: number;
  endNx: number;
  endNy: number;
  /** Optional ricochet waypoint (normalized). */
  ricochetNx?: number;
  ricochetNy?: number;
  /** Fraction of travelDuration at which ricochet occurs. */
  ricochetFrac?: number;
}

export function renderMuzzleFlash(
  surface: PixelSurface,
  x: number,
  y: number,
  angle: number,
  age: number,
  pal: GunnerPaletteU32,
  scale = 1,
): void {
  const dur = 0.14;
  if (age < 0 || age > dur) return;
  const k = 1 - age / dur;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  // Compact star-shaped directional muzzle flash
  const mainLen = (24 + k * 18) * scale;
  const sideLen = (11 + k * 8) * scale;

  drawLine(surface, x, y, x + cos * mainLen, y + sin * mainLen, pal.peak, Math.max(2, 3.2 * k * scale), k);
  drawLine(
    surface,
    x,
    y,
    x + Math.cos(angle + 0.42) * sideLen,
    y + Math.sin(angle + 0.42) * sideLen,
    pal.muzzle,
    Math.max(1, 2 * k * scale),
    k * 0.9,
  );
  drawLine(
    surface,
    x,
    y,
    x + Math.cos(angle - 0.42) * sideLen,
    y + Math.sin(angle - 0.42) * sideLen,
    pal.muzzle,
    Math.max(1, 2 * k * scale),
    k * 0.9,
  );
  fillDisc(surface, x + cos * 3, y + sin * 3, Math.max(2, 5.5 * k * scale), pal.peak, k);
  addRadialGlow(surface, x + cos * 6, y + sin * 6, 22 * scale, pal.muzzle, k * 0.72);
}

/** Render a single straight ballistic tracer segment from (x0,y0) to (x1,y1). */
export function renderBallisticSegment(
  surface: PixelSurface,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  progress: number, // 0..1 head travel; >1 means trail fading after impact
  trailAge: number, // seconds since segment ended (0 while traveling)
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
  seed: number,
): void {
  const trailLife = 0.42 * cfg.trailLifetime;
  const fade = trailAge <= 0 ? 1 : clamp(1 - trailAge / trailLife);
  if (fade <= 0.01) return;

  const headT = clamp(progress);
  const tailSpan = clamp(0.45 * cfg.trailLifetime, 0.18, 0.85);
  const tailT = trailAge > 0 ? clamp((trailAge / trailLife) * 0.75) : clamp(headT - tailSpan);

  const hx = x0 + (x1 - x0) * headT;
  const hy = y0 + (y1 - y0) * headT;
  const tx = x0 + (x1 - x0) * tailT;
  const ty = y0 + (y1 - y0) * tailT;

  const thick = Math.max(1, cfg.trailThickness);

  // 1. Subtle drifting gun-smoke ribbon behind the tracer
  const smokeSteps = cfg.quality === 'low' ? 12 : 24;
  for (let i = 0; i <= smokeSteps; i++) {
    const f = i / smokeSteps;
    const sx = tx + (hx - tx) * f;
    const sy = ty + (hy - ty) * f - trailAge * 14 * (0.5 + randHash(seed + i * 13));
    const jitterX = (randHash(seed + i * 29) - 0.5) * (3 + trailAge * 12);
    const jitterY = (randHash(seed + i * 47) - 0.5) * (3 + trailAge * 10);
    const sa = fade * 0.32 * (1 - f * 0.35);
    blendPixel(surface, sx + jitterX, sy + jitterY, pal.steel, sa);
    blendPixel(surface, sx + jitterX + 1, sy + jitterY, pal.gunmetal, sa * 0.8);
  }

  // 2. Outer bronze/gold energy wake
  drawLine(surface, tx, ty, hx, hy, pal.brass, Math.max(2, Math.round(3.2 * thick * fade)), fade * 0.65);
  // 3. Inner hot golden tracer
  drawLine(surface, tx + (hx - tx) * 0.25, ty + (hy - ty) * 0.25, hx, hy, pal.energy, Math.max(1, Math.round(1.8 * thick * fade)), fade * 0.92);
  // 4. Razor-sharp white-gold leading core
  if (progress <= 1.05) {
    const leadTail = clamp(headT - 0.14);
    const lx = x0 + (x1 - x0) * leadTail;
    const ly = y0 + (y1 - y0) * leadTail;
    drawLine(surface, lx, ly, hx, hy, pal.peak, Math.max(1, Math.round(1.5 * thick)), fade);
    fillDisc(surface, hx, hy, Math.max(1.5, 2.5 * thick), pal.peak, fade);
    addRadialGlow(surface, hx, hy, 12 * thick, pal.muzzle, fade * 0.72);
  }

  // 5. Fine brass spark flecks along the flight path
  const sparkCount = cfg.quality === 'low' ? 6 : 12;
  for (let i = 0; i < sparkCount; i++) {
    const f = randHash(seed + i * 71);
    if (f > headT) continue;
    const bx = x0 + (x1 - x0) * f;
    const by = y0 + (y1 - y0) * f;
    const drift = (trailAge + (headT - f) * 0.12) * 38;
    const ang = randHash(seed + i * 97) * Math.PI * 2;
    const sx = bx + Math.cos(ang) * drift;
    const sy = by + Math.sin(ang) * drift + drift * 0.25;
    const spA = fade * (1 - clamp(drift / 28));
    if (spA > 0.05) {
      const c = mixU32(pal.muzzle, pal.peak, randHash(seed + i * 113));
      putPixel(surface, sx, sy, c, spA);
      addLight(surface, sx, sy, pal.muzzle, spA * 0.5);
    }
  }
}

/** Helper to compute segment travel progress & post-impact trail age for a simple straight shot. */
export function renderStraightShot(
  surface: PixelSurface,
  shot: BallisticShotSpec,
  time: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
): { impacted: boolean; impactTime: number } {
  const dur = shot.travelDuration / clamp(cfg.projectileSpeed, 0.4, 2.5);
  const impactTime = shot.fireAt + dur;
  const age = time - shot.fireAt;
  if (age < 0) return { impacted: false, impactTime };

  const x0 = shot.startNx * surface.w;
  const y0 = shot.startNy * surface.h;
  const x1 = shot.endNx * surface.w;
  const y1 = shot.endNy * surface.h;
  const angle = Math.atan2(y1 - y0, x1 - x0);

  // Entry muzzle flash
  renderMuzzleFlash(surface, x0 + Math.cos(angle) * 6, y0 + Math.sin(angle) * 6, angle, age, pal, 0.95);

  const progress = easeOutCubic(clamp(age / dur));
  const trailAge = Math.max(0, time - impactTime);
  renderBallisticSegment(surface, x0, y0, x1, y1, age <= dur ? progress : 1.05, trailAge, cfg, pal, cfg.seed + shot.index * 509);

  return { impacted: time >= impactTime, impactTime };
}
