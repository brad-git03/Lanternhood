import { describe, expect, it } from 'vitest';
import { ULTIMATE_FX_SKILLS } from '../game/ultimateFxManifest';
import { createEncounter, createSkillDemo, queueManualSkill, stepEncounter, type Encounter, type EncounterEvent, type LiveClassId } from './encounter';
import { CRYPT_ROOM } from './room';
import { LANTERN_ULTIMATES } from './lanternhoodCombat';
import { SKILLS } from './skills';
import { grandSymphonyDamagePct, type UltimateId } from './ultimateCombat';
import { carouselAccuracyChance } from './deathCarousel';
import { goldenVerdictPattern } from './goldenVerdict';

const room = {...CRYPT_ROOM,walls:[]};
const run = (e: Encounter, ms: number) => { while (e.timeMs < ms) stepEncounter(e); };
const hits = (e: Encounter, id: string) => e.events.filter((event): event is Extract<EncounterEvent,{type:'hit'}> =>
  event.type === 'hit' && event.skillId === id);

function demo(troop: LiveClassId,id: UltimateId) {
  const view = createSkillDemo(troop,id,room), e = view.encounter, hero = e.actors[0];
  hero.stats.hit = 250;
  for (const a of e.actors) if (a.team === 'crypt') {
    a.stats.hit = 250;
    a.stats.element = id === 'priest-seraphim-sanctuary' ? 'undead' : 'neutral';
  }
  return {...view,e,hero};
}

