// Timeline engine for multi-phase cinematic gacha transitions.
// Supports arbitrary phase durations, total duration scaling, deterministic scrubbing,
// and phase-local normalized progress queries.

import { clamp } from './seededRandom';

export interface PhaseDefinition<TId extends string = string> {
  readonly id: TId;
  readonly label: string;
  readonly duration: number;
}

export interface PhaseWindow<TId extends string = string> {
  readonly id: TId;
  readonly label: string;
  readonly index: number;
  readonly start: number;
  readonly end: number;
  readonly duration: number;
}

export interface TimelineSample<TId extends string = string> {
  /** Clamped current time in seconds. */
  readonly time: number;
  /** Unclamped elapsed time (can exceed duration for post-reveal idle). */
  readonly rawTime: number;
  /** Total transition duration in seconds. */
  readonly duration: number;
  /** Overall normalized progress [0, 1]. */
  readonly progress: number;
  /** Currently active phase window. */
  readonly phase: PhaseWindow<TId>;
  /** Local progress [0, 1] inside the active phase. */
  readonly phaseProgress: number;
  /** True once rawTime >= duration. */
  readonly completed: boolean;
  /** Time elapsed after transition completion (for ambient idle loop). */
  readonly idleTime: number;
}

export class TransitionTimeline<TId extends string = string> {
  readonly phases: readonly PhaseWindow<TId>[];
  readonly duration: number;
  private readonly byId: Map<TId, PhaseWindow<TId>>;

  constructor(defs: readonly PhaseDefinition<TId>[], targetDuration?: number) {
    const rawTotal = defs.reduce((acc, d) => acc + Math.max(0.01, d.duration), 0);
    const scale = targetDuration && targetDuration > 0 ? targetDuration / rawTotal : 1;
    let cursor = 0;
    const windows: PhaseWindow<TId>[] = [];
    this.byId = new Map();

    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      const dur = Math.max(0.01, d.duration) * scale;
      const win: PhaseWindow<TId> = {
        id: d.id,
        label: d.label,
        index: i,
        start: cursor,
        end: cursor + dur,
        duration: dur,
      };
      windows.push(win);
      this.byId.set(d.id, win);
      cursor += dur;
    }

    this.phases = windows;
    this.duration = cursor;
  }

  getPhase(id: TId): PhaseWindow<TId> {
    const w = this.byId.get(id);
    if (!w) throw new Error(`Unknown transition phase: ${id}`);
    return w;
  }

  /** Normalized [0, 1] progress inside a specific phase (0 before, 1 after). */
  progressOf(id: TId, time: number): number {
    const w = this.getPhase(id);
    return clamp((time - w.start) / w.duration);
  }

  /** True if time falls inside [start, end) (or at exact end for the final phase). */
  isInPhase(id: TId, time: number): boolean {
    const w = this.getPhase(id);
    if (w.index === this.phases.length - 1) {
      return time >= w.start && time <= w.end;
    }
    return time >= w.start && time < w.end;
  }

  sample(rawTime: number): TimelineSample<TId> {
    const safeRaw = Math.max(0, rawTime);
    const time = Math.min(safeRaw, this.duration);
    let active = this.phases[this.phases.length - 1];
    for (let i = 0; i < this.phases.length; i++) {
      const p = this.phases[i];
      if (time < p.end || i === this.phases.length - 1) {
        active = p;
        break;
      }
    }
    const phaseProgress = clamp((time - active.start) / active.duration);
    return {
      time,
      rawTime: safeRaw,
      duration: this.duration,
      progress: this.duration > 0 ? clamp(time / this.duration) : 1,
      phase: active,
      phaseProgress,
      completed: safeRaw >= this.duration,
      idleTime: Math.max(0, safeRaw - this.duration),
    };
  }
}
