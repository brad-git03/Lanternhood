// Rogue v2 modular kit: 96x96 sheets, dual daggers, and skill effect metadata.
import rogueKit from '../../../assets/characters/rogue/modular/animation-and-equipment.json';
import rogueFx from '../../../assets/characters/rogue/modular/skills/skill-effects.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';

export type RogueSkillClip = 'backstab' | 'twin-strike' | 'attack-off' | 'fan-of-knives' | 'shadow-evade' | 'sonic-slash';
export type RogueBasicClip = 'attack' | 'attack-off';

/** Off-hand basic attack plays the dedicated 6-frame Spinning X-Cut clip. */
export const ROGUE_OFFHAND_FRAMES = [
  { clip: 'attack-off', index: 0 },
  { clip: 'attack-off', index: 1 },
  { clip: 'attack-off', index: 2 },
  { clip: 'attack-off', index: 3 },
  { clip: 'attack-off', index: 4 },
  { clip: 'attack-off', index: 5 },
] as const;

export interface RogueFramePose {
  x: number;
  y: number;
  angleDegrees: number;
  flipX: boolean;
  visible: boolean;
  behindBody: boolean;
  bladeTip?: { x: number; y: number };
}

type RawRogueClip = ClipDef & { impactIndices?: number[]; impactSlots?: string[] };
const rawClips = rogueKit.clips as unknown as Record<
  'idle' | 'walk' | 'death' | 'attack' | RogueSkillClip,
  RawRogueClip
>;

export const ROGUE_ANIM: ActorAnimDef = {
  id: rogueKit.id,
  frameSize: rogueKit.frameSize,
  groundAnchor: rogueKit.groundAnchor,
  rowOrder: rogueKit.rowOrder as Direction[],
  clips: {
    idle: rawClips.idle,
    walk: rawClips.walk,
    attack: rawClips.attack,
    death: rawClips.death,
  },
};

export const ROGUE_SKILL_CLIPS: Record<RogueSkillClip, ClipDef & { impactIndices?: number[] }> = {
  backstab: rawClips.backstab,
  'twin-strike': rawClips['twin-strike'],
  'attack-off': rawClips['attack-off'],
  'fan-of-knives': rawClips['fan-of-knives'],
  'shadow-evade': rawClips['shadow-evade'],
  'sonic-slash': rawClips['sonic-slash'],
};

export const ROGUE_FRAMES = rogueKit.frames as unknown as Record<
  Direction,
  Record<'idle' | 'walk' | 'death' | 'attack' | RogueSkillClip, RogueFramePose[]>
>;

export const ROGUE_FX_META = rogueFx.effects;
