import { describe, expect, it } from 'vitest';
import {
  ARENA_CLASSES, ARENA_LIMIT_MS, ARENA_SLOTS, arenaDamage, arenaReport, arenaSkills, arenaWeapons,
  createArenaBattle, runArenaBattle, stepArenaBattle, type ArenaBuild, type ArenaSetup,
} from './battleArena';
import { BATTLE_ARENA_SIZE, generateBattleArenaMap } from './battleArenaMap';
import type { LiveClassId } from './encounter';
import { findPath } from './pathing';
import { SKILL_BY_ID } from './skills';

const fighter = (classId: LiveClassId, slot = 0): ArenaBuild => ({
  classId, slot, weaponId: arenaWeapons(classId)[0].id,
  activeSkills: arenaSkills(classId).slice(0, 3).map(({ id }) => id),
});
const wizard = fighter('wizard');
const setup: ArenaSetup = {
  seed: 42, mapSeed: 19,
  A: [{ ...wizard, activeSkills: ['wizard-firebolt', 'wizard-frost-nova', 'wizard-ignite'] }, fighter('priest', 1)],
  B: [{ ...wizard, weaponId: arenaWeapons('wizard')[1].id, overrides: { maxHp: 300, moveSpeed: 2.1 },
    activeSkills: ['wizard-storm-rain', 'wizard-heavens-wrath', 'wizard-meteor-storm'] }],
};

describe('Battle Arena', () => {
  it('equips independently selected skills, weapons and stat overrides on both sides', () => {
    const battle = runArenaBattle(setup);
    expect(battle.fighters.map(({ label }) => label)).toEqual(['A1', 'A2', 'B1']);
    expect(battle.fighters[2].actor.stats).toMatchObject({ maxHp: 300, moveSpeed: 2.1 });
    expect(battle.fighters[2].actor.equippedWeaponId).toBe(setup.B[0].weaponId);
    for (const { actor, activeSkills } of battle.fighters) {
      expect(actor.skillStates?.filter((state) => SKILL_BY_ID[state.skillId]?.kind === 'active')
        .map((state) => state.skillId)).toEqual(activeSkills);
      for (const event of battle.encounter.events) {
        if (event.type === 'skill-activate' && event.actor === actor.id && SKILL_BY_ID[event.skillId]?.kind === 'active') {
          expect(activeSkills).toContain(event.skillId);
        }
      }
    }
    expect(battle.encounter.events.some((event) => event.type === 'hit')).toBe(true);
  });

  it('provides a weapon and three active skills for every playable class', () => {
    for (const troop of ARENA_CLASSES) {
      const build = fighter(troop.id);
      const battle = createArenaBattle({ ...setup, B: [build] });
      expect(battle.fighters[2].actor.equippedWeaponId).toBe(build.weaponId);
    }
  });

  it('keeps chosen builds across repeat, new seed and switched starting sides', () => {
    const battle = runArenaBattle(setup);
    expect(arenaReport(runArenaBattle(setup))).toEqual(arenaReport(battle));
    const swapped = createArenaBattle({ ...setup, seed: 0, flipped: true });
    expect(swapped.fighters.map(({ weaponId, stats }) => ({ weaponId, stats })))
      .toEqual(battle.fighters.map(({ weaponId, stats }) => ({ weaponId, stats })));
    expect(swapped.fighters[0].actor.team).toBe('crypt');
    expect(swapped.fighters[0].actor.pos.gx).toBeGreaterThan(swapped.fighters[2].actor.pos.gx);
    expect(swapped.map).toEqual(battle.map);
  });

  it('generates mirrored seeded terrain with walkable routes between every spawn', () => {
    const map = generateBattleArenaMap(19);
    expect(generateBattleArenaMap(19)).toEqual(map);
    expect(generateBattleArenaMap(20).grid.walls).not.toEqual(map.grid.walls);
    const middle = { gx: 12, gy: 12 };
    for (const { gx, gy } of ARENA_SLOTS) {
      const west = { gx: Math.floor(gx), gy: Math.floor(gy) };
      const east = { gx: BATTLE_ARENA_SIZE - 1 - west.gx, gy: west.gy };
      expect(findPath(map.grid, west, middle)).toBeTruthy();
      expect(findPath(map.grid, east, middle)).toBeTruthy();
    }
    for (const wall of map.grid.walls) {
      expect(map.props.has(`${BATTLE_ARENA_SIZE - 1 - wall.gx},${wall.gy}`)).toBe(true);
    }
  });

  it('ranks both teams by real opposing damage and excludes overkill', () => {
    const battle = createArenaBattle(setup);
    const [a1, a2, b1] = battle.fighters.map(({ actor }) => actor.id);
    battle.encounter.events.push(
      { type: 'hit', t: 20, attackId: 1, attacker: a1, target: b1, damage: 300, hpLost: 45, hpAfter: 0, critical: false },
      { type: 'hit', t: 20, attackId: 2, attacker: a1, target: a2, damage: 10, hpLost: 10, hpAfter: 20, critical: false },
      { type: 'bleed-tick', t: 21, source: b1, target: a1, damage: 12, hpAfter: 0 },
      { type: 'hit', t: 22, attackId: 3, attacker: a2, target: b1, damage: 8, hpLost: 8, hpAfter: 0, critical: false },
    );
    const damage = arenaDamage(battle);
    expect(damage.rows.map(({ actorId }) => actorId)).toEqual([a1, b1, a2]);
    expect(damage.totals).toEqual({ A: 53, B: 12 });
  });

  it('keeps fighting with a surviving teammate and handles both kinds of draw', () => {
    const battle = createArenaBattle(setup);
    for (const { actor } of battle.fighters) {
      actor.stats.aggroRange = 0;
      actor.stats.moveSpeed = 0;
      actor.cooldownMs = ARENA_LIMIT_MS + 1000;
    }
    battle.fighters[0].actor.hp = 0;
    battle.fighters[0].actor.state = 'dead';
    stepArenaBattle(battle);
    expect(battle.result).toBeNull();
    while (!battle.result) stepArenaBattle(battle);
    expect(battle.result).toEqual({ winner: null, reason: 'timeout', durationMs: ARENA_LIMIT_MS });
    const knockout = createArenaBattle(setup);
    for (const { actor } of knockout.fighters) { actor.hp = 0; actor.state = 'dead'; }
    stepArenaBattle(knockout);
    expect(knockout.result).toMatchObject({ winner: null, reason: 'double-knockout' });
  });

  it('validates skills, weapon compatibility, positions, stats and Equal Power', () => {
    expect(() => createArenaBattle({ ...setup, A: [{ ...wizard, activeSkills: ['wizard-firebolt', 'wizard-firebolt', 'warden-lantern-guard'] }] }))
      .toThrow(/three distinct skills|three distinct active skills/);
    expect(() => createArenaBattle({ ...setup, A: [{ ...wizard, weaponId: 'missing' }] })).toThrow(/compatible weapon/);
    expect(() => createArenaBattle({ ...setup, A: [wizard, wizard] })).toThrow(/distinct starting positions/);
    expect(() => createArenaBattle({ ...setup, A: [{ ...wizard, overrides: { maxHp: -1 } }] })).toThrow(/Max HP/);
    expect(() => createArenaBattle({ ...setup, equalPower: true })).toThrow(/matching totals/);
    expect(createArenaBattle({ ...setup, equalPower: true, A: [wizard], B: [wizard] }).combatPower)
      .toEqual({ A: expect.any(Number), B: expect.any(Number) });
  });
});
