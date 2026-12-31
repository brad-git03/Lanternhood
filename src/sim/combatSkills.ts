// Live combat rules for the party's class skills (CHARACTER_LOGIC.md, Character skills).
// Triggers, effects and numbers are provisional. Every value scales with the skill's
// crystal level through skillPowerPct (+15% per level above 1). Cooldowns come from the
// skill catalog.
import { LANTERN_CLASSES, type LanternClass } from './class/lanternhood';
import { CHARACTERS, type CombatStats } from './characters';
import type { SkillElement } from './elements';
import { CC_IMMUNITY_MS, skillStatusEffect, type StatusEffectDefinition } from './statusEffects';
export type { StatusEffectType } from './statusEffects';
import type { MonsterKind } from './monsters';
import skillsCombatJson from './skills.combat.config.json';
import { SKILL_BY_ID, skillHitCount, skillPowerPct } from './skills';
import { effectiveCastMs } from './troops';

export type LiveSkillId =
  | 'warden-tempered-strike' | 'warden-lantern-guard' | 'warden-oathblade-flurry' | 'warden-moon-slice' | 'warden-sword-slash'
  | 'warden-lantern-bulwark' | 'warden-shielded-lunge' | 'warden-ember-resolve'
  | 'wizard-firebolt' | 'wizard-storm-rain' | 'wizard-meteor-storm' | 'wizard-arcane-ward'
  | 'wizard-ignite' | 'wizard-frost-nova' | 'wizard-arcane-conduit'
  | 'priest-guardian-angel' | 'priest-mend' | 'priest-sanctuary' | 'priest-blessing'
  | 'priest-purifying-light' | 'priest-consecrated-nova' | 'priest-devotion'
  | 'bard-battle-song' | 'bard-discord' | 'bard-resonant-chord' | 'bard-inspiring-aura'
  | 'bard-hymn-of-focus' | 'bard-tempo-break' | 'bard-encore'
  | 'merchant-appraise-weakness' | 'merchant-coin-burst' | 'merchant-greataxe-cleave' | 'merchant-greed-is-good'
  | 'merchant-bribe-distract' | 'merchant-heavy-overhead' | 'merchant-war-chest'
  | 'rogue-killing-intent' | 'rogue-backstab' | 'rogue-fan-of-knives' | 'rogue-evasion'
  | 'rogue-venom-coating' | 'rogue-shadow-step' | 'rogue-lethality'
  | 'ninja-shuriken-fan' | 'ninja-shadow-star' | 'ninja-thunder-seal' | 'ninja-smoke-veil'
  | 'ninja-shadow-clone-technique' | 'ninja-caltrops' | 'ninja-shadow-reflex'
  | 'brawler-flurry-of-blows' | 'brawler-spinning-kick' | 'brawler-comet-drive' | 'brawler-counter-stance'
  | 'brawler-concussive-blow' | 'brawler-iron-reversal' | 'brawler-meteor-knuckle' | 'brawler-combo-rhythm'
  | 'crusader-enrage-call' | 'crusader-judgement-smite' | 'crusader-aegis-reprisal' | 'crusader-bastion-of-faith'
  | 'crusader-sanctified-bastion' | 'crusader-divine-intervention' | 'crusader-guardians-covenant' | 'crusader-retribution'
  | 'gunner-buckshot-blast' | 'gunner-deadeye-cannon' | 'gunner-trigger-rush' | 'gunner-quick-reload'
  | 'gunner-incendiary-round' | 'gunner-backstep-shot' | 'gunner-steady-aim'
  | 'reaper-deaths-arrival' | 'reaper-blood-pact' | 'reaper-blood-harvest' | 'reaper-crimson-eclipse' | 'reaper-executioners-mark' | 'reaper-grim-momentum'
  | 'dragoon-dragon-fang' | 'dragoon-dragons-spirit' | 'dragoon-skyward-leap' | 'dragoon-piercing-skewer' | 'dragoon-dragonrend-sweep' | 'dragoon-tailwind-stride' | 'dragoon-impale'
  | 'samurai-stillwater-draw' | 'samurai-youmuus-strike' | 'samurai-blade-reversal' | 'samurai-scarlet-crescent' | 'samurai-triple-slash' | 'samurai-death-mark' | 'samurai-crimson-iaido' | 'samurai-blade-rhythm' | 'samurai-heartseeker'
  | 'alchemist-catalytic-reaction' | 'alchemist-experimental-elixir' | 'alchemist-miasma-pool' | 'alchemist-tonic-toss' | 'alchemist-volatile-flask' | 'alchemist-volatile-brew' | 'alchemist-alchemical-haste'
  | 'archer-predators-tether' | 'archer-horizon-piercer' | 'archer-skyfall-arrowstorm' | 'archer-quickstep'
  | 'aegis-sage-arcane-downpour' | 'aegis-sage-runic-imprisonment' | 'aegis-sage-arcane-enlightenment' | 'aegis-sage-aegis-ward' | 'aegis-sage-arcane-wisdom' | 'aegis-sage-mystic-resistance' | 'aegis-sage-aether-recovery'
  | 'archer-marked-prey' | 'archer-eagle-eye'
  | 'fencer-feinting-step' | 'fencer-piercing-lunge' | 'fencer-riposte' | 'fencer-en-garde' | 'fencer-duelists-precision' | 'fencer-masterful-parry' | 'fencer-exploit-weakness';

/** Skills the simulation resolves, per troop, in trigger priority order. */
const lanternSkills = Object.fromEntries(LANTERN_CLASSES.map(id => [id, CHARACTERS[id].skillIds.filter(skill => {
  const def = SKILL_BY_ID[skill];
  return !def.ultimate && (def.kind === 'active' || def.kind === 'passive');
})])) as Record<LanternClass, string[]>;

