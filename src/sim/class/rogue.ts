// Rogue modular kit: 48x48 sheets, dual daggers, and skill effect metadata.
import rogueKit from '../../../assets/characters/rogue/modular/animation-and-equipment.json';
import rogueFx from '../../../assets/characters/rogue/modular/skills/skill-effects.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';

export type RogueSkillClip = 'backstab' | 'twin-strike';
export type RogueBasicClip = 'attack' | 'attack-off';

/** Ready/recover share the basic jab, while the off-hand motion uses Twin Strike's second thrust. */
export const ROGUE_OFFHAND_FRAMES = [
  { clip: 'attack', index: 0 },
  { clip: 'twin-strike', index: 3 },
  { clip: 'twin-strike', index: 4 },
  { clip: 'twin-strike', index: 5 },
  { clip: 'attack', index: 4 },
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
};

export const ROGUE_FRAMES = rogueKit.frames as unknown as Record<
  Direction,
  Record<'idle' | 'walk' | 'death' | 'attack' | RogueSkillClip, RogueFramePose[]>
>;

export const ROGUE_FX_META = rogueFx.effects;
