import animation from '../../assets/monsters/training-dummy/training-dummy-animation.json';
import { generateBossArena, type BossArenaMap } from './bossRaidArena';
import type { ActorAnimDef } from './clips';
import { createEncounter, createTrainingTarget, STEP_MS, stepEncounter } from './encounter';
import { facingFromGridDelta } from './iso';
import { equippedActiveSkillsMap, getTroopProgress, type Progression } from './progression';
import { cellCenter, CRYPT_ROOM } from './room';
import { currentTroopRoster, MAX_ACTIVE_PARTY } from './shop';
import { deriveStats, ROSTER, WARDEN_TROOP } from './troops';

const idle = animation.clips.idle as ActorAnimDef['clips']['idle'];
export const TRAINING_DUMMY_ANIM: ActorAnimDef = {
  ...animation,
  rowOrder: animation.rowOrder as ActorAnimDef['rowOrder'],
  clips: { idle, walk: idle, attack: idle, death: idle },
};

export const DUMMY_TEST_LIMIT = MAX_ACTIVE_PARTY;
export const DUMMY_DURATIONS = [null, 30_000, 60_000, 120_000] as const;
export type DummyDuration = typeof DUMMY_DURATIONS[number];

export function dummyRoster(p: Progression) {
  const roster = new Map<string, { id: string; name: string; count: number }>();
  for (const { id, name, count } of currentTroopRoster(p)) {
    roster.set(id, { id, name, count: (roster.get(id)?.count ?? 0) + count });
  }
  return [...roster.values()].flatMap(({ id, name, count }) =>
    Array.from({ length: Math.min(count, DUMMY_TEST_LIMIT) }, (_, index) => ({
      key: `${id}:${index + 1}`, id, name: count > 1 ? `${name} #${index + 1}` : name,
    })),
  );
}

export function defaultDummyLineup(p: Progression): string[] {
  const seen = new Map<string, number>();
  return p.activeParty.slice(0, DUMMY_TEST_LIMIT).map((id) => {
    const number = (seen.get(id) ?? 0) + 1;
    seen.set(id, number);
    return `${id}:${number}`;
  });
}

export function createDummyArena(seed: number): BossArenaMap {
  const arena = generateBossArena('fields', seed);
  return {
    ...arena,
    bossSpawn: { gx: 15, gy: 15 },
    troopSlots: [
      { gx: 12, gy: 17 }, { gx: 14, gy: 18 }, { gx: 15, gy: 19 },
      { gx: 17, gy: 19 }, { gx: 11, gy: 15 }, { gx: 12, gy: 13 },
    ],
  };
}

export function createDummyTarget(arena: BossArenaMap) {
  return createTrainingTarget(TRAINING_DUMMY_ANIM, cellCenter(arena.bossSpawn.gx, arena.bossSpawn.gy), 'sw');
}

interface DamageStats {
  damage: number;
  hits: number;
  crits: number;
}

interface CharacterDamage extends DamageStats {
  name: string;
  skills: Map<string, DamageStats>;
}

export interface DummyTest {
  encounter: ReturnType<typeof createEncounter>;
  durationMs: DummyDuration;
  elapsedMs: number;
  running: boolean;
  steps: number;
  consumedEvents: number;
  damage: number;
  characters: Map<string, CharacterDamage>;
}

export function createDummyTest(p: Progression, arena: BossArenaMap, lineup: readonly string[], durationMs: DummyDuration): DummyTest | undefined {
  if (lineup.length < 1 || lineup.length > DUMMY_TEST_LIMIT || new Set(lineup).size !== lineup.length ||
      !DUMMY_DURATIONS.includes(durationMs)) return;
  const roster = new Map(dummyRoster(p).map((member) => [member.key, member]));
  const selected = lineup.flatMap((key) => {
    const member = roster.get(key);
    return member ? [member] : [];
  });
  if (selected.length !== lineup.length) return;

  const stats = Object.fromEntries(ROSTER.map((troop) => {
    const prog = getTroopProgress(p, troop.id);
    return [troop.id, deriveStats(troop, prog.attributes, p.equipped[troop.id], p.customEquipStats, p.itemTemper, p, prog.level)];
  }));
  const party = selected.filter((member) => member.id !== 'home-recruits');
  const seed = p.worldSeed ?? 1;
  const encounter = createEncounter({
    id: TRAINING_DUMMY_ANIM.id,
    label: 'Dummy Test',
    warden: { pos: cellCenter(arena.troopSlots[0].gx, arena.troopSlots[0].gy), facing: 'ne' },
    waves: [],
  }, {
    room: {
      ...CRYPT_ROOM,
      id: 'dummytest',
      ...arena.grid,
      projection: { originX: arena.size * 32, originY: 0, halfW: 32, halfH: 16 },
      world: { width: arena.size * 64, height: arena.size * 32 },
    },
    seed,
    activeParty: party.map(({ id }) => id),
    recruits: selected.length - party.length,
    heroStats: stats[WARDEN_TROOP.id],
    troopStats: stats,
    troopWeapons: Object.fromEntries(Object.entries(p.equipped).map(([id, gear]) => [id, gear.weapon])),
    skillLevels: p.skillLevels,
    requireUnlockedSkills: true,
    equippedActiveSkills: equippedActiveSkillsMap(p),
  });
  // The encounter's empty-party fallback supplies a Warden for the lobby.
  if (!party.length) encounter.actors.shift();
  const target = createDummyTarget(arena);
  const orderedMembers = [...party, ...selected.filter(({ id }) => id === 'home-recruits')];
  const characters = new Map(encounter.actors.map((actor, index) => {
    const member = orderedMembers[index];
    const slot = arena.troopSlots[lineup.indexOf(member.key)];
    actor.pos = cellCenter(slot.gx, slot.gy);
    actor.facing = facingFromGridDelta(target.pos.gx - actor.pos.gx, target.pos.gy - actor.pos.gy, actor.facing);
    return [actor.id, { name: member.name, damage: 0, hits: 0, crits: 0, skills: new Map<string, DamageStats>() }];
  }));
  encounter.actors.push(target);
  return { encounter, durationMs, running: true, steps: 0, elapsedMs: 0, consumedEvents: 0, damage: 0, characters };
}

export function stepDummyTest(test: DummyTest): void {
  if (!test.running) return;
  stepEncounter(test.encounter, STEP_MS);
  test.elapsedMs = ++test.steps * 1000 / 60;
  const events = test.encounter.events;
  for (; test.consumedEvents < events.length; test.consumedEvents++) {
    const event = events[test.consumedEvents];
    if (event.type !== 'hit' && event.type !== 'bleed-tick') continue;
    if (event.target !== TRAINING_DUMMY_ANIM.id) continue;
    const row = test.characters.get(event.type === 'hit' ? event.attacker : event.source);
    if (!row) continue;
    const damage = event.type === 'hit' ? event.hpLost : event.damage;
    const hit = event.type === 'hit';
    const crit = hit && event.critical;
    const key = event.skillId ?? 'basic';
    const skill = row.skills.get(key) ?? { damage: 0, hits: 0, crits: 0 };
    skill.damage += damage;
    row.damage += damage;
    test.damage += damage;
    if (hit) {
      skill.hits++;
      row.hits++;
    }
    if (crit) {
      skill.crits++;
      row.crits++;
    }
    row.skills.set(key, skill);
  }
  if (test.durationMs !== null && test.elapsedMs >= test.durationMs) test.running = false;
}