export const LIVE_SKILLS: Record<'warden' | 'wizard' | 'priest' | 'bard' | 'merchant' | 'rogue' | 'ninja' | 'brawler' | 'crusader' | 'gunner' | 'reaper' | 'dragoon' | 'samurai' | 'alchemist' | 'aegis-sage' | 'archer' | 'fencer' | LanternClass, string[]> = {
  ...lanternSkills,
  warden: ['warden-oathblade-flurry', 'warden-sword-slash', 'warden-moon-slice', 'warden-lantern-bulwark', 'warden-shielded-lunge', 'warden-tempered-strike', 'warden-lantern-guard', 'warden-ember-resolve'],
  wizard: ['wizard-storm-rain', 'wizard-meteor-storm', 'wizard-frost-nova', 'wizard-ignite', 'wizard-firebolt', 'wizard-arcane-ward', 'wizard-arcane-conduit'],
  priest: ['priest-guardian-angel', 'priest-mend', 'priest-purifying-light', 'priest-consecrated-nova', 'priest-blessing', 'priest-sanctuary', 'priest-devotion'],
  bard: ['bard-battle-song', 'bard-hymn-of-focus', 'bard-resonant-chord', 'bard-tempo-break', 'bard-discord', 'bard-inspiring-aura', 'bard-encore'],
  merchant: ['merchant-appraise-weakness', 'merchant-greataxe-cleave', 'merchant-bribe-distract', 'merchant-heavy-overhead', 'merchant-coin-burst', 'merchant-greed-is-good', 'merchant-war-chest'],
  rogue: ['rogue-killing-intent', 'rogue-backstab', 'rogue-venom-coating', 'rogue-shadow-step', 'rogue-fan-of-knives', 'rogue-evasion', 'rogue-lethality'],
  ninja: ['ninja-shadow-clone-technique', 'ninja-thunder-seal', 'ninja-shadow-star', 'ninja-caltrops', 'ninja-shuriken-fan', 'ninja-smoke-veil', 'ninja-shadow-reflex'],
  brawler: ['brawler-iron-reversal', 'brawler-meteor-knuckle', 'brawler-comet-drive', 'brawler-spinning-kick', 'brawler-concussive-blow', 'brawler-flurry-of-blows', 'brawler-counter-stance', 'brawler-combo-rhythm'],
  crusader: ['crusader-enrage-call', 'crusader-divine-intervention', 'crusader-guardians-covenant', 'crusader-sanctified-bastion', 'crusader-aegis-reprisal', 'crusader-judgement-smite', 'crusader-bastion-of-faith', 'crusader-retribution'],
  gunner: ['gunner-trigger-rush', 'gunner-deadeye-cannon', 'gunner-backstep-shot', 'gunner-incendiary-round', 'gunner-buckshot-blast', 'gunner-quick-reload', 'gunner-steady-aim'],
  archer: ['archer-quickstep', 'archer-horizon-piercer', 'archer-skyfall-arrowstorm', 'archer-marked-prey', 'archer-predators-tether', 'archer-eagle-eye'],
  reaper: ['reaper-deaths-arrival', 'reaper-blood-pact', 'reaper-crimson-eclipse', 'reaper-blood-harvest', 'reaper-executioners-mark', 'reaper-grim-momentum'],
  dragoon: ['dragoon-dragons-spirit', 'dragoon-dragon-fang', 'dragoon-dragonrend-sweep', 'dragoon-piercing-skewer', 'dragoon-skyward-leap', 'dragoon-tailwind-stride', 'dragoon-impale'],
  samurai: ['samurai-blade-reversal', 'samurai-scarlet-crescent', 'samurai-stillwater-draw', 'samurai-triple-slash', 'samurai-crimson-iaido', 'samurai-death-mark', 'samurai-blade-rhythm', 'samurai-heartseeker'],
  'aegis-sage': ['aegis-sage-arcane-downpour', 'aegis-sage-runic-imprisonment', 'aegis-sage-arcane-enlightenment', 'aegis-sage-aegis-ward', 'aegis-sage-arcane-wisdom', 'aegis-sage-mystic-resistance', 'aegis-sage-aether-recovery'],
  fencer: ['fencer-en-garde', 'fencer-feinting-step', 'fencer-piercing-lunge', 'fencer-riposte', 'fencer-duelists-precision', 'fencer-masterful-parry', 'fencer-exploit-weakness'],
  alchemist: ['alchemist-tonic-toss', 'alchemist-experimental-elixir', 'alchemist-catalytic-reaction', 'alchemist-miasma-pool', 'alchemist-volatile-flask', 'alchemist-volatile-brew', 'alchemist-alchemical-haste'],
};

/** Basic attacks also scale with their own skill level. */
export const BASIC_SKILL: Record<'warden' | 'wizard' | 'priest' | 'bard' | 'merchant' | 'rogue' | 'ninja' | 'brawler' | 'crusader' | 'gunner' | 'reaper' | 'dragoon' | 'samurai' | 'alchemist' | 'aegis-sage' | 'archer' | 'fencer' | LanternClass, string> = {
  druid: 'druid-nature-bolt', necromancer: 'necromancer-soul-bolt', cryomancer: 'cryomancer-ice-shard',
  'aegis-sage': 'aegis-sage-gold-dart',
  warden: 'warden-sword-swing', wizard: 'wizard-fireball', priest: 'priest-fireball',
  bard: 'bard-sound-wave', merchant: 'merchant-axe-swing', rogue: 'rogue-dagger-slash',
  ninja: 'ninja-shuriken-throw', brawler: 'brawler-jab-cross', crusader: 'crusader-mace-strike', gunner: 'gunner-carbine-shot',
  reaper: 'reaper-scythe-sweep', dragoon: 'dragoon-halberd-thrust', samurai: 'samurai-twin-katana', alchemist: 'alchemist-flask-toss', archer: 'archer-longbow-shot', fencer: 'fencer-rapier-thrust',
};

export interface SkillSpread {
  shape: 'circle' | 'rectangle' | 'cone' | 'line';
  width: number;
  length: number;
}

export type SkillScalingStat = 'str' | 'vit' | 'dex' | 'int' | 'luk' | 'def' | 'maxHp' | 'magicAttack';

export interface SkillCombatConfig {
  damage: {
    base: number;
    atkMul: number;
    matkMul: number;
    maxHpPct?: number;
    undeadMul: number;
    critDamageBonusPct: number;
  };
  range: number | null;
  critical: boolean;
  damageType: 'physical' | 'magic';
  element?: SkillElement | null;
  spread?: SkillSpread;
  scaling: Partial<Record<SkillScalingStat, number>>;
  /** Legacy radius consumers read the authored spread through this value. */
  aoeRange: number;
  speed: {
    projectileSpeed: number;
    baseCastMs: number;
    castMsPerLevel: number;
    fixedCastTime?: boolean;
  };
  durationMs: number;
  statusEffect: StatusEffectDefinition;
  trigger: {
    minTargets?: number;
    hpBelow?: number;
    allyHpBelow?: number;
    heavyHitOnly?: boolean;
    hitsPerTrigger?: number;
    shotsPerTrigger?: number;
    triggerRange?: number;
    reachBonus?: number;
    maxReach?: number;
  };
  multiHit: {
    count: number;
    intervalMs: number;
    warningMs: number;
  };
  extra: Record<string, number>;
}

type RawSkillCombatConfig = Omit<SkillCombatConfig, 'aoeRange' | 'statusEffect' | 'durationMs' | 'multiHit'> & {
  multiHit: Omit<SkillCombatConfig['multiHit'], 'count'>;
};

const rawSkills = skillsCombatJson as Record<string, RawSkillCombatConfig>;
export const SKILL_COMBAT_BY_ID: Readonly<Record<string, SkillCombatConfig>> = Object.fromEntries(
  Object.entries(rawSkills).map(([id, entry]) => {
    const statusEffect = skillStatusEffect(id);
    const { spread } = entry;
    const aoeRange = !spread ? 0
      : spread.shape === 'rectangle' ? (spread.width - 1) / 2
      : spread.shape === 'cone' ? spread.length
      : spread.width / 2;
    return [id, {
      ...entry, aoeRange, statusEffect,
      multiHit: { ...entry.multiHit, count: skillHitCount(id) },
      durationMs: statusEffect.activeMs ?? statusEffect.durationMs,
      extra: { ...entry.extra, ...statusEffect.modifiers },
    }];
  }),
);

export interface SkillBuildTerm {
  stat: SkillScalingStat;
  /** Percent of skill power gained per point of `value`. */
  weight: number;
  /** Attribute points, total DEF, or Max HP / MATK above the class base. */
  value: number;
}

/** The attribute terms behind `skillBuildMultiplier`, for previews that explain the number. */
export function skillBuildTerms(id: string, stats: CombatStats): SkillBuildTerm[] {
  const definition = SKILL_BY_ID[id];
  if (!definition) return [];
  const base = CHARACTERS[definition.troopId].base;
  return Object.entries(SKILL_COMBAT_BY_ID[id]?.scaling ?? {}).map(([key, weight]) => {
    const stat = key as SkillScalingStat;
    const value = stat === 'def' ? stats.def ?? 0
      : stat === 'maxHp' || stat === 'magicAttack' ? Math.max(0, stats[stat] - base[stat])
      : stats.attributes?.[stat] ?? 0;
    return { stat, weight: weight ?? 0, value };
  });
}

export function skillBuildMultiplier(id: string, stats: CombatStats): number {
  return 1 + skillBuildTerms(id, stats).reduce((sum, t) => sum + t.value * t.weight, 0) / 100;
}

