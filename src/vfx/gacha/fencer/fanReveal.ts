// Fan-Shaped Reveal Generator (Phase 6 — The Final Flourish, 3.30s–3.90s).
// Procedurally divides the entire viewport into elongated, symmetrical tapered
// ornamental fan sections radiating from the geometric center so they seamlessly
// cover 100% of the screen before gracefully folding outward like a duelist's fan.

import { clamp } from '../shared/seededRandom';
import type { FencerConfig } from './fencerConfig';

export interface FanSection {
  readonly id: number;
  /** Polygon vertices in screen space covering this radial wedge. */
  readonly points: { x: number; y: number }[];
  /** Mid-angle of this fan blade. */
  readonly midAngle: number;
  /** Pivot point near the outer perimeter for graceful folding-fan rotation. */
  readonly pivotX: number;
  readonly pivotY: number;
  /** -1 for left half, +1 for right half (balanced opposing fan rotation). */
  readonly side: -1 | 1;
  /** Staggered opening delay (inner/top blades open first, outer blades follow). */
  readonly delay: number;
}

export interface FanRevealModel {
  readonly centerX: number;
  readonly centerY: number;
  readonly sections: readonly FanSection[];
}

export function buildFanRevealModel(
  w: number,
  h: number,
  centerX: number,
  centerY: number,
  cfg: FencerConfig,
): FanRevealModel {
  const count = clamp(Math.round(cfg.fanSectionCount), 8, 18);
  const evenCount = count % 2 === 0 ? count : count + 1;
  const diag = Math.hypot(w, h) * 1.15;
  const sections: FanSection[] = [];

  for (let i = 0; i < evenCount; i++) {
    // Start from top (-PI/2) so left and right halves mirror symmetrically!
    const a0 = -Math.PI * 0.5 + (i / evenCount) * Math.PI * 2;
    const a1 = -Math.PI * 0.5 + ((i + 1) / evenCount) * Math.PI * 2;
    const mid = (a0 + a1) * 0.5;
    const cosM = Math.cos(mid);
    const sinM = Math.sin(mid);

    // Full wedge covering from center past viewport edges (guarantees 100% closed seal!)
    const p0 = { x: centerX, y: centerY };
    const p1 = { x: centerX + Math.cos(a0) * diag, y: centerY + Math.sin(a0) * diag };
    const p2 = { x: centerX + Math.cos(a1) * diag, y: centerY + Math.sin(a1) * diag };

    // Pivot sits near the outer rim along the section's spine so blades swing open like a folding fan
    const pivotDist = Math.min(w, h) * 0.55;
    const pivotX = centerX + cosM * pivotDist;
    const pivotY = centerY + sinM * pivotDist;

    const side: -1 | 1 = cosM < 0 ? -1 : 1;
    // Top & central vertical blades open first, fanning smoothly around to the lower blades
    const topAlignment = (1 - Math.abs(sinM)) * 0.5 + (sinM < 0 ? 0 : 0.35);
    const delay = clamp(topAlignment * 0.24, 0, 0.24);

    sections.push({
      id: i,
      points: [p0, p1, p2],
      midAngle: mid,
      pivotX,
      pivotY,
      side,
      delay,
    });
  }

  return { centerX, centerY, sections };
}
