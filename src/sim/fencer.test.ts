// Fencer: Exposed marks, Masterful Parry, Riposte, Piercing Lunge, En Garde and Thousandfold Thrust.
import { describe, expect, it } from 'vitest';
import { fencerExploitWeaknessScaling, fencerParryReductionPct, fencerPrecisionCritDamagePct, SKILL_TUNING } from './combatSkills';
import {
  createClassCombatant, createEncounter, createSkillDemo, SETUPS, stepEncounter,
  type Combatant, type Encounter, type EncounterEvent,
} from './encounter';
import { CRYPT_ROOM } from './room';
import { SKILLS } from './skills';

const room = { ...CRYPT_ROOM, walls: [] };
const run = (e: Encounter, ms: number) => { const end = e.timeMs + ms; while (e.timeMs < end) stepEncounter(e); };
type Hit = Extract<EncounterEvent, { type: 'hit' }>;
const hitsBy = (e: Encounter, attacker: string, skillId?: string) => e.events.filter((x): x is Hit =>
  x.type === 'hit' && x.attacker === attacker && (skillId === undefined ? !x.skillId : x.skillId === skillId));
const fencerLevels = Object.fromEntries(SKILLS.filter((s) => s.troopId === 'fencer').map((s) => [s.id, 1]));

function duel(skills: (string | null)[], foeStats: Partial<Combatant['stats']> = {}) {
  const enc = createEncounter({
    id: 'fencer-duel', label: '', warden: { pos: { gx: -1, gy: 0 }, facing: 'se' },
    waves: [[{ id: 'skeleton', kind: 'skeleton', pos: { gx: 0.4, gy: 0 }, facing: 'nw', stats: { maxHp: 5000, hit: 300, ...foeStats } }]],
  }, { room, skillLevels: fencerLevels, activeParty: ['fencer'], equippedActiveSkills: { fencer: skills } });
  const fencer = enc.actors.find((a) => a.id === 'fencer')!;
  fencer.pos = { gx: -1, gy: 0 };
  fencer.stats.hit = 300;
  return { enc, fencer, foe: enc.actors.find((a) => a.team === 'crypt')! };
}

