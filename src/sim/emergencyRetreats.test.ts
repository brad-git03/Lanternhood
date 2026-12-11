import { describe, expect, it } from 'vitest';
import { resolvePose } from './animation';
import { createBossRaid, startBossRaidFight, stepBossRaid } from './bossRaid';
import { createEncounter, createSkillDemo, queueManualSkill, STEP_MS, stepEncounter, type Encounter, type LiveClassId } from './encounter';
import { RETREAT_BY_CLASS } from './emergencyRetreats';
import { createProgression } from './progression';
import { CRYPT_ROOM, cellOf, isFloor } from './room';
import type { GridPoint } from './iso';
import { SKILL_BY_ID } from './skills';

const room = { ...CRYPT_ROOM, walls: [] };
const cases = Object.entries(RETREAT_BY_CLASS).map(([troop, profile]) => [troop as LiveClassId, profile!] as const);

describe('class emergency movement', () => {
  it.each(cases)('%s can equip and self-cast its retreat without striking or buffing a target', (troop, profile) => {
    const enc = createSkillDemo(troop, profile.id, room).encounter;
    const hero = enc.actors[0];
    enc.actors = [hero];
    enc.waves = [];
    hero.cooldownMs = 0;
    const from = { ...hero.pos };
    expect(queueManualSkill(enc, hero.id, profile.id)).toBe(true);
    stepEncounter(enc);
    expect(hero.emergencyRetreat?.profile.id).toBe(profile.id);
    expect(hero.attack).toBeNull();
    expect(resolvePose(hero).direction).toBe(hero.facing);
    const snapshots = [];
    while (enc.timeMs < 800) {
      stepEncounter(enc);
      snapshots.push({ ...hero.pos });
    }
    expect(Math.hypot(hero.pos.gx - from.gx, hero.pos.gy - from.gy)).toBeCloseTo(profile.distance);
    if (profile.mode === 'teleport') {
      expect(new Set(snapshots.map((pos) => JSON.stringify(pos))).size).toBe(2);
    }
    expect(isFloor(enc.room, cellOf(hero.pos))).toBe(true);
    expect(hero.emergencyRetreat).toBeUndefined();
    expect(enc.events.filter((e) => e.type === 'emergency-retreat-fx').map((e) => e.phase)).toEqual(
      profile.mode === 'teleport' ? ['prepare', 'depart', 'land'] : ['prepare', 'depart', 'trail', 'trail', 'land']);
    expect(enc.events).toContainEqual(expect.objectContaining({ type: 'skill-cast', actor: hero.id, target: hero.id, skillId: profile.id }));
    expect(enc.events.some((e) => ['attack-start','hit','tailwind-stride','blade-rhythm','fencer-en-garde'].includes(e.type))).toBe(false);
    expect(SKILL_BY_ID[profile.id].cooldownMs).toBe(20000);
  });

  it('does not consume the queued skill when there is no free landing tile', () => {
    const { encounter: enc } = createSkillDemo('warden', 'warden-iron-backslide', {
      ...room, bounds: { minGx: 0, maxGx: 0, minGy: 0, maxGy: 0 },
    });
    const hero = enc.actors[0];
    hero.pos = { gx: .7, gy: .5 };
    enc.actors = [hero];
    enc.waves = [];
    expect(queueManualSkill(enc, hero.id, 'warden-iron-backslide')).toBe(true);
    for (let i = 0; i < 35; i++) stepEncounter(enc);
    expect(enc.queuedSkills).toHaveLength(1);
    expect(hero.pos).toEqual({ gx: .7, gy: .5 });
    expect(hero.emergencyRetreat).toBeUndefined();
  });

  it('outside telegraphs, automatically retreats only when injured and threatened', () => {
    const { encounter: enc } = createSkillDemo('brawler', 'brawler-recoil-step', room);
    const [hero, foe] = enc.actors;
    enc.skillMode = 'auto';
    hero.hp = Math.floor(hero.stats.maxHp * .34);
    foe.pos = { gx: hero.pos.gx + 2.5, gy: hero.pos.gy };
    stepEncounter(enc);
    expect(hero.emergencyRetreat).toBeUndefined();
    foe.pos = { gx: hero.pos.gx + 1, gy: hero.pos.gy };
    hero.hp = hero.stats.maxHp;
    stepEncounter(enc);
    expect(hero.emergencyRetreat).toBeUndefined();
    hero.hp = Math.floor(hero.stats.maxHp * .34);
    stepEncounter(enc);
    expect(hero.emergencyRetreat?.profile.id).toBe('brawler-recoil-step');
  });

  it('always equips emergency retreats in unlocked-only encounters without using an active slot', () => {
    const enc = createEncounter({
      id: 'retreat-always-on',
      label: 'Retreat check',
      warden: { pos: { gx: 3, gy: 3 }, facing: 'se' },
      waves: [[{ id: 'skeleton', kind: 'skeleton', pos: { gx: 4, gy: 3 }, facing: 'nw' }]],
    }, {
      room,
      activeParty: ['warden'],
      requireUnlockedSkills: true,
      skillLevels: {},
      equippedActiveSkills: { warden: [null, null, null] },
    });
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    expect(warden.skillStates?.some((s) => s.skillId === 'warden-iron-backslide')).toBe(true);
  });
});

