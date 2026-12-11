import { describe, expect, it } from 'vitest';
import { ULTIMATE_FX_SKILLS } from '../game/ultimateFxManifest';
import { createEncounter, createSkillDemo, queueManualSkill, stepEncounter, type Encounter, type EncounterEvent, type LiveClassId } from './encounter';
import { CRYPT_ROOM } from './room';
import { LANTERN_ULTIMATES } from './lanternhoodCombat';
import { SKILLS } from './skills';
import { devotionLinkCount, type UltimateId } from './ultimateCombat';

const room = {...CRYPT_ROOM,walls:[]};
const run = (e: Encounter, ms: number) => { while (e.timeMs < ms) stepEncounter(e); };
const hits = (e: Encounter, id: string) => e.events.filter((event): event is Extract<EncounterEvent,{type:'hit'}> =>
  event.type === 'hit' && event.skillId === id);

function demo(troop: LiveClassId,id: UltimateId) {
  const view = createSkillDemo(troop,id,room), e = view.encounter, hero = e.actors[0];
  hero.stats.hit = 250;
  for (const a of e.actors) if (a.team === 'crypt') {
    a.stats.hit = 250;
    a.stats.element = id === 'alchemist-acid-juggling' ? 'earth' : id === 'priest-renovatio' ? 'undead' : 'neutral';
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
      run(enc,700);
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

  it('rolls each Sonic Slash separately while spending Evasion and Lethality only once', () => {
    const id = 'rogue-sonic-slash';
    const d = demo('rogue',id);
    d.hero.stats.critChancePct = 100;
    d.hero.stats.mpRegenPerSec = 0;
    d.hero.skillPower['rogue-evasion'] = 1;
    d.hero.skillPower['rogue-lethality'] = 1;
    d.play();
    run(d.e,4150);
    const contacts = hits(d.e,id);
    expect(contacts).toHaveLength(9);
    const cues = d.e.events.filter((event): event is Extract<EncounterEvent, { type: 'ultimate-fx' }> =>
      event.type === 'ultimate-fx' && event.skillId === id);
    const dash = cues.find((cue) => cue.effect === 'dash-afterimage')!;
    const cuts = cues.filter((cue) => cue.effect === 'crescent-atlas');
    const finish = cues.find((cue) => cue.effect === 'finisher')!;
    expect(dash.facing).toBeDefined();
    expect(cuts.map((cue) => cue.frameOffset)).toEqual([0, 3, 0, 3, 0, 3, 0, 3, 6]);
    expect(cuts.every((cue) => cue.facing === dash.facing && cue.frames === 3)).toBe(true);
    expect(finish.facing).toBe(dash.facing);
    expect(finish.t).toBe(contacts[8].t);
    expect(finish.follow).toBeUndefined();
    expect(new Set(contacts.map((e)=>e.attackId)).size).toBe(1);
    expect(contacts.every((e)=>e.critical)).toBe(true);
    expect(d.e.events.filter((e)=>e.type==='evasion')).toHaveLength(1);
    expect(d.hero.mp).toBeLessThan(d.hero.stats.maxMp! - 10);
    expect(d.e.events.filter((e)=>e.type==='bleed-tick' && e.skillId===id)).toHaveLength(3);
  });

  it('bounces Acid Juggling A/B with falloff, refreshes Corrode, and stops at a lone target', () => {
    const id = 'alchemist-acid-juggling';
    const d = demo('alchemist',id);
    const [,a,b] = d.e.actors;
    d.play();
    run(d.e,1250);
    const impacts = hits(d.e,id);
    expect(impacts.map((e)=>e.target)).toEqual([a.id,b.id,a.id,b.id,a.id]);
    expect(impacts[0].damage).toBeGreaterThan(impacts[4].damage);
    expect(a.corrodeUntilMs).toBeCloseTo(4100);
    const one = demo('alchemist',id);
    one.e.actors.pop();
    one.play();
    run(one.e,1200);
    expect(hits(one.e,id)).toHaveLength(1);
  });

  it('anchors Power Swing fallout at contact and keeps the windup facing', () => {
    const battle = demo('merchant', 'merchant-power-swing');
    battle.play();
    run(battle.e, 600);
    const cues = battle.e.events.filter((e): e is Extract<EncounterEvent, { type: 'ultimate-fx' }> =>
      e.type === 'ultimate-fx' && e.skillId === 'merchant-power-swing');
    const windup = cues.find((e) => e.effect === 'greataxe-spin' && e.frames === 3)!;
    const strike = cues.find((e) => e.effect === 'greataxe-spin' && e.frameOffset === 3)!;
    const residue = cues.find((e) => e.effect === 'coin-crack')!;
    const contact = hits(battle.e, 'merchant-power-swing')[0];
    expect(windup.follow).toBe(battle.hero.id);
    expect(residue.facing).toBe(windup.facing);
    expect(strike.facing).toBe(residue.facing);
    expect(strike.t).toBe(residue.t);
    expect(contact.t).toBe(strike.t);
    expect(strike.at).toEqual(residue.at);
    expect(residue.follow).toBeUndefined();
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

  it('plays the Final Fist contact and ground aftermath at the hit location and time', () => {
    const id = 'brawler-final-fist';
    const d = demo('brawler', id);
    const target = d.e.actors[1];
    const point = { ...target.pos };
    d.play();
    run(d.e, 650);
    const cues = d.e.events.filter((e): e is Extract<EncounterEvent, { type: 'ultimate-fx' }> =>
      e.type === 'ultimate-fx' && e.skillId === id);
    const charge = cues.find((e) => e.effect === 'cast-flare')!;
    const punches = cues.filter((e) => e.effect === 'spirit-fist');
    expect(punches).toHaveLength(1);
    const [fistHit] = punches;
    const ground = cues.find((e) => e.effect === 'ground-slam')!;
    const hit = hits(d.e, id)[0];
    expect(cues.every((e) => e.facing === charge.facing)).toBe(true);
    expect(charge.facing).toBeDefined();
    expect(charge).toMatchObject({ follow: d.hero.id, t: 0, untilMs: 600 });
    expect(fistHit.at).toEqual(d.hero.pos);
    expect(fistHit.to).toEqual(point);
    expect(fistHit.t).toBe(hit.t);
    expect(ground).toMatchObject({ at: point, t: hit.t });
    expect(ground.follow).toBeUndefined();
  });

  it('skips Ultimate stun for bosses and protects regular enemies from immediate restuns', () => {
    const id = 'brawler-final-fist';
    const d = demo('brawler',id);
    const target = d.e.actors[1];
    d.play();
    run(d.e,800);
    expect(target.stunUntilMs).toBeCloseTo(1600);
    expect(target.stunResistUntilMs).toBeCloseTo(7600);
    run(d.e,1800);
    d.play();
    run(d.e,2460);
    expect(target.stunUntilMs).toBeNull();
    const boss = demo('brawler',id);
    boss.e.actors[1].boss='mini';
    const pos={...boss.e.actors[1].pos};
    boss.play();
    run(boss.e,800);
    expect(boss.e.actors[1].stunUntilMs).toBeFalsy();
    expect(boss.e.actors[1].pos).toEqual(pos);
  });

  it('roots Lead Hail for 12 ticks with no shot credit and ends the channel on stun', () => {
    const id = 'gunner-lead-hail';
    const d = demo('gunner',id);
    const from = {...d.hero.pos};
    d.hero.basicShotsFired=2;
    d.play();
    run(d.e,3010);
    expect(hits(d.e,id).filter((e)=>e.target==='skeleton')).toHaveLength(12);
    expect(d.hero.basicShotsFired).toBe(2);
    expect(d.hero.pos).toEqual(from);
    const stopped = demo('gunner',id);
    stopped.play();
    run(stopped.e,700);
    stopped.hero.stunUntilMs=1000;
    run(stopped.e,3000);
    expect(hits(stopped.e,id).filter((e)=>e.target==='skeleton')).toHaveLength(2);
    expect(stopped.e.events.some((e)=>e.type==='ultimate-end' && e.cancelled)).toBe(true);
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

  it('keeps Grim’s Reaper’s bonus outside the crit multiplier and drains current HP once', () => {
    const id = 'reaper-grims-reaper';
    const d = demo('reaper',id);
    Object.assign(d.hero.stats,{damage:20,maxHp:100,range:2,critChancePct:100,critDamagePct:175});
    d.hero.hp=100;
    d.e.actors[1].stats.def=0;
    d.e.skillLevels[id]=10;
    d.play();
    while (!d.e.events.some((e)=>e.type==='hit' && e.attacker===d.hero.id) && d.e.timeMs<2000) stepEncounter(d.e);
    expect(d.e.events.find((e)=>e.type==='hit' && e.attacker===d.hero.id)).toMatchObject({damage:50,critical:true});
    expect(d.hero.hp).toBe(97);
    expect(d.e.events.filter((e)=>e.type==='ultimate-cost' && e.cost==='drain')).toHaveLength(1);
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

  it('resolves 20 Sword Spin ticks and stops Dragon Dash at terrain', () => {
    const spin = demo('warden','warden-sword-spin');
    spin.play();
    run(spin.e,10001);
    expect(hits(spin.e,'warden-sword-spin').filter((e)=>e.target==='skeleton')).toHaveLength(20);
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
