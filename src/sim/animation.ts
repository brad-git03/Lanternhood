import { blenderCast } from './class/blender';
import { DIRECTIONS } from './clips';
import { CAROUSEL, DEATH_CAROUSEL, carouselFacingAt } from './deathCarousel';
import { HEAVEN_FIST, HEAVEN_SHATTERING_FIST } from './heavenShatteringFist';
import { PETAL_TEMPEST, TEMPEST_DURATION, TEMPEST_HITS } from './petalTempest';
import { isLanternClass, lanternAction, LANTERN_KITS } from './class/lanternhood';
import { AEGIS_SAGE_CLIPS, type AegisSageAction } from './class/aegisSage';
import { archerQuickstepAt } from './class/archer';
import { FENCER_SKILL_CLIPS, type FencerSkillClip } from './class/fencer';
// Pure animation controller: maps a combatant's simulation state to the body frame
// (and, for modular actors, the weapon grip). Used by the encounter view and by tests.
import regent from '../../assets/monsters/hollow-regent/hollow-regent-animation.json';
import { clipLengthMs, frameAt, frameId, impactTimeMs, type ClipDef, type Action, type Direction } from './clips';
import { attackClipTime, type Combatant } from './encounter';
import { BARD_SKILL_CLIPS, type BardSkillClip } from './class';
import { MERCHANT_SKILL_CLIPS, type MerchantSkillClip } from './class';
import { ROGUE_SKILL_CLIPS, type RogueSkillClip } from './class';
import {
  ALCHEMIST_SKILL_CLIPS, BRAWLER_SKILL_CLIPS, CRUSADER_SKILL_CLIPS, DRAGOON_SKILL_CLIPS, GUNNER_SKILL_CLIPS, NINJA_SKILL_CLIPS, REAPER_SKILL_CLIPS, SAMURAI_BASIC_CLIPS, SAMURAI_CHARGE_CLIP, SAMURAI_DOUBLE_SLASH, SAMURAI_SKILL_CLIPS,
  type AlchemistSkillClip, type BrawlerSkillClip, type CrusaderSkillClip, type DragoonSkillClip, type GunnerSkillClip, type NinjaSkillClip, type ReaperSkillClip, type SamuraiAction,
} from './class';
import { WARDEN_SKILL_CLIPS, type WardenSkillClip } from './class';
import { SERPENT_CAST_CLIP, SERPENT_KIT, SERPENT_CAST_TAIL_MS } from './serpent';
import type { GridPoint } from './iso';

const REGENT_CAST_CLIP = regent.clips.cast as ClipDef;

export interface PoseFrame {
  action: Action;
  direction: Direction;
  /** Zero-based frame index within the direction row. */
  index: number;
  /** Row-major frame id within the action sheet (or the skill sheet when `skillClip` is set). */
  frame: number;
  /** Set while the Warden plays a skill clip from its own body sheet. */
  skillClip?: WardenSkillClip;
  /** Set while the Bard plays a skill clip (`battle-song` or `discord`) from its own sheet. */
  bardSkillClip?: BardSkillClip;
  /** Set while the Merchant plays a skill clip (`appraise-weakness` or `coin-burst`). */
  merchantSkillClip?: MerchantSkillClip;
  /** Set while the Rogue plays a skill clip (`backstab` or `twin-strike`). */
  rogueSkillClip?: RogueSkillClip;
  ninjaSkillClip?: NinjaSkillClip;
  brawlerSkillClip?: BrawlerSkillClip;
  crusaderSkillClip?: CrusaderSkillClip;
  gunnerSkillClip?: GunnerSkillClip;
  reaperSkillClip?: ReaperSkillClip | 'cast';
  dragoonSkillClip?: DragoonSkillClip;
  samuraiAction?: SamuraiAction;
  lanternAction?: string;
  sageAction?: AegisSageAction;
  alchemistSkillClip?: AlchemistSkillClip;
  /** Set while the Fencer plays a skill clip (lunge, riposte, en garde, thousandfold). */
  fencerSkillClip?: FencerSkillClip | 'cast';
  serpentCast?: true;
  kharokCast?: true;
  regentCast?: true;
  regentAction?: 'attack-thrust' | 'attack-slam';
  vharokAction?: 'attack' | 'attack-guillotine' | 'cast' | 'attack-hook' | 'phase-transition';
  /** Ground point of the held release pose while the breath leaves the mouth. */
  releaseOrigin?: GridPoint;
}