const retreatId = 'warden-iron-backslide';
const center = { gx: 0.5, gy: 1.5 };

function fight(kind: 'skeleton' | 'kharok' = 'skeleton', activeParty: LiveClassId[] = ['warden']) {
  return createEncounter({
    id: 'telegraph-retreat', label: 'Telegraph retreat',
    warden: { pos: { ...center }, facing: 'se' },
    waves: [[{ id: 'foe', kind, pos: { gx: 3.5, gy: 1.5 }, facing: 'nw',
      stats: { maxHp: 2000, moveSpeed: 0, aggroRange: kind === 'kharok' ? 6 : 0 } }]],
  }, { room, activeParty, requireUnlockedSkills: true });
}

function warn(enc: Encounter, cells: GridPoint[], delay = 500) {
  enc.pendingDominoes.push({
    source: 'foe', attackId: enc.nextAttackId++, skillId: 'solar-rupture', center,
    cells, markAtMs: enc.timeMs, eruptAtMs: enc.timeMs + delay, warningMs: delay, marked: true,
    damage: 12, critChancePct: 0, critDamagePct: 100,
  });
}

function stepFor(enc: Encounter, duration: number) {
  const end = enc.timeMs + duration;
  while (enc.timeMs + 1e-6 < end) stepEncounter(enc);
}

