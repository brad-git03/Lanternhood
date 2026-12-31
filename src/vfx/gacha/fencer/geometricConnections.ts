// Geometric Connection Generator (Phase 5 — The Perfect Riposte, 2.70s–3.30s).
// Connects the 3 established rapier punctures with thin silver & champagne-gold
// lines into a refined triangular dueling crest, computing the exact centroid
// for the Final Riposte lunge and Fan-Shaped Flourish reveal.

import { clamp, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { FencerConfig, FencerPaletteU32 } from './fencerConfig';
import type { PuncturePoint } from './punctureSystem';

export interface GeometricCrestState {
  centroidX: number;
  centroidY: number;
  /** 0..1 triangle completion progress. */
  progress: number;
}

export function computeCrestCentroid(punctures: readonly PuncturePoint[]): { x: number; y: number } {
  if (punctures.length === 0) return { x: 320, y: 180 };
  let sx = 0;
  let sy = 0;
  for (const p of punctures) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / punctures.length, y: sy / punctures.length };
}

export function renderGeometricConnections(
  surface: PixelSurface,
  punctures: readonly PuncturePoint[],
  time: number,
  p5Start: number,
  riposteGlow: number,
  opacity: number,
  cfg: FencerConfig,
  pal: FencerPaletteU32,
): GeometricCrestState {
  const centroid = computeCrestCentroid(punctures);
  if (punctures.length < 3 || time < p5Start || opacity <= 0.02) {
    return { centroidX: centroid.x, centroidY: centroid.y, progress: 0 };
  }

  const speed = clamp(cfg.connectionSpeed, 0.5, 2.0);
  const progress = clamp(((time - p5Start) / 0.34) * speed);
  const segs = [
    [punctures[0], punctures[1]],
    [punctures[1], punctures[2]],
    [punctures[2], punctures[0]],
  ] as const;

  const lineCol = mixU32(pal.gold, pal.peak, riposteGlow * 0.75);
  for (let i = 0; i < 3; i++) {
    const segT = easeOutCubic(clamp((progress * 3) - i * 0.75));
    if (segT <= 0.01) continue;
    const [a, b] = segs[i];
    const ex = a.x + (b.x - a.x) * segT;
    const ey = a.y + (b.y - a.y) * segT;
    drawLine(surface, a.x, a.y, ex, ey, lineCol, 1, opacity * 0.92);
    addLight(surface, (a.x + ex) * 0.5, (a.y + ey) * 0.5, pal.gold, (0.32 + riposteGlow * 0.55) * opacity);
  }

  // Refined central target ring at the triangle's exact centroid (matches Storyboard 04!)
  if (progress > 0.55) {
    const ringA = easeOutCubic(clamp((progress - 0.55) / 0.45)) * opacity;
    const r = (Math.min(surface.w, surface.h) / 360) * 18;
    const steps = 40;
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const rx = Math.round(centroid.x + Math.cos(ang) * r);
      const ry = Math.round(centroid.y + Math.sin(ang) * r);
      putPixel(surface, rx, ry, mixU32(pal.silver, pal.peak, riposteGlow), ringA * 0.88);
    }
    // Delicate dotted outer circle circumscribing the triangle
    const outerR = Math.hypot(punctures[0].x - centroid.x, punctures[0].y - centroid.y) * 1.15;
    for (let i = 0; i < 72; i += 2) {
      const ang = (i / 72) * Math.PI * 2;
      putPixel(
        surface,
        Math.round(centroid.x + Math.cos(ang) * outerR),
        Math.round(centroid.y + Math.sin(ang) * outerR),
        pal.steel,
        ringA * 0.55,
      );
    }
  }

  return { centroidX: centroid.x, centroidY: centroid.y, progress };
}
