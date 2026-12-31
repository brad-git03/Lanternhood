import { describe, expect, it } from 'vitest';
import { createEncounter, createSkillDemo, queueManualSkill, stepEncounter, type Encounter } from './encounter';
import { crimsonEclipseScaling, grimMomentumScaling } from './combatSkills';
import { createProgression, normalizeProgression } from './progression';
import { cellCenter, CRYPT_ROOM } from './room';
import { SKILL_BY_ID, skillPowerPct } from './skills';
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
  it("moves during Death's Arrival, pays 3% Max HP, deals hybrid ATK + capped Max HP damage, taunts, and grants 25% DR", () => {
    const demo = createSkillDemo('reaper', arrival, room);
    const enc = demo.encounter;
    const [hero, ...foes] = enc.actors;
    const start = { ...hero.pos };
    hero.stats.maxHp = 1000;
    hero.hp = 1000;
    hero.stats.damage = 100;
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
    // 1.35 * 100 + min(0.03 * 1000, 0.60 * 100) = 135 + 30 = 165
    expect(hits[0]).toMatchObject({ t: slash.t, damage: 165 });
    for (const foe of foes) expect(foe.taunt).toMatchObject({ targetId: hero.id, untilMs: slash.t + 1500 });
    expect(hero.deathArrivalGuardUntilMs).toBe(slash.t + 3000);
    expect(hero.skillStates?.find((s) => s.skillId === arrival)?.cooldownMs).toBe(4500);
    expect(computeSkillPreviewStats(arrival, 1, hero.stats)!.costLabel).toBe('HP Cost');
    expect(computeSkillPreviewStats(arrival, 1, hero.stats)!.mpCost).toBe('3% Max HP');
  });

  it('waits for the Blood Pact threshold, sacrifices 4% Max HP, heals 0.75% Max HP on basic attacks, and scales Scythe Sweep with hybrid ATK + capped Max HP', () => {
    const enc = createSkillDemo('reaper', pact, room).encounter;
    const hero = enc.actors[0];
    const foe = createSkillDemo('reaper', arrival, room).encounter.actors[1];
    foe.pos = { gx: hero.pos.gx + 1, gy: hero.pos.gy };
    foe.stats.element = 'neutral';
    foe.stats.def = 0;
    enc.actors.push(foe);
    hero.stats.maxHp = 1000;
    hero.stats.damage = 100;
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
    // Scythe Sweep deals 1.0 * 100 + min(0.01 * 1000, 0.25 * 100) = 110 physical damage
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'hit', attacker: hero.id, damage: 110 }));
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
    hero.stats.damage = 100;
    hero.hp = 500;
    hero.stats.hit = 1000;
    hero.stats.critChancePct = 0;
    low.hp = 10; // overkill excluded
    full.hp = 1000;
    extra.hp = 0; extra.state = 'dead';
    queueManualSkill(enc, hero.id, harvest);
    enc.skillMode = 'manual';
    run(enc, 800);
    // Paid 30 HP cost, dealt 10 (overkill!) + (1.25*100 + min(30, 50) = 155) = 165 actual HP damage. 35% of 165 = 58 (under 60 cap).
    const bhHeals = enc.events
      .filter((e): e is Extract<typeof e, { type: 'heal' }> => e.type === 'heal' && e.skillId === harvest)
      .reduce((s, e) => s + e.amount, 0);
    expect(bhHeals).toBe(58);
    expect(hero.hp).toBe(500 - 30 + 58);
    // Grim Momentum passive never grants crit cooldown refund anymore.
    expect(enc.events.some((e) => e.type === 'grim-momentum')).toBe(false);

    // Restored ATK rank progression (+15% regular, +10% ultimate) with fixed HP bonus and fixed HP cost.
    expect(skillPowerPct(1, harvest)).toBe(100);
    expect(skillPowerPct(2, harvest)).toBe(115);
    expect(skillPowerPct(2, lastReaping)).toBe(110);
    expect(computeSkillPreviewStats(harvest, 2, hero.stats)!.mpCost).toBe('3% Max HP');
    expect(computeSkillPreviewStats(lastReaping, 2, hero.stats)!.mpCost).toBe('8% Max HP');
    // Lv.2 Blood Harvest: 1.25 * 100 * 1.15 + min(30, 50) = 143.75 + 30 = 174
    expect(computeSkillPreviewStats(harvest, 2, hero.stats)!.damageCurrent).toBe(String(Math.round(125 * 1.15 + 30)));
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
    hero.stats.damage = 100;
    hero.hp = 500;
    hero.stats.hit = 1000;
    hero.stats.critChancePct = 0;
    run(enc, 800);
    // 3 * (1.55*100 + min(40, 75) = 195) = 585 damage * 25% = 146 raw heal -> capped at 6% Max HP (60).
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
    reaper.stats.damage = 100;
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
    // 3 * (270 + 500) = 2310 damage * 25% = 578 raw heal -> capped at 10% Max HP (100).
    const lsHeals = enc.events
      .filter((e): e is Extract<typeof e, { type: 'heal' }> => e.type === 'heal' && e.skillId === lastReaping)
      .reduce((s, e) => s + e.amount, 0);
    expect(lsHeals).toBe(100);
    expect(reaper.hp).toBe(500 - 80 + 100);
  });

  it('enforces ATK-based Max HP bonus caps, Executioner’s Mark <50% execute, rank-only ATK scaling, and crits after capping', () => {
    const makeEnc = (skillLevel = 1) => createEncounter({
      id: 'test-reaper-hybrid',
      label: 'Reaper hybrid caps',
      warden: { pos: cellCenter(-5, 5), facing: 'ne' },
      troops: [{ id: 'reaper', pos: cellCenter(0, 0), facing: 'ne' }],
      waves: [[
        { id: 'f1', kind: 'skeleton', pos: cellCenter(1, 0), facing: 'sw', stats: { maxHp: 10000, damage: 0, def: 0, flee: 0, element: 'neutral' } },
      ]],
    }, {
      seed: 1,
      skillLevels: { [execMark]: skillLevel },
      equippedActiveSkills: { reaper: [execMark] },
    });

    // 1. High Max HP (5000) vs low ATK (100): normal Executioner's Mark caps HP bonus at 0.60 * ATK (60) instead of 0.03 * 5000 (150).
    const e1 = makeEnc(1);
    const h1 = e1.actors.find((a) => a.id === 'reaper')!;
    const f1 = e1.actors.find((a) => a.id === 'f1')!;
    h1.stats.maxHp = 5000; h1.hp = 5000; h1.stats.damage = 100; h1.stats.hit = 1000; h1.stats.critChancePct = 0;
    f1.stats.element = 'fire'; // Ghost vs Fire = 1.0x (Ghost vs Neutral is 0.7x)
    f1.hp = 10000;
    e1.skillMode = 'manual';
    queueManualSkill(e1, h1.id, execMark);
    run(e1, 900);
    const hit1 = e1.events.find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === execMark)!;
    // 1.35 * 100 + min(150, 60) = 195
    expect(hit1.damage).toBe(195);

    // 2. Below 50% HP at Lv.2 with 100% crit: ATK scales +15% (1.90 * 100 * 1.15 = 218.5), HP bonus stays fixed & capped at 0.80 * 100 = 80.
    const e2 = makeEnc(2);
    const h2 = e2.actors.find((a) => a.id === 'reaper')!;
    const f2 = e2.actors.find((a) => a.id === 'f1')!;
    h2.stats.maxHp = 5000; h2.hp = 5000; h2.stats.damage = 100; h2.stats.hit = 1000; h2.stats.critChancePct = 100; h2.stats.critDamagePct = 150;
    f2.stats.element = 'fire';
    f2.hp = 4000; // 40% HP (< 50%)
    e2.skillMode = 'manual';
    queueManualSkill(e2, h2.id, execMark);
    run(e2, 900);
    const hit2 = e2.events.find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === execMark)!;
    expect(hit2.critical).toBe(true);
    // base = Math.round(100 * 1.90 * 1.15 + 80) = 299 -> * 1.5 = 449
    expect(hit2.damage).toBe(Math.round(Math.round(100 * 1.90 * 1.15 + 80) * 1.5));
  });

  it('tracks Grim stacks (max 5, 10s, per-owner), snapshots multi-hit casts, scales Lv.1-5 damage & lifesteal, and excludes basic attacks from stack generation', () => {
    // 1. Scaling math Lv.1 vs Lv.5
    expect(SKILL_BY_ID['reaper-grim-momentum'].maxLevel).toBe(5);
    const lv1 = grimMomentumScaling(1);
    const lv5 = grimMomentumScaling(5);
    expect(lv1.damagePerStack).toBeCloseTo(0.02);
    expect(lv1.baseLifesteal).toBeCloseTo(0.25);
    expect(lv5.damagePerStack).toBeCloseTo(0.03);
    expect(lv5.baseLifesteal).toBeCloseTo(0.30);
    expect(lv5.damagePerStack * 5).toBeCloseTo(0.15);
    expect(lv5.baseLifesteal + lv5.lifestealPerStack * 5).toBeCloseTo(0.35);
    expect(lv5.baseLifesteal + lv5.lifestealPerStack * 5 + lv5.bloodHarvestBonus).toBeCloseTo(0.45);

    // 2. Multi-hit Last Reaping snapshots 0 pre-impact stacks for BOTH hits and applies only 1 Grim stack per target.
    const demo = createSkillDemo('reaper', lastReaping, room);
    const dEnc = demo.encounter;
    const [dReaper, dFoe] = dEnc.actors;
    dReaper.stats.maxHp = 1000;
    dReaper.stats.damage = 100;
    dReaper.hp = 500;
    dReaper.stats.hit = 1000;
    dReaper.stats.critChancePct = 0;
    dReaper.reaperGrimLevel = 5;
    dFoe.stats.def = 0; dFoe.stats.flee = 0; dFoe.stats.element = 'neutral';
    dFoe.stats.maxHp = dFoe.hp = 10_000;
    demo.play();
    run(dEnc, 3820);
    const ultHits = dEnc.events.filter((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === lastReaping && e.target === dFoe.id);
    // Both hits used 0 pre-impact stacks: 270 and 500 (NOT 500 * 1.03 = 515 on impact 2)
    expect(ultHits.map((h) => h.damage)).toEqual([270, 500]);
    expect(dFoe.grimDebuffs?.get(dReaper.id)?.stacks).toBe(1);

    // 3. Lv.5 with 5 Grim stacks: Blood Harvest deals +15% damage and heals for 45% of actual HP damage (capped at 6% Max HP).
    //    Basic attacks benefit from +15% Grim damage without generating stacks; another Reaper does NOT benefit.
    const enc = createEncounter({
      id: 'test-reaper-grim-lv5',
      label: 'Reaper Grim Lv.5',
      warden: { pos: cellCenter(-5, 5), facing: 'ne' },
      troops: [{ id: 'reaper', pos: cellCenter(0, 0), facing: 'ne' }],
      waves: [[
        { id: 'f1', kind: 'skeleton', pos: cellCenter(1, 0), facing: 'sw', stats: { maxHp: 10000, damage: 0, def: 0, flee: 0, element: 'neutral' } },
      ]],
    }, {
      seed: 1,
      skillLevels: { 'reaper-grim-momentum': 5, [harvest]: 1, 'reaper-scythe-sweep': 1 },
      equippedActiveSkills: { reaper: [harvest] },
    });
    const r1 = enc.actors.find((a) => a.id === 'reaper')!;
    const foe = enc.actors.find((a) => a.id === 'f1')!;
    r1.stats.maxHp = 2000; r1.stats.damage = 100; r1.hp = 1000; r1.stats.hit = 1000; r1.stats.critChancePct = 0;
    foe.stats.element = 'neutral';
    // Seed 5 Grim stacks owned by r1 (and verify another owner's stacks don't affect r1).
    foe.grimDebuffs = new Map([['other-reaper', { stacks: 5, untilMs: 10000 }]]);
    enc.skillMode = 'manual';
    // Basic attack while only other-reaper has stacks: base Scythe Sweep = 100 + min(20, 25) = 120 (no Grim amp, no stack generated).
    run(enc, 900);
    const basicOther = enc.events.find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.attacker === r1.id && !e.skillId)!;
    expect(basicOther.damage).toBe(120);
    expect(foe.grimDebuffs.get(r1.id)).toBeUndefined();

    // Now seed 5 Grim stacks owned by r1: basic attack deals 120 * 1.15 = 138, still does not refresh/generate.
    foe.grimDebuffs.set(r1.id, { stacks: 5, untilMs: enc.timeMs + 10000 });
    const prevCount = enc.events.length;
    run(enc, enc.timeMs + 1200);
    const basicOwned = enc.events.slice(prevCount).find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.attacker === r1.id && !e.skillId)!;
    expect(basicOwned.damage).toBe(Math.round(120 * 1.15));

    // Cast Blood Harvest at 5 stacks: raw = 125 + min(60, 50) = 175 -> * 1.15 = 201; lifesteal = 45% of 201 = 90 (under 6% cap = 120).
    r1.hp = 1000;
    const beforeHarvest = enc.events.length;
    queueManualSkill(enc, r1.id, harvest);
    run(enc, enc.timeMs + 900);
    const bhHit = enc.events.slice(beforeHarvest).find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === harvest)!;
    const bhHeal = enc.events.slice(beforeHarvest).find((e): e is Extract<typeof e, { type: 'heal' }> => e.type === 'heal' && e.skillId === harvest)!;
    expect(bhHit.damage).toBe(Math.round(175 * 1.15));
    expect(bhHeal.amount).toBe(Math.round(bhHit.hpLost * 0.45));
    // Stack cap stays at 5 and duration refreshed to hit.t + 10000
    expect(foe.grimDebuffs.get(r1.id)).toEqual({ stacks: 5, untilMs: bhHit.t + 10000 });
  });

  it('migrates Grim Momentum levels above 5 and refunds excess skill points once', () => {
    const base = createProgression();
    const saved = {
      ...base,
      skillSystemMigrated: true,
      troopProgress: {
        ...base.troopProgress,
        reaper: { ...base.troopProgress.reaper, unspentSkillPoints: 2 },
      },
      skillLevels: { 'reaper-grim-momentum': 8 },
    };
    const migrated = normalizeProgression(saved);
    expect(migrated.skillLevels['reaper-grim-momentum']).toBe(5);
    expect(migrated.troopProgress.reaper.unspentSkillPoints).toBe(5); // 2 + (8 - 5)

    // Re-normalizing does not double-refund.
    const again = normalizeProgression(migrated);
    expect(again.skillLevels['reaper-grim-momentum']).toBe(5);
    expect(again.troopProgress.reaper.unspentSkillPoints).toBe(5);

    // Free admin ranks do not refund skill points.
    const adminSaved = {
      ...saved,
      adminSkillRanks: { 'reaper-grim-momentum': 8 },
    };
    const adminMigrated = normalizeProgression(adminSaved);
    expect(adminMigrated.skillLevels['reaper-grim-momentum']).toBe(5);
    expect(adminMigrated.adminSkillRanks?.['reaper-grim-momentum']).toBe(5);
    expect(adminMigrated.troopProgress.reaper.unspentSkillPoints).toBe(2);
  });

  it('compresses Crimson Eclipse to Lv.1-5 preserving Lv.1/Lv.10 endpoints and scales built-in passives', () => {
    expect(SKILL_BY_ID[eclipse].maxLevel).toBe(5);
    expect(skillPowerPct(1, eclipse)).toBe(100);
    expect(skillPowerPct(5, eclipse)).toBe(235);
    expect([1, 2, 3, 4, 5].map((lv) => crimsonEclipseScaling(lv).awakeningDamagePct)).toEqual([30, 35, 40, 45, 50]);
    expect([1, 2, 3, 4, 5].map((lv) => crimsonEclipseScaling(lv).retributionChancePct)).toEqual([15, 17, 20, 22, 25]);
    const preview = computeSkillPreviewStats(
      eclipse, 5, { damage: 100, magicAttack: 0, maxHp: 1000 } as never,
    );
    expect(preview?.statusEffect).toContain('+50% total dmg');
    expect(preview?.statusEffect).toContain('25% proc');
  });

  it('Crimson Awakening empowers the 3rd Crimson Eclipse cast for 5s, suspends counting while active, and does not stack', () => {
    const enc = createEncounter({
      id: 'test-crimson-awakening',
      label: 'Crimson Awakening',
      warden: { pos: cellCenter(-5, 5), facing: 'ne' },
      troops: [{ id: 'reaper', pos: cellCenter(0, 0), facing: 'ne' }],
      waves: [[
        { id: 'f1', kind: 'skeleton', pos: cellCenter(1, 0), facing: 'sw', stats: { maxHp: 20000, damage: 0, def: 0, flee: 0, element: 'neutral' } },
      ]],
    }, {
      seed: 1,
      skillLevels: { [eclipse]: 5, 'reaper-grim-momentum': 0, 'reaper-scythe-sweep': 1 },
      equippedActiveSkills: { reaper: [eclipse] },
    });
    const r = enc.actors.find((a) => a.id === 'reaper')!;
    const foe = enc.actors.find((a) => a.id === 'f1')!;
    r.reaperGrimLevel = 0;
    delete r.skillPower['reaper-grim-momentum'];
    r.stats.maxHp = 2000; r.hp = 2000; r.stats.damage = 100; r.stats.hit = 1000; r.stats.critChancePct = 0;
    foe.stats.element = 'neutral';
    enc.skillMode = 'manual';

    const eclipseState = () => r.skillStates!.find((s) => s.skillId === eclipse)!;
    const castEclipse = () => {
      eclipseState().remainingMs = 0;
      r.attack = null;
      r.cooldownMs = 0;
      const before = enc.events.length;
      queueManualSkill(enc, r.id, eclipse);
      run(enc, enc.timeMs + 700);
      return enc.events.slice(before).find((e): e is Extract<typeof e, { type: 'hit' }> => e.type === 'hit' && e.skillId === eclipse)!;
    };

    // Lv.5: base = 100 * 1.55 * 2.35 + min(80, 75) = 364.25 + 75 = 439.25 -> 439
    const expectedNormal = Math.round(100 * 1.55 * 2.35 + 75);
    const expectedEmpowered = Math.round((100 * 1.55 * 2.35 + 75) * 1.5);

    const h1 = castEclipse();
    expect(h1.damage).toBe(expectedNormal);
    expect(r.crimsonAwakeningStacks).toBe(1);
    expect(r.crimsonAwakeningUntilMs ?? 0).toBeLessThanOrEqual(enc.timeMs);

    const h2 = castEclipse();
    expect(h2.damage).toBe(expectedNormal);
    expect(r.crimsonAwakeningStacks).toBe(2);

    // 3rd cast activates Crimson Awakening (5s) and receives +50% total damage.
    const h3 = castEclipse();
    expect(h3.damage).toBe(expectedEmpowered);
    expect(r.crimsonAwakeningStacks).toBe(0);
    const untilMs = r.crimsonAwakeningUntilMs!;
    expect(untilMs).toBe(h3.t + 5000);

    // 4th cast while empowered: still empowered, stacks stay 0 (suspended), buff does not extend/stack.
    const h4 = castEclipse();
    expect(h4.damage).toBe(expectedEmpowered);
    expect(r.crimsonAwakeningStacks).toBe(0);
    expect(r.crimsonAwakeningUntilMs).toBe(untilMs);

    // Advance past 5s expiration: 5th cast is normal and starts counting at 1 again.
    run(enc, untilMs + 200);
    const h5 = castEclipse();
    expect(h5.damage).toBe(expectedNormal);
    expect(r.crimsonAwakeningStacks).toBe(1);
  });

  it('Blood Retribution triggers Crimson Eclipse on direct enemy damage without ICD, bypasses normal CD, respects range, and integrates Grim Momentum', () => {
    // 1. Triggers on direct enemy hits without ICD (allowing consecutive auto-casts < 4s apart),
    //    bypasses normal CD without resetting it, pays 4% Max HP, counts toward Awakening, applies Grim & lifesteal.
    let consecutiveTriggered = false;
    for (let seed = 1; seed <= 40 && !consecutiveTriggered; seed++) {
      const enc = createEncounter({
        id: `test-blood-ret-${seed}`,
        label: 'Blood Retribution',
        warden: { pos: cellCenter(-5, 5), facing: 'ne' },
        troops: [{ id: 'reaper', pos: cellCenter(0, 0), facing: 'ne' }],
        waves: [[
          { id: 'f1', kind: 'skeleton', pos: cellCenter(1, 0), facing: 'sw', stats: { maxHp: 10000, damage: 15, def: 0, flee: 0, hit: 1000, critChancePct: 0, element: 'neutral' } },
          { id: 'f2', kind: 'skeleton', pos: cellCenter(0, 1), facing: 'sw', stats: { maxHp: 10000, damage: 15, def: 0, flee: 0, hit: 1000, critChancePct: 0, element: 'neutral' } },
        ]],
      }, {
        seed,
        skillLevels: { [eclipse]: 5, 'reaper-grim-momentum': 5, 'reaper-scythe-sweep': 1 },
        equippedActiveSkills: { reaper: [eclipse] },
      });
      const r = enc.actors.find((a) => a.id === 'reaper')!;
      const f1 = enc.actors.find((a) => a.id === 'f1')!;
      r.stats.maxHp = 1000; r.hp = 900; r.stats.damage = 100; r.stats.hit = 1000; r.stats.critChancePct = 0; r.stats.flee = 0; r.stats.def = 0;
      f1.stats.element = 'neutral';
      enc.skillMode = 'manual';
      // Put Crimson Eclipse on normal cooldown (3000 ms remaining).
      const es = r.skillStates!.find((s) => s.skillId === eclipse)!;
      es.remainingMs = 3000;

      run(enc, 2800);
      const eclipseEvents = enc.events.filter((e) => e.type === 'crimson-eclipse' && e.source === r.id);
      if (eclipseEvents.length >= 2 && eclipseEvents[1].t - eclipseEvents[0].t < 4000) {
        consecutiveTriggered = true;
        // Normal cooldown was NOT reset back to 3500 ms (it only ticked down from 3000 ms).
        expect(es.remainingMs).toBeLessThan(3000);
        // Paid 4% Max HP cost (40 HP) on each auto-cast.
        const drain = enc.events.find((e) => e.type === 'ultimate-cost' && e.actor === r.id && e.t === eclipseEvents[0].t);
        expect(drain).toMatchObject({ amount: 40, cost: 'drain' });
        // Contributed to Crimson Awakening (2 stacks or empowered on 3rd).
        expect((r.crimsonAwakeningStacks ?? 0) >= 2 || (r.crimsonAwakeningUntilMs ?? 0) > enc.timeMs).toBe(true);
        // Grim Momentum applied stacks & spell lifesteal healed (capped at 6% Max HP = 60 per cast).
        expect((f1.grimDebuffs?.get(r.id)?.stacks ?? 0)).toBeGreaterThanOrEqual(2);
        const sameTickCasts = eclipseEvents.filter((e) => e.t === eclipseEvents[0].t).length;
        const firstCastHeals = enc.events
          .filter((e): e is Extract<typeof e, { type: 'heal' }> => e.type === 'heal' && e.skillId === eclipse && e.t === eclipseEvents[0].t)
          .reduce((sum, e) => sum + e.amount, 0);
        expect(firstCastHeals).toBeGreaterThan(0);
        expect(firstCastHeals).toBeLessThanOrEqual(60 * sameTickCasts);
      }
    }
    expect(consecutiveTriggered).toBe(true);

    // 2. Does NOT trigger when the attacker is outside Crimson Eclipse's 2-tile radius.
    const encFar = createEncounter({
      id: 'test-blood-ret-far',
      label: 'Blood Retribution Out of Range',
      warden: { pos: cellCenter(-5, 5), facing: 'ne' },
      troops: [{ id: 'reaper', pos: cellCenter(0, 0), facing: 'ne' }],
      waves: [[
        { id: 'f1', kind: 'skeleton', pos: cellCenter(4, 0), facing: 'sw', stats: { maxHp: 10000, damage: 20, def: 0, flee: 0, hit: 1000, range: 5, critChancePct: 0, element: 'neutral' } },
      ]],
    }, {
      seed: 1,
      skillLevels: { [eclipse]: 5, 'reaper-grim-momentum': 0, 'reaper-scythe-sweep': 1 },
      equippedActiveSkills: { reaper: [eclipse] },
    });
    const rFar = encFar.actors.find((a) => a.id === 'reaper')!;
    rFar.stats.maxHp = 1000; rFar.hp = 1000; rFar.stats.flee = 0; rFar.stats.moveSpeed = 0;
    encFar.skillMode = 'manual';
    run(encFar, 2500);
    expect(encFar.events.filter((e) => e.type === 'crimson-eclipse')).toHaveLength(0);
  });

  it('migrates Crimson Eclipse levels above 5 and refunds excess skill points once', () => {
    const base = createProgression();
    const saved = {
      ...base,
      skillSystemMigrated: true,
      troopProgress: {
        ...base.troopProgress,
        reaper: { ...base.troopProgress.reaper, unspentSkillPoints: 1 },
      },
      skillLevels: { [eclipse]: 9 },
    };
    const migrated = normalizeProgression(saved);
    expect(migrated.skillLevels[eclipse]).toBe(5);
    expect(migrated.troopProgress.reaper.unspentSkillPoints).toBe(5); // 1 + (9 - 5)

    // Re-normalizing does not double-refund.
    const again = normalizeProgression(migrated);
    expect(again.skillLevels[eclipse]).toBe(5);
    expect(again.troopProgress.reaper.unspentSkillPoints).toBe(5);

    // Free admin ranks do not refund skill points.
    const adminSaved = {
      ...saved,
      adminSkillRanks: { [eclipse]: 9 },
    };
    const adminMigrated = normalizeProgression(adminSaved);
    expect(adminMigrated.skillLevels[eclipse]).toBe(5);
    expect(adminMigrated.adminSkillRanks?.[eclipse]).toBe(5);
    expect(adminMigrated.troopProgress.reaper.unspentSkillPoints).toBe(1);
  });
});
