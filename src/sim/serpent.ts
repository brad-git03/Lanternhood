import kit from '../../assets/monsters/two-headed-serpent/serpent-animation.json';
import { clipLengthMs, type ClipDef } from './clips';

export const SERPENT_KIT = kit;
export const SERPENT_CAST_CLIP = { ...kit.clips.cast, playback: 'once' } satisfies ClipDef;
// The breath ends the combat action. Finish the remaining poses without extending its cooldown.
export const SERPENT_CAST_TAIL_MS = clipLengthMs(SERPENT_CAST_CLIP) - kit.castRelease.delayMs;
export type SerpentElement = keyof typeof kit.effects;

// Initial field boss balance. The kit supplies the animation and release timing.
export const SERPENT_COMBAT = {
  castRange: 3,
  castCooldownMs: 4000,
  damageMul: { fire: 1.25, ice: 0.9 },
  coneHalfAngle: 35 * Math.PI / 180,
};
