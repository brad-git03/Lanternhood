export const METEOR_KNUCKLE = 'brawler-meteor-knuckle';
export const IRON_REVERSAL = 'brawler-iron-reversal';
export const COMET_DRIVE = 'brawler-comet-drive';

export const LEGACY_GRAND_SLAM = 'brawler-grand-slam';
export const LEGACY_IRON_GUARD = 'brawler-iron-guard';
export const LEGACY_CHARGING_WAVE = 'brawler-charging-wave';

export const BRAWLER_REWORK = {
  /** Shared Combo Rhythm Momentum resource (0..6 stacks, 8 s duration). */
  maxMomentum: 6,
  momentumDurationMs: 8000,
  basicGain: 1,
  skillGain: 2,
  counterGain: 2,
  mpRefundPerStack: 1,
  /** Meteor Knuckle: requires >= 4 stacks, consumes all, 160% + 25%/stack (260/285/310%), 1.0s Stun at 6 stacks. */
  meteorMinStacks: 4,
  meteorBaseAtkMul: 1.6,
  meteorPerStackAtkMul: 0.25,
  meteorRadius: 1.5,
  meteorMaxStackStunMs: 1000,
  /** Iron Reversal: 5s stance, 25% DR, +15% ASPD, first melee hit triggers 180% ATK (20% DEF bypass) + 2 Momentum. */
  ironReversalDurationMs: 5000,
  ironReversalDr: 0.25,
  ironReversalAspdPct: 15,
  ironReversalCounterAtkMul: 1.8,
  ironReversalDefBypassPct: 20,
  ironReversalHpBelow: 0.65,
  /** Chi Art: Comet Drive: up to 3.5t dash, 1.5t AoE, 140% normal (+2 Momentum) or 200% empowered (-2 Momentum + interrupt). */
  cometBaseAtkMul: 1.4,
  cometEmpowerBonusAtkMul: 0.6,
  cometEmpoweredAtkMul: 2.0,
  cometMaxDashTiles: 3.5,
  cometRadius: 1.5,
  cometEmpowerCost: 2,
  /** Counter Stance: every 3rd melee hit, 140% ATK, 4 MP, 2s internal CD, +2 Momentum. */
  counterStanceMpCost: 4,
  counterStanceIcdMs: 2000,
} as const;
