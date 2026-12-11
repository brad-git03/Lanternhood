import { describe, expect, it } from 'vitest';
import { createSkillDemo, queueManualSkill, stepEncounter, type Encounter } from './encounter';
import { CRYPT_ROOM } from './room';

const room = { ...CRYPT_ROOM, walls: [] };
const arrival = "reaper-deaths-arrival";
const pact = "reaper-blood-pact";
const run = (enc: Encounter, ms: number) => { while (enc.timeMs < ms) stepEncounter(enc); };

describe('Reaper active skills', () => {
  it("moves during Death's Arrival, then hits and taunts each enemy in the slash", () => {
    const demo = createSkillDemo('reaper', arrival, room);
    const enc = demo.encounter;
    const [hero, ...foes] = enc.actors;
    const start = { ...hero.pos };
    hero.stats.damage = 100;
    hero.stats.hit = 1000;
    hero.stats.critChancePct = 0;
    for (const foe of foes) { foe.stats.element = 'neutral'; foe.stats.def = 0; }
    demo.play();
    expect(hero.attack?.deathArrival).toBeDefined();
    run(enc, 1000);
    const slash = enc.events.find((event) => event.type === 'death-arrival-slash')!;
    expect(slash).toBeDefined();
    expect(Math.hypot(slash.at.gx - start.gx, slash.at.gy - start.gy)).toBeGreaterThan(2);
    expect(Math.hypot(slash.at.gx - start.gx, slash.at.gy - start.gy)).toBeLessThanOrEqual(3.5);
    const hits = enc.events.filter((event) => event.type === 'hit' && event.skillId === arrival);
    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatchObject({ t: slash.t, damage: 135 });
    for (const foe of foes) expect(foe.taunt).toMatchObject({ targetId: hero.id, untilMs: slash.t + 1500 });
    expect(hero.deathArrivalGuardUntilMs).toBe(slash.t + 3000);
    expect(hero.skillStates?.find((s) => s.skillId === arrival)?.cooldownMs).toBe(16000);
  });

  it('waits for the Blood Pact threshold and heals from real HP damage on a basic attack', () => {
    const enc = createSkillDemo('reaper', pact, room).encounter;
    const hero = enc.actors[0];
    const foe = createSkillDemo('reaper', arrival, room).encounter.actors[1];
    foe.pos = { gx: hero.pos.gx + 1, gy: hero.pos.gy };
    foe.stats.element = 'neutral';
    foe.stats.def = 0;
    enc.actors.push(foe);
    hero.stats.maxHp = 100;
    hero.stats.damage = 100;
    hero.stats.hit = 1000;
    hero.stats.critChancePct = 0;
    hero.hp = 65;
    expect(queueManualSkill(enc, hero.id, pact)).toBe(true);
    run(enc, 40);
    expect(hero.bloodPact).toBeUndefined();
    hero.hp = 64;
    hero.cooldownMs = 0;
    run(enc, 500);
    const cast = enc.events.find((event) => event.type === 'blood-pact')!;
    expect(cast.untilMs - cast.t).toBe(6000);
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'heal', skillId: pact, amount: 15 }));
    expect(hero.skillStates?.find((s) => s.skillId === pact)?.cooldownMs).toBe(24000);
  });
});
