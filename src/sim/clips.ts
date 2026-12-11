// Animation timing data shared by the simulation (impact timing) and the view
// (frame selection). Nothing here depends on Phaser.
import skeletonJson from '../../assets/monsters/crypt-skeleton/crypt-skeleton-animation.json';

export type Direction = 'se' | 'sw' | 'nw' | 'ne';
export const DIRECTIONS: readonly Direction[] = ['se', 'sw', 'nw', 'ne'];
export type Action = 'idle' | 'walk' | 'attack' | 'death';
export const ACTIONS: readonly Action[] = ['idle', 'walk', 'attack', 'death'];

export interface ClipDef {
  framesPerDirection: number;
  /** Per-frame duration. Zero means hold this frame. */
  durationMs: number[];
  playback: 'hold' | 'loop' | 'once' | 'hold-last';
  impactIndex?: number;
}

export interface ActorAnimDef {
  id: string;
  /** Width of a square ground footprint. Omitted actors use their ground point. */
  footprintTiles?: number;
  frameSize: { width: number; height: number };
  groundAnchor: { x: number; y: number };
  rowOrder: Direction[];
  clips: Record<Action, ClipDef>;
}

export const SKELETON_ANIM: ActorAnimDef = {
  id: skeletonJson.id,
  frameSize: skeletonJson.frameSize,
  groundAnchor: skeletonJson.groundAnchor,
  rowOrder: skeletonJson.rowOrder as Direction[],
  clips: skeletonJson.clips as Record<Action, ClipDef>,
};

/** Total playback length of a clip (hold frames contribute nothing). */
export function clipLengthMs(clip: ClipDef): number {
  return clip.durationMs.reduce((a, b) => a + b, 0);
}

/** Resample authored timing cues across a configurable number of strikes. */
export function strikeTimings(cues: readonly number[], count: number): number[] {
  if (count === cues.length) return [...cues];
  if (count === 1) return [cues[0]];
  return Array.from({ length: count }, (_, index) => {
    const position = index * (cues.length - 1) / (count - 1);
    const left = Math.floor(position);
    return cues[left] + (cues[Math.ceil(position)] - cues[left]) * (position - left);
  });
}

/** Time from clip start until the impact frame is first displayed. */
export function impactTimeMs(clip: ClipDef): number {
  const idx = clip.impactIndex ?? 0;
  let t = 0;
  for (let i = 0; i < idx; i++) t += clip.durationMs[i];
  return t;
}

/** Frame index within a direction row for a clip at a given elapsed time. */
export function frameAt(clip: ClipDef, elapsedMs: number): number {
  const n = clip.framesPerDirection;
  if (n <= 1) return 0;
  let t = elapsedMs;
  if (clip.playback === 'loop') {
    const len = clipLengthMs(clip);
    t = len > 0 ? ((t % len) + len) % len : 0;
  }
  for (let i = 0; i < n; i++) {
    const d = clip.durationMs[i];
    if (d <= 0) return i; // hold frame
    if (t < d) return i;
    t -= d;
  }
  return n - 1;
}

/** Row-major frame id within an action sheet. */
export function frameId(def: ActorAnimDef, action: Action, dir: Direction, index: number): number {
  return def.rowOrder.indexOf(dir) * def.clips[action].framesPerDirection + index;
}
