import { attackSpeedMultiplier } from './characters';
// Troop roles and derived combat stats. Attributes come from troop progression; each
// troop's role decides which attributes it benefits from (COMBAT_AND_UI.md).
import { POTION_BY_ID } from './alchemy';
import { CHARACTERS, type CharacterId, type CombatStats, type Role } from './characters';
import { BARD_ANIM, CASTER_KITS } from './class';
import { MERCHANT_ANIM } from './class';
import { ROGUE_ANIM } from './class';
import { ALCHEMIST_ANIM, BRAWLER_ANIM, CRUSADER_ANIM, DRAGOON_ANIM, FENCER_ANIM, GUNNER_ANIM, NINJA_ANIM, REAPER_ANIM, SAMURAI_ANIM } from './class';
import { clipLengthMs, impactTimeMs } from './clips';
import { WARDEN_ANIM } from './class';
import { LANTERN_CLASSES, LANTERN_KITS } from './class/lanternhood';
import { AEGIS_SAGE_ANIM } from './class/aegisSage';
import { ARCHER_ANIM } from './class/archer';
import {
  CRIT_DEFENSE_CAP_PCT,
  DEFENSE_PENETRATION_CAP_PCT,
  EQUIP_SLOTS,
  HEALING_POWER_CAP_PCT,
  effectiveItemStats,
  getEquipmentDef,
  type EquipSlot,
  type EquipStats,
} from './equipment';
import { ELEMENTS, EQUIPMENT_ELEMENT_RESISTANCE_CAP_PCT } from './elements';
import { applyEnchantStats } from './enchanting';
import { applyMonsterAlbumStats } from './monsterAlbum';
import { applyMonsterCodexStats } from './monsterCodex';
import { baseHpAtLevel, baseMpAtLevel } from './hpMpTable';
import { ATTRIBUTES, type Attribute, type Progression } from './progression';
import { REFLECT_DAMAGE_CAP_PCT, resolveEquipItemId, resolveEquipOptions, type EquipInstance } from './randomOptions';

export type { Role } from './characters';

export interface TroopDef {
  id: string;
  name: string;
  role: Role;
  base: CombatStats;
  /** Unscaled basic attack clip length (windup, impact, follow-through). */
  attackClipMs: number;
  /** Unscaled time from clip start to the impact or spell-release frame. */
  windupMs?: number;
  /** True for roster examples that only exist in the Status preview. */
  previewOnly?: boolean;
}

/** Provisional per-point bonuses. */
export const PER_POINT = {
  str: 1, // melee damage (+0.5 for ranged/mage)
  agi: 1, // Flee
  aspdPerAgi: 0.5, // % Attack Speed per AGI
  vit: 2, // flat max HP (+1% base table HP)
  hpPctPerVit: 1, // % of base table HP per VIT
  dex: 1, // ranged damage and +1 Hit
  int: 1, // MATK (+1% base table MP, +2 flat MP, +0.5 MP/s regen)
  defPerVit: 0.5,
  mdefPerInt: 0.5,
  mpPerInt: 2,
  mpPctPerInt: 1, // % of base table MP per INT
  mpRegenPerInt: 0.5,
} as const;

export const CAST_SPEED_CAP_PCT = 100;
export const DEX_CAST_SPEED_CAP_PCT = 40;
export const EQUIPMENT_CAST_SPEED_CAP_PCT = 60;
export const CAST_SPEED_PER_DEX = 0.5;

export const ATTRIBUTE_INFO: Record<Attribute, { short: string; name: string; effect: string }> = {
  str: { short: 'STR', name: 'Strength', effect: 'Physical damage (+1 melee, +0.5 other)' },
  agi: { short: 'AGI', name: 'Agility', effect: '+1 Flee · +0.5% ASPD per point' },
  vit: { short: 'VIT', name: 'Vitality', effect: '+1% & +2 Max HP · DEF' },
  dex: { short: 'DEX', name: 'Dexterity', effect: '+1 Hit · +0.5% Cast Speed per DEX (40% cap) · Ranged dmg' },
  int: { short: 'INT', name: 'Intelligence', effect: 'Magic attack · MDEF · +1% & +2 Max MP · MP regen' },
  luk: { short: 'LUK', name: 'Luck', effect: 'Critical chance at milestones' },
};

