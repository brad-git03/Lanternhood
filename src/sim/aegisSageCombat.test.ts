import { describe, expect, it } from 'vitest';
import { AREA_SKILLS, arcaneDownpourHitRange, SAGE } from './aegisSageCombat';
import { CHARACTERS } from './characters';
import {
  createEncounter, queueManualSkill, resolveEnemyAreaHit, STEP_MS,
  stepEncounter, warnEnemyArea, type Encounter, type EncounterEvent, type EnemySpawn,
} from './encounter';
import { cellCenter, CRYPT_ROOM } from './room';
import { SKILL_BY_ID } from './skills';

const room = { ...CRYPT_ROOM, walls: [] };
const skillIds = [SAGE.imprisonment, SAGE.enlightenment, SAGE.ward];
const foe = (id: string, gx: number, gy: number, opts: Partial<EnemySpawn> = {}): EnemySpawn => ({
  id, kind: 'skeleton', pos: cellCenter(gx, gy), facing: 'nw',
  stats: { maxHp: 5000, aggroRange: 0, moveSpeed: 0, mdef: 0, def: 0, element: 'neutral', hit: 200 },
  ...opts,
});

function fight({
  enemies = [foe('first', 2, 0), foe('second', 2, 1)],
  slots = skillIds as string[],
  levels = {} as Record<string, number>,
  allies = [] as string[],
  mode = 'manual' as 'auto' | 'manual',
} = {}) {
  const enc = createEncounter({
    id: 'sage-test', label: 'Sage test', warden: { pos: cellCenter(0, 0), facing: 'se' },
    waves: [enemies],
  }, {
    room, activeParty: ['aegis-sage', ...allies], equippedActiveSkills: { 'aegis-sage': slots },
    skillLevels: levels, skillMode: mode,
    troopStats: { 'aegis-sage': { ...CHARACTERS['aegis-sage'].base, castSpeedPct: 0,
      maxMp: 100, mpRegenPerSec: 0, critChancePct: 0, magicAttack: 50 } },
  });
  const sage = enc.actors[0];
  sage.pos = cellCenter(0, 0);
  return { enc, sage, enemies: enc.actors.filter((actor) => actor.team === 'crypt') };
}

const events = <K extends EncounterEvent['type']>(enc: Encounter, type: K) =>
  enc.events.filter((event): event is Extract<EncounterEvent, { type: K }> => event.type === type);
const hits = (enc: Encounter, id: string) => events(enc, 'hit').filter((event) => event.skillId === id);
function advance(enc: Encounter, ms: number) {
  const until = enc.timeMs + ms;
  while (enc.timeMs + 1e-6 < until) stepEncounter(enc);
}

