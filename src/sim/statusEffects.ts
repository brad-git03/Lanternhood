// Edit combat status magnitudes and simulation-time windows here.
export type StatusEffectType =
  | 'none' | 'stun' | 'bleed' | 'weakness' | 'discord' | 'taunt' | 'knockback'
  | 'shield' | 'damageReduction' | 'attackCastBuff' | 'evasion' | 'blind'
  | 'burn' | 'chill' | 'freeze' | 'slow' | 'poison'
  | 'defenseShred' | 'healingField' | 'damageRedirect' | 'lifeSiphon'
  | 'rootedChannel' | 'damageField' | 'bind' | 'enlightenment' | 'partyBuff' | 'offenseBuff';

export interface DamageOverTime {
  source: string;
  skillId?: string;
  damage: number;
  nextTickMs: number;
  untilMs: number;
  ultimateProcs?: import('./ultimateCombat').UltimateProcs;
}

export interface StatusEffectDefinition {
  type: StatusEffectType;
  durationMs: number;
  value: number;
  tickMs: number;
  activeMs?: number;
  modifiers: Readonly<Record<string, number>>;
  ticksCanCrit?: boolean;
}

const NONE: StatusEffectDefinition = {
  type: 'none', durationMs: 0, value: 0, tickMs: 0, modifiers: {},
};

export const CC_IMMUNITY_MS = 6000;
const ULTIMATE_STUN = { stunImmunityMs: CC_IMMUNITY_MS, regularEnemiesOnly: 1, scaleWithPower: 0 } as const;

