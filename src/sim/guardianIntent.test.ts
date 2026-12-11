import { describe, expect, it } from 'vitest';
import { attackCycleMs, attackTimeScale, createClassCombatant, createSkillDemo, queueManualSkill, stepEncounter, type Encounter } from './encounter';
import { CRYPT_ROOM } from './room';

const room = { ...CRYPT_ROOM, walls: [] };
const guardian = 'priest-guardian-angel';
const intent = 'rogue-killing-intent';
const run = (enc: Encounter, ms: number) => { while (enc.timeMs < ms) stepEncounter(enc); };

describe('Guardian Angel and Killing Intent', () => {
  it('waits for a sub-50% ally, protects the lowest HP share, and amplifies incoming healing', () => {
    const enc = createSkillDemo('priest', guardian, room).encounter;
    const [priest, first] = enc.actors;
    const ally = createClassCombatant({
      id: 'second-ally', classId: 'brawler', team: 'hero', pos: { gx: 5, gy: 3 }, facing: 'se',
      stats: { maxHp: 200, def: 0, aggroRange: 0 },
    });
    enc.actors.push(ally);
    priest.cooldownMs = 0;
    first.stats.maxHp = 100;
    first.hp = 50;
    ally.hp = 100;
    expect(queueManualSkill(enc, priest.id, guardian)).toBe(true);
    run(enc, 100);
    expect(enc.queuedSkills).toHaveLength(1);
    first.hp = 45;
    ally.hp = 80;
    run(enc, 950);
    const blessing = enc.events.find((event) => event.type === 'guardian-angel')!;
    expect(blessing).toMatchObject({ target: ally.id });
    expect(blessing.untilMs - blessing.t).toBe(5000);
    expect(first.guardianAngelUntilMs).toBeUndefined();
    expect(priest.skillStates?.find((s) => s.skillId === guardian)?.cooldownMs).toBe(22000);

    enc.pendingHeals.push({ id: 20, source: priest.id, target: ally.id, amount: 40, dueMs: enc.timeMs + 15 });
    run(enc, 1100);
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'heal', target: ally.id, amount: 46 }));

    const enemy = createSkillDemo('rogue', intent, room).encounter.actors[1];
    enemy.pos = { gx: ally.pos.gx + 1, gy: ally.pos.gy };
    enemy.stats.aggroRange = 2;
    enemy.stats.range = 1.2;
    enemy.stats.damage = 100;
    enemy.stats.critChancePct = 0;
    enemy.stats.hit = 1000;
    enemy.cooldownMs = 0;
    enc.actors.push(enemy);
    run(enc, 1900);
    expect(enc.events).toContainEqual(expect.objectContaining({
      type: 'hit', attacker: enemy.id, target: ally.id, damage: 100, hpLost: 80,
    }));
  });

  it.each(['manual', 'auto'] as const)('self-casts Killing Intent in %s mode with no enemy present', (mode) => {
    const enc = createSkillDemo('rogue', intent, room).encounter;
    const hero = enc.actors[0];
    enc.actors = [hero];
    enc.waves = [];
    enc.skillMode = mode;
    hero.cooldownMs = 0;
    if (mode === 'manual') expect(queueManualSkill(enc, hero.id, intent)).toBe(true);

    run(enc, 700);

    expect(enc.events.filter((e) => e.type === 'skill-cast')).toEqual([
      expect.objectContaining({ actor: hero.id, target: hero.id, skillId: intent }),
    ]);
    expect(hero.killingIntentUntilMs).toBeGreaterThan(enc.timeMs);
    expect(hero.attacksStarted).toBe(0);
    expect(enc.events.some((e) => e.type === 'attack-start' || e.type === 'hit')).toBe(false);
  });

  it('shows emerald slashes on ordinary landed hits only while Killing Intent is active', () => {
    const demo = createSkillDemo('rogue', intent, room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    hero.stats.hit = 1000;
    hero.stats.damage = 80;
    foe.stats.element = 'neutral';
    foe.stats.def = 0;
    delete hero.skillPower['rogue-lethality'];
    demo.play();
    hero.stats.critChancePct = -15;
    run(enc, 1600);
    const hits = enc.events.filter((e) => e.type === 'hit' && e.attacker === hero.id);
    const flashes = enc.events.filter((e) => e.type === 'killing-intent-hit');
    expect(hits.length).toBeGreaterThan(0);
    expect(flashes.map((e) => e.t)).toEqual(hits.map((e) => e.t));
    expect(flashes.every((e) => e.critical === false)).toBe(true);

    hero.killingIntentUntilMs = enc.timeMs;
    const checkpoint = enc.events.length;
    run(enc, 2700);
    const after = enc.events.slice(checkpoint);
    expect(after.some((e) => e.type === 'hit' && e.attacker === hero.id)).toBe(true);
    expect(after.some((e) => e.type === 'killing-intent-hit')).toBe(false);
  });

  it('speeds up Rogue attacks and gives a boosted crit with its own visual cue', () => {
    const demo = createSkillDemo('rogue', intent, room);
    const enc = demo.encounter;
    const [hero, foe] = enc.actors;
    hero.stats.hit = 1000;
    hero.stats.critDamagePct = 200;
    hero.stats.damage = 80;
    foe.stats.element = 'neutral';
    foe.stats.def = 0;
    delete hero.skillPower['rogue-lethality'];
    demo.play();
    const baseline = attackCycleMs(hero);
    run(enc, 1400);
    const started = enc.events.find((event) => event.type === 'killing-intent')!;
    expect(hero.killingIntentUntilMs).toBe(started.t + 6000);
    expect(attackCycleMs(hero)).toBeCloseTo(baseline * attackTimeScale(hero.stats) / attackTimeScale(hero.stats, 20));
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'hit', critical: true, damage: 86, target: foe.id }));
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'killing-intent-hit', critical: true }));
    expect(hero.skillStates?.find((s) => s.skillId === intent)?.cooldownMs).toBe(22000);
  });
});
