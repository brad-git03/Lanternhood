// Phantom Dash Controller (Phase 3 — Phantom Movement, 1.40s–2.20s).
// Orchestrates 5 rapid, coordinated cinematic dashes across the viewport with
// curved & straight trajectories, narrow blue-silver motion streaks, wind lines,
// origin/destination smoke puffs, and trajectory-aligned afterimages.

import { clamp, easeInOutCubic, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  drawLine,
  mixU32,
} from '../shared/screenEffects';
import type { NinjaConfig, NinjaPaletteU32 } from './ninjaConfig';
import { NinjaSilhouetteMaskSet, renderNinjaSilhouette, renderSmokePoof } from './shadowClones';
import { AfterimageSample, renderAfterimageTrail } from './afterimageTrail';

export interface PhantomDashSpec {
  index: number;
  startAt: number;
  duration: number;
  /** Quadratic Bezier start, control, and end points (normalized 0..1). */
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  scale: number;
}

export function getPhantomDashSpecs(): PhantomDashSpec[] {
  return [
    // 1. Fast horizontal left -> right sweep
    { index: 1, startAt: 1.40, duration: 0.28, x0: 0.08, y0: 0.58, cx: 0.50, cy: 0.44, x1: 0.90, y1: 0.48, scale: 1.05 },
    // 2. Diagonal upper-right -> lower-left slash-step
    { index: 2, startAt: 1.56, duration: 0.28, x0: 0.88, y0: 0.22, cx: 0.52, cy: 0.46, x1: 0.14, y1: 0.76, scale: 1.08 },
    // 3. Counter-dash lower-left -> upper-right
    { index: 3, startAt: 1.72, duration: 0.26, x0: 0.16, y0: 0.74, cx: 0.46, cy: 0.34, x1: 0.84, y1: 0.28, scale: 1.0 },
    // 4. High-speed wrap right -> left across center
    { index: 4, startAt: 1.88, duration: 0.24, x0: 0.92, y0: 0.62, cx: 0.50, cy: 0.72, x1: 0.12, y1: 0.42, scale: 1.04 },
    // 5. Final convergence dash into center for Phase 4/5
    { index: 5, startAt: 2.00, duration: 0.24, x0: 0.14, y0: 0.42, cx: 0.34, cy: 0.36, x1: 0.50, y1: 0.52, scale: 1.12 },
  ];
}

export function evalDashPoint(
  d: PhantomDashSpec,
  t: number,
  w: number,
  h: number,
): { x: number; y: number } {
  const u = clamp(t);
  const inv = 1 - u;
  const nx = inv * inv * d.x0 + 2 * inv * u * d.cx + u * u * d.x1;
  const ny = inv * inv * d.y0 + 2 * inv * u * d.cy + u * u * d.y1;
  return { x: nx * w, y: ny * h };
}

export function renderPhantomDashes(
  surface: PixelSurface,
  time: number,
  cfg: NinjaConfig,
  pal: NinjaPaletteU32,
  showAfterimages: boolean,
  showTrails: boolean,
  masks?: NinjaSilhouetteMaskSet,
): void {
  const { w, h } = surface;
  const minDim = Math.min(w, h);
  const baseScale = (minDim / 360) * 1.58;
  const speed = clamp(cfg.dashSpeed, 0.5, 2.2);
  const dashes = getPhantomDashSpecs();

  for (const d of dashes) {
    if (cfg.testDashIndex > 0 && d.index !== cfg.testDashIndex) continue;

    const dur = d.duration / speed;
    const age = time - d.startAt;
    if (age < 0 || age > dur + 0.32) continue;

    const sc = baseScale * d.scale;
    const pStart = evalDashPoint(d, 0, w, h);
    const pEnd = evalDashPoint(d, 1, w, h);

    // Origin & destination smoke puffs
    if (age < 0.24) {
      renderSmokePoof(surface, pStart.x, pStart.y - 6 * sc, age, 0.24, sc * 0.72, cfg.seed + d.index * 131, pal);
    }
    const endAge = age - dur;
    if (endAge >= 0 && endAge < 0.24) {
      renderSmokePoof(surface, pEnd.x, pEnd.y - 6 * sc, endAge, 0.24, sc * 0.76, cfg.seed + d.index * 197, pal);
    }

    const headRaw = clamp(age / dur);
    const headT = easeInOutCubic(headRaw);
    const trailFade = endAge <= 0 ? 1 : clamp(1 - endAge / 0.28);
    if (trailFade <= 0.02) continue;

    const facing: -1 | 1 = d.x1 >= d.x0 ? 1 : -1;

    // 1. Narrow directional dash streaks & wind lines along the curve
    if (showTrails) {
      const segs = 16;
      const tailT = endAge > 0 ? easeOutCubic(clamp(endAge / 0.26)) : clamp(headT - 0.55);
      for (let s = 0; s < segs; s++) {
        const u0 = tailT + (headT - tailT) * (s / segs);
        const u1 = tailT + (headT - tailT) * ((s + 1) / segs);
        if (u1 <= u0 + 0.001) continue;
        const a = evalDashPoint(d, u0, w, h);
        const b = evalDashPoint(d, u1, w, h);
        const k = ((s + 1) / segs) * trailFade;
        const col = mixU32(pal.phantom, pal.moonlit, k);
        // Upper & lower parallel speed ribbons around torso height
        drawLine(surface, a.x, a.y - 12 * sc, b.x, b.y - 12 * sc, col, Math.max(1, Math.round(2 * k)), k * 0.85);
        drawLine(surface, a.x, a.y - 4 * sc, b.x, b.y - 4 * sc, pal.steel, 1, k * 0.7);
        drawLine(surface, a.x, a.y + 4 * sc, b.x, b.y + 4 * sc, pal.phantom, 1, k * 0.55);
        if (k > 0.5) {
          addLight(surface, b.x, b.y - 10 * sc, pal.moonlit, k * 0.38);
        }
      }
    }

    // 2. Trajectory-aligned Afterimage Trail
    if (showAfterimages) {
      const count = clamp(Math.round(cfg.afterimageCount), 1, 8);
      const stepBack = 0.095 * clamp(cfg.afterimageSpacing, 0.4, 2.0);
      const samples: AfterimageSample[] = [];
      for (let i = 1; i <= count; i++) {
        const u = headT - i * stepBack;
        if (u < 0 || (endAge > 0 && u < endAge / 0.28)) continue;
        const pt = evalDashPoint(d, u, w, h);
        samples.push({
          x: pt.x,
          y: pt.y,
          facing,
          ageRatio: clamp((i / (count + 0.5)) + (endAge > 0 ? endAge / 0.25 : 0)),
          scale: sc,
        });
      }
      renderAfterimageTrail(surface, samples, cfg, pal, time, cfg.seed + d.index * 313, masks);
    }

    // 3. Active leading shadow ninja silhouette during the dash
    if (age <= dur + 0.04) {
      const pos = evalDashPoint(d, headT, w, h);
      renderNinjaSilhouette(surface, pos.x, pos.y, sc, facing, 'dash', 0.94 * trailFade, pal, {
        tintColor: pal.dark,
        rimColor: pal.peak,
        seed: cfg.seed + d.index * 71,
        time,
        stretchX: cfg.reducedMotion ? 1 : 1.10,
        masks,
      });
    }
  }
}
