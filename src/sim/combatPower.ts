// Pure Combat Power (CP) calculation from progression state.
// Implements COMBAT_POWER.md: Active Party battle readiness with role-aware stat weights,
// non-stat gear/enchant/card effects, active-in-combat skills, Adventurer Rank aura,
// and an optional temporary Alchemy buff delta.

import { clampAdventurerRank } from './adventurerRank';
import { BASE_CRIT_DAMAGE_PCT, type CombatStats, type Role } from './characters';
import { affixProc, type AffixPair } from './enchanting';
import { EQUIP_SLOTS, getEquipmentDef, type EquipRarity } from './equipment';
import { getMonsterCard, type CardRank, type CardRarity } from './monsterCards';
import { resolveEquipItemId } from './randomOptions';
import {
  getTroopProgress,
  MAX_ACTIVE_SKILL_SLOTS,
  skillLevel,
  type Attribute,
  type Progression,
} from './progression';
import { skillsForTroop } from './skills';
import { deriveStats, ROSTER, type TroopDef } from './troops';

export interface HeroCombatPowerBreakdown {
  troopId: string;
  name: string;
  role: Role;
  level: number;
  stats: number;
  levelCp: number;
  gearEffects: number;
  skills: number;
  total: number;
}

export interface CombatPowerBreakdown {
  /** Derived combat stats + hero level CP across activeParty. */
  stats: number;
  /** Non-stat flat bonuses: gear rarity, elements, weapon enchant procs, socketed card passives. */
  gearEffects: number;
  /** Active-in-combat skills: slotted actives/ultimates, learned passives, emergency retreat. */
  skills: number;
  /** Net CP added by Adventurer Rank (flat + milestones + party aura multiplier). */
  adventurerRank: number;
  /** Legacy field kept at 0 for backward compatibility. */
  troops: number;
  /** Legacy field kept at 0 for backward compatibility. */
  buildings: number;
  /** Permanent headline CP (stats + gearEffects + skills + adventurerRank). */
  total: number;
  /** Temporary CP delta from active Alchemy Elixir/Tonic (0 when none active). */
  buffDelta: number;
  /** Per-hero breakdown for deployed activeParty members. */
  byHero: HeroCombatPowerBreakdown[];
}

const ROSTER_BY_ID: Readonly<Record<string, TroopDef>> = Object.fromEntries(
  ROSTER.map((troop) => [troop.id, troop]),
);

const LEVEL_CP_STEP = 40;
const BASE_RECOVERY_MS = 750;

const EQUIP_RARITY_CP: Readonly<Record<EquipRarity, number>> = {
  common: 15,
  rare: 45,
  legendary: 110,
  mythic: 220,
};

const ELEMENT_ENDOWMENT_CP = 25;

const ENCHANT_PROC_CP: Readonly<Record<string, number>> = {
  rare: 80,
  epic: 180,
  mythic: 350,
};

const CARD_RARITY_BASE_CP: Readonly<Record<CardRarity, number>> = {
  rare: 40,
  epic: 90,
  legendary: 180,
};

const CARD_RANK_MULT: Readonly<Record<CardRank, number>> = {
  1: 1.0,
  2: 1.5,
  3: 2.0,
};

const ACTIVE_SKILL_CP_PER_LEVEL = 90;
const ULTIMATE_SKILL_CP_PER_LEVEL = 180;
const PASSIVE_SKILL_CP_PER_LEVEL = 75;
const RETREAT_SKILL_CP = 120;

const RANK_FLAT_CP_STEP = 60;
const RANK_MILESTONES: readonly number[] = [5, 10, 15, 20, 25, 30];
const RANK_MILESTONE_CP = 150;
const RANK_AURA_PER_LEVEL = 0.01;

