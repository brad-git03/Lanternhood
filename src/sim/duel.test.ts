import { describe, expect, it } from 'vitest';
import {
  createDuelMatch, defaultDuelBuild, DUEL_CLASSES, duelBuildStats, duelDashSkill, duelFrame, duelSkills, duelInput, stepDuelMatch, validateDuelBuild,
  type DuelEntrant,
} from './duel';
import { STEP_MS } from './encounter';

function match() {
  const entrants: [DuelEntrant, DuelEntrant] = [
    { name: 'Ash', build: validateDuelBuild(defaultDuelBuild('warden')) },
    { name: 'Snow', build: validateDuelBuild(defaultDuelBuild('wizard')) },
  ];
  return createDuelMatch({ visibility: 'private', theme: 'frostveil', target: 5, seconds: 150 }, entrants, 7);
}

function step(duel: ReturnType<typeof match>, count: number) {
  for (let n = 0; n < count; n++) stepDuelMatch(duel);
}

describe('live duels', () => {
  it('provides a valid PvP starter loadout for every class and checks the spend limit', () => {
    for (const { id } of DUEL_CLASSES) {
      const starter = defaultDuelBuild(id);
      expect(() => validateDuelBuild(starter), id).not.toThrow();
      expect(duelBuildStats(starter).moveSpeed, id).toBe(2);
    }
    const build = defaultDuelBuild('warden');
    expect(() => validateDuelBuild({ ...build, attributes: { ...build.attributes, str: 30, agi: 30, vit: 1 } })).toThrow(/60/);
    expect(() => validateDuelBuild({ ...build, gear: { weapon: 'not-pvp-gear' } })).toThrow(/catalog/);
  });

  it('accepts separate movement and manual attacks on both sides', () => {
    const duel = match();
    const [a, b] = duel.round.fighters.map(({ actor }) => actor);
    step(duel, 180);
    const old = [a.pos, b.pos];
    duelInput(duel, 0, { type: 'move', vector: { x: 1, y: 1 } });
    duelInput(duel, 1, { type: 'move', vector: { x: -1, y: -1 } });
    step(duel, 30);
    expect(a.pos.gx).toBeGreaterThan(old[0].gx);
    expect(b.pos.gx).toBeLessThan(old[1].gx);
    expect(Math.hypot(a.pos.gx - old[0].gx, a.pos.gy - old[0].gy)).toBeCloseTo(1);
    expect(Math.hypot(b.pos.gx - old[1].gx, b.pos.gy - old[1].gy)).toBeCloseTo(1);
    duelInput(duel, 0, { type: 'move', vector: { x: 0, y: 0 } });
    duelInput(duel, 1, { type: 'move', vector: { x: 0, y: 0 } });
    a.pos = { gx: 14.5, gy: 15.5 };
    b.pos = { gx: 15.15, gy: 15.5 };
    step(duel, 120);
    expect(duel.round.encounter.events.some(({ type }) => type === 'hit' || type === 'skill-cast')).toBe(false);
    duelInput(duel, 0, { type: 'attack' });
    duelInput(duel, 1, { type: 'attack' });
    stepDuelMatch(duel);
    expect(a.attack?.targetId).toBe(b.id);
    expect(b.attack?.targetId).toBe(a.id);
  });

  it('gives both fighters a separate class dash with the normal cooldown', () => {
    const duel = match();
    step(duel, 180);
    const [warden, wizard] = duel.round.fighters.map(({ actor }) => actor);
    const blink = duelDashSkill('wizard')!;
    const slide = duelDashSkill('warden')!;
    expect(duelSkills('wizard').map(({ id }) => id)).not.toContain(blink.id);
    expect(duel.entrants[1].build.skills).toHaveLength(3);

    duelInput(duel, 0, { type: 'dash' });
    duelInput(duel, 1, { type: 'dash', point: { gx: wizard.pos.gx + 2, gy: wizard.pos.gy } });
    stepDuelMatch(duel);
    expect(warden.emergencyRetreat?.profile.id).toBe(slide.id);
    expect(wizard.emergencyRetreat?.profile.id).toBe(blink.id);
    expect(wizard.emergencyRetreat?.to.gx).toBeGreaterThan(wizard.pos.gx);
    step(duel, 40);
    expect(wizard.skillStates?.find(({ skillId }) => skillId === blink.id)?.remainingMs).toBeGreaterThan(0);
    duelInput(duel, 1, { type: 'dash' });
    stepDuelMatch(duel);
    expect(wizard.emergencyRetreat).toBeUndefined();
  });

  it('casts the guest’s manually equipped Firebolt and serializes frames', () => {
    const duel = match();
    step(duel, 180);
    const [a, b] = duel.round.fighters.map(({ actor }) => actor);
    a.pos = { gx: 14.5, gy: 15.5 };
    b.pos = { gx: 16, gy: 15.5 };
    const slot = duel.entrants[1].build.skills.indexOf('wizard-firebolt');
    expect(slot).toBeGreaterThanOrEqual(0);
    duelInput(duel, 1, { type: 'skill', slot });
    step(duel, 65);
    const events = duel.round.encounter.events;
    expect(events.some((event) => event.type === 'hit' && event.attacker === b.id && event.skillId === 'wizard-firebolt')).toBe(true);
    expect(b.mp).toBeLessThan(b.stats.maxMp!);
    expect(() => JSON.stringify(duelFrame(duel, null, events))).not.toThrow();
  });

  it('lets a manually aimed projectile miss the opponent', () => {
    const duel = match();
    step(duel, 180);
    const [a, b] = duel.round.fighters.map(({ actor }) => actor);
    a.pos = { gx: 14.5, gy: 15.5 };
    b.pos = { gx: 16, gy: 15.5 };
    const slot = duel.entrants[1].build.skills.indexOf('wizard-firebolt');
    duelInput(duel, 1, { type: 'skill', slot, point: { gx: 16, gy: 12 } });
    step(duel, 120);
    const events = duel.round.encounter.events;
    expect(events.some((event) => event.type === 'cast-release' && event.skillId === 'wizard-firebolt')).toBe(true);
    expect(events.some((event) => event.type === 'hit' && event.attacker === b.id)).toBe(false);
    expect(a.hp).toBe(a.stats.maxHp);
  });

  it('resets both fighters between kills, enters sudden death and ends on the next kill', () => {
    const duel = match();
    step(duel, 180);
    const [a, b] = duel.round.fighters.map(({ actor }) => actor);
    a.hp = 1;
    a.mp = 0;
    b.hp = 0;
    stepDuelMatch(duel);
    expect(duel.score).toEqual([1, 0]);
    expect(duel.roundNumber).toBe(1);
    expect(duel.countdownMs).toBe(3000);
    step(duel, 180);
    expect(duel.roundNumber).toBe(2);
    for (const { actor } of duel.round.fighters) {
      expect(actor.hp).toBe(actor.stats.maxHp);
      expect(actor.mp).toBe(actor.stats.maxMp);
      expect(actor.cooldownMs).toBe(0);
    }
    duel.score = [2, 2];
    duel.countdownMs = 0;
    duel.remainingMs = STEP_MS;
    stepDuelMatch(duel);
    expect(duel.suddenDeath).toBe(true);
    duel.round.fighters[0].actor.hp = 0;
    stepDuelMatch(duel);
    expect(duel.result).toEqual({ winner: 1, reason: 'sudden-death' });
  });

  it('ends immediately at the kill target or awards the lead at timeout', () => {
    const capped = match();
    capped.countdownMs = 0;
    capped.score = [4, 0];
    capped.round.fighters[1].actor.hp = 0;
    stepDuelMatch(capped);
    expect(capped.result).toEqual({ winner: 0, reason: 'kills' });
    const timed = match();
    timed.countdownMs = 0;
    timed.score = [1, 2];
    timed.remainingMs = STEP_MS;
    stepDuelMatch(timed);
    expect(timed.result).toEqual({ winner: 1, reason: 'time' });
  });
});
