// Gunner kit (64x56, ranged): clips, skill clips, and effect metadata.
import gunnerKit from '../../../assets/characters/gunner/modular/animation-and-equipment.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';
import { project, type GridPoint, type IsoProjection } from '../iso';
import { toClip } from './shared';

export type GunnerSkillClip = 'buckshot' | 'armor-piercing' | 'quick-reload';
export const GUNNER_ANIM: ActorAnimDef = {
  id: 'gunner',
  frameSize: gunnerKit.frameSize,
  groundAnchor: gunnerKit.groundAnchor,
  rowOrder: gunnerKit.directionOrder as Direction[],
  clips: {
    idle: toClip(gunnerKit.clips.idle),
    walk: toClip(gunnerKit.clips.walk),
    attack: toClip(gunnerKit.clips.attack),
    death: toClip(gunnerKit.clips.death),
  },
};
export const GUNNER_SKILL_CLIPS: Record<GunnerSkillClip, ClipDef> = {
  buckshot: toClip(gunnerKit.clips.buckshot),
  'armor-piercing': toClip(gunnerKit.clips['armor-piercing']),
  'quick-reload': toClip(gunnerKit.clips['quick-reload']),
};
export const GUNNER_FX = gunnerKit.effects;
export const GUNNER_GRIPS = gunnerKit.clips;

export interface GunnerShotCue {
  position: GridPoint;
  facing: Direction;
  clip: 'attack' | 'buckshot' | 'armor-piercing';
  weaponId?: string | null;
}

/** Project the weapon sockets on the release frame, even if the actor has since moved. */
export function gunnerShotSockets(cue: GunnerShotCue, projection: IsoProjection, scale: number) {
  const clip = GUNNER_GRIPS[cue.clip];
  const grip = clip.grips[cue.facing][clip.releaseIndex];
  const rear = cue.facing === 'ne' || cue.facing === 'nw';
  const rearMuzzles = (clip as typeof clip & {
    rearMuzzles?: Record<string, Partial<Record<Direction, { x: number; y: number }>>>;
  }).rearMuzzles;
  const tip = (rear && cue.weaponId ? rearMuzzles?.[cue.weaponId]?.[cue.facing] : undefined) ?? grip.muzzle;
  const { x, y } = project(projection, cue.position);
  const anchor = GUNNER_ANIM.groundAnchor;
  const at = (point: { x: number; y: number }) => ({
    x: Math.round(x) + (point.x - anchor.x) * scale,
    y: Math.round(y) + (point.y - anchor.y) * scale,
  });
  return {
    muzzle: at(tip),
    lock: at(grip.lock),
    angle: Math.atan2(tip.y - grip.lock.y, tip.x - grip.lock.x),
  };
}