export function resolvePose(actor: Combatant, now?: number): PoseFrame {
  const { anim } = actor;
  const burst = actor.soulBurst?.cast;
  if (burst && actor.hp > 0 && now !== undefined) {
    const age = Math.max(0, now - burst.startedAt);
    const action = age < 7250 ? 'attack' : 'idle';
    const clip = anim.clips[action];
    const length = clipLengthMs(clip);
    const impact = impactTimeMs(clip);
    const cycleAge = ((age - 1500) % 500 + 500) % 500;
    const elapsed = age < 1000 ? age / 1000 * Math.max(0, impact - 1)
      : age <= 6000 ? (cycleAge / 500 * length + impact) % Math.max(1, length)
      : age < 7000 ? (age - 6000) / 1000 * impact : age < 7250 ? impact + (age - 7000) / 250 * (length - impact) : 0;
    const index = frameAt(clip, elapsed);
    return { action, direction: actor.facing, index, frame: frameId(anim, action, actor.facing, index) };
  }
  if (isLanternClass(anim.id)) {
    const retreat = actor.hp > 0 ? actor.emergencyRetreat : undefined;
    const attack = actor.state === 'attack' ? actor.attack : undefined;
    if (retreat || attack) {
      const requested = lanternAction(anim.id, retreat?.profile.id ?? attack?.skillId);
      const clips = LANTERN_KITS[anim.id].clips;
      const key = clips[requested] ? requested : 'attack';
      const clip = clips[key];
      const direction = retreat?.facing ?? actor.facing;
      const elapsed = retreat ? retreat.elapsed * clipLengthMs(clip)
        / (retreat.profile.windup + retreat.profile.travel + retreat.profile.recovery)
        : attackClipTime(attack!);
      const index = frameAt(clip, elapsed);
      return { action: 'attack', lanternAction: key, direction, index,
        frame: anim.rowOrder.indexOf(direction) * clip.framesPerDirection + index };
    }
  }
  if (actor.emergencyRetreat && actor.hp > 0) {
    const { elapsed, profile, facing, arrived } = actor.emergencyRetreat;
    // Wraith Drift and Flèche Sidestep use the kit's free-standing cast motion.
    if (actor.reaper || actor.fencer) {
      const clip = blenderCast(actor.reaper ? 'reaper' : 'fencer');
      const index = frameAt(clip, elapsed * clipLengthMs(clip) / (profile.windup + profile.travel + profile.recovery));
      return { action: 'attack', direction: facing, index,
        frame: anim.rowOrder.indexOf(facing) * clip.framesPerDirection + index,
        reaperSkillClip: actor.reaper ? 'cast' : undefined, fencerSkillClip: actor.fencer ? 'cast' : undefined };
    }
    const action = arrived && elapsed > profile.windup + profile.travel + profile.recovery / 2 ? 'idle' : 'attack';
    const index = action === 'idle' ? 0 : Math.min(anim.clips.attack.framesPerDirection - 1,
      elapsed < profile.windup / 2 ? 0 : elapsed < profile.windup ? 1 : Math.min(2, anim.clips.attack.impactIndex ?? 2));
    return { action, direction: facing, index, frame: frameId(anim, action, facing, index) };
  }
  if (actor.state === 'idle' && actor.archerRetreat) {
    const { action, index } = archerQuickstepAt(actor.archerRetreat.elapsedMs);
    const row = anim.rowOrder.indexOf(actor.facing);
    return { action, direction: actor.facing, index, frame: row * anim.clips[action].framesPerDirection + index };
  }
  const release = actor.serpentRelease;
  if ((actor.state === 'idle' || actor.state === 'walk') && release && now !== undefined
      && now >= release.t && now - release.t < SERPENT_CAST_TAIL_MS) {
    const index = frameAt(SERPENT_CAST_CLIP, SERPENT_KIT.castRelease.delayMs + (now - release.t));
    // Pin the jaws to the jet only during release. Movement can interrupt recovery.
    const emitting = index === SERPENT_KIT.castRelease.sourceFrameIndex;
    if (emitting || actor.state === 'idle') {
      const row = anim.rowOrder.indexOf(release.facing);
      return { action: 'attack', direction: release.facing, index,
        frame: row * SERPENT_CAST_CLIP.framesPerDirection + index, serpentCast: true,
        ...(emitting ? { releaseOrigin: release.origin } : {}) };
    }
  }
  if (actor.bladeReversal && actor.state === 'attack') {
    const index = Math.min(1, frameAt(SAMURAI_CHARGE_CLIP, actor.stateMs));
    return { action: 'attack', direction: actor.facing, index, samuraiAction: 'cast',
      frame: anim.rowOrder.indexOf(actor.facing) * SAMURAI_CHARGE_CLIP.framesPerDirection + index };
  }
  let action: Action;
  let index: number;
  // Void opens on release. Play the remaining frames only while the boss stays idle.
  if (actor.regentCastTail && actor.state === 'idle') {
    const elapsed = impactTimeMs(REGENT_CAST_CLIP) + actor.stateMs;
    if (elapsed < clipLengthMs(REGENT_CAST_CLIP)) {
      index = frameAt(REGENT_CAST_CLIP, elapsed);
      return { action: 'attack', direction: actor.facing, index, regentCast: true,
        frame: anim.rowOrder.indexOf(actor.facing) * REGENT_CAST_CLIP.framesPerDirection + index };
    }
  }
  switch (actor.state) {
    case 'dead':
      action = 'death';
      index = frameAt(anim.clips.death, actor.stateMs);
      break;
    case 'attack':
      action = 'attack';
      if (actor.attack?.voidWindup) {
        const elapsed = actor.attack.elapsedMs * impactTimeMs(REGENT_CAST_CLIP) / actor.attack.castMs;
        index = frameAt(REGENT_CAST_CLIP, elapsed);
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * REGENT_CAST_CLIP.framesPerDirection + index, regentCast: true };
      }
      if (actor.attack && !actor.attack.skillId && actor.regentBasic && actor.regentBasic !== 'attack') {
        const clip = regent.clips[actor.regentBasic] as ClipDef;
        index = frameAt(clip, attackClipTime(actor.attack));
        return { action, direction: actor.facing, index, regentAction: actor.regentBasic,
          frame: anim.rowOrder.indexOf(actor.facing) * clip.framesPerDirection + index };
      }
      if (actor.attack?.serpentCast) {
        const clip = SERPENT_CAST_CLIP;
        index = frameAt(clip, actor.attack.elapsedMs);
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, serpentCast: true };
      }
      if (actor.attack?.skillClip) {
        // Warden skills: their own 7-frame clips, rows in the same SE, SW, NW, NE order.
        const clip = WARDEN_SKILL_CLIPS[actor.attack.skillClip];
        index = frameAt(clip, attackClipTime(actor.attack));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, skillClip: actor.attack.skillClip };
      }
      if (actor.attack?.bardSkillClip) {
        const clip = BARD_SKILL_CLIPS[actor.attack.bardSkillClip];
        index = frameAt(clip, attackClipTime(actor.attack));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, bardSkillClip: actor.attack.bardSkillClip };
      }
      if (actor.attack?.merchantSkillClip) {
        const clip = MERCHANT_SKILL_CLIPS[actor.attack.merchantSkillClip];
        index = frameAt(clip, attackClipTime(actor.attack));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, merchantSkillClip: actor.attack.merchantSkillClip };
      }
      if (actor.attack?.rogueSkillClip) {
        const clip = ROGUE_SKILL_CLIPS[actor.attack.rogueSkillClip];
        index = frameAt(clip, attackClipTime(actor.attack));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, rogueSkillClip: actor.attack.rogueSkillClip };
      }
      if (actor.attack?.ninjaSkillClip) {
        const clip = NINJA_SKILL_CLIPS[actor.attack.ninjaSkillClip];
        index = frameAt(clip, attackClipTime(actor.attack));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, ninjaSkillClip: actor.attack.ninjaSkillClip };
      }
      if (actor.attack?.brawlerSkillClip) {
        const clip = BRAWLER_SKILL_CLIPS[actor.attack.brawlerSkillClip];
        index = frameAt(clip, attackClipTime(actor.attack));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, brawlerSkillClip: actor.attack.brawlerSkillClip };
      }
      if (actor.attack?.crusaderSkillClip) {
        const clip = CRUSADER_SKILL_CLIPS[actor.attack.crusaderSkillClip];
        // Keep combat cues on simulation time, sampling the corresponding Blender poses.
        index = renderedSkillIndex(actor.attack.crusaderSkillClip, frameAt(clip, attackClipTime(actor.attack)));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, crusaderSkillClip: actor.attack.crusaderSkillClip };
      }
      if (actor.attack?.skillId === DEATH_CAROUSEL) {
        const attack = actor.attack;
        const age = attack.elapsedMs - attack.castMs;
        const clip = GUNNER_SKILL_CLIPS.buckshot;
        const impact = impactTimeMs(clip);
        const initial = attack.carouselFacing ?? actor.facing;
        const direction = carouselFacingAt(initial, Math.min(CAROUSEL.durationMs, age));
        const pose = age < 0 ? impact * attack.elapsedMs / Math.max(1, attack.castMs)
          : impact + (age < CAROUSEL.durationMs ? age % CAROUSEL.intervalMs : age - CAROUSEL.durationMs);
        index = frameAt(clip, pose);
        const row = anim.rowOrder.indexOf(direction);
        return { action, direction, index, frame: row * clip.framesPerDirection + index, gunnerSkillClip: 'buckshot' };
      }
      if (actor.attack?.gunnerSkillClip) {
        const clip = GUNNER_SKILL_CLIPS[actor.attack.gunnerSkillClip];
        index = frameAt(clip, attackClipTime(actor.attack));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, gunnerSkillClip: actor.attack.gunnerSkillClip };
      }
      if (actor.attack?.reaperSkillClip) {
        const clip = REAPER_SKILL_CLIPS[actor.attack.reaperSkillClip];
        index = frameAt(clip, attackClipTime(actor.attack));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, reaperSkillClip: actor.attack.reaperSkillClip };
      }
      if (actor.attack?.dragoonSkillClip) {
        const clip = DRAGOON_SKILL_CLIPS[actor.attack.dragoonSkillClip];
        index = frameAt(clip, attackClipTime(actor.attack));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, dragoonSkillClip: actor.attack.dragoonSkillClip };
      }
      if (actor.attack?.sageCast) {
        const attack = actor.attack;
        const windup = attack.sageCast!.windupMs;
        const sageAction = attack.elapsedMs < windup ? 'cast-windup'
          : attack.elapsedMs < attack.castMs ? 'cast-hold' : 'cast-release';
        const clip = AEGIS_SAGE_CLIPS[sageAction];
        const elapsed = sageAction === 'cast-windup' ? attack.elapsedMs * clipLengthMs(clip) / windup
          : sageAction === 'cast-hold' ? attack.elapsedMs - windup : attackClipTime(attack);
        index = frameAt(clip, elapsed);
        return { action, direction: actor.facing, index, sageAction, frame: anim.rowOrder.indexOf(actor.facing) * clip.framesPerDirection + index };
      }
      if (actor.attack?.alchemistSkillClip) {
        const clip = ALCHEMIST_SKILL_CLIPS[actor.attack.alchemistSkillClip];
        index = frameAt(clip, attackClipTime(actor.attack));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, alchemistSkillClip: actor.attack.alchemistSkillClip };
      }
      if (actor.attack?.fencerSkillClip) {
        const clip = FENCER_SKILL_CLIPS[actor.attack.fencerSkillClip];
        // Keep combat cues on simulation time, sampling the corresponding Blender poses.
        index = renderedSkillIndex(actor.attack.fencerSkillClip, frameAt(clip, attackClipTime(actor.attack)));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, fencerSkillClip: actor.attack.fencerSkillClip };
      }
      if (actor.samurai && actor.attack) {
        const attack = actor.attack;
        if (attack.skillId === PETAL_TEMPEST) {
          const age = attack.elapsedMs - attack.castMs;
          let direction = actor.facing;
          let samuraiAction: SamuraiAction = 'cast';
          let clip = SAMURAI_CHARGE_CLIP;
          let ms = attack.elapsedMs / Math.max(1, attack.castMs) * clipLengthMs(clip);
          if (age >= 0) {
            let strike = 0;
            while (strike < TEMPEST_HITS.length - 1 && age >= TEMPEST_HITS[strike+1]) strike++;
            direction = DIRECTIONS[(DIRECTIONS.indexOf(actor.facing) + strike) % DIRECTIONS.length];
            if (age >= TEMPEST_DURATION) {
              samuraiAction = 'triple-slash';
              clip = SAMURAI_SKILL_CLIPS[samuraiAction];
              ms = impactTimeMs(clip) + age - TEMPEST_DURATION;
            } else if (age >= 2500) {
              ms = (age - 2500) / (TEMPEST_DURATION - 2500) * clipLengthMs(clip);
            } else {
              samuraiAction = strike % 2 ? 'attack-off' : 'attack-main';
              clip = SAMURAI_BASIC_CLIPS[samuraiAction];
              ms = impactTimeMs(clip) + age - TEMPEST_HITS[strike];
            }
          }
          const index = frameAt(clip, ms);
          return { action, direction, index, frame: anim.rowOrder.indexOf(direction)*clip.framesPerDirection+index, samuraiAction };
        }
        const iaido = attack.iaido;
        const samuraiAction = iaido && attack.elapsedMs < iaido.chargeMs
          ? 'cast' : attack.samuraiSkillClip ?? attack.samuraiBasicClip ?? 'attack-main';
        const doubleSlash = attack.skillId === 'samurai-blade-reversal' || attack.skillId === 'samurai-scarlet-crescent';
        const clip = doubleSlash ? SAMURAI_DOUBLE_SLASH : samuraiAction === 'cast' ? SAMURAI_CHARGE_CLIP
          : samuraiAction === 'attack-main' || samuraiAction === 'attack-off' ? SAMURAI_BASIC_CLIPS[samuraiAction]
            : SAMURAI_SKILL_CLIPS[samuraiAction];
        const elapsed = samuraiAction === 'cast' ? attack.elapsedMs * clipLengthMs(clip) / iaido!.chargeMs
          : iaido ? (attack.elapsedMs - iaido.chargeMs) * attack.timeScale : attackClipTime(attack);
        index = frameAt(clip, elapsed);
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, samuraiAction };
      }
      if (actor.attack?.vharokPhaseTransition) {
        const clip = (anim.clips as Record<string, typeof anim.clips.attack | undefined>)['phase-transition'] ?? anim.clips.attack;
        index = frameAt(clip, actor.attack.elapsedMs);
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, vharokAction: 'phase-transition' };
      }
      if (actor.attack?.vharokCast) {
        const atk = actor.attack;
        const vharokAction = atk.skillId === 'earthbreaker' ? 'attack-guillotine'
          : atk.skillId === 'abyssal-cleave' ? 'attack' : 'cast';
        const clip = (anim.clips as Record<string, ClipDef>)[vharokAction];
        // Each skill has its own warning and recovery, independent of the body sheet.
        const cue = impactTimeMs(clip);
        const elapsed = atk.elapsedMs < atk.impactMs ? atk.elapsedMs * cue / atk.impactMs
          : cue + (atk.elapsedMs - atk.impactMs) * (clipLengthMs(clip) - cue) / (atk.lengthMs - atk.impactMs);
        index = frameAt(clip, elapsed);
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * clip.framesPerDirection + index, vharokAction };
      }
      if (actor.attack?.vharokBasicVariant === 'hook') {
        const hookClip = (anim.clips as Record<string, typeof anim.clips.attack | undefined>)['attack-hook'] ?? anim.clips.attack;
        index = frameAt(hookClip, attackClipTime(actor.attack));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * hookClip.framesPerDirection + index, vharokAction: 'attack-hook' };
      }
      if (actor.attack?.kharokCast || actor.attack?.absoluteZero) {
        const castClip = (anim.clips as Record<string, typeof anim.clips.attack | undefined>).cast ?? anim.clips.attack;
        index = frameAt(castClip, attackClipTime(actor.attack));
        const row = anim.rowOrder.indexOf(actor.facing);
        return { action, direction: actor.facing, index, frame: row * castClip.framesPerDirection + index, kharokCast: true };
      }
      // Attack speed shortens the clip; play the same frames on the scaled timeline.
      if (actor.attack?.skillId === HEAVEN_SHATTERING_FIST) {
        const atk = actor.attack;
        const index = atk.elapsedMs < 200 ? 0
          : atk.elapsedMs < HEAVEN_FIST.castMs ? 2
          : atk.elapsedMs < 1300 ? 3 : 4;
        return { action, direction: actor.facing, index, frame: frameId(anim, action, actor.facing, index) };
      }
      index = frameAt(anim.clips.attack, actor.attack ? attackClipTime(actor.attack) : actor.stateMs);
      break;
    case 'walk':
    case 'leaving':
      action = 'walk';
      index = frameAt(anim.clips.walk, actor.walkMs);
      break;
    default:
      action = 'idle';
      // Play animated holds on simulation time.
      index = anim.clips.idle.playback === 'loop' ? frameAt(anim.clips.idle, actor.stateMs) : 0;
  }
  return { action, direction: actor.facing, index, frame: frameId(anim, action, actor.facing, index) };
}

/** Weapon grip. Casters' wand grips can mirror the wand (`flipX`) or hide it. */
export interface Grip { x: number; y: number; angleDegrees: number; flipX?: boolean; visible?: boolean; behindBody?: boolean }
export type GripTable = Record<Direction, Record<Action, Grip[]>>;

export function resolveGrip(grips: GripTable, pose: PoseFrame): Grip {
  return grips[pose.direction][pose.action][pose.index];
}

// Lunge and Riposte hit on combat frame 5, Smite on 3. The Blender exports
// contact on 3, 3 and 4 respectively. Riposte also guards on rendered frame 1.
const contactFrames: Record<string, number[]> = {
  'piercing-lunge': [0, 1, 1, 2, 2, 3, 5, 7, 8],
  riposte: [0, 1, 1, 2, 2, 3, 6],
  'judgement-smite': [0, 1, 3, 4, 5, 5, 6, 7],
};
export function renderedSkillIndex(action: string, index: number): number {
  return contactFrames[action]?.[index] ?? index;
}
