import { blenderLoop } from './blender';
// Ninja kit (48x48, ranged): clips, skill clips, and effect metadata.
import ninjaKit from '../../../assets/characters/ninja/modular/animation-and-equipment.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';
import { toClip } from './shared';

export type NinjaSkillClip = 'smoke-veil';
export const NINJA_ANIM: ActorAnimDef = {
  id: 'ninja',
  frameSize: ninjaKit.frameSize,
  groundAnchor: ninjaKit.groundAnchor,
  rowOrder: ninjaKit.directionOrder as Direction[],
  clips: {
    idle: blenderLoop('ninja', 'idle'),
    walk: blenderLoop('ninja', 'walk'),
    attack: toClip(ninjaKit.clips.attack),
    death: toClip(ninjaKit.clips.death),
  },
};
export const NINJA_SKILL_CLIPS: Record<NinjaSkillClip, ClipDef> = {
  'smoke-veil': toClip(ninjaKit.clips['smoke-veil']),
};
export const NINJA_FX = {
  shurikenProjectile: ninjaKit.projectile,
  shurikenImpact: ninjaKit.impact,
  shurikenFanRelease: ninjaKit.skills['shuriken-fan'].releaseFx,
  shadowStarProjectile: ninjaKit.skills['shadow-star'].projectile,
  shadowStarImpact: ninjaKit.skills['shadow-star'].impactFx,
  shadowStarBleed: ninjaKit.skills['shadow-star'].bleed.fx,
  smokeVeil: ninjaKit.smokeVeil,
};