export function getSkillCombatConfig(id: string): SkillCombatConfig | undefined {
  return SKILL_COMBAT_BY_ID[id];
}

const cfg = (id: string): SkillCombatConfig => {
  const entry = SKILL_COMBAT_BY_ID[id];
  if (!entry) throw new Error(`Missing combat config for "${id}" in skills.combat.config.json`);
  return entry;
};

function coneDotMin(spread: SkillSpread): number {
  const halfWidth = Math.min(1, Math.max(0, spread.width / (2 * spread.length)));
  return Math.sqrt(1 - halfWidth * halfWidth);
}

const pinning = cfg('archer-predators-tether');
const piercing = cfg('archer-horizon-piercer');
const quickstep = cfg('archer-quickstep');

export const ARCHER_RULES = {
  pinning: {
    damageMul: pinning.damage.atkMul, speed: pinning.speed.projectileSpeed,
    slowPct: pinning.statusEffect.value, durationMs: pinning.statusEffect.durationMs, range: pinning.range ?? 6,
  },
  piercing: {
    damageMul: piercing.damage.atkMul, speed: piercing.speed.projectileSpeed,
    radius: piercing.aoeRange, length: piercing.spread!.length,
    minTargets: piercing.trigger.minTargets ?? 2,
  },
  quickstep: {
    triggerRange: quickstep.range ?? 1.35, distance: quickstep.extra.retreatTiles, poisePct: quickstep.statusEffect.value,
  },
};