describe('live Ultimates', () => {
  it('removes shared recovery at the end of an ultimate pose without clearing its cooldown', () => {
    const id = 'wizard-heavens-wrath';
    const d = demo('wizard', id);
    d.hero.stats.afterSkillDelayReductionPct = 100;
    d.play();
    expect(d.hero.ultimatePoseId).toBeDefined();
    run(d.e, 1300);
    expect(d.hero.ultimatePoseId).toBeUndefined();
    expect(d.hero.cooldownMs).toBe(0);
    expect(d.hero.skillStates?.find((state) => state.skillId === id)?.remainingMs).toBeGreaterThan(0);
  });

  it('plays every Ultimate using the fixed-step runtime and resolves its effects from shipped sheets', () => {
    const shipped = ULTIMATE_FX_SKILLS as Record<string,{effects:Record<string,unknown>}>;
    for (const skill of SKILLS.filter((s)=>s.ultimate && s.id !== 'aegis-sage-arcane-barrier')) {
      const d = demo(skill.troopId,skill.id as UltimateId);
      d.play();
      run(d.e,3500);
      expect(d.e.events.some((e)=>e.type === 'skill-cast' && e.skillId === skill.id),skill.id).toBe(true);
      if (LANTERN_ULTIMATES.has(skill.id)) {
        const lfx = d.e.events.filter((e) => e.type === 'lantern-fx' && e.classId === skill.troopId);
        expect(lfx.length, skill.id).toBeGreaterThan(0);
      } else {
        const fx = d.e.events.filter((e): e is Extract<EncounterEvent,{type:'ultimate-fx'}> =>
          e.type === 'ultimate-fx' && e.skillId === skill.id);
        expect(fx.length,skill.id).toBeGreaterThan(0);
        for (const cue of fx) expect(shipped[cue.skillId]?.effects[cue.effect],cue.effect).toBeDefined();
      }
    }
  });

  it('gates the live loadout behind unlock and equip, and supports both automatic and queued casts', () => {
    const id = 'warden-trinity-severance';
    const setup = {id:'ultimate-loadout',label:'',warden:{pos:{gx:.5,gy:.5},facing:'se' as const},waves:[[
      {id:'skeleton',kind:'skeleton' as const,pos:{gx:2.1,gy:.5},facing:'nw' as const,stats:{maxHp:1000,damage:0}},
    ]]};
    for (const mode of ['auto','manual'] as const) {
      const enc = createEncounter(setup,{room,skillMode:mode,requireUnlockedSkills:true,skillLevels:{[id]:1},equippedActiveSkills:{warden:[id]}});
      if (mode==='manual') expect(queueManualSkill(enc,'warden',id)).toBe(true);
      run(enc,3500);
      expect(hits(enc,id).length).toBe(3);
      expect(enc.actors[0].mp).toBeLessThan(20);
    }
    const unplaced=createEncounter(setup,{room,requireUnlockedSkills:true,skillLevels:{[id]:1},equippedActiveSkills:{warden:[]}});
    expect(queueManualSkill(unplaced,'warden',id)).toBe(false);
  });

  it('buffs all living Grand Symphony allies and restores mana on eight one-second ticks', () => {
    const id = 'bard-grand-symphony';
    const d = demo('bard', id);
    const [, distant, fallen] = d.e.actors;
    distant.pos = { gx: 30, gy: 30 };
    distant.mp = 0;
    distant.stats.maxMp = 50;
    distant.stats.mpRegenPerSec = 0;
    d.hero.stats.maxMp = 50;
    d.hero.stats.mpRegenPerSec = 0;
    d.hero.mp = 47;
    fallen.hp = 0;
    fallen.state = 'dead';
    d.play();

    const cast = d.e.ultimates![0];
    run(d.e, cast.releaseAt + 10);
    expect(d.hero.skillStates?.find((state) => state.skillId === id)?.cooldownMs).toBe(60000);
    expect(d.hero.grandSymphony).toMatchObject({ damagePct: 20, reductionPct: 15, manaPerTick: 2 });
    expect(distant.grandSymphony).toMatchObject({ castId: cast.id, untilMs: cast.releaseAt + 8000 });
    expect(fallen.grandSymphony).toBeUndefined();
    const emblems = d.e.events.flatMap((event) =>
      event.type === 'ultimate-fx' && event.effect === 'ally-emblem' ? [event.follow] : []);
    expect(emblems).toEqual([d.hero.id, distant.id]);
    const bardFx = d.e.events.filter((event): event is Extract<EncounterEvent, { type: 'ultimate-fx' }> =>
      event.type === 'ultimate-fx' && (event.effect === 'golden-spiral' || event.effect === 'prismatic-waves'));
    expect(bardFx.map((event) => [event.effect, event.follow])).toEqual([
      ['golden-spiral', d.hero.id],
      ['prismatic-waves', d.hero.id],
    ]);

    run(d.e, cast.releaseAt + 970);
    expect(distant.mp).toBe(0);
    run(d.e, cast.releaseAt + 1025);
    expect(distant.mp).toBe(2);
    run(d.e, cast.releaseAt + 2025);
    expect(d.hero.mp).toBe(50);
    d.hero.hp = 0;
    d.hero.state = 'dead';
    run(d.e, cast.releaseAt + 8030);
    expect(distant.mp).toBe(16);
    expect(distant.grandSymphony).toBeUndefined();
    run(d.e, cast.releaseAt + 9100);
    expect(distant.mp).toBe(16);
  });

  it('raises Grand Symphony\'s damage bonus by 5 points per level up to Lv 5, keeping DR and MP fixed', () => {
    const id = 'bard-grand-symphony';
    expect([1, 2, 3, 4, 5, 9].map(grandSymphonyDamagePct)).toEqual([20, 25, 30, 35, 40, 40]);
    const d = demo('bard', id);
    d.e.skillLevels[id] = 5;
    d.play();
    const cast = d.e.ultimates![0];
    expect(cast.level).toBe(5);
    run(d.e, cast.releaseAt + 10);
    expect(d.hero.grandSymphony).toMatchObject({ damagePct: 40, reductionPct: 15, manaPerTick: 2, untilMs: cast.releaseAt + 8000 });
  });

  it('delivers eight self-centered Thousand Cuts slashes plus circular finisher around the Rogue and applies Deep Wound', () => {
    const id = 'rogue-thousand-cuts';
    const d = demo('rogue', id);
    d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
    const [rogue, target, other] = d.e.actors;
    const origin = { gx: 0, gy: 0 };
    rogue.pos = { ...origin };
    rogue.stats.damage = 100;
    rogue.stats.hit = 1000;
    rogue.stats.critChancePct = 0;
    target.pos = { gx: 2, gy: 0 };
    other.pos = { gx: -2, gy: 1.5 };
    for (const foe of [target, other]) {
      foe.stats.def = 0;
      foe.stats.flee = 0;
      foe.stats.moveSpeed = 0;
      foe.hp = foe.stats.maxHp = 20_000;
    }
    d.play();
    run(d.e, 1000);
    expect(rogue.thousandCutsUntilMs).toBe(2800);
    expect(rogue.pos).toEqual(origin);
    run(d.e, 3150);
    expect(rogue.pos).toEqual(origin);
    expect(rogue.thousandCutsUntilMs).toBeUndefined();
    const dmgFor = (who: string) => hits(d.e, id).filter(e => e.target === who).map(e => e.damage);
    expect(dmgFor(target.id)).toEqual([...Array(8).fill(65), 280]);
    expect(dmgFor(other.id)).toEqual([...Array(8).fill(65), 280]);
    expect(target.deepWoundUntilMs).toBeCloseTo(800 + 5000);
    expect(target.ultimateBleed?.damage).toBe(30);
    run(d.e, 7500);
    expect(d.e.events.filter(e => e.type === 'bleed-tick' && e.skillId === id && e.target === target.id).length).toBeGreaterThanOrEqual(5);
  });

  it('does not cast Thousand Cuts when all enemies are outside the 3.5-tile self radius', () => {
    const id = 'rogue-thousand-cuts';
    const d = demo('rogue', id);
    d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
    d.e.skillMode = 'auto';
    const [rogue, target, other] = d.e.actors;
    rogue.pos = { gx: 0, gy: 0 };
    rogue.mp = 100;
    rogue.stats.moveSpeed = 0;
    rogue.skillStates = [{ skillId: id, cooldownMs: 45_000, remainingMs: 0, lastActivationMs: null }];
    target.pos = { gx: 4.5, gy: 0 };
    other.pos = { gx: 5.0, gy: 1.0 };
    for (const foe of [target, other]) foe.stats.moveSpeed = 0;
    run(d.e, 1000);
    expect(rogue.thousandCutsUntilMs).toBeUndefined();
    expect(hits(d.e, id)).toHaveLength(0);
  });

  it('expands Catastrophic Reaction in three fixed bursts, with one MDEF penalty and four Burn ticks', () => {
    const id = 'alchemist-catastrophic-reaction';
    const d = demo('alchemist', id);
    const [,center,middle,edge] = d.e.actors;
    d.hero.stats.magicAttack = 40;
    d.hero.stats.castSpeedPct = 0;
    for (const foe of [center,middle,edge]) {
      foe.stats.mdef = 0;
      foe.hp = foe.stats.maxHp = 10_000;
    }
    d.play();
    const cast = d.e.ultimates![0];
    expect(cast.releaseAt).toBe(800);
    run(d.e, 2400);
    const offsets = [.0, 600, 1000, 1500];
    const blasts = d.e.events.flatMap(e => e.type === 'ultimate-fx' &&
      ['reaction-flask','reaction-rupture','reaction-chain','reaction-finale'].includes(e.effect) ? [e] : []);
    expect(blasts).toHaveLength(4);
    for (let i=0;i<blasts.length;i++) expect(blasts[i].t - blasts[0].t).toBeCloseTo(offsets[i]);
    expect(hits(d.e,id).filter(e => e.target === center.id).map(e => e.damage)).toEqual([80,100,140]);
    expect(hits(d.e,id).filter(e => e.target === middle.id).map(e => e.damage)).toEqual([100,140]);
    expect(hits(d.e,id).filter(e => e.target === edge.id).map(e => e.damage)).toEqual([140]);
    expect(center.chemicalMdefUntilMs).toBeCloseTo(blasts[1].t + 6000);
    expect(middle.chemicalMdefUntilMs).toBeCloseTo(blasts[2].t + 6000);
    expect(edge.chemicalMdefUntilMs).toBeCloseTo(blasts[3].t + 6000);
    run(d.e, 6700);
    for (const foe of [center,middle,edge]) {
      const ticks = d.e.events.flatMap(e => e.type === 'bleed-tick' && e.skillId === id && e.target === foe.id ? [e.damage] : []);
      expect(ticks).toEqual([10,10,10,10]);
    }
  });

  it('respects cast speed and locks Catastrophic Reaction at the launch location', () => {
    const id = 'alchemist-catastrophic-reaction';
    const d = demo('alchemist', id);
    d.hero.stats.castSpeedPct = 100;
    const [, target] = d.e.actors;
    d.play();
    const cast = d.e.ultimates![0];
    expect(cast.releaseAt).toBe(0);
    run(d.e, 100);
    const locked = { ...target.pos };
    target.pos = { gx: locked.gx + 5, gy: locked.gy };
    run(d.e, 2100);
    expect(hits(d.e,id).some(e => e.target === target.id)).toBe(false);
    const fields = d.e.events.flatMap(e => e.type === 'ultimate-fx' &&
      ['reaction-warning','reaction-rupture','reaction-chain','reaction-finale'].includes(e.effect) ? [e.at] : []);
    expect(fields).toEqual(Array(4).fill(locked));
  });

  it('charges Runaway Fortune along a 7-tile path, pushes enemies 1 tile, explodes for 550% ATK + stun, and keeps Merchant at origin', () => {
    const id = 'merchant-runaway-fortune';
    const d = demo('merchant', id);
    d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
    const [merchant, midFoe, endFoe] = d.e.actors;
    const origin = { gx: 0, gy: 0 };
    merchant.pos = { ...origin };
    merchant.stats.damage = 100;
    merchant.stats.hit = 1000;
    merchant.stats.critChancePct = 0;
    midFoe.pos = { gx: 2, gy: 0 };
    endFoe.pos = { gx: 6.5, gy: 0 };
    for (const foe of [midFoe, endFoe]) {
      foe.stats.def = 0;
      foe.stats.flee = 0;
      foe.stats.moveSpeed = 0;
      foe.hp = foe.stats.maxHp = 20_000;
    }
    d.play();
    run(d.e, 2750);
    expect(merchant.pos).toEqual(origin);
    const dmgFor = (who: string) => hits(d.e, id).filter(e => e.target === who).map(e => e.damage);
    // midFoe is at gx=2 -> hit by cart (400) and pushed to gx=3 (outside 3-tile explosion at gx=7)
    expect(dmgFor(midFoe.id)).toEqual([400]);
    expect(midFoe.pos.gx).toBeCloseTo(3);
    // endFoe is at gx=6.5 -> hit by cart (400), pushed to gx=7.5 (inside 3-tile explosion at gx=7) -> hit by explosion (550)
    expect(dmgFor(endFoe.id)).toEqual([400, 550]);
    expect(endFoe.stunUntilMs).toBeCloseTo(1800 + 1500);
    expect(endFoe.brokenEquipmentUntilMs).toBeCloseTo(1800 + 6000);
    expect(midFoe.brokenEquipmentUntilMs).toBeGreaterThan(1800);
  });

  it('fires three Gale-Prism Barrage fan waves with 25% DEF pierce, +20% long-range bonus, and Wave 3 knockback', () => {
    const id = 'archer-gale-prism-barrage';
    const d = demo('archer', id);
    d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
    const [archer, near, far] = d.e.actors;
    archer.pos = { gx: 0, gy: 0 };
    archer.skillPower = {};
    archer.stats.damage = 100;
    archer.stats.hit = 1000;
    archer.stats.critChancePct = 0;
    near.pos = { gx: 2.5, gy: 0 };
    far.pos = { gx: 6.0, gy: 0.5 };
    for (const foe of [near, far]) {
      foe.stats.def = 0;
      foe.stats.flee = 0;
      foe.stats.moveSpeed = 0;
      foe.hp = foe.stats.maxHp = 20_000;
    }
    d.play();
    run(d.e, 2450);
    const dmgFor = (who: string) => hits(d.e, id).filter(e => e.target === who).map(e => e.damage);
    expect(dmgFor(near.id)).toEqual([260, 260, 260]);
    expect(dmgFor(far.id)).toEqual([312, 312, 312]);
    expect(near.pos.gx).toBeCloseTo(3.5, 1);
    expect(far.pos.gx).toBeCloseTo(7.0, 1);
  });

  it('traces Starpoint Constellation across 5 star lunges + Exposed-boosted detonation and returns to origin', () => {
    const id = 'fencer-starpoint-constellation';
    const d = demo('fencer', id);
    d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
    const [fencer, foe1, foe2] = d.e.actors;
    const origin = { gx: -2, gy: 0 };
    fencer.pos = { ...origin };
    fencer.stats.damage = 100;
    fencer.stats.hit = 1000;
    fencer.stats.critChancePct = 0;
    foe1.pos = { gx: 2, gy: 0 };
    foe2.pos = { gx: 3.2, gy: 1.2 };
    for (const foe of [foe1, foe2]) {
      foe.stats.def = 0;
      foe.stats.flee = 0;
      foe.stats.moveSpeed = 0;
      foe.hp = foe.stats.maxHp = 20_000;
    }
    d.play();
    run(d.e, 1000);
    expect(fencer.starpointUntilMs).toBe(2150);
    expect(fencer.starpointHiddenUntilMs).toBe(1850);
    run(d.e, 2650);
    expect(fencer.pos).toEqual(origin);
    expect(fencer.starpointUntilMs).toBeUndefined();
    // 5 lunges (each 110; standard Exposed proc replaced for entire cast) + detonation (250 + min(20000*0.04, 100*2.5) = 500)
    const f1Hits = hits(d.e, id).filter(e => e.target === foe1.id);
    expect(f1Hits).toHaveLength(6);
    expect(f1Hits.slice(0, 5).map(e => e.damage)).toEqual([110, 110, 110, 110, 110]);
    expect(f1Hits[5].damage).toBe(500);
    expect(hits(d.e, id).filter(e => e.target === foe2.id)).toHaveLength(6);
    expect(foe1.exposed?.maxHpPct).toBeCloseTo(0.015);
    expect(foe1.exposed?.atkCapMul).toBeCloseTo(0.8);
    expect(d.e.events.filter(e => e.type === 'ultimate-fx' && e.effect === 'star-line')).toHaveLength(5);
    expect(d.e.events.some(e => e.type === 'ultimate-fx' && e.effect === 'star-detonation')).toBe(true);
  });

  it('summons 8 lightning waves (8x80% MATK) + Electrocution + 400% MDEF-ignoring divine strike + Mythic 6 branching bolts on Heaven’s Wrath', () => {
    const id = 'wizard-heavens-wrath';
    const d = demo('wizard', id);
    d.e.skillLevels[id] = 5; // Lv 5 activates Mythic Divine Retribution (+180% MATK)
    const foe = d.e.actors.find((a) => a.team !== d.hero.team)!;
    d.hero.stats.magicAttack = 100;
    d.hero.stats.critChancePct = 0;
    d.hero.skillPower = {};
    foe.stats.maxHp = 20_000;
    foe.hp = 20_000;
    foe.stats.mdef = 0;
    foe.stats.moveSpeed = 0;
    d.play();
    // Wizard resumes normal combat right after 1200 ms cast!
    run(d.e, 1300);
    expect(d.hero.ultimatePoseId).toBeUndefined();
    run(d.e, 6400);
    const strikes = hits(d.e, id).filter((e) => e.target === foe.id);
    // 8 waves + 1 divine central strike + 1 Mythic Divine Retribution hit = 10 hits
    expect(strikes).toHaveLength(10);
    expect(strikes[0].element).toBe('wind');
    expect(foe.wrathElectrocuteUntilMs ?? 0).toBeGreaterThan(d.e.timeMs);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'wrath-clouds')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'wrath-divine-strike')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'wrath-retribution')).toBe(true);
  });

  it('expands Heaven-Shattering Fist across 1.5, 2.5, and 4 tiles with Fractured Armor, slow, and boss stun immunity', () => {
    const id = 'brawler-heaven-shattering-fist';
    const d = demo('brawler', id);
    d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
    const [brawler, inner, mid] = d.e.actors;
    const outer = { ...mid, id: 'outer', pos: { gx: 3.5, gy: 0 } };
    const far = { ...mid, id: 'far', pos: { gx: 4.6, gy: 0 } };
    d.e.actors = [brawler, inner, mid, outer, far];
    brawler.pos = { gx: 0, gy: 0 };
    brawler.stats.damage = 100;
    brawler.stats.critChancePct = 0;
    inner.pos = { gx: 1.0, gy: 0 };
    mid.pos = { gx: 2.0, gy: 0 };
    for (const foe of [inner, mid, outer, far]) {
      foe.stats.def = 0;
      foe.stats.moveSpeed = 0;
      foe.hp = foe.stats.maxHp = 20_000;
    }
    d.play();
    expect(brawler.heavenFistUntilMs).toBe(2900);
    run(d.e, 2920);
    const dmgFor = (who: string) => hits(d.e, id).filter(e => e.target === who).map(e => e.damage);
    expect(dmgFor(inner.id)).toEqual([350, 250, 200]);
    expect(dmgFor(mid.id)).toEqual([250, 200]);
    expect(dmgFor(outer.id)).toEqual([200]);
    expect(dmgFor(far.id)).toEqual([]);
    expect(inner.stunUntilMs).toBeCloseTo(3300);
    expect(inner.stunResistUntilMs).toBeCloseTo(9300);
    expect(inner.fracturedArmorUntilMs).toBeCloseTo(7100);
    expect(outer.heavenFistSlowUntilMs).toBeCloseTo(6100);
    expect(brawler.heavenFistUntilMs).toBeUndefined();

    // Boss ignores the 2 s stun on Wave 1, but still takes Fractured Armor and slow.
    const bossRun = demo('brawler', id);
    const [b2, boss] = bossRun.e.actors;
    b2.pos = { gx: 0, gy: 0 };
    boss.boss = 'mini';
    boss.pos = { gx: 1.0, gy: 0 };
    boss.stats.def = 0;
    boss.hp = boss.stats.maxHp = 20_000;
    bossRun.play();
    run(bossRun.e, 2200);
    expect(boss.stunUntilMs).toBeFalsy();
    expect(boss.fracturedArmorUntilMs).toBeGreaterThan(2200);
    expect(boss.heavenFistSlowUntilMs).toBeGreaterThan(2200);
  });

  it('cancels Heaven-Shattering Fist when stunned during the 1 s windup', () => {
    const id = 'brawler-heaven-shattering-fist';
    const d = demo('brawler', id);
    d.play();
    run(d.e, 400);
    d.hero.stunUntilMs = 1500;
    run(d.e, 3000);
    expect(hits(d.e, id)).toHaveLength(0);
    expect(d.e.events.some(e => e.type === 'ultimate-end' && e.skillId === id && e.cancelled)).toBe(true);
  });

  it('moves Death Carousel at 80% speed and resolves ten bursts before its 300% shockwave', () => {
    const id = 'gunner-death-carousel';
    const d = demo('gunner', id);
    d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
    const [gunner, near, outside] = d.e.actors;
    gunner.pos = { gx: 0, gy: 0 };
    gunner.stats.damage = 100;
    gunner.stats.castSpeedPct = 100;
    gunner.stats.moveSpeed = 1;
    gunner.stats.critChancePct = 0;
    gunner.basicShotsFired = 2;
    near.pos = { gx: 3, gy: 0 };
    outside.pos = { gx: -5, gy: 0 };
    for (const foe of [near, outside]) {
      foe.stats.def = 0;
      foe.stats.moveSpeed = 0;
      foe.hp = foe.stats.maxHp = 20_000;
    }
    d.play();
    const cast = d.e.ultimates![0];
    expect(cast.releaseAt - cast.started).toBe(0);
    run(d.e, cast.releaseAt + 1000);
    expect(gunner.pos.gx).toBeCloseTo(.8, 1);
    expect(gunner.deathCarouselUntilMs).toBeCloseTo(cast.releaseAt + 3000);
    run(d.e, cast.releaseAt + 3020);
    const attacks = hits(d.e, id);
    expect(attacks.map(e => [e.target, e.damage])).toEqual([...Array(10).fill([near.id, 55]), [near.id, 300]]);
    expect(attacks.map(e => Math.round(e.t - cast.releaseAt))).toEqual(
      Array.from({ length: 11 }, (_, i) => i * 300));
    expect(near.pos.gx).toBeCloseTo(4.5);
    expect(near.carouselAccuracyUntilMs).toBeCloseTo(attacks[9].t + 4000);
    expect(outside.carouselAccuracyUntilMs).toBeUndefined();
    expect(gunner.basicShotsFired).toBe(2);
    const finale = d.e.events.find(e => e.type === 'ultimate-fx' && e.effect === 'carousel-shockwave');
    expect(finale).toMatchObject({ at: gunner.pos });
    expect(carouselAccuracyChance(80, near.carouselAccuracyUntilMs, d.e.timeMs)).toBe(56);
    expect(carouselAccuracyChance(6, near.carouselAccuracyUntilMs, d.e.timeMs)).toBe(5);
    expect(carouselAccuracyChance(80, near.carouselAccuracyUntilMs, near.carouselAccuracyUntilMs!)).toBe(80);
  });

  it.each(['stunUntilMs', 'freezeUntilMs'] as const)('interrupts Death Carousel under %s', status => {
    const id = 'gunner-death-carousel';
    const d = demo('gunner', id);
    d.play();
    run(d.e, 850);
    const before = hits(d.e, id).length;
    expect(before).toBeGreaterThan(0);
    d.hero[status] = d.e.timeMs + 1000;
    run(d.e, 4150);
    expect(hits(d.e, id)).toHaveLength(before);
    expect(d.hero.deathCarouselUntilMs).toBeUndefined();
    expect(d.e.events.some(e => e.type === 'ultimate-end' && e.skillId === id && e.cancelled)).toBe(true);
    expect(d.e.events.some(e => e.type === 'ultimate-fx' && e.effect === 'carousel-shockwave')).toBe(false);
  });

  it('grants 25% damage reduction and knockback immunity during Death Carousel, and skips boss knockback on finale', () => {
    const id = 'gunner-death-carousel';
    const d = demo('gunner', id);
    d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
    const [gunner, boss] = d.e.actors;
    d.e.actors = [gunner, boss];
    gunner.pos = { gx: 0, gy: 0 };
    gunner.hp = gunner.stats.maxHp = 10_000;
    gunner.stats.def = 0;
    gunner.stats.flee = 0;
    gunner.stats.castSpeedPct = 100;
    gunner.stats.moveSpeed = 0;
    boss.boss = 'mini';
    boss.pos = { gx: 1.2, gy: 0 };
    boss.hp = boss.stats.maxHp = 20_000;
    boss.stats.damage = 100;
    boss.stats.hit = 300;
    boss.stats.critChancePct = 0;
    boss.stats.range = 3;
    boss.stats.aggroRange = 10;
    boss.stats.recoveryMs = 200;
    boss.cooldownMs = 0;
    d.play();
    const cast = d.e.ultimates![0];
    run(d.e, cast.releaseAt + 2800);
    const duringHits = d.e.events.filter((e): e is Extract<EncounterEvent, { type: 'hit' }> =>
      e.type === 'hit' && e.attacker === boss.id && e.target === gunner.id && e.t >= cast.releaseAt && e.t < cast.releaseAt + 3000);
    expect(duringHits.length).toBeGreaterThan(0);
    for (const hit of duringHits) expect(hit.hpLost).toBe(75);
    expect(gunner.pos).toEqual({ gx: 0, gy: 0 });
    const bossPosBeforeFinale = { ...boss.pos };
    run(d.e, cast.releaseAt + 3050);
    expect(boss.pos).toEqual(bossPosBeforeFinale);
  });

  it('unleashes Grand Cross Cathedral with 4 Holy waves (+40% vs Undead/Shadow), Radiant Shield, 30% DR, and Wave 1 stun', () => {
    const id = 'crusader-grand-cross-cathedral';
    const d = demo('crusader', id);
    const foe = d.e.actors.find((a) => a.team !== d.hero.team)!;
    d.hero.stats.damage = 100;
    d.hero.stats.maxHp = 1000;
    d.hero.hp = 1000;
    d.hero.stats.hit = 999;
    d.hero.stats.critChancePct = 0;
    d.hero.skillPower = {};
    foe.stats.maxHp = 5000;
    foe.hp = 5000;
    foe.stats.def = 0;
    foe.stats.flee = 0;
    foe.stats.element = 'shadow';
    foe.boss = null;
    foe.pos = { gx: d.hero.pos.gx + 2, gy: d.hero.pos.gy };
    d.play();
    run(d.e, 800);

    // Wave 1 grants 25% Max HP shield, 30% DR, and stuns regular enemy
    expect(d.hero.shield?.amount).toBeGreaterThanOrEqual(250);
    expect(d.hero.grandCrossDrUntilMs ?? 0).toBeGreaterThan(d.e.timeMs);
    expect(foe.stunUntilMs ?? 0).toBeGreaterThan(d.e.timeMs);
    run(d.e, 2700);

    const h = hits(d.e, id).filter((e) => e.target === foe.id);
    expect(h).toHaveLength(4);
    expect(h.every((e) => e.element === 'holy' && e.hpLost >= 252)).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'grand-cross-field')).toBe(true);
    expect(d.e.events.filter((e) => e.type === 'ultimate-fx' && e.effect === 'grand-cross-pillars')).toHaveLength(4);
  });

  it('converges Fire, Water, Wind waves and Golden Runic Supernova with -25% MDEF and 15% ally Aegis Ward', () => {
    const id = 'aegis-sage-runic-convergence';
    const d = demo('aegis-sage', id);
    const foe = d.e.actors.find((a) => a.team !== d.hero.team)!;
    d.hero.stats.magicAttack = 100;
    d.hero.stats.maxHp = 1000;
    d.hero.hp = 1000;
    d.hero.stats.critChancePct = 0;
    d.hero.skillPower = {};
    foe.stats.maxHp = 5000;
    foe.hp = 5000;
    foe.stats.mdef = 0;
    foe.stats.moveSpeed = 0;
    d.play();
    run(d.e, 3000);

    const h = hits(d.e, id).filter((e) => e.target === foe.id);
    expect(h).toHaveLength(4);
    expect(h.slice(0, 3).every((e) => e.hpLost === 180)).toBe(true);
    expect(h[3].hpLost).toBe(260);
    expect(foe.runicMdefShredUntilMs ?? 0).toBeGreaterThan(d.e.timeMs);
    expect(d.hero.shield?.amount).toBeGreaterThanOrEqual(150);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'runic-astrolabe')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'runic-supernova')).toBe(true);
  });

  it('erupts shadow tendrils, roots 3s, extracts 6x50% MATK, pulls inward, and implodes for 450% MATK + -20% MDEF on Abyssal Damnation (+ Mythic Eternal Torment)', () => {
    const id = 'necromancer-abyssal-damnation';
    const d = demo('necromancer', id);
    const foe = d.e.actors.find((a) => a.team !== d.hero.team)!;
    d.hero.stats.magicAttack = 100;
    d.hero.stats.critChancePct = 0;
    d.hero.skillPower = {};
    foe.stats.maxHp = 5000;
    foe.hp = 5000;
    foe.stats.mdef = 0;
    foe.stats.moveSpeed = 0;
    d.play();
    run(d.e, 2000);
    // Rooted during entanglement (1.8-4.8s)
    expect(foe.rootUntilMs ?? 0).toBeGreaterThan(d.e.timeMs);
    run(d.e, 6400);

    const h = hits(d.e, id).filter((e) => e.target === foe.id);
    expect(h).toHaveLength(8);
    expect(h[0].element).toBe('shadow');
    expect(h[0].hpLost).toBe(150);
    expect(h.slice(1, 7).every((e) => e.hpLost === 50)).toBe(true);
    expect(h[7].hpLost).toBe(450);
    expect(foe.runicMdefShredUntilMs ?? 0).toBeGreaterThan(d.e.timeMs);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'abyssal-pool-spawn')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'shadow-tendrils-back')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'shadow-tendrils-front')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'shadow-tendril-bind')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'shadow-tendrils-retract')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'abyssal-implosion')).toBe(true);

    // Mythic enhancement (Sovereign Necronomicon): +200% MATK & -25% healing at +800ms
    const dm = demo('necromancer', id);
    const foeM = dm.e.actors.find((a) => a.team !== dm.hero.team)!;
    dm.hero.equippedWeaponId = 'necronomicon-covenant-of-the-abyss';
    dm.hero.stats.magicAttack = 100;
    dm.hero.stats.critChancePct = 0;
    dm.hero.skillPower = {};
    foeM.stats.maxHp = 5000;
    foeM.hp = 5000;
    foeM.stats.mdef = 0;
    foeM.stats.moveSpeed = 0;
    dm.play();
    run(dm.e, 7000);
    const hm = hits(dm.e, id).filter((e) => e.target === foeM.id);
    expect(hm).toHaveLength(9);
    expect(hm[8].hpLost).toBe(200);
    expect(foeM.deathsCurseUntilMs ?? 0).toBeGreaterThan(dm.e.timeMs);
    expect(dm.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'eternal-torment-slam')).toBe(true);
  });

  it('highlights snowflake tiles, erupts for 450% MATK + 3s Freeze + -20% MDEF, shatters for 400% MATK, and keeps unmarked tiles safe on Glacial Cataclysm', () => {
    const id = 'cryomancer-glacial-cataclysm';
    const d = demo('cryomancer', id);
    const [hero, onTile] = d.e.actors;
    const safeFoe = { ...onTile, id: 'safe-foe', pos: { gx: onTile.pos.gx + 2, gy: onTile.pos.gy + 1 }, stats: { ...onTile.stats } };
    d.e.actors = [hero, onTile, safeFoe];
    hero.stats.magicAttack = 100;
    hero.stats.critChancePct = 0;
    hero.skillPower = {};
    for (const f of [onTile, safeFoe]) {
      f.stats.maxHp = 5000;
      f.hp = 5000;
      f.stats.mdef = 0;
      f.stats.moveSpeed = 0;
    }
    d.play();
    run(d.e, 5600);

    const hOn = hits(d.e, id).filter((e) => e.target === onTile.id);
    const hSafe = hits(d.e, id).filter((e) => e.target === safeFoe.id);
    expect(hOn).toHaveLength(2);
    expect(hOn[0].element).toBe('water');
    expect(hOn[0].hpLost).toBe(450);
    expect(hOn[1].hpLost).toBe(400);
    expect(hSafe).toHaveLength(0);
    expect(onTile.runicMdefShredUntilMs ?? 0).toBeGreaterThan(d.e.timeMs);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'cataclysm-tile-telegraph')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'cataclysm-crystal')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'cataclysm-shatter')).toBe(true);
  });

  it('executes below 25% HP, refunds HP and cooldown on kills, and applies Death’s Curse on Last Reaping', () => {
    const id = 'reaper-last-reaping';
    const d = demo('reaper', id);
    d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
    const [reaper, healthy, weakened] = d.e.actors;
    const doomed = { ...weakened, id: 'doomed', pos: { gx: healthy.pos.gx + 0.5, gy: 0.4 }, stats: { ...weakened.stats } };
    d.e.actors = [reaper, healthy, weakened, doomed];
    reaper.stats.damage = 100;
    reaper.stats.maxHp = 1000;
    reaper.stats.hit = 1000;
    reaper.hp = 500;
    reaper.stats.critChancePct = 0;
    for (const foe of [healthy, weakened, doomed]) {
      foe.stats.def = 0;
      foe.stats.flee = 0;
      foe.stats.moveSpeed = 0;
    }
    healthy.hp = healthy.stats.maxHp = 10_000;
    weakened.hp = weakened.stats.maxHp = 10_000;
    weakened.hp = 2000; // 20% HP -> qualifies for +50% execution (675% ATK)
    doomed.stats.maxHp = 100;
    doomed.hp = 50; // dies on initial 8% Max HP (80) strike
    d.play();
    expect(reaper.hp).toBe(420); // 8% Max HP cost (80) paid on cast
    expect(reaper.lastReapingDrUntilMs).toBeCloseTo(2800);
    run(d.e, 3820);
    const dmgFor = (who: string) => hits(d.e, id).filter(e => e.target === who).map(e => e.damage);
    // First: 2.50*100 + min(0.02*1000, 0.50*100) = 270; Final: 4.50*100 + 50 = 500 (6.75*100 + 50 = 725 <25% HP)
    expect(dmgFor(healthy.id)).toEqual([270, 500]);
    expect(dmgFor(weakened.id)).toEqual([270, 725]);
    expect(dmgFor(doomed.id)).toEqual([270]);
    expect(healthy.deathsCurseUntilMs).toBeCloseTo(2200 + 5000);
    expect(weakened.deathsCurseUntilMs).toBeCloseTo(2200 + 5000);
    expect(reaper.lastReapingDrUntilMs).toBeUndefined();
    // 1 kill -> +2% max HP (+20) plus Grim Momentum 10% spell lifesteal cap (+100) after 8% cost (-80) => 540
    expect(reaper.hp).toBe(540);
    const cd = reaper.skillStates!.find(s => s.skillId === id)!;
    expect(cd.remainingMs).toBeLessThan(60_000 - 5000);
    expect(d.e.events.some(e => e.type === 'ultimate-fx' && e.effect === 'reaping-mark' && e.follow === weakened.id)).toBe(true);
    expect(d.e.events.some(e => e.type === 'ultimate-fx' && e.effect === 'reaping-soul-orb')).toBe(true);
  });

  it('consecrates Seraphim Sanctuary to heal, cleanse, grant 15% ally DR, and smite enemies (+50% vs Undead/Dark)', () => {
    const id = 'priest-seraphim-sanctuary';
    const d = demo('priest', id);
    const foe = d.e.actors.find((a) => a.team !== d.hero.team)!;
    const ally = d.e.actors.find((a) => a.team === 'hero' && a !== d.hero) ?? d.hero;
    d.hero.stats.magicAttack = 100;
    d.hero.skillPower = {};
    ally.hp = 10;
    ally.pos = { gx: foe.pos.gx - 1, gy: foe.pos.gy };
    ally.deathsCurseUntilMs = 9999; // debuff to cleanse
    foe.stats.maxHp = 5000;
    foe.hp = 5000;
    foe.stats.mdef = 0;
    foe.stats.element = 'shadow';
    d.play();
    run(d.e, 4500);

    expect(ally.deathsCurseUntilMs).toBeUndefined();
    expect(ally.hp).toBeGreaterThan(10);
    expect(ally.seraphimDrUntilMs ?? 0).toBeGreaterThan(4000);
    const h = hits(d.e, id).filter((e) => e.target === foe.id);
    expect(h).toHaveLength(5);
    // 140% MATK * 1.25 (Holy vs Shadow element table, no double Undead/Shadow multiplier) = 175
    expect(h.every((e) => e.element === 'holy' && e.hpLost === 175)).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'sanctuary-wings')).toBe(true);
    expect(d.e.events.filter((e) => e.type === 'ultimate-fx' && e.effect === 'sanctuary-pulse')).toHaveLength(5);
  });

  it('conjures Briar-Thorn Maelstrom with 6 vortex pulses, Briar Shatter, Venomous Thorns DoT, and -25% ASPD', () => {
    const id = 'druid-briar-thorn-maelstrom';
    const d = demo('druid', id);
    const foe = d.e.actors.find((a) => a.team !== d.hero.team)!;
    d.hero.stats.magicAttack = 100;
    d.hero.stats.critChancePct = 0;
    d.hero.skillPower = {};
    foe.stats.maxHp = 5000;
    foe.hp = 5000;
    foe.stats.mdef = 0;
    foe.stats.moveSpeed = 0;
    d.play();
    run(d.e, 4100);

    const h = hits(d.e, id).filter((e) => e.target === foe.id);
    expect(h.length).toBeGreaterThanOrEqual(7);
    expect(h[0].hpLost).toBe(100);
    expect(h.some((e) => e.hpLost === 200)).toBe(true);
    expect(foe.briarSlowAspdUntilMs ?? 0).toBeGreaterThan(d.e.timeMs);
    expect(foe.ultimateBleed?.skillId).toBe(id);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'maelstrom-vortex')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'maelstrom-shatter')).toBe(true);
  });

  it('sweeps clockwise then reverse with synced progressive hitboxes and finishes with a 120° forward crescent on Trinity Severance', () => {
    const id = 'warden-trinity-severance';
    const d = demo('warden', id);
    d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
    d.hero.pos = { gx: 0.5, gy: 0.5 };
    d.hero.facing = 'se';
    d.hero.stats.damage = 100;
    d.hero.stats.hit = 1000;
    d.hero.stats.critChancePct = 0;
    d.hero.skillPower = {};
    const [, front, back] = d.e.actors;
    // Front (+gx for se) and Back (-gx for se): Stage 1 sweeps Back -> Left -> Front -> Right, so Back MUST be hit before Front!
    front.pos = { gx: 2.5, gy: 0.5 };
    back.pos = { gx: -1.5, gy: 0.5 };
    for (const f of [front, back]) {
      f.stats.maxHp = 5000;
      f.hp = 5000;
      f.stats.def = 0;
      f.stats.flee = 0;
      f.stats.moveSpeed = 0;
    }
    d.play();
    run(d.e, 3500);

    expect(d.hero.pos).toEqual({ gx: 0.5, gy: 0.5 });
    const hFront = hits(d.e, id).filter((e) => e.target === front.id);
    const hBack = hits(d.e, id).filter((e) => e.target === back.id);
    // Front enemy is hit by all 3 stages: 200 + 250 + 400 = 850% ATK
    expect(hFront).toHaveLength(3);
    expect(hFront.map((e) => e.hpLost)).toEqual([200, 250, 400]);
    // Back enemy is hit by Stage 1 & Stage 2 (200 + 250) but NOT Stage 3 (forward 120° cone only!)
    expect(hBack).toHaveLength(2);
    expect(hBack.map((e) => e.hpLost)).toEqual([200, 250]);
    // Progressive sweep sync: Back is struck BEFORE Front during Stage 1!
    expect(hBack[0].t).toBeLessThan(hFront[0].t);
    expect(front.trinitySlowUntilMs ?? 0).toBeGreaterThan(d.e.timeMs);
    expect(front.trinityDefShredUntilMs ?? 0).toBeGreaterThan(d.e.timeMs);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'trinity-slash-1')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'trinity-slash-2')).toBe(true);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'trinity-final-slash')).toBe(true);
  });

  it.each([
    ['se', 1, 0], ['sw', 0, 1], ['nw', -1, 0], ['ne', 0, -1],
  ] as const)('projects Golden Verdict’s %s lane and clips each side at walls', (facing, dx, dy) => {
    const land = { ...room, bounds: { minGx: -10, maxGx: 10, minGy: -10, maxGy: 10 } };
    const origin = { gx: .5, gy: .5 };
    const aim = { gx: origin.gx + dx*4 - dy, gy: origin.gy + dy*4 + dx };
    const full = goldenVerdictPattern(land, origin, aim, 'se');
    expect(full.facing).toBe(facing);
    expect(full.cells).toHaveLength(16);
    expect(full.cells).toContainEqual({ gx: dx*8, gy: dy*8 });
    expect(full.cells).toContainEqual({ gx: dx*8-dy, gy: dy*8+dx });
    const block = goldenVerdictPattern({ ...land, walls: [{ gx: dx*3, gy: dy*3 }] }, origin, aim, 'se');
    expect(block.bladeReach).toBe(2);
    expect(block.cells).toHaveLength(10);
    expect(block.cells).not.toContainEqual({ gx: dx*4, gy: dy*4 });
    expect(block.cells).toContainEqual({ gx: dx*8-dy, gy: dy*8+dx });
  });

  it('summons 4 Shadow Clones for Phantom Clone Ambush with adaptive max(ATK, MATK) 6x95% + 330%, blind, slow, and no Thunder Seal consume', () => {
    const id = 'ninja-phantom-clone-ambush';
    const ninja = demo('ninja', id);
    const foe = ninja.e.actors.find((a) => a.team !== ninja.hero.team)!;
    ninja.hero.stats.damage = 100;
    ninja.hero.stats.magicAttack = 60;
    ninja.hero.stats.critChancePct = 0;
    ninja.hero.skillPower = {};
    foe.stats.maxHp = 5000;
    foe.hp = 5000;
    foe.stats.def = 10;
    foe.stats.mdef = 80;
    foe.stats.flee = 0;
    foe.stats.moveSpeed = 0;
    foe.thunderSeal = { sourceId: ninja.hero.id, untilMs: 10_000, power: 1 };
    const startPos = { ...ninja.hero.pos };
    ninja.play();
    run(ninja.e, 2700);

    const h = hits(ninja.e, id).filter((e) => e.target === foe.id);
    expect(h).toHaveLength(7); // 6 waves + 1 seal burst
    // Physical mode (ATK >= MATK): 95 - 10 DEF = 85 per wave, 330 - 10 DEF = 320 burst
    expect(h.slice(0, 6).every((e) => e.hpLost === 85)).toBe(true);
    expect(h[6].hpLost).toBe(320);
    // Ultimate cannot consume Thunder Seal
    expect(foe.thunderSeal).not.toBeNull();
    expect(foe.phantomAmbushAccuracyUntilMs ?? 0).toBeGreaterThan(ninja.e.timeMs);
    expect(foe.phantomAmbushSlowUntilMs ?? 0).toBeGreaterThan(ninja.e.timeMs);
    expect(ninja.hero.pos).toEqual(startPos);
    const clones = ninja.e.events.filter((e) => e.type === 'ultimate-fx' && e.effect === 'ambush-clone');
    expect(clones).toHaveLength(4);
    expect(ninja.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'ambush-seal-burst')).toBe(true);

    // Magical mode (MATK > ATK): uses MATK and MDEF, determined once per cast
    const mag = demo('ninja', id);
    const mFoe = mag.e.actors.find((a) => a.team !== mag.hero.team)!;
    mag.hero.stats.damage = 60;
    mag.hero.stats.magicAttack = 100;
    mag.hero.stats.critChancePct = 0;
    mag.hero.skillPower = {};
    mFoe.stats.maxHp = mFoe.hp = 5000;
    mFoe.stats.def = 80;
    mFoe.stats.mdef = 10;
    mFoe.stats.flee = 0;
    mFoe.stats.moveSpeed = 0;
    mag.play();
    // Flip ATK > MATK mid-cast; damage type must stay magical for the cast
    run(mag.e, 100);
    mag.hero.stats.damage = 200;
    run(mag.e, 2700);
    const mh = hits(mag.e, id).filter((e) => e.target === mFoe.id);
    expect(mh).toHaveLength(7);
    expect(mh.slice(0, 6).every((e) => e.hpLost === 85)).toBe(true);
    expect(mh[6].hpLost).toBe(320);
  });

  it('channels Twin-Breath Cataclysm with 5 fire-gale pulses, capped final HP bonus, pushback, 25% DEF shred, 30% DR, and wyvern FX', () => {
    const id = 'dragoon-twin-breath-cataclysm';
    const dragoon = demo('dragoon', id);
    const foe = dragoon.e.actors.find((a) => a.team !== dragoon.hero.team)!;
    dragoon.hero.stats.damage = 100;
    dragoon.hero.stats.maxHp = 1000; // 6% = 60 <= 120% ATK (120)
    dragoon.hero.hp = 1000;
    dragoon.hero.stats.hit = 999;
    dragoon.hero.stats.critChancePct = 0;
    dragoon.hero.skillPower = {};
    foe.stats.maxHp = 5000;
    foe.hp = 5000;
    foe.stats.def = 0;
    foe.stats.flee = 0;
    foe.stats.moveSpeed = 0;
    foe.boss = null;
    foe.trainingDummy = undefined;
    const foeStartGx = foe.pos.gx;
    const heroStart = { ...dragoon.hero.pos };
    dragoon.play();
    run(dragoon.e, 900);
    // Knockback-immune and 30% DR during channel
    expect(dragoon.hero.twinBreathUntilMs ?? 0).toBeGreaterThan(dragoon.e.timeMs);
    run(dragoon.e, 2700);

    const h = hits(dragoon.e, id).filter((e) => e.target === foe.id);
    expect(h).toHaveLength(5);
    expect(h.slice(0, 4).every((e) => e.hpLost === 160)).toBe(true);
    expect(h[4].hpLost).toBe(220); // 160 + min(60, 120)
    expect(foe.scorchedArmorUntilMs ?? 0).toBeGreaterThan(dragoon.e.timeMs);
    expect(foe.pos.gx - foeStartGx).toBeGreaterThan(1.0);
    expect(dragoon.hero.pos).toEqual(heroStart);
    expect(dragoon.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'cataclysm-wyvern')).toBe(true);
    expect(dragoon.e.events.filter((e) => e.type === 'ultimate-fx' && e.effect === 'cataclysm-breath')).toHaveLength(5);

    // Final pulse Max HP bonus is capped at 120% ATK and unaffected by skill level power.
    const d2 = demo('dragoon', id);
    const f2 = d2.e.actors.find((a) => a.team !== d2.hero.team)!;
    d2.hero.stats.damage = 100;
    d2.hero.stats.maxHp = 5000; // 6% = 300, capped at 120% ATK = 120
    d2.hero.hp = 5000;
    d2.hero.stats.hit = 999;
    d2.hero.stats.critChancePct = 0;
    d2.e.skillLevels[id] = 5; // +40% ATK multiplier (10% per level above 1, max Lv 5)
    d2.hero.skillPower = {};
    f2.stats.maxHp = f2.hp = 10000;
    f2.stats.def = 0;
    f2.stats.flee = 0;
    f2.stats.moveSpeed = 0;
    f2.boss = null;
    f2.trainingDummy = undefined;
    d2.play();
    run(d2.e, 2700);
    const h2 = hits(d2.e, id).filter((e) => e.target === f2.id);
    expect(h2).toHaveLength(5);
    expect(h2.slice(0, 4).every((e) => e.hpLost === 224)).toBe(true); // 160 * 1.4
    expect(h2[4].hpLost).toBe(344); // 224 + 120 cap
  });
});