interface StatWeights {
  maxHp: number;
  maxMp: number;
  mpRegenPerSec: number;
  damage: number;
  magicAttack: number;
  def: number;
  mdef: number;
  hit: number;
  flee: number;
  effectiveAspd: number;
  effectiveCspd: number;
  critChancePct: number;
  critDamageBonus: number;
  moveSpeed: number;
  range: number;
  recoveryBonus: number;
}

const PHYSICAL_WEIGHTS: StatWeights = {
  maxHp: 3.0,
  maxMp: 1.0,
  mpRegenPerSec: 8.0,
  damage: 16.0,
  magicAttack: 3.0,
  def: 18.0,
  mdef: 18.0,
  hit: 3.0,
  flee: 3.0,
  effectiveAspd: 2.0,
  effectiveCspd: 0.5,
  critChancePct: 8.0,
  critDamageBonus: 1.5,
  moveSpeed: 15.0,
  range: 8.0,
  recoveryBonus: 0.2,
};

const MAGE_WEIGHTS: StatWeights = {
  maxHp: 3.0,
  maxMp: 1.5,
  mpRegenPerSec: 12.0,
  damage: 3.0,
  magicAttack: 16.0,
  def: 18.0,
  mdef: 18.0,
  hit: 3.0,
  flee: 3.0,
  effectiveAspd: 0.5,
  effectiveCspd: 2.5,
  critChancePct: 8.0,
  critDamageBonus: 1.5,
  moveSpeed: 15.0,
  range: 8.0,
  recoveryBonus: 0.2,
};

function weightsForRole(role: Role): StatWeights {
  return role === 'mage' ? MAGE_WEIGHTS : PHYSICAL_WEIGHTS;
}

/** Role-aware Combat Power score from a derived CombatStats snapshot. */
export function combatStatsPower(s: CombatStats, role: Role = 'melee'): number {
  const w = weightsForRole(role);
  const effectiveAspd = Math.max(0, 100 + s.attackSpeedPct);
  const effectiveCspd = Math.max(0, s.castSpeedPct);
  const critDamageBonus = Math.max(0, s.critDamagePct - BASE_CRIT_DAMAGE_PCT);
  const recoveryBonus = Math.max(0, BASE_RECOVERY_MS - s.recoveryMs);

  return Math.round(
    s.maxHp * w.maxHp
    + (s.maxMp ?? 0) * w.maxMp
    + (s.mpRegenPerSec ?? 0) * w.mpRegenPerSec
    + s.damage * w.damage
    + s.magicAttack * w.magicAttack
    + (s.def ?? 0) * w.def
    + (s.mdef ?? 0) * w.mdef
    + (s.hit ?? 0) * w.hit
    + (s.flee ?? 0) * w.flee
    + effectiveAspd * w.effectiveAspd
    + effectiveCspd * w.effectiveCspd
    + s.critChancePct * w.critChancePct
    + critDamageBonus * w.critDamageBonus
    + s.moveSpeed * w.moveSpeed
    + s.range * w.range
    + recoveryBonus * w.recoveryBonus
    + (role === 'ranged' ? (s.rangedDamagePct ?? 0) * 4.5 : 0)
    + (s.skillDamagePct ?? 0) * 3.5
    + (s.reflectDamagePct ?? 0) * 2.5,
  );
}

/** Combat power contributed by a single troop's permanent derived stats. */
export function troopCombatPower(
  troop: TroopDef,
  attrs: Record<Attribute, number>,
  equipped?: Progression['equipped'][string],
  customEquipStats?: Progression['customEquipStats'],
  monsterAlbum?: Progression['monsterAlbum'],
  level: number = 1,
  monsterCodex?: Progression['monsterCodex'],
  itemTemper?: Progression['itemTemper'],
  weaponEnchants?: Progression['weaponEnchants'],
  equipInstances?: Progression['equipInstances'],
): number {
  const stats = deriveStats(
    troop,
    attrs,
    equipped,
    customEquipStats,
    itemTemper,
    { weaponEnchants, monsterAlbum, monsterCodex, equipInstances },
    level,
  );
  return combatStatsPower(stats, troop.role);
}