/** Live combat tuning loaded from `skills.combat.config.json`. */
export const SKILL_TUNING = {
  temperedStrike: {
    damageMul: cfg('warden-tempered-strike').damage.atkMul,
  },
  sweepingCut: {
    damageMul: cfg('warden-oathblade-flurry').damage.atkMul,
    minTargets: cfg('warden-oathblade-flurry').trigger.minTargets ?? 1,
    reachBonus: cfg('warden-oathblade-flurry').trigger.reachBonus ?? 0.3,
  },
  lanternGuard: {
    reduction: cfg('warden-lantern-guard').statusEffect.value,
    maxReduction: cfg('warden-lantern-guard').extra.maxReduction ?? 0.8,
    windowMs: cfg('warden-lantern-guard').durationMs,
  },
  firebolt: {
    base: cfg('wizard-firebolt').damage.base,
    matk: cfg('wizard-firebolt').damage.matkMul,
    speed: cfg('wizard-firebolt').speed.projectileSpeed,
    baseCastMs: cfg('wizard-firebolt').speed.baseCastMs,
    castMsPerLevel: cfg('wizard-firebolt').speed.castMsPerLevel,
  },
  stormRain: {
    base: cfg('wizard-storm-rain').damage.base,
    matk: cfg('wizard-storm-rain').damage.matkMul,
    minTargets: cfg('wizard-storm-rain').trigger.minTargets ?? 2,
    warningMs: cfg('wizard-storm-rain').multiHit.warningMs,
    volleyIntervalMs: cfg('wizard-storm-rain').multiHit.intervalMs,
    volleys: cfg('wizard-storm-rain').multiHit.count,
    spread: cfg('wizard-storm-rain').spread!,
    baseCastMs: cfg('wizard-storm-rain').speed.baseCastMs,
    castMsPerLevel: cfg('wizard-storm-rain').speed.castMsPerLevel,
    freezeChancePct: cfg('wizard-storm-rain').statusEffect.value,
    freezeDurationMs: cfg('wizard-storm-rain').statusEffect.durationMs,
  },
  arcaneWard: {
    base: cfg('wizard-arcane-ward').damage.base,
    matk: cfg('wizard-arcane-ward').damage.matkMul,
    hpBelow: cfg('wizard-arcane-ward').trigger.hpBelow ?? 0.5,
    durationMs: cfg('wizard-arcane-ward').durationMs,
  },
  mend: {
    base: cfg('priest-mend').damage.base,
    matk: cfg('priest-mend').damage.matkMul,
    hpBelow: cfg('priest-mend').trigger.hpBelow ?? 0.6,
    travelMs: cfg('priest-mend').extra.travelMs ?? 260,
  },
  sanctuary: {
    base: cfg('priest-sanctuary').damage.base,
    matk: cfg('priest-sanctuary').damage.matkMul,
    durationMs: cfg('priest-sanctuary').durationMs,
    healDurationMs: cfg('priest-sanctuary').extra.healDurationMs ?? 5000,
    healTickMs: cfg('priest-sanctuary').extra.healTickMs ?? 1000,
    healBase: cfg('priest-sanctuary').extra.healBase ?? 2,
    healMatk: cfg('priest-sanctuary').extra.healMatk ?? 0.35,
    spread: cfg('priest-sanctuary').spread!,
  },
  soundWave: {
    base: cfg('bard-sound-wave').damage.base,
    matk: cfg('bard-sound-wave').damage.matkMul,
    speed: cfg('bard-sound-wave').speed.projectileSpeed,
  },
  battleSong: {
    attackSpeedPct: cfg('bard-battle-song').extra.attackSpeedPct ?? cfg('bard-battle-song').statusEffect.value,
    castSpeedPct: cfg('bard-battle-song').extra.castSpeedPct ?? cfg('bard-battle-song').statusEffect.value,
    durationMs: cfg('bard-battle-song').durationMs,
  },
  discord: {
    base: cfg('bard-discord').damage.base,
    matk: cfg('bard-discord').damage.matkMul,
    speed: cfg('bard-discord').speed.projectileSpeed,
    outgoingDamageReductionPct: cfg('bard-discord').statusEffect.value,
    durationMs: cfg('bard-discord').durationMs,
  },
  inspiringAura: {
    shieldHp: cfg('bard-inspiring-aura').extra.shieldHp ?? cfg('bard-inspiring-aura').statusEffect.value,
    durationMs: cfg('bard-inspiring-aura').durationMs,
  },
  appraiseWeakness: {
    bonusDamagePct: cfg('merchant-appraise-weakness').statusEffect.value,
    durationMs: cfg('merchant-appraise-weakness').durationMs,
  },
  coinBurst: {
    damageMul: cfg('merchant-coin-burst').damage.atkMul,
    stunMs: cfg('merchant-coin-burst').statusEffect.durationMs,
  },
  greedIsGood: {
    bonusMarks: cfg('merchant-greed-is-good').extra.bonusMarks ?? 2,
    coatDurationMs: cfg('merchant-greed-is-good').extra.coatDurationMs,
    stunChancePct: cfg('merchant-greed-is-good').extra.stunChancePct,
    stunDurationMs: cfg('merchant-greed-is-good').extra.stunDurationMs,
    physicalDamagePct: cfg('merchant-greed-is-good').extra.physicalDamagePct ?? 15,
  },
  backstab: {
    damageMul: cfg('rogue-backstab').damage.atkMul,
    critDamageBonusPct: cfg('rogue-backstab').damage.critDamageBonusPct,
  },
  evasion: {
    reduction: cfg('rogue-evasion').statusEffect.value,
    maxReduction: cfg('rogue-evasion').extra.maxReduction ?? 0.6,
    durationMs: cfg('rogue-evasion').durationMs,
  },
  shurikenFan: {
    count: cfg('ninja-shuriken-fan').multiHit.count,
    damageMul: cfg('ninja-shuriken-fan').damage.atkMul,
    speed: cfg('ninja-shuriken-fan').speed.projectileSpeed,
  },
  shadowStar: {
    damageMul: cfg('ninja-shadow-star').damage.atkMul,
    speed: cfg('ninja-shadow-star').speed.projectileSpeed,
    bleedDurationMs: cfg('ninja-shadow-star').statusEffect.durationMs,
    bleedTickMs: cfg('ninja-shadow-star').statusEffect.tickMs,
    bleedDamage: cfg('ninja-shadow-star').statusEffect.value,
  },
  smokeVeil: {
    triggerRange: cfg('ninja-smoke-veil').range ?? 1.35,
    retreatTiles: cfg('ninja-smoke-veil').extra.retreatTiles ?? 1,
  },
  flurry: {
    hits: cfg('brawler-flurry-of-blows').multiHit.count,
    damageMul: cfg('brawler-flurry-of-blows').damage.atkMul,
  },
  spinningKick: {
    damageMul: cfg('brawler-spinning-kick').damage.atkMul,
    radiusTiles: cfg('brawler-spinning-kick').aoeRange,
  },
  counterStance: {
    hitsPerTrigger: cfg('brawler-counter-stance').trigger.hitsPerTrigger ?? 3,
    damageMul: cfg('brawler-counter-stance').damage.atkMul,
    mpCost: cfg('brawler-counter-stance').extra.mpCost ?? 4,
    icdMs: cfg('brawler-counter-stance').extra.icdMs ?? 2000,
  },
  enrageCall: {
    radiusTiles: cfg('crusader-enrage-call').aoeRange,
    durationMs: cfg('crusader-enrage-call').durationMs,
    damageReduction: cfg('crusader-enrage-call').statusEffect.value,
  },
  judgementSmite: {
    damageMul: cfg('crusader-judgement-smite').damage.matkMul || 1.8,
    undeadMul: cfg('crusader-judgement-smite').damage.undeadMul,
  },
  bastionOfFaith: {
    hpBelow: cfg('crusader-bastion-of-faith').trigger.hpBelow ?? 0.4,
    rearmAbove: cfg('crusader-bastion-of-faith').statusEffect.modifiers.rearmAbove ?? 0.45,
    shieldFraction: cfg('crusader-bastion-of-faith').extra.shieldFraction ?? cfg('crusader-bastion-of-faith').statusEffect.value,
    durationMs: cfg('crusader-bastion-of-faith').durationMs,
  },
  buckshot: {
    maxTargets: cfg('gunner-buckshot-blast').multiHit.count,
    damageMul: cfg('gunner-buckshot-blast').damage.atkMul,
    rangeTiles: cfg('gunner-buckshot-blast').range ?? cfg('gunner-buckshot-blast').aoeRange,
    knockbackTiles: cfg('gunner-buckshot-blast').extra.knockbackTiles ?? cfg('gunner-buckshot-blast').statusEffect.value,
  },
  deadeyeCannon: {
    damageMul: cfg('gunner-deadeye-cannon').damage.atkMul,
    empoweredMul: cfg('gunner-deadeye-cannon').extra.empoweredAtkMul ?? 2.8,
    rangeTiles: cfg('gunner-deadeye-cannon').range ?? 7,
    aimMs: cfg('gunner-deadeye-cannon').speed.baseCastMs ?? 650,
  },
  quickReload: {
    shotsPerTrigger: cfg('gunner-quick-reload').trigger.shotsPerTrigger ?? 4,
    cooldownReductionMs: cfg('gunner-quick-reload').extra.cooldownReductionMs ?? 1000,
  },
  moonSlice: {
    damageMul: cfg('warden-moon-slice').damage.atkMul,
    rangeTiles: cfg('warden-moon-slice').spread!.length,
    minTargets: cfg('warden-moon-slice').trigger.minTargets ?? 2,
    coneDotMin: coneDotMin(cfg('warden-moon-slice').spread!),
  },
  meteorStorm: {
    base: cfg('wizard-meteor-storm').damage.base,
    matk: cfg('wizard-meteor-storm').damage.matkMul,
    minTargets: cfg('wizard-meteor-storm').trigger.minTargets ?? 2,
    warningMs: cfg('wizard-meteor-storm').multiHit.warningMs,
    volleyIntervalMs: cfg('wizard-meteor-storm').multiHit.intervalMs,
    volleys: cfg('wizard-meteor-storm').multiHit.count,
    spread: cfg('wizard-meteor-storm').spread!,
  },
  thunderSeal: {
    damageMul: cfg('ninja-thunder-seal').damage.matkMul || 1.35,
    rangeTiles: cfg('ninja-thunder-seal').range ?? 5,
    sealDurationMs: cfg('ninja-thunder-seal').extra.sealDurationMs ?? 6000,
    slowPct: cfg('ninja-thunder-seal').extra.slowPct ?? 20,
    slowMs: cfg('ninja-thunder-seal').extra.slowMs ?? 3000,
  },
  triggerRush: {
    followUpMul: cfg('gunner-trigger-rush').damage.atkMul,
    durationMs: cfg('gunner-trigger-rush').extra.durationMs ?? 5000,
    attackSpeedPct: cfg('gunner-trigger-rush').extra.attackSpeedPct ?? 25,
    empowerCost: cfg('gunner-trigger-rush').extra.empowerCost ?? 2,
    maxFollowUps: cfg('gunner-trigger-rush').extra.maxFollowUps ?? 5,
  },
  cometDrive: {
    damageMul: cfg('brawler-comet-drive').damage.atkMul,
    empoweredMul: cfg('brawler-comet-drive').extra.empoweredAtkMul ?? 2.0,
    maxDashTiles: cfg('brawler-comet-drive').range ?? 3.5,
    radiusTiles: cfg('brawler-comet-drive').extra.radius ?? 1.5,
    empowerCost: cfg('brawler-comet-drive').extra.empowerCost ?? 2,
  },
  meteorKnuckle: {
    baseMul: cfg('brawler-meteor-knuckle').damage.atkMul,
    perStackMul: cfg('brawler-meteor-knuckle').extra.perStackAtkMul ?? 0.25,
    minStacks: cfg('brawler-meteor-knuckle').extra.minStacks ?? 4,
    maxStackStunMs: cfg('brawler-meteor-knuckle').extra.maxStackStunMs ?? 1000,
    radiusTiles: 1.5,
  },
  resonantChord: {
    base: cfg('bard-resonant-chord').damage.base,
    matk: cfg('bard-resonant-chord').damage.matkMul,
    radiusTiles: cfg('bard-resonant-chord').aoeRange,
    maxTargets: cfg('bard-resonant-chord').multiHit.count,
    outgoingDamageReductionPct: cfg('bard-resonant-chord').statusEffect.value,
    durationMs: cfg('bard-resonant-chord').durationMs,
    minTargets: cfg('bard-resonant-chord').trigger.minTargets ?? 2,
  },
  greataxeCleave: {
    damageMul: cfg('merchant-greataxe-cleave').damage.atkMul,
    rangeTiles: cfg('merchant-greataxe-cleave').spread!.length,
    coneDotMin: coneDotMin(cfg('merchant-greataxe-cleave').spread!),
    minTargets: cfg('merchant-greataxe-cleave').trigger.minTargets ?? 2,
  },
  fanOfKnives: {
    damageMul: cfg('rogue-fan-of-knives').damage.atkMul,
    radiusTiles: cfg('rogue-fan-of-knives').aoeRange,
    maxTargets: cfg('rogue-fan-of-knives').multiHit.count,
    minTargets: cfg('rogue-fan-of-knives').trigger.minTargets ?? 2,
  },
  aegisReprisal: {
    damageMul: cfg('crusader-aegis-reprisal').damage.atkMul,
    radiusTiles: 2.0,
    physWeakenPct: cfg('crusader-aegis-reprisal').extra.physWeakenPct ?? 15,
    physWeakenMs: cfg('crusader-aegis-reprisal').extra.physWeakenMs ?? 4000,
  },
  lanternFlare: {
    damageMul: cfg('warden-lantern-bulwark').damage.atkMul,
    radiusTiles: cfg('warden-lantern-bulwark').aoeRange,
    minTargets: cfg('warden-lantern-bulwark').trigger.minTargets ?? 1,
    durationMs: cfg('warden-lantern-bulwark').durationMs,
  },
  shieldedLunge: {
    damageMul: cfg('warden-shielded-lunge').damage.atkMul,
    minRange: cfg('warden-shielded-lunge').extra.minRange ?? 1.3,
    maxRange: cfg('warden-shielded-lunge').range ?? 3.0,
    knockbackTiles: cfg('warden-shielded-lunge').extra.knockbackTiles ?? 0.3,
  },
  emberResolve: {
    hpFraction: cfg('warden-ember-resolve').extra.hpFraction ?? 0.04,
    maxHpFraction: cfg('warden-ember-resolve').extra.maxHpFraction ?? 0.1,
    mpRestore: cfg('warden-ember-resolve').extra.mpRestore ?? 3,
  },
  ignite: {
    base: cfg('wizard-ignite').damage.base,
    matk: cfg('wizard-ignite').damage.matkMul,
    speed: cfg('wizard-ignite').speed.projectileSpeed,
    burnDamage: cfg('wizard-ignite').statusEffect.value,
    burnMatkMul: cfg('wizard-ignite').extra.burnMatkMul ?? 0.25,
    burnDurationMs: cfg('wizard-ignite').durationMs,
  },
  frostNova: {
    base: cfg('wizard-frost-nova').damage.base,
    matk: cfg('wizard-frost-nova').damage.matkMul,
    radiusTiles: cfg('wizard-frost-nova').aoeRange,
    triggerRange: cfg('wizard-frost-nova').trigger.triggerRange ?? 2,
    durationMs: cfg('wizard-frost-nova').durationMs,
    bossSlowPct: cfg('wizard-frost-nova').extra.bossSlowPct ?? 10,
  },
  arcaneConduit: {
    shotsPerTrigger: cfg('wizard-arcane-conduit').trigger.shotsPerTrigger ?? 4,
    mpRestore: cfg('wizard-arcane-conduit').extra.mpRestore ?? 6,
    maxMpRestore: cfg('wizard-arcane-conduit').extra.maxMpRestore ?? 12,
    icdMs: cfg('wizard-arcane-conduit').extra.icdMs ?? 4000,
  },
  purifyingLight: {
    base: cfg('priest-purifying-light').damage.base,
    matk: cfg('priest-purifying-light').damage.matkMul,
    hpBelow: cfg('priest-purifying-light').trigger.hpBelow ?? 0.75,
    reduction: cfg('priest-purifying-light').statusEffect.value,
    maxReduction: cfg('priest-purifying-light').extra.maxReduction ?? 0.3,
    durationMs: cfg('priest-purifying-light').durationMs,
  },
  consecratedNova: {
    base: cfg('priest-consecrated-nova').damage.base,
    matk: cfg('priest-consecrated-nova').damage.matkMul,
    undeadMul: cfg('priest-consecrated-nova').damage.undeadMul,
    radiusTiles: cfg('priest-consecrated-nova').aoeRange,
    minTargets: cfg('priest-consecrated-nova').trigger.minTargets ?? 2,
  },
  devotion: {
    mpRestore: cfg('priest-devotion').extra.mpRestore ?? 2,
    maxMpRestore: cfg('priest-devotion').extra.maxMpRestore ?? 6,
    icdMs: cfg('priest-devotion').extra.icdMs ?? 2000,
  },
  hymnOfFocus: {
    critChancePct: cfg('bard-hymn-of-focus').extra.critChancePct ?? 15,
    maxCritChancePct: cfg('bard-hymn-of-focus').extra.maxCritChancePct ?? 25,
    durationMs: cfg('bard-hymn-of-focus').durationMs,
  },
  lullaby: {
    base: cfg('bard-tempo-break').damage.base,
    matk: cfg('bard-tempo-break').damage.matkMul,
    speed: cfg('bard-tempo-break').speed.projectileSpeed,
    durationMs: cfg('bard-tempo-break').durationMs,
  },
  encore: {
    shotsPerTrigger: cfg('bard-encore').trigger.shotsPerTrigger ?? 3,
    mpRestore: cfg('bard-encore').extra.mpRestore ?? 5,
    cooldownReductionMs: cfg('bard-encore').extra.cooldownReductionMs ?? 1000,
  },
  bribeDistract: {
    damageMul: cfg('merchant-bribe-distract').damage.atkMul,
    reductionPct: cfg('merchant-bribe-distract').statusEffect.value,
    maxReductionPct: cfg('merchant-bribe-distract').extra.maxReductionPct ?? 30,
    durationMs: cfg('merchant-bribe-distract').durationMs,
  },
  heavyOverhead: {
    damageMul: cfg('merchant-heavy-overhead').damage.atkMul,
    defReductionPct: cfg('merchant-heavy-overhead').extra.defReductionPct ?? 15,
    appraisedBonusPct: cfg('merchant-heavy-overhead').extra.appraisedBonusPct ?? 25,
    durationMs: cfg('merchant-heavy-overhead').durationMs,
  },
  warChest: {
    shieldFraction: cfg('merchant-war-chest').extra.shieldFraction ?? 0.12,
    maxShieldFraction: cfg('merchant-war-chest').extra.maxShieldFraction ?? 0.18,
    durationMs: cfg('merchant-war-chest').durationMs,
  },
  venomCoating: {
    damageMul: cfg('rogue-venom-coating').damage.atkMul,
    poisonDamage: cfg('rogue-venom-coating').statusEffect.value,
    durationMs: cfg('rogue-venom-coating').durationMs,
  },
  shadowStep: {
    damageMul: cfg('rogue-shadow-step').damage.atkMul,
    hpBelow: cfg('rogue-shadow-step').trigger.hpBelow ?? 0.55,
    reduction: cfg('rogue-shadow-step').statusEffect.value,
    maxReduction: cfg('rogue-shadow-step').extra.maxReduction ?? 0.4,
    durationMs: cfg('rogue-shadow-step').durationMs,
  },
  lethality: {
    mpRestore: cfg('rogue-lethality').extra.mpRestore ?? 2,
    cooldownReductionMs: cfg('rogue-lethality').extra.cooldownReductionMs ?? 500,
  },
  shadowCloneTechnique: {
    damageMul: cfg('ninja-shadow-clone-technique').damage.atkMul || 0.25,
    clones: cfg('ninja-shadow-clone-technique').extra.clones ?? 2,
    durationMs: cfg('ninja-shadow-clone-technique').extra.durationMs ?? 6000,
    maxReplications: cfg('ninja-shadow-clone-technique').extra.maxReplications ?? 5,
  },
  caltrops: {
    damageMul: cfg('ninja-caltrops').damage.atkMul,
    radiusTiles: cfg('ninja-caltrops').aoeRange,
    triggerRange: cfg('ninja-caltrops').trigger.triggerRange ?? 2.0,
    durationMs: cfg('ninja-caltrops').durationMs,
    slowPct: Math.round((cfg('ninja-caltrops').statusEffect.value || 0.35) * 100),
  },
  shadowReflex: {
    speedPct: cfg('ninja-shadow-reflex').statusEffect.value || 20,
    castSpeedPct: cfg('ninja-shadow-reflex').statusEffect.modifiers.castSpeedPct ?? 15,
    durationMs: cfg('ninja-shadow-reflex').durationMs || 3000,
    mpRestore: cfg('ninja-shadow-reflex').statusEffect.modifiers.mpRestore ?? 3,
    basicHits: cfg('ninja-shadow-reflex').statusEffect.modifiers.basicHits ?? 4,
    ninpouCasts: cfg('ninja-shadow-reflex').statusEffect.modifiers.ninpouCasts ?? 3,
    icdMs: cfg('ninja-shadow-reflex').statusEffect.modifiers.icdMs ?? 2000,
  },
  concussiveBlow: {
    damageMul: cfg('brawler-concussive-blow').damage.atkMul,
    stunMs: cfg('brawler-concussive-blow').durationMs,
  },
  ironReversal: {
    hpBelow: cfg('brawler-iron-reversal').trigger.hpBelow ?? 0.65,
    reduction: cfg('brawler-iron-reversal').extra.reduction ?? 0.25,
    attackSpeedPct: cfg('brawler-iron-reversal').extra.attackSpeedPct ?? 15,
    counterMul: cfg('brawler-iron-reversal').damage.atkMul,
    defBypassPct: cfg('brawler-iron-reversal').extra.defBypassPct ?? 20,
    durationMs: cfg('brawler-iron-reversal').durationMs,
  },
  comboRhythm: {
    damageMul: cfg('brawler-combo-rhythm').damage.atkMul,
    shotsPerTrigger: cfg('brawler-combo-rhythm').trigger.shotsPerTrigger ?? 4,
    cooldownReductionMs: cfg('brawler-combo-rhythm').extra.cooldownReductionMs ?? 1000,
  },
  sanctifiedBastion: {
    pulseMul: cfg('crusader-sanctified-bastion').damage.atkMul,
    radiusTiles: 2.5,
    durationMs: cfg('crusader-sanctified-bastion').extra.durationMs ?? 4000,
    allyDrPct: cfg('crusader-sanctified-bastion').extra.allyDrPct ?? 10,
  },
  divineIntervention: {
    hpBelow: cfg('crusader-divine-intervention').trigger.hpBelow ?? 0.6,
    shieldFraction: cfg('crusader-divine-intervention').extra.shieldFraction ?? cfg('crusader-divine-intervention').statusEffect.value ?? 0.22,
    recipientCapFraction: cfg('crusader-divine-intervention').statusEffect.modifiers.recipientCapFraction ?? 0.25,
    durationMs: cfg('crusader-divine-intervention').durationMs,
  },
  retribution: {
    damageMul: cfg('crusader-retribution').damage.atkMul,
    maxHpPct: cfg('crusader-retribution').extra.maxHpPct ?? 0.03,
    capAtkMul: cfg('crusader-retribution').extra.capAtkMul ?? 0.6,
    procIcdMs: cfg('crusader-retribution').extra.procIcdMs ?? 1000,
    mpRestore: cfg('crusader-retribution').extra.mpRestore ?? 3,
    mpIcdMs: cfg('crusader-retribution').extra.mpIcdMs ?? 3000,
  },
  incendiaryRound: {
    damageMul: cfg('gunner-incendiary-round').damage.atkMul,
    speed: cfg('gunner-incendiary-round').speed.projectileSpeed,
    burnDamage: cfg('gunner-incendiary-round').statusEffect.value,
    burnDurationMs: cfg('gunner-incendiary-round').durationMs,
  },
  backstepShot: {
    damageMul: cfg('gunner-backstep-shot').damage.atkMul,
    triggerRange: cfg('gunner-backstep-shot').trigger.triggerRange ?? 1.5,
    knockbackTiles: cfg('gunner-backstep-shot').extra.knockbackTiles ?? 0.5,
    retreatTiles: cfg('gunner-backstep-shot').extra.retreatTiles ?? 0.8,
  },
  steadyAim: {
    critChancePct: cfg('gunner-steady-aim').extra.critChancePct ?? 8,
    maxCritChancePct: cfg('gunner-steady-aim').extra.maxCritChancePct ?? 16,
    minRangeTiles: cfg('gunner-steady-aim').extra.minRangeTiles ?? 3,
  },
  bloodHarvest: {
    damageMul: cfg('reaper-blood-harvest').damage.atkMul || 1.25,
    maxHpPct: cfg('reaper-blood-harvest').damage.maxHpPct ?? 3,
    atkCapMul: cfg('reaper-blood-harvest').extra.atkCapMul ?? 0.5,
    reachBonus: cfg('reaper-blood-harvest').trigger.reachBonus ?? 0.3,
    minTargets: cfg('reaper-blood-harvest').trigger.minTargets ?? 2,
    healShare: cfg('reaper-blood-harvest').extra.healShare ?? 0.35,
  },
  crimsonEclipse: {
    damageMul: cfg('reaper-crimson-eclipse').damage.atkMul || 1.55,
    maxHpPct: cfg('reaper-crimson-eclipse').damage.maxHpPct ?? 4,
    atkCapMul: cfg('reaper-crimson-eclipse').extra.atkCapMul ?? 0.75,
    radiusTiles: cfg('reaper-crimson-eclipse').aoeRange || 2.0,
    minTargets: cfg('reaper-crimson-eclipse').trigger.minTargets ?? 2,
    awakeningCasts: cfg('reaper-crimson-eclipse').extra.awakeningCasts ?? 3,
    awakeningDurationMs: cfg('reaper-crimson-eclipse').extra.awakeningDurationMs ?? 5000,
    retributionIcdMs: cfg('reaper-crimson-eclipse').extra.retributionIcdMs ?? 4000,
  },
  executionersMark: {
    damageMul: cfg('reaper-executioners-mark').damage.atkMul || 1.35,
    maxHpPct: cfg('reaper-executioners-mark').damage.maxHpPct ?? 3,
    atkCapMul: cfg('reaper-executioners-mark').extra.atkCapMul ?? 0.6,
    executeDamageMul: cfg('reaper-executioners-mark').extra.executeAtkMul ?? 1.9,
    executeMaxHpPct: cfg('reaper-executioners-mark').extra.executeMaxHpPct ?? 4,
    executeAtkCapMul: cfg('reaper-executioners-mark').extra.executeAtkCapMul ?? 0.8,
    hpBelow: cfg('reaper-executioners-mark').trigger.hpBelow ?? 0.5,
  },
  grimMomentum: {
    spellLifestealPct: cfg('reaper-grim-momentum').extra.spellLifestealPct ?? 25,
    spellLifestealPerLevelPct: cfg('reaper-grim-momentum').extra.spellLifestealPerLevelPct ?? 1.25,
    grimDamagePerStackPct: cfg('reaper-grim-momentum').extra.grimDamagePerStackPct ?? 2,
    grimDamagePerLevelPct: cfg('reaper-grim-momentum').extra.grimDamagePerLevelPct ?? 0.25,
    grimLifestealPerStackPct: cfg('reaper-grim-momentum').extra.grimLifestealPerStackPct ?? 1,
    grimMaxStacks: cfg('reaper-grim-momentum').extra.grimMaxStacks ?? 5,
    grimDurationMs: cfg('reaper-grim-momentum').extra.grimDurationMs ?? 10000,
    bloodHarvestBonusPct: cfg('reaper-grim-momentum').extra.bloodHarvestBonusPct ?? 10,
    healCapPct: cfg('reaper-grim-momentum').extra.healCapPct ?? 6,
    ultimateHealCapPct: cfg('reaper-grim-momentum').extra.ultimateHealCapPct ?? 10,
  },
  skywardLeap: {
    damageMul: cfg('dragoon-skyward-leap').damage.atkMul,
    maxHpPct: cfg('dragoon-skyward-leap').extra.maxHpPct ?? 0.04,
    atkCapMul: cfg('dragoon-skyward-leap').extra.atkCapMul ?? 0.75,
    tauntMs: cfg('dragoon-skyward-leap').extra.tauntMs ?? 1500,
    drPct: cfg('dragoon-skyward-leap').extra.drPct ?? 25,
    drMs: cfg('dragoon-skyward-leap').extra.drMs ?? 3000,
    aoeRange: cfg('dragoon-skyward-leap').aoeRange || 2.0,
    leapRange: cfg('dragoon-skyward-leap').range ?? 3.5,
  },
  piercingSkewer: {
    damageMul: cfg('dragoon-piercing-skewer').damage.atkMul,
    lineReachTiles: cfg('dragoon-piercing-skewer').spread!.length,
    halfWidth: cfg('dragoon-piercing-skewer').aoeRange || 0.65,
  },
  dragonrendSweep: {
    damageMul: cfg('dragoon-dragonrend-sweep').damage.atkMul,
    maxHpPct: cfg('dragoon-dragonrend-sweep').extra.maxHpPct ?? 0.03,
    atkCapMul: cfg('dragoon-dragonrend-sweep').extra.atkCapMul ?? 0.5,
    weakenPct: cfg('dragoon-dragonrend-sweep').extra.weakenPct ?? 10,
    weakenMs: cfg('dragoon-dragonrend-sweep').extra.weakenMs ?? 4000,
    radiusTiles: cfg('dragoon-dragonrend-sweep').aoeRange || 2.0,
    minTargets: cfg('dragoon-dragonrend-sweep').trigger.minTargets ?? 2,
  },
  tailwindStride: {
    durationMs: cfg('dragoon-tailwind-stride').statusEffect.durationMs || 2000,
    speedPct: cfg('dragoon-tailwind-stride').statusEffect.value || 25,
    moveSpeedPct: cfg('dragoon-tailwind-stride').extra.moveSpeedPct ?? 10,
  },
  impale: {
    critBonusPct: cfg('dragoon-impale').damage.critDamageBonusPct || 35,
    minReachTiles: cfg('dragoon-impale').extra.minReachTiles ?? 1.4,
    maxReachTiles: cfg('dragoon-impale').extra.maxReachTiles ?? 1.8,
  },
  tripleSlash: {
    damageMul: cfg('samurai-triple-slash').damage.atkMul,
    radiusTiles: cfg('samurai-triple-slash').aoeRange || 1.8,
    minTargets: cfg('samurai-triple-slash').trigger.minTargets ?? 2,
  },
  deathMark: {
    damageMul: cfg('samurai-death-mark').damage.atkMul,
    bonusPct: cfg('samurai-death-mark').statusEffect.value || 20,
    allyBonusPct: cfg('samurai-death-mark').statusEffect.modifiers.allyBonusPct ?? 10,
    durationMs: cfg('samurai-death-mark').statusEffect.durationMs || 5000,
  },
  crimsonIaido: {
    damageMul: cfg('samurai-crimson-iaido').damage.atkMul,
    lineReachTiles: cfg('samurai-crimson-iaido').spread!.length,
    halfWidth: cfg('samurai-crimson-iaido').aoeRange || 0.75,
  },
  bladeRhythm: {
    durationMs: cfg('samurai-blade-rhythm').statusEffect.durationMs || 3000,
    speedPct: cfg('samurai-blade-rhythm').statusEffect.value || 20,
  },
  heartseeker: {
    critBonusPct: cfg('samurai-heartseeker').damage.critDamageBonusPct || 25,
    maxCritBonusPct: cfg('samurai-heartseeker').extra.maxCritDamageBonusPct ?? 35,
  },
  flaskToss: {
    base: cfg('alchemist-flask-toss').damage.base,
    atkMul: cfg('alchemist-flask-toss').damage.atkMul,
    matkMul: cfg('alchemist-flask-toss').damage.matkMul,
  },
  miasmaPool: {
    base: cfg('alchemist-miasma-pool').damage.base,
    matkMul: cfg('alchemist-miasma-pool').damage.matkMul,
    aoeRange: cfg('alchemist-miasma-pool').aoeRange || 1.5,
    durationMs: cfg('alchemist-miasma-pool').durationMs || 4000,
    poisonTickDamage: cfg('alchemist-miasma-pool').statusEffect.value || 3,
    poisonTickMs: cfg('alchemist-miasma-pool').statusEffect.tickMs || 1000,
    armorShredPct: cfg('alchemist-miasma-pool').extra.armorShredPct ?? 25,
  },
  tonicToss: {
    base: cfg('alchemist-tonic-toss').damage.base,
    matkMul: cfg('alchemist-tonic-toss').damage.matkMul,
    allyHpBelow: cfg('alchemist-tonic-toss').trigger.allyHpBelow ?? 0.75,
  },
  volatileFlask: {
    base: cfg('alchemist-volatile-flask').damage.base,
    matkMul: cfg('alchemist-volatile-flask').damage.matkMul,
    hits: cfg('alchemist-volatile-flask').multiHit.count,
    hitIntervalMs: cfg('alchemist-volatile-flask').multiHit.intervalMs || 100,
    armorBonusMul: cfg('alchemist-volatile-flask').extra.armorBonusMul ?? 0.5,
  },
  volatileBrew: {
    base: cfg('alchemist-volatile-brew').damage.base,
    matkMul: cfg('alchemist-volatile-brew').damage.matkMul,
    aoeRange: cfg('alchemist-volatile-brew').aoeRange || 1.6,
  },
  alchemicalHaste: {
    everySkillCasts: cfg('alchemist-alchemical-haste').extra.everySkillCasts ?? 3,
    speedPct: cfg('alchemist-alchemical-haste').statusEffect.value || 25,
    durationMs: cfg('alchemist-alchemical-haste').statusEffect.durationMs || 4000,
  },
  fencer: (() => {
    const lunge = cfg('fencer-piercing-lunge');
    const riposte = cfg('fencer-riposte');
    const guard = cfg('fencer-en-garde').statusEffect;
    const precision = cfg('fencer-duelists-precision').statusEffect;
    const parry = cfg('fencer-masterful-parry').statusEffect;
    const exploit = cfg('fencer-exploit-weakness').statusEffect;
    return {
      lunge: {
        damageMul: lunge.damage.atkMul, range: lunge.range ?? 3.5, dashTiles: lunge.extra.dashTiles,
        killRefundPct: lunge.extra.killRefundPct, refundLockoutMs: lunge.extra.refundLockoutMs,
      },
      riposte: {
        damageMul: riposte.damage.atkMul, reductionPct: riposte.statusEffect.value, bossPct: riposte.extra.bossPct,
        maxPct: riposte.extra.maxPct, triggerWindowMs: riposte.extra.triggerWindowMs,
        missRefundPct: riposte.extra.missRefundPct, reachBonus: riposte.extra.counterReachBonus,
      },
      enGarde: {
        durationMs: guard.durationMs, speedPct: guard.value, maxSpeedPct: guard.modifiers.maxAttackSpeedPct,
        critPct: guard.modifiers.critChancePct, maxCritPct: guard.modifiers.maxCritChancePct,
        damagePct: guard.modifiers.physicalDamagePct,
      },
      precision: {
        critPct: precision.value, maxCritPct: precision.modifiers.maxCritChancePct,
        exposedCritDamagePct: precision.modifiers.exposedCritDamagePct,
        maxExposedCritDamagePct: precision.modifiers.maxExposedCritDamagePct,
      },
      parry: { reductionPct: parry.value, maxPct: parry.modifiers.maxPct, internalCooldownMs: parry.modifiers.internalCooldownMs },
      exposed: {
        maxHpPct: exploit.modifiers.maxHpPct, maxMaxHpPct: exploit.modifiers.maxMaxHpPct,
        atkCapMul: exploit.modifiers.atkCapMul, maxAtkCapMul: exploit.modifiers.maxAtkCapMul,
        durationMs: exploit.durationMs,
        hitsPerTrigger: exploit.modifiers.hitsPerTrigger,
      },
    };
  })(),
  /** An enemy attack counts as heavy if a boss swings or one hit would take 25% of max HP. */
  heavyHitShare: 0.25,
} as const;

