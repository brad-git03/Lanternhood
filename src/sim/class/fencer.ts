import { blenderLoop, blenderFrames } from './blender';
// Fencer kit (96x96, melee duelist): rapier clips, skill clips, per-frame sockets, and effect metadata.
import fencerKit from '../../../assets/characters/fencer/modular/animation-and-equipment.json';
import fencerEffects from '../../../assets/characters/fencer/modular/skills/skill-effects.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';
import { toClip } from './shared';

export type FencerSkillClip = 'piercing-lunge' | 'riposte' | 'en-garde' | 'thousandfold-thrust';
export type FencerAction = 'idle' | 'walk' | 'attack' | 'cast' | 'death' | FencerSkillClip;

export interface FencerFramePose {
  grip: { x: number; y: number; angleDegrees: number; flipY: boolean; behindBody: boolean };
  behindBody?: boolean;
  bladeTip?: { x: number; y: number };
  rightPalm?: { x: number; y: number };
}

const clips = fencerKit.clips;

export const FENCER_ANIM: ActorAnimDef = {
  id: 'fencer',
  frameSize: fencerKit.frameSize,
  groundAnchor: fencerKit.groundAnchor,
  rowOrder: fencerKit.rowOrder as Direction[],
  clips: {
    idle: blenderLoop('fencer', 'idle'),
    walk: blenderLoop('fencer', 'walk'),
    attack: toClip(clips.attack),
    death: toClip(clips.death),
  },
};

export const FENCER_SKILL_CLIPS: Record<FencerSkillClip, ClipDef> = {
  'piercing-lunge': toClip(clips['piercing-lunge']),
  riposte: toClip(clips.riposte),
  'en-garde': toClip(clips['en-garde']),
  'thousandfold-thrust': toClip(clips['thousandfold-thrust']),
};

const frameTime = (durations: number[], index: number) => durations.slice(0, index).reduce((t, ms) => t + ms, 0);

/** Piercing Lunge root motion: progress (0..1) of the dash along the locked facing, by unscaled clip time. */
export const LUNGE_MOTION = clips['piercing-lunge'].motion.keyframes;
export function lungeProgress(clipMs: number): number {
  const keys = LUNGE_MOTION;
  if (clipMs <= keys[0].atMs) return 0;
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1];
    const b = keys[i];
    if (clipMs <= b.atMs) return a.progress + ((clipMs - a.atMs) / (b.atMs - a.atMs)) * (b.progress - a.progress);
  }
  return 1;
}

/** Riposte cue times (unscaled clip ms). */
export const RIPOSTE_CUES = {
  block: frameTime(clips.riposte.durationMs, clips.riposte.blockIndex),
  counter: frameTime(clips.riposte.durationMs, clips.riposte.counterImpactIndex),
};

/** Thousandfold Thrust: hit offsets from the cast start (8 needle thrusts, then the finisher). */
export const THOUSANDFOLD_HIT_OFFSETS_MS: readonly number[] = clips['thousandfold-thrust'].hitOffsetsMs;

export const FENCER_FRAMES = blenderFrames<FencerFramePose>('fencer');

export const FENCER_FX = fencerEffects;