const ATTRIBUTE_MILESTONES = {
  str: { every: 5, gain: 10, unit: 'ATK' },
  strOther: { every: 5, gain: 5, unit: 'ATK' },
  vit: { every: 10, gain: 2, unit: '% Max HP' },
  int: { every: 5, gain: 10, unit: 'MATK' },
  dexRanged: { every: 5, gain: 10, unit: 'ATK' },
  agi: { every: 10, gain: 1.5, unit: '% ASPD' },
  luk: { every: 10, gain: 3, unit: '% Crit Chance' },
} as const;

export function attributeMilestone(attribute: Attribute, role: Role) {
  if (attribute === 'str') return role === 'melee' ? ATTRIBUTE_MILESTONES.str : ATTRIBUTE_MILESTONES.strOther;
  if (attribute === 'dex') {
    if (role === 'ranged') return ATTRIBUTE_MILESTONES.dexRanged;
    return undefined;
  }
  return ATTRIBUTE_MILESTONES[attribute];
}

function attributeMilestoneBonus(attribute: Attribute, points: number, role: Role): number {
  const milestone = attributeMilestone(attribute, role);
  return milestone ? Math.floor(points / milestone.every) * milestone.gain : 0;
}

export const WARDEN_TROOP: TroopDef = {
  ...CHARACTERS.warden,
  attackClipMs: clipLengthMs(WARDEN_ANIM.clips.attack),
  windupMs: impactTimeMs(WARDEN_ANIM.clips.attack),
};

const casterTroop = (id: 'wizard' | 'priest'): TroopDef => ({
  ...CHARACTERS[id],
  attackClipMs: clipLengthMs(CASTER_KITS[id].anim.clips.attack),
  windupMs: impactTimeMs(CASTER_KITS[id].anim.clips.attack),
});
export const WIZARD_TROOP: TroopDef = casterTroop('wizard');
export const PRIEST_TROOP: TroopDef = casterTroop('priest');
export const BARD_TROOP: TroopDef = {
  ...CHARACTERS.bard,
  attackClipMs: clipLengthMs(BARD_ANIM.clips.attack),
  windupMs: impactTimeMs(BARD_ANIM.clips.attack),
};
export const MERCHANT_TROOP: TroopDef = {
  ...CHARACTERS.merchant,
  attackClipMs: clipLengthMs(MERCHANT_ANIM.clips.attack),
  windupMs: impactTimeMs(MERCHANT_ANIM.clips.attack),
};
export const ROGUE_TROOP: TroopDef = {
  ...CHARACTERS.rogue,
  attackClipMs: clipLengthMs(ROGUE_ANIM.clips.attack),
  windupMs: impactTimeMs(ROGUE_ANIM.clips.attack),
};
export const NINJA_TROOP: TroopDef = {
  ...CHARACTERS.ninja,
  attackClipMs: clipLengthMs(NINJA_ANIM.clips.attack),
  windupMs: impactTimeMs(NINJA_ANIM.clips.attack),
};
export const BRAWLER_TROOP: TroopDef = {
  ...CHARACTERS.brawler,
  attackClipMs: clipLengthMs(BRAWLER_ANIM.clips.attack),
  windupMs: impactTimeMs(BRAWLER_ANIM.clips.attack),
};
export const CRUSADER_TROOP: TroopDef = {
  ...CHARACTERS.crusader,
  attackClipMs: clipLengthMs(CRUSADER_ANIM.clips.attack),
  windupMs: impactTimeMs(CRUSADER_ANIM.clips.attack),
};
export const GUNNER_TROOP: TroopDef = {
  ...CHARACTERS.gunner,
  attackClipMs: clipLengthMs(GUNNER_ANIM.clips.attack),
  windupMs: impactTimeMs(GUNNER_ANIM.clips.attack),
};

export const REAPER_TROOP: TroopDef = {
  ...CHARACTERS.reaper,
  attackClipMs: clipLengthMs(REAPER_ANIM.clips.attack),
  windupMs: impactTimeMs(REAPER_ANIM.clips.attack),
};

export const DRAGOON_TROOP: TroopDef = {
  ...CHARACTERS.dragoon,
  attackClipMs: clipLengthMs(DRAGOON_ANIM.clips.attack),
  windupMs: impactTimeMs(DRAGOON_ANIM.clips.attack),
};

