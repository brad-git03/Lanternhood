import { BASE_CRIT_DAMAGE_PCT, type CombatStats } from './characters';
// Pure Combat Power (CP) calculation from progression state.
// Combines four pillars: leveled stats, recruited troops, upgraded troop skills, and owned buildings.

import { HOME_CATALOG, homeRecruits, type PieceKind } from './home';
import { getTroopProgress, skillLevel, type Attribute, type Progression } from './progression';
import { skillsForTroop } from './skills';
import { PARTY, WARDEN_TROOP, deriveStats, type TroopDef } from './troops';

export interface CombatPowerBreakdown {
  stats: number;
  troops: number;
  skills: number;
  buildings: number;
  total: number;
}

const LEVEL_CP_STEP = 10;
const SKILL_LEVEL_CP_STEP = 15;
const BUILDING_COST_CP_MULT = 2;

/** Combat power contributed by a single troop's derived stats. */
export function troopCombatPower(
  troop: TroopDef,
  attrs: Record<Attribute, number>,
  equipped?: Progression['equipped'][string],
  customEquipStats?: Progression['customEquipStats'],
  monsterAlbum?: Progression['monsterAlbum'],
  level: number = 1,
): number {
  return combatStatsPower(deriveStats(troop, attrs, equipped, customEquipStats, undefined, { monsterAlbum }, level));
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

function ownedBuildingKinds(p: Progression): PieceKind[] {
  const kinds: PieceKind[] = [];
  for (const piece of p.home.pieces) {
    if (HOME_CATALOG[piece.kind].group === 'building') kinds.push(piece.kind);
  }
  for (const [kind, count] of Object.entries(p.home.inventory ?? {})) {
    const k = kind as PieceKind;
    if (HOME_CATALOG[k]?.group === 'building' && typeof count === 'number' && count > 0) {
      for (let i = 0; i < count; i++) kinds.push(k);
    }
  }
  return kinds;
}

/** Return the full Combat Power breakdown for the player's current progression. */
export function combatPowerBreakdown(p: Progression): CombatPowerBreakdown {
  const partyStatsCp = PARTY.reduce((sum, troop) => {
    const prog = getTroopProgress(p, troop.id);
    return sum + troopCombatPower(troop, prog.attributes, p.equipped[troop.id], p.customEquipStats, p.monsterAlbum, prog.level);
  }, 0);
  const levelCp = PARTY.reduce(
    (sum, troop) => sum + Math.max(0, getTroopProgress(p, troop.id).level - 1) * LEVEL_CP_STEP,
    0,
  );
  const stats = partyStatsCp + levelCp;

  const recruits = homeRecruits(p.home);
  const troops = recruits * troopCombatPower(WARDEN_TROOP, getTroopProgress(p, 'warden').attributes);

  const skills = PARTY.reduce((sum, troop) => (
    sum + skillsForTroop(troop.id).reduce(
      (s, skill) => s + (skill.kind === 'basic' ? 0 : skillLevel(p, skill.id)) * SKILL_LEVEL_CP_STEP,
      0,
    )
  ), 0);

  const buildings = ownedBuildingKinds(p).reduce(
    (sum, kind) => sum + HOME_CATALOG[kind].cost * BUILDING_COST_CP_MULT,
    0,
  );

  return {
    stats,
    troops,
    skills,
    buildings,
    total: stats + troops + skills + buildings,
  };
}

/** Total Combat Power for display in the HUD. */
export function combatPower(p: Progression): number {
  return combatPowerBreakdown(p).total;
}
