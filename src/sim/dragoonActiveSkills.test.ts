import { describe, expect, it } from 'vitest';
import { SKILL_TUNING } from './combatSkills';
import { createSkillDemo, queueManualSkill, stepEncounter, type Combatant, type Encounter } from './encounter';
import { CRYPT_ROOM } from './room';
import { SKILL_BY_ID } from './skills';

const room = { ...CRYPT_ROOM, walls: [] };
const fang = 'dragoon-dragon-fang';
const spirit = 'dragoon-dragons-spirit';
const run = (enc: Encounter, ms: number) => { while (enc.timeMs < ms) stepEncounter(enc); };
const grant = (actor: Combatant, id: string) =>
  actor.skillStates!.push({ skillId: id, cooldownMs: SKILL_BY_ID[id].cooldownMs, remainingMs: 0, lastActivationMs: null });

describe('Dragoon active skills', () => {
  it('targets the highest max HP enemy within two tiles and bypasses 20% of DEF', () => {
    const demo = createSkillDemo('dragoon', fang, room);
    const enc = demo.encounter;
    const [hero, near] = enc.actors;
    const tough = createSkillDemo('dragoon', fang, room).encounter.actors[1];
    tough.id = 'tough';
    tough.stats.maxHp = tough.hp = 3000;
    tough.stats.def = 50;
    tough.pos = { gx: hero.pos.gx + 1.95, gy: hero.pos.gy };
    near.pos = { gx: hero.pos.gx + 0.9, gy: hero.pos.gy };
    const far = createSkillDemo('dragoon', fang, room).encounter.actors[1];
    far.id = 'far';
    far.stats.maxHp = far.hp = 4000;
    far.pos = { gx: hero.pos.gx + 2.1, gy: hero.pos.gy };
    enc.actors.push(tough, far);
    hero.stats.hit = 1000;
    hero.stats.damage = 100;
    hero.cooldownMs = 0;
    hero.stats.aggroRange = 10;
    expect(queueManualSkill(enc, hero.id, fang)).toBe(true);
    run(enc, 800);
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'skill-cast', target: tough.id, skillId: fang }));
    const hits = enc.events.filter((event) => event.type === 'hit' && event.skillId === fang);
    expect(hits).toEqual([expect.objectContaining({ target: tough.id, damage: 175, hpLost: 135 })]);
    expect(hero.skillStates?.find((s) => s.skillId === fang)?.cooldownMs).toBe(12000);
  });

  it("applies Dragon's Spirit's damage and crit bonuses and extends existing Tailwind once", () => {
    const demo = createSkillDemo('dragoon', spirit, room);
    const enc = demo.encounter;
    const hero = enc.actors[0];
    const enemy = createSkillDemo('dragoon', fang, room).encounter.actors[1];
    enemy.pos = { gx: hero.pos.gx + 1.9, gy: hero.pos.gy };
    enemy.stats.def = 0;
    enc.actors.push(enemy);
    hero.stats.hit = 1000;
    hero.stats.damage = 100;
    hero.stats.aggroRange = 10;
    hero.stats.critChancePct = 85;
    hero.stats.critDamagePct = 200;
    hero.songBuff = { attackSpeedPct: 20, castSpeedPct: 0, untilMs: 2000, tailwind: { startedAt: 0, extended: false } };
    demo.play();
    expect(hero.dragonsSpiritUntilMs).toBe(8000);
    expect(hero.songBuff?.untilMs).toBe(3000);
    expect(hero.skillStates?.find((s) => s.skillId === spirit)?.cooldownMs).toBe(25000);
    grant(hero, fang);
    hero.cooldownMs = 0;
    expect(queueManualSkill(enc, hero.id, fang)).toBe(true);
    run(enc, 700);
    expect(enc.events).toContainEqual(expect.objectContaining({
      type: 'hit', skillId: fang, target: enemy.id, critical: true, damage: 402, hpLost: 402,
    }));
  });

  it("adds one second to Tailwind triggered while Dragon's Spirit is active", () => {
    const demo = createSkillDemo('dragoon', 'dragoon-skyward-leap', room);
    const enc = demo.encounter;
    const hero = enc.actors[0];
    hero.dragonsSpiritUntilMs = 8000;
    hero.skillPower['dragoon-tailwind-stride'] = 1;
    demo.play();
    run(enc, 1700);
    const tailwind = enc.events.find((event) => event.type === 'tailwind-stride')!;
    expect(tailwind.untilMs - tailwind.t).toBe(SKILL_TUNING.tailwindStride.durationMs + 1000);
  });
});
