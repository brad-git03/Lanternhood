import { describe, expect, it } from 'vitest';
import { createSkillDemo, queueManualSkill, stepEncounter, YOUMUU_STRIKE } from './encounter';
import { CRYPT_ROOM } from './room';

function scenario(mode: 'open' | 'wall' | 'dodge') {
  const walls = mode === 'wall' ? [{ gx: 3, gy: 0 }] : [];
  const { encounter: enc } = createSkillDemo('samurai', YOUMUU_STRIKE, { ...CRYPT_ROOM, walls });
  const [samurai, primary, corner] = enc.actors;
  samurai.pos = { gx: .5, gy: .5 };
  samurai.cooldownMs = 0;
  samurai.stats.moveSpeed = 0;
  samurai.stats.recoveryMs = 10_000;
  samurai.stats.damage = 100;
  samurai.stats.hit = mode === 'dodge' ? -1000 : 1000;
  primary.pos = { gx: 3.65, gy: .5 };
  samurai.taunt = { targetId: primary.id, untilMs: 1000 };
  corner.pos = mode === 'wall' ? { gx: 2.72, gy: -.10 } : { gx: 3.73, gy: 1.23 };
  const bystander = { ...primary, id: 'dash-path', pos: { gx: 1.17, gy: .52 } };
  const outside = { ...corner, id: 'outside-square', pos: { gx: 2.90, gy: 1.61 } };
  enc.actors.push(bystander, outside);
  for (const foe of enc.actors.slice(1)) {
    foe.stats = { ...foe.stats, moveSpeed: 0, def: 0, element: 'neutral', flee: 0 };
    foe.hp = foe.stats.maxHp = 2000;
    foe.cooldownMs = 10_000;
  }
  return { enc, samurai, primary, corner, bystander, outside };
}

function advance(enc: ReturnType<typeof scenario>['enc'], count = 34) {
  for (let i = 0; i < count; i++) stepEncounter(enc);
}

describe('Youmuu’s Strike', () => {
  it('tracks the full dash and confirms one hit for each enemy in the landing square', () => {
    const { enc, samurai, primary, corner, bystander, outside } = scenario('open');
    expect(queueManualSkill(enc, samurai.id, YOUMUU_STRIKE)).toBe(true);
    advance(enc, 4);
    const wake = enc.events.find((event) => event.type === 'youmuu-wake');
    expect(wake).toMatchObject({ facing: 'se', from: { gx: .5, gy: .5 }, to: { gx: 3, gy: .5 } });
    expect(samurai.pos.gx).toBeGreaterThan(.5);
    expect(samurai.pos.gx).toBeLessThan(3);
    expect(enc.events.some((event) => event.type === 'youmuu-contact')).toBe(false);
    advance(enc);
    const spin = enc.events.find((event) => event.type === 'youmuu-spin')!;
    expect(spin.at).toEqual({ gx: 3, gy: .5 });
    const contacts = enc.events.filter((event) => event.type === 'youmuu-contact');
    expect(contacts.map((event) => event.target)).toEqual([primary.id, corner.id]);
    expect(enc.events).toContainEqual({ t: contacts[0].t, type: 'youmuu-impact', at: spin.at, confirmed: true });
    expect(contacts.every((event) => event.t - spin.t >= 40 && event.t - spin.t < 80)).toBe(true);
    expect([bystander.hp, outside.hp]).toEqual([2000, 2000]);
  });

  it('shortens at a wall, centers the spin at the resolved endpoint, and leaves enemies behind the wall alone', () => {
    const { enc, samurai, primary, corner, bystander } = scenario('wall');
    // Aim the cast before the wall is inserted. This keeps the intended dash target fixed while testing the stop.
    const wall = enc.room.walls.pop()!;
    expect(queueManualSkill(enc, samurai.id, YOUMUU_STRIKE)).toBe(true);
    advance(enc, 1);
    enc.room.walls = [wall];
    advance(enc);
    const spin = enc.events.find((event) => event.type === 'youmuu-spin')!;
    expect(spin.at.gx).toBeGreaterThan(1.7);
    expect(spin.at.gx).toBeLessThan(3);
    expect(spin.at).toEqual(samurai.pos);
    expect(enc.events.filter((event) => event.type === 'youmuu-contact').map((event) => event.target)).toEqual([corner.id]);
    expect([primary.hp, bystander.hp]).toEqual([2000, 2000]);
  });

  it('does not fire a contact spark for a dodged landing hit', () => {
    const { enc, samurai } = scenario('dodge');
    // Fix the roll since physical hit chance has a floor.
    enc.rngState = 991;
    expect(queueManualSkill(enc, samurai.id, YOUMUU_STRIKE)).toBe(true);
    advance(enc);
    const dodged = enc.events.flatMap((event) =>
      event.type === 'dodge' && event.skillId === YOUMUU_STRIKE ? [event.target] : []);
    expect(dodged.length).toBeGreaterThan(0);
    for (const target of dodged) {
      expect(enc.events.some((other) => other.type === 'youmuu-contact' && other.target === target)).toBe(false);
    }
  });
});