export const SAMURAI_TROOP: TroopDef = {
  ...CHARACTERS.samurai,
  attackClipMs: clipLengthMs(SAMURAI_ANIM.clips.attack),
  windupMs: impactTimeMs(SAMURAI_ANIM.clips.attack),
};

export const AEGIS_SAGE_TROOP: TroopDef = {
  ...CHARACTERS['aegis-sage'],
  attackClipMs: clipLengthMs(AEGIS_SAGE_ANIM.clips.attack),
  windupMs: impactTimeMs(AEGIS_SAGE_ANIM.clips.attack),
};

export const ALCHEMIST_TROOP: TroopDef = {
  ...CHARACTERS.alchemist,
  attackClipMs: clipLengthMs(ALCHEMIST_ANIM.clips.attack),
  windupMs: impactTimeMs(ALCHEMIST_ANIM.clips.attack),
};

/** Troops that fight in gameplay runs, in party order. */
export const PARTY: TroopDef[] = [
  WARDEN_TROOP, WIZARD_TROOP, PRIEST_TROOP, BARD_TROOP, MERCHANT_TROOP, ROGUE_TROOP,
  NINJA_TROOP, BRAWLER_TROOP, CRUSADER_TROOP, GUNNER_TROOP, REAPER_TROOP, DRAGOON_TROOP, SAMURAI_TROOP, ALCHEMIST_TROOP,
];

export const ARCHER_TROOP: TroopDef = {
  ...CHARACTERS.archer,
  attackClipMs: clipLengthMs(ARCHER_ANIM.clips.attack),
  windupMs: impactTimeMs(ARCHER_ANIM.clips.attack),
};

export const FENCER_TROOP: TroopDef = {
  ...CHARACTERS.fencer,
  attackClipMs: clipLengthMs(FENCER_ANIM.clips.attack),
  windupMs: impactTimeMs(FENCER_ANIM.clips.attack),
};

export const LANTERN_TROOPS: TroopDef[] = LANTERN_CLASSES.map(id => ({
  ...CHARACTERS[id], attackClipMs: clipLengthMs(LANTERN_KITS[id].anim.clips.attack),
  windupMs: impactTimeMs(LANTERN_KITS[id].anim.clips.attack),
}));
export const ROSTER: TroopDef[] = [...PARTY, ARCHER_TROOP, AEGIS_SAGE_TROOP, FENCER_TROOP, ...LANTERN_TROOPS];

export const RECRUIT_KIT: Readonly<Record<string, string>> = {
  vanguard: 'warden', pyromancer: 'wizard', cleric: 'priest',
};

export function recruitStats(id: string, base: CombatStats): CombatStats {
  if (id === 'vanguard') return { ...base, maxHp: base.maxHp + 2, damage: base.damage + 1 };
  return { ...base, magicAttack: base.magicAttack + 1 };
}

const LEVEL_GROWTH: Record<Role, {
  damage: number;
  magicAttack: number;
  def: number;
  attackSpeedPct: number;
  castSpeedPct: number;
}> = {
  melee: { damage: 1.2, magicAttack: 0, def: 0.3, attackSpeedPct: 1, castSpeedPct: 0 },
  mage: { damage: 0, magicAttack: 1.2, def: 0.2, attackSpeedPct: 0.5, castSpeedPct: 1 },
  ranged: { damage: 1.2, magicAttack: 0, def: 0.25, attackSpeedPct: 1, castSpeedPct: 0 },
};

const LAST_ACCELERATED_LEVEL = 30;
const OFFENSE_GROWTH_RATE = 0.0075;

/** Level at which per-level class bonus attributes cap (RO Job Bonus style). */
export const LEVEL_BONUS_CAP_LEVEL = 50;

/**
 * Per-level class bonus attribute growth rates (every class sums to exactly 1.5 / level).
 * Accumulated as `floor(rate * (min(level, LEVEL_BONUS_CAP_LEVEL) - 1))`.
 */
