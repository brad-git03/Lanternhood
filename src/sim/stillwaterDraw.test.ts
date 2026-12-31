import { describe, expect, it } from 'vitest';
import { createSkillDemo, queueManualSkill, stepEncounter } from './encounter';
import { createProgression, normalizeProgression } from './progression';
import { CRYPT_ROOM } from './room';
import { LEGACY_YOUMUUS_STRIKE, SAMURAI_REWORK, STILLWATER_DRAW } from './samuraiSkills';

const room = { ...CRYPT_ROOM, walls: [] };
const iaido = 'samurai-crimson-iaido';

function prepare() {
  const { encounter: enc, play } = createSkillDemo('samurai', iaido, room);
  const [samurai, target] = enc.actors;
  Object.assign(samurai.stats, { damage: 100, hit: 1000, critChancePct: 0, moveSpeed: 0 });
  Object.assign(target.stats, { element: 'neutral', def: 0, flee: 0 });
  const advance = (until: number) => { while (enc.timeMs + 1e-6 < until) stepEncounter(enc); };
  return { enc, play, samurai, advance };
}

describe('Stillwater Draw', () => {
  it.each([false, true])('uses the correct charge and total damage with Stillwater active: %s', (enhanced) => {
    const { enc, play, samurai, advance } = prepare();
    if (enhanced) samurai.stillwaterDraw = { untilMs: SAMURAI_REWORK.stillwaterDurationMs, power: 1 };
    play();
    expect(samurai.attack?.iaido?.chargeMs).toBe(enhanced ? 800 : 2000);
    expect(samurai.stillwaterDraw).toBeFalsy();
    advance(3000);
    const hits = enc.events.filter((event) => event.type === 'hit').filter((event) => event.skillId === iaido);
    expect(new Set(hits.map((event) => event.t)).size).toBe(5);
    expect(hits.reduce((total, event) => total + event.damage, 0)).toBe(enhanced ? 260 : 220);
    expect(enc.events.find((event) => event.type === 'iaido-slashes')).toMatchObject(
      enhanced ? { stillwater: true } : { type: 'iaido-slashes' },
    );
  });

  it('activates without a target and expires unused', () => {
    const { encounter: enc } = createSkillDemo('samurai', STILLWATER_DRAW, room);
    const [samurai] = enc.actors;
    samurai.cooldownMs = 0;
    expect(enc.actors).toHaveLength(1);
    expect(queueManualSkill(enc, samurai.id, STILLWATER_DRAW)).toBe(true);
    while (enc.timeMs < 1000) stepEncounter(enc);
    const cast = enc.events.find((event) => event.type === 'stillwater-draw-cast')!;
    expect(cast.untilMs - cast.t).toBeCloseTo(SAMURAI_REWORK.stillwaterDurationMs);
    while (enc.timeMs < cast.untilMs + 20) stepEncounter(enc);
    expect(samurai.stillwaterDraw).toBeNull();
  });

  it('migrates the former skill rank and active slot', () => {
    const save = createProgression();
    save.skillLevels = { [LEGACY_YOUMUUS_STRIKE]: 3 };
    save.troopProgress.samurai.activeSkillSlots = [LEGACY_YOUMUUS_STRIKE, null, null];
    const migrated = normalizeProgression(save);
    expect(migrated.skillLevels).toEqual({ [STILLWATER_DRAW]: 3 });
    expect(migrated.troopProgress.samurai.activeSkillSlots).toEqual([STILLWATER_DRAW, null, null]);
  });
});
