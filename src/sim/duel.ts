import { ARENA_CLASSES } from './battleArena';
import { BOSS_ARENA_SIZE, generateBossArena, type RaidBiome } from './bossRaidArena';
import { LIVE_SKILLS } from './combatSkills';
import { canTroopEquip, EQUIPMENT, EQUIP_RARITIES, EQUIP_SLOTS, type EquipSlot } from './equipment';
import {
  canAimFieldAlly, canAimFieldSkill, canBasicHitTarget, cancelFieldCast, createClassCombatant,
  createEncounter, fieldAimPreview, queueManualSkill, requestFieldMove, STEP_MS, stepEncounter,
  type Combatant, type Encounter, type EncounterEvent, type LiveClassId,
} from './encounter';
import { clearFieldInput, fieldAutomation, fieldPreferences, type FieldControl } from './fieldControls';
import { NEW_ACTIVE_IDS } from './newSkillIds';
import type { GridPoint, ScreenPoint } from './iso';
import { ATTRIBUTES, MAX_ACTIVE_SKILL_SLOTS, type Attribute } from './progression';
import { RETREAT_BY_CLASS } from './emergencyRetreats';
import { nextRandom } from './rng';
import { CRYPT_ROOM } from './room';
import { SKILL_BY_ID, skillsForTroop } from './skills';
import { deriveStats } from './troops';

export const DUEL_LEVEL = 99;
export const DUEL_POINTS = 60;
export const DUEL_ATTRIBUTE_CAP = 30;
export const DUEL_COUNTDOWN_MS = 3000;
export const DUEL_RECONNECT_MS = 20_000;
export const DUEL_KILLS = [5, 10, 15] as const;
export const DUEL_TIMERS = [150, 300, 600] as const;
export const DUEL_THEMES = {
  fields: 'Emberstead Fields', steppe: 'Sunscar Steppe', mirewood: 'Mirewood Fen',
  frostveil: 'Frostveil', forest: 'Gloamroot',
} satisfies Record<RaidBiome, string>;
export const DUEL_CLASSES = ARENA_CLASSES;
export const DUEL_SIDES = [0, 1] as const;
export type DuelSide = typeof DUEL_SIDES[number];

export interface DuelSettings {
  visibility: 'public' | 'private';
  theme: RaidBiome;
  target: typeof DUEL_KILLS[number];
  seconds: typeof DUEL_TIMERS[number];
}

export interface DuelBuild {
  classId: LiveClassId;
  gear: Partial<Record<EquipSlot, string>>;
  attributes: Record<Attribute, number>;
  skills: string[];
}

export type DuelInput =
  | { type: 'move'; vector: ScreenPoint }
  | { type: 'walk'; point: GridPoint }
  | { type: 'attack'; point?: GridPoint }
  | { type: 'dash'; point?: GridPoint }
  | { type: 'skill'; slot: number; point?: GridPoint };

export interface DuelEntrant {
  name: string;
  build: DuelBuild;
}

export function duelDashSkill(classId: LiveClassId) {
  const id = RETREAT_BY_CLASS[classId]?.id;
  return id && SKILL_BY_ID[id]?.enabled ? SKILL_BY_ID[id] : undefined;
}

export function duelSkills(classId: LiveClassId) {
  return skillsForTroop(classId).filter((skill) => skill.enabled && skill.kind === 'active'
    && (skill.ultimate || LIVE_SKILLS[classId].includes(skill.id) || NEW_ACTIVE_IDS.has(skill.id)));
}

export function duelGear(classId: LiveClassId, slot: EquipSlot) {
  const troop = DUEL_CLASSES.find((candidate) => candidate.id === classId);
  if (!troop) return [];
  return EQUIPMENT.filter((item) => canTroopEquip(classId, troop.role, slot, item)
      && !item.autoCastOnSkill?.length)
    .sort((a, b) => EQUIP_RARITIES.indexOf(a.rarity) - EQUIP_RARITIES.indexOf(b.rarity))
    .slice(0, slot === 'weapon' ? 4 : 3);
}

