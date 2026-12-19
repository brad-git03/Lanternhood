import { attackSpeedMultiplier } from './characters';
// Troop roles and derived combat stats. Attributes come from troop progression; each
// troop's role decides which attributes it benefits from (COMBAT_AND_UI.md).
import { POTION_BY_ID } from './alchemy';
import { CHARACTERS, type CombatStats, type Role } from './characters';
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
  EQUIP_SLOTS,
  effectiveItemStats,
  getEquipmentDef,
  type EquipSlot,
  type EquipStats,
} from './equipment';
import { applyEnchantStats } from './enchanting';
import { applyMonsterAlbumStats } from './monsterAlbum';
import { applyMonsterCodexStats } from './monsterCodex';
import type { Attribute, Progression } from './progression';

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
  vit: 2, // max HP
  dex: 1, // ranged damage, % cast speed, and +1 Hit
  int: 1, // MATK (+5 max MP, +0.5 MP/s regen)
  defPerVit: 0.5,
  mdefPerInt: 0.5,
  mpPerInt: 5,
  mpRegenPerInt: 0.5,
} as const;

export const ATTRIBUTE_INFO: Record<Attribute, { short: string; name: string; effect: string }> = {
  str: { short: 'STR', name: 'Strength', effect: 'Physical damage (+1 melee, +0.5 other)' },
  agi: { short: 'AGI', name: 'Agility', effect: '+1 Flee per point' },
  vit: { short: 'VIT', name: 'Vitality', effect: 'Maximum health · DEF' },
  dex: { short: 'DEX', name: 'Dexterity', effect: 'Hit (accuracy) · Cast speed · Ranged dmg' },
  int: { short: 'INT', name: 'Intelligence', effect: 'Magic attack · MDEF · Max MP · MP regen' },
  luk: { short: 'LUK', name: 'Luck', effect: 'Critical chance at milestones' },
};

const ATTRIBUTE_MILESTONES = {
  str: { every: 5, gain: 10, unit: 'ATK' },
  strOther: { every: 5, gain: 5, unit: 'ATK' },
  vit: { every: 5, gain: 20, unit: 'Max HP' },
  int: { every: 5, gain: 10, unit: 'MATK' },
  dexRanged: { every: 5, gain: 10, unit: 'ATK' },
  dexMage: { every: 5, gain: 10, unit: '% Cast Speed' },
  agi: { every: 10, gain: 1.5, unit: '% ASPD' },
  luk: { every: 10, gain: 3, unit: '% Crit Chance' },
} as const;

