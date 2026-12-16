import { combatStatsPower } from './combatPower';
import { LIVE_SKILLS } from './combatSkills';
import {
  applyInspiringAura, createClassCombatant, createEncounter, STEP_MS, stepEncounter,
  type CombatStats, type LiveClassId, type Team,
} from './encounter';
import { canTroopEquip, EQUIPMENT, getEquipmentDef } from './equipment';
import { MAX_ACTIVE_SKILL_SLOTS } from './progression';
import { CRYPT_ROOM } from './room';
import { SKILL_BY_ID, skillsForTroop } from './skills';
import { deriveStats, ROSTER } from './troops';
import { BATTLE_ARENA_SIZE, generateBattleArenaMap } from './battleArenaMap';

export const ARENA_RULESET = 3;
export const ARENA_LIMIT_MS = 60_000;
export const ARENA_SIDES = ['A', 'B'] as const;
export const ARENA_SLOTS = [
  { label: 'Front center', gx: 9.5, gy: 12.5 },
  { label: 'Back center', gx: 7.5, gy: 12.5 },
  { label: 'Front north', gx: 9.5, gy: 10.5 },
  { label: 'Front south', gx: 9.5, gy: 14.5 },
  { label: 'Back north', gx: 7.5, gy: 10.5 },
  { label: 'Back south', gx: 7.5, gy: 14.5 },
] as const;

export const ARENA_STATS = {
  maxHp: { label: 'Max HP', min: 1, max: 100_000 },
  maxMp: { label: 'Max mana', min: 1, max: 10_000 },
  damage: { label: 'Attack', min: 0, max: 10_000 },
  magicAttack: { label: 'Magic attack', min: 0, max: 10_000 },
  def: { label: 'Defense', min: 0, max: 10_000 },
  mdef: { label: 'Magic defense', min: 0, max: 10_000 },
  attackSpeedPct: { label: 'Attack speed %', min: -90, max: 1000 },
  castSpeedPct: { label: 'Cast speed %', min: 0, max: 1000 },
  critChancePct: { label: 'Critical chance %', min: 0, max: 100 },
  critDamagePct: { label: 'Critical damage %', min: 100, max: 1000 },
  moveSpeed: { label: 'Move speed', min: 0, max: 20 },
  range: { label: 'Attack range', min: 0, max: 15 },
  hit: { label: 'Accuracy', min: 0, max: 10_000 },
  flee: { label: 'Dodge rating', min: 0, max: 10_000 },
  mpRegenPerSec: { label: 'Mana per second', min: 0, max: 1000 },
  recoveryMs: { label: 'Attack recovery ms', min: 0, max: 60_000 },
} as const;

export type ArenaStat = keyof typeof ARENA_STATS;
export type ArenaOverrides = Partial<Record<ArenaStat, number>>;
export type ArenaSide = typeof ARENA_SIDES[number];
export type ArenaResult = { winner: ArenaSide | null; reason: 'knockout' | 'double-knockout' | 'timeout'; durationMs: number };
export interface ArenaBuild {
  classId: LiveClassId;
  weaponId: string;
  activeSkills: readonly string[];
  slot: number;
  overrides?: ArenaOverrides;
}
export interface ArenaSetup {
  seed: number;
  mapSeed?: number;
  flipped?: boolean;
  equalPower?: boolean;
  A: readonly ArenaBuild[];
  B: readonly ArenaBuild[];
}

const attributes = { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 };
export const ARENA_CLASSES = ROSTER.map((troop) => ({ ...troop, id: troop.id as LiveClassId }))
  .filter((troop) => Boolean(LIVE_SKILLS[troop.id]));

export function arenaSkills(classId: LiveClassId) {
  return skillsForTroop(classId).filter((skill) => skill.enabled && skill.kind === 'active'
    && (skill.ultimate || LIVE_SKILLS[classId].some((id) => id === skill.id)));
}

export function arenaWeapons(classId: LiveClassId) {
  const troop = ARENA_CLASSES.find(({ id }) => id === classId);
  return troop ? EQUIPMENT.filter((item) => canTroopEquip(classId, troop.role, 'weapon', item)) : [];
}