export function defaultDuelBuild(classId: LiveClassId): DuelBuild {
  return {
    classId,
    gear: { weapon: duelGear(classId, 'weapon')[0]?.id },
    attributes: { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 },
    skills: duelSkills(classId).filter((skill) => !skill.ultimate)
      .slice(0, MAX_ACTIVE_SKILL_SLOTS).map((skill) => skill.id),
  };
}

export function duelBuildStats(build: DuelBuild) {
  const troop = DUEL_CLASSES.find(({ id }) => id === build.classId)!;
  const fighter = { ...troop, base: { ...troop.base, moveSpeed: 2 } };
  return deriveStats(fighter, build.attributes, build.gear, undefined, undefined, undefined, DUEL_LEVEL);
}

export function validateDuelBuild(value: unknown): DuelBuild {
  const build = value as Partial<DuelBuild> | null;
  const classId = DUEL_CLASSES.find((troop) => troop.id === build?.classId)?.id;
  if (!classId || !build?.attributes || !build.gear || !Array.isArray(build.skills)) throw new Error('Choose a class and complete its build.');
  const attributes = { ...defaultDuelBuild(classId).attributes };
  for (const key of ATTRIBUTES) {
    const points = build.attributes[key];
    if (!Number.isInteger(points) || points < 0 || points > DUEL_ATTRIBUTE_CAP) {
      throw new Error(`Each stat can use 0–${DUEL_ATTRIBUTE_CAP} points.`);
    }
    attributes[key] = points;
  }
  if (Object.values(attributes).reduce((sum, points) => sum + points, 0) > DUEL_POINTS) {
    throw new Error(`Spend at most ${DUEL_POINTS} stat points.`);
  }
  const gear: DuelBuild['gear'] = {};
  for (const slot of EQUIP_SLOTS) {
    const item = build.gear[slot];
    if (item === undefined) continue;
    if (!duelGear(classId, slot).some(({ id }) => id === item)) throw new Error('Choose gear from the PvP catalog.');
    gear[slot] = item;
  }
  if (!gear.weapon) throw new Error('Equip a weapon.');
  const allowed = duelSkills(classId);
  if (build.skills.length !== MAX_ACTIVE_SKILL_SLOTS || new Set(build.skills).size !== build.skills.length
      || build.skills.some((id) => id !== duelDashSkill(classId)?.id && !allowed.some((skill) => skill.id === id))
      || build.skills.filter((id) => SKILL_BY_ID[id].ultimate).length > 1) {
    throw new Error('Equip three different skills, with up to one ultimate.');
  }
  if (gear.accessory1 && gear.accessory1 === gear.accessory2) throw new Error('Choose two different accessories.');
  return { classId, gear, attributes, skills: [...build.skills] };
}

export type DuelResult = { winner: DuelSide | null; reason: 'kills' | 'time' | 'sudden-death' | 'forfeit' | 'abandoned' };
type DuelMap = ReturnType<typeof generateBossArena>;
const SPAWNS = [{ gx: 11.5, gy: 15.5 }, { gx: 18.5, gy: 15.5 }] as const;

export function createDuelRound(map: DuelMap, seed: number, entrants: readonly [DuelEntrant, DuelEntrant]) {
  const skillLevels = Object.fromEntries(entrants.flatMap(({ build }) =>
    skillsForTroop(build.classId).map((skill) => [skill.id, skill.maxLevel])));
  const encounter = createEncounter({
    id: 'ffa-duel', label: 'Free for All Duel', warden: { pos: SPAWNS[0], facing: 'se' }, waves: [],
  }, {
    seed, skillLevels, skillMode: 'manual',
    room: {
      ...CRYPT_ROOM, ...map.grid, id: 'ffa-duel', resourceNodes: [],
      projection: { originX: map.size * 32, originY: 0, halfW: 32, halfH: 16 },
      world: { width: map.size * 64, height: map.size * 32 },
    },
  });
  const fighters = DUEL_SIDES.map((side) => {
    const { name, build } = entrants[side];
    const stats = duelBuildStats(build);
    const actor = createClassCombatant({
      id: `${build.classId}-${side + 1}`, classId: build.classId, name,
      team: side === 0 ? 'hero' : 'crypt', pos: { ...SPAWNS[side] }, facing: side === 0 ? 'se' : 'nw',
      stats: { ...stats, aggroRange: BOSS_ARENA_SIZE * 2 },
      skillLevels,
      activeSkills: build.skills, weaponId: build.gear.weapon,
    });
    return { actor, side: side === 0 ? 'A' as const : 'B' as const, activeSkills: build.skills };
  });
  const controls = new Map<string, FieldControl>(fighters.map(({ actor }) => [actor.id, {
    leaderId: actor.id, automation: fieldAutomation(fieldPreferences('manual'), actor.id),
    movement: { x: 0, y: 0 }, targetId: null, attackUntil: 0, reservedSkill: null, feedback: '',
  }]));
  encounter.actors = fighters.map(({ actor }) => actor);
  encounter.arenaDuel = true;
  encounter.duelControls = controls;
  encounter.events.length = 0;
  return { encounter, fighters, controls };
}

