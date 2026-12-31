// Effect H: Delayed Impact Controller (Phases 3–6).
// Coordinates the iconic anime swordsman timing:
//   - Freezes ambient petals & clouds during Phase 3 concentration
//   - Holds the entire screen 100% intact across Phase 4 strikes and Phase 5 delay
//   - Resumes petals selectively during Phase 5 so intersecting petals split cleanly
//   - Fires the sword-sheathing click cue right before Phase 6 triggers section separation

import { clamp, smoothstep } from '../shared/seededRandom';
import type { TransitionTimeline } from '../shared/transitionTimeline';
import type { SamuraiPhaseId } from './samuraiConfig';

export interface DelayedImpactState {
  /** Integrated petal/cloud drift clock (frozen during Phase 3–4, resumes in Phase 5). */
  readonly petalDriftTime: number;
  /** Seconds elapsed since petals resumed in Phase 5 (drives petal splitting). */
  readonly petalSplitElapsed: number;
  /** 0..1 sheathing "click" glint right at the end of Phase 5. */
  readonly sheathingCue: number;
  /** 0..1 lingering cut-line glow during Phase 5. */
  readonly lingeringCutGlow: number;
  /** True once Phase 6 separation has been triggered by the completed sheath. */
  readonly separated: boolean;
}

export function evaluateDelayedImpact(
  timeline: TransitionTimeline<SamuraiPhaseId>,
  rawTime: number,
): DelayedImpactState {
  const winUnsheathe = timeline.getPhase('unsheathe');
  const winDelay = timeline.getPhase('delayed-severance');
  const winSep = timeline.getPhase('severed-world');

  // Freeze petals smoothly during the second half of Phase 3 through Phase 4
  const freezeStart = winUnsheathe.start + winUnsheathe.duration * 0.45;
  const resumeStart = winDelay.start + winDelay.duration * 0.12;

  let petalDriftTime: number;
  if (rawTime <= freezeStart) {
    petalDriftTime = rawTime;
  } else if (rawTime <= resumeStart) {
    // Decelerate into crisp stillness
    const decel = Math.min(rawTime - freezeStart, 0.2);
    petalDriftTime = freezeStart + decel * 0.25;
  } else {
    const frozenAt = freezeStart + 0.05;
    petalDriftTime = frozenAt + (rawTime - resumeStart);
  }

  const petalSplitElapsed =
    rawTime >= resumeStart && rawTime < winSep.start ? rawTime - resumeStart : 0;

  // Sword-sheathing click cue fires in the final 35% of Phase 5
  const pDelay = timeline.progressOf('delayed-severance', Math.min(rawTime, timeline.duration));
  const sheathingCue =
    rawTime >= winDelay.start && rawTime <= winDelay.end
      ? smoothstep(0.62, 1.0, pDelay)
      : 0;

  const lingeringCutGlow =
    rawTime < winSep.start ? 1 - 0.35 * clamp(pDelay) : 0;

  return {
    petalDriftTime,
    petalSplitElapsed,
    sheathingCue,
    lingeringCutGlow,
    separated: rawTime >= winSep.start,
  };
}
