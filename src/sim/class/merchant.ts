// Merchant modular kit: 64x64 sheets, two-handed greataxe overlays, and skill effect metadata.
import merchantKit from '../../../assets/characters/merchant/modular/animation-and-equipment.json';
import merchantFx from '../../../assets/characters/merchant/modular/skills/skill-effects.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';

export type MerchantSkillClip = 'appraise-weakness' | 'coin-burst';

export interface MerchantFramePose {
  leadGrip?: { x: number; y: number };
  lowerGrip?: { x: number; y: number };
  angleDegrees?: number;
  flipX?: boolean;
  behindBody?: boolean;
  dropped?: boolean;
  anchor?: { x: number; y: number };
  strikeTip?: { x: number; y: number };
  appraiseOrigin?: { x: number; y: number };
}

type RawMerchantClip = ClipDef & { releaseIndex?: number; equipmentDropIndex?: number };
const rawClips = merchantKit.clips as unknown as Record<
  'idle' | 'walk' | 'attack' | 'death' | MerchantSkillClip,
  RawMerchantClip
>;

export const MERCHANT_ANIM: ActorAnimDef = {
  id: merchantKit.id,
  frameSize: merchantKit.frameSize,
  groundAnchor: merchantKit.groundAnchor,
  rowOrder: merchantKit.rowOrder as Direction[],
  clips: {
    idle: rawClips.idle,
    walk: rawClips.walk,
    attack: rawClips.attack,
    death: rawClips.death,
  },
};

export const MERCHANT_SKILL_CLIPS: Record<MerchantSkillClip, ClipDef> = {
  'appraise-weakness': {
    ...rawClips['appraise-weakness'],
    impactIndex: rawClips['appraise-weakness'].releaseIndex,
  },
  'coin-burst': rawClips['coin-burst'],
};

export const MERCHANT_FRAMES = merchantKit.frames as unknown as Record<
  Direction,
  Record<'idle' | 'walk' | 'attack' | 'death' | 'appraise-weakness', MerchantFramePose[]>
>;

export const MERCHANT_FX_META = merchantFx.effects;