export function arenaBaseStats(classId: LiveClassId, weaponId: string): CombatStats {
  const troop = ARENA_CLASSES.find(({ id }) => id === classId);
  const weapon = getEquipmentDef(weaponId);
  if (!troop || !weapon || !canTroopEquip(classId, troop.role, 'weapon', weapon)) {
    throw new Error('Choose a compatible weapon for each character.');
  }
  return { ...deriveStats(troop, attributes, { weapon: weaponId }), aggroRange: 99 };
}

export function arenaBuildStats(build: ArenaBuild): CombatStats {
  const stats = arenaBaseStats(build.classId, build.weaponId);
  for (const key of Object.keys(ARENA_STATS) as ArenaStat[]) {
    const value = build.overrides?.[key];
    if (value === undefined) continue;
    const { label, min, max } = ARENA_STATS[key];
    if (!Number.isFinite(value) || value < min || value > max) throw new Error(`${label} must be between ${min} and ${max}.`);
    stats[key] = value;
  }
  return stats;
}

function prepareTeam(setup: ArenaSetup, side: ArenaSide) {
  const builds = setup[side];
  if (!builds.length || builds.length > ARENA_SLOTS.length) throw new Error(`Team ${side} needs 1–6 characters.`);
  const west = (side === 'A') !== Boolean(setup.flipped);
  const team: Team = west ? 'hero' : 'crypt';
  const occupied = new Set<number>();
  return builds.map((build, index) => {
    const label = `${side}${index + 1}`;
    const stats = arenaBuildStats(build);
    const slot = ARENA_SLOTS[build.slot];
    if (!slot || occupied.has(build.slot)) throw new Error(`Choose distinct starting positions for Team ${side}.`);
    occupied.add(build.slot);
    const allowed = arenaSkills(build.classId);
    const activeSkills = [...build.activeSkills];
    if (activeSkills.length !== MAX_ACTIVE_SKILL_SLOTS || new Set(activeSkills).size !== MAX_ACTIVE_SKILL_SLOTS
      || activeSkills.some((id) => !allowed.some((skill) => skill.id === id))) {
      throw new Error(`${label} needs three distinct active skills from its class.`);
    }
    if (activeSkills.filter((id) => SKILL_BY_ID[id].ultimate).length > 1) throw new Error(`${label} can equip one ultimate.`);
    const actor = createClassCombatant({
      id: `${build.classId}-${index + (side === 'A' ? 1 : 7)}`,
      classId: build.classId, team,
      pos: { gx: west ? slot.gx : BATTLE_ARENA_SIZE - slot.gx, gy: slot.gy },
      facing: west ? 'se' : 'nw',
      stats, weaponId: build.weaponId, activeSkills,
      skillLevels: Object.fromEntries(activeSkills.map((id) => [id, 1])),
    });
    const role = ROSTER.find((t) => t.id === build.classId)?.role ?? 'melee';
    return {
      actor, side, label, stats, power: combatStatsPower(stats, role),
      classId: build.classId, weaponId: build.weaponId, slot: build.slot, activeSkills,
    };
  });
}

export function createArenaBattle(setup: ArenaSetup) {
  if (!Number.isInteger(setup.seed) || setup.seed < 0 || setup.seed > 0xffffffff) {
    throw new Error('Enter a seed from 0 to 4,294,967,295.');
  }
  const mapSeed = setup.mapSeed ?? setup.seed;
  if (!Number.isInteger(mapSeed) || mapSeed < 0 || mapSeed > 0xffffffff) {
    throw new Error('Enter a map seed from 0 to 4,294,967,295.');
  }
  const A = prepareTeam(setup, 'A');
  const B = prepareTeam(setup, 'B');
  const combatPower = {
    A: A.reduce((sum, fighter) => sum + fighter.power, 0),
    B: B.reduce((sum, fighter) => sum + fighter.power, 0),
  };
  if (setup.equalPower && combatPower.A !== combatPower.B) {
    throw new Error(`Equal Power requires matching totals. Team A has ${combatPower.A} CP and Team B has ${combatPower.B} CP.`);
  }
  const map = generateBattleArenaMap(mapSeed);
  const encounter = createEncounter({
    id: 'battle-arena', label: 'Battle Arena', warden: { pos: ARENA_SLOTS[0], facing: 'se' }, waves: [],
  }, { room: {
    ...CRYPT_ROOM, ...map.grid, id: 'battle-arena', resourceNodes: [],
    projection: { originX: map.size * 32, originY: 0, halfW: 32, halfH: 16 },
    world: { width: map.size * 64, height: map.size * 32 },
  }, seed: setup.seed });
  encounter.arenaDuel = true;
  encounter.events.length = 0;
  const fighters = [...A, ...B];
  encounter.actors = (setup.flipped ? [...B, ...A] : fighters).map(({ actor }) => actor);
  applyInspiringAura(encounter, 'hero');
  applyInspiringAura(encounter, 'crypt');
  return { encounter, map, mapSeed, fighters, combatPower, flipped: Boolean(setup.flipped), steps: 0, result: null as ArenaResult | null };
}