export const CLASS_STAT_BONUS_PER_LEVEL: Readonly<Record<CharacterId, Readonly<Record<Attribute, number>>>> = {
  warden: { str: 0.6, agi: 0.1, vit: 0.6, dex: 0.2, int: 0, luk: 0 },
  crusader: { str: 0.4, agi: 0, vit: 0.8, dex: 0.1, int: 0.2, luk: 0 },
  dragoon: { str: 0.7, agi: 0.1, vit: 0.5, dex: 0.2, int: 0, luk: 0 },
  merchant: { str: 0.6, agi: 0, vit: 0.3, dex: 0.4, int: 0, luk: 0.2 },
  reaper: { str: 0.4, agi: 0, vit: 0.5, dex: 0.2, int: 0, luk: 0.4 },
  rogue: { str: 0.3, agi: 0.5, vit: 0, dex: 0.2, int: 0, luk: 0.5 },
  brawler: { str: 0.6, agi: 0.5, vit: 0.3, dex: 0.1, int: 0, luk: 0 },
  samurai: { str: 0.6, agi: 0.2, vit: 0, dex: 0.2, int: 0, luk: 0.5 },
  fencer: { str: 0.4, agi: 0.5, vit: 0, dex: 0.2, int: 0, luk: 0.4 },
  archer: { str: 0.1, agi: 0.3, vit: 0, dex: 0.7, int: 0, luk: 0.4 },
  gunner: { str: 0, agi: 0.3, vit: 0.1, dex: 0.7, int: 0, luk: 0.4 },
  ninja: { str: 0, agi: 0.5, vit: 0, dex: 0.5, int: 0.1, luk: 0.4 },
  wizard: { str: 0, agi: 0, vit: 0.1, dex: 0.5, int: 0.8, luk: 0.1 },
  cryomancer: { str: 0, agi: 0, vit: 0.1, dex: 0.5, int: 0.7, luk: 0.2 },
  necromancer: { str: 0, agi: 0, vit: 0.3, dex: 0.4, int: 0.7, luk: 0.1 },
  priest: { str: 0, agi: 0, vit: 0.4, dex: 0.4, int: 0.6, luk: 0.1 },
  druid: { str: 0, agi: 0, vit: 0.5, dex: 0.3, int: 0.6, luk: 0.1 },
  bard: { str: 0, agi: 0.2, vit: 0, dex: 0.5, int: 0.6, luk: 0.2 },
  alchemist: { str: 0, agi: 0, vit: 0.2, dex: 0.5, int: 0.6, luk: 0.2 },
  'aegis-sage': { str: 0, agi: 0, vit: 0.4, dex: 0.4, int: 0.6, luk: 0.1 },
};

/** Whole-number class bonus attributes granted by `level` (0 at Lv 1, capped at Lv 50). */
export function classLevelBonusAttributes(troopId: string, level: number): Record<Attribute, number> {
  const kitId = (RECRUIT_KIT[troopId] ?? troopId) as CharacterId;
  const rates = CLASS_STAT_BONUS_PER_LEVEL[kitId];
  const steps = Math.max(0, Math.min(Math.floor(level), LEVEL_BONUS_CAP_LEVEL) - 1);
  const out: Record<Attribute, number> = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };
  if (!rates || steps <= 0) return out;
  for (const attr of ATTRIBUTES) {
    out[attr] = Math.floor(rates[attr] * steps + 1e-9);
  }
  return out;
}

/** Bonus attributes contributed by equipped gear (base + temper + rolled random options). */
export function equipmentBonusAttributes(
  equipped?: Partial<Record<EquipSlot, string>>,
  customEquipStats?: Readonly<Record<string, EquipStats>>,
  itemTemper?: Readonly<Record<string, number>>,
  equipInstances?: Readonly<Record<string, EquipInstance>>,
): Record<Attribute, number> {
  const sums: Record<Attribute, number> = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };
  if (!equipped) return sums;
  for (const slot of EQUIP_SLOTS) {
    const equipRef = equipped[slot];
    if (!equipRef) continue;
    const baseItemId = resolveEquipItemId(equipRef, equipInstances);
    const item = getEquipmentDef(baseItemId);
    if (!item) continue;
    const es = effectiveItemStats(item, customEquipStats);
    const temperMult = 1 + Math.max(0, Math.min(5, itemTemper?.[baseItemId] ?? 0)) * 0.1;
    for (const attr of ATTRIBUTES) {
      const val = es[attr];
      if (val) sums[attr] += val * temperMult;
    }
    for (const opt of resolveEquipOptions(equipRef, equipInstances)) {
      if ((ATTRIBUTES as readonly string[]).includes(opt.stat)) {
        sums[opt.stat as Attribute] += opt.value;
      }
    }
  }
  for (const attr of ATTRIBUTES) {
    sums[attr] = Math.floor(sums[attr] + 1e-9);
  }
  return sums;
}

