import { describe, expect, it } from 'vitest';
import { createClassCombatant, createEncounter, queueManualSkill, stepEncounter, troopHealth } from './encounter';
import { buildTroopSkillTree } from './skillTree';
import { LANTERN_CLASSES, type LanternClass } from './class/lanternhood';
import { LANTERN_CAPS, lanternChill, lanternDeath, lanternDr, summonHaste } from './lanternhoodCombat';
import { SKILL_BY_ID, skillsForTroop } from './skills';
import { NECROMANCER_REWORK } from './necromancerSkills';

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
    const skillId = id + '-' + action;
    const startAt = enc.events.length;
    expect(queueManualSkill(enc, hero.id, skillId)).toBe(true);
    const began = () => enc.events.slice(startAt).some((e) => e.type === 'skill-cast' && e.skillId === skillId);
    for (let elapsed = 0; elapsed < 2400 && !began(); elapsed += 10) step(10);
    expect(began(), skillId).toBe(true);
    step(time);
  };
  const summons = () => enc.actors.filter(a => a.summon && a.hp > 0);
  return { enc, hero, target, step, cast, summons };
}

describe('Lanternhood classes', () => {
  it('places every enabled Lanternhood skill once in its troop tree', () => {
    for (const id of LANTERN_CLASSES) {
      const nodeIds = buildTroopSkillTree(id).flatMap(({ skillId }) => skillId ? [skillId] : []);
      expect(nodeIds.sort()).toEqual(skillsForTroop(id).filter((skill) => skill.enabled).map((skill) => skill.id).sort());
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

  it('casts Abyssal Damnation and applies Decay on its first eruption', () => {
    const { enc, hero, target, step, cast } = setup('necromancer', 'abyssal-damnation');
    cast('abyssal-damnation', 1800);
    const first = enc.events.find((e) => e.type === 'hit' && e.skillId === 'necromancer-abyssal-damnation');
    expect(first).toMatchObject({ target: target.id, element: 'shadow' });
    expect(target.lantern?.decay).toMatchObject({ sourceId: hero.id, stacks: 2 });
    step(5000);
    expect(enc.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'abyssal-implosion')).toBe(true);
  });

  it('applies Withering Brand Decay and reduced MDEF to each nearby target', () => {
    const { enc, hero, target, cast } = setup('necromancer', 'withering-brand');
    const neighbor = createClassCombatant({
      id: 'neighbor', classId: 'wizard', team: 'crypt', pos: { gx: 3.5, gy: 2.5 }, facing: 'nw',
      stats: { maxHp: 1000, element: 'neutral', aggroRange: 0 },
    });
    enc.actors.push(neighbor);
    cast('withering-brand', 1300);
    for (const foe of [target, neighbor]) {
      expect(foe.lantern?.decay).toMatchObject({ sourceId: hero.id, stacks: 2 });
      expect(foe.lantern?.curse?.pct).toBe(NECROMANCER_REWORK.brandMdefCutPct);
    }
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

  it('resolves Druid Bloom, Barkskin and Entangling Roots', () => {
    const { enc, hero, target, cast, step } = setup('druid', 'bloom', 'barkskin', 'entangling-roots');
    hero.hp = 20;
    hero.lantern = { growth: 2 };
    cast('bloom', 2200);
    expect(hero.lantern?.growth).toBe(0);
    expect(enc.events.some(e => e.type === 'lantern-fx' && e.effect === 'growth-consume')).toBe(true);
    expect(enc.events.some(e => e.type === 'heal' && e.skillId === 'druid-bloom')).toBe(true);

    hero.hp = 45;
    cast('barkskin', 1700);
    expect(hero.lantern?.bark?.until).toBeGreaterThan(enc.timeMs);

    cast('entangling-roots', 600);
    for (let t = 0; t < 2000 && !target.lantern?.rootedUntil; t += 10) step(10);
    expect(target.lantern?.rootedUntil).toBeGreaterThan(enc.timeMs);

    const bloom = hero.skillStates!.find((state) => state.skillId === 'druid-bloom')!;
    step(Math.ceil(bloom.remainingMs) + 10);
    hero.mp = 100;
    hero.hp = 10;
    const previousHeals = enc.events.filter(e => e.type === 'heal' && e.skillId === 'druid-bloom').length;
    cast('bloom', 2200);
    expect(enc.events.filter(e => e.type === 'heal' && e.skillId === 'druid-bloom')).toHaveLength(previousHeals + 1);
  });

  it('resolves Withering Brand, Bone Prison, Corpse Explosion and Soulbound Legion', () => {
    const { enc, hero, target, cast, summons } = setup(
      'necromancer', 'raise-skeleton', 'soulbound-legion', 'withering-brand', 'bone-prison', 'corpse-explosion',
    );
    cast('withering-brand', 1200);
    expect(target.lantern?.curse?.pct).toBe(15);

    cast('bone-prison', 2000);
    expect(target.lantern?.rootedUntil).toBeGreaterThan(enc.timeMs);

    hero.mp = 100;
    cast('raise-skeleton', 2000);
    expect(summons()).toHaveLength(1);
    hero.mp = 100;
    cast('soulbound-legion', 1500);
    expect(hero.lantern?.empowerment?.until).toBeGreaterThan(enc.timeMs);
    expect(enc.events.some(e => e.type === 'soulbound-legion-cast')).toBe(true);

    hero.mp = 100;
    cast('corpse-explosion', 2200);
    expect(enc.events.some(e => e.type === 'hit' && e.skillId === 'necromancer-corpse-explosion')).toBe(true);
    expect(enc.events.some(e => e.type === 'lantern-fx' && e.effect === 'corpse-explosion')).toBe(true);
  });

  it('resolves Cryomancer Frost Lance, Glacial Burst and Glacial Cataclysm', () => {
    const { enc, hero, target, cast, step } = setup(
      'cryomancer', 'frost-lance', 'frozen-ground', 'glacial-burst', 'frozen-heart', 'glacial-cataclysm', 'cold-efficiency',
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
    cast('glacial-cataclysm', 2600);
    step(3500);
    expect(enc.events.some(e => e.type === 'hit' && e.skillId === 'cryomancer-glacial-cataclysm')).toBe(true);
    expect(enc.events.some(e => e.type === 'ultimate-fx' && e.effect === 'cataclysm-shatter')).toBe(true);
  });

  it('channels real cast bars on major skills, keeps utility instant, and speeds up with Frozen Heart', () => {
    const { enc, hero, step, cast } = setup('cryomancer', 'frost-lance', 'frozen-heart', 'frozen-ground');
    expect(queueManualSkill(enc, hero.id, 'cryomancer-frost-lance')).toBe(true);
    step(50);
    const baseCast = hero.attack?.castMs ?? 0;
    expect(baseCast).toBe(1000);
    step(2000);

    // Self-buff stays instant (castMs === 0) and reduces subsequent cast bar duration.
    hero.mp = 100;
    expect(queueManualSkill(enc, hero.id, 'cryomancer-frozen-heart')).toBe(true);
    for (let t = 0; t < 2400 && hero.attack?.skillId !== 'cryomancer-frozen-heart'; t += 10) step(10);
    expect(hero.attack?.skillId).toBe('cryomancer-frozen-heart');
    expect(hero.attack?.castMs).toBe(0);
    step(1200);
    expect(hero.lantern?.frozenHeart?.castSpeedPct).toBe(20);

    hero.mp = 100;
    cast('frozen-ground', 10);
    expect(hero.attack?.skillId).toBe('cryomancer-frozen-ground');
    expect(hero.attack?.castMs).toBeGreaterThan(0);
    expect(hero.attack?.castMs).toBeLessThan(1500);
  });

  it('scales Lv 10 summons, buffs, debuffs, and passives under LANTERN_CAPS and keeps retreats fixed', () => {
    // Retreats stay fixed at Lv 1 (0% per level).
    for (const id of ['cryomancer-frost-slide', 'druid-petal-drift', 'necromancer-spectral-passage']) {
      expect(SKILL_BY_ID[id].powerPerLevelPct).toBe(0);
    }

    // Lv 10 summons scale while the Legion's empowerment values remain fixed.
    const necro = setupAtLevel(
      'necromancer', 10, 'raise-skeleton', 'withering-brand', 'soulbound-legion',
    );
    necro.cast('withering-brand', 1000);
    expect(necro.target.lantern?.curse?.pct).toBe(NECROMANCER_REWORK.brandMdefCutPct);

    necro.hero.mp = 100;
    necro.cast('raise-skeleton', 1800);
    const skel = necro.summons()[0];
    expect(skel.stats.maxHp).toBeGreaterThan(25);
    expect(skel.stats.maxHp).toBeLessThanOrEqual(Math.round(100 * 0.25 * LANTERN_CAPS.raiseSkeletonPowerMul));

    necro.hero.mp = 100;
    necro.hero.lantern!.fragments = 2;
    necro.cast('soulbound-legion', 1500);
    expect(necro.hero.lantern?.empowerment?.dmgPct).toBe(NECROMANCER_REWORK.legionEmpoweredDmgPct);
    expect(necro.hero.lantern?.fragments).toBe(0);
    expect(summonHaste(necro.enc, skel)).toBe(NECROMANCER_REWORK.legionEmpoweredAspdPct);
    expect(lanternDr(necro.enc, skel)).toBeCloseTo(1 - NECROMANCER_REWORK.legionDrPct / 100);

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
