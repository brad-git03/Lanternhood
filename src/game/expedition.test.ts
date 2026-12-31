import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEncounter, resolveEnemyAreaHit, type EncounterOptions, type EncounterSetup } from '../sim/encounter';
import { cryptKillXpReward, LOBBY_SETUP } from '../sim/dungeon';
import { getTroopProgress } from '../sim/progression';
import type { CryptScene } from './CryptScene';
import { Expedition } from './expedition';
import { ProgressionStore } from './save';

async function setup() {
  const store = new ProgressionStore();
  await store.load();
  const listeners: Array<() => void> = [];
  const scene = {
    paused: false,
    encounter: createEncounter(LOBBY_SETUP),
    onChange(listener: () => void) { listeners.push(listener); },
    start(def: EncounterSetup, options: EncounterOptions) {
      this.encounter = createEncounter(def, options);
    },
  };
  const expedition = new Expedition(scene as unknown as CryptScene, store, () => true);
  const resolve = async (winner: 'hero' | 'crypt') => {
    scene.encounter.winner = winner;
    listeners.forEach((listener) => listener());
    await vi.advanceTimersByTimeAsync(0);
  };
  return { expedition, store, resolve, scene, notify: () => listeners.forEach((listener) => listener()) };
}

afterEach(() => vi.useRealTimers());

it('awards the same Crypt kill EXP when a monster has a level advantage', async () => {
  vi.useFakeTimers();
  for (const monsterLevel of [3, 31]) {
    const { expedition, store, scene, notify } = await setup();
    expect(expedition.startLevel(1)).toBe(true);
    const enc = scene.encounter;
    const hero = enc.actors.find((actor) => actor.team === 'hero')!;
    const monster = enc.actors.find((actor) => actor.team === 'crypt')!;
    monster.monsterLevel = monsterLevel;
    resolveEnemyAreaHit(enc, hero, monster, 'level-gap-test', enc.nextAttackId++, 1000);
    expect(monster.state).toBe('dead');
    notify();
    await vi.advanceTimersByTimeAsync(0);
    expect(getTroopProgress(store.state, hero.id).xp).toBe(cryptKillXpReward('skeleton', 1));
  }
});

describe('Crypt run automation', () => {
  it('starts the next floor only after the clear saves and the countdown ends', async () => {
    vi.useFakeTimers();
    const { expedition, resolve, store } = await setup();
    expect(expedition.startLevel(1, 'Normal', 'next')).toBe(true);
    const firstId = expedition.runId;
    await resolve('hero');
    expect(store.state.cryptHighestCleared).toBe(1);
    expect(expedition.autoSeconds).toBe(5);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(expedition.runId).toBe(firstId);
    await vi.advanceTimersByTimeAsync(1);
    expect(expedition).toMatchObject({ level: 2, difficulty: 'Normal', phase: 'fighting' });
    await resolve('crypt');
    expect(expedition).toMatchObject({ runMode: 'manual', autoSeconds: 0, phase: 'defeated' });
  });

  it('replays the floor with a fresh run ID and cancels the next replay on demand', async () => {
    vi.useFakeTimers();
    const { expedition, resolve, store } = await setup();
    expedition.startLevel(1, 'Normal', 'replay');
    const firstId = expedition.runId;
    await resolve('hero');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(expedition.level).toBe(1);
    expect(expedition.runId).not.toBe(firstId);
    await resolve('hero');
    expedition.stopAuto();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(expedition.runCount).toBe(2);
    expect(store.state.claimedRuns).toHaveLength(2);
  });

  it('stops at floor 10 even when the next difficulty unlocks', async () => {
    vi.useFakeTimers();
    const { expedition, resolve, store } = await setup();
    await store.commit((p) => ({ ok: true, state: { ...p, cryptHighestCleared: 9 } }));
    expedition.startLevel(10, 'Normal', 'next');
    await resolve('hero');
    expect(expedition.clear?.unlockedDifficulty).toBe('Hard');
    expect(expedition.autoSeconds).toBe(0);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(expedition.runCount).toBe(1);
    expect(expedition.startLevel(1, 'Hard')).toBe(true);
  });

  it('retries the same clear and loot roll after a failed save with auto stopped', async () => {
    vi.useFakeTimers();
    const { expedition, resolve, store } = await setup();
    await store.commit((p) => ({ ok: true, state: { ...p, cryptHighestCleared: 1 } }));
    expedition.startLevel(2, 'Normal', 'next');
    store.failNextWrites = 1;
    const runId = expedition.runId;
    await resolve('hero');
    const items = expedition.clear?.items;
    expect(expedition.clear?.state).toBe('failed');
    expect(store.state.claimedRuns).not.toContain(runId);
    expect(expedition.canChooseDungeon).toBe(false);
    expedition.retrySave();
    await vi.advanceTimersByTimeAsync(0);
    expect(expedition.clear).toMatchObject({ state: 'saved', items });
    expect(store.state.claimedRuns).toEqual([runId]);
    expect(store.state.materials.cyanCrystal).toBe(1);
    expect(expedition.autoSeconds).toBe(0);
  });

  it('excludes dead heroes from both Crypt kill XP and level-clear bonus XP (including retries)', async () => {
    vi.useFakeTimers();
    const { expedition, resolve, store, scene, notify } = await setup();
    await store.commit((p) => ({
      ok: true,
      state: { ...p, activeParty: ['warden', 'wizard', 'priest'], unlockedTroops: ['warden', 'wizard', 'priest'] },
    }));
    expect(expedition.startLevel(1)).toBe(true);
    const enc = scene.encounter;
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const wizard = enc.actors.find((a) => a.id === 'wizard')!;
    const priest = enc.actors.find((a) => a.id === 'priest')!;
    const monster = enc.actors.find((a) => a.team === 'crypt')!;

    // Wizard dies before the monster kill and stays dead through the clear.
    const expectedKillXp = cryptKillXpReward(monster.monster ?? 'skeleton', 1, monster.boss);
    wizard.hp = 0;
    wizard.state = 'dead';
    resolveEnemyAreaHit(enc, warden, monster, 'dead-xp-test', enc.nextAttackId++, 1000);
    expect(monster.state).toBe('dead');
    notify();
    await vi.advanceTimersByTimeAsync(0);

    expect(getTroopProgress(store.state, warden.id).xp).toBe(expectedKillXp);
    expect(getTroopProgress(store.state, priest.id).xp).toBe(expectedKillXp);
    expect(getTroopProgress(store.state, wizard.id).xp).toBe(0);

    // Clear fails first save, then retries; dead wizard still gets 0 clear bonus XP.
    store.failNextWrites = 1;
    await resolve('hero');
    expect(expedition.clear?.state).toBe('failed');
    expedition.retrySave();
    await vi.advanceTimersByTimeAsync(0);
    expect(expedition.clear?.state).toBe('saved');

    expect(getTroopProgress(store.state, warden.id).xp).toBe(expectedKillXp + 25);
    expect(getTroopProgress(store.state, priest.id).xp).toBe(expectedKillXp + 25);
    expect(getTroopProgress(store.state, wizard.id).xp).toBe(0);
  });
});
