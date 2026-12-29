import { describe, expect, it } from 'vitest';
import { SKILL_TUNING } from './combatSkills';
import { createSkillDemo, queueManualSkill, stepEncounter, type Combatant, type Encounter } from './encounter';
import { dragonsBloodBonuses } from './newSkills';
import { CRYPT_ROOM } from './room';
import { SKILL_BY_ID } from './skills';

const room = { ...CRYPT_ROOM, walls: [] };
const fang = 'dragoon-dragon-fang';
const spirit = 'dragoon-dragons-spirit';
const sweep = 'dragoon-dragonrend-sweep';
const skewer = 'dragoon-piercing-skewer';
const leap = 'dragoon-skyward-leap';
const run = (enc: Encounter, ms: number) => { while (enc.timeMs < ms) stepEncounter(enc); };
const grant = (actor: Combatant, id: string) =>
  actor.skillStates!.push({ skillId: id, cooldownMs: SKILL_BY_ID[id].cooldownMs, remainingMs: 0, lastActivationMs: null });

describe('Dragoon active skills', () => {
  it('targets the highest max HP enemy within two tiles, adds capped Max HP bonus, and bypasses 30% of DEF', () => {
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
    hero.stats.maxHp = 1000; // 4% = 40 <= 75% ATK (75)
    hero.cooldownMs = 0;
    hero.stats.aggroRange = 10;
    expect(queueManualSkill(enc, hero.id, fang)).toBe(true);
    run(enc, 800);
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'skill-cast', target: tough.id, skillId: fang }));
    const hits = enc.events.filter((event) => event.type === 'hit' && event.skillId === fang);
    // 200% * 100 + 40 = 240; DEF 50 * 0.7 = 35 -> 205 hpLost
    expect(hits).toEqual([expect.objectContaining({ target: tough.id, damage: 240, hpLost: 205 })]);
    expect(hero.skillStates?.find((s) => s.skillId === fang)?.cooldownMs).toBe(8000);
  });

  it('caps Dragon Fang Max HP bonus at 75% ATK and keeps it fixed across skill levels', () => {
    const demo = createSkillDemo('dragoon', fang, room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    foe.stats.maxHp = foe.hp = 3000;
    foe.stats.def = 0;
    foe.pos = { gx: hero.pos.gx + 1.5, gy: hero.pos.gy };
    hero.stats.hit = 1000;
    hero.stats.damage = 100;
    hero.stats.maxHp = 5000; // 4% = 200, capped at 75% ATK = 75
    hero.stats.critChancePct = 0;
    hero.skillPower[fang] = 1.45; // +45% ATK multiplier only
    hero.cooldownMs = 0;
    hero.stats.aggroRange = 10;
    expect(queueManualSkill(enc, hero.id, fang)).toBe(true);
    run(enc, 800);
    // round(100 * 2 * 1.45) + 75 = 290 + 75 = 365
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'hit', skillId: fang, target: foe.id, damage: 365, hpLost: 365 }));
  });

  it("applies Dragon's Spirit's damage, crit, non-stacking 10% shield, and extends existing Tailwind once", () => {
    const demo = createSkillDemo('dragoon', spirit, room);
    const enc = demo.encounter;
    const hero = enc.actors[0];
    const enemy = createSkillDemo('dragoon', fang, room).encounter.actors[1];
    enemy.pos = { gx: hero.pos.gx + 1.9, gy: hero.pos.gy };
    enemy.stats.def = 0;
    enc.actors.push(enemy);
    hero.stats.hit = 1000;
    hero.stats.damage = 100;
    hero.stats.maxHp = 1000;
    hero.stats.aggroRange = 10;
    hero.stats.critChancePct = 85;
    hero.stats.critDamagePct = 200;
    hero.songBuff = { attackSpeedPct: 25, castSpeedPct: 0, moveSpeedPct: 10, untilMs: 2000, tailwind: { startedAt: 0, extended: false } };
    demo.play();
    expect(hero.dragonsSpiritUntilMs).toBe(8000);
    expect(hero.shield?.amount).toBe(100);
    expect(hero.shield?.untilMs).toBe(8000);
    expect(hero.songBuff?.untilMs).toBe(3000);
    expect(hero.skillStates?.find((s) => s.skillId === spirit)?.cooldownMs).toBe(22000);
    grant(hero, fang);
    hero.cooldownMs = 0;
    expect(queueManualSkill(enc, hero.id, fang)).toBe(true);
    run(enc, 700);
    // (200 + 40) * 1.15 = 276 -> crit 200% = 552
    expect(enc.events).toContainEqual(expect.objectContaining({
      type: 'hit', skillId: fang, target: enemy.id, critical: true, damage: 552, hpLost: 552,
    }));
  });

  it("refreshes Dragon's Spirit shield without stacking", () => {
    const demo = createSkillDemo('dragoon', spirit, room);
    const enc = demo.encounter;
    const hero = enc.actors[0];
    hero.stats.maxHp = 1000;
    hero.shield = { amount: 100, untilMs: 4000, skillId: spirit };
    demo.play();
    expect(hero.shield?.amount).toBe(100);
    expect(hero.shield?.untilMs).toBe(8000);
  });

  it("adds one second to Tailwind triggered while Dragon's Spirit is active and applies +10% move speed", () => {
    const demo = createSkillDemo('dragoon', leap, room);
    const enc = demo.encounter;
    const hero = enc.actors[0];
    hero.dragonsSpiritUntilMs = 8000;
    hero.skillPower['dragoon-tailwind-stride'] = 1;
    demo.play();
    run(enc, 1700);
    const tailwind = enc.events.find((event) => event.type === 'tailwind-stride')!;
    expect(tailwind.untilMs - tailwind.t).toBe(SKILL_TUNING.tailwindStride.durationMs + 1000);
    expect(hero.songBuff?.attackSpeedPct).toBe(25);
    expect(hero.songBuff?.moveSpeedPct).toBe(10);
  });

  it('Skyward Leap hits 2-tile radius, taunts regular enemies only, grants 25% DR, and uses capped Max HP bonus', () => {
    const demo = createSkillDemo('dragoon', leap, room);
    const enc = demo.encounter;
    const [hero, target] = enc.actors;
    target.stats.maxHp = target.hp = 2000;
    target.stats.def = 0;
    target.boss = null;
    target.pos = { gx: hero.pos.gx + 1.5, gy: hero.pos.gy };
    const boss = createSkillDemo('dragoon', leap, room).encounter.actors[1];
    boss.id = 'mini-boss';
    boss.boss = { name: 'Boss', kind: 'skeleton-king' } as unknown as Combatant['boss'];
    boss.stats.maxHp = boss.hp = 2000;
    boss.stats.def = 0;
    boss.pos = { gx: hero.pos.gx + 1.9, gy: hero.pos.gy };
    const outside = createSkillDemo('dragoon', leap, room).encounter.actors[1];
    outside.id = 'outside';
    outside.stats.maxHp = outside.hp = 2000;
    outside.pos = { gx: target.pos.gx + 2.5, gy: target.pos.gy };
    enc.actors.push(boss, outside);
    hero.stats.hit = 1000;
    hero.stats.damage = 100;
    hero.stats.maxHp = 1000; // 4% = 40 <= 75
    hero.stats.critChancePct = 0;
    demo.play();
    run(enc, 1700);
    const hitEvents = enc.events.filter((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === leap);
    expect(hitEvents.some((h) => h.target === target.id && h.damage === 190)).toBe(true);
    expect(hitEvents.some((h) => h.target === outside.id)).toBe(false);
    expect(target.taunt?.targetId).toBe(hero.id);
    expect(target.taunt!.untilMs - enc.events.find((e) => e.type === 'skyward-leap')!.t).toBe(1500);
    expect(boss.taunt ?? null).toBeNull();
    expect(hero.skywardDrUntilMs).toBeGreaterThan(enc.timeMs);
    expect(hero.skillStates?.find((s) => s.skillId === leap)?.cooldownMs).toBe(7000);
  });

  it('Dragonrend Sweep uses 140% ATK + capped 3% Max HP and weakens enemy outgoing physical damage by 10%', () => {
    const demo = createSkillDemo('dragoon', sweep, room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    foe.stats.maxHp = foe.hp = 2000;
    foe.stats.def = 0;
    foe.stats.damage = 100;
    foe.stats.hit = 1000;
    foe.pos = { gx: hero.pos.gx + 1.2, gy: hero.pos.gy };
    hero.stats.hit = 1000;
    hero.stats.damage = 100;
    hero.stats.maxHp = 2000; // 3% = 60, capped at 50% ATK = 50
    hero.stats.critChancePct = 0;
    demo.play();
    run(enc, 900);
    // (140 + min(60, 50)) = 190 * 1.25 fire vs skeleton = 238
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'hit', skillId: sweep, target: foe.id, damage: 238 }));
    expect(foe.dragonrendWeakenUntilMs).toBeGreaterThan(enc.timeMs);
    expect(hero.skillStates?.find((s) => s.skillId === sweep)?.cooldownMs).toBe(6000);
    // Verify enemy outgoing physical damage is reduced by 10%
    hero.stats.def = 0;
    hero.stats.flee = 0;
    hero.stats.maxHp = 2000;
    hero.hp = 2000;
    hero.cooldownMs = 99999;
    hero.attack = null;
    foe.stats.damage = 100;
    foe.stats.critChancePct = 0;
    foe.stats.aggroRange = 10;
    foe.cooldownMs = 0;
    run(enc, 2200);
    const foeHit = enc.events.find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.attacker === foe.id && e.target === hero.id);
    expect(foeHit?.hpLost).toBe(90);
  });

  it('Piercing Skewer deals 160% ATK with 15% DEF penetration and 6s CD', () => {
    const demo = createSkillDemo('dragoon', skewer, room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    foe.stats.maxHp = foe.hp = 2000;
    foe.stats.def = 100;
    foe.pos = { gx: hero.pos.gx + 1.5, gy: hero.pos.gy };
    hero.stats.hit = 1000;
    hero.stats.damage = 100;
    hero.stats.critChancePct = 0;
    demo.play();
    run(enc, 900);
    // 160 ATK vs round(100 * 0.85) = 85 DEF -> 75 hpLost
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'hit', skillId: skewer, target: foe.id, damage: 160, hpLost: 75 }));
    expect(hero.skillStates?.find((s) => s.skillId === skewer)?.cooldownMs).toBe(6000);
  });

  it('Halberd Thrust deals 115% ATK and Impale triggers from 1.4 to 1.8 tiles', () => {
    expect(SKILL_TUNING.impale.minReachTiles).toBe(1.4);
    expect(SKILL_TUNING.impale.maxReachTiles).toBe(1.8);
    const demo = createSkillDemo('dragoon', 'dragoon-halberd-thrust', room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    foe.stats.maxHp = foe.hp = 2000;
    foe.stats.def = 0;
    foe.pos = { gx: hero.pos.gx + 1.4, gy: hero.pos.gy };
    hero.stats.hit = 1000;
    hero.stats.damage = 100;
    hero.stats.critChancePct = 0;
    hero.stats.aggroRange = 10;
    hero.cooldownMs = 0;
    hero.skillPower = { 'dragoon-halberd-thrust': 1 };
    run(enc, 1200);
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'hit', attacker: hero.id, target: foe.id, damage: 115 }));
  });

  it("Dragon's Blood interpolates skill damage and DR linearly below 50% HP and does not stack with Skyward Leap DR", () => {
    const demo = createSkillDemo('dragoon', leap, room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    hero.stats.maxHp = 1000;
    hero.skillPower['dragoon-dragons-blood'] = 1;
    hero.hp = 501;
    expect(dragonsBloodBonuses(hero)).toEqual({ skillDamageBonus: 0, drPct: 0 });
    hero.hp = 500;
    expect(dragonsBloodBonuses(hero).skillDamageBonus).toBeCloseTo(0.05);
    expect(dragonsBloodBonuses(hero).drPct).toBeCloseTo(5);
    hero.hp = 250;
    expect(dragonsBloodBonuses(hero).skillDamageBonus).toBeCloseTo(0.15);
    expect(dragonsBloodBonuses(hero).drPct).toBeCloseTo(10);
    hero.hp = 1;
    expect(dragonsBloodBonuses(hero).skillDamageBonus).toBeCloseTo(0.2496, 3);
    expect(dragonsBloodBonuses(hero).drPct).toBeCloseTo(14.98, 1);

    // Non-stacking DR check: Skyward Leap 25% overrides Dragon's Blood 15% (not 40%).
    hero.hp = 1000;
    hero.stats.def = 0;
    hero.stats.flee = 0;
    hero.skywardDrUntilMs = 5000;
    hero.hp = 100; // Dragon's Blood DR ~13%
    foe.stats.hit = 1000;
    foe.stats.damage = 100;
    foe.stats.critChancePct = 0;
    foe.stats.aggroRange = 10;
    foe.cooldownMs = 0;
    foe.pos = { gx: hero.pos.gx + 1, gy: hero.pos.gy };
    hero.attack = null;
    hero.cooldownMs = 99999;
    hero.stats.damage = 1;
    run(enc, 1200);
    const hitOnHero = enc.events.find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.target === hero.id && e.attacker === foe.id);
    expect(hitOnHero?.hpLost).toBe(75); // 25% DR only, not 38%
  });
});