it('keeps Thousand Petal Tempest planted through eight slashes and one radial finisher', () => {
  const id = 'samurai-thousand-petal-tempest';
  const d = demo('samurai', id);
  d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
  const [caster, near, outside] = d.e.actors;
  caster.pos = { gx: 0, gy: 0 };
  caster.stats.damage = 100;
  caster.stats.castSpeedPct = 100;
  near.pos = { gx: 2, gy: 0 };
  outside.pos = { gx: -4.4, gy: 0 };
  for (const foe of [near, outside]) {
    foe.stats.def = 0;
    foe.stats.moveSpeed = 0;
    foe.hp = foe.stats.maxHp = 20_000;
  }
  d.play();
  const cast = d.e.ultimates![0];
  expect(cast.releaseAt - cast.started).toBe(0);
  run(d.e, cast.releaseAt + 2900);
  expect(caster.pos).toEqual(cast.origin);
  expect(caster.petalTempestUntilMs).toBeCloseTo(cast.releaseAt + 3000);
  expect(hits(d.e, id).map(e => [e.target, e.damage])).toEqual(Array(8).fill([near.id, 65]));
  run(d.e, cast.releaseAt + 3020);
  const landed = hits(d.e, id);
  expect(landed.at(-1)).toMatchObject({ target: near.id, damage: 280 });
  expect(landed.at(-1)!.t).toBeCloseTo(cast.releaseAt + 3000);
  expect(near.pos.gx).toBeCloseTo(3);
  expect(near.petalWoundUntilMs).toBeCloseTo(landed.at(-1)!.t + 5000);
  expect(outside.petalWoundUntilMs).toBeUndefined();
  expect(d.e.events.filter(e => e.type === 'ultimate-fx' && e.effect === 'tempest-slash')).toHaveLength(8);
  expect(d.e.events.filter(e => e.type === 'ultimate-fx' && e.effect === 'tempest-finisher')).toHaveLength(1);
});

