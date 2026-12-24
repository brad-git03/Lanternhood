import { describe, expect, it, vi } from 'vitest';
import { createProgression } from '../sim/progression';
import {
  formatGlobalResetNotice,
  getAccountResetAck,
  getLocalWipeEpoch,
  reconcileAccountReset,
  reconcileGlobalWipe,
  type ResetStorage,
} from './progressReset';

function makeMemoryStorage(initial: Record<string, string> = {}): ResetStorage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('progressReset', () => {
  it('silently adopts server wipe epoch for brand-new players with no local progress or session', async () => {
    const storage = makeMemoryStorage();
    const reset = vi.fn(async () => {});
    const signOutLocal = vi.fn(async () => {});
    const store = { state: createProgression(), reset };

    const result = await reconcileGlobalWipe(
      store,
      { wipeEpoch: 3, lastResetLabel: 'Beta Test Wipe', lastResetAt: '2026-12-24T00:00:00Z' },
      { hadSession: false, signOutLocal, storage },
    );

    expect(result).toEqual({ wiped: false, notice: null });
    expect(reset).not.toHaveBeenCalled();
    expect(signOutLocal).not.toHaveBeenCalled();
    expect(getLocalWipeEpoch(storage)).toBe(3);
  });

  it('wipes local IndexedDB save, signs out dead session, and returns a labeled notice when server epoch advances', async () => {
    const storage = makeMemoryStorage({ 'last-lantern.wipeEpoch': '1' });
    const reset = vi.fn(async () => {});
    const signOutLocal = vi.fn(async () => {});
    const store = { state: { ...createProgression(), onboarded: true, level: 12 }, reset };

    const result = await reconcileGlobalWipe(
      store,
      { wipeEpoch: 2, lastResetLabel: 'Beta Test Wipe', lastResetAt: '2026-12-24T12:00:00Z' },
      { hadSession: true, signOutLocal, storage },
    );

    expect(result.wiped).toBe(true);
    expect(result.notice).toBe(formatGlobalResetNotice('Beta Test Wipe'));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(signOutLocal).toHaveBeenCalledTimes(1);
    expect(getLocalWipeEpoch(storage)).toBe(2);
  });

  it('does nothing when local wipe epoch already matches server epoch', async () => {
    const storage = makeMemoryStorage({ 'last-lantern.wipeEpoch': '2' });
    const reset = vi.fn(async () => {});
    const store = { state: { ...createProgression(), onboarded: true }, reset };

    const result = await reconcileGlobalWipe(
      store,
      { wipeEpoch: 2, lastResetLabel: 'Beta Test Wipe', lastResetAt: '2026-12-24T12:00:00Z' },
      { hadSession: true, storage },
    );

    expect(result).toEqual({ wiped: false, notice: null });
    expect(reset).not.toHaveBeenCalled();
  });

  it('clears stale local save once when a single account was reset by an admin', async () => {
    const storage = makeMemoryStorage();
    const reset = vi.fn(async () => {});
    const store = { state: { ...createProgression(), onboarded: true }, reset };
    const resetAt = '2026-12-24T15:00:00Z';

    const first = await reconcileAccountReset('user-1', store, false, resetAt, storage);
    expect(first.wiped).toBe(true);
    expect(first.notice).toContain('reset by an administrator');
    expect(reset).toHaveBeenCalledTimes(1);
    expect(getAccountResetAck('user-1', storage)).toBe(resetAt);

    // Subsequent login with same reset timestamp should not wipe again
    const second = await reconcileAccountReset('user-1', store, false, resetAt, storage);
    expect(second).toEqual({ wiped: false, notice: null });
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('does not wipe local save on account reset if a fresh cloud save already exists', async () => {
    const storage = makeMemoryStorage();
    const reset = vi.fn(async () => {});
    const store = { state: { ...createProgression(), onboarded: true }, reset };
    const resetAt = '2026-12-24T15:00:00Z';

    const result = await reconcileAccountReset('user-2', store, true, resetAt, storage);
    expect(result).toEqual({ wiped: false, notice: null });
    expect(reset).not.toHaveBeenCalled();
    expect(getAccountResetAck('user-2', storage)).toBe(resetAt);
  });
});