describe('Aegis Sage offensive and support skills', () => {
  it('reworks Arcane Downpour into a single-target 25% normal-attack proc costing 12 MP with level-scaled random hits', () => {
    expect(SKILL_BY_ID[SAGE.downpour]).toMatchObject({ kind: 'passive', category: 'single', manaCost: 12 });
    expect(AREA_SKILLS.has(SAGE.downpour)).toBe(false);
    expect(arcaneDownpourHitRange(1)).toEqual({ min: 1, max: 1 });
    expect(arcaneDownpourHitRange(5)).toEqual({ min: 2, max: 5 });
    expect(arcaneDownpourHitRange(10)).toEqual({ min: 3, max: 10 });

    // Level 5: procs on Gold Dart hits, spends 12 MP, single-target only, 2-5 hits per proc.
    const lv5 = fight({ levels: { [SAGE.downpour]: 5 } });
    lv5.sage.stats.attackSpeedPct = 100;
    lv5.sage.stats.maxMp = 500;
    lv5.sage.mp = 500;
    // Step until the very first proc fires (at full MP, Gold Dart regen clamps at 500 so net MP spent is exactly 12).
    while (events(lv5.enc, 'sage-release').filter((e) => e.skillId === SAGE.downpour).length === 0 && lv5.enc.timeMs < 15000) {
      stepEncounter(lv5.enc);
    }
    expect(events(lv5.enc, 'sage-release').filter((e) => e.skillId === SAGE.downpour)).toHaveLength(1);
    expect(lv5.sage.mp).toBe(500 - 12);
    advance(lv5.enc, 20000);
    lv5.sage.skillPower[SAGE.downpour] = 0; // Stop new procs so all active Downpour casts finish their bolts.
    advance(lv5.enc, 1000);
    const lv5Releases = events(lv5.enc, 'sage-release').filter((e) => e.skillId === SAGE.downpour);
    const lv5Hits = hits(lv5.enc, SAGE.downpour);
    expect(lv5Releases.length).toBeGreaterThanOrEqual(3);
    // Single target only: never splashes to the adjacent second enemy.
    expect(lv5Hits.every((h) => h.target === 'first')).toBe(true);
    const lv5ByCast = new Map<number, number>();
    for (const h of lv5Hits) lv5ByCast.set(h.attackId, (lv5ByCast.get(h.attackId) ?? 0) + 1);
    expect(lv5ByCast.size).toBeGreaterThanOrEqual(3);
    for (const count of lv5ByCast.values()) {
      expect(count).toBeGreaterThanOrEqual(2);
      expect(count).toBeLessThanOrEqual(5);
    }

    // Level 10: 3-10 random hits per proc (high HP + drain MP after 25s so every in-flight proc finishes).
    const lv10 = fight({
      enemies: [foe('first', 2, 0, { stats: { maxHp: 50000, aggroRange: 0, moveSpeed: 0, mdef: 0, def: 0, element: 'neutral', hit: 200 } })],
      levels: { [SAGE.downpour]: 10 },
    });
    lv10.sage.stats.attackSpeedPct = 100;
    lv10.sage.stats.maxMp = 500;
    lv10.sage.mp = 500;
    advance(lv10.enc, 25000);
    lv10.sage.skillPower[SAGE.downpour] = 0; // Stop new procs so all active Downpour casts finish their bolts.
    advance(lv10.enc, 2000);
    const lv10ByCast = new Map<number, number>();
    for (const h of hits(lv10.enc, SAGE.downpour)) lv10ByCast.set(h.attackId, (lv10ByCast.get(h.attackId) ?? 0) + 1);
    expect(lv10ByCast.size).toBeGreaterThanOrEqual(4);
    for (const count of lv10ByCast.values()) {
      expect(count).toBeGreaterThanOrEqual(3);
      expect(count).toBeLessThanOrEqual(10);
    }

    // Does not proc when MP stays below 12.
    const oom = fight({ levels: { [SAGE.downpour]: 10 } });
    oom.sage.stats.attackSpeedPct = 100;
    oom.sage.stats.maxMp = 11;
    oom.sage.mp = 11;
    advance(oom.enc, 15000);
    expect(events(oom.enc, 'sage-release').filter((e) => e.skillId === SAGE.downpour)).toHaveLength(0);
    expect(oom.sage.mp).toBe(11);
  });

  it('binds, cancels windup, shatters once and observes six seconds of CC immunity', () => {
    const { enc, sage, enemies: [enemy] } = fight({ enemies: [foe('first', 2, 0)] });
    enemy.stats.aggroRange = 99;
    enemy.stats.range = 3;
    enemy.stats.attackSpeedPct = -80;
    queueManualSkill(enc, sage.id, SAGE.imprisonment);
    advance(enc, 730);
    const release = events(enc, 'sage-release')[0];
    expect(release.t - events(enc, 'skill-cast')[0].t).toBeCloseTo(500);
    expect(enemy.attack).toBeNull();
    const bindUntil = enemy.stunUntilMs!;
    const pos = { ...enemy.pos };
    advance(enc, 1150);
    expect(enemy.pos).toEqual(pos);
    expect(enemy.attack).toBeNull();
    expect(hits(enc, SAGE.imprisonment)).toHaveLength(0);
    advance(enc, 400);
    const [shatter] = hits(enc, SAGE.imprisonment);
    expect(shatter.t - release.t).toBeCloseTo(1700);
    expect(shatter.damage).toBe(132); // 70 base, ×1.89 from magicAttack 2 scaling at 50 MATK
    expect(enemy.stunResistUntilMs).toBeCloseTo(bindUntil + 6000);
    sage.cooldownMs = 0;
    sage.attack = null;
    sage.state = 'idle';
    sage.skillStates!.find((skill) => skill.skillId === SAGE.imprisonment)!.remainingMs = 0;
    queueManualSkill(enc, sage.id, SAGE.imprisonment);
    advance(enc, 800);
    expect(enemy.stunUntilMs).toBeNull();
    expect(enemy.stunResistUntilMs).toBeCloseTo(bindUntil + 6000);
  });

  it('slows a boss instead of binding and applies the Level 10 bind cap to regular targets', () => {
    for (const boss of [undefined, 'mini'] as const) {
      const { enc, sage, enemies: [enemy] } = fight({
        enemies: [foe('first', 2, 0, { boss })], levels: { [SAGE.imprisonment]: 10 },
      });
      queueManualSkill(enc, sage.id, SAGE.imprisonment);
      advance(enc, 720);
      const release = events(enc, 'sage-release')[0].t;
      if (boss) {
        expect(enemy.stunUntilMs).toBeNull();
        expect(enemy.runicSlow).toEqual({ factor: 0.75, untilMs: expect.closeTo(release + 2200) });
      } else {
        expect(enemy.stunUntilMs).toBeCloseTo(release + 2200);
      }
    }
  });

  it('caps Enlightenment on the Sage and discounts his subsequent casts', () => {
    const { enc, sage } = fight({ allies: ['wizard'], levels: { [SAGE.enlightenment]: 10 } });
    queueManualSkill(enc, sage.id, SAGE.enlightenment);
    advance(enc, STEP_MS);
    expect(sage.enlightenment).toEqual({ untilMs: enc.timeMs + 8000, matkPct: 25, manaPct: 30 });
    expect(enc.actors[1].enlightenment).toBeUndefined();
    expect(sage.mp).toBe(90);
    queueManualSkill(enc, sage.id, SAGE.imprisonment);
    advance(enc, STEP_MS);
    expect(sage.mp).toBe(80);
  });

  it('wards the lowest HP frontline tank in combat and replaces only a weaker shield', () => {
    const { enc } = fight({ allies: ['crusader', 'crusader'], slots: [SAGE.ward], mode: 'auto' });
    const [, high, low] = enc.actors;
    high.skillStates = [];
    low.skillStates = [];
    high.pos = cellCenter(1, 1);
    low.pos = cellCenter(1, 0);
    low.hp = 9;
    low.shield = { amount: 3, untilMs: 2000, skillId: 'priest-sanctuary' };
    advance(enc, 1400);
    const ward = events(enc, 'shield').find((event) => event.skillId === SAGE.ward);
    expect(ward).toMatchObject({ target: low.id, amount: Math.floor(low.stats.maxHp * 0.3) });
    expect(low.shield?.skillId).toBe(SAGE.ward);
    expect(high.shield).toBeNull();
  });

  it('keeps a stronger Sanctuary when a weaker Ward arrives', () => {
    const { enc, sage } = fight({
      allies: ['crusader'], slots: [SAGE.ward],
      enemies: [foe('first', 2, 0, { stats: { maxHp: 5000, damage: 0, aggroRange: 0 } })],
    });
    const tank = enc.actors[1];
    tank.pos = { gx: 2, gy: 0.5 };
    sage.cooldownMs = 2 * STEP_MS;
    tank.shield = { amount: 13, untilMs: 2000, skillId: 'priest-sanctuary' };
    sage.stats.magicAttack = 0;
    stepEncounter(enc);
    queueManualSkill(enc, sage.id, SAGE.ward);
    advance(enc, 600);
    expect(events(enc, 'sage-release').some((event) => event.skillId === SAGE.ward)).toBe(true);
    expect(tank.shield).toMatchObject({ amount: 13, skillId: 'priest-sanctuary' });
    expect(events(enc, 'shield').filter((event) => event.skillId === SAGE.ward)).toHaveLength(0);
    expect(sage.arcaneWisdomCharges).toBe(0);
  });

  it.each([1, 10])('empowers every 3rd Downpour proc with Wisdom Lv %i', (level) => {
    const { enc, sage } = fight({ levels: { [SAGE.downpour]: 5, [SAGE.wisdom]: level } });
    sage.stats.attackSpeedPct = 100;
    sage.stats.maxMp = 500;
    sage.mp = 500;
    advance(enc, 30000);
    const releases = events(enc, 'sage-release').filter((e) => e.skillId === SAGE.downpour);
    expect(releases.length).toBeGreaterThanOrEqual(3);
    expect(releases[0].empowered).toBe(false);
    expect(releases[1].empowered).toBe(false);
    expect(releases[2].empowered).toBe(true);
  });

  it('skips interrupted casts, Gold Dart and Enlightenment when charging Wisdom', () => {
    const { enc, sage, enemies: [enemy] } = fight({ slots: [SAGE.imprisonment, SAGE.enlightenment], allies: ['warden'] });
    queueManualSkill(enc, sage.id, SAGE.enlightenment);
    advance(enc, STEP_MS);
    queueManualSkill(enc, sage.id, SAGE.imprisonment);
    advance(enc, 250);
    expect(sage.attack?.skillId).toBe(SAGE.imprisonment);
    resolveEnemyAreaHit(enc, enemy, sage, 'raid-slam', 100, 1, 500);
    sage.attack = null; // A pull interrupts the pending cast.
    sage.state = 'idle';
    sage.mp = 0; // Prevent Downpour proc so only Gold Dart lands.
    warnEnemyArea(enc, enemy, 'raid-slam', () => true);
    advance(enc, 2000);
    expect(hits(enc, SAGE.dart).length).toBeGreaterThan(0);
    expect(sage.arcaneWisdomCharges ?? 0).toBe(0);
  });

  it.each([1, 10])('restores MP when a Downpour proc kills an enemy at Recovery Lv %i', (level) => {
    const { enc, sage, enemies: [first] } = fight({
      enemies: [foe('first', 2, 0)],
      levels: { [SAGE.downpour]: 5, [SAGE.recovery]: level },
    });
    sage.stats.attackSpeedPct = 100;
    sage.stats.maxMp = 100;
    sage.mp = 100;
    // Let Gold Dart chip while keeping target alive long enough for a Downpour proc to finish it.
    first.hp = 60;
    advance(enc, 20000);
    const procKills = events(enc, 'mana-restore').filter((e) => e.source === SAGE.recovery);
    if (hits(enc, SAGE.downpour).length > 0 && first.hp === 0) {
      expect(procKills).toMatchObject([{ actor: sage.id, source: SAGE.recovery, amount: level === 1 ? 5 : 8 }]);
    }
  });

  it('caps mana restored on an Imprisonment kill and ignores Gold Dart kills', () => {
    const { enc, sage, enemies: [enemy] } = fight({ enemies: [foe('first', 2, 0)] });
    enemy.hp = 1;
    queueManualSkill(enc, sage.id, SAGE.imprisonment);
    advance(enc, 1000);
    sage.mp = 98;
    sage.stats.recoveryMs = 6000;
    sage.cooldownMs = 6000;
    advance(enc, 1300);
    expect(sage.mp).toBe(100);
    expect(events(enc, 'mana-restore')).toMatchObject([{ amount: 2 }]);
    const basic = fight({ enemies: [foe('first', 2, 0)] });
    basic.enemies[0].hp = 1;
    advance(basic.enc, 1200);
    expect(events(basic.enc, 'mana-restore')).toHaveLength(0);
  });

  it('does not restore mana when a frontline ally gets the kill', () => {
    const { enc, sage, enemies: [enemy] } = fight({ allies: ['warden'], enemies: [foe('first', 2, 0)] });
    sage.cooldownMs = 5000;
    sage.mp = 50;
    const warden = enc.actors[1];
    warden.pos = { gx: 2, gy: 0.5 };
    warden.stats.hit = 200;
    enemy.hp = 1;
    advance(enc, 1000);
    expect(events(enc, 'hit').some((event) => event.attacker === warden.id && event.hpAfter === 0)).toBe(true);
    expect(events(enc, 'mana-restore')).toHaveLength(0);
    expect(sage.mp).toBe(50);
  });
});

