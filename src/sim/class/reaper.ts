import { blenderLoop, blenderFrames, blenderTimedClip } from './blender';
// Reaper kit (88x88, melee): clips, skill clips, and effect metadata.
import reaperKit from '../../../assets/characters/reaper/modular/animation-and-equipment.json';
import reaperEffects from '../../../assets/characters/reaper/modular/skills/effects.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';
import { toClip } from './shared';

export type ReaperSkillClip = 'blood-harvest' | 'executioners-mark';

export const REAPER_ANIM: ActorAnimDef = {
  id: 'reaper',
  frameSize: reaperKit.frameSize,
  groundAnchor: reaperKit.groundAnchor,
  rowOrder: reaperKit.rowOrder as Direction[],
  clips: {
    idle: blenderLoop('reaper', 'idle'),
    walk: blenderLoop('reaper', 'walk'),
    attack: blenderTimedClip('reaper', 'attack', toClip(reaperKit.clips.attack)),
    death: blenderTimedClip('reaper', 'death', toClip(reaperKit.clips.death)),
  },
};

export const REAPER_SKILL_CLIPS: Record<ReaperSkillClip, ClipDef> = {
  'blood-harvest': blenderTimedClip('reaper', 'blood-harvest', toClip(reaperKit.clips['blood-harvest'])),
  'executioners-mark': blenderTimedClip('reaper', 'executioners-mark', toClip(reaperKit.clips['executioners-mark'])),
};

export const REAPER_SCYTHE_GRIPS = blenderFrames<{ leadGrip: { x: number; y: number } }>('reaper');
export const REAPER_FX = reaperEffects;
