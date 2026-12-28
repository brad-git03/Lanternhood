import { describe, expect, it } from 'vitest';
import { ABSOLUTE_ZERO, absoluteZeroFootprint } from './absoluteZero';
import { resolvePose } from './animation';
import { createBossRaid, startBossRaidFight, stepBossRaid } from './bossRaid';
import { STEP_MS } from './encounter';
import { createProgression } from './progression';
import { cellCenter, cellOf } from './room';

function raidFixture() {
  const progression = createProgression();
  progression.activeParty = ['warden', 'wizard', 'priest'];
  const raid = createBossRaid('skarr', progression, { seed: 77 });
  const enc = raid.encounter;
  raid.room.walls = [];
  const boss = enc.actors.find((actor) => actor.monster === 'skarr')!;
  const warden = enc.actors.find((actor) => actor.id === 'warden')!;
  const wizard = enc.actors.find((actor) => actor.id === 'wizard')!;
  const priest = enc.actors.find((actor) => actor.id === 'priest')!;
  for (const actor of enc.actors) {
    actor.cooldownMs = 20_000;
    actor.stats = { ...actor.stats, maxHp: 2000, moveSpeed: 0, mdef: 0, element: 'neutral' };
    actor.hp = 2000;
    actor.pos = cellCenter(15, 15);
    for (const skill of actor.skillStates ?? []) skill.remainingMs = 20_000;
  }
  warden.pos = cellCenter(20, 15);
  wizard.pos = cellCenter(19, 20);
  priest.pos = cellCenter(17, 15);
  expect(raid.aoeCooldownMs).toBe(26_000);
  raid.aoeCooldownMs = STEP_MS;
  startBossRaidFight(raid);
  const advance = (steps: number) => {
    for (let i = 0; i < steps; i++) stepBossRaid(raid);
  };
  return { raid, enc, boss, warden, wizard, priest, advance };
}

describe('Absolute Zero', () => {
  it('locks 57 tiles, lands a single Water hit, and thaws exactly three seconds later', () => {
    const { raid, enc, boss, warden, wizard, priest, advance } = raidFixture();
    const initialPosition = { ...boss.pos };
    warden.stunResistUntilMs = 15_000;
    advance(1);
    expect(raid.aoeCooldownMs).toBe(26_000);
    const mark = enc.events.find((event) => event.type === 'absolute-zero-windup')!;
    expect(mark.cells).toHaveLength(57);
    expect(mark.cells).toContainEqual({ gx: 10, gy: 10 });
    expect(mark.cells).not.toContainEqual({ gx: 19, gy: 20 });
    expect(resolvePose(boss)).toMatchObject({ kharokCast: true, index: 0 });
    const castImpact = (boss.anim.clips as Record<string, { impactIndex?: number } | undefined>).cast?.impactIndex ?? 3;
    advance(179);
    expect(boss.pos).toEqual(initialPosition);
    expect(resolvePose(boss)).toMatchObject({ kharokCast: true, index: castImpact - 1 });
    expect(enc.events.find((event) => event.type === 'absolute-zero-impact')).toBeUndefined();
    priest.pos = cellCenter(18, 14);
    advance(1);
    const impact = enc.events.find((event) => event.type === 'absolute-zero-impact')!;
    expect(impact.t - mark.t).toBeCloseTo(3000);
    expect(impact.cells).toEqual(mark.cells);
    expect(resolvePose(boss)).toMatchObject({ kharokCast: true, index: castImpact });
    expect(enc.events.filter((event) => event.type === 'hit' && event.skillId === ABSOLUTE_ZERO.id))
      .toEqual([expect.objectContaining({ target: warden.id, damage: 480, hpLost: 480, element: 'water' })]);
    expect(wizard.hp).toBe(2000);
    expect(priest.hp).toBe(2000);
    expect(warden.freezeUntilMs).toBeCloseTo(impact.t + 3000);
    expect(boss.kharokCastReadyAt).toBeGreaterThanOrEqual(impact.t + 3000);
    advance(179);
    expect(warden.freezeUntilMs).toBeGreaterThan(enc.timeMs);
    advance(1);
    expect(warden.freezeUntilMs).toBeNull();
    expect(enc.events.filter((event) => event.type === 'absolute-zero-thaw'))
      .toEqual([expect.objectContaining({ t: expect.closeTo(impact.t + 3000), target: warden.id })]);
  });

  it('shortens the cooldown in phase two, uses enraged ATK and respects Arcane Barrier', () => {
    const { raid, enc, boss, warden, priest, advance } = raidFixture();
    boss.hp = 950;
    raid.aoeCooldownMs += 4000;
    enc.arcaneBarriers = { hero: {
      source: priest.id, center: priest.pos, startedAt: 0, protectsAt: 125, endsAt: 5000,
      facing: 'se', bossReduction: 0.5,
    } };
    advance(1);
    expect(raid.bossPhase).toBe(2);
    expect(raid.aoeCooldownMs).toBe(22_000);
    expect(boss.stats.damage).toBe(368);
    advance(180);
    expect(warden.hp).toBe(1448);
    expect(priest.hp).toBe(1724);
    expect(priest.freezeUntilMs).toBeFalsy();
  });

  it('allows an automatic reposition during channeling and cancels the impact if Skarr dies', () => {
    const { enc, warden, advance } = raidFixture();
    const retreat = warden.skillStates!.find((skill) => skill.skillId === 'warden-iron-backslide')!;
    retreat.remainingMs = 0;
    advance(1);
    const mark = enc.events.find((event) => event.type === 'absolute-zero-windup')!;
    advance(60);
    const land = enc.events.filter((event) => event.type === 'emergency-retreat-fx')
      .find((event) => event.actor === warden.id && event.phase === 'land')!;
    expect(land.t).toBeLessThan(mark.t + 3000);
    expect(mark.cells).not.toContainEqual(cellOf(land.at));
    advance(120);
    expect(warden.hp).toBe(2000);
    expect(warden.freezeUntilMs).toBeFalsy();

    const cancelled = raidFixture();
    cancelled.advance(1);
    cancelled.boss.hp = 0;
    cancelled.boss.state = 'dead';
    cancelled.advance(180);
    expect(cancelled.enc.events.some((event) => event.type === 'absolute-zero-impact')).toBe(false);
  });

  it('excludes walls and tiles outside the room', () => {
    const { raid } = raidFixture();
    const center = { gx: raid.room.bounds.minGx, gy: raid.room.bounds.minGy };
    const wall = { gx: center.gx + 1, gy: center.gy };
    raid.room.walls = [wall];
    const cells = absoluteZeroFootprint(raid.room, center);
    expect(cells).toContainEqual(center);
    expect(cells).not.toContainEqual(wall);
    expect(cells.every((cell) => cell.gx >= center.gx && cell.gy >= center.gy)).toBe(true);
  });
});