export interface EffectiveAttributes {
  base: Record<Attribute, number>;
  item: Record<Attribute, number>;
  levelBonus: Record<Attribute, number>;
  total: Record<Attribute, number>;
}

/** Break down a troop's attributes into invested Base + Item Bonus + Class Level Bonus = Total. */
export function effectiveAttributes(
  troopId: string,
  baseAttrs: Record<Attribute, number>,
  level: number = 1,
  equipped?: Partial<Record<EquipSlot, string>>,
  customEquipStats?: Readonly<Record<string, EquipStats>>,
  itemTemper?: Readonly<Record<string, number>>,
  equipInstances?: Readonly<Record<string, EquipInstance>>,
): EffectiveAttributes {
  const base: Record<Attribute, number> = { ...baseAttrs };
  const item = equipmentBonusAttributes(equipped, customEquipStats, itemTemper, equipInstances);
  const levelBonus = classLevelBonusAttributes(troopId, level);
  const total: Record<Attribute, number> = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };
  for (const attr of ATTRIBUTES) {
    total[attr] = base[attr] + item[attr] + levelBonus[attr];
  }
  return { base, item, levelBonus, total };
}

function compoundLevelGains(levelUps: number, rate: number): number {
  if (levelUps <= 1) return levelUps;
  const acceleratingGains = Math.min(levelUps, LAST_ACCELERATED_LEVEL - 1);
  // Level 2 earns the original gain. After level 30, repeat level 30's gain.
  const multiplier = 1 + rate;
  const total = (multiplier ** acceleratingGains - 1) / rate;
  const lastGain = multiplier ** (LAST_ACCELERATED_LEVEL - 2);
  return total + (levelUps - acceleratingGains) * lastGain;
}