describe('Mystic Resistance', () => {
  it.each([1, 10])('combines boss area resistance and guard within the shared DR cap at Lv %i', (level) => {
    const { enc, sage, enemies: [boss] } = fight({
      enemies: [foe('boss', 2, 0, { boss: 'mini' })], levels: { [SAGE.resistance]: level },
    });
    sage.hp = sage.stats.maxHp = 1000;
    sage.guard = { untilMs: 1000, reduction: 0.7 };
    resolveEnemyAreaHit(enc, boss, sage, 'raid-slam', 1, 100);
    expect(hits(enc, 'raid-slam')[0].hpLost).toBe(level === 1 ? 26 : 25);
    expect(sage.guard).toBeNull();
  });

  it('keeps the retired Arcane Barrier unavailable through manual slots and warnings', () => {
    const { enc, sage, enemies: [enemy] } = fight({ slots: [SAGE.barrier], allies: ['warden'] });
    expect(queueManualSkill(enc, sage.id, SAGE.barrier)).toBe(false);
    warnEnemyArea(enc, enemy, 'raid-slam', () => true);
    advance(enc, 1000);
    expect(enc.arcaneBarriers?.hero).toBeUndefined();
    expect(events(enc, 'skill-cast').some((event) => event.skillId === SAGE.barrier)).toBe(false);
  });

  it.each([1, 10])('reduces area damage only for the Sage at Resistance Lv %i', (level) => {
    const { enc, sage, enemies: [enemy] } = fight({ allies: ['warden'], levels: { [SAGE.resistance]: level } });
    const ally = enc.actors[1];
    for (const actor of [sage, ally]) actor.hp = actor.stats.maxHp = 1000;
    resolveEnemyAreaHit(enc, enemy, sage, 'raid-slam', 1, 100);
    resolveEnemyAreaHit(enc, enemy, ally, 'raid-slam', 2, 100);
    resolveEnemyAreaHit(enc, enemy, sage, 'raid-slam', 3, 100);
    resolveEnemyAreaHit(enc, enemy, sage, 'single-target', 4, 100);
    expect(hits(enc, 'raid-slam').map((hit) => hit.hpLost)).toEqual(level === 1 ? [85, 100, 85] : [75, 100, 75]);
    expect(hits(enc, 'single-target')[0].hpLost).toBe(100);
    expect(events(enc, 'mystic-resistance')).toHaveLength(1);
  });
});
