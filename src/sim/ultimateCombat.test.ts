import { describe, expect, it } from 'vitest';
import { ULTIMATE_FX_SKILLS } from '../game/ultimateFxManifest';
import { createEncounter, createSkillDemo, queueManualSkill, stepEncounter, type Encounter, type EncounterEvent, type LiveClassId } from './encounter';
import { CRYPT_ROOM } from './room';
import { LANTERN_ULTIMATES } from './lanternhoodCombat';
import { SKILLS } from './skills';
import { devotionLinkCount, type UltimateId } from './ultimateCombat';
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
    a.stats.element = id === 'priest-renovatio' ? 'undead' : 'neutral';
  }
  return {...view,e,hero};
}

describe('live Ultimates', () => {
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
    const id = 'warden-sword-spin';
    const setup = {id:'ultimate-loadout',label:'',warden:{pos:{gx:.5,gy:.5},facing:'se' as const},waves:[[
      {id:'skeleton',kind:'skeleton' as const,pos:{gx:1.1,gy:.5},facing:'nw' as const,stats:{maxHp:1000,damage:0}},
    ]]};
    for (const mode of ['auto','manual'] as const) {
      const enc = createEncounter(setup,{room,skillMode:mode,requireUnlockedSkills:true,skillLevels:{[id]:1},equippedActiveSkills:{warden:[id]}});
      if (mode==='manual') expect(queueManualSkill(enc,'warden',id)).toBe(true);
      run(enc,2700);
      expect(hits(enc,id).length).toBe(1);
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

  it('delivers eight Thousand Cuts slashes plus circular finisher, applies Deep Wound, and returns to origin', () => {
    const id = 'rogue-thousand-cuts';
    const d = demo('rogue', id);
    d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
    const [rogue, target, other] = d.e.actors;
    const origin = { gx: -2, gy: 0 };
    rogue.pos = { ...origin };
    rogue.stats.damage = 100;
    rogue.stats.hit = 1000;
    rogue.stats.critChancePct = 0;
    target.pos = { gx: 2, gy: 0 };
    other.pos = { gx: 3.5, gy: 1.5 };
    for (const foe of [target, other]) {
      foe.stats.def = 0;
      foe.stats.flee = 0;
      foe.stats.moveSpeed = 0;
      foe.hp = foe.stats.maxHp = 20_000;
    }
    d.play();
    run(d.e, 1000);
    expect(rogue.thousandCutsUntilMs).toBe(2800);
    expect(Math.hypot(rogue.pos.gx - 2, rogue.pos.gy)).toBeLessThan(0.6);
    run(d.e, 3150);
    expect(rogue.pos).toEqual(origin);
    expect(rogue.thousandCutsUntilMs).toBeUndefined();
    const dmgFor = (who: string) => hits(d.e, id).filter(e => e.target === who).map(e => e.damage);
    expect(dmgFor(target.id)).toEqual([...Array(8).fill(65), 280]);
    expect(dmgFor(other.id)).toEqual([...Array(8).fill(65), 280]);
    expect(target.deepWoundUntilMs).toBeCloseTo(2400 + 5000);
    expect(target.ultimateBleed?.damage).toBe(30);
    run(d.e, 7500);
    expect(d.e.events.filter(e => e.type === 'bleed-tick' && e.skillId === id && e.target === target.id).length).toBeGreaterThanOrEqual(5);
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
    expect(cast.releaseAt).toBe(400);
    run(d.e, 500);
    const locked = { ...target.pos };
    target.pos = { gx: locked.gx + 5, gy: locked.gy };
    run(d.e, 2100);
    expect(hits(d.e,id).some(e => e.target === target.id)).toBe(false);
    const fields = d.e.events.flatMap(e => e.type === 'ultimate-fx' &&
      ['reaction-warning','reaction-rupture','reaction-chain','reaction-finale'].includes(e.effect) ? [e.at] : []);
    expect(fields).toEqual(Array(4).fill(locked));
  });

  it('charges Runaway Fortune along a 7-tile path, pushes enemies 1 tile, explodes for 450% ATK + stun, and keeps Merchant at origin', () => {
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
    // midFoe is at gx=2 -> hit by cart (350) and pushed to gx=3 (outside 3-tile explosion at gx=7)
    expect(dmgFor(midFoe.id)).toEqual([350]);
    expect(midFoe.pos.gx).toBeCloseTo(3);
    // endFoe is at gx=6.5 -> hit by cart (350), pushed to gx=7.5 (inside 3-tile explosion at gx=7) -> hit by explosion (450)
    expect(dmgFor(endFoe.id)).toEqual([350, 450]);
    expect(endFoe.stunUntilMs).toBeCloseTo(1800 + 1500);
    expect(endFoe.brokenEquipmentUntilMs).toBeCloseTo(1800 + 6000);
    expect(midFoe.brokenEquipmentUntilMs).toBeGreaterThan(1800);
  });

  it('locks Sharpshoot for three seconds, fires one forced-Neutral hit and starts a 20-second cooldown', () => {
    const id = 'archer-sharpshoot';
    const d = demo('archer', id);
    const target = d.e.actors[1];
    const bystander = { ...target, id: 'bystander', pos: { ...target.pos } };
    d.e.actors.push(bystander);
    d.hero.stats.castSpeedPct = 200;
    d.hero.stats.weaponElement = 'fire';
    const hp = bystander.hp;
    d.play();
    const state = d.hero.skillStates!.find((s) => s.skillId === id)!;
    expect(d.hero.attack?.castMs).toBe(3000);
    expect(state.remainingMs).toBe(20000);
    run(d.e, 2980);
    expect(hits(d.e, id)).toHaveLength(0);
    expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'aimed-arrow')).toBe(false);
    run(d.e, 3060);
    const arrow = d.e.events.find((e) => e.type === 'ultimate-fx' && e.effect === 'aimed-arrow');
    expect(arrow).toMatchObject({ t: expect.closeTo(3000), target: target.id, facing: 'se', travelMs: 180 });
    expect(hits(d.e, id)).toHaveLength(0);
    run(d.e, 3240);
    expect(hits(d.e, id)).toHaveLength(1);
    const hit = hits(d.e, id)[0];
    expect(hit).toMatchObject({ target: target.id, element: 'neutral' });
    expect(d.e.events).toContainEqual(expect.objectContaining({ type: 'ultimate-fx', effect: 'impact-star', t: hit.t }));
    expect(bystander.hp).toBe(hp);
    expect(state.remainingMs).toBeCloseTo(20000 - d.e.timeMs);
  });

  it('cancels Sharpshoot when the locked enemy dies or a wall blocks the shot during the windup', () => {
    for (const reason of ['target', 'wall'] as const) {
      const id = 'archer-sharpshoot';
      const d = demo('archer', id);
      d.play();
      run(d.e, 1000);
      if (reason === 'target') {
        d.e.actors[1].hp = 0;
        d.e.actors[1].state = 'dead';
      } else d.e.room = { ...d.e.room, walls: [{ gx: 0, gy: 0 }] };
      run(d.e, 3300);
      expect(d.e.events.some((e) => e.type === 'ultimate-fx' && e.effect === 'aimed-arrow')).toBe(false);
      expect(d.e.events).toContainEqual(expect.objectContaining({ type: 'ultimate-end', skillId: id, cancelled: true }));
    }
  });

  it('uses a fixed Thunderstorm windup and seven ticks at Lv 10', () => {
    const id = 'wizard-thunderstorm';
    const d = demo('wizard',id);
    d.e.skillLevels[id]=10;
    d.hero.stats.castSpeedPct=0;
    d.play();
    run(d.e,5550);
    const strikes = hits(d.e,id).filter((e)=>e.target==='skeleton');
    expect(strikes).toHaveLength(7);
    expect(strikes[0].t).toBeCloseTo(2000);
    expect(strikes[6].t).toBeCloseTo(5000);
    const cues = d.e.events.filter((e): e is Extract<EncounterEvent, { type: 'ultimate-fx' }> =>
      e.type === 'ultimate-fx' && e.skillId === id);
    const pulses = cues.filter((e) => e.effect === 'field-pulse');
    const leaders = cues.filter((e) => e.effect === 'lightning-bolt' && e.frames === 1);
    const bolts = cues.filter((e) => e.effect === 'lightning-bolt' && e.frameOffset === 1);
    expect(pulses.map((e) => e.t)).toEqual(strikes.map((e) => e.t));
    expect(leaders).toHaveLength(21);
    expect(bolts).toHaveLength(21);
    for (const [i, bolt] of bolts.entries()) {
      expect(bolt.at).toEqual(leaders[i].at);
      expect(bolt.t).toBe(pulses[Math.floor(i / 3)].t);
      expect(bolt.facing).toBeDefined();
      expect(bolt.facing).toEqual(cues[0].facing);
    }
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

  it('moves Death Carousel at 70% speed and resolves ten bursts before its shockwave', () => {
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
    expect(cast.releaseAt - cast.started).toBe(200);
    run(d.e, cast.releaseAt + 1000);
    expect(gunner.pos.gx).toBeCloseTo(.7, 1);
    expect(gunner.deathCarouselUntilMs).toBeCloseTo(cast.releaseAt + 3000);
    run(d.e, cast.releaseAt + 3020);
    const attacks = hits(d.e, id);
    expect(attacks.map(e => [e.target, e.damage])).toEqual([...Array(10).fill([near.id, 55]), [near.id, 250]]);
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

  it('redirects Devotion after the ally shield and bypasses the Crusader shield', () => {
    const id = 'crusader-devotion';
    const d = demo('crusader',id);
    const ally = d.e.actors.find((a)=>a.team==='hero' && a!==d.hero)!;
    ally.skillStates=[];
    ally.skillPower={};
    ally.shield={amount:4,untilMs:10000,skillId:'test'};
    d.hero.shield={amount:100,untilMs:10000,skillId:'test'};
    const startingHp=d.hero.hp;
    d.play();
    run(d.e,800);
    expect(d.hero.hp).toBe(startingHp-4);
    expect(d.hero.shield?.amount).toBe(100);
    expect(ally.hp).toBe(ally.stats.maxHp-4);
    expect([1,3,6,9,10].map(devotionLinkCount)).toEqual([1,2,3,4,4]);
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
    doomed.stats.maxHp = 400;
    doomed.hp = 200; // dies on initial 250% ATK strike
    d.play();
    run(d.e, 3820);
    const dmgFor = (who: string) => hits(d.e, id).filter(e => e.target === who).map(e => e.damage);
    expect(dmgFor(healthy.id)).toEqual([250, 450]);
    expect(dmgFor(weakened.id)).toEqual([250, 675]);
    expect(dmgFor(doomed.id)).toEqual([250]);
    expect(healthy.deathsCurseUntilMs).toBeCloseTo(2200 + 5000);
    expect(weakened.deathsCurseUntilMs).toBeCloseTo(2200 + 5000);
    // 1 kill -> +5% max HP (+50 HP -> 550) and -2s cooldown refund
    expect(reaper.hp).toBe(550);
    const cd = reaper.skillStates!.find(s => s.skillId === id)!;
    expect(cd.remainingMs).toBeLessThan(60_000 - 5000);
    expect(d.e.events.some(e => e.type === 'ultimate-fx' && e.effect === 'reaping-mark' && e.follow === weakened.id)).toBe(true);
    expect(d.e.events.some(e => e.type === 'ultimate-fx' && e.effect === 'reaping-soul-orb')).toBe(true);
  });

  it('heals allies and deals Holy damage to undead inside Renovatio on its own clock', () => {
    const id = 'priest-renovatio';
    const d = demo('priest',id);
    const ally = d.e.actors.find((a)=>a.team==='hero' && a!==d.hero)!;
    const hp = ally.hp;
    d.play();
    run(d.e,1001);
    expect(ally.hp).toBeGreaterThan(hp);
    const strike = hits(d.e,id)[0];
    expect(strike).toMatchObject({target:'skeleton',element:'holy',elementPct:150,t:expect.closeTo(1000)});
    const cues = d.e.events.filter((e): e is Extract<EncounterEvent, { type: 'ultimate-fx' }> =>
      e.type === 'ultimate-fx' && e.skillId === id);
    const growth = cues.find((e) => e.effect === 'tree-growth')!;
    const sway = cues.find((e) => e.effect === 'tree-sway')!;
    const pulse = cues.find((e) => e.effect === 'healing-pulse')!;
    expect(growth.facing).toBeDefined();
    expect(sway.t - growth.t).toBe(600);
    expect(growth.untilMs).toBe(sway.t);
    expect(cues.every((e) => e.facing === growth.facing)).toBe(true);
    expect(pulse.at).toEqual(growth.at);
    expect(pulse.t).toBe(strike.t);
    expect(cues.some((e) => e.effect === 'healing-mote' && e.target === ally.id && e.t === pulse.t)).toBe(true);
    const nonUndead = demo('priest',id);
    nonUndead.e.actors[1].monster='slime';
    nonUndead.e.actors[1].stats.element='neutral';
    nonUndead.play();
    run(nonUndead.e,1001);
    expect(hits(nonUndead.e,id)).toHaveLength(0);
  });

  it('lands Golden Verdict on its marked tiles together after a fixed cast', () => {
    const id = 'warden-sword-spin';
    const d = demo('warden', id);
    d.e.room = { ...room, bounds: { minGx: -12, maxGx: 12, minGy: -12, maxGy: 12 } };
    d.hero.pos = { gx: .5, gy: .5 };
    d.hero.stats.castSpeedPct = 80;
    const [, first, second] = d.e.actors;
    first.pos = { gx: 2.5, gy: 1.5 };
    second.pos = { gx: 8.5, gy: 1.5 };
    d.play();
    const cast = d.e.ultimates![0];
    expect(cast.releaseAt - cast.started).toBe(2500);
    expect(cast.verdict?.cells).toHaveLength(16);
    expect(cast.verdict?.facing).toBe('se');
    const warnings = d.e.events.flatMap(e => e.type === 'ultimate-fx' && e.effect === 'verdict-warning' ? [e.at] : []);
    run(d.e, 2480);
    expect(d.hero.pos).toEqual({ gx: .5, gy: .5 });
    expect(hits(d.e, id)).toHaveLength(0);
    run(d.e, 2600);
    expect(hits(d.e, id).map(e => e.target).sort()).toEqual([first.id, second.id].sort());
    for (const hit of hits(d.e, id)) expect(hit.t).toBeCloseTo(cast.releaseAt);
    const impact = d.e.events.flatMap(e => e.type === 'ultimate-fx' && e.effect === 'verdict-impact' ? [e.at] : []);
    expect(impact).toEqual(warnings);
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

  it('stops Dragon Dash at terrain', () => {
    const dragoon = demo('dragoon','dragoon-dragon-dash');
    dragoon.e.room={...dragoon.e.room,walls:[{gx:0,gy:0}]};
    dragoon.play();
    run(dragoon.e,400);
    expect(dragoon.hero.pos.gx).toBeLessThan(0);
    expect(hits(dragoon.e,'dragoon-dragon-dash')).toHaveLength(0);
    const wake = dragoon.e.events.filter((e) => e.type === 'ultimate-fx' && e.effect === 'fire-streak');
    for (const e of wake) {
      if (e.type !== 'ultimate-fx') continue;
      expect(e.at.gx).toBeLessThan(0);
      expect(e.follow).toBeUndefined();
    }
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
  outside.pos = { gx: -4.1, gy: 0 };
  for (const foe of [near, outside]) {
    foe.stats.def = 0;
    foe.stats.moveSpeed = 0;
    foe.hp = foe.stats.maxHp = 20_000;
  }
  d.play();
  const cast = d.e.ultimates![0];
  expect(cast.releaseAt - cast.started).toBe(250);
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
