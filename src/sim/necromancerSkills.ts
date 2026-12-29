export const WITHERING_BRAND = 'necromancer-withering-brand';
export const GRAVEBIND_FIELD = 'necromancer-gravebind-field';
export const SOULBOUND_LEGION = 'necromancer-soulbound-legion';

export const LEGACY_SOUL_CURSE = 'necromancer-soul-curse';
export const LEGACY_GRAVE_ERUPTION = 'necromancer-grave-eruption';
export const LEGACY_UNDEAD_EMPOWERMENT = 'necromancer-undead-empowerment';

export const NECROMANCER_REWORK = {
  /** Shared Decay curse mechanic: up to 5 stacks, 8% MATK/sec per stack (40% max), 5s duration, Shadow magic, no crit, no procs. */
  decayMaxStacks: 5,
  decayMatkPerStack: 0.08,
  decayDurationMs: 5000,
  decayTickMs: 1000,
  /** Withering Brand (replaces Soul Curse): 90% MATK AoE (range 5, radius 2), +2 Decay, -15% MDEF (10% boss), -15% incoming heal, 6s, 10s CD, 14 MP. */
  brandMatkMul: 0.9,
  brandRange: 5,
  brandRadius: 2,
  brandDecayStacks: 2,
  brandMdefCutPct: 15,
  brandBossMdefCutPct: 10,
  brandHealCutPct: 15,
  brandDurationMs: 6000,
  /** Gravebind Field (replaces Grave Eruption): 90% MATK initial, range 5, radius 2.5, 5s field, 35% slow (10% boss), -10% outgoing dmg, +1 Decay on entry +1 after 2s (max 2/field). */
  gravebindMatkMul: 0.9,
  gravebindRange: 5,
  gravebindRadius: 2.5,
  gravebindDurationMs: 5000,
  gravebindSlowPct: 35,
  gravebindBossSlowPct: 10,
  gravebindOutgoingCutPct: 10,
  gravebindSecondDecayMs: 2000,
  gravebindMaxDecayPerField: 2,
  /** Soulbound Legion (replaces Undead Empowerment): 8s buff (20s CD, 16 MP); Normal (+20% dmg, +15% ASPD, 10% DR), Empowered 2 Soul Fragments (+35% dmg, +25% ASPD, 10% DR); every 3rd normal summon attack applies 1 Decay (2s shared ICD). */
  legionDurationMs: 8000,
  legionNormalDmgPct: 20,
  legionNormalAspdPct: 15,
  legionEmpoweredDmgPct: 35,
  legionEmpoweredAspdPct: 25,
  legionDrPct: 10,
  legionEmpowerCost: 2,
  legionSummonHitsPerDecay: 3,
  legionSummonDecayIcdMs: 2000,
  /** Soul Collector enhancement: +1 Soul Fragment every 6s while >=1 living enemy has 5 Decay stacks (global limit 1/interval, max 5 fragments). */
  soulCollectorMaxFragments: 5,
  soulCollectorDecayIntervalMs: 6000,
  soulCollectorDecayRequiredStacks: 5,
  /** Soul Bolt enhancement: every 2nd successful Soul Bolt applies 1 Decay stack. */
  soulBoltsPerDecay: 2,
  /** Raise Skeleton: 22s duration, max 2 normal summons. */
  raiseSkeletonDurationMs: 22000,
  /** Bone Prison: 1.5-tile radius, 2.5s root (regular), +1 Decay stack. */
  bonePrisonRadius: 1.5,
  bonePrisonRootMs: 2500,
  bonePrisonDecayStacks: 1,
  /** Corpse Explosion: 200% MATK with residual soul, 130% fallback, +10% MATK per Decay stack (cap +50% MATK, fixed across levels). */
  corpseExplosionFallbackMatkMul: 1.3,
  corpseExplosionDecayBonusPerStack: 0.10,
  corpseExplosionDecayBonusCap: 0.50,
  /** Abyssal Damnation: apply 2 Decay stacks on initial damaging eruption. */
  abyssalInitialDecayStacks: 2,
  /** Death's Servant: 6 MP on normal summon death/expiry; 4 MP every 5s when >=1 5-stack Decay target takes Decay dmg; 4s shared ICD. */
  deathsServantSummonMp: 6,
  deathsServantDecayMp: 4,
  deathsServantDecayIntervalMs: 5000,
  deathsServantSharedIcdMs: 4000,
} as const;
