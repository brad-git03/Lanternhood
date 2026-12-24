import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, LEVELS, levelSetup } from './dungeon';
import { createEncounter, resolveEnemyAreaHit, stepEncounter, type Combatant, type Encounter } from './encounter';
import { generateFields } from './fields';
import { createFieldsEncounter, stepFieldsEncounter } from './fieldsEncounter';
import { getFieldStageDef } from './fieldStages';
import { levelGapDamagePct, syncLevelGapTroopLevels } from './levelDifference';
import { MONSTERS } from './monsters';
import { createProgression } from './progression';

function fight() {
  const enc = createEncounter(levelSetup(1), { requireUnlockedSkills: true });
  const [warden, wizard] = enc.actors;
  const monster = enc.actors.find((actor) => actor.team === 'crypt')!;
  monster.monsterLevel = 115;
  for (const actor of enc.actors) {
    actor.stats = { ...actor.stats, maxHp: 1000, def: 0, mdef: 0, critChancePct: 0, moveSpeed: 0, element: 'neutral' };
    actor.hp = 1000;
    actor.cooldownMs = 60_000;
  }
  warden.stats.troopLevel = 110;
  wizard.stats.troopLevel = 100;
  return { enc, warden, wizard, monster };
}

function hit(enc: Encounter, attacker: Combatant, target: Combatant, damage = 100): number {
  const before = target.hp;
  resolveEnemyAreaHit(enc, attacker, target, 'level-gap-test', enc.nextAttackId++, damage);
  return before - target.hp;
}

describe('monster level differences', () => {
  it.each([
    [-1, 100, 100], [0, 100, 100], [1, 100, 100], [5, 100, 100],
    [6, 90, 110], [9, 90, 110], [10, 75, 125], [14, 75, 125],
    [15, 60, 200], [29, 60, 200], [30, 40, 300], [100, 40, 300],
  ])('uses the correct percentages at gap %i', (gap, outgoing, incoming) => {
    expect(levelGapDamagePct(gap)).toEqual([outgoing, incoming]);
    const { enc, warden, monster } = fight();
    monster.monsterLevel = 110 + gap;
    expect(hit(enc, warden, monster)).toBe(outgoing);
    expect(hit(enc, monster, warden)).toBe(incoming);
  });

  it('compares the same monster against each troop and gives an unlevelled enemy normal damage', () => {
    const { enc, warden, wizard, monster } = fight();
    expect(hit(enc, warden, monster)).toBe(100);
    expect(hit(enc, wizard, monster)).toBe(60);
    expect(hit(enc, monster, warden)).toBe(100);
    expect(hit(enc, monster, wizard)).toBe(200);
    monster.monsterLevel = undefined;
    expect(hit(enc, wizard, monster)).toBe(100);
    expect(hit(enc, monster, wizard)).toBe(100);
  });

  it('scales the damage after armor and guard, then lets the shield absorb the result', () => {
    const { enc, wizard, monster } = fight();
    wizard.stats.def = 40;
    wizard.guard = { reduction: 0.25, untilMs: 1000 };
    wizard.shield = { amount: 50, untilMs: 1000, skillId: 'priest-sanctuary' };
    expect(hit(enc, monster, wizard)).toBe(40); // (100 - 40) × 0.75 × 2 - 50
    expect(wizard.shield).toBeNull();
  });

  it('uses the refreshed level for a projectile already in flight and the next periodic tick', () => {
    const { enc, wizard, monster } = fight();
    wizard.stats.troopLevel = 109;
    function prepareHits() {
      enc.projectiles.push({ id: enc.nextProjectileId++, attackId: enc.nextAttackId++, source: wizard.id,
        target: monster.id, kind: 'wizard', visual: 'wizard', skillId: 'level-gap-test', speed: 6,
        undeadMul: 1, pos: { ...monster.pos }, travelled: 0, lifetimeMs: 3000,
        damage: 100, critChancePct: 0, critDamagePct: 100 });
      monster.bleed = { source: wizard.id, skillId: 'level-gap-test', damage: 100, nextTickMs: enc.timeMs, untilMs: enc.timeMs };
    }
    prepareHits();
    stepEncounter(enc);
    expect(monster.hp).toBe(820);

    prepareHits();
    syncLevelGapTroopLevels(enc, (id) => id === wizard.id ? 110 : undefined);
    stepEncounter(enc);
    expect(monster.hp).toBe(620);
    expect(wizard.stats.troopLevel).toBe(109);
  });

  it('keeps the monster bracket for a projectile whose caster has despawned', () => {
    const { enc, wizard, monster } = fight();
    enc.projectiles.push({ id: enc.nextProjectileId++, attackId: enc.nextAttackId++, source: monster.id,
      releasedMonsterLevel: monster.monsterLevel, target: wizard.id, kind: 'cryowisp', visual: 'ice-lance',
      skillId: 'cryowisp-ice-lance', speed: 6, undeadMul: 1, pos: { ...wizard.pos }, travelled: 0,
      lifetimeMs: 3000, damage: 100, critChancePct: 0, critDamagePct: 100 });
    enc.actors = enc.actors.filter((actor) => actor !== monster);
    stepEncounter(enc);
    expect(wizard.hp).toBe(800);
  });

  it('gives every Crypt monster a level and raises the levels in higher difficulties', () => {
    for (const floor of LEVELS) {
      const waves = DIFFICULTIES.map((difficulty) => levelSetup(floor.level, difficulty).waves!);
      const [normal, hard, nightmare] = waves.map((difficultyWaves) => difficultyWaves.flat());
      for (let i = 0; i < normal.length; i++) {
        expect(normal[i].monsterLevel).toBeGreaterThan(0);
        expect(hard[i].monsterLevel).toBeGreaterThan(normal[i].monsterLevel!);
        expect(nightmare[i].monsterLevel).toBeGreaterThan(hard[i].monsterLevel!);
      }
    }
    expect(levelSetup(1).waves!.flat().every((spawn) => spawn.monsterLevel! <= 6)).toBe(true);
  });

  it('awards the same wilds EXP for killing the same monster with or without the gap', () => {
    const results = [1, 100].map((level) => {
      const fields = createFieldsEncounter(createProgression(), generateFields(42), 42, 42, 1);
      const enc = fields.encounter;
      const hero = enc.actors.find((actor) => actor.team === 'hero')!;
      const monster = enc.actors.find((actor) => actor.team === 'crypt')!;
      expect(monster.monsterLevel).toBeGreaterThan(0);
      monster.monsterLevel = level;
      hit(enc, hero, monster, 1000);
      stepFieldsEncounter(fields);
      return fields.pendingXp;
    });
    expect(results[0]).toBeGreaterThan(0);
    expect(results[1]).toBe(results[0]);
  });

  it('awards wilds EXP from monsters.config.json scaled by field stage xpScale', () => {
    const stage = 3 as const;
    const fields = createFieldsEncounter(createProgression(), generateFields(42), 42, 42, stage);
    const enc = fields.encounter;
    const hero = enc.actors.find((actor) => actor.team === 'hero')!;
    const monster = enc.actors.find((actor) => actor.team === 'crypt' && actor.monster)!;
    const expected = Math.round(MONSTERS[monster.monster!].exp * getFieldStageDef(stage).xpScale);
    hit(enc, hero, monster, 10_000);
    stepFieldsEncounter(fields);
    expect(fields.pendingXp).toBe(expected);
  });
});