export interface DuelMatch {
  settings: DuelSettings;
  entrants: readonly [DuelEntrant, DuelEntrant];
  map: DuelMap;
  mapSeed: number;
  roundSeed: number;
  round: ReturnType<typeof createDuelRound>;
  roundNumber: number;
  score: [number, number];
  remainingMs: number;
  countdownMs: number;
  resetPending: boolean;
  suddenDeath: boolean;
  result: DuelResult | null;
}

export function createDuelMatch(settings: DuelSettings, entrants: DuelMatch['entrants'], mapSeed: number): DuelMatch {
  const map = generateBossArena(settings.theme, mapSeed);
  return {
    settings, entrants, map, mapSeed, roundSeed: mapSeed, round: createDuelRound(map, mapSeed, entrants),
    roundNumber: 1, score: [0, 0], remainingMs: settings.seconds * 1000,
    countdownMs: DUEL_COUNTDOWN_MS, resetPending: false, suddenDeath: false, result: null,
  };
}

export function clearDuelInput(match: DuelMatch, side: DuelSide): void {
  const { encounter, fighters, controls } = match.round;
  const id = fighters[side].actor.id;
  clearFieldInput(controls.get(id)!);
  cancelFieldCast(encounter, id);
}

const DUEL_AIMED_PROJECTILES = new Set([
  'wizard-firebolt', 'wizard-ignite', 'bard-discord', 'ninja-shadow-star', 'gunner-incendiary-round',
  'archer-marked-prey', 'alchemist-volatile-flask',
]);

export function duelInput(match: DuelMatch, side: DuelSide, input: DuelInput): void {
  if (match.result || match.countdownMs > 0) return;
  const { encounter, fighters, controls } = match.round;
  const actor = fighters[side].actor;
  const opponent = fighters[side === 0 ? 1 : 0].actor;
  const control = controls.get(actor.id)!;
  control.feedback = '';
  if (input.type === 'move') {
    const length = Math.max(1, Math.hypot(input.vector.x, input.vector.y));
    control.movement = { x: input.vector.x / length, y: input.vector.y / length };
    if (length > 1 || input.vector.x || input.vector.y) control.moveRoute = undefined;
    return;
  }
  if (input.type === 'walk') {
    control.movement = { x: 0, y: 0 };
    requestFieldMove(encounter, input.point, actor.id);
    return;
  }
  if (input.type === 'dash') {
    const skill = duelDashSkill(match.entrants[side].build.classId);
    if (!skill || !queueManualSkill(encounter, actor.id, skill.id, input.point ? { point: input.point } : undefined)) {
      control.feedback = 'Dash unavailable';
    }
    return;
  }
  const nearAim = !input.point || Math.hypot(input.point.gx - opponent.pos.gx, input.point.gy - opponent.pos.gy) <= 0.85;
  if (input.type === 'attack') {
    const rangedShot = input.point && actor.stats.range >= 2
      && (actor.caster || actor.archer || actor.gunner || actor.bard || actor.ninja || actor.alchemist || actor.anim.id === 'aegis-sage');
    if (!rangedShot && (!nearAim || !canBasicHitTarget(encounter, actor, opponent))) {
      control.feedback = nearAim ? 'Out of range' : 'Aim closer to the opponent';
      return;
    }
    control.duelAttackAim = rangedShot ? input.point : undefined;
    control.attackTargetId = opponent.id;
    control.attackUntil = encounter.timeMs + 250;
    return;
  }
  const id = match.entrants[side].build.skills[input.slot];
  if (!id) return;
  const point = input.point ?? opponent.pos;
  if (canAimFieldSkill(id) && !fieldAimPreview(encounter, actor, id, point)?.valid) {
    control.feedback = 'Out of cast range';
    return;
  }
  const projectileAim = input.point && DUEL_AIMED_PROJECTILES.has(id);
  if (!projectileAim && !canAimFieldSkill(id) && !canAimFieldAlly(id) && input.point && !nearAim
      && ['single', 'debuff'].includes(SKILL_BY_ID[id].category)) {
    control.feedback = 'Aim closer to the opponent';
    return;
  }
  const aim = projectileAim ? { point, enemyId: opponent.id } : canAimFieldSkill(id) ? { point }
    : canAimFieldAlly(id) ? { allyId: actor.id } : undefined;
  if (!queueManualSkill(encounter, actor.id, id, aim)) control.feedback = 'Skill unavailable';
}

