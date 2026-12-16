import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProgressionStore } from '../game/save';
import { createProgression } from '../sim/progression';
import type { signOutAccount } from './authService';
import type { CloudSaveRecord, fetchCloudSave, uploadCloudSave } from './cloudSave';
import { finishSettingsSignOut, resolveGuestSignIn } from './settingsAccount';

const updatedAt = '2026-12-15T10:00:00Z';
const userId = 'disposable-account';

describe('Settings account save integrity', () => {
  let store: ProgressionStore;
  let cloud: CloudSaveRecord;
  const fetchSave = vi.fn<typeof fetchCloudSave>();
  const uploadSave = vi.fn<typeof uploadCloudSave>();
  const signOut = vi.fn<typeof signOutAccount>();
  const syncNow = vi.fn<() => ReturnType<typeof uploadCloudSave>>();
  const stop = vi.fn();
  const signInDeps = { fetchCloudSave: fetchSave, uploadCloudSave: uploadSave, signOutAccount: signOut };
  const signOutDeps = { syncNow, signOutAccount: signOut, stop };

  beforeEach(async () => {
    vi.resetAllMocks();
    store = new ProgressionStore();
    await store.commit(() => ({
      ok: true,
      state: { ...createProgression(), onboarded: true, playerName: 'Guest Hero', playerUid: '100001', marks: 37 },
    }));
    cloud = {
      data: { ...createProgression(), onboarded: true, playerName: 'Cloud Hero', playerUid: '100002', marks: 92 },
      updatedAt,
    };
    fetchSave.mockResolvedValue({ ok: true, record: cloud });
    uploadSave.mockResolvedValue({ ok: true, updatedAt });
    syncNow.mockResolvedValue({ ok: true, updatedAt });
    signOut.mockResolvedValue({ ok: true });
  });

  it('preserves both saves until a conflict choice and after cancellation', async () => {
    const guest = structuredClone(store.state);
    const remote = structuredClone(cloud.data);
    const choose = vi.fn(async (record: CloudSaveRecord | null) => {
      expect(record?.data).toEqual(remote);
      expect(uploadSave).not.toHaveBeenCalled();
      expect(store.state).toEqual(guest);
      return 'cancel' as const;
    });

    await expect(resolveGuestSignIn(userId, store, choose, signInDeps)).resolves.toEqual({ kind: 'cancelled' });
    expect(fetchSave).toHaveBeenCalledWith(userId);
    expect(choose).toHaveBeenCalledTimes(1);
    expect(uploadSave).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(store.state).toEqual(guest);
    expect(cloud.data).toEqual(remote);
  });

  it('installs the selected cloud save locally without an upload', async () => {
    const choose = vi.fn(async () => 'cloud' as const);
    await expect(resolveGuestSignIn(userId, store, choose, signInDeps))
      .resolves.toEqual({ kind: 'ready', reload: true });
    expect(choose).toHaveBeenCalledTimes(1);
    expect(store.state).toMatchObject({ playerUid: '100002', marks: 92 });
    expect(uploadSave).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it('uploads the guest save once after explicit local selection', async () => {
    const guest = structuredClone(store.state);
    const choose = vi.fn(async () => {
      expect(uploadSave).not.toHaveBeenCalled();
      return 'local' as const;
    });
    await expect(resolveGuestSignIn(userId, store, choose, signInDeps))
      .resolves.toEqual({ kind: 'ready', reload: false });
    expect(uploadSave).toHaveBeenCalledExactlyOnceWith(userId, guest);
    expect(store.state).toEqual(guest);
    expect(signOut).not.toHaveBeenCalled();
  });

  it('blocks account attachment when the cloud read fails', async () => {
    fetchSave.mockResolvedValueOnce({ ok: false, error: 'Mock cloud read failed' });
    const guest = structuredClone(store.state);
    const choose = vi.fn(async () => 'local' as const);

    await expect(resolveGuestSignIn(userId, store, choose, signInDeps)).resolves.toMatchObject({ kind: 'error' });
    expect(choose).not.toHaveBeenCalled();
    expect(uploadSave).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(store.state).toEqual(guest);
  });

  it('offers the local save when the account has no cloud save yet', async () => {
    fetchSave.mockResolvedValueOnce({ ok: true, record: null });
    const guest = structuredClone(store.state);
    const choose = vi.fn(async () => 'local' as const);

    await expect(resolveGuestSignIn(userId, store, choose, signInDeps))
      .resolves.toEqual({ kind: 'ready', reload: false });
    expect(choose).toHaveBeenCalledExactlyOnceWith(null, guest);
    expect(uploadSave).toHaveBeenCalledExactlyOnceWith(userId, guest);
    expect(store.state).toEqual(guest);
  });

  it('leaves local progress intact and ends the transient session if linking fails', async () => {
    const guest = structuredClone(store.state);
    uploadSave.mockResolvedValueOnce({ ok: false, error: 'Mock upload failed' });

    await expect(resolveGuestSignIn(userId, store, async () => 'local', signInDeps))
      .resolves.toMatchObject({ kind: 'error', error: expect.stringContaining('Mock upload failed') });
    expect(uploadSave).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledExactlyOnceWith('local');
    expect(store.state).toEqual(guest);
  });

  it('preserves Guest progress when copying the selected cloud save to disk fails', async () => {
    const guest = structuredClone(store.state);
    store.failNextWrites = 1;
    await expect(resolveGuestSignIn(userId, store, async () => 'cloud', signInDeps))
      .resolves.toMatchObject({ kind: 'error' });
    expect(uploadSave).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(store.state).toEqual(guest);
  });

  it('preserves the account and local save after failed sync, then exits after a successful retry', async () => {
    const saved = structuredClone(store.state);
    syncNow.mockResolvedValueOnce({ ok: false, error: 'Mock upload failed' });

    await expect(finishSettingsSignOut(store, 'sync', signOutDeps))
      .resolves.toMatchObject({ kind: 'sync-failed', error: 'Mock upload failed' });
    expect(signOut).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();
    expect(store.state).toEqual(saved);

    await expect(finishSettingsSignOut(store, 'sync', signOutDeps)).resolves.toEqual({ kind: 'signed-out' });
    expect(syncNow).toHaveBeenCalledTimes(2);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(syncNow.mock.invocationCallOrder[1]).toBeLessThan(signOut.mock.invocationCallOrder[0]);
    expect(store.state).toEqual(saved);
  });

  it('can exit after a failed sync using the explicit local-only option', async () => {
    const saved = structuredClone(store.state);
    syncNow.mockResolvedValueOnce({ ok: false, error: 'Offline' });

    await expect(finishSettingsSignOut(store, 'sync', signOutDeps)).resolves.toMatchObject({ kind: 'sync-failed' });
    await expect(finishSettingsSignOut(store, 'local', signOutDeps)).resolves.toEqual({ kind: 'signed-out' });
    expect(syncNow).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledExactlyOnceWith('local');
    expect(stop).toHaveBeenCalledTimes(1);
    expect(store.state).toEqual(saved);
  });

  it('keeps the account active when new progress lands during the upload', async () => {
    syncNow.mockImplementationOnce(async () => {
      await store.commit((p) => ({ ok: true, state: { ...p, marks: p.marks + 10 } }));
      return { ok: true, updatedAt };
    });

    await expect(finishSettingsSignOut(store, 'sync', signOutDeps)).resolves.toMatchObject({ kind: 'sync-failed' });
    expect(signOut).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();
    expect(store.state.marks).toBe(47);
  });

  it('retains sync and local progress if the auth provider cannot sign out', async () => {
    const saved = structuredClone(store.state);
    signOut.mockResolvedValueOnce({ ok: false, error: 'Mock sign-out failed' });

    await expect(finishSettingsSignOut(store, 'sync', signOutDeps)).resolves.toMatchObject({ kind: 'error' });
    expect(syncNow).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    expect(store.state).toEqual(saved);
  });
});
