import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as catalog from './catalog';
import { resolvePose } from '../animation';
import { createClassCombatant, createEncounter, queueManualSkill, STEP_MS, stepEncounter } from '../encounter';
import { CRYPT_ROOM, isFloor } from '../room';
import { deriveStats, WARDEN_TROOP } from '../troops';
import {
  SOUL_BURSTS, SOUL_BURST_ACTION, SOUL_BURST_DURATION, SOUL_BURST_HITS, soulBurstCells,
} from './catalog';
import { soulHealing } from './combat';

const room = {
  ...CRYPT_ROOM, walls: [], bounds: { minGx: -5, maxGx: 5, minGy: -5, maxGy: 5 },
};
const setup = {
  id: 'soul-burst-test', label: '', warden: { pos: { gx: 0.5, gy: 0.5 }, facing: 'se' as const },
  waves: [[{
    id: 'target', kind: 'skeleton' as const, facing: 'sw' as const, pos: { gx: 2.5, gy: 0.5 },
    stats: { damage: 0, def: 0, mdef: 0, maxHp: 10_000, moveSpeed: 0, aggroRange: 0, element: 'neutral' as const },
  }]],
};

function battle(mode: 'auto' | 'manual' = 'manual', level = 30) {
  const stats = deriveStats(WARDEN_TROOP, { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 },
    undefined, undefined, undefined, undefined, level);
  const enc = createEncounter(setup, {
    room, skillMode: mode, heroStats: { ...stats, damage: 100, moveSpeed: 0, range: 0, aggroRange: 0 },
    requireUnlockedSkills: true,
  });
  const [hero, target] = enc.actors;
  if (hero.soulBurst) hero.soulBurst.energy = 100;
  return { enc, hero, target };
}

function through(enc: ReturnType<typeof battle>['enc'], time: number) {
  while (enc.timeMs + 1e-6 < time) stepEncounter(enc, Math.min(STEP_MS, time - enc.timeMs));
}

const hits = (enc: ReturnType<typeof battle>['enc']) =>
  enc.events.flatMap((e) => e.type === 'hit' && e.skillId?.startsWith('soul-burst-') ? [e] : []);

describe.runIf(!catalog.SOUL_BURST_ENABLED)('Soul Burst disabled', () => {
  it.each(['auto', 'manual'] as const)('leaves level 30 troops without a meter or casts in %s mode', (mode) => {
    const { enc, hero } = battle(mode);
    expect(hero.soulBurst).toBeUndefined();
    through(enc, catalog.SOUL_BURST_CHARGE_MS + SOUL_BURST_DURATION);
    expect(queueManualSkill(enc, hero.id, SOUL_BURST_ACTION)).toBe(false);
    expect(hero.soulBurst).toBeUndefined();
    expect(hits(enc)).toHaveLength(0);
  });
});

