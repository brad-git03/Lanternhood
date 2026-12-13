import { BASE_CRIT_DAMAGE_PCT, type CombatStats } from './characters';
// Pure Combat Power (CP) calculation from progression state.
// Combines party stats/levels and upgraded troop skills.

import { getTroopProgress, skillLevel, type Attribute, type Progression } from './progression';
import { skillsForTroop } from './skills';
import { PARTY, deriveStats, type TroopDef } from './troops';

export interface CombatPowerBreakdown {
  stats: number;
  troops: number;
  skills: number;
  buildings: number;
  total: number;
}

const LEVEL_CP_STEP = 10;
const SKILL_LEVEL_CP_STEP = 15;

/** Combat power contributed by a single troop's derived stats. */
export function troopCombatPower(
  troop: TroopDef,
  attrs: Record<Attribute, number>,
  equipped?: Progression['equipped'][string],
  customEquipStats?: Progression['customEquipStats'],
  monsterAlbum?: Progression['monsterAlbum'],
  level: number = 1,
  monsterCodex?: Progression['monsterCodex'],
): number {
  return combatStatsPower(deriveStats(troop, attrs, equipped, customEquipStats, undefined, { monsterAlbum, monsterCodex }, level));
}

export function combatStatsPower(s: CombatStats): number {
  return Math.round(
    s.maxHp
    + (s.maxMp ?? 0) * 0.5
    + (s.damage + s.magicAttack) * 4
    + ((s.def ?? 0) + (s.mdef ?? 0)) * 5
    + (s.hit ?? 0)
    + (s.flee ?? 0)
    + s.attackSpeedPct
    + s.castSpeedPct
    + s.critChancePct * 2
    + Math.max(0, s.critDamagePct - BASE_CRIT_DAMAGE_PCT) * 0.5,
  );
}

/** Return the full Combat Power breakdown for the player's current progression. */
export function combatPowerBreakdown(p: Progression): CombatPowerBreakdown {
  const partyStatsCp = PARTY.reduce((sum, troop) => {
    const prog = getTroopProgress(p, troop.id);
    return sum + troopCombatPower(troop, prog.attributes, p.equipped[troop.id], p.customEquipStats, p.monsterAlbum, prog.level, p.monsterCodex);
  }, 0);
  const levelCp = PARTY.reduce(
    (sum, troop) => sum + Math.max(0, getTroopProgress(p, troop.id).level - 1) * LEVEL_CP_STEP,
    0,
  );
  const stats = partyStatsCp + levelCp;

  const troops = 0;

  const skills = PARTY.reduce((sum, troop) => (
    sum + skillsForTroop(troop.id).reduce(
      (s, skill) => s + (skill.kind === 'basic' ? 0 : skillLevel(p, skill.id)) * SKILL_LEVEL_CP_STEP,
      0,
    )
  ), 0);

  const buildings = 0;

  return {
    stats,
    troops,
    skills,
    buildings,
    total: stats + skills,
  };
}

/** Total Combat Power for display in the HUD. */
export function combatPower(p: Progression): number {
  return combatPowerBreakdown(p).total;
}
