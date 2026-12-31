import { describe, expect, it } from 'vitest';
import { createDummyArena, createDummyTest, defaultDummyLineup, stepDummyTest } from './dummyTest';
import { createProgression, equipItem, setActiveSkillSlot, type Progression } from './progression';

const arena = createDummyArena(42);

describe('Dummy Test', () => {
  it('defaults to the active party order and validates available slots, including repeated hires', () => {
    const save = { ...createProgression(), activeParty: ['archer', 'warden', 'archer'], hiredTroops: { archer: 2 } };
    const lineup = defaultDummyLineup(save);
    expect(lineup).toEqual(['archer:1', 'warden:1', 'archer:2']);
    expect([...createDummyTest(save, arena, lineup, null)!.characters.keys()]).toEqual(['archer', 'warden', 'archer-2']);
    expect(createDummyTest(save, arena, ['archer:1', 'archer:1'], null)).toBeUndefined();
    expect(createDummyTest(save, arena, ['archer:3'], null)).toBeUndefined();
    expect(createDummyTest(save, arena, [], null)).toBeUndefined();
    expect(defaultDummyLineup(createProgression())).toHaveLength(5);
  });

  it('measures full overkill and critical damage and freezes at the requested simulation time', () => {
    const save = createProgression();
    const test = createDummyTest(save, arena, ['warden:1'], 30_000)!;
    const [warden, target] = test.encounter.actors;
    warden.stats = { ...warden.stats, damage: 500, critChancePct: 100, critDamagePct: 200 };
    const before = structuredClone(save);
    while (test.running) stepDummyTest(test);
    const log = test.characters.get('warden')!;
    expect(test.elapsedMs).toBe(30_000);
    expect(test.damage).toBeGreaterThan(1_000);
    expect(log.damage).toBe(1_000 * log.hits);
    expect(log.crits).toBe(log.hits);
    expect(log.skills.get('basic')?.damage).toBe(log.damage);
    expect(target.hp).toBe(target.stats.maxHp);
    expect(target.state).toBe('idle');
    expect(target.attacksStarted).toBe(0);
    expect(test.encounter.winner).toBeNull();
    const damage = test.damage;
    stepDummyTest(test);
    expect(test.damage).toBe(damage);
    expect(test.elapsedMs).toBe(30_000);
    expect(save).toEqual(before);
  });

  it('uses equipped gear, enchants, skill levels and already-active buffs from the save', () => {
    const base = createProgression();
    const equipped = equipItem(base, 'warden', 'weapon', 'watchmans-shortsword');
    if (!equipped.ok) throw new Error(equipped.reason);
    const save: Progression = {
      ...equipped.state,
      activeElixir: 'potion-fury-elixir',
      weaponEnchants: { 'watchmans-shortsword': [{ id: 'blazing', rarity: 'rare' }, null] },
      skillLevels: { 'warden-sword-swing': 3 },
    };
    const [warden] = createDummyTest(save, arena, ['warden:1'], null)!.encounter.actors;
    const [withoutElixir] = createDummyTest({ ...save, activeElixir: null }, arena, ['warden:1'], null)!.encounter.actors;
    expect(warden.equippedWeaponId).toBe('watchmans-shortsword');
    expect(warden.stats.weaponAffixes?.[0]?.id).toBe('blazing');
    expect(warden.stats.damage).toBeGreaterThan(withoutElixir.stats.damage);
    expect(warden.skillPower['warden-sword-swing']).toBe(1.3);
    expect(save.activeElixir).toBe('potion-fury-elixir');
  });

  it.each([
    ['warden', 'warden-tempered-strike'],
    ['warden', 'warden-oathblade-flurry'],
    ['wizard', 'wizard-storm-rain'],
    ['archer', 'archer-horizon-piercer'],
    ['merchant', 'merchant-runaway-fortune'],
  ])('auto-casts %s hotkey %s against a single dummy', (troop, skill) => {
    const base = createProgression();
    const save = { ...base, hiredTroops: { archer: 1 }, skillLevels: { [skill]: 1 } };
    const equipped = setActiveSkillSlot(save, troop, 0, skill);
    if (!equipped.ok) throw new Error(equipped.reason);
    for (const [loadout, expected] of [[equipped.state, true], [save, false]] as const) {
      const test = createDummyTest(loadout, arena, [`${troop}:1`], 30_000)!;
      while (test.running) stepDummyTest(test);
      expect((test.characters.get(troop)?.skills.get(skill)?.damage ?? 0) > 0).toBe(expected);
    }
  });

  it('credits damage over time to the source skill without adding a direct hit', () => {
    const test = createDummyTest(createProgression(), arena, ['ninja:1'], null)!;
    const [ninja, target] = test.encounter.actors;
    target.stats.element = 'neutral';
    target.bleed = { source: ninja.id, skillId: 'ninja-shadow-star', damage: 300, nextTickMs: 1, untilMs: 100 };
    stepDummyTest(test);
    expect(test.characters.get(ninja.id)?.skills.get('ninja-shadow-star')).toEqual({ damage: 300, hits: 0, crits: 0 });
    expect(test.damage).toBe(300);
    expect(test.running).toBe(true);
    expect(target.hp).toBe(target.stats.maxHp);
  });
});
