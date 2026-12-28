import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, LEVELS, levelSetup } from './dungeon';
import { createEncounter, resolveEnemyAreaHit, stepEncounter, type Combatant, type Encounter } from './encounter';
import { generateFields } from './fields';
import { createFieldsEncounter, fieldStageMonsterLevelRange, stepFieldsEncounter } from './fieldsEncounter';
import { getFieldStageDef } from './fieldStages';
import {
  effectiveDropRate,
  levelGapDamagePct,
  levelGapDropPct,
  lootLevelForMonster,
  MIN_DROP_CHANCE,
  monsterDropFactorPct,
  syncLevelGapTroopLevels,
} from './levelDifference';
import { fieldEquipDropRates } from './equipmentDrops';
import { MONSTERS, rollDropsFromTable } from './monsters';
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
    [-100, 100, 40], [-30, 100, 40], [-29, 100, 60], [-15, 100, 60],
    [-14, 100, 75], [-10, 100, 75], [-9, 100, 90], [-6, 100, 90],
    [-5, 100, 100], [-1, 100, 100], [0, 100, 100], [1, 100, 100], [5, 100, 100],
    [6, 90, 110], [9, 90, 110], [10, 75, 125], [14, 75, 125],
    [15, 60, 200], [29, 60, 200], [30, 40, 300], [100, 40, 300],
  ])('uses the correct percentages at gap %i', (gap, outgoing, incoming) => {
    expect(levelGapDamagePct(gap)).toEqual([outgoing, incoming]);
    const { enc, warden, monster } = fight();
    monster.monsterLevel = 110 + gap;
    expect(hit(enc, warden, monster)).toBe(outgoing);
    expect(hit(enc, monster, warden)).toBe(incoming);
  });

  it('exempts bosses (field, mini, mvp) from over-leveling damage reduction while keeping under-leveling boosts', () => {
    const { enc, warden, monster } = fight();
    warden.stats.troopLevel = 110;
    for (const bossKind of ['field', 'mini', 'mvp'] as const) {
      monster.boss = bossKind;
      // Hero is 30 levels above boss -> boss still deals 100%, hero deals 100%
      monster.monsterLevel = 80;
      expect(hit(enc, monster, warden)).toBe(100);
      expect(hit(enc, warden, monster)).toBe(100);
      // Boss is 15 levels above hero -> boss still gets 200% boost, hero deals 60%
      monster.monsterLevel = 125;
      expect(hit(enc, monster, warden)).toBe(200);
      expect(hit(enc, warden, monster)).toBe(60);
    }
  });

  it('floors positive post-armor hits at 1 damage before shields when reduced by level gap', () => {
    const { enc, warden, monster } = fight();
    warden.stats.troopLevel = 110;
    warden.stats.def = 99;
    monster.monsterLevel = 50; // gap -60 -> 40%
    // 100 - 99 = 1 after armor; 1 * 40% = 0.4 -> floored to 1
    expect(hit(enc, monster, warden, 100)).toBe(1);
    // Shield still absorbs that floored 1 damage
    warden.shield = { amount: 5, untilMs: 1000, skillId: 'priest-sanctuary' };
    expect(hit(enc, monster, warden, 100)).toBe(0);
    expect(warden.shield?.amount).toBe(4);
  });

  it('preserves boss exemption for a despawned boss projectile when outleveled', () => {
    const { enc, warden, monster } = fight();
    warden.stats.troopLevel = 110;
    monster.monsterLevel = 80; // gap -30 -> 40% for normal, 100% for boss
    enc.projectiles.push(
      { id: enc.nextProjectileId++, attackId: enc.nextAttackId++, source: monster.id,
        releasedMonsterLevel: monster.monsterLevel, releasedMonsterBoss: false, target: warden.id,
        kind: 'cryowisp', visual: 'ice-lance', skillId: 'cryowisp-ice-lance', speed: 6, undeadMul: 1,
        pos: { ...warden.pos }, travelled: 0, lifetimeMs: 3000, damage: 100, critChancePct: 0, critDamagePct: 100 },
      { id: enc.nextProjectileId++, attackId: enc.nextAttackId++, source: monster.id,
        releasedMonsterLevel: monster.monsterLevel, releasedMonsterBoss: true, target: warden.id,
        kind: 'cryowisp', visual: 'ice-lance', skillId: 'cryowisp-ice-lance', speed: 6, undeadMul: 1,
        pos: { ...warden.pos }, travelled: 0, lifetimeMs: 3000, damage: 100, critChancePct: 0, critDamagePct: 100 },
    );
    enc.actors = enc.actors.filter((actor) => actor !== monster);
    stepEncounter(enc);
    expect(warden.hp).toBe(1000 - 40 - 100);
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

describe('drop-rate level penalty', () => {
  it.each([
    [50, 50], [30, 50],
    [29, 60], [15, 60],
    [14, 75], [10, 75],
    [9, 90], [6, 90],
    [5, 100], [1, 100], [0, 100], [-1, 100], [-10, 100],
    [-11, 75], [-14, 75],
    [-15, 50], [-40, 50],
  ])('returns %i%% drop factor at player-monster diff %i', (diff, expected) => {
    expect(levelGapDropPct(diff)).toBe(expected);
  });

  it('applies server cap first, then drop factor with 0.001% floor, then Drop Manual bonus', () => {
    // 0% stays 0%
    expect(effectiveDropRate(0, 2, 50, 2)).toBe(0);
    // 0.01% card at 50% penalty = 0.005%
    expect(effectiveDropRate(0.0001, 1, 50, 1)).toBeCloseTo(0.00005, 8);
    // 10% item at 75% penalty = 7.5%
    expect(effectiveDropRate(0.1, 1, 75, 1)).toBeCloseTo(0.075, 8);
    // Tiny rate never drops below 0.001% (0.00001)
    expect(effectiveDropRate(0.000015, 1, 50, 1)).toBe(MIN_DROP_CHANCE);
    // Server rate clamps to 100% before penalty, then Drop Manual applies after penalty
    expect(effectiveDropRate(1, 2, 50, 1)).toBeCloseTo(0.5, 8);
    expect(effectiveDropRate(1, 2, 50, 1.5)).toBeCloseTo(0.75, 8);
    expect(effectiveDropRate(1, 2, 50, 2)).toBe(1);
  });

  it('credits the top damage dealer (including summons), ties to higher level, and falls back to highest living hero', () => {
    const { enc, warden, wizard, monster } = fight();
    monster.monsterLevel = 60;
    warden.stats.troopLevel = 70; // +10 -> 75%
    wizard.stats.troopLevel = 95; // +35 -> 50%

    // Fallback with no recorded damage: highest living hero (wizard Lv. 95 -> 50%)
    expect(lootLevelForMonster(enc, monster)).toBe(95);
    expect(monsterDropFactorPct(enc, monster)).toBe(50);

    // Warden deals more damage -> Warden's level counts (70 -> +10 -> 75%)
    hit(enc, warden, monster, 120);
    hit(enc, wizard, monster, 50);
    expect(lootLevelForMonster(enc, monster)).toBe(70);
    expect(monsterDropFactorPct(enc, monster)).toBe(75);

    // Exact damage tie breaks to higher level (wizard Lv. 95 -> 50%)
    hit(enc, wizard, monster, 70);
    expect(lootLevelForMonster(enc, monster)).toBe(95);
    expect(monsterDropFactorPct(enc, monster)).toBe(50);

    // Summon damage is credited to its owner (warden)
    const summon: Combatant = {
      ...warden,
      id: 'warden-summon',
      summon: { owner: warden.id, ultimate: false, until: 10_000, power: 1 },
    };
    enc.actors.push(summon);
    hit(enc, summon, monster, 10);
    expect(lootLevelForMonster(enc, monster)).toBe(70);
    expect(monsterDropFactorPct(enc, monster)).toBe(75);

    // Refreshed saved level overrides combat stat snapshot
    syncLevelGapTroopLevels(enc, (id) => (id === warden.id ? 62 : undefined));
    expect(lootLevelForMonster(enc, monster)).toBe(62);
    expect(monsterDropFactorPct(enc, monster)).toBe(100);
  });

  it('exempts bosses (field, mini, mvp) and unlevelled monsters from drop penalties', () => {
    const { enc, warden, monster } = fight();
    warden.stats.troopLevel = 99;
    monster.monsterLevel = 10;
    hit(enc, warden, monster, 100);

    monster.boss = null;
    expect(monsterDropFactorPct(enc, monster)).toBe(50);

    for (const bossKind of ['field', 'mini', 'mvp'] as const) {
      monster.boss = bossKind;
      expect(monsterDropFactorPct(enc, monster)).toBe(100);
    }

    monster.boss = null;
    monster.monsterLevel = undefined;
    expect(monsterDropFactorPct(enc, monster)).toBe(100);
  });

  it('reduces regular monster & equipment drop rolls while leaving boss equipment drops untouched', () => {
    const table = [{ itemId: 'bone', name: 'Bone', rarity: 'common' as const, dropRate: 1, minQty: 1, maxQty: 1 }];
    let fullHits = 0;
    let halfHits = 0;
    for (let seed = 1; seed <= 200; seed++) {
      fullHits += rollDropsFromTable(table, seed, true, 0, 1, 100).drops.length;
      halfHits += rollDropsFromTable(table, seed, true, 0, 1, 50).drops.length;
    }
    expect(fullHits).toBe(200);
    expect(halfHits).toBeGreaterThan(70);
    expect(halfHits).toBeLessThan(130);

    const regFull = fieldEquipDropRates('fields', 4, false, 1, 100, 1);
    const regHalf = fieldEquipDropRates('fields', 4, false, 1, 50, 1);
    expect(regHalf.common).toBeCloseTo(regFull.common * 0.5, 8);
    expect(regHalf.legendary).toBeCloseTo(regFull.legendary * 0.5, 8);

    // Bosses stay at 100% even if a lower dropFactorPct is passed
    const bossFull = fieldEquipDropRates('fields', 5, true, 1, 100, 1);
    const bossPassedHalf = fieldEquipDropRates('fields', 5, true, 1, 50, 1);
    expect(bossPassedHalf).toEqual(bossFull);

    const range = fieldStageMonsterLevelRange('fields', 1);
    expect(range).not.toBeNull();
    expect(range!.min).toBeGreaterThan(0);
    expect(range!.max).toBeGreaterThanOrEqual(range!.min);
  });
});