describe('telegraph-aware emergency movement', () => {
  it('slides out of an actual Kharok warning at full HP before it erupts', () => {
    const enc = fight('kharok');
    const hero = enc.actors[0];
    stepFor(enc, 1500);
    const mark = enc.events.find((event) => event.type === 'kharok-rupture-mark')!;
    const landing = enc.events.filter((event) => event.type === 'emergency-retreat-fx')
      .find((event) => event.phase === 'land')!;
    const impact = enc.events.find((event) => event.type === 'kharok-rupture-erupt')!;
    expect(mark.cells).toContainEqual(cellOf(center));
    expect(landing.t).toBeGreaterThan(mark.t);
    expect(landing.t).toBeLessThan(impact.t);
    expect(mark.cells).not.toContainEqual(cellOf(landing.at));
    expect(hero.hp).toBe(hero.stats.maxHp);
  });

  it.each(['outside', 'manual', 'late', 'slowed', 'stunned', 'frozen', 'cooldown'] as const)(
    'keeps the retreat unused when %s', (reason) => {
      const enc = fight();
      const hero = enc.actors[0];
      if (reason === 'manual') enc.skillMode = 'manual';
      if (reason === 'slowed') hero.enchantFrost = { slowPct: 50, untilMs: 1000 };
      if (reason === 'stunned') hero.stunUntilMs = 1000;
      if (reason === 'frozen') hero.freezeUntilMs = 1000;
      const skill = hero.skillStates!.find((state) => state.skillId === retreatId)!;
      if (reason === 'cooldown') skill.remainingMs = 1000;
      warn(enc, [reason === 'outside' ? { gx: -3, gy: -2 } : cellOf(center)], reason === 'late' ? 300 : 450);
      stepEncounter(enc);
      expect(hero.emergencyRetreat).toBeUndefined();
      expect(skill.remainingMs).toBeCloseTo(reason === 'cooldown' ? 1000 - STEP_MS : 0);
    },
  );

  it('interrupts a basic attack but checks again after a special skill completes', () => {
    for (const special of [false, true]) {
      const enc = fight();
      const [hero, foe] = enc.actors;
      hero.cooldownMs = 0;
      hero.stats = { ...hero.stats, range: 2 };
      foe.pos = { gx: 1.55, gy: 1.5 };
      stepEncounter(enc);
      const attack = hero.attack!;
      expect(attack.skillId).toBeNull();
      if (special) {
        attack.skillId = 'warden-tempered-strike';
        attack.elapsedMs = attack.lengthMs - 2 * STEP_MS + 0.1;
        attack.hitApplied = true;
      }
      warn(enc, [cellOf(center)]);
      stepEncounter(enc);
      if (special) {
        expect(hero.attack).toBe(attack);
        expect(hero.emergencyRetreat).toBeUndefined();
        stepEncounter(enc);
      }
      expect(hero.attack).toBeNull();
      expect(hero.emergencyRetreat?.profile.id).toBe(retreatId);
    }
  });

  it('chooses a clear landing outside overlapping marks and reserves it from an ally', () => {
    const enc = fight('skeleton', ['warden', 'wizard']);
    const [warden, wizard, foe] = enc.actors;
    wizard.pos = { ...center };
    foe.pos = { gx: 1.25, gy: 1.5 };
    enc.room = { ...room, walls: [{ gx: -1, gy: 1 }] };
    const marks = [cellOf(center), { gx: 0, gy: 0 }];
    warn(enc, [marks[0]]);
    warn(enc, marks, 600);
    stepEncounter(enc);
    const slide = warden.emergencyRetreat!.to;
    const blink = wizard.emergencyRetreat!.to;
    for (const to of [slide, blink]) {
      expect(marks).not.toContainEqual(cellOf(to));
      expect(isFloor(enc.room, cellOf(to))).toBe(true);
      expect(Math.hypot(to.gx - foe.pos.gx, to.gy - foe.pos.gy)).toBeGreaterThanOrEqual(0.55);
    }
    expect(Math.hypot(slide.gx - blink.gx, slide.gy - blink.gy)).toBeGreaterThanOrEqual(0.55);
    stepFor(enc, 310);
    expect(warden.pos).toEqual(slide);
    expect(wizard.pos).toEqual(blink);
  });

  it('keeps its cooldown if a wall blocks the only safe physical route', () => {
    const enc = fight();
    const hero = enc.actors[0];
    enc.room = { ...room, bounds: { minGx: 0, maxGx: 2, minGy: 1, maxGy: 1 }, walls: [{ gx: 1, gy: 1 }] };
    warn(enc, [cellOf(center)]);
    stepEncounter(enc);
    expect(hero.emergencyRetreat).toBeUndefined();
    expect(hero.skillStates!.find((skill) => skill.skillId === retreatId)?.remainingMs).toBe(0);
  });

  it('ignores a canceled cast and its unmarked follow-ups', () => {
    const enc = fight('kharok');
    const [hero, boss] = enc.actors;
    stepEncounter(enc);
    expect(boss.attack?.kharokCast).toBeDefined();
    boss.attack = null;
    boss.cooldownMs = 1000;
    stepFor(enc, 150);
    expect(hero.emergencyRetreat).toBeUndefined();
  });

  it('can still chase after the last hostile storm volley, but holds outside the marked ground until then', () => {
    const enc = fight();
    const [hero, foe] = enc.actors;
    hero.stats = { ...hero.stats, moveSpeed: 8, range: 0.1 };
    foe.pos = { gx: 0.9, gy: 1.9 };
    foe.cooldownMs = 5000;
    const cells = [cellOf(center)];
    enc.storms.push({
      id: 1, source: foe.id, attackId: enc.nextAttackId++, skillId: 'wizard-meteor-storm',
      cells, nextVolleyMs: 500, volleysLeft: 2, volley: 0, volleyIntervalMs: 500,
      damage: 10, critChancePct: 0, critDamagePct: 100,
    });
    stepFor(enc, 400);
    expect(enc.events.some((event) => event.type === 'emergency-retreat-fx' && event.phase === 'land')).toBe(true);
    while (enc.storms.length) {
      expect(cells).not.toContainEqual(cellOf(hero.pos));
      stepEncounter(enc);
    }
    expect(hero.hp).toBe(hero.stats.maxHp);
    stepFor(enc, 300);
    expect(cells).toContainEqual(cellOf(hero.pos));
  });

  it('dodges a live raid slam while the raid owns its warning clock', () => {
    const progression = createProgression();
    progression.activeParty = ['wizard'];
    const raid = createBossRaid('two-headed-serpent', progression, { seed: 77 });
    const enc = raid.encounter;
    const [hero, boss] = enc.actors;
    boss.cooldownMs = 5000;
    hero.stats = { ...hero.stats, moveSpeed: 0 };
    raid.aoeCooldownMs = STEP_MS;
    startBossRaidFight(raid);
    stepBossRaid(raid);
    expect(raid.activeAoes).toHaveLength(1);
    for (let i = 0; i < 125; i++) stepBossRaid(raid);
    expect(enc.events.some((event) => event.type === 'emergency-retreat-fx' && event.phase === 'land')).toBe(true);
    expect(raid.activeAoes).toHaveLength(0);
    expect(hero.hp).toBe(hero.stats.maxHp);
  });
});
