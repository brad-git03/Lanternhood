import kit from '../../assets/monsters/two-headed-serpent/serpent-animation.json';
import type { ClipDef } from './clips';

export const SERPENT_KIT = kit;
export const SERPENT_CAST_CLIP = { ...kit.clips.cast, playback: 'once' } satisfies ClipDef;
export const SERPENT_RELEASE_POSE_MS = 100;
export type SerpentElement = keyof typeof kit.effects;

// Initial field boss balance. The kit supplies the animation and release timing.
export const SERPENT_COMBAT = {
  castRange: 3,
  castCooldownMs: 4000,
  damageMul: { fire: 1.25, ice: 0.9 },
  coneHalfAngle: 35 * Math.PI / 180,
};
