// Final Riposte Controller (Phase 5 — 2.70s–3.30s).
// Brief poised anticipation silhouette gathering silver-gold energy at the rapier tip,
// followed by a razor-thin decisive lunge into the triangle centroid that activates
// all three punctures simultaneously and triggers the Fan-Shaped Final Flourish.

import { clamp, easeOutCubic } from '../shared/seededRandom';
import {
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { FencerConfig, FencerPaletteU32 } from './fencerConfig';
import { FencerSilhouetteMaskSet, renderFencerSilhouette } from './precisionLunge';

export interface RiposteState {
  /** 0..1 resonance glow pulsed across all 3 punctures upon final impact. */
  resonanceGlow: number;
  /** True once final riposte has struck the centroid (~3.16s). */
  hasStruck: boolean;
}

export function renderFinalRiposte(
  surface: PixelSurface,
  time: number,
  p5Start: number,
  p5End: number,
  centroidX: number,
  centroidY: number,
  cfg: FencerConfig,
  pal: FencerPaletteU32,
  masks?: FencerSilhouetteMaskSet,
): RiposteState {
  const dur = Math.max(0.2, p5End - p5Start);
  const lungeAt = p5Start + dur * 0.62; // ~3.07s
  const strikeAt = p5Start + dur * 0.78; // ~3.17s

  if (time < p5Start + dur * 0.25 || time > p5End + 0.16) {
    return { resonanceGlow: 0, hasStruck: time >= strikeAt };
  }

  const { w, h } = surface;
  const spriteScale = (Math.min(w, h) / 360) * 1.95;
  const startX = w * 0.12;
  const startY = centroidY;
  const intensity = clamp(cfg.riposteIntensity, 0.5, 1.8);

  // 1. Poised anticipation stance on the left gathering silver-gold tip energy
  if (time < lungeAt) {
    const prepT = clamp((time - (p5Start + dur * 0.25)) / Math.max(0.05, lungeAt - (p5Start + dur * 0.25)));
    renderFencerSilhouette(surface, startX + 26, startY + 26, spriteScale, 1, 'enGarde', prepT * 0.9, pal, masks, pal.gold);
    const tipX = startX + 54;
    const tipY = startY;
    fillDisc(surface, tipX, tipY, 2 + prepT * 2.5, pal.peak, prepT);
    addRadialGlow(surface, tipX, tipY, 12 + prepT * 18, pal.gold, prepT * 0.78 * intensity);
    return { resonanceGlow: prepT * 0.25, hasStruck: false };
  }

  // 2. Explosive razor-thin final horizontal lunge directly into the triangle centroid!
  const lungeT = easeOutCubic(clamp((time - lungeAt) / Math.max(0.04, strikeAt - lungeAt)));
  const postStrike = Math.max(0, time - strikeAt);
  const trailFade = postStrike <= 0 ? 1 : clamp(1 - postStrike / 0.26);

  const hx = startX + (centroidX - startX) * lungeT;
  const hy = startY + (centroidY - startY) * lungeT;

  if (trailFade > 0.02) {
    // Brilliant horizontal piercing needle beam (matches Storyboard 04!)
    drawLine(surface, 0, centroidY, hx, hy, pal.gold, 3, trailFade * 0.72);
    drawLine(surface, 0, centroidY, hx, hy, pal.peak, 1, trailFade);
    addLight(surface, hx, hy, pal.peak, trailFade * 0.85 * intensity);
  }

  // Poised riposte silhouette briefly visible right behind the strike
  if (postStrike < 0.14) {
    const sa = (1 - postStrike / 0.14) * 0.85;
    renderFencerSilhouette(surface, centroidX - 32, centroidY + 24, spriteScale, 1, 'riposte', sa, pal, masks, pal.peak);
  }

  // 3. Compact, refined circular piercing ripple at centroid (NO giant explosion!)
  let resonanceGlow = 0;
  if (postStrike >= 0 && postStrike < 0.34) {
    const rk = 1 - postStrike / 0.34;
    resonanceGlow = rk * intensity;
    const r = 6 + easeOutCubic(postStrike / 0.34) * (Math.min(w, h) * 0.34);
    const steps = Math.max(36, Math.ceil(r * 4.5));
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const rx = Math.round(centroidX + Math.cos(ang) * r);
      const ry = Math.round(centroidY + Math.sin(ang) * r);
      putPixel(surface, rx, ry, mixU32(pal.gold, pal.peak, rk), rk * 0.9);
      addLight(surface, rx, ry, pal.peak, rk * 0.55 * intensity);
    }
    if (postStrike < 0.12) {
      const fk = 1 - postStrike / 0.12;
      fillDisc(surface, centroidX, centroidY, 4 + fk * 7, pal.peak, fk);
      addRadialGlow(surface, centroidX, centroidY, 26, pal.gold, fk * 0.85 * intensity);
    }
  }

  return { resonanceGlow: clamp(resonanceGlow), hasStruck: time >= strikeAt };
}
