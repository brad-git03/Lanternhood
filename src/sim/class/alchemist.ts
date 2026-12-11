// Alchemist kit (64x64, ranged flask thrower): clips, skill clips, and effect metadata.
import alchemistKit from '../../../assets/characters/alchemist/modular/animation-and-equipment.json';
import alchemistEffects from '../../../assets/characters/alchemist/modular/skills/effects.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';
import { toClip } from './shared';

export type AlchemistSkillClip = 'miasma-pool' | 'tonic-toss' | 'volatile-flask' | 'experimental-elixir';

export const ALCHEMIST_ANIM: ActorAnimDef = {
  id: 'alchemist',
  frameSize: alchemistKit.frameSize,
  groundAnchor: alchemistKit.groundAnchor,
  rowOrder: alchemistKit.rowOrder as Direction[],
  clips: {
    idle: toClip(alchemistKit.clips.idle),
    walk: toClip(alchemistKit.clips.walk),
    attack: toClip(alchemistKit.clips.attack),
    death: toClip(alchemistKit.clips.death),
  },
};

export const ALCHEMIST_CAST_CLIP = toClip(alchemistKit.clips.cast);

export const ALCHEMIST_SKILL_CLIPS: Record<AlchemistSkillClip, ClipDef> = {
  'experimental-elixir': { framesPerDirection: 6, durationMs: [85, 85, 110, 120, 95, 90], playback: 'once', impactIndex: 3 },
  'miasma-pool': toClip(alchemistKit.clips['miasma-pool']),
  'tonic-toss': toClip(alchemistKit.clips['tonic-toss']),
  'volatile-flask': toClip(alchemistKit.clips['volatile-flask']),
};

export const ALCHEMIST_CLIP_META = alchemistKit.clips;
export const ALCHEMIST_FX = alchemistEffects;
