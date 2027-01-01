// Hotkey changes made while a long-lived fight is running (wild maps, the dummy test) reach the live party.
import { describe, expect, it } from 'vitest';
import { createDummyArena, createDummyTest, stepDummyTest } from './dummyTest';
import { queueManualSkill, syncSkillLoadout } from './encounter';
import { generateFields } from './fields';
import { createFieldsEncounter, stepFieldsEncounter } from './fieldsEncounter';
import { createProgression, equippedActiveSkillsMap, setActiveSkillSlot, type Progression } from './progression';
import { SKILLS } from './skills';
import { generateSteppe } from './steppe';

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

  it.each([
    ['Emberstead Fields', generateFields],
    ['Sunscar Steppe', generateSteppe],
  ] as const)('preserves a cast cooldown across repeated hotkey swaps in %s', (_, generateMap) => {
    const firebolt = 'wizard-firebolt';
    const ignite = 'wizard-ignite';
    const before = withHotkeys(base, 'wizard', [firebolt, null, null]);
    const replacement = withHotkeys(before, 'wizard', [ignite, null, null]);
    const moved = withHotkeys(before, 'wizard', [null, null, firebolt]);
    const field = createFieldsEncounter(before, generateMap(42), 42);
    const enc = field.encounter;
    const wizard = enc.actors.find((actor) => actor.id === 'wizard')!;
    const target = enc.actors.find((actor) => actor.team === 'crypt' && !actor.boss && !actor.awaitingProvocation)!;
    enc.actors = [wizard, target];
    enc.room = { ...enc.room, walls: [] };
    wizard.pos = { gx: 20.5, gy: 20.5 };
    target.pos = { gx: 22.5, gy: 20.5 };
    target.hp = 1_000;
    target.stats.moveSpeed = 0;
    target.cooldownMs = 60_000;
    enc.skillMode = 'manual';

    const apply = (p: Progression) => syncSkillLoadout(enc, p.skillLevels, equippedActiveSkillsMap(p));
    const state = (id: string) => wizard.skillStates?.find(({ skillId }) => skillId === id);
    expect(queueManualSkill(enc, wizard.id, firebolt)).toBe(true);
    stepFieldsEncounter(field);
    expect(casts(enc.events, firebolt)).toBe(1);
    const cooldown = state(firebolt)!.remainingMs;
    const castAt = enc.timeMs;

    expect(apply(replacement)).toBe(true);
    expect(state(firebolt)).toBeUndefined();
    expect(state(ignite)?.remainingMs).toBe(0);
    expect(queueManualSkill(enc, wizard.id, ignite)).toBe(true);
    expect(queueManualSkill(enc, wizard.id, firebolt)).toBe(false);
    for (let i = 0; i < 60; i++) stepFieldsEncounter(field);

    for (let i = 0; i < 3; i++) {
      apply(moved);
      expect(state(firebolt)?.remainingMs).toBeCloseTo(cooldown - (enc.timeMs - castAt));
      expect(queueManualSkill(enc, wizard.id, firebolt)).toBe(false);
      apply(replacement);
    }

    apply(moved);
    enc.skillMode = 'auto';
    for (let i = 0; i < 30; i++) stepFieldsEncounter(field);
    expect(casts(enc.events, firebolt)).toBe(1);

    enc.skillMode = 'manual';
    apply(replacement);
    while (enc.timeMs <= castAt + cooldown) stepFieldsEncounter(field);
    apply(moved);
    expect(state(firebolt)?.remainingMs).toBe(0);
    expect(queueManualSkill(enc, wizard.id, firebolt)).toBe(true);
  });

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

    test.encounter.skillMode = 'manual';
    wizard.mp = wizard.stats.maxMp ?? 0;
    expect(queueManualSkill(test.encounter, wizard.id, 'wizard-ignite')).toBe(true);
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
    const withSonic = withHotkeys({ ...base, activeParty: ['rogue'] }, 'rogue', ['rogue-backstab', 'rogue-thousand-cuts', null]);
    const withoutSonic = withHotkeys(withSonic, 'rogue', ['rogue-backstab', 'rogue-venom-coating', null]);
    const test = createDummyTest(withoutSonic, createDummyArena(1), ['rogue:1'], 60_000)!;
    const rogue = test.encounter.actors.find((a) => a.id === 'rogue')!;
    expect(rogue.skillStates!.map((s) => s.skillId)).not.toContain('rogue-thousand-cuts');
    for (let i = 0; i < 600; i++) stepDummyTest(test);
    expect(casts(test.encounter.events, 'rogue-thousand-cuts')).toBe(0);
    expect(test.encounter.events.some((e) => e.type === 'ultimate-fx' && (e as { skillId?: string }).skillId === 'rogue-thousand-cuts')).toBe(false);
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
