import { describe, expect, it } from 'vitest';
import { createSkillDemo, stepEncounter, type Encounter } from './encounter';
import { CRYPT_ROOM } from './room';

const room = { ...CRYPT_ROOM, walls: [] };
const run = (enc: Encounter, ms: number) => { while (enc.timeMs < ms) stepEncounter(enc); };

describe('Samurai active skills', () => {
  it('guards the triggering melee hit and counters once with 160% ATK', () => {
    const id = 'samurai-blade-reversal';
    const demo = createSkillDemo('samurai', id, room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    hero.stats.maxHp = hero.hp = 1000;
    hero.stats.def = 0;
    hero.stats.damage = 100;
    hero.stats.hit = 1000;
    hero.stats.critChancePct = 0;
    foe.stats.damage = 100;
    foe.stats.critChancePct = 0;
    foe.stats.def = 0;
    foe.stats.element = 'neutral';
    foe.pos = { gx: hero.pos.gx + 1, gy: hero.pos.gy };
    demo.play();
    run(enc, 1400);
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'blade-reversal-block', actor: hero.id }));
    expect(enc.events).toContainEqual(expect.objectContaining({
      type: 'hit', attacker: foe.id, target: hero.id, damage: 100, hpLost: 60,
    }));
    expect(enc.events.filter((event) => event.type === 'hit' && event.skillId === id)).toEqual([
      expect.objectContaining({ target: foe.id, damage: 160 }),
    ]);
    expect(hero.skillStates?.find((s) => s.skillId === id)?.cooldownMs).toBe(14000);
  });

  it('sends two separate 70% ATK waves and refreshes a three-tick bleed on impact', () => {
    const id = 'samurai-scarlet-crescent';
    const demo = createSkillDemo('samurai', id, room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    hero.stats.damage = 100;
    hero.stats.hit = 1000;
    hero.stats.critChancePct = 0;
    foe.stats.element = 'neutral';
    foe.stats.def = 0;
    demo.play();
    run(enc, 4800);
    const releases = enc.events.filter((event) => event.type === 'cast-release' && event.skillId === id);
    expect(releases).toHaveLength(2);
    expect(releases[0].t).toBeLessThan(releases[1].t);
    const hits = enc.events.filter((event) => event.type === 'hit' && event.skillId === id);
    expect(hits).toEqual([expect.objectContaining({ damage: 70 }), expect.objectContaining({ damage: 70 })]);
    expect(hits[0].t).toBeGreaterThan(releases[0].t);
    expect(enc.events.filter((event) => event.type === 'bleed-tick' && event.skillId === id)).toHaveLength(3);
    expect(hero.skillStates?.find((s) => s.skillId === id)?.cooldownMs).toBe(10000);
  });
});