export const SKILL_STATUS_EFFECTS: Readonly<Record<string, StatusEffectDefinition>> = {
  'aegis-sage-runic-imprisonment': { type: 'bind', durationMs: 1500, value: 25, tickMs: 0,
    modifiers: { maxBindMs: 2000, bossSlowMs: 2000 } },
  'aegis-sage-arcane-enlightenment': { type: 'enlightenment', durationMs: 8000, value: 15, tickMs: 0,
    modifiers: { maxMatkPct: 25, manaCostPct: 20, maxManaCostPct: 30 } },
  'aegis-sage-aegis-ward': { type: 'shield', durationMs: 4000, value: 0, tickMs: 0, modifiers: {} },
  'aegis-sage-arcane-wisdom': { type: 'none', durationMs: 0, value: 20, tickMs: 0,
    modifiers: { maxPct: 30, charges: 3 } },
  'aegis-sage-mystic-resistance': { type: 'damageReduction', durationMs: 0, value: 15, tickMs: 0,
    modifiers: { maxPct: 25 } },
  'aegis-sage-aether-recovery': { type: 'none', durationMs: 0, value: 5, tickMs: 0,
    modifiers: { maxPct: 8 } },
  'aegis-sage-arcane-barrier': { type: 'damageReduction', durationMs: 5000, value: 60, tickMs: 0,
    modifiers: { maxPct: 70, raiseMs: 400, collapseMs: 540 } },
  // Fencer. Values scale with skill power (+15% per level) up to their max.
  'fencer-feinting-step': { type: 'evasion', durationMs: 2000, value: 20, tickMs: 0, modifiers: {} },
  'fencer-piercing-lunge': { type: 'weakness', durationMs: 5000, value: 10, tickMs: 0,
    modifiers: { dashTiles: 3.5, killRefundPct: 50, refundLockoutMs: 15000 } },
  'fencer-riposte': { type: 'damageReduction', durationMs: 0, value: 70, tickMs: 0,
    modifiers: { bossPct: 50, maxPct: 75, triggerWindowMs: 1200, missRefundPct: 50, counterReachBonus: 0.3 } },
  'fencer-en-garde': { type: 'attackCastBuff', durationMs: 8000, value: 20, tickMs: 0,
    modifiers: { maxAttackSpeedPct: 30, critChancePct: 12, maxCritChancePct: 18, physicalDamagePct: 10 } },
  'fencer-duelists-precision': { type: 'none', durationMs: 0, value: 5, tickMs: 0,
    modifiers: { maxCritChancePct: 8, exposedCritDamagePct: 10, maxExposedCritDamagePct: 15 } },
  'fencer-masterful-parry': { type: 'damageReduction', durationMs: 0, value: 35, tickMs: 0,
    modifiers: { maxPct: 45, internalCooldownMs: 8000 } },
  'fencer-exploit-weakness': { type: 'weakness', durationMs: 5000, value: 10, tickMs: 0,
    modifiers: { maxPct: 15, hitsPerTrigger: 3 } },
  'fencer-thousandfold-thrust': { type: 'none', durationMs: 0, value: 0, tickMs: 0, activeMs: 0,
    modifiers: { finisherAtkMul: 2, exposedFinisherBonusPct: 25, maxProcHitsPerCast: 1, maxProcCritsPerCast: 1 } },
  'rogue-sonic-slash': {
    type: 'bleed', durationMs: 3000, value: 2, tickMs: 1000, activeMs: 0,
    modifiers: { finalHitOnly: 1, scaleWithPower: 1 },
  },
  'alchemist-acid-juggling': {
    type: 'defenseShred', durationMs: 3000, value: 15, tickMs: 0, activeMs: 0,
    modifiers: { refreshOnly: 1, requiresNonImmuneHit: 1, scaleWithPower: 0 },
  },
  'brawler-final-fist': {
    type: 'stun', durationMs: 1000, value: 100, tickMs: 0, activeMs: 0,
    modifiers: { ...ULTIMATE_STUN, knockbackTiles: 0.4 },
  },
  'merchant-power-swing': {
    type: 'stun', durationMs: 1000, value: 100, tickMs: 0, activeMs: 0,
    modifiers: ULTIMATE_STUN,
  },
  'wizard-thunderstorm': {
    type: 'stun', durationMs: 500, value: 12, tickMs: 500, activeMs: 2000,
    modifiers: { ...ULTIMATE_STUN, durationPerLevelMs: 200 },
  },
  'ninja-shuriken-overthrow': {
    type: 'chill', durationMs: 500, value: 0.15, tickMs: 500, activeMs: 3000,
    modifiers: { durationPerLevelMs: 150, refreshWhileInside: 1, scaleWithPower: 0 },
  },
  'priest-renovatio': {
    type: 'healingField', durationMs: 10000, value: 2.5, tickMs: 1000,
    modifiers: { healMatkMul: 0.15, maxHpHealCapPct: 3.5 },
  },
  'samurai-samurai-will': {
    type: 'attackCastBuff', durationMs: 8000, value: 15, tickMs: 0,
    modifiers: {
      attackSpeedPct: 15, attackSpeedPerLevelPct: 1, maxAttackSpeedPct: 25,
      critChancePct: 10, critChancePerLevelPct: 1, maxCritChancePct: 20,
      damageTakenPct: 20, damageTakenBeforeRedirect: 1, scaleWithPower: 0,
    },
  },
  'crusader-devotion': {
    type: 'damageRedirect', durationMs: 20000, value: 50, tickMs: 0,
    modifiers: { baseLinks: 1, levelsPerExtraLink: 3, maxLinks: 4, breakBelowHpPct: 25,
      afterAllyMitigation: 1, bypassRedirectTargetDefense: 1, scaleWithPower: 0 },
  },
  'dragoon-dragon-dash': {
    type: 'knockback', durationMs: 0, value: 0.6, tickMs: 0,
    modifiers: { sideways: 1, regularEnemiesOnly: 1, scaleWithPower: 0 },
  },
  'reaper-grims-reaper': {
    type: 'lifeSiphon', durationMs: 15000, value: 6, tickMs: 0,
    modifiers: { bonusCurrentHpPerLevelPct: 1, maxBonusCurrentHpPct: 15, bonusAtkCapMul: 1,
      drainCurrentHpPct: 3, drainFloorMaxHpPct: 20, bonusCanCrit: 0, scaleWithPower: 0 },
  },
  'gunner-lead-hail': {
    type: 'rootedChannel', durationMs: 3000, value: 0, tickMs: 250,
    modifiers: { interruptOnStun: 1 },
  },
  'warden-sword-spin': {
    type: 'damageField', durationMs: 10000, value: 0, tickMs: 500,
    modifiers: { followsCaster: 1 },
  },
  'warden-lantern-guard': { type: 'damageReduction', durationMs: 1500, value: 0.4, tickMs: 0, modifiers: { maxReduction: 0.6 } },
  'wizard-storm-rain': { type: 'freeze', durationMs: 1000, value: 20, tickMs: 0, activeMs: 0, modifiers: {} },
  'wizard-arcane-ward': { type: 'shield', durationMs: 5000, value: 0, tickMs: 0, modifiers: {} },
  'warden-sword-slash': { type: 'offenseBuff', durationMs: 5000, value: 0, tickMs: 0, modifiers: {} },
  'priest-blessing': { type: 'partyBuff', durationMs: 15000, value: 0, tickMs: 0, modifiers: {} },
  'priest-guardian-angel': { type: 'damageReduction', durationMs: 5000, value: 20, tickMs: 0,
    modifiers: { healingReceivedPct: 15 } },
  'rogue-killing-intent': { type: 'offenseBuff', durationMs: 6000, value: 20, tickMs: 0,
    modifiers: { critChancePct: 15, critDamagePct: 15 } },
  'priest-sanctuary': { type: 'shield', durationMs: 2500, value: 0, tickMs: 0, modifiers: { healDurationMs: 5000, healTickMs: 1000, healBase: 2, healMatk: 0.35 } },
  'reaper-deaths-arrival': { type: 'taunt', durationMs: 1500, value: 0, tickMs: 0,
    modifiers: { reductionPct: 20, reductionMs: 3000 } },
  'reaper-blood-pact': { type: 'damageReduction', durationMs: 6000, value: 20, tickMs: 0,
    modifiers: { lifestealPct: 15 } },
  'bard-grand-symphony': { type: 'partyBuff', durationMs: 8000, value: 20, tickMs: 1000,
    modifiers: { damageReductionPct: 15, manaPerTick: 2 } },
  'bard-battle-song': { type: 'attackCastBuff', durationMs: 4000, value: 15, tickMs: 0, modifiers: { attackSpeedPct: 15, castSpeedPct: 15 } },
  'bard-discord': { type: 'discord', durationMs: 4000, value: 12, tickMs: 0, modifiers: {} },
  'bard-resonant-chord': { type: 'discord', durationMs: 3000, value: 10, tickMs: 0, modifiers: {} },
  'bard-inspiring-aura': { type: 'shield', durationMs: 30000, value: 4, tickMs: 0, modifiers: { shieldHp: 4 } },
  'merchant-appraise-weakness': { type: 'weakness', durationMs: 4000, value: 20, tickMs: 0, modifiers: {} },
  'merchant-coin-burst': { type: 'stun', durationMs: 1000, value: 0, tickMs: 0, modifiers: {} },
  'rogue-evasion': { type: 'evasion', durationMs: 2000, value: 0.2, tickMs: 0, modifiers: { maxReduction: 0.4 } },
  'ninja-shadow-star': { type: 'bleed', durationMs: 3000, value: 3, tickMs: 1000, modifiers: {} },
  'ninja-shuriken-sparks': { type: 'stun', durationMs: 1000, value: 0, tickMs: 0, modifiers: {} },
  'brawler-charging-wave': { type: 'knockback', durationMs: 0, value: 0.35, tickMs: 0, modifiers: { knockbackTiles: 0.35 } },
  'crusader-enrage-call': { type: 'taunt', durationMs: 3750, value: 0.2, tickMs: 0, modifiers: {} },
  'crusader-shield-slam': { type: 'knockback', durationMs: 0, value: 0.3, tickMs: 0, modifiers: { knockbackTiles: 0.3 } },
  'crusader-bastion-of-faith': { type: 'shield', durationMs: 6000, value: 0.2, tickMs: 0, modifiers: { shieldFraction: 0.2 } },
  'gunner-buckshot-blast': { type: 'knockback', durationMs: 0, value: 0.35, tickMs: 0, modifiers: { knockbackTiles: 0.35 } },
  'archer-quickstep': { type: 'attackCastBuff', durationMs: 0, value: 15, tickMs: 0, modifiers: {} },
  'archer-pinning-shot': { type: 'slow', durationMs: 2000, value: 35, tickMs: 0, modifiers: { maxSlowPct: 80 } },
  'warden-lantern-flare': { type: 'discord', durationMs: 3000, value: 15, tickMs: 0, modifiers: { maxReductionPct: 30 } },
  'warden-shielded-lunge': { type: 'knockback', durationMs: 0, value: 0.3, tickMs: 0, modifiers: { knockbackTiles: 0.3 } },
  'wizard-ignite': { type: 'burn', durationMs: 4000, value: 3, tickMs: 1000, modifiers: {} },
  'wizard-frost-nova': { type: 'chill', durationMs: 3000, value: 0.25, tickMs: 0, modifiers: { maxSlow: 0.45 } },
  'priest-purifying-light': { type: 'damageReduction', durationMs: 2500, value: 0.15, tickMs: 0, modifiers: { maxReduction: 0.3 } },
  'bard-hymn-of-focus': { type: 'attackCastBuff', durationMs: 4000, value: 10, tickMs: 0, modifiers: { critChancePct: 10, maxCritChancePct: 15 } },
  'bard-lullaby': { type: 'discord', durationMs: 3000, value: 15, tickMs: 0, modifiers: { maxReductionPct: 25 } },
  'merchant-bribe-distract': { type: 'discord', durationMs: 4000, value: 15, tickMs: 0, modifiers: { maxReductionPct: 30 } },
  'merchant-heavy-overhead': { type: 'weakness', durationMs: 4000, value: 12, tickMs: 0, modifiers: { maxBonusPct: 20 } },
  'merchant-war-chest': { type: 'shield', durationMs: 30000, value: 0.08, tickMs: 0, modifiers: { shieldFraction: 0.08, maxShieldFraction: 0.18 } },
  'rogue-venom-coating': { type: 'poison', durationMs: 4000, value: 3, tickMs: 1000, modifiers: {} },
  'rogue-shadow-step': { type: 'evasion', durationMs: 2500, value: 0.2, tickMs: 0, modifiers: { maxReduction: 0.4 } },
  'ninja-caltrops': { type: 'chill', durationMs: 3500, value: 0.25, tickMs: 0, modifiers: { maxSlow: 0.45 } },
  'ninja-shadow-reflex': { type: 'attackCastBuff', durationMs: 2500, value: 15, tickMs: 0, modifiers: { maxSpeedPct: 30 } },
  'brawler-concussive-blow': { type: 'stun', durationMs: 1000, value: 0, tickMs: 0, modifiers: {} },
  'brawler-iron-guard': { type: 'damageReduction', durationMs: 3000, value: 0.2, tickMs: 0, modifiers: { maxReduction: 0.5, attackSpeedPct: 15 } },
  'crusader-divine-retribution': { type: 'damageReduction', durationMs: 6000, value: 25, tickMs: 0, modifiers: {} },
  'crusader-divine-intervention': { type: 'shield', durationMs: 4000, value: 0.18, tickMs: 0, modifiers: { shieldFraction: 0.18 } },
  'gunner-incendiary-round': { type: 'burn', durationMs: 3000, value: 3, tickMs: 1000, modifiers: {} },
  'gunner-backstep-shot': { type: 'knockback', durationMs: 0, value: 0.5, tickMs: 0, modifiers: { knockbackTiles: 0.5 } },
  'archer-marked-prey': { type: 'weakness', durationMs: 4000, value: 12, tickMs: 0, modifiers: {} },
  'dragoon-dragons-spirit': { type: 'offenseBuff', durationMs: 8000, value: 15, tickMs: 0,
    modifiers: { critChancePct: 15, tailwindExtraMs: 1000 } },
  'dragoon-tailwind-stride': { type: 'attackCastBuff', durationMs: 2000, value: 20, tickMs: 0, modifiers: {} },
  'samurai-blade-reversal': { type: 'damageReduction', durationMs: 0, value: 40, tickMs: 0, modifiers: {} },
  'samurai-scarlet-crescent': { type: 'bleed', durationMs: 3000, value: 0, tickMs: 1000, modifiers: {} },
  'samurai-death-mark': { type: 'weakness', durationMs: 5000, value: 18, tickMs: 0, modifiers: {} },
  'samurai-blade-rhythm': { type: 'attackCastBuff', durationMs: 3000, value: 15, tickMs: 0, modifiers: {} },
  'alchemist-experimental-elixir': { type: 'enlightenment', durationMs: 8000, value: 20, tickMs: 0,
    modifiers: { manaCostPct: 15, healingPct: 10 } },
  'alchemist-miasma-pool': { type: 'poison', durationMs: 4000, value: 3, tickMs: 1000, modifiers: { armorShredPct: 25 } },
  'alchemist-volatile-flask': { type: 'knockback', durationMs: 300, value: 0.25, tickMs: 0, activeMs: 0, modifiers: {} },
  'alchemist-alchemical-haste': { type: 'attackCastBuff', durationMs: 4000, value: 20, tickMs: 0, modifiers: {} },
};