/** Combine base stats with troop attributes, level growth, and optional equipped gear. */
export function deriveStats(
  troop: TroopDef,
  attrs: Record<Attribute, number>,
  equipped?: Partial<Record<EquipSlot, string>>,
  customEquipStats?: Readonly<Record<string, EquipStats>>,
  itemTemper?: Readonly<Record<string, number>>,
  bonuses?: Partial<Pick<Progression, 'activeElixir' | 'activeTonic' | 'weaponEnchants' | 'monsterAlbum' | 'monsterCodex' | 'equipInstances'>>,
  level: number = 1,
): CombatStats {
  const b = troop.base;
  const { role } = troop;
  const lvls = Math.max(0, Math.floor(level) - 1);
  const growth = LEVEL_GROWTH[role];
  const offenseLevels = compoundLevelGains(lvls, OFFENSE_GROWTH_RATE);
  const eff = effectiveAttributes(
    troop.id,
    attrs,
    level,
    equipped,
    customEquipStats,
    itemTemper,
    bonuses?.equipInstances,
  );
  const totalAttrs = eff.total;
  const milestone = (attribute: Attribute) => attributeMilestoneBonus(attribute, totalAttrs[attribute], role);
  const strMul = role === 'melee' ? 1 : 0.5;
  let damage = b.damage + offenseLevels * growth.damage + totalAttrs.str * PER_POINT.str * strMul + milestone('str');
  if (role === 'ranged') damage += totalAttrs.dex * PER_POINT.dex + milestone('dex');
  const tableHp = baseHpAtLevel(troop.id, level, b.maxHp);
  const tableMp = baseMpAtLevel(troop.id, level, b.maxMp ?? 35);
  const vitHpPct = totalAttrs.vit * PER_POINT.hpPctPerVit + milestone('vit');
  const intMpPct = totalAttrs.int * PER_POINT.mpPctPerInt;

  let stats: CombatStats = {
    ...b,
    troopLevel: level,
    maxHp: tableHp * (1 + vitHpPct / 100) + totalAttrs.vit * PER_POINT.vit,
    damage,
    attackSpeedPct: b.attackSpeedPct + lvls * growth.attackSpeedPct + totalAttrs.agi * PER_POINT.aspdPerAgi + milestone('agi'),
    critChancePct: b.critChancePct + milestone('luk'),
    critDamagePct: b.critDamagePct,
    attributes: { ...totalAttrs },
    magicAttack: b.magicAttack + offenseLevels * growth.magicAttack + totalAttrs.int * PER_POINT.int + milestone('int'),
    castSpeedPct: b.castSpeedPct + lvls * growth.castSpeedPct,
    def: (b.def ?? 0) + lvls * growth.def + totalAttrs.vit * PER_POINT.defPerVit,
    mdef: (b.mdef ?? 0) + totalAttrs.int * PER_POINT.mdefPerInt,
    maxMp: tableMp * (1 + intMpPct / 100) + totalAttrs.int * PER_POINT.mpPerInt,
    mpRegenPerSec: (b.mpRegenPerSec ?? 2.5) + totalAttrs.int * PER_POINT.mpRegenPerInt,
    hit: (b.hit ?? 10) + totalAttrs.dex * PER_POINT.dex,
    flee: (b.flee ?? 6) + totalAttrs.agi * PER_POINT.agi,
  };

  let gearMaxHpPct = 0;
  let gearMatkPct = 0;
  let gearCastSpeedPct = 0;
  if (equipped) {
    for (const slot of EQUIP_SLOTS) {
      const equipRef = equipped[slot];
      if (!equipRef) continue;
      const baseItemId = resolveEquipItemId(equipRef, bonuses?.equipInstances);
      const item = getEquipmentDef(baseItemId);
      if (!item) continue;
      const es = effectiveItemStats(item, customEquipStats);
      const temperMult = 1 + Math.max(0, Math.min(5, itemTemper?.[baseItemId] ?? 0)) * 0.1;
      if (es.maxHp) stats.maxHp += es.maxHp * temperMult;
      if (es.damage) stats.damage += es.damage * temperMult;
      if (es.magicAttack) stats.magicAttack += es.magicAttack * temperMult;
      if (es.armorFlat) stats.def = (stats.def ?? 0) + es.armorFlat * temperMult;
      if (es.attackSpeedPct) stats.attackSpeedPct += es.attackSpeedPct * temperMult;
      if (es.castSpeedPct) gearCastSpeedPct += es.castSpeedPct * temperMult;
      if (es.critChancePct) stats.critChancePct += es.critChancePct * temperMult;
      if (es.critDamagePct) stats.critDamagePct += es.critDamagePct * temperMult;
      if (es.moveSpeed) stats.moveSpeed += es.moveSpeed;
      if (es.range) stats.range += es.range;
      if (es.recoveryMs) stats.recoveryMs += es.recoveryMs;
      gearMaxHpPct += Math.max(0, es.maxHpPct ?? 0);
      gearMatkPct += Math.max(0, es.magicAttackPct ?? 0);
      if (es.critDefensePct) stats.critDefensePct = (stats.critDefensePct ?? 0) + Math.max(0, es.critDefensePct);
      if (es.healingPowerPct) stats.healingPowerPct = (stats.healingPowerPct ?? 0) + Math.max(0, es.healingPowerPct);
      if (es.damageVsBossPct) stats.damageVsBossPct = (stats.damageVsBossPct ?? 0) + Math.max(0, es.damageVsBossPct);
      if (es.rangedDamagePct) stats.rangedDamagePct = (stats.rangedDamagePct ?? 0) + Math.max(0, es.rangedDamagePct);
      if (es.defensePenetrationPct) {
        stats.defensePenetrationPct = (stats.defensePenetrationPct ?? 0) + Math.max(0, es.defensePenetrationPct);
      }
      if (es.afterSkillDelayReductionPct) {
        stats.afterSkillDelayReductionPct = (stats.afterSkillDelayReductionPct ?? 0) + es.afterSkillDelayReductionPct;
      }
      if (item.elementResistancePct) {
        const resistance = stats.elementResistancePct;
        stats.elementResistancePct = { ...resistance };
        for (const element of ELEMENTS) {
          const amount = item.elementResistancePct[element];
          if (amount) {
            stats.elementResistancePct[element] = Math.min(EQUIPMENT_ELEMENT_RESISTANCE_CAP_PCT,
              (resistance?.[element] ?? 0) + amount);
          }
        }
      }
      if (item.damageBySkillPct) {
        const damageBySkill = { ...stats.damageBySkillPct };
        for (const [skillId, amount] of Object.entries(item.damageBySkillPct)) {
          if (amount) damageBySkill[skillId] = (damageBySkill[skillId] ?? 0) + amount;
        }
        stats.damageBySkillPct = damageBySkill;
      }
      for (const key of ['damageVsElementPct', 'damageOfElementPct'] as const) {
        const fromItem = item[key];
        if (!fromItem) continue;
        const totals = { ...stats[key] };
        for (const element of ELEMENTS) {
          const amount = fromItem[element];
          if (amount) totals[element] = (totals[element] ?? 0) + amount;
        }
        stats[key] = totals;
      }

      // Rolled random options add cleanly on top of base + tempered stats.
      for (const opt of resolveEquipOptions(equipRef, bonuses?.equipInstances)) {
        switch (opt.stat) {
          case 'damage': stats.damage += opt.value; break;
          case 'magicAttack': stats.magicAttack += opt.value; break;
          case 'maxHp': stats.maxHp += opt.value; break;
          case 'maxHpPct': gearMaxHpPct += opt.value; break;
          case 'armorFlat': stats.def = (stats.def ?? 0) + opt.value; break;
          case 'mdef': stats.mdef = (stats.mdef ?? 0) + opt.value; break;
          case 'critChancePct': stats.critChancePct += opt.value; break;
          case 'critDamagePct': stats.critDamagePct += opt.value; break;
          case 'attackSpeedPct': stats.attackSpeedPct += opt.value; break;
          case 'castSpeedPct': gearCastSpeedPct += opt.value; break;
          case 'moveSpeed': stats.moveSpeed += opt.value; break;
          case 'flee': stats.flee = (stats.flee ?? 0) + opt.value; break;
          case 'hit': stats.hit = (stats.hit ?? 0) + opt.value; break;
          case 'range': stats.range += opt.value; break;
          case 'maxMp': stats.maxMp = (stats.maxMp ?? 0) + opt.value; break;
          case 'rangedDamagePct': stats.rangedDamagePct = (stats.rangedDamagePct ?? 0) + opt.value; break;
          case 'skillDamagePct': stats.skillDamagePct = (stats.skillDamagePct ?? 0) + opt.value; break;
          case 'reflectDamagePct':
            stats.reflectDamagePct = Math.min(REFLECT_DAMAGE_CAP_PCT, (stats.reflectDamagePct ?? 0) + opt.value);
            break;
        }
      }

      if (item.element && slot === 'armor') stats.element = item.element;
      if (item.element && (slot === 'weapon' || slot === 'ammo')) {
        // Ammo element overrides the weapon's, as with elemental arrows.
        if (slot === 'ammo' || !stats.weaponElement) stats.weaponElement = item.element;
      }
    }
  }
  if (gearMaxHpPct > 0) stats.maxHp *= 1 + gearMaxHpPct / 100;
  if (gearMatkPct > 0) stats.magicAttack *= 1 + gearMatkPct / 100;
  if (stats.critDefensePct !== undefined) stats.critDefensePct = Math.min(CRIT_DEFENSE_CAP_PCT, stats.critDefensePct);
  if (stats.healingPowerPct !== undefined) stats.healingPowerPct = Math.min(HEALING_POWER_CAP_PCT, stats.healingPowerPct);
  if (stats.defensePenetrationPct !== undefined) stats.defensePenetrationPct = Math.min(DEFENSE_PENETRATION_CAP_PCT, stats.defensePenetrationPct);

  const weaponBaseId = equipped?.weapon ? resolveEquipItemId(equipped.weapon, bonuses?.equipInstances) : undefined;
  const enchants = weaponBaseId && bonuses?.weaponEnchants?.[weaponBaseId];

  for (const potionId of [bonuses?.activeElixir, bonuses?.activeTonic]) {
    const pot = potionId ? POTION_BY_ID[potionId] : undefined;
    if (!pot) continue;
    const b2 = pot.bonuses;
    if (b2.maxHpPct) stats.maxHp *= 1 + b2.maxHpPct / 100;
    if (b2.damagePct) stats.damage *= 1 + b2.damagePct / 100;
    if (b2.magicAttackPct) stats.magicAttack *= 1 + b2.magicAttackPct / 100;
    if (b2.speedPct) {
      stats.attackSpeedPct += b2.speedPct;
      stats.castSpeedPct += b2.speedPct;
    }
    if (b2.armorFlat) stats.def = (stats.def ?? 0) + b2.armorFlat;
    if (b2.luckBonus) {
      stats.critChancePct += b2.luckBonus;
    }
  }

  if (bonuses?.monsterAlbum) {
    const socketCastSpeedPct = applyMonsterAlbumStats(stats, bonuses.monsterAlbum, troop.id, equipped);
    gearCastSpeedPct += socketCastSpeedPct;
    stats.castSpeedPct -= socketCastSpeedPct;
  }
  if (bonuses?.monsterCodex) applyMonsterCodexStats(stats, bonuses.monsterCodex);
  const passiveCastHastePct = stats.castSpeedPct;
  if (enchants) {
    stats = applyEnchantStats(stats, enchants);
    gearCastSpeedPct += stats.castSpeedPct - passiveCastHastePct;
  }
  const dexCastSpeedPct = Math.min(DEX_CAST_SPEED_CAP_PCT, totalAttrs.dex * CAST_SPEED_PER_DEX);
  const itemCastSpeedPct = Math.max(0, Math.min(EQUIPMENT_CAST_SPEED_CAP_PCT, gearCastSpeedPct));
  stats.castSpeedSources = { dexPct: dexCastSpeedPct, gearPct: itemCastSpeedPct };
  stats.castSpeedPct = castSpeedWithHaste(dexCastSpeedPct + itemCastSpeedPct, passiveCastHastePct);

  stats.maxHp = Math.max(1, Math.round(stats.maxHp));
  stats.damage = Math.max(0, Math.round(stats.damage));
  stats.magicAttack = Math.max(0, Math.round(stats.magicAttack));
  stats.def = Math.max(0, Math.round(stats.def ?? 0));
  stats.mdef = Math.max(0, Math.round(stats.mdef ?? 0));
  stats.maxMp = Math.max(0, Math.round(stats.maxMp ?? 0));
  stats.mpRegenPerSec = Math.max(0, Number((stats.mpRegenPerSec ?? 0).toFixed(2)));
  stats.hit = Math.max(0, Math.round(stats.hit ?? 0));
  stats.flee = Math.max(0, Math.round(stats.flee ?? 0));
  stats.range = Math.max(0.5, Number(stats.range.toFixed(2)));
  stats.moveSpeed = Math.max(0.2, Number(stats.moveSpeed.toFixed(2)));
  stats.recoveryMs = Math.max(100, Math.round(stats.recoveryMs));
  if (stats.afterSkillDelayReductionPct !== undefined) {
    stats.afterSkillDelayReductionPct = Math.max(0, Math.min(100, stats.afterSkillDelayReductionPct));
  }
  stats.critChancePct = Math.max(0, Math.min(100, stats.critChancePct));
  stats.critDamagePct = Math.max(100, stats.critDamagePct);
  return stats;
}