/** Non-stat flat bonuses for a troop: equipment rarity, elements, enchant procs, card passives. */
export function heroGearEffectsPower(
  troopId: string,
  equipped?: Progression['equipped'][string],
  weaponEnchants?: Readonly<Record<string, AffixPair>>,
  monsterAlbum?: Progression['monsterAlbum'],
  equipInstances?: Progression['equipInstances'],
): number {
  let cp = 0;
  let hasWeaponElement = false;
  let hasArmorElement = false;

  if (equipped) {
    for (const slot of EQUIP_SLOTS) {
      const equipRef = equipped[slot];
      if (!equipRef) continue;
      const item = getEquipmentDef(resolveEquipItemId(equipRef, equipInstances));
      if (!item) continue;

      cp += EQUIP_RARITY_CP[item.rarity] ?? EQUIP_RARITY_CP.common;

      if (item.element && item.element !== 'neutral') {
        if (slot === 'armor') hasArmorElement = true;
        if (slot === 'weapon' || slot === 'ammo') hasWeaponElement = true;
      }

      if (slot !== 'ammo') {
        const socketed = monsterAlbum?.sockets?.[troopId]?.[slot];
        if (socketed) {
          const card = getMonsterCard(socketed.monsterId);
          if (card) {
            cp += Math.round(CARD_RARITY_BASE_CP[card.rarity] * CARD_RANK_MULT[socketed.rank]);
          }
        }
      }
    }

    const weaponId = equipped.weapon ? resolveEquipItemId(equipped.weapon, equipInstances) : undefined;
    const affixes = weaponId ? weaponEnchants?.[weaponId] : undefined;
    if (affixes) {
      for (const affix of affixes) {
        if (!affix) continue;
        if (affixProc(affix)) {
          cp += ENCHANT_PROC_CP[affix.rarity] ?? 0;
        }
      }
    }
  }

  if (hasWeaponElement) cp += ELEMENT_ENDOWMENT_CP;
  if (hasArmorElement) cp += ELEMENT_ENDOWMENT_CP;

  return cp;
}

/** Combat power from a troop's active-in-combat skills (slotted actives/ultimates, passives, retreat). */
export function heroSkillsPower(p: Progression, troopId: string): number {
  const prog = getTroopProgress(p, troopId);
  const slotted = new Set(
    (prog.activeSkillSlots ?? [])
      .slice(0, MAX_ACTIVE_SKILL_SLOTS)
      .filter((id): id is string => typeof id === 'string' && id.length > 0),
  );

  let cp = 0;
  for (const skill of skillsForTroop(troopId)) {
    if (!skill.enabled || skill.kind === 'basic') continue;
    const lv = skillLevel(p, skill.id);
    if (lv < 1) continue;

    if (skill.kind === 'active') {
      if (!slotted.has(skill.id)) continue;
      cp += lv * (skill.ultimate ? ULTIMATE_SKILL_CP_PER_LEVEL : ACTIVE_SKILL_CP_PER_LEVEL);
    } else if (skill.kind === 'passive') {
      cp += lv * PASSIVE_SKILL_CP_PER_LEVEL;
    } else if (skill.kind === 'retreat') {
      cp += RETREAT_SKILL_CP;
    }
  }
  return cp;
}

/** Direct Adventurer Rank flat bonus and Party Aura multiplier (Ranks 1–30). */
export function adventurerRankCpModifiers(rank: number): {
  rank: number;
  flatCp: number;
  auraMult: number;
  auraBonusPct: number;
} {
  const r = clampAdventurerRank(rank);
  let milestones = 0;
  for (const m of RANK_MILESTONES) {
    if (r >= m) milestones++;
  }
  const flatCp = (r - 1) * RANK_FLAT_CP_STEP + milestones * RANK_MILESTONE_CP;
  const auraBonusPct = r - 1;
  const auraMult = Number((1 + auraBonusPct * RANK_AURA_PER_LEVEL).toFixed(2));
  return { rank: r, flatCp, auraMult, auraBonusPct };
}