/**
 * Hard ceilings for effects that reach other troops or stack across a party. Skill levels scale
 * magnitudes by +15% per level, so without these a Level 10 support skill would multiply a whole
 * 5-troop party. See docs/SKILL_BALANCE.md.
 */
export const SKILL_CAPS = {
  totalDrPct: 75,
  shieldMaxHpPct: 30,
  ccImmunityMs: CC_IMMUNITY_MS,
  /** Highest damage-taken mark on one enemy (Appraise, Heavy Overhead, Marked Prey, Death Mark). */
  weaknessPct: 30,
  /** Highest outgoing-damage cut on one enemy (Discord, Resonant Chord, Lullaby, Bribe, Lantern Flare). */
  discordPct: 30,
  /** Battle Song's party attack and cast speed. */
  partyHastePct: 30,
  /** All skill haste on one troop added together (Battle Song, Blade Rhythm, Alchemical Haste, Quickstep). */
  skillHastePct: 50,
  /** Extra crit damage from Impale or Heartseeker. */
  critDamageBonusPct: 50,
  /** Per-roll freeze chance from skills (Storm Rain). */
  freezeChancePct: 40,
  /** Crusader Enrage Call damage reduction. */
  tauntDr: 0.4,
  /** Cooldown refunded by one Grim Momentum crit. */
  grimMomentumMs: 1000,
  /** Cooldown trimmed by one Quick Reload trigger. */
  quickReloadMs: 1500,
} as const;