export function skillStatusEffect(skillId: string): StatusEffectDefinition {
  return SKILL_STATUS_EFFECTS[skillId] ?? NONE;
}

export function guardianAngelHealingMultiplier(target: { guardianAngelUntilMs?: number }, now: number): number {
  return (target.guardianAngelUntilMs ?? 0) > now
    ? 1 + skillStatusEffect('priest-guardian-angel').modifiers.healingReceivedPct / 100 : 1;
}

export function receivedHealing(
  target: { guardianAngelUntilMs?: number; lantern?: { bark?: { until: number; healRecvPct?: number } } },
  amount: number,
  now: number,
): number {
  const barkskin = (target.lantern?.bark?.until ?? 0) > now ? 1 + (target.lantern?.bark?.healRecvPct ?? 10) / 100 : 1;
  const multiplier = guardianAngelHealingMultiplier(target, now) * barkskin;
  return multiplier === 1 ? amount : Math.round(amount * multiplier);
}

export function activeExperimentalElixir(actor: { experimentalElixirUntilMs?: number }, now: number): StatusEffectDefinition | undefined {
  return (actor.experimentalElixirUntilMs ?? 0) > now ? skillStatusEffect('alchemist-experimental-elixir') : undefined;
}

export const MIASMA_STATUS = { defenseShredMs: 1500, poisonMs: 2000 };

export const ENCHANT_STATUS = {
  blazing: { power: [12, 16, 22], ticks: 3, tickMs: 1000 },
  frostbite: { power: [16, 22, 30], durationMs: 2200 },
  aegis: { power: [8, 12, 17], durationMs: 3000 },
} as const;

export const CARD_STATUS = {
  dustwispVeil: { durationMs: 2000, reductionPct: 15 },
  scorpionBarb: { durationMs: 3000, bonusPct: 15 },
  skarrChallenge: { durationMs: 5000, bonusPct: 10 },
  briarPounce: { windowMs: 2000, minMoveTiles: 1.5, bonusPct: 10, cooldownMs: 6000 },
  barkBastion: { minHpRatio: 0.4, reductionPct: 12 },
  amberBeacon: { maxTargetHpRatio: 0.5, bonusPct: 10, cooldownMs: 5000 },
  vaelthornEmber: { hitsPerProc: 4, bonusShadowPct: 15, atkCutPct: 8, durationMs: 4000, cooldownMs: 6000 },
} as const;

export const BOSS_STATUS = {
  voidSingularityStunMs: 600,
} as const;