/**
 * Attack clip plus recovery. AGI scales the whole basic attack. For mages, Cast Speed
 * scales the spell windup (up to release) instead, as in the encounter simulation.
 */
export function troopCycleMs(troop: TroopDef, stats: CombatStats): number {
  const agi = attackSpeedMultiplier(stats.attackSpeedPct);
  if (troop.role === 'mage' && troop.windupMs !== undefined) {
    const cast = 1 + Math.max(0, stats.castSpeedPct) / 100;
    return troop.windupMs / cast + (troop.attackClipMs - troop.windupMs + stats.recoveryMs) / agi;
  }
  return (troop.attackClipMs + stats.recoveryMs) / agi;
}

// ---- Spells (formulas only; no spell is cast in the one-room prototype yet) ----

export interface SpellDef {
  id: string;
  baseDamage: number;
  matkCoefficient: number;
  baseCastMs: number;
}

export function spellDamage(spell: SpellDef, magicAttack: number): number {
  return Math.round(spell.baseDamage + magicAttack * spell.matkCoefficient);
}

/** Extra haste accelerates the remaining cast and cannot grant instant casts on its own. */
export function castSpeedWithHaste(castSpeedPct: number, hastePct: number): number {
  const reduction = Math.max(0, Math.min(CAST_SPEED_CAP_PCT, castSpeedPct));
  const haste = Math.max(0, hastePct);
  return reduction + (CAST_SPEED_CAP_PCT - reduction) * (haste / (CAST_SPEED_CAP_PCT + haste));
}

export function effectiveCastMs(baseCastMs: number, castSpeedPct: number): number {
  if (baseCastMs <= 0 || castSpeedPct >= CAST_SPEED_CAP_PCT) return 0;
  return Math.max(1, Math.round(baseCastMs * (1 - Math.max(0, castSpeedPct) / CAST_SPEED_CAP_PCT)));
}
