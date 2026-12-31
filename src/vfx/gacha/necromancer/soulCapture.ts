// Effect E: Tendril Soul Capture System (Phase 4 — Harvest of Souls).
// Deterministically assigns each spectral soul to at most one nearby living tendril with
// staggered capture timings, locking captured souls inside the tendril's coiled tip and
// emitting drain events for SoulEnergyTransfer.

import { clamp } from '../shared/seededRandom';
import {
  evalSoulFreePosition,
  type EvaluatedSoul,
  type SoulState,
  type SpectralSoulSpec,
} from './spectralSouls';

export interface CaptureAssignment {
  readonly soulId: number;
  readonly tendrilId: number;
  /** Time (in Phase 4 local seconds) when the tendril begins reaching for this soul. */
  readonly reachStart: number;
  /** Time (in Phase 4 local seconds) when the tendril tip coils around and captures the soul. */
  readonly captureAt: number;
  /** Time (in Phase 4 local seconds) when the soul finishes draining into the tendril. */
  readonly drainEnd: number;
}

export interface TendrilAnchor {
  readonly id: number;
  readonly rootX: number;
  readonly rootY: number;
}

export class SoulCaptureScheduler {
  readonly assignments: readonly CaptureAssignment[];
  private readonly bySoul: Map<number, CaptureAssignment>;
  private readonly byTendril: Map<number, CaptureAssignment>;

  constructor(
    souls: readonly SpectralSoulSpec[],
    tendrils: readonly TendrilAnchor[],
    width: number,
    height: number,
    harvestDuration: number,
    captureFrequency: number,
    drainDuration: number,
  ) {
    this.bySoul = new Map();
    this.byTendril = new Map();
    const assignments: CaptureAssignment[] = [];

    if (souls.length === 0 || tendrils.length === 0) {
      this.assignments = assignments;
      return;
    }

    const usedTendrils = new Set<number>();
    const freq = clamp(captureFrequency, 0.4, 2.0);
    const drainSec = clamp(drainDuration, 0.16, 0.75);
    const maxCaptures = Math.min(souls.length, tendrils.length, Math.max(4, Math.round(souls.length * 0.85)));

    // Pair each soul with its nearest unclaimed tendril (1:1 exclusive ownership)
    for (let i = 0; i < maxCaptures; i++) {
      const soul = souls[i];
      const sx = soul.xNorm * width;
      const sy = soul.yNorm * height;

      let bestTendril: TendrilAnchor | null = null;
      let bestDist2 = Infinity;
      for (let t = 0; t < tendrils.length; t++) {
        const cand = tendrils[t];
        if (usedTendrils.has(cand.id)) continue;
        const d2 = (cand.rootX - sx) * (cand.rootX - sx) + (cand.rootY - sy) * (cand.rootY - sy);
        if (d2 < bestDist2) {
          bestDist2 = d2;
          bestTendril = cand;
        }
      }
      if (!bestTendril) break;

      usedTendrils.add(bestTendril.id);
      // Staggered capture events across Phase 4 so each capture reads clearly!
      const staggerSpan = Math.max(0.18, (harvestDuration - drainSec * 0.7) / freq);
      const frac = maxCaptures > 1 ? i / (maxCaptures - 1) : 0;
      const reachStart = clamp(frac * staggerSpan * 0.65, 0, harvestDuration * 0.65);
      const captureAt = reachStart + Math.min(0.22, harvestDuration * 0.24);
      const drainEnd = captureAt + drainSec;

      const assign: CaptureAssignment = {
        soulId: soul.id,
        tendrilId: bestTendril.id,
        reachStart,
        captureAt,
        drainEnd,
      };
      assignments.push(assign);
      this.bySoul.set(soul.id, assign);
      this.byTendril.set(bestTendril.id, assign);
    }

    this.assignments = assignments;
  }

  getForTendril(tendrilId: number): CaptureAssignment | undefined {
    return this.byTendril.get(tendrilId);
  }

  getForSoul(soulId: number): CaptureAssignment | undefined {
    return this.bySoul.get(soulId);
  }

  /**
   * Evaluate every spectral soul's state and position at `harvestElapsed` seconds after Phase 4 start.
   */
  evaluateSouls(
    souls: readonly SpectralSoulSpec[],
    width: number,
    height: number,
    harvestElapsed: number,
    soulSpeed: number,
  ): EvaluatedSoul[] {
    const out: EvaluatedSoul[] = [];
    for (let i = 0; i < souls.length; i++) {
      const spec = souls[i];
      const assign = this.bySoul.get(spec.id);

      let state: SoulState = 'roaming';
      let captureProgress = 0;
      let drainProgress = 0;
      let brightness = 0;
      let alpha = spec.opacity * clamp(harvestElapsed / 0.18);

      // Freeze free motion once captured so the tendril visibly restricts the soul
      const motionTime = assign && harvestElapsed > assign.captureAt ? assign.captureAt : Math.max(0, harvestElapsed);
      const pos = evalSoulFreePosition(spec, width, height, motionTime, soulSpeed);

      if (assign && harvestElapsed >= assign.reachStart) {
        if (harvestElapsed < assign.captureAt) {
          state = 'targeted';
          captureProgress = clamp((harvestElapsed - assign.reachStart) / Math.max(0.01, assign.captureAt - assign.reachStart));
          brightness = captureProgress * 0.35;
        } else if (harvestElapsed < assign.drainEnd) {
          const dt = (harvestElapsed - assign.captureAt) / Math.max(0.01, assign.drainEnd - assign.captureAt);
          state = dt < 0.25 ? 'captured' : 'draining';
          captureProgress = 1;
          drainProgress = clamp(dt);
          brightness = 0.55 + 0.45 * Math.sin(dt * Math.PI);
          alpha *= 1 - drainProgress * 0.92;
        } else {
          state = 'dissolved';
          captureProgress = 1;
          drainProgress = 1;
          alpha = 0;
        }
      }

      out.push({
        spec,
        x: pos.x,
        y: pos.y,
        state,
        captureProgress,
        drainProgress,
        alpha: clamp(alpha),
        brightness,
      });
    }
    return out;
  }

  /** Total normalized soul energy accumulated in the central ritual core (0..1). */
  accumulatedCoreEnergy(harvestElapsed: number): number {
    if (this.assignments.length === 0 || harvestElapsed <= 0) return 0;
    let sum = 0;
    for (let i = 0; i < this.assignments.length; i++) {
      const a = this.assignments[i];
      if (harvestElapsed <= a.captureAt) continue;
      sum += clamp((harvestElapsed - a.captureAt) / Math.max(0.01, a.drainEnd - a.captureAt));
    }
    return clamp(sum / this.assignments.length);
  }
}
