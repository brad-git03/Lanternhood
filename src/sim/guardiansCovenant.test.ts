import { describe, expect, it } from 'vitest';
import { CRUSADER_REWORK, GUARDIANS_COVENANT, LEGACY_DIVINE_RETRIBUTION } from './crusaderSkills';
import { createClassCombatant, createSkillDemo, queueManualSkill, resolveEnemyAreaHit, stepEncounter } from './encounter';
import { createProgression, normalizeProgression } from './progression';
import { CRYPT_ROOM } from './room';

const room = { ...CRYPT_ROOM, walls: [] };

function covenant() {
  const demo = createSkillDemo('crusader', GUARDIANS_COVENANT, room);
  const { encounter: enc } = demo;
  const [crusader, ally] = enc.actors;
  crusader.cooldownMs = 0;
  for (const actor of enc.actors) {
    actor.stats = { ...actor.stats, maxHp: 200, def: 0, mdef: 0, element: 'neutral', aggroRange: 0 };
    actor.hp = actor.stats.maxHp;
  }
  return { enc, crusader, ally };
}

describe("Guardian's Covenant", () => {
  it('casts without an enemy and shields nearby allies for the aura duration', () => {
    const { enc, crusader, ally } = covenant();
    expect(queueManualSkill(enc, crusader.id, GUARDIANS_COVENANT)).toBe(true);
    for (let i = 0; i < 60; i++) stepEncounter(enc);
    const cast = enc.events.find((event) => event.type === 'covenant-cast')!;
    expect(cast.untilMs - cast.t).toBeCloseTo(CRUSADER_REWORK.covenantDurationMs);
    expect(ally.shield).toMatchObject({ skillId: GUARDIANS_COVENANT, amount: 12 });
  });

  it('intercepts post-shield damage up to the cap and stops outside the aura', () => {
    const { enc, crusader, ally } = covenant();
    expect(queueManualSkill(enc, crusader.id, GUARDIANS_COVENANT)).toBe(true);
    for (let i = 0; i < 60; i++) stepEncounter(enc);
    const enemy = createClassCombatant({
      id: 'enemy', classId: 'rogue', team: 'crypt', pos: { gx: 3, gy: 0 }, facing: 'nw',
    });
    enc.actors.push(enemy);
    resolveEnemyAreaHit(enc, enemy, ally, 'test-hit', enc.nextAttackId++, 100);
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'covenant-intercept', ally: ally.id, amount: 22 }));
    expect(crusader.guardiansCovenant?.remainingCap).toBe(28);
    ally.pos = { gx: crusader.pos.gx + 5, gy: crusader.pos.gy };
    resolveEnemyAreaHit(enc, enemy, ally, 'test-hit', enc.nextAttackId++, 100);
    expect(crusader.guardiansCovenant?.remainingCap).toBe(28);
    expect(enc.events.filter((event) => event.type === 'covenant-intercept')).toHaveLength(1);
  });

  it('migrates the retired ward rank and active slot to Covenant', () => {
    const save = createProgression();
    save.skillLevels = { [LEGACY_DIVINE_RETRIBUTION]: 3 };
    save.troopProgress.crusader.activeSkillSlots = [LEGACY_DIVINE_RETRIBUTION, null, null];
    const migrated = normalizeProgression(save);
    expect(migrated.skillLevels).toEqual({ [GUARDIANS_COVENANT]: 3 });
    expect(migrated.troopProgress.crusader.activeSkillSlots).toEqual([GUARDIANS_COVENANT, null, null]);
  });
});