export const UNDEAD: ReadonlySet<MonsterKind> = new Set(['skeleton', 'zombie']);

export const skillCooldownMs = (id: string) => SKILL_BY_ID[id]?.cooldownMs ?? 0;

/** Power multiplier from a saved skill level (1.0 at level 1). */
export function skillPower(levels: Readonly<Record<string, number>> | undefined, id: string): number {
  return skillPowerPct(levels?.[id] ?? 1, id) / 100;
}

/** Base cast duration (ms) at 0 DEX/cast-speed for skills that channel before release. */
export function skillBaseCastMs(skillId: string | null, level = 1): number {
  if (!skillId) return 0;
  const speed = SKILL_COMBAT_BY_ID[skillId]?.speed;
  if (!speed || speed.baseCastMs <= 0) return 0;
  const lvl = Math.max(1, level);
  return speed.baseCastMs + (lvl - 1) * speed.castMsPerLevel;
}

/** Effective cast duration (ms) after deducting the caster's cast speed percentage. */
export function skillCastMs(skillId: string | null, level: number, castSpeedPct: number): number {
  const base = skillBaseCastMs(skillId, level);
  if (base <= 0 || (skillId && SKILL_COMBAT_BY_ID[skillId]?.speed.fixedCastTime)) return base;
  const eff = effectiveCastMs(base, castSpeedPct);
  const minCastMs = skillId ? (SKILL_COMBAT_BY_ID[skillId]?.extra.minCastMs ?? 0) : 0;
  return minCastMs > 0 ? Math.max(minCastMs, eff) : eff;
}