export function stepDuelMatch(match: DuelMatch): void {
  if (match.result) return;
  if (match.countdownMs > 0) {
    if (match.resetPending) for (const { actor } of match.round.fighters) if (actor.hp <= 0) actor.stateMs += STEP_MS;
    match.countdownMs = Math.max(0, match.countdownMs - STEP_MS);
    if (match.countdownMs < 0.001) {
      match.countdownMs = 0;
      if (match.resetPending) {
        match.roundSeed = nextRandom(match.round.encounter.rngState).state;
        match.round = createDuelRound(match.map, match.roundSeed, match.entrants);
        match.roundNumber++;
        match.resetPending = false;
      }
    }
    return;
  }
  stepEncounter(match.round.encounter);
  match.remainingMs = Math.max(0, match.remainingMs - STEP_MS);
  const alive = match.round.fighters.map(({ actor }) => actor.hp > 0);
  const knockedOut = !alive[0] || !alive[1];
  if (alive[0] !== alive[1]) {
    const side = alive[0] ? 0 : 1;
    match.score[side]++;
    if (match.suddenDeath || match.score[side] >= match.settings.target) {
      match.result = { winner: side, reason: match.suddenDeath ? 'sudden-death' : 'kills' };
      return;
    }
  }
  if (!match.suddenDeath && match.remainingMs < 0.001) {
    match.remainingMs = 0;
    if (match.score[0] !== match.score[1]) {
      match.result = { winner: match.score[0] > match.score[1] ? 0 : 1, reason: 'time' };
      return;
    }
    match.suddenDeath = true;
  }
  if (knockedOut) {
    match.resetPending = true;
    match.countdownMs = DUEL_COUNTDOWN_MS;
  }
}

export interface DuelFrame {
  round: number;
  timeMs: number;
  score: [number, number];
  remainingMs: number;
  countdownMs: number;
  suddenDeath: boolean;
  pauseUntil: number | null;
  waitingForArena?: boolean;
  result: DuelResult | null;
  actors: (Omit<Combatant, 'anim'> & { anim?: Combatant['anim'] })[];
  projectiles: Encounter['projectiles'];
  events: EncounterEvent[];
  feedback: [string, string];
}

export function duelFrame(match: DuelMatch, pauseUntil: number | null, events: EncounterEvent[]): DuelFrame {
  const { encounter, fighters, controls } = match.round;
  return {
    round: match.roundNumber, timeMs: encounter.timeMs, score: [...match.score], remainingMs: match.remainingMs,
    countdownMs: match.countdownMs, suddenDeath: match.suddenDeath, result: match.result, pauseUntil,
    actors: encounter.actors.map(({ anim, ...actor }) => ({ ...actor, anim: actor.summon ? anim : undefined })),
    projectiles: encounter.projectiles, events, feedback: [
      controls.get(fighters[0].actor.id)!.feedback, controls.get(fighters[1].actor.id)!.feedback,
    ],
  };
}

