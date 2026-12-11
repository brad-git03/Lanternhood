// Brawler kit (48x48, melee): clips, skill clips, and effect metadata.
import brawlerKit from '../../../assets/characters/brawler/modular/animation-and-equipment.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';
import { toClip } from './shared';

export type BrawlerSkillClip = 'flurry' | 'spinning-kick' | 'counter';
export const BRAWLER_ANIM: ActorAnimDef = {
  id: 'brawler',
  frameSize: brawlerKit.frameSize,
  groundAnchor: brawlerKit.groundAnchor,
  rowOrder: brawlerKit.directionOrder as Direction[],
  clips: {
    idle: toClip(brawlerKit.clips.idle),
    walk: toClip(brawlerKit.clips.walk),
    attack: toClip(brawlerKit.clips.attack),
    death: toClip(brawlerKit.clips.death),
  },
};
export const BRAWLER_SKILL_CLIPS: Record<BrawlerSkillClip, ClipDef> = {
  flurry: toClip(brawlerKit.clips.flurry),
  'spinning-kick': toClip(brawlerKit.clips['spinning-kick']),
  counter: toClip(brawlerKit.clips.counter),
};
export const BRAWLER_ATTACK_INDICES = brawlerKit.clips.attack.impactIndices;
export const BRAWLER_FLURRY_INDICES = brawlerKit.clips.flurry.impactIndices;
export const BRAWLER_FX = brawlerKit.effects;

/** Leading Titan/base bracer knuckles in the shared Brawler attack sheet. */
export function brawlerPunchSocket(facing: Direction, frame: number): { x: number; y: number } {
  const wrist = brawlerKit.clips.attack.wrists[facing][frame][0];
  const forward = facing === 'se' || facing === 'ne' ? 1 : -1;
  return { x: wrist.x + 3 * forward, y: wrist.y - 2 };
}