const fencerLerp = (min: number, max: number, level: number) =>
  min + (max - min) * Math.max(0, Math.min(9, Math.floor(level) - 1)) / 9;

/** Exploit Weakness Lv.1–10 linear scaling for Exposed bonus physical damage and ATK cap. */
export function fencerExploitWeaknessScaling(level: number): { maxHpPct: number; atkCapMul: number } {
  const e = SKILL_TUNING.fencer.exposed;
  return {
    maxHpPct: fencerLerp(e.maxHpPct, e.maxMaxHpPct, level),
    atkCapMul: fencerLerp(e.atkCapMul, e.maxAtkCapMul, level),
  };
}

/** Duelist's Precision Lv.1–10 linear bonus critical damage (pp) against Exposed targets. */
export function fencerPrecisionCritDamagePct(level: number): number {
  const p = SKILL_TUNING.fencer.precision;
  return fencerLerp(p.exposedCritDamagePct, p.maxExposedCritDamagePct, level);
}

/** Masterful Parry Lv.1–10 linear damage reduction (%). */
export function fencerParryReductionPct(level: number): number {
  const p = SKILL_TUNING.fencer.parry;
  return fencerLerp(p.reductionPct, p.maxPct, level);
}

/** Grim Momentum Lv.1–5 scaling for Grim debuff damage amplification and spell lifesteal. */
export function grimMomentumScaling(level: number): {
  damagePerStack: number;
  baseLifesteal: number;
  lifestealPerStack: number;
  bloodHarvestBonus: number;
  maxStacks: number;
  durationMs: number;
} {
  const g = SKILL_TUNING.grimMomentum;
  const lv = Math.max(1, Math.min(5, Math.floor(level)));
  return {
    damagePerStack: (g.grimDamagePerStackPct + (lv - 1) * g.grimDamagePerLevelPct) / 100,
    baseLifesteal: (g.spellLifestealPct + (lv - 1) * g.spellLifestealPerLevelPct) / 100,
    lifestealPerStack: g.grimLifestealPerStackPct / 100,
    bloodHarvestBonus: g.bloodHarvestBonusPct / 100,
    maxStacks: g.grimMaxStacks,
    durationMs: g.grimDurationMs,
  };
}

