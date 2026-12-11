import { describe, expect, it } from 'vitest';
import { SAGE } from './aegisSageCombat';
import { CHARACTERS } from './characters';
import {
  createEncounter, queueManualSkill, resolveEnemyAreaHit, STEP_MS,
  stepEncounter, warnEnemyArea, type Encounter, type EncounterEvent, type EnemySpawn,
} from './encounter';
import { cellCenter, CRYPT_ROOM } from './room';

const room = { ...CRYPT_ROOM, walls: [] };
const skillIds = [SAGE.downpour, SAGE.imprisonment, SAGE.enlightenment];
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
    skillLevels: { [SAGE.barrier]: 1, ...levels }, skillMode: mode,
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
  it('hits a cluster six times at the authored offsets and refuses a lone target', () => {
    const { enc, sage } = fight({ levels: { [SAGE.downpour]: 10 } });
    sage.stats.critChancePct = 100;
    sage.stats.recoveryMs = 6000;
    sage.hp = 10;
    sage.stats.weaponAffixes = [{ id: 'vampiric', rarity: 'mythic' }, null];
    expect(queueManualSkill(enc, sage.id, SAGE.downpour)).toBe(true);
    advance(enc, 1800);
    const release = events(enc, 'sage-release')[0];
    const cast = enc.sageCasts![0];
    expect(cast.procs).toMatchObject({ hit: true, crit: true });
    expect(release.t - events(enc, 'skill-cast')[0].t).toBeCloseTo(1200);
    advance(enc, 630);
    const downpour = hits(enc, SAGE.downpour);
    expect(downpour).toHaveLength(12);
    expect(new Set(downpour.map((hit) => hit.attackId)).size).toBe(1);
    expect(downpour.every((hit) => hit.critical)).toBe(true);
    expect(events(enc, 'heal').filter((event) => event.skillId === 'enchant-vampiric')).toHaveLength(1);
    expect([...new Set(downpour.map((hit) => hit.t))]).toHaveLength(6);
    [...new Set(downpour.map((hit) => hit.t))].forEach((time, index) => {
      expect(time - release.t).toBeGreaterThanOrEqual(240 + index * 180 - 1e-6);
      expect(time - release.t).toBeLessThan(240 + index * 180 + STEP_MS);
    });
    const lone = fight({ enemies: [foe('only', 2, 0)], slots: [SAGE.downpour], mode: 'auto' });
    advance(lone.enc, 3000);
    expect(events(lone.enc, 'sage-release')).toHaveLength(0);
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

  it.each([1, 10])('empowers all Downpour ticks of casts 3, 6 and 9 with Wisdom Lv %i', (level) => {
    const { enc, sage } = fight({ levels: { [SAGE.wisdom]: level } });
    for (let cast = 1; cast <= 9; cast++) {
      const previous = hits(enc, SAGE.downpour).length;
      sage.mp = 100;
      sage.cooldownMs = 0;
      sage.skillStates!.find((skill) => skill.skillId === SAGE.downpour)!.remainingMs = 0;
      queueManualSkill(enc, sage.id, SAGE.downpour);
      advance(enc, 2800);
      expect(sage.arcaneWisdomCharges).toBe(cast % 3);
      const damage = cast % 3 === 0 ? Math.round(12 * (level === 1 ? 1.2 : 1.3)) : 12;
      expect(hits(enc, SAGE.downpour).slice(previous).map((hit) => hit.damage)).toEqual(Array(12).fill(damage));
    }
  });

  it('skips interrupted casts, Gold Dart, Enlightenment and Barrier when charging Wisdom', () => {
    const { enc, sage, enemies: [enemy] } = fight({ slots: [SAGE.downpour, SAGE.enlightenment, SAGE.barrier], allies: ['warden'] });
    queueManualSkill(enc, sage.id, SAGE.enlightenment);
    advance(enc, STEP_MS);
    queueManualSkill(enc, sage.id, SAGE.downpour);
    advance(enc, 250);
    expect(sage.attack?.skillId).toBe(SAGE.downpour);
    resolveEnemyAreaHit(enc, enemy, sage, 'raid-slam', 100, 1, 500);
    sage.attack = null; // A pull interrupts the pending cast.
    sage.state = 'idle';
    warnEnemyArea(enc, enemy, 'raid-slam', () => true);
    advance(enc, 2000);
    expect(hits(enc, SAGE.dart).length).toBeGreaterThan(0);
    expect(sage.arcaneWisdomCharges ?? 0).toBe(0);
  });

  it.each([1, 10])('restores MP once even when a Downpour kills multiple enemies at Recovery Lv %i', (level) => {
    const { enc, sage, enemies } = fight({ levels: { [SAGE.recovery]: level } });
    for (const enemy of enemies) enemy.hp = 2;
    queueManualSkill(enc, sage.id, SAGE.downpour);
    advance(enc, 1700);
    expect(enemies.every((enemy) => enemy.hp === 0)).toBe(true);
    expect(events(enc, 'mana-restore')).toMatchObject([{ actor: sage.id, source: SAGE.recovery, amount: level === 1 ? 5 : 8 }]);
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

describe('Arcane Barrier and Mystic Resistance', () => {
  it.each([1, 10])('applies the boss reduction and the shared DR cap at Lv %i', (level) => {
    const { enc, sage, enemies: [boss] } = fight({
      enemies: [foe('boss', 2, 0, { boss: 'mini' })], slots: [SAGE.barrier], allies: ['warden'],
      levels: { [SAGE.barrier]: level, [SAGE.resistance]: level },
    });
    const warden = enc.actors[1];
    warden.pos = cellCenter(1, 0);
    for (const actor of [sage, warden]) {
      actor.hp = actor.stats.maxHp = 1000;
      actor.cooldownMs = 10000;
    }
    warnEnemyArea(enc, boss, 'raid-slam', () => true);
    advance(enc, 400);
    resolveEnemyAreaHit(enc, boss, warden, 'raid-slam', 1, 100);
    expect(hits(enc, 'raid-slam').at(-1)?.hpLost).toBe(level === 1 ? 40 : 30);
    resolveEnemyAreaHit(enc, boss, sage, 'raid-slam', 2, 100);
    expect(hits(enc, 'raid-slam').at(-1)?.hpLost).toBe(level === 1 ? 34 : 25);
    warden.guard = { untilMs: enc.timeMs + 1000, reduction: 0.4 };
    resolveEnemyAreaHit(enc, boss, warden, 'raid-slam', 3, 100);
    expect(hits(enc, 'raid-slam').at(-1)?.hpLost).toBe(25);
  });

  it('raises in 400ms, blocks regular area damage and CC, and expires after 5s', () => {
    const { enc, sage, enemies: [enemy] } = fight({ slots: [SAGE.barrier], allies: ['warden'] });
    const warden = enc.actors[1];
    warden.pos = cellCenter(1, 0);
    warden.hp = warden.stats.maxHp = 1000;
    warden.cooldownMs = 10000;
    warnEnemyArea(enc, enemy, 'raid-slam', () => true);
    resolveEnemyAreaHit(enc, enemy, warden, 'raid-slam', 1, 100);
    expect(hits(enc, 'raid-slam').at(-1)?.hpLost).toBe(100);
    advance(enc, 400);
    resolveEnemyAreaHit(enc, enemy, warden, 'raid-slam', 2, 100, 600);
    expect(hits(enc, 'raid-slam').at(-1)).toMatchObject({ hpLost: 0, blocked: 100 });
    expect(warden.stunUntilMs).toBeNull();
    resolveEnemyAreaHit(enc, enemy, warden, 'single-target', 3, 100);
    expect(hits(enc, 'single-target').at(-1)?.hpLost).toBe(100);
    warden.pos = cellCenter(4, 0);
    resolveEnemyAreaHit(enc, enemy, warden, 'raid-slam', 4, 100);
    expect(hits(enc, 'raid-slam').at(-1)?.hpLost).toBe(100);
    warden.pos = cellCenter(1, 0);
    advance(enc, 4600);
    resolveEnemyAreaHit(enc, enemy, warden, 'raid-slam', 5, 100, 600);
    expect(hits(enc, 'raid-slam').at(-1)?.hpLost).toBe(100);
    expect(warden.stunUntilMs).toBeCloseTo(5600);
    expect(sage.skillStates!.find((skill) => skill.skillId === SAGE.barrier)?.remainingMs).toBeCloseTo(55000);
  });

  it('ignores single-ally warnings and refreshes a team field in place', () => {
    const { enc, sage, enemies: [enemy] } = fight({ slots: [SAGE.barrier], allies: ['warden'] });
    enc.actors[1].pos = cellCenter(1, 0);
    warnEnemyArea(enc, enemy, 'raid-slam', (point) => point.gx === sage.pos.gx);
    expect(enc.arcaneBarriers).toBeUndefined();
    warnEnemyArea(enc, enemy, 'raid-slam', () => true);
    advance(enc, 1000);
    sage.skillStates!.find((skill) => skill.skillId === SAGE.barrier)!.remainingMs = 0;
    warnEnemyArea(enc, enemy, 'raid-slam', () => true);
    expect(Object.values(enc.arcaneBarriers!)).toHaveLength(1);
    expect(enc.arcaneBarriers!.hero?.endsAt).toBeCloseTo(6000);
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
