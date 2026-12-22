import { blenderLoop, blenderFrames } from './blender';
// Shared wand-caster kit shape used by the Wizard and Priest.
// The kits call the attack clip `cast` and its cue `releaseIndex`; here they map onto the
// shared `attack` action and `impactIndex`, which for a caster is the release frame.
import type wizardKit from '../../../assets/characters/wizard/modular/animation-and-equipment.json';
import type { Action, ActorAnimDef, ClipDef, Direction } from '../clips';
import type { SpellDef } from '../troops';

export type CasterId = 'wizard' | 'priest';

export interface CasterGrip { x: number; y: number; angleDegrees: number; flipX: boolean; visible: boolean; behindBody?: boolean; spellOrigin: { x: number; y: number } }

export interface CasterKit {
  anim: ActorAnimDef;
  /** Grips keyed by the shared action names (`attack` holds the kit's `cast` frames). */
  grips: Record<Direction, Record<Action, CasterGrip[]>>;
  wand: { width: number; height: number; cuffPivot: { x: number; y: number }; spellOrigin: { x: number; y: number } };
  projectile: { frameWidth: number; frameHeight: number; frameCount: number; frameMs: number; origin: { x: number; y: number } };
  spell: SpellDef;
}

export type RawCasterKit = typeof wizardKit;

export function toCasterKit(raw: RawCasterKit, spell: SpellDef): CasterKit {
  const clips = raw.clips as unknown as Record<'idle' | 'walk' | 'cast' | 'death', ClipDef & { releaseIndex?: number }>;
  const anim: ActorAnimDef = {
    id: raw.id,
    frameSize: raw.frameSize,
    groundAnchor: raw.groundAnchor,
    rowOrder: raw.rowOrder as Direction[],
    clips: {
      idle: blenderLoop(raw.id, 'idle'),
      walk: blenderLoop(raw.id, 'walk'),
      attack: { ...clips.cast, impactIndex: clips.cast.releaseIndex },
      death: clips.death,
    },
  };
  const frames = blenderFrames<CasterGrip>(raw.id);
  const grips = {} as CasterKit['grips'];
  for (const dir of Object.keys(frames) as Direction[]) {
    const f = frames[dir];
    grips[dir] = { idle: f.idle, walk: f.walk, attack: f.cast, death: f.death };
  }
  const { width, height, cuffPivot, spellOrigin } = raw.weapon;
  const p = raw.projectile;
  return {
    anim, grips,
    wand: { width, height, cuffPivot, spellOrigin },
    projectile: { frameWidth: p.frameWidth, frameHeight: p.frameHeight, frameCount: p.frameCount, frameMs: p.frameMs, origin: p.origin },
    spell,
  };
}

/** Projectile flight in tiles per second, logical hit radius, and lifetime. */
export const PROJECTILE = { speed: 6, hitRadius: 0.35, lifetimeMs: 3000 } as const;
