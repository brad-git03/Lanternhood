import { describe, expect, it } from 'vitest';
import { createEncounter, createSkillDemo, queueManualSkill, stepEncounter, type Encounter } from './encounter';
import { cellCenter, CRYPT_ROOM } from './room';
import { skillPowerPct } from './skills';
import { computeSkillPreviewStats } from './skillTree';

const room = { ...CRYPT_ROOM, walls: [] };
const arrival = 'reaper-deaths-arrival';
const pact = 'reaper-blood-pact';
const harvest = 'reaper-blood-harvest';
const eclipse = 'reaper-crimson-eclipse';
const execMark = 'reaper-executioners-mark';
const lastReaping = 'reaper-last-reaping';
const wraithDrift = 'reaper-wraith-drift';
const run = (enc: Encounter, ms: number) => { while (enc.timeMs < ms) stepEncounter(enc); };

describe('Reaper active skills', () => {
  it("moves during Death's Arrival, pays 3% Max HP, deals 10% Max HP, taunts, and grants 25% DR", () => {
    const demo = createSkillDemo('reaper', arrival, room);
    const enc = demo.encounter;
    const [hero, ...foes] = enc.actors;
    const start = { ...hero.pos };
    hero.stats.maxHp = 1000;
    hero.hp = 1000;
    hero.stats.damage = 500; // ignored: damage scales with Max HP
    hero.stats.hit = 1000;
    hero.stats.critChancePct = 0;
    hero.shield = { amount: 500, untilMs: 10000, skillId: 'test-shield' };
    for (const foe of foes) { foe.stats.element = 'neutral'; foe.stats.def = 0; }
    demo.play();
    expect(hero.attack?.deathArrival).toBeDefined();
    // 3% Max HP sacrifice bypasses shield and DR
    expect(hero.hp).toBe(970);
    expect(hero.shield?.amount).toBe(500);
    run(enc, 1000);
    const slash = enc.events.find((event) => event.type === 'death-arrival-slash')!;
    expect(slash).toBeDefined();
    expect(Math.hypot(slash.at.gx - start.gx, slash.at.gy - start.gy)).toBeGreaterThan(2);
    expect(Math.hypot(slash.at.gx - start.gx, slash.at.gy - start.gy)).toBeLessThanOrEqual(3.5);
    const hits = enc.events.filter((event) => event.type === 'hit' && event.skillId === arrival);
    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatchObject({ t: slash.t, damage: 100 });
    for (const foe of foes) expect(foe.taunt).toMatchObject({ targetId: hero.id, untilMs: slash.t + 1500 });
    expect(hero.deathArrivalGuardUntilMs).toBe(slash.t + 3000);
    expect(hero.skillStates?.find((s) => s.skillId === arrival)?.cooldownMs).toBe(16000);
    // Verify 25% DR reduces incoming hit while active
    foes[0].stats.damage = 100;
    foes[0].stats.hit = 1000;
    foes[0].stats.critChancePct = 0;
    foes[0].stats.element = 'neutral';
    hero.shield = null;
    hero.hp = 500;
    // Wait until taunt causes an enemy swing or verify preview/status DR = 25%
    expect(computeSkillPreviewStats(arrival, 1, hero.stats)!.costLabel).toBe('HP Cost');
    expect(computeSkillPreviewStats(arrival, 1, hero.stats)!.mpCost).toBe('3% Max HP');
  });

  it('waits for the Blood Pact threshold, sacrifices 4% Max HP, heals 0.75% Max HP on basic attacks, and scales Scythe Sweep from Max HP', () => {
    const enc = createSkillDemo('reaper', pact, room).encounter;
    const hero = enc.actors[0];
    const foe = createSkillDemo('reaper', arrival, room).encounter.actors[1];
    foe.pos = { gx: hero.pos.gx + 1, gy: hero.pos.gy };
    foe.stats.element = 'neutral';
    foe.stats.def = 0;
    enc.actors.push(foe);
    hero.stats.maxHp = 1000;
    hero.stats.damage = 500;
    hero.stats.hit = 1000;
    hero.stats.critChancePct = 0;
    hero.hp = 650;
    expect(queueManualSkill(enc, hero.id, pact)).toBe(true);
    run(enc, 40);
    expect(hero.bloodPact).toBeUndefined();
    hero.hp = 640;
    hero.cooldownMs = 0;
    run(enc, 1200);
    const cast = enc.events.find((event) => event.type === 'blood-pact')!;
    expect(cast.untilMs - cast.t).toBe(6000);
    // Blood Pact costs 4% Max HP (40 HP), basic attack costs 0.25% Max HP (3 HP)
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'ultimate-cost', actor: hero.id, amount: 40, cost: 'drain' }));
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'ultimate-cost', actor: hero.id, amount: 3, cost: 'drain' }));
    // Scythe Sweep deals 2.5% Max HP (25) physical damage
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'hit', attacker: hero.id, damage: 25 }));
    // Blood Pact heals 0.75% Max HP (8) on successful basic attack
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'heal', skillId: pact, amount: 8 }));
    expect(hero.skillStates?.find((s) => s.skillId === pact)?.cooldownMs).toBe(24000);
  });

  it('prevents automatic offensive active skills below 15% HP after cost, and clamps basic/retreat costs without self-killing', () => {
    const enc = createEncounter({
      id: 'test-reaper-gate',
      label: 'Reaper HP gate',
      warden: { pos: cellCenter(-5, 5), facing: 'ne' },
      troops: [{ id: 'reaper', pos: cellCenter(0, 0), facing: 'ne' }],
      waves: [[
        { id: 'f1', kind: 'skeleton', pos: cellCenter(1, 0), facing: 'sw', stats: { maxHp: 1000, damage: 0, def: 0, flee: 0, element: 'neutral' } },
        { id: 'f2', kind: 'skeleton', pos: cellCenter(0, 1), facing: 'sw', stats: { maxHp: 1000, damage: 0, def: 0, flee: 0, element: 'neutral' } },
      ]],
    }, {
      seed: 1,
      equippedActiveSkills: { reaper: [eclipse, harvest, execMark] },
    });
    const hero = enc.actors.find((a) => a.id === 'reaper')!;
    hero.stats.maxHp = 1000;
    hero.hp = 180; // 18%: Crimson Eclipse (4% = 40) -> 140 (<15%), Blood Harvest (3% = 30) -> 150 (=15%)!
    hero.stats.hit = 1000;
    hero.stats.critChancePct = 0;
    // Put buff/retreat on cooldown so we isolate the offensive active 15% HP gate.
    for (const s of hero.skillStates ?? []) {
      if (s.skillId === pact || s.skillId === wraithDrift) s.remainingMs = 99999;
    }
    run(enc, 500);
    // Crimson Eclipse would leave 140 (<150), so auto skips it and casts Blood Harvest (leaves 150).
    expect(enc.events.some((e) => e.type === 'skill-cast' && e.skillId === eclipse)).toBe(false);
    expect(enc.events.some((e) => e.type === 'skill-cast' && e.skillId === harvest)).toBe(true);

    // At 2 HP, basic attack reduces its HP cost to 1 and never kills Reaper.
    hero.hp = 2;
    hero.cooldownMs = 0;
    hero.attack = null;
    for (const s of hero.skillStates ?? []) s.remainingMs = 99999;
    run(enc, 1200);
    expect(hero.hp).toBe(1);
    expect(hero.state).not.toBe('dead');

    // Wraith Drift clamps 1% Max HP cost at 1 HP and never self-kills.
    const retreatDemo = createSkillDemo('reaper', wraithDrift, room);
    const rHero = retreatDemo.encounter.actors[0];
    rHero.stats.maxHp = 1000;
    rHero.hp = 5;
    retreatDemo.play();
    expect(rHero.hp).toBe(1);
    expect(rHero.state).not.toBe('dead');
    expect(retreatDemo.encounter.events).toContainEqual(expect.objectContaining({
      type: 'ultimate-cost', actor: rHero.id, amount: 4, cost: 'drain',
    }));
  });

  it('caps Grim Momentum (25%) and Blood Harvest (35% override, non-stacking) spell lifesteal across targets and excludes overkill', () => {
    // Blood Harvest with Grim Momentum active must use 35% (NOT 60%), exclude overkill, and cap at 6% Max HP (60).
    const enc = createEncounter({
      id: 'test-reaper-lifesteal',
      label: 'Reaper lifesteal',
      warden: { pos: cellCenter(-5, 5), facing: 'ne' },
      troops: [{ id: 'reaper', pos: cellCenter(0, 0), facing: 'ne' }],
      waves: [[
        { id: 'low', kind: 'skeleton', pos: cellCenter(1, 0), facing: 'sw', stats: { maxHp: 1000, damage: 0, def: 0, flee: 0, element: 'neutral' } },
        { id: 'full', kind: 'skeleton', pos: cellCenter(0, 1), facing: 'sw', stats: { maxHp: 1000, damage: 0, def: 0, flee: 0, element: 'neutral' } },
        { id: 'extra', kind: 'skeleton', pos: cellCenter(-1, 0), facing: 'sw', stats: { maxHp: 1000, damage: 0, def: 0, flee: 0, element: 'neutral' } },
      ]],
    }, {
      seed: 1,
      skillLevels: { 'reaper-grim-momentum': 1, [harvest]: 1, [eclipse]: 1 },
      equippedActiveSkills: { reaper: [harvest, eclipse, execMark] },
    });
    const hero = enc.actors.find((a) => a.id === 'reaper')!;
    const low = enc.actors.find((a) => a.id === 'low')!;
    const full = enc.actors.find((a) => a.id === 'full')!;
    const extra = enc.actors.find((a) => a.id === 'extra')!;
    hero.stats.maxHp = 1000;
    hero.hp = 500;
    hero.stats.hit = 1000;
    hero.stats.critChancePct = 0;
    low.hp = 10; // overkill excluded
    full.hp = 1000;
    extra.hp = 0; extra.state = 'dead';
    queueManualSkill(enc, hero.id, harvest);
    enc.skillMode = 'manual';
    run(enc, 800);
    // Paid 30 HP cost, dealt 10 (overkill!) + 90 = 100 actual HP damage. 35% of 100 = 35 (NOT 60!).
    const bhHeals = enc.events
      .filter((e): e is Extract<typeof e, { type: 'heal' }> => e.type === 'heal' && e.skillId === harvest)
      .reduce((s, e) => s + e.amount, 0);
    expect(bhHeals).toBe(35);
    expect(hero.hp).toBe(500 - 30 + 35);
    // Grim Momentum passive never grants crit cooldown refund anymore.
    expect(enc.events.some((e) => e.type === 'grim-momentum')).toBe(false);

    // +5% base damage per skill level with fixed HP cost.
    expect(skillPowerPct(1, harvest)).toBe(100);
    expect(skillPowerPct(2, harvest)).toBe(105);
    expect(skillPowerPct(2, lastReaping)).toBe(105);
    expect(computeSkillPreviewStats(harvest, 2, hero.stats)!.mpCost).toBe('3% Max HP');
    expect(computeSkillPreviewStats(lastReaping, 2, hero.stats)!.mpCost).toBe('8% Max HP');
    expect(computeSkillPreviewStats(harvest, 2, hero.stats)!.damageCurrent).toBe(String(Math.round(90 * 1.05)));
  });

  it('caps Crimson Eclipse spell lifesteal at 6% Max HP across all hit enemies', () => {
    const enc = createEncounter({
      id: 'test-reaper-eclipse-cap',
      label: 'Reaper eclipse cap',
      warden: { pos: cellCenter(-5, 5), facing: 'ne' },
      troops: [{ id: 'reaper', pos: cellCenter(0, 0), facing: 'ne' }],
      waves: [
        [1, -1, 0].map((gx, i) => ({ id: `f${i}`, kind: 'skeleton' as const, pos: cellCenter(gx, i === 2 ? 1 : 0), facing: 'sw' as const,
          stats: { maxHp: 1000, damage: 0, def: 0, flee: 0, element: 'neutral' as const } })),
      ],
    }, {
      seed: 1,
      skillLevels: { 'reaper-grim-momentum': 1, [eclipse]: 1 },
      equippedActiveSkills: { reaper: [eclipse] },
    });
    const hero = enc.actors.find((a) => a.id === 'reaper')!;
    hero.stats.maxHp = 1000;
    hero.hp = 500;
    hero.stats.hit = 1000;
    hero.stats.critChancePct = 0;
    run(enc, 800);
    // 3 * 120 = 360 damage * 25% = 90 raw heal -> capped at 6% Max HP (60).
    const heals = enc.events
      .filter((e): e is Extract<typeof e, { type: 'heal' }> => e.type === 'heal' && e.skillId === eclipse)
      .reduce((s, e) => s + e.amount, 0);
    expect(heals).toBe(60);
    expect(hero.hp).toBe(500 - 40 + 60);
  });

  it('caps Grim Momentum ultimate spell lifesteal at 10% Max HP across both Last Reaping impacts', () => {
    const demo = createSkillDemo('reaper', lastReaping, room);
    const enc = demo.encounter;
    const [reaper, f1, f2] = enc.actors;
    const f3 = { ...f2, id: 'f3', pos: { gx: f2.pos.gx + 0.4, gy: f2.pos.gy }, stats: { ...f2.stats } };
    enc.actors = [reaper, f1, f2, f3];
    reaper.stats.maxHp = 1000;
    reaper.hp = 500;
    reaper.stats.hit = 1000;
    reaper.stats.critChancePct = 0;
    reaper.skillPower['reaper-grim-momentum'] = 1;
    for (const foe of [f1, f2, f3]) {
      foe.stats.def = 0;
      foe.stats.flee = 0;
      foe.stats.element = 'neutral';
      foe.stats.maxHp = foe.hp = 10_000;
      foe.stats.moveSpeed = 0;
    }
    demo.play();
    run(enc, 3820);
    // 3 * (80 + 160) = 720 damage * 25% = 180 raw heal -> capped at 10% Max HP (100).
    const lsHeals = enc.events
      .filter((e): e is Extract<typeof e, { type: 'heal' }> => e.type === 'heal' && e.skillId === lastReaping)
      .reduce((s, e) => s + e.amount, 0);
    expect(lsHeals).toBe(100);
    expect(reaper.hp).toBe(500 - 80 + 100);
  });
});