const CRIMSON_AWAKENING_PCT = [30, 35, 40, 45, 50] as const;
const BLOOD_RETRIBUTION_PCT = [15, 17, 20, 22, 25] as const;

/** Crimson Eclipse Lv.1–5 built-in passive scaling for Crimson Awakening and Blood Retribution. */
export function crimsonEclipseScaling(level: number): {
  awakeningDamagePct: number;
  retributionChancePct: number;
  awakeningCasts: number;
  awakeningDurationMs: number;
  retributionIcdMs: number;
} {
  const c = SKILL_TUNING.crimsonEclipse;
  const idx = Math.max(0, Math.min(4, Math.floor(level) - 1));
  return {
    awakeningDamagePct: CRIMSON_AWAKENING_PCT[idx],
    retributionChancePct: BLOOD_RETRIBUTION_PCT[idx],
    awakeningCasts: c.awakeningCasts,
    awakeningDurationMs: c.awakeningDurationMs,
    retributionIcdMs: c.retributionIcdMs,
  };
}

/** Samurai Heartseeker Lv.1–10 linear bonus critical damage (+25 pp to +35 pp). */
export function samuraiHeartseekerCritDamagePct(level: number): number {
  const h = SKILL_TUNING.heartseeker;
  return fencerLerp(h.critBonusPct, h.maxCritBonusPct, level);
}

/** Priest Devotion MP restored per successful healing cast: 2 + floor((level - 1) / 2). */
export function priestDevotionMp(level: number): number {
  const lv = Math.max(1, Math.min(10, Math.floor(level)));
  return SKILL_TUNING.devotion.mpRestore + Math.floor((lv - 1) / 2);
}

/** Wizard Arcane Conduit MP restored per 4 regular active spell casts (6 at Lv.1 -> 12 at Lv.10). */
export function wizardArcaneConduitMp(level: number): number {
  const t = SKILL_TUNING.arcaneConduit;
  return Math.round(fencerLerp(t.mpRestore, t.maxMpRestore, level));
}
