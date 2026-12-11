// Hotkey changes made while a long-lived fight is running (wild maps, the dummy test) reach the live party.
import { describe, expect, it } from 'vitest';
import { createDummyArena, createDummyTest, stepDummyTest } from './dummyTest';
import { syncSkillLoadout } from './encounter';
import { createProgression, equippedActiveSkillsMap, setActiveSkillSlot, type Progression } from './progression';
import { SKILLS } from './skills';

function withHotkeys(p: Progression, troop: string, ids: (string | null)[]): Progression {
  let next = p;
  ids.forEach((id, i) => {
    const r = setActiveSkillSlot(next, troop, i, id);
    if (!r.ok) throw new Error(r.reason);
    next = r.state;
  });
  return next;
}

const casts = (events: readonly { type: string }[], skillId: string, from = 0) =>
  events.slice(from).filter((e) => e.type === 'skill-cast' && (e as { skillId?: string }).skillId === skillId).length;

describe('live skill loadout sync', () => {
  const base: Progression = {
    ...createProgression(),
    skillLevels: Object.fromEntries(SKILLS.map((s) => [s.id, 1])),
    activeParty: ['wizard'],
  };

  it('swaps a running dummy test to the new hotkeys and keeps kept cooldowns', () => {
    const before = withHotkeys(base, 'wizard', ['wizard-meteor-storm', 'wizard-firebolt', null]);
    const test = createDummyTest(before, createDummyArena(1), ['wizard:1'], 60_000)!;
    const wizard = test.encounter.actors.find((a) => a.id === 'wizard')!;
    for (let i = 0; i < 600; i++) stepDummyTest(test);
    expect(casts(test.encounter.events, 'wizard-firebolt')).toBeGreaterThan(0);
    const fireboltCd = wizard.skillStates!.find((s) => s.skillId === 'wizard-firebolt')!.remainingMs;

    const after = withHotkeys(before, 'wizard', ['wizard-ignite', 'wizard-firebolt', null]);
    syncSkillLoadout(test.encounter, after.skillLevels, equippedActiveSkillsMap(after));
    const ids = wizard.skillStates!.map((s) => s.skillId);
    expect(ids).toContain('wizard-ignite');
    expect(ids).not.toContain('wizard-meteor-storm');
    expect(wizard.skillStates!.find((s) => s.skillId === 'wizard-firebolt')!.remainingMs).toBe(fireboltCd);

    const mark = test.encounter.events.length;
    for (let i = 0; i < 1800; i++) stepDummyTest(test);
    expect(casts(test.encounter.events, 'wizard-ignite', mark)).toBeGreaterThan(0);
    expect(casts(test.encounter.events, 'wizard-meteor-storm', mark)).toBe(0);
  });

  it('drops queued manual casts for skills that were unequipped', () => {
    const before = withHotkeys(base, 'wizard', ['wizard-meteor-storm', null, null]);
    const test = createDummyTest(before, createDummyArena(1), ['wizard:1'], 60_000)!;
    test.encounter.queuedSkills.push({ actorId: 'wizard', skillId: 'wizard-meteor-storm' });
    const after = withHotkeys(before, 'wizard', ['wizard-ignite', null, null]);
    syncSkillLoadout(test.encounter, after.skillLevels, equippedActiveSkillsMap(after));
    expect(test.encounter.queuedSkills).toEqual([]);
  });

  it('never uses Rogue Sonic Slash in dummy test when removed from active hotkeys', () => {
    const withSonic = withHotkeys({ ...base, activeParty: ['rogue'] }, 'rogue', ['rogue-backstab', 'rogue-sonic-slash', null]);
    const withoutSonic = withHotkeys(withSonic, 'rogue', ['rogue-backstab', 'rogue-venom-coating', null]);
    const test = createDummyTest(withoutSonic, createDummyArena(1), ['rogue:1'], 60_000)!;
    const rogue = test.encounter.actors.find((a) => a.id === 'rogue')!;
    expect(rogue.skillStates!.map((s) => s.skillId)).not.toContain('rogue-sonic-slash');
    for (let i = 0; i < 600; i++) stepDummyTest(test);
    expect(casts(test.encounter.events, 'rogue-sonic-slash')).toBe(0);
    expect(test.encounter.events.some((e) => e.type === 'ultimate-fx' && (e as { skillId?: string }).skillId === 'rogue-sonic-slash')).toBe(false);
  });
});

describe('active party persistence', () => {
  it('trims legacy active parties larger than MAX_ACTIVE_PARTY to the first 5 troops on reload', async () => {
    const { normalizeProgression } = await import('./progression');
    const { MAX_ACTIVE_PARTY } = await import('./shop');
    const p = createProgression();
    const party = ['warden', 'wizard', 'priest', 'bard', 'merchant', 'aegis-sage', 'archer'];
    const saved = JSON.parse(JSON.stringify({ ...p, hiredTroops: { 'aegis-sage': 1, archer: 1 }, activeParty: party }));
    const reloaded = normalizeProgression(saved);
    expect(reloaded.activeParty).toHaveLength(MAX_ACTIVE_PARTY);
    expect(reloaded.activeParty).toEqual(party.slice(0, MAX_ACTIVE_PARTY));
  });
});