export function attributeMilestone(attribute: Attribute, role: Role) {
  if (attribute === 'str') return role === 'melee' ? ATTRIBUTE_MILESTONES.str : ATTRIBUTE_MILESTONES.strOther;
  if (attribute === 'dex') {
    if (role === 'ranged') return ATTRIBUTE_MILESTONES.dexRanged;
    if (role === 'mage') return ATTRIBUTE_MILESTONES.dexMage;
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
  maxHp: number;
  damage: number;
  magicAttack: number;
  def: number;
  maxMp: number;
  attackSpeedPct: number;
  castSpeedPct: number;
}> = {
  melee: { maxHp: 4, damage: 1.2, magicAttack: 0, def: 0.3, maxMp: 0.5, attackSpeedPct: 1, castSpeedPct: 0 },
  mage: { maxHp: 2.5, damage: 0, magicAttack: 1.2, def: 0.2, maxMp: 2, attackSpeedPct: 0, castSpeedPct: 1 },
  ranged: { maxHp: 3, damage: 1.2, magicAttack: 0, def: 0.25, maxMp: 1, attackSpeedPct: 1, castSpeedPct: 0 },
};

const LAST_ACCELERATED_LEVEL = 30;
const HP_GROWTH_RATE = 0.015;
const OFFENSE_GROWTH_RATE = 0.0075;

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
  bonuses?: Partial<Pick<Progression, 'activeElixir' | 'activeTonic' | 'weaponEnchants' | 'monsterAlbum' | 'monsterCodex'>>,
  level: number = 1,
): CombatStats {
  const b = troop.base;
  const { role } = troop;
  const lvls = Math.max(0, Math.floor(level) - 1);
  const growth = LEVEL_GROWTH[role];
  const hpLevels = compoundLevelGains(lvls, HP_GROWTH_RATE);
  const offenseLevels = compoundLevelGains(lvls, OFFENSE_GROWTH_RATE);
  const milestone = (attribute: Attribute) => attributeMilestoneBonus(attribute, attrs[attribute], role);
  const strMul = role === 'melee' ? 1 : 0.5;
  let damage = b.damage + offenseLevels * growth.damage + attrs.str * PER_POINT.str * strMul + milestone('str');
  if (role === 'ranged') damage += attrs.dex * PER_POINT.dex + milestone('dex');

  let stats: CombatStats = {
    ...b,
    troopLevel: level,
    maxHp: b.maxHp + hpLevels * growth.maxHp + attrs.vit * PER_POINT.vit + milestone('vit'),
    damage,
    attackSpeedPct: b.attackSpeedPct + lvls * growth.attackSpeedPct + milestone('agi'),
    critChancePct: b.critChancePct + milestone('luk'),
    critDamagePct: b.critDamagePct,
    attributes: { ...attrs },
    magicAttack: b.magicAttack + offenseLevels * growth.magicAttack + attrs.int * PER_POINT.int + milestone('int'),
    castSpeedPct: b.castSpeedPct + lvls * growth.castSpeedPct + attrs.dex * PER_POINT.dex
      + (role === 'mage' ? milestone('dex') : 0),
    def: (b.def ?? 0) + lvls * growth.def + attrs.vit * PER_POINT.defPerVit,
    mdef: (b.mdef ?? 0) + attrs.int * PER_POINT.mdefPerInt,
    maxMp: (b.maxMp ?? 35) + lvls * growth.maxMp + attrs.int * PER_POINT.mpPerInt,
    mpRegenPerSec: (b.mpRegenPerSec ?? 2.5) + attrs.int * PER_POINT.mpRegenPerInt,
    hit: (b.hit ?? 10) + attrs.dex * PER_POINT.dex,
    flee: (b.flee ?? 6) + attrs.agi * PER_POINT.agi,
  };

  if (equipped) {
    for (const slot of EQUIP_SLOTS) {
      const itemId = equipped[slot];
      if (!itemId) continue;
      const item = getEquipmentDef(itemId);
      if (!item) continue;
      const es = effectiveItemStats(item, customEquipStats);
      const temperMult = 1 + Math.max(0, Math.min(5, itemTemper?.[itemId] ?? 0)) * 0.1;
      if (es.maxHp) stats.maxHp += es.maxHp * temperMult;
      if (es.damage) stats.damage += es.damage * temperMult;
      if (es.magicAttack) stats.magicAttack += es.magicAttack * temperMult;
      if (es.armorFlat) stats.def = (stats.def ?? 0) + es.armorFlat * temperMult;
      if (es.attackSpeedPct) stats.attackSpeedPct += es.attackSpeedPct * temperMult;
      if (es.castSpeedPct) stats.castSpeedPct += es.castSpeedPct * temperMult;
      if (es.critChancePct) stats.critChancePct += es.critChancePct * temperMult;
      if (es.critDamagePct) stats.critDamagePct += es.critDamagePct * temperMult;
      if (es.moveSpeed) stats.moveSpeed += es.moveSpeed;
      if (es.range) stats.range += es.range;
      if (es.recoveryMs) stats.recoveryMs += es.recoveryMs;
      if (item.element && slot === 'armor') stats.element = item.element;
      if (item.element && (slot === 'weapon' || slot === 'ammo')) {
        // Ammo element overrides the weapon's, as with elemental arrows.
        if (slot === 'ammo' || !stats.weaponElement) stats.weaponElement = item.element;
      }
    }
  }

  const enchants = equipped?.weapon && bonuses?.weaponEnchants?.[equipped.weapon];
  if (enchants) stats = applyEnchantStats(stats, enchants);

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

  if (bonuses?.monsterAlbum) applyMonsterAlbumStats(stats, bonuses.monsterAlbum, troop.id, equipped);
  if (bonuses?.monsterCodex) applyMonsterCodexStats(stats, bonuses.monsterCodex);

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

export function effectiveCastMs(baseCastMs: number, castSpeedPct: number): number {
  return Math.round(baseCastMs / (1 + Math.max(0, castSpeedPct) / 100));
}