export type ArenaBattle = ReturnType<typeof createArenaBattle>;

export function stepArenaBattle(battle: ArenaBattle): void {
  if (battle.result) return;
  stepEncounter(battle.encounter, STEP_MS);
  const durationMs = ++battle.steps * STEP_MS;
  const a = battle.fighters.some(({ side, actor }) => side === 'A' && actor.hp > 0);
  const b = battle.fighters.some(({ side, actor }) => side === 'B' && actor.hp > 0);
  if (!a || !b) {
    battle.result = { winner: a ? 'A' : b ? 'B' : null, reason: a || b ? 'knockout' : 'double-knockout', durationMs };
  } else if (battle.steps >= Math.round(ARENA_LIMIT_MS / STEP_MS)) {
    battle.result = { winner: null, reason: 'timeout', durationMs: ARENA_LIMIT_MS };
  }
}

export function runArenaBattle(setup: ArenaSetup): ArenaBattle {
  const battle = createArenaBattle(setup);
  while (!battle.result) stepArenaBattle(battle);
  return battle;
}

export function arenaDamage(battle: ArenaBattle) {
  const teamById = new Map(battle.fighters.map(({ actor, side }) => [actor.id, side]));
  const rows = battle.fighters.map(({ side, label, actor, activeSkills }) => {
    const skillStats = (id: string) => ({ skillId: id, casts: 0, hits: 0, crits: 0, damage: 0 });
    const skills = new Map([actor.basicSkillId ?? 'basic', ...activeSkills].map((id) => [id, skillStats(id)]));
    let damage = 0;
    let healing = 0;
    let blocked = 0;
    for (const event of battle.encounter.events) {
      if (event.type === 'heal' && event.source === actor.id) healing += event.amount;
      if (event.type === 'hit' && event.target === actor.id && teamById.get(event.attacker) !== side) blocked += event.blocked ?? 0;
      if (event.type !== 'hit' && event.type !== 'bleed-tick' && event.type !== 'skill-activate') continue;
      const source = event.type === 'hit' ? event.attacker : event.type === 'bleed-tick' ? event.source : event.actor;
      if (source !== actor.id || ('target' in event && teamById.get(event.target) === side)) continue;
      const id = event.skillId ?? actor.basicSkillId ?? 'basic';
      const row = skills.get(id) ?? skillStats(id);
      skills.set(id, row);
      if (event.type === 'skill-activate') row.casts++;
      else {
        const lost = event.type === 'hit' ? event.hpLost : event.damage;
        damage += lost;
        row.damage += lost;
        row.hits++;
        if (event.type === 'hit' && event.critical) row.crits++;
      }
    }
    return { side, label, actorId: actor.id, name: actor.name, damage, healing, blocked, skills: [...skills.values()] };
  }).sort((a, b) => b.damage - a.damage);
  const totals = { A: 0, B: 0 };
  for (const row of rows) totals[row.side] += row.damage;
  return { totals, rows };
}

export function arenaReport(battle: ArenaBattle, includeEvents = true) {
  return {
    ruleset: ARENA_RULESET,
    seed: battle.encounter.seed,
    mapSeed: battle.mapSeed,
    flipped: battle.flipped,
    combatPower: battle.combatPower,
    fighters: battle.fighters.map(({ actor, ...snapshot }) => ({ ...snapshot, actorId: actor.id, name: actor.name, team: actor.team })),
    result: battle.result,
    damage: arenaDamage(battle),
    ...(includeEvents ? { events: [...battle.encounter.events] } : {}),
  };
}
