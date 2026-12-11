// Dragoon kit (112x96, melee halberdier): clips, skill clips, and effect metadata.
import dragoonKit from '../../../assets/characters/dragoon/modular/animation-and-equipment.json';
import dragoonEffects from '../../../assets/characters/dragoon/modular/skills/effects.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';
import { toClip } from './shared';

export type DragoonSkillClip = 'skyward-leap' | 'piercing-skewer' | 'dragonrend-sweep';

export const DRAGOON_ANIM: ActorAnimDef = {
  id: 'dragoon',
  frameSize: dragoonKit.frameSize,
  groundAnchor: dragoonKit.groundAnchor,
  rowOrder: dragoonKit.rowOrder as Direction[],
  clips: {
    idle: toClip(dragoonKit.clips.idle),
    walk: toClip(dragoonKit.clips.walk),
    attack: toClip(dragoonKit.clips.attack),
    death: toClip(dragoonKit.clips.death),
  },
};

export const DRAGOON_SKILL_CLIPS: Record<DragoonSkillClip, ClipDef> = {
  'skyward-leap': toClip(dragoonKit.clips['skyward-leap']),
  'piercing-skewer': toClip(dragoonKit.clips['piercing-skewer']),
  'dragonrend-sweep': toClip(dragoonKit.clips['dragonrend-sweep']),
};

const leapClip = dragoonKit.clips['skyward-leap'];
const leapFrameTime = (index: number) => leapClip.durationMs.slice(0, index).reduce((total, ms) => total + ms, 0);
export const SKYWARD_LEAP_CUES = {
  takeoff: leapFrameTime(leapClip.effects.find((cue) => cue.id === 'skyward-takeoff')!.startIndex),
  descent: leapFrameTime(leapClip.effects.find((cue) => cue.id === 'skyward-descent')!.startIndex),
  landing: leapFrameTime(leapClip.impactIndex),
};

export function dragoonHalberdTip(clip: DragoonSkillClip | 'idle' | 'walk' | 'attack' | 'death', facing: Direction, index: number) {
  return dragoonKit.clips[clip].sockets[facing][index]?.spearTip ?? null;
}

export const DRAGOON_FX = dragoonEffects;