describe('Fencer', () => {
  it('fights in the QA party setup and wins', () => {
    const enc = createEncounter(SETUPS.find((s) => s.id === 'crypt-party-fencer')!, { room: CRYPT_ROOM, skillLevels: fencerLevels });
    expect(enc.actors.find((a) => a.id === 'fencer')?.fencer).toBe(true);
    run(enc, 60_000);
    expect(enc.winner).toBe('hero');
    expect(enc.events.some((e) => e.type === 'hit' && e.attacker === 'fencer')).toBe(true);
  });

  it('Exploit Weakness exposes the target on every 3rd basic in a row, for that Fencer only, with Lv.1–10 linear Max HP/ATK caps', () => {
    const { enc, fencer, foe } = duel([null, null, null], { damage: 0 });
    run(enc, 8000);
    const basics = hitsBy(enc, 'fencer');
    const exposed = enc.events.filter((x) => x.type === 'fencer-exposed');
    expect(basics.length).toBeGreaterThanOrEqual(3);
    expect(exposed.length).toBe(Math.floor(basics.length / SKILL_TUNING.fencer.exposed.hitsPerTrigger));
    expect(foe.exposed?.sourceId).toBe(fencer.id);
    expect(foe.exposed!.maxHpPct).toBeCloseTo(0.015);
    expect(foe.exposed!.atkCapMul).toBeCloseTo(0.8);

    // Check Lv.1 / Lv.5.5-ish / Lv.10 linear interpolation helpers
    expect(fencerExploitWeaknessScaling(1)).toEqual({ maxHpPct: 0.015, atkCapMul: 0.8 });
    expect(fencerExploitWeaknessScaling(10)).toEqual({ maxHpPct: 0.02, atkCapMul: 1.0 });
    expect(fencerPrecisionCritDamagePct(1)).toBeCloseTo(15);
    expect(fencerPrecisionCritDamagePct(10)).toBeCloseTo(25);
    expect(fencerParryReductionPct(1)).toBeCloseTo(45);
    expect(fencerParryReductionPct(10)).toBeCloseTo(55);

    // Verify cap & owner exclusivity & DEF respect & no-crit on Exposed bonus damage
    const capEnc = createEncounter({
      id: 'fencer-cap', label: '', warden: { pos: { gx: -1, gy: 0 }, facing: 'se' },
      waves: [[{ id: 'tank', kind: 'skeleton', pos: { gx: 0.4, gy: 0 }, facing: 'nw',
        stats: { maxHp: 10_000, def: 20, flee: 0, damage: 0, element: 'neutral' } }]],
    }, { room, skillLevels: { ...fencerLevels, 'fencer-exploit-weakness': 10 }, activeParty: ['fencer'], equippedActiveSkills: { fencer: [null, null, null] } });
    const f1 = capEnc.actors.find((a) => a.id === 'fencer')!;
    const f2 = createClassCombatant({ id: 'fencer-2', classId: 'fencer', team: 'hero', pos: { gx: 0.4, gy: 1.0 }, facing: 'ne',
      skillLevels: fencerLevels, activeSkills: [] });
    f2.stats.damage = 100; f2.stats.hit = 1000; f2.stats.critChancePct = 0; f2.stats.attackSpeedPct = 0;
    capEnc.actors.push(f2);
    const tank = capEnc.actors.find((a) => a.team === 'crypt')!;
    f1.pos = { gx: -1, gy: 0 }; f1.stats.damage = 100; f1.stats.hit = 1000; f1.stats.critChancePct = 0;
    delete f1.skillPower['fencer-duelists-precision'];
    delete f2.skillPower['fencer-duelists-precision'];
    // Set tank Exposed by f1 at Lv.10: min(10000*0.02, 100*1.0) = 100 bonus damage, 10% DEF bypass (20 -> 18)
    tank.exposed = { sourceId: f1.id, maxHpPct: 0.02, atkCapMul: 1.0, untilMs: capEnc.timeMs + 5000 };
    run(capEnc, 1200);
    // f1: 100 base + 100 capped bonus = 200 nominal, -18 DEF (10% bypass) = 182 hpLost
    const f1Hit = hitsBy(capEnc, f1.id)[0];
    expect(f1Hit).toMatchObject({ damage: 200, hpLost: 182, critical: false });
    // f2 did NOT apply Exposed: no bonus, no DEF bypass -> 100 - 20 = 80 hpLost
    const f2Hit = hitsBy(capEnc, f2.id)[0];
    expect(f2Hit).toMatchObject({ damage: 100, hpLost: 80, critical: false });
  });

  it('Riposte guards, counters for 2.5x as a guaranteed crit (+50 pp fixed), ignores 35% DEF vs Exposed, and exposes after damage', () => {
    const { enc, fencer } = duel(['fencer-riposte', null, null], { damage: 20 });
    run(enc, 3000);
    const guard = enc.events.find((x) => x.type === 'fencer-riposte-guard');
    const block = enc.events.find((x) => x.type === 'fencer-riposte-block');
    const counter = hitsBy(enc, 'fencer', 'fencer-riposte');
    expect(guard).toBeDefined();
    expect(block).toBeDefined();
    expect(counter.length).toBe(1);
    expect(counter[0].critical).toBe(true);
    const cut = enc.events.find((x): x is Hit => x.type === 'hit' && x.target === fencer.id && x.t === block!.t);
    expect(cut?.blocked).toBeGreaterThan(0);

    // Non-Exposed vs Exposed Riposte with 0% base crit chance (guaranteed crit + fixed +50 pp crit dmg)
    for (const preExposed of [false, true]) {
      const rEnc = createEncounter({
        id: `riposte-${preExposed}`, label: '', warden: { pos: { gx: -1, gy: 0 }, facing: 'se' },
        waves: [[{ id: 'foe', kind: 'skeleton', pos: { gx: 0.4, gy: 0 }, facing: 'nw',
          stats: { maxHp: 10_000, def: 100, flee: 0, damage: 20, hit: 1000, element: 'neutral' } }]],
      }, { room, skillLevels: { ...fencerLevels, 'fencer-riposte': 1 }, activeParty: ['fencer'], equippedActiveSkills: { fencer: ['fencer-riposte', null, null] } });
      const rf = rEnc.actors.find((a) => a.id === 'fencer')!;
      const rFoe = rEnc.actors.find((a) => a.team === 'crypt')!;
      rf.pos = { gx: -1, gy: 0 };
      rf.stats.damage = 100; rf.stats.hit = 1000; rf.stats.critChancePct = 0; rf.stats.critDamagePct = 175;
      delete rf.skillPower['fencer-duelists-precision'];
      if (preExposed) rFoe.exposed = { sourceId: rf.id, maxHpPct: 0.015, atkCapMul: 0.8, untilMs: 5000 };
      run(rEnc, 2500);
      const hit = hitsBy(rEnc, rf.id, 'fencer-riposte')[0];
      expect(hit.critical).toBe(true);
      // Base 250 * 2.25 (175 + 50 pp fixed) = 563 (round(562.5)). Exposed adds min(150, 80) = 80 -> 643.
      // DEF: 100 non-exposed -> 563 - 100 = 463; 65 exposed (35% ignore) -> 643 - 65 = 578.
      expect(hit.damage).toBe(preExposed ? 643 : 563);
      expect(hit.hpLost).toBe(preExposed ? 578 : 463);
      // Exposed applied/refreshed after damage
      expect(rFoe.exposed?.sourceId).toBe(rf.id);
    }
  });

  it('Riposte refunds half its cooldown when no hit lands', () => {
    const { enc, fencer, foe } = duel(['fencer-riposte', null, null], { damage: 0 });
    const st = fencer.skillStates!.find((s) => s.skillId === 'fencer-riposte')!;
    st.remainingMs = st.cooldownMs;
    fencer.riposte = { attackerId: foe.id, reductionPct: 70, untilMs: enc.timeMs + 10, hitTaken: false };
    run(enc, 50);
    expect(fencer.riposte).toBeUndefined();
    expect(st.remainingMs).toBeLessThanOrEqual(st.cooldownMs / 2);
    expect(enc.events.some((x) => x.type === 'fencer-refund' && x.skillId === 'fencer-riposte')).toBe(true);
  });

  it('Masterful Parry cuts one frontal physical hit every 8 s', () => {
    const { enc, fencer } = duel([null, null, null], { damage: 20 });
    run(enc, 9000);
    const parries = enc.events.filter((x) => x.type === 'fencer-parry');
    expect(parries.length).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < parries.length; i++) expect(parries[i].t - parries[i - 1].t).toBeGreaterThanOrEqual(8000 - 1);
    const parried = enc.events.find((x): x is Hit => x.type === 'hit' && x.target === fencer.id && x.t === parries[0].t);
    expect(parried?.blocked).toBeGreaterThan(0);
  });

  it('Piercing Lunge dashes in from range, exposes before damage, and hits for 1.75x + Exposed bonus', () => {
    const { enc, fencer, foe } = duel(['fencer-piercing-lunge', null, null], { damage: 0, def: 0, flee: 0, element: 'neutral' });
    foe.pos = { gx: 2.2, gy: 0 };
    foe.stats.moveSpeed = 0;
    fencer.stats.damage = 100;
    fencer.stats.critChancePct = 0;
    fencer.skillPower['fencer-piercing-lunge'] = 1;
    delete fencer.skillPower['fencer-duelists-precision'];
    const start = { ...fencer.pos };
    run(enc, 1200);
    const lunge = hitsBy(enc, 'fencer', 'fencer-piercing-lunge');
    expect(lunge.length).toBe(1);
    expect(fencer.pos.gx - start.gx).toBeGreaterThan(1);
    expect(foe.exposed?.sourceId).toBe(fencer.id);
    // 1.75x * 100 = 175 + min(5000 * 0.015, 100 * 0.8) = 175 + 75 = 250
    expect(lunge[0].damage).toBe(250);
    const expEvt = enc.events.find((x) => x.type === 'fencer-exposed')!;
    expect(expEvt.t).toBeLessThanOrEqual(lunge[0].t);
  });

  it('En Garde raises attack speed (+25%), crit (+15%), and physical damage (+15%) for 8 s', () => {
    const { enc, fencer } = duel(['fencer-en-garde', null, null], { damage: 0 });
    run(enc, 1500);
    expect(fencer.enGarde?.speedPct).toBe(25);
    expect(fencer.enGarde?.critPct).toBe(15);
    expect(fencer.enGarde?.damagePct).toBe(15);
    run(enc, SKILL_TUNING.fencer.enGarde.durationMs);
    expect(fencer.enGarde).toBeUndefined();
  });

  it('Disarming Thrust applies -15% physical damage and -15% DEF for 4 s', () => {
    const demo = createSkillDemo('fencer', 'fencer-disarming-thrust', room);
    const enc = demo.encounter;
    const [fencer, foe] = enc.actors;
    fencer.stats.hit = 1000;
    fencer.stats.damage = 100;
    fencer.stats.critChancePct = 0;
    fencer.skillPower['fencer-piercing-lunge'] = 1;
    delete fencer.skillPower['fencer-duelists-precision'];
    foe.stats.def = 100;
    foe.stats.flee = 0;
    foe.stats.element = 'neutral';
    foe.stats.maxHp = foe.hp = 5000;
    demo.play();
    run(enc, 1000);
    expect(foe.newSkillStatus?.disarmUntil).toBeGreaterThan(enc.timeMs);
    // Subsequent hit while disarmed sees 15% less DEF (100 -> 85)
    fencer.stats.aggroRange = 5;
    foe.pos = { gx: fencer.pos.gx + 1, gy: fencer.pos.gy };
    fencer.attack = null;
    fencer.cooldownMs = 0;
    enc.skillMode = 'auto';
    run(enc, 2200);
    const afterHit = hitsBy(enc, fencer.id)[0];
    expect(afterHit.damage - afterHit.hpLost).toBe(85);
  });

  it('limits Exposed bonus damage to once per target per cast and applies Duelist\'s Precision +15%–25% crit damage', () => {
    const { enc, fencer, foe } = duel([null, null, null], { maxHp: 10_000, def: 0, flee: 0, damage: 0, element: 'neutral' });
    fencer.stats.damage = 100;
    fencer.stats.critChancePct = 100;
    fencer.stats.critDamagePct = 175;
    // Set Duelist's Precision Lv.10 (+25 pp crit dmg against Exposed)
    fencer.fencerSkillLevels = { exploit: 1, precision: 10, parry: 1 };
    fencer.skillPower['fencer-duelists-precision'] = 2.35;
    foe.exposed = { sourceId: fencer.id, maxHpPct: 0.015, atkCapMul: 0.8, untilMs: 10_000 };
    run(enc, 900);
    const first = hitsBy(enc, fencer.id)[0];
    // Base 100 * (175 + 25 = 200%) = 200 + 80 Exposed bonus (cannot crit!) = 280
    expect(first).toMatchObject({ damage: 280, hpLost: 280, critical: true });
    // Now verify Feinting Step at Lv.10 Exploit Weakness caps at 1.5x (1.5 * 100 = 150)
    const fsDemo = createSkillDemo('fencer', 'fencer-feinting-step', room);
    const fEnc = fsDemo.encounter;
    const [ff, fFoe] = fEnc.actors;
    ff.stats.hit = 1000; ff.stats.damage = 100; ff.stats.critChancePct = 0;
    ff.fencerSkillLevels = { exploit: 10, precision: 0, parry: 1 };
    delete ff.skillPower['fencer-duelists-precision'];
    fFoe.stats.maxHp = fFoe.hp = 20_000; fFoe.stats.def = 0; fFoe.stats.element = 'neutral';
    fsDemo.play();
    run(fEnc, 800);
    const fsHit = hitsBy(fEnc, ff.id, 'fencer-feinting-step')[0];
    // Base 125 + min(20000 * 0.02 * 1.5, 100 * 1.0 * 1.5) = 125 + 150 = 275
    expect(fsHit.damage).toBe(275);
  });

  it('Starpoint Constellation traces 5 star lunges plus a central detonation and returns to origin', () => {
    const id = 'fencer-starpoint-constellation';
    const hero = createClassCombatant({ id: 'fencer', classId: 'fencer', team: 'hero', pos: { gx: -0.7, gy: 0 }, facing: 'se',
      skillLevels: { [id]: 1 } });
    const demo = createSkillDemo('fencer', id, room);
    const enc = demo.encounter;
    const fencer = enc.actors[0];
    fencer.stats.hit = 1000;
    fencer.stats.damage = 40;
    fencer.stats.critChancePct = 0;
    expect(hero.skillStates?.some((s) => s.skillId === id)).toBe(true);
    const from = { ...fencer.pos };
    demo.play();
    run(enc, 2700);
    const hits = hitsBy(enc, 'fencer', id).filter((h) => h.target === enc.actors[1].id);
    expect(hits.length).toBe(6);
    expect(hits.at(-1)!.damage).toBeGreaterThan(hits[0].damage * 2);
    expect(fencer.pos).toEqual(from);
    expect(enc.events.some((x) => x.type === 'ultimate-end' && x.skillId === id && !x.cancelled)).toBe(true);
  });

  it('every Fencer skill has a playable preview', () => {
    for (const skill of SKILLS.filter((s) => s.troopId === 'fencer')) {
      const demo = createSkillDemo('fencer', skill.id, room);
      expect(demo.canPlay, skill.id).toBe(true);
      demo.play();
      run(demo.encounter, 2500);
      expect(demo.encounter.events.length, skill.id).toBeGreaterThan(0);
    }
  });
});
