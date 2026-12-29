export const GUARDIANS_COVENANT = 'crusader-guardians-covenant';
export const AEGIS_REPRISAL = 'crusader-aegis-reprisal';
export const SANCTIFIED_BASTION = 'crusader-sanctified-bastion';

export const LEGACY_DIVINE_RETRIBUTION = 'crusader-divine-retribution';
export const LEGACY_SHIELD_SLAM = 'crusader-shield-slam';
export const LEGACY_CONSECRATED_GROUND = 'crusader-consecrated-ground';

export const CRUSADER_REWORK = {
  /** Guardian's Covenant: 6s following aura (3.5t), 6% Crusader Max HP shield (capped 15% recipient Max HP), 25% damage interception (cap 25% Crusader Max HP/cast, stops at 20% Crusader HP). */
  covenantDurationMs: 6000,
  covenantRadius: 3.5,
  covenantShieldCrusaderFrac: 0.06,
  covenantShieldRecipientCapFrac: 0.15,
  covenantInterceptFrac: 0.25,
  covenantInterceptCapFrac: 0.25,
  covenantMinHpFrac: 0.20,
  /** Stored Retribution: max 10% Crusader Max HP, 8s duration. */
  retributionMaxHpFrac: 0.10,
  retributionDurationMs: 8000,
  /** Aegis Reprisal: 2t AoE Holy physical, 110% ATK + min(4% Max HP + 35% Stored Retribution, 90% ATK), -15% enemy physical dmg for 4s. */
  reprisalRadius: 2.0,
  reprisalBaseAtkMul: 1.1,
  reprisalMaxHpFrac: 0.04,
  reprisalStoredShare: 0.35,
  reprisalBonusAtkCapMul: 0.9,
  reprisalPhysWeakenPct: 15,
  reprisalPhysWeakenMs: 4000,
  /** Sanctified Bastion: 4s stationary zone (2.5t), 3 pulses x 40% MATK Holy magic (120% total), 10% ally DR, cleanse 1 debuff on first entry. */
  bastionRadius: 2.5,
  bastionDurationMs: 4000,
  bastionPulseMatkMul: 0.4,
  bastionPulseTimes: [0, 1500, 3000] as const,
  bastionAllyDr: 0.10,
  /** Retribution passive: min(25% ATK + 3% Max HP, 60% ATK) Holy physical on melee hit (1s ICD, no crit/procs) + 3 MP on shield absorb/intercept (3s ICD). */
  retributionAtkMul: 0.25,
  retributionMaxHpPct: 0.03,
  retributionCapAtkMul: 0.60,
  retributionProcIcdMs: 1000,
  retributionMpRestore: 3,
  retributionMpIcdMs: 3000,
} as const;
