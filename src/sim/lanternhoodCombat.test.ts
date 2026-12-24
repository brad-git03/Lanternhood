import { describe, expect, it } from 'vitest';
import { createClassCombatant, createEncounter, queueManualSkill, stepEncounter, troopHealth } from './encounter';
import { buildTroopSkillTree } from './skillTree';
import { LANTERN_CLASSES, type LanternClass } from './class/lanternhood';
import { LANTERN_CAPS, lanternChill, lanternDeath, lanternDr, summonHaste } from './lanternhoodCombat';
import { SKILL_BY_ID } from './skills';
import { DREAD_SKULL, dreadSkullContact, dreadSkullDestination } from './dreadSkull';

function setup(id: LanternClass, ...skills: string[]) {
  return setupAtLevel(id, 1, ...skills);
}

function setupAtLevel(id: LanternClass, level: number, ...skills: string[]) {
  const base = { maxHp: 100, maxMp: 100, mpRegenPerSec: 0, magicAttack: 40,
    hit: 100, flee: 0, critChancePct: 0, castSpeedPct: 0, aggroRange: 15, recoveryMs: 180 };
  const levels = Object.fromEntries(skills.map(name => [id + '-' + name, level]));
  const enc = createEncounter({
    id: 'lanternhood-test', label: 'Lanternhood test',
    warden: { pos: { gx: 0.5, gy: 0.5 }, facing: 'se' },
    waves: [[{
      id: 'target', kind: 'zombie', facing: 'nw', pos: { gx: 3.5, gy: 1.5 },
      stats: { ...base, maxHp: 9999, aggroRange: 0, element: 'neutral', def: 0, mdef: 0 },
    }]],
  }, { skillMode: 'manual', skillLevels: levels });
  const hero = createClassCombatant({ id, classId: id, team: 'hero',
    pos: { gx: 0.5, gy: 1.5 }, facing: 'se', stats: base, skillLevels: levels });
  const target = enc.actors.find(actor => actor.id === 'target')!;
  enc.actors = [hero, target];
  const step = (ms: number) => { for (let t = 0; t < ms; t += 10) stepEncounter(enc, 10); };
  const cast = (action: string, time = 1000) => {
    expect(queueManualSkill(enc, hero.id, id + '-' + action)).toBe(true);
    step(time);
  };
  const summons = () => enc.actors.filter(a => a.summon && a.hp > 0);
  return { enc, hero, target, step, cast, summons };
}

