import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProgressionStore } from '../game/save';
import { createProgression } from '../sim/progression';
import { CloudSaveSyncManager, savesSubstantiallyDiffer, summarizeSave } from './cloudSave';

const { upsert } = vi.hoisted(() => ({
  upsert: vi.fn<(row: { user_id: string; save_data: ReturnType<typeof createProgression> }) =>
    Promise<{ error: { message: string } | null }>>(),
}));
vi.mock('./supabaseClient', () => ({
  getSupabaseClient: () => ({ from: () => ({ upsert }) }),
}));

describe('cloudSave helpers', () => {
  it('returns false when local save is not onboarded yet', () => {
    const local = createProgression();
    const cloud = { ...createProgression(), onboarded: true, playerName: 'CloudHero', level: 5 };
    expect(savesSubstantiallyDiffer(local, cloud)).toBe(false);
  });

  it('returns false when onboarded local and cloud saves match', () => {
    const base = { ...createProgression(), onboarded: true, playerName: 'Aldric', playerUid: '123456', marks: 50 };
    const clone = structuredClone(base);
    expect(savesSubstantiallyDiffer(base, clone)).toBe(false);
  });

  it('returns true when onboarded local and cloud saves diverge', () => {
    const local = { ...createProgression(), onboarded: true, playerName: 'Aldric', playerUid: '123456', marks: 50 };
    const cloud = { ...createProgression(), onboarded: true, playerName: 'Aldric', playerUid: '123456', marks: 90 };
    expect(savesSubstantiallyDiffer(local, cloud)).toBe(true);
  });

  it('preserves the local choice for unsynced loot and ignores JSON object key order', () => {
    const local = { ...createProgression(), onboarded: true, items: { first: 1, second: 2 } };
    const cloud = { ...local, items: { second: 2, first: 1 } };
    expect(savesSubstantiallyDiffer(local, cloud)).toBe(false);
    expect(savesSubstantiallyDiffer(local, { ...cloud, items: { ...cloud.items, first: 2 } })).toBe(true);
  });

  it('summarizes save metadata for the conflict dialog', () => {
    const p = {
      ...createProgression(),
      onboarded: true,
      playerName: 'Vesper',
      playerUid: '777888',
      level: 4,
      marks: 120,
      cryptHighestCleared: 3,
    };
    const summary = summarizeSave(p, '2026-12-13T05:00:00.000Z');
    expect(summary).toEqual({
      playerName: 'Vesper',
      playerUid: '777888',
      level: 4,
      marks: 120,
      cryptHighestCleared: 3,
      onboarded: true,
      updatedAt: '2026-12-13T05:00:00.000Z',
    });
  });
});

describe('CloudSaveSyncManager', () => {
  let store: ProgressionStore;
  let sync: CloudSaveSyncManager;

  const bankMarks = (marks: number) => store.commit((p) => ({ ok: true, state: { ...p, marks } }));

  beforeEach(() => {
    vi.useFakeTimers();
    upsert.mockReset().mockResolvedValue({ error: null });
    store = new ProgressionStore();
    sync = new CloudSaveSyncManager();
    sync.start('player-a', store);
  });

  afterEach(() => {
    sync.stop();
    vi.useRealTimers();
  });

  it('commits routine progress locally before uploading and batches continuous activity', async () => {
    await bankMarks(1);
    expect(store.state.marks).toBe(1);
    for (let marks = 2; marks <= 5; marks++) {
      await vi.advanceTimersByTimeAsync(5_000);
      await bankMarks(marks);
    }
    expect(upsert).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(5_000);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0][0].save_data.marks).toBe(5);

    await bankMarks(6);
    await vi.advanceTimersByTimeAsync(25_000);
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(upsert.mock.calls[1][0].save_data.marks).toBe(6);

    await vi.advanceTimersByTimeAsync(25_000);
    expect(upsert).toHaveBeenCalledTimes(2);
  });

  it('uploads successful milestones immediately with the pending batch and skips rejected commits', async () => {
    await bankMarks(1);
    await store.commit((p) => ({
      ok: true,
      state: { ...p, claimedRuns: [...p.claimedRuns, 'crypt-test'] },
    }));
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0][0].save_data).toMatchObject({ marks: 1, claimedRuns: ['crypt-test'] });

    await store.commit(() => ({ ok: false, reason: 'already-claimed' }));
    await vi.advanceTimersByTimeAsync(25_000);
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('flushes Sync Now immediately and waits for newer progress behind an upload', async () => {
    let finishFirst!: (result: { error: null }) => void;
    upsert.mockReturnValueOnce(new Promise((resolve) => { finishFirst = resolve; }));
    await bankMarks(1);
    const first = sync.syncNow();
    expect(upsert).toHaveBeenCalledTimes(1);
    await bankMarks(2);

    upsert.mockResolvedValueOnce({ error: { message: 'Network unavailable' } });
    const second = sync.syncNow();
    expect(upsert).toHaveBeenCalledTimes(1);
    finishFirst({ error: null });
    await expect(first).resolves.toMatchObject({ ok: true });
    await expect(second).resolves.toEqual({ ok: false, error: 'Network unavailable' });
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(upsert.mock.calls[1][0].save_data.marks).toBe(2);

    await vi.advanceTimersByTimeAsync(25_000);
    expect(upsert).toHaveBeenCalledTimes(3);
    expect(upsert.mock.calls[2][0].save_data.marks).toBe(2);
  });

  it('cancels scheduled saves and detaches the previous store on account changes', async () => {
    await bankMarks(10);
    const next = new ProgressionStore();
    sync.start('player-b', next);
    await bankMarks(20);
    await vi.advanceTimersByTimeAsync(25_000);
    expect(upsert).not.toHaveBeenCalled();
    await next.commit((p) => ({ ok: true, state: { ...p, marks: 1 } }));
    await vi.advanceTimersByTimeAsync(25_000);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0][0].user_id).toBe('player-b');
  });
});
