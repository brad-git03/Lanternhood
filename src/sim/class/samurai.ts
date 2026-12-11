// Samurai kit (128x96, dual-katana melee): clips, skill clips, multi-hit indices, and effect metadata.
import samuraiKit from '../../../assets/characters/samurai/modular/animation-and-equipment.json';
import samuraiEffects from '../../../assets/characters/samurai/modular/skills/effects.json';
import type { Action, ActorAnimDef, ClipDef, Direction } from '../clips';
import { toClip } from './shared';

export type SamuraiBasicClip = 'attack-main' | 'attack-off';
export type SamuraiSkillClip = 'triple-slash' | 'death-mark' | 'crimson-iaido';

export const SAMURAI_ANIM: ActorAnimDef = {
  id: 'samurai',
  frameSize: samuraiKit.frameSize,
  groundAnchor: samuraiKit.groundAnchor,
  rowOrder: samuraiKit.rowOrder as Direction[],
  clips: {
    idle: toClip(samuraiKit.clips.idle),
    walk: toClip(samuraiKit.clips.walk),
    attack: toClip(samuraiKit.clips['attack-main']),
    death: toClip(samuraiKit.clips.death),
  },
};

export type SamuraiAction = Exclude<Action, 'attack'> | SamuraiBasicClip | SamuraiSkillClip | 'cast';
export const SAMURAI_BASIC_CLIPS = {
  'attack-main': SAMURAI_ANIM.clips.attack,
  'attack-off': toClip(samuraiKit.clips['attack-off']),
};
export const SAMURAI_CHARGE_CLIP = toClip(samuraiKit.clips.cast);
export const SAMURAI_CLIP_META = samuraiKit.clips;

export const SAMURAI_SKILL_CLIPS: Record<SamuraiSkillClip, ClipDef> = {
  'triple-slash': toClip(samuraiKit.clips['triple-slash']),
  'death-mark': toClip(samuraiKit.clips['death-mark']),
  'crimson-iaido': toClip(samuraiKit.clips['crimson-iaido']),
};

// Play the first two swings of the triple-slash art, then its recovery.
export const SAMURAI_DOUBLE_SLASH: ClipDef = {
  ...SAMURAI_SKILL_CLIPS['triple-slash'],
  durationMs: SAMURAI_SKILL_CLIPS['triple-slash'].durationMs.map((ms, frame) => frame >= 5 && frame <= 7 ? 0 : ms),
};

export const SAMURAI_FX = samuraiEffects;
