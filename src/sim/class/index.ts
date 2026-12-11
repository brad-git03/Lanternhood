// Hero class animation kits, one file per class. Import from here ('./class' or '../sim/class').
// Each file reads its kit JSON from assets/characters/<class>/ and exposes the clips,
// grips/frame poses, and effect metadata the simulation and view use.
import type { CasterId, CasterKit } from './caster';
import { PRIEST_KIT } from './priest';
import { WIZARD_KIT } from './wizard';

export * from './warden';
export * from './caster';
export * from './wizard';
export * from './priest';
export * from './bard';
export * from './merchant';
export * from './rogue';
export * from './ninja';
export * from './brawler';
export * from './crusader';
export * from './gunner';
export * from './reaper';
export * from './dragoon';
export * from './samurai';
export * from './alchemist';
export * from './archer';
export * from './aegisSage';
export * from './fencer';

/** Wand casters by id. */
export const CASTER_KITS: Record<CasterId, CasterKit> = {
  wizard: WIZARD_KIT,
  priest: PRIEST_KIT,
};