function activePartyTroops(p: Progression): TroopDef[] {
  const result: TroopDef[] = [];
  const seen = new Set<string>();
  for (const troopId of p.activeParty ?? []) {
    if (seen.has(troopId)) continue;
    seen.add(troopId);
    const troop = ROSTER_BY_ID[troopId];
    if (troop) result.push(troop);
  }
  return result;
}

/** Return the full Combat Power breakdown for the player's current Active Party. */
export function combatPowerBreakdown(p: Progression): CombatPowerBreakdown {
  const deployed = activePartyTroops(p);
  const rankMods = adventurerRankCpModifiers(p.adventurerRank ?? 1);
  const hasPotions = Boolean(p.activeElixir || p.activeTonic);

  let statsTotal = 0;
  let gearEffectsTotal = 0;
  let skillsTotal = 0;
  let buffedStatsTotal = 0;
  const byHero: HeroCombatPowerBreakdown[] = [];

  for (const troop of deployed) {
    const prog = getTroopProgress(p, troop.id);
    const equipped = p.equipped[troop.id];
    const permStats = deriveStats(
      troop,
      prog.attributes,
      equipped,
      p.customEquipStats,
      p.itemTemper,
      {
        weaponEnchants: p.weaponEnchants,
        monsterAlbum: p.monsterAlbum,
        monsterCodex: p.monsterCodex,
        equipInstances: p.equipInstances,
      },
      prog.level,
    );
    const heroStatsCp = combatStatsPower(permStats, troop.role);
    const levelCp = Math.max(0, prog.level - 1) * LEVEL_CP_STEP;
    const gearEffects = heroGearEffectsPower(troop.id, equipped, p.weaponEnchants, p.monsterAlbum, p.equipInstances);
    const skills = heroSkillsPower(p, troop.id);

    statsTotal += heroStatsCp + levelCp;
    gearEffectsTotal += gearEffects;
    skillsTotal += skills;

    if (hasPotions) {
      const buffedStats = deriveStats(
        troop,
        prog.attributes,
        equipped,
        p.customEquipStats,
        p.itemTemper,
        {
          weaponEnchants: p.weaponEnchants,
          monsterAlbum: p.monsterAlbum,
          monsterCodex: p.monsterCodex,
          equipInstances: p.equipInstances,
          activeElixir: p.activeElixir,
          activeTonic: p.activeTonic,
        },
        prog.level,
      );
      buffedStatsTotal += combatStatsPower(buffedStats, troop.role) + levelCp;
    }

    byHero.push({
      troopId: troop.id,
      name: troop.name,
      role: troop.role,
      level: prog.level,
      stats: heroStatsCp,
      levelCp,
      gearEffects,
      skills,
      total: heroStatsCp + levelCp + gearEffects + skills,
    });
  }

  const partySubtotal = statsTotal + gearEffectsTotal + skillsTotal;
  const total = Math.round((partySubtotal + rankMods.flatCp) * rankMods.auraMult);
  const adventurerRank = total - partySubtotal;

  let buffDelta = 0;
  if (hasPotions) {
    const buffedPartySubtotal = buffedStatsTotal + gearEffectsTotal + skillsTotal;
    const buffedTotal = Math.round((buffedPartySubtotal + rankMods.flatCp) * rankMods.auraMult);
    buffDelta = Math.max(0, buffedTotal - total);
  }

  return {
    stats: statsTotal,
    gearEffects: gearEffectsTotal,
    skills: skillsTotal,
    adventurerRank,
    troops: 0,
    buildings: 0,
    total,
    buffDelta,
    byHero,
  };
}

/** Total permanent Combat Power for display in the HUD. */
export function combatPower(p: Progression): number {
  return combatPowerBreakdown(p).total;
}
