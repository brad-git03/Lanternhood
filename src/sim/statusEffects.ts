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
  'aegis-sage-runic-convergence': { type: 'shield', durationMs: 5000, value: 15, tickMs: 450,
    modifiers: { mdefShredPct: 25, mdefShredMs: 5000 } },
  'necromancer-abyssal-damnation': { type: 'weakness', durationMs: 5000, value: 20, tickMs: 500,
    modifiers: { rootMs: 3000, pullTiles: 1.5, mdefShredPct: 20, mythicHealCutPct: 25 } },
  'cryomancer-glacial-cataclysm': { type: 'freeze', durationMs: 5000, value: 20, tickMs: 3000,
    modifiers: { freezeMs: 3000 } },
  'warden-trinity-severance': { type: 'damageReduction', durationMs: 3400, value: 25, tickMs: 0,
    modifiers: { slowPct: 20, slowMs: 4000, defShredPct: 15, defShredMs: 5000, stunMs: 1500 } },
  // Fencer. Values scale with skill power (+15% per level) up to their max.
  'fencer-feinting-step': { type: 'evasion', durationMs: 2000, value: 20, tickMs: 0, modifiers: {} },
  'fencer-piercing-lunge': { type: 'weakness', durationMs: 5000, value: 0, tickMs: 0,
    modifiers: { dashTiles: 3.5, killRefundPct: 50, refundLockoutMs: 15000 } },
  'fencer-riposte': { type: 'damageReduction', durationMs: 0, value: 70, tickMs: 0,
    modifiers: { bossPct: 50, maxPct: 75, triggerWindowMs: 1200, missRefundPct: 50, counterReachBonus: 0.3, bonusCritDamagePct: 50, exposedDefBypassPct: 35 } },
  'fencer-en-garde': { type: 'attackCastBuff', durationMs: 8000, value: 25, tickMs: 0,
    modifiers: { maxAttackSpeedPct: 38, critChancePct: 15, maxCritChancePct: 23, physicalDamagePct: 15 } },
  'fencer-duelists-precision': { type: 'none', durationMs: 0, value: 5, tickMs: 0,
    modifiers: { maxCritChancePct: 8, exposedCritDamagePct: 15, maxExposedCritDamagePct: 25 } },
  'fencer-masterful-parry': { type: 'damageReduction', durationMs: 0, value: 45, tickMs: 0,
    modifiers: { maxPct: 55, internalCooldownMs: 8000 } },
  'fencer-exploit-weakness': { type: 'weakness', durationMs: 5000, value: 0, tickMs: 0,
    modifiers: { maxHpPct: 0.015, maxMaxHpPct: 0.02, atkCapMul: 0.8, maxAtkCapMul: 1.0, hitsPerTrigger: 3 } },
  'fencer-starpoint-constellation': { type: 'weakness', durationMs: 5000, value: 0, tickMs: 0, activeMs: 0,
    modifiers: { exposedMaxHpPct: 0.04, exposedAtkCapMul: 2.5, casterDrPct: 25, maxProcHitsPerCast: 1, maxProcCritsPerCast: 1 } },
  'rogue-thousand-cuts': {
    type: 'bleed', durationMs: 5000, value: 30, tickMs: 1000, activeMs: 0,
    modifiers: { healReductionPct: 25, casterDrPct: 30, scaleWithPower: 1 },
  },
  'brawler-heaven-shattering-fist': {
    type: 'stun', durationMs: 2000, value: 100, tickMs: 0, activeMs: 0,
    modifiers: { ...ULTIMATE_STUN, defReductionPct: 20, defMs: 5000, slowPct: 35, slowMs: 4000 },
  },
  'merchant-runaway-fortune': {
    type: 'stun', durationMs: 1500, value: 100, tickMs: 0, activeMs: 0,
    modifiers: { ...ULTIMATE_STUN, defReductionPct: 25, defMs: 6000, pushTiles: 1 },
  },
  'wizard-heavens-wrath': {
    type: 'stun', durationMs: 1000, value: 25, tickMs: 425, activeMs: 5100,
    modifiers: { ...ULTIMATE_STUN, electrocuteAspdPct: 25, electrocuteMs: 5000, mdefIgnorePct: 25 },
  },
  'ninja-phantom-clone-ambush': {
    type: 'blind', durationMs: 5000, value: 25, tickMs: 220, activeMs: 2550,
    modifiers: { slowPct: 30, slowMs: 4000, cloneCount: 4, scaleWithPower: 0 },
  },
  'priest-seraphim-sanctuary': {
    type: 'healingField', durationMs: 4400, value: 12, tickMs: 800, activeMs: 4400,
    modifiers: { healMatkMul: 0.8, allyDrPct: 15, cleanseCount: 1, undeadDarkMul: 1.5 },
  },
  'druid-briar-thorn-maelstrom': {
    type: 'poison', durationMs: 5000, value: 30, tickMs: 1000, activeMs: 3900,
    modifiers: { aspdSlowPct: 25, aspdSlowMs: 5000 },
  },
  'crusader-grand-cross-cathedral': {
    type: 'shield', durationMs: 5000, value: 25, tickMs: 450, activeMs: 2600,
    modifiers: { drPct: 30, allyShieldPct: 8, allyShieldCapPct: 15, allyDrPct: 10, stunMs: 1500, undeadShadowMul: 1.4 },
  },
  'dragoon-twin-breath-cataclysm': {
    type: 'knockback', durationMs: 5000, value: 1.5, tickMs: 280, activeMs: 2550,
    modifiers: { defReductionPct: 25, defMs: 5000, drPct: 30, regularEnemiesOnly: 1, scaleWithPower: 0 },
  },
  'reaper-last-reaping': {
    type: 'none', durationMs: 5000, value: 40, tickMs: 0, activeMs: 0,
    modifiers: { executeThresholdPct: 25, executeBonusPct: 50, healPerKillPct: 2, healCapPct: 8, cdRefundPerKillMs: 2000, cdRefundCapMs: 8000, drPct: 25 },
  },
  'warden-lantern-guard': { type: 'damageReduction', durationMs: 1500, value: 0.4, tickMs: 0, modifiers: { maxReduction: 0.6 } },
  'wizard-storm-rain': { type: 'freeze', durationMs: 1000, value: 20, tickMs: 0, activeMs: 0, modifiers: {} },
  'wizard-arcane-ward': { type: 'shield', durationMs: 4000, value: 0, tickMs: 0, modifiers: {} },
  'warden-sword-slash': { type: 'offenseBuff', durationMs: 5000, value: 0, tickMs: 0, modifiers: {} },
  'priest-blessing': { type: 'partyBuff', durationMs: 12000, value: 0, tickMs: 0, modifiers: {} },
  'priest-guardian-angel': { type: 'damageReduction', durationMs: 5000, value: 20, tickMs: 0,
    modifiers: { healingReceivedPct: 15 } },
  'rogue-killing-intent': { type: 'offenseBuff', durationMs: 6000, value: 20, tickMs: 0,
    modifiers: { critChancePct: 15, critDamagePct: 15 } },
  'priest-sanctuary': { type: 'shield', durationMs: 5000, value: 10, tickMs: 0, modifiers: { healDurationMs: 5000, healTickMs: 1000, healBase: 0, healMatk: 0.15, drPct: 10 } },
  'reaper-deaths-arrival': { type: 'taunt', durationMs: 1500, value: 0, tickMs: 0,
    modifiers: { reductionPct: 25, reductionMs: 3000 } },
  'reaper-blood-pact': { type: 'damageReduction', durationMs: 6000, value: 25, tickMs: 0,
    modifiers: { healMaxHpPct: 0.75 } },
  'bard-grand-symphony': { type: 'partyBuff', durationMs: 8000, value: 20, tickMs: 1000,
    modifiers: { damageReductionPct: 15, manaPerTick: 2, damagePctPerLevel: 5 } },
  'bard-battle-song': { type: 'attackCastBuff', durationMs: 6000, value: 20, tickMs: 0, modifiers: { attackSpeedPct: 20, castSpeedPct: 20 } },
  'bard-discord': { type: 'discord', durationMs: 4000, value: 10, tickMs: 0, modifiers: {} },
  'bard-resonant-chord': { type: 'discord', durationMs: 3000, value: 10, tickMs: 0, modifiers: {} },
  'bard-inspiring-aura': { type: 'shield', durationMs: 5000, value: 0.6, tickMs: 0, modifiers: { maxHpFrac: 0.08, recipientIcdMs: 15000 } },
  'merchant-appraise-weakness': { type: 'weakness', durationMs: 5000, value: 15, tickMs: 0, modifiers: {} },
  'merchant-coin-burst': { type: 'stun', durationMs: 1500, value: 0, tickMs: 0, modifiers: {} },
  'rogue-evasion': { type: 'evasion', durationMs: 2000, value: 0.2, tickMs: 0, modifiers: { maxReduction: 0.2 } },
  'ninja-shadow-star': { type: 'bleed', durationMs: 3000, value: 3, tickMs: 1000, modifiers: {} },
  'ninja-thunder-seal': { type: 'chill', durationMs: 3000, value: 0.2, tickMs: 0, modifiers: { sealDurationMs: 6000 } },
  'ninja-shadow-clone-technique': { type: 'none', durationMs: 6000, value: 25, tickMs: 0, modifiers: { clones: 2, maxReplications: 5 } },
  'brawler-comet-drive': { type: 'none', durationMs: 0, value: 0, tickMs: 0, modifiers: { empowerCost: 2 } },
  'brawler-meteor-knuckle': { type: 'stun', durationMs: 1000, value: 0, tickMs: 0, modifiers: { minStacks: 4 } },
  'crusader-enrage-call': { type: 'taunt', durationMs: 4000, value: 0.3, tickMs: 0, modifiers: {} },
  'crusader-aegis-reprisal': { type: 'weakness', durationMs: 4000, value: 15, tickMs: 0, modifiers: {} },
  'crusader-bastion-of-faith': { type: 'shield', durationMs: 5000, value: 0.25, tickMs: 0, modifiers: { shieldFraction: 0.25, rearmAbove: 0.45 } },
  'gunner-buckshot-blast': { type: 'knockback', durationMs: 0, value: 0.35, tickMs: 0, modifiers: { knockbackTiles: 0.35 } },
  'archer-quickstep': { type: 'attackCastBuff', durationMs: 0, value: 15, tickMs: 0, modifiers: {} },
  'archer-predators-tether': { type: 'slow', durationMs: 3000, value: 35, tickMs: 0, modifiers: { maxSlowPct: 80 } },
  'warden-lantern-flare': { type: 'discord', durationMs: 3000, value: 15, tickMs: 0, modifiers: { maxReductionPct: 30 } },
  'warden-shielded-lunge': { type: 'knockback', durationMs: 0, value: 0.3, tickMs: 0, modifiers: { knockbackTiles: 0.3 } },
  'wizard-ignite': { type: 'burn', durationMs: 4000, value: 3, tickMs: 1000, modifiers: {} },
  'wizard-frost-nova': { type: 'chill', durationMs: 3000, value: 0.25, tickMs: 0, modifiers: { maxSlow: 0.25, bossSlow: 0.1 } },
  'priest-purifying-light': { type: 'damageReduction', durationMs: 4000, value: 0.15, tickMs: 0, modifiers: { maxReduction: 0.15 } },
  'bard-hymn-of-focus': { type: 'attackCastBuff', durationMs: 4000, value: 15, tickMs: 0, modifiers: { critChancePct: 15, maxCritChancePct: 15 } },
  'bard-tempo-break': { type: 'slow', durationMs: 4000, value: 15, tickMs: 0, modifiers: { bossValue: 8 } },
  'merchant-bribe-distract': { type: 'discord', durationMs: 4000, value: 20, tickMs: 0, modifiers: { maxReductionPct: 30 } },
  'merchant-heavy-overhead': { type: 'none', durationMs: 5000, value: 15, tickMs: 0, modifiers: { defReductionPct: 15, appraisedBonusPct: 25 } },
  'merchant-war-chest': { type: 'shield', durationMs: 30000, value: 0.12, tickMs: 0, modifiers: { shieldFraction: 0.12, maxShieldFraction: 0.18 } },
  'rogue-venom-coating': { type: 'poison', durationMs: 4000, value: 3, tickMs: 1000, modifiers: {} },
  'rogue-shadow-step': { type: 'evasion', durationMs: 2500, value: 20, tickMs: 0, modifiers: { sidestepTiles: 1.25, empowerMs: 4000, backstabBonusAtkMul: 0.25 } },
  'ninja-caltrops': { type: 'chill', durationMs: 3500, value: 0.35, tickMs: 0, modifiers: { maxSlow: 0.35 } },
  'ninja-shadow-reflex': { type: 'attackCastBuff', durationMs: 3000, value: 20, tickMs: 0, modifiers: { castSpeedPct: 15, mpRestore: 3, basicHits: 4, ninpouCasts: 3, icdMs: 2000 } },
  'brawler-concussive-blow': { type: 'stun', durationMs: 1200, value: 0, tickMs: 0, modifiers: {} },
  'brawler-iron-reversal': { type: 'damageReduction', durationMs: 5000, value: 0.25, tickMs: 0, modifiers: { maxReduction: 0.25, attackSpeedPct: 15, defBypassPct: 20 } },
  'crusader-guardians-covenant': { type: 'damageReduction', durationMs: 6000, value: 25, tickMs: 0, modifiers: { shieldPct: 6, capPct: 25 } },
  'crusader-sanctified-bastion': { type: 'damageReduction', durationMs: 4000, value: 10, tickMs: 1500, modifiers: { cleanse: 1 } },
  'crusader-divine-intervention': { type: 'shield', durationMs: 6000, value: 0.22, tickMs: 0, modifiers: { shieldFraction: 0.22, recipientCapFraction: 0.25 } },
  'gunner-incendiary-round': { type: 'burn', durationMs: 4000, value: 3, tickMs: 1000, modifiers: {} },
  'gunner-backstep-shot': { type: 'knockback', durationMs: 0, value: 0.5, tickMs: 0, modifiers: { knockbackTiles: 0.5 } },
  'archer-marked-prey': { type: 'weakness', durationMs: 6000, value: 15, tickMs: 0, modifiers: {} },
  'dragoon-dragons-spirit': { type: 'offenseBuff', durationMs: 8000, value: 15, tickMs: 0,
    modifiers: { critChancePct: 15, tailwindExtraMs: 1000, shieldMaxHpPct: 10 } },
  'dragoon-tailwind-stride': { type: 'attackCastBuff', durationMs: 2000, value: 25, tickMs: 0, modifiers: { moveSpeedPct: 10 } },
  'samurai-blade-reversal': { type: 'damageReduction', durationMs: 0, value: 40, tickMs: 0, modifiers: {} },
  'samurai-scarlet-crescent': { type: 'bleed', durationMs: 3000, value: 0, tickMs: 1000, modifiers: {} },
  'samurai-death-mark': { type: 'weakness', durationMs: 5000, value: 20, tickMs: 0, modifiers: { allyBonusPct: 10 } },
  'samurai-blade-rhythm': { type: 'attackCastBuff', durationMs: 3000, value: 20, tickMs: 0, modifiers: {} },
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
  radiance: { power: [4, 6, 8], durationMs: 3000 },
  rupture: { power: [5, 8, 12], durationMs: 4000 },
  momentum: { power: [5, 8, 12], durationMs: 4000 },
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