describe('Lanternhood classes', () => {
  it('offers all ten skills for each troop in its skill tree', () => {
    for (const id of LANTERN_CLASSES) {
      expect(buildTroopSkillTree(id).filter(node => node.skillId)).toHaveLength(10);
    }
  });

  it('heals with one Rejuvenation application and six non-stacking pulses', () => {
    const { enc, hero, target, cast, step } = setup('druid', 'rejuvenation', 'flourishing-life', 'natural-recovery');
    target.pos.gx = 4;
    hero.stats.maxHp = 140;
    hero.hp = 5;
    cast('rejuvenation');
    step(6300);
    const heals = enc.events.filter(e => e.type === 'heal' && e.skillId === 'druid-rejuvenation');
    expect(heals).toHaveLength(7);
    expect(hero.lantern?.growth).toBe(2);
    expect(hero.hp).toBeGreaterThan(110);
  });

  it('uses capped, independent Skeleton Warriors and clears them when their owner falls', () => {
    const { enc, hero, target, step, cast, summons } =
      setup('necromancer', 'raise-skeleton', 'deaths-servant');
    cast('raise-skeleton', 1800);
    const first = summons()[0];
    expect(first?.stats.maxHp).toBe(25);
    expect(first?.summon?.owner).toBe(hero.id);
    step(2500);
    expect(enc.events.some(e => e.type === 'hit' && e.attacker === first.id && e.target === target.id && !e.critical)).toBe(true);
    expect(first.summon?.ultimate).toBe(false);
    expect(troopHealth(enc).deployed).toBe(1);
    hero.hp = 0;
    lanternDeath(enc, hero);
    expect(summons()).toHaveLength(0);
  });

  it('casts Dread Skull in three seconds and only slows enemies it damages once', () => {
    const { enc, hero, target, step, cast, summons } = setup('necromancer', 'army-of-the-dead');
    hero.stats.castSpeedPct = 80;
    hero.stats.weaponElement = 'holy';
    const immune = createClassCombatant({ id: 'immune', classId: 'wizard', team: 'crypt',
      pos: { gx: 3.5, gy: 2.5 }, facing: 'nw',
      stats: { maxHp: 900, element: 'undead', aggroRange: 0 } });
    enc.actors.push(immune);
    const origin = { ...hero.pos };
    cast('army-of-the-dead', 100);
    const castStart = enc.events.find(e => e.type === 'skill-cast' && e.skillId === DREAD_SKULL)!;
    expect(hero.attack?.impactMs).toBe(3000);
    expect(hero.pos).toEqual(origin);
    step(3200);
    const flight = enc.events.find(e => e.type === 'lantern-fx' && e.effect === 'dread-skull-flight');
    expect(flight).toMatchObject({ t: castStart.t + 3000, facing: 'se', at: origin });
    expect(hero.mp).toBe(55);
    step(210);
    const firstHit = enc.events.find(e => e.type === 'hit' && e.skillId === DREAD_SKULL && e.target === target.id);
    expect(firstHit).toBeDefined();
    expect(target.lantern?.slows?.[DREAD_SKULL + ':' + hero.id]).toEqual({ pct: 30, until: firstHit!.t + 900 });
    expect(immune.hp).toBe(immune.stats.maxHp);
    expect(immune.lantern?.slows).toBeUndefined();
    step(1500);
    expect(enc.events.filter(e => e.type === 'hit' && e.skillId === DREAD_SKULL && e.target === target.id)).toHaveLength(1);
    expect(lanternChill(target, enc.timeMs)).toBe(1);
    expect(summons()).toHaveLength(0);
  });

  it('projects Dread Skull down all four axes with a swept 3 × 3 and stops at wall tiles', () => {
    const { enc } = setup('necromancer');
    const origin = { gx: .5, gy: .5 };
    const room = { ...enc.room, walls: [], bounds: { minGx: -15, maxGx: 15, minGy: -15, maxGy: 15 } };
    expect(dreadSkullDestination(room, origin, 'se')).toEqual({ gx: 12.5, gy: .5 });
    expect(dreadSkullDestination(room, origin, 'sw')).toEqual({ gx: .5, gy: 12.5 });
    expect(dreadSkullDestination(room, origin, 'nw')).toEqual({ gx: -11.5, gy: .5 });
    expect(dreadSkullDestination(room, origin, 'ne')).toEqual({ gx: .5, gy: -11.5 });
    const blocked = dreadSkullDestination({ ...room, walls: [{ gx: 3, gy: 0 }] }, origin, 'se');
    expect(blocked.gx).toBeLessThan(3);
    expect(blocked.gx).toBeCloseTo(3);
    expect(dreadSkullContact(origin, blocked, { gx: 2, gy: 2 })).toEqual({ gx: 2, gy: .5 });
    expect(dreadSkullContact(origin, blocked, { gx: 2, gy: 2.01 })).toBeUndefined();
  });

  it('applies Chill on Ice Prison and honors boss hard-CC immunity', () => {
    const { enc, hero, target, cast } = setup('cryomancer', 'ice-prison');
    target.boss = 'mvp';
    cast('ice-prison', 1800);
    expect(target.lantern?.chill?.[hero.id]?.count).toBe(2);
    expect(lanternChill(target, enc.timeMs)).toBeCloseTo(.96);
    expect(target.lantern?.prisonSlow?.until).toBeGreaterThan(enc.timeMs);
    expect(target.freezeUntilMs ?? 0).toBeLessThan(enc.timeMs);
    expect(enc.events.some(e => e.type === 'lantern-fx' && e.effect === 'ice-prison')).toBe(true);
  });

  it('resolves Druid Bloom, Barkskin, Entangling Roots, and Garden of Eden', () => {
    const { enc, hero, target, cast, step } = setup('druid', 'bloom', 'barkskin', 'entangling-roots', 'garden-of-eden');
    hero.hp = 20;
    hero.lantern = { growth: 2 };
    cast('bloom', 2200);
    expect(hero.lantern?.growth).toBe(0);
    expect(enc.events.some(e => e.type === 'lantern-fx' && e.effect === 'growth-consume')).toBe(true);
    expect(enc.events.some(e => e.type === 'heal' && e.skillId === 'druid-bloom')).toBe(true);

    cast('barkskin', 1000);
    expect(hero.lantern?.bark?.until).toBeGreaterThan(enc.timeMs);

    cast('entangling-roots', 2400);
    expect(target.lantern?.rootedUntil).toBeGreaterThan(enc.timeMs);

    hero.mp = 100;
    hero.hp = 10;
    cast('garden-of-eden', 3000);
    step(2000);
    expect(enc.events.some(e => e.type === 'heal' && e.skillId === 'druid-garden-of-eden')).toBe(true);
    expect(enc.events.some(e => e.type === 'lantern-fx' && e.effect === 'garden-of-eden')).toBe(true);
  });

  it('resolves Necromancer Soul Curse, Bone Prison, Corpse Explosion, and Undead Empowerment', () => {
    const { enc, hero, target, cast, summons } = setup(
      'necromancer', 'raise-skeleton', 'undead-empowerment', 'soul-curse', 'bone-prison', 'corpse-explosion',
    );
    cast('soul-curse', 1200);
    expect(target.lantern?.curse?.pct).toBe(15);

    cast('bone-prison', 2000);
    expect(target.lantern?.rootedUntil).toBeGreaterThan(enc.timeMs);

    hero.mp = 100;
    cast('raise-skeleton', 2000);
    expect(summons()).toHaveLength(1);
    hero.mp = 100;
    cast('undead-empowerment', 1200);
    expect(hero.lantern?.empowerment?.until).toBeGreaterThan(enc.timeMs);
    expect(enc.events.some(e => e.type === 'lantern-fx' && e.effect === 'undead-empowerment')).toBe(true);

    hero.mp = 100;
    cast('corpse-explosion', 2200);
    expect(enc.events.some(e => e.type === 'hit' && e.skillId === 'necromancer-corpse-explosion')).toBe(true);
    expect(enc.events.some(e => e.type === 'lantern-fx' && e.effect === 'corpse-explosion')).toBe(true);
  });

  it('resolves Cryomancer Frost Lance, Frozen Ground, Glacial Burst, and Absolute Zero', () => {
    const { enc, hero, target, cast, step } = setup(
      'cryomancer', 'frost-lance', 'frozen-ground', 'glacial-burst', 'frozen-heart', 'absolute-zero', 'cold-efficiency',
    );
    cast('frozen-heart', 900);
    expect(hero.lantern?.frozenHeart?.until).toBeGreaterThan(enc.timeMs);

    hero.mp = 100;
    cast('frost-lance', 2000);
    expect(target.lantern?.chill?.[hero.id]?.count).toBeGreaterThanOrEqual(2);
    expect(enc.events.some(e => e.type === 'hit' && e.skillId === 'cryomancer-frost-lance')).toBe(true);

    hero.mp = 100;
    cast('glacial-burst', 2000);
    expect(target.lantern?.chill?.[hero.id]).toBeUndefined();
    expect(enc.events.some(e => e.type === 'hit' && e.skillId === 'cryomancer-glacial-burst')).toBe(true);

    hero.mp = 100;
    cast('absolute-zero', 2600);
    step(3500);
    expect(enc.events.some(e => e.type === 'hit' && e.skillId === 'cryomancer-absolute-zero')).toBe(true);
    expect(target.freezeUntilMs ?? 0).toBeGreaterThan(0);
  });

  it('channels real cast bars on major skills, keeps utility instant, and speeds up with Frozen Heart', () => {
    const { enc, hero, step } = setup('cryomancer', 'frost-lance', 'frozen-heart', 'absolute-zero');
    expect(queueManualSkill(enc, hero.id, 'cryomancer-frost-lance')).toBe(true);
    step(50);
    const baseCast = hero.attack?.castMs ?? 0;
    expect(baseCast).toBe(1200);
    step(2000);

    // Self-buff stays instant (castMs === 0) and reduces subsequent cast bar duration.
    hero.mp = 100;
    expect(queueManualSkill(enc, hero.id, 'cryomancer-frozen-heart')).toBe(true);
    step(50);
    expect(hero.attack?.castMs).toBe(0);
    step(1000);
    expect(hero.lantern?.frozenHeart?.castSpeedPct).toBe(20);

    hero.mp = 100;
    expect(queueManualSkill(enc, hero.id, 'cryomancer-absolute-zero')).toBe(true);
    for (let t = 0; t < 1500 && hero.attack?.skillId !== 'cryomancer-absolute-zero'; t += 10) step(10);
    expect(hero.attack?.skillId).toBe('cryomancer-absolute-zero');
    expect(hero.attack?.castMs).toBeGreaterThan(0);
    expect(hero.attack?.castMs).toBeLessThan(2400);
  });

  it('scales Lv 10 summons, buffs, debuffs, and passives under LANTERN_CAPS and keeps retreats fixed', () => {
    // Retreats stay fixed at Lv 1 (0% per level).
    for (const id of ['cryomancer-frost-slide', 'druid-petal-drift', 'necromancer-spectral-passage']) {
      expect(SKILL_BY_ID[id].powerPerLevelPct).toBe(0);
    }

    // Necromancer Lv 10 summons, curse, and empowerment scale and stay within caps.
    const necro = setupAtLevel(
      'necromancer', 10, 'raise-skeleton', 'soul-curse', 'undead-empowerment', 'army-of-the-dead',
    );
    necro.cast('soul-curse', 1000);
    expect(necro.target.lantern?.curse?.pct).toBeGreaterThan(15);
    expect(necro.target.lantern?.curse?.pct).toBeLessThanOrEqual(LANTERN_CAPS.soulCurseMdefPct);

    necro.hero.mp = 100;
    necro.cast('raise-skeleton', 1800);
    const skel = necro.summons()[0];
    expect(skel.stats.maxHp).toBeGreaterThan(25);
    expect(skel.stats.maxHp).toBeLessThanOrEqual(Math.round(100 * 0.25 * LANTERN_CAPS.raiseSkeletonPowerMul));

    necro.hero.mp = 100;
    necro.cast('undead-empowerment', 1000);
    expect(necro.hero.lantern?.empowerment?.dmgPct).toBeGreaterThan(20);
    expect(necro.hero.lantern?.empowerment?.dmgPct).toBeLessThanOrEqual(LANTERN_CAPS.empowermentDmgPct);
    expect(summonHaste(necro.enc, skel)).toBeGreaterThan(15);
    expect(summonHaste(necro.enc, skel)).toBeLessThanOrEqual(LANTERN_CAPS.empowermentAtkSpeedPct);
    expect(lanternDr(necro.enc, skel)).toBeLessThan(0.9);
    expect(lanternDr(necro.enc, skel)).toBeGreaterThanOrEqual(1 - LANTERN_CAPS.empowermentDrPct / 100);

    // Druid Lv 10 Barkskin and Nature's Blessing scale and stay within caps.
    const druid = setupAtLevel('druid', 10, 'barkskin', 'natures-blessing');
    druid.hero.hp = 50;
    druid.cast('barkskin', 900);
    expect(druid.hero.lantern?.bark?.drPct).toBeGreaterThan(18);
    expect(druid.hero.lantern?.bark?.drPct).toBeLessThanOrEqual(LANTERN_CAPS.barkskinDrPct);
    expect(druid.hero.lantern?.bark?.healRecvPct).toBeGreaterThan(10);
    expect(druid.hero.lantern?.bark?.healRecvPct).toBeLessThanOrEqual(LANTERN_CAPS.barkskinHealRecvPct);

    druid.hero.mp = 100;
    druid.cast('natures-blessing', 900);
    expect(druid.hero.lantern?.blessing?.healPct).toBeGreaterThan(20);
    expect(druid.hero.lantern?.blessing?.healPct).toBeLessThanOrEqual(LANTERN_CAPS.blessingHealPct);
    expect(druid.hero.lantern?.blessing?.castSpeedPct).toBeGreaterThan(15);
    expect(druid.hero.lantern?.blessing?.castSpeedPct).toBeLessThanOrEqual(LANTERN_CAPS.blessingCastSpeedPct);
    expect(druid.hero.lantern?.blessing?.mpReducePct).toBeGreaterThan(10);
    expect(druid.hero.lantern?.blessing?.mpReducePct).toBeLessThanOrEqual(LANTERN_CAPS.blessingMpReducePct);
  });
});
