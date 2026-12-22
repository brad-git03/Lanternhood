import { blenderLoop } from './blender';
// Crusader kit (64x56, melee): clips, skill clips, and effect metadata.
import crusaderKit from '../../../assets/characters/crusader/modular/animation-and-equipment.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';
import { toClip } from './shared';

export type CrusaderSkillClip = 'enrage-call' | 'judgement-smite' | 'bastion-of-faith';
export const CRUSADER_ANIM: ActorAnimDef = {
  id: 'crusader',
  frameSize: crusaderKit.frameSize,
  groundAnchor: crusaderKit.groundAnchor,
  rowOrder: crusaderKit.directionOrder as Direction[],
  clips: {
    idle: blenderLoop('crusader', 'idle'),
    walk: blenderLoop('crusader', 'walk'),
    attack: toClip(crusaderKit.clips.attack),
    death: toClip(crusaderKit.clips.death),
  },
};
export const CRUSADER_SKILL_CLIPS: Record<CrusaderSkillClip, ClipDef> = {
  'enrage-call': toClip(crusaderKit.clips['enrage-call']),
  'judgement-smite': toClip(crusaderKit.clips['judgement-smite']),
  'bastion-of-faith': toClip(crusaderKit.clips['bastion-of-faith']),
};
export const CRUSADER_FX = crusaderKit.effects;