describe('Soul Burst enabled', () => {
  beforeEach(() => {
    const flag = vi.spyOn(catalog, 'SOUL_BURST_ENABLED', 'get').mockReturnValue(true);
    return () => flag.mockRestore();
  });
  it('uses the saved troop level and resolves six assault hits, four overdrive hits, and one finisher on the simulation clock', () => {
    const locked = battle('manual', 29);
    expect(queueManualSkill(locked.enc, locked.hero.id, SOUL_BURST_ACTION)).toBe(false);
    const { enc, hero } = battle();
    expect(queueManualSkill(enc, hero.id, SOUL_BURST_ACTION)).toBe(true);
    expect(queueManualSkill(enc, hero.id, SOUL_BURST_ACTION)).toBe(false);
    const mp = hero.mp;
    stepEncounter(enc);
    const cast = hero.soulBurst!.cast!;
    expect(cast).toBeDefined();
    expect(hero.soulBurst!.energy).toBe(0);
    expect(hero.mp).toBe(mp);
    expect(hero.soulBurst!.readyAt - cast.startedAt).toBe(60_000);
    expect(resolvePose(hero, cast.startedAt).action).toBe('attack');
    through(enc, cast.startedAt + 1000);
    hero.stats.damage = 300;
    expect(hits(enc)).toHaveLength(0);
    through(enc, cast.startedAt + SOUL_BURST_DURATION + 250);
    expect(hits(enc).map((e) => Math.round(e.t - cast.startedAt))).toEqual(SOUL_BURST_HITS);
    expect(hits(enc).map((e) => e.hpLost)).toEqual([45, 45, 45, 45, 45, 45, 60, 60, 60, 60, 320]);
    expect(hero.pos).toEqual(cast.origin);
    expect(hero.soulBurst!.cast).toBeUndefined();
    expect(resolvePose(hero, enc.timeMs).action).toBe('idle');
  });

  it('tracks current target tiles, clips the three shapes, and cancels a dead caster', () => {
    const { enc, hero, target } = battle('auto');
    stepEncounter(enc);
    const cast = hero.soulBurst!.cast!;
    target.pos.gx = 4.5;
    through(enc, cast.startedAt + 1750);
    expect(hits(enc)).toHaveLength(0);
    target.pos.gx = 2.5;
    through(enc, cast.startedAt + 2100);
    expect(hits(enc)).toHaveLength(1);
    hero.hp = 0;
    hero.state = 'dead';
    through(enc, cast.startedAt + 8000);
    expect(hits(enc)).toHaveLength(1);
    const center = { gx: 0.5, gy: 0.5 };
    expect(soulBurstCells(room, center, SOUL_BURSTS.warden)).toHaveLength(49);
    expect(soulBurstCells(room, center, SOUL_BURSTS.crusader)).toHaveLength(45);
    expect(soulBurstCells(room, center, SOUL_BURSTS.cryomancer)).toHaveLength(41);
    const clipped = { ...room, walls: [{ gx: 5, gy: 5 }] };
    const cells = soulBurstCells(clipped, { gx: 5.5, gy: 5.5 }, SOUL_BURSTS.warden);
    expect(cells).toHaveLength(15);
    expect(cells.every((cell) => isFloor(clipped, cell))).toBe(true);
  });

  it('resolves five simultaneous casters and refreshes matching domains without stacking', () => {
    const { enc, hero, target } = battle('auto');
    for (let i = 0; i < 4; i++) {
      const ally = createClassCombatant({
        id: 'alchemist-' + i, classId: 'alchemist', team: 'hero',
        pos: { gx: 0.5, gy: 0.5 }, facing: 'ne',
      });
      Object.assign(ally.stats, { range: 0, moveSpeed: 0, aggroRange: 0 });
      ally.soulBurst = { classId: 'alchemist', energy: 100, readyAt: 0, queued: false };
      enc.actors.push(ally);
    }
    stepEncounter(enc);
    expect(enc.actors.filter((actor) => actor.soulBurst?.cast)).toHaveLength(5);
    expect(soulHealing(enc, target, 100)).toBe(60);
    const at = hero.soulBurst!.cast!.startedAt;
    through(enc, at + 1600);
    expect(hits(enc)).toHaveLength(5);
    expect(target.soulBurstDot?.size).toBe(1);
    through(enc, at + 7600);
    expect(hits(enc)).toHaveLength(55);
    expect(soulHealing(enc, target, 100)).toBe(100);
  });

  it('charges from nearby combat on the simulation clock and applies one Aegis shield', () => {
    const { enc, hero, target } = battle('auto');
    const sage = createClassCombatant({
      id: 'aegis-sage', classId: 'aegis-sage', team: 'hero',
      pos: { gx: 0.5, gy: 0.5 }, facing: 'ne',
    });
    Object.assign(sage.stats, { range: 0, moveSpeed: 0, aggroRange: 0, magicAttack: 20 });
    sage.soulBurst = { classId: 'aegis-sage', energy: 0, readyAt: 0, queued: false };
    enc.actors.push(sage);
    hero.soulBurst = undefined;
    target.pos.gx = 5.5;
    through(enc, 1000);
    expect(sage.soulBurst.energy).toBe(0);
    target.pos.gx = 2.5;
    through(enc, 11_000);
    expect(sage.soulBurst.energy).toBeCloseTo(50);
    expect(sage.soulBurst.cast).toBeUndefined();
    through(enc, 21_000);
    expect(sage.soulBurst.cast).toBeDefined();
    expect(hero.shield?.amount).toBe(30);
    through(enc, 25_000);
    expect(enc.events.filter((e) => e.type === 'shield' && e.skillId === SOUL_BURST_ACTION)).toHaveLength(2);
    through(enc, 29_000);
    expect(sage.soulBurst.cast).toBeUndefined();
    expect(hero.shield).toBeNull();
  });

  it.each([null, 'field'] as const)('freezes at five stacks only on susceptible targets (%s)', (boss) => {
    const { enc, hero, target } = battle('auto');
    const mage = createClassCombatant({
      id: 'cryomancer', classId: 'cryomancer', team: 'hero', pos: hero.pos, facing: 'nw',
    });
    Object.assign(mage.stats, { range: 0, moveSpeed: 0, aggroRange: 0 });
    mage.soulBurst = { classId: 'cryomancer', energy: 100, readyAt: 0, queued: false };
    enc.actors[0] = mage;
    target.boss = boss;
    stepEncounter(enc);
    const at = mage.soulBurst.cast!.startedAt;
    through(enc, at + 3400);
    expect(target.freezeUntilMs).toBeNull();
    through(enc, at + 3500);
    expect(target.freezeUntilMs).toBe(boss ? null : enc.timeMs + 3000);
    through(enc, at + 7500);
    expect(enc.events.filter((e) => e.type === 'freeze' && e.skillId === SOUL_BURST_ACTION)).toHaveLength(boss ? 0 : 1);
  });

});
