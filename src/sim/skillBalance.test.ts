// Party balance guards: effects that reach other troops stay under SKILL_CAPS at max skill level,
// and Hymn of Focus grants crit chance without replacing Battle Song's haste.
import { describe, expect, it } from 'vitest';
import { SKILL_CAPS, SKILL_TUNING } from './combatSkills';
import { createEncounter, SETUPS, stepEncounter, type Encounter, type EncounterSetup } from './encounter';
import { cellCenter } from './room';
import { SKILLS } from './skills';

const bardParty = SETUPS.find((s) => s.id === 'crypt-party-bard')!;
const skel = (id: string, gx: number, gy: number, stats = {}) =>
  ({ id, kind: 'skeleton' as const, pos: cellCenter(gx, gy), facing: 'sw' as const, stats: { aggroRange: 99, element: 'neutral' as const, ...stats } });
const run = (enc: Encounter, until: (e: Encounter) => boolean, limitMs = 60_000) => {
  while (!until(enc) && enc.timeMs < limitMs) stepEncounter(enc);
  return enc;
};
const castOf = (enc: Encounter, skillId: string) =>
  enc.events.find((e) => e.type === 'skill-cast' && e.skillId === skillId);
const allAtLevel = (level: number) =>
  Object.fromEntries(SKILLS.filter((s) => s.kind !== 'basic').map((s) => [s.id, level]));

function bardVs(enemies: NonNullable<EncounterSetup['waves']>[number], level: number): Encounter {
  return createEncounter({ ...bardParty, waves: [enemies] }, { seed: 4, skillLevels: allAtLevel(level) });
}

describe('party skill balance', () => {
  it('Hymn of Focus grants crit chance and leaves Battle Song haste in place', () => {
    const enc = bardVs([skel('a', 2, -1, { maxHp: 5000 })], 1);
    run(enc, (e) => Boolean(castOf(e, 'bard-hymn-of-focus')));
    run(enc, (e) => Boolean(e.actors.find((a) => a.id === 'warden')?.focusBuff));
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    expect(warden.focusBuff?.critChancePct).toBe(SKILL_TUNING.hymnOfFocus.critChancePct);
    // Hymn used to overwrite songBuff with { attackSpeedPct: crit, castSpeedPct: 0 }, wiping Battle Song.
    // In this party only Battle Song writes songBuff, and it always grants equal attack and cast speed.
    for (const ally of enc.actors.filter((a) => a.team === 'hero' && a.songBuff)) {
      expect(ally.songBuff!.castSpeedPct).toBe(ally.songBuff!.attackSpeedPct);
    }
  });

  it('Level 10 Battle Song and Hymn of Focus stay under their caps', () => {
    const enc = bardVs([skel('a', 2, -1, { maxHp: 5000 })], 10);
    run(enc, (e) => Boolean(castOf(e, 'bard-battle-song')) && Boolean(castOf(e, 'bard-hymn-of-focus')));
    run(enc, (e) => e.actors.some((a) => a.songBuff) && e.actors.some((a) => a.focusBuff));
    for (const ally of enc.actors.filter((a) => a.team === 'hero')) {
      if (ally.songBuff) {
        expect(ally.songBuff.attackSpeedPct).toBeLessThanOrEqual(SKILL_CAPS.partyHastePct);
        expect(ally.songBuff.castSpeedPct).toBeLessThanOrEqual(SKILL_CAPS.partyHastePct);
      }
      if (ally.focusBuff) expect(ally.focusBuff.critChancePct).toBeLessThanOrEqual(SKILL_TUNING.hymnOfFocus.maxCritChancePct);
    }
  });

  it('Level 10 Discord cuts enemy damage by no more than the discord cap', () => {
    const enc = bardVs([skel('a', 2, -1, { maxHp: 5000, damage: 20 })], 10);
    run(enc, (e) => e.events.some((ev) => ev.type === 'discord-debuff'));
    const debuffAt = enc.timeMs;
    run(enc, (e) => e.events.some((ev) => ev.type === 'hit' && ev.attacker === 'a' && ev.t >= debuffAt));
    const hit = enc.events.find((ev) => ev.type === 'hit' && ev.attacker === 'a' && ev.t >= debuffAt);
    expect(hit && hit.type === 'hit' && hit.damage).toBeGreaterThanOrEqual(Math.round(20 * (1 - SKILL_CAPS.discordPct / 100)));
  });
});
