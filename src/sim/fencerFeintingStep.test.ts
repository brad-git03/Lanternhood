import { describe, expect, it } from 'vitest';
import { createClassCombatant, createSkillDemo, queueManualSkill, stepEncounter, type Encounter } from './encounter';
import { CRYPT_ROOM } from './room';

const id = 'fencer-feinting-step';
const room = { ...CRYPT_ROOM, walls: [] };
const run = (enc: Encounter, ms: number) => { while (enc.timeMs < ms) stepEncounter(enc); };

describe('Feinting Step', () => {
  it('moves 1.5 tiles around the target before thrusting and grants evasion for two seconds', () => {
    const demo = createSkillDemo('fencer', id, room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    hero.stats.hit = 1000;
    hero.stats.damage = 100;
    hero.stats.critChancePct = 0;
    delete hero.skillPower['fencer-duelists-precision'];
    foe.stats.def = 0;
    foe.stats.element = 'neutral';
    const origin = { ...hero.pos };
    const center = { ...foe.pos };
    demo.play();
    run(enc, 700);
    const before = Math.atan2(origin.gy - center.gy, origin.gx - center.gx);
    const after = Math.atan2(hero.pos.gy - center.gy, hero.pos.gx - center.gx);
    const angle = Math.abs(Math.atan2(Math.sin(after - before), Math.cos(after - before)));
    const radius = Math.hypot(origin.gx - center.gx, origin.gy - center.gy);
    expect(radius * angle).toBeCloseTo(1.5);
    expect(enc.events.filter((e) => e.type === 'feint-afterimage')).toHaveLength(3);
    const firstGhost = enc.events.find((e) => e.type === 'feint-afterimage')!;
    expect(hero.feintEvasionUntilMs).toBe(firstGhost.t + 2000);
    // Base 125 + Lv.1 Exploit Weakness * 1.5 (min(maxHp * 0.0225, 100 * 1.2))
    const expectedBonus = Math.round(Math.min(foe.stats.maxHp * 0.015 * 1.5, 100 * 0.8 * 1.5));
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'hit', skillId: id, damage: 125 + expectedBonus }));
    expect(hero.skillStates?.find((s) => s.skillId === id)?.cooldownMs).toBe(12000);
  });

  it('keeps a queued feint pending outside melee range and refuses occupied paths', () => {
    const enc = createSkillDemo('fencer', id, room).encounter;
    const [hero, foe] = enc.actors;
    hero.stats.aggroRange = 8;
    hero.stats.moveSpeed = 0;
    hero.cooldownMs = 0;
    foe.pos = { gx: hero.pos.gx + 3, gy: hero.pos.gy };
    expect(queueManualSkill(enc, hero.id, id)).toBe(true);
    run(enc, 100);
    expect(enc.queuedSkills).toHaveLength(1);
    foe.pos = { gx: hero.pos.gx + 1.1, gy: hero.pos.gy };
    for (const side of [-1, 1]) {
      enc.actors.push(createClassCombatant({ id: `blocker-${side}`, classId: 'warden', team: 'hero', facing: 'se',
        pos: { gx: hero.pos.gx + 0.14, gy: hero.pos.gy + side * 0.56 }, stats: { aggroRange: 0 } }));
    }
    run(enc, 400);
    expect(enc.queuedSkills).toHaveLength(1);
    expect(enc.events.some((e) => e.type === 'skill-cast' && e.skillId === id)).toBe(false);
  });
});
