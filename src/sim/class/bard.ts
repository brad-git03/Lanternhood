// Bard kit (48x48, mage): prealigned hand-gear overlays, lute spellOrigin, and skill effects.
import bardKit from '../../../assets/characters/bard/modular/animation-and-equipment.json';
import bardFx from '../../../assets/characters/bard/modular/skills/skill-effects.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';
import type { SpellDef } from '../troops';

export type BardSkillClip = 'battle-song' | 'discord';

export interface BardFramePose {
  x: number;
  y: number;
  angleDegrees: number;
  flipX: boolean;
  visible: boolean;
  behindBody: boolean;
  spellOrigin?: { x: number; y: number };
}

type RawBardClip = ClipDef & { releaseIndex?: number };
const rawClips = bardKit.clips as unknown as Record<'idle' | 'walk' | 'death' | 'attack' | BardSkillClip, RawBardClip>;

export const BARD_ANIM: ActorAnimDef = {
  id: bardKit.id,
  frameSize: bardKit.frameSize,
  groundAnchor: bardKit.groundAnchor,
  rowOrder: bardKit.rowOrder as Direction[],
  clips: {
    idle: rawClips.idle,
    walk: rawClips.walk,
    attack: { ...rawClips.attack, impactIndex: rawClips.attack.releaseIndex },
    death: rawClips.death,
  },
};

export const BARD_SKILL_CLIPS: Record<BardSkillClip, ClipDef> = {
  'battle-song': { ...rawClips['battle-song'], impactIndex: rawClips['battle-song'].releaseIndex },
  discord: { ...rawClips.discord, impactIndex: rawClips.discord.releaseIndex },
};

export const BARD_FRAMES = bardKit.frames as unknown as Record<
  Direction,
  Record<'idle' | 'walk' | 'death' | 'attack' | BardSkillClip, BardFramePose[]>
>;

export const BARD_SOUND_WAVE: SpellDef = {
  id: 'bard-sound-wave',
  baseDamage: 2,
  matkCoefficient: 0.65,
  baseCastMs: 0,
};

export const BARD_PROJECTILE_META = {
  'sound-wave': bardFx.effects['sound-wave'],
  discord: bardFx.effects.discord,
};