it('cancels Thousand Petal Tempest on hard crowd control without refreshing existing Petal Wound', () => {
  const id = 'samurai-thousand-petal-tempest';
  const d = demo('samurai', id);
  const [, near] = d.e.actors;
  d.play();
  run(d.e, 850);
  const before = hits(d.e, id).length;
  const woundUntil = near.petalWoundUntilMs;
  expect(before).toBeGreaterThan(0);
  d.hero.stunUntilMs = d.e.timeMs + 1000;
  run(d.e, 3600);
  expect(hits(d.e, id)).toHaveLength(before);
  expect(near.petalWoundUntilMs).toBe(woundUntil);
  expect(d.hero.petalTempestUntilMs).toBeUndefined();
  expect(d.e.events.some(e => e.type === 'ultimate-end' && e.skillId === id && e.cancelled)).toBe(true);
  expect(d.e.events.some(e => e.type === 'ultimate-fx' && e.effect === 'tempest-finisher')).toBe(false);
});

it('hits enemies that enter Thousand Petal Tempest mid-channel with no >500ms silent gap and respects bodyRadius on the edge', () => {
  const id = 'samurai-thousand-petal-tempest';
  const d = demo('samurai', id);
  d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
  const [caster, edgeFoe, lateFoe] = d.e.actors;
  caster.pos = { gx: 0, gy: 0 };
  caster.stats.damage = 100;
  caster.stats.castSpeedPct = 100;
  // Normal enemy bodyRadius is 0.25: 4.15 touches the 4-tile ring; 5.5 starts well outside.
  edgeFoe.pos = { gx: 4.15, gy: 0 };
  lateFoe.pos = { gx: 5.5, gy: 0 };
  for (const foe of [edgeFoe, lateFoe]) {
    foe.stats.def = 0;
    foe.stats.moveSpeed = 0;
    foe.hp = foe.stats.maxHp = 20_000;
  }
  d.play();
  const cast = d.e.ultimates![0];
  run(d.e, cast.releaseAt + 1950);
  const edgeHitsBefore = hits(d.e, id).filter(e => e.target === edgeFoe.id);
  expect(edgeHitsBefore.length).toBeGreaterThan(0);
  expect(hits(d.e, id).filter(e => e.target === lateFoe.id)).toHaveLength(0);

  // Move lateFoe inside during what used to be the 1980->3000ms dead window.
  lateFoe.pos = { gx: 2.5, gy: 0 };
  run(d.e, cast.releaseAt + 2600);
  const lateHitsMid = hits(d.e, id).filter(e => e.target === lateFoe.id);
  expect(lateHitsMid.map(e => e.damage)).toEqual([65, 65]);

  run(d.e, cast.releaseAt + 3050);
  const lateHitsAll = hits(d.e, id).filter(e => e.target === lateFoe.id);
  expect(lateHitsAll.at(-1)?.damage).toBe(280);
});
