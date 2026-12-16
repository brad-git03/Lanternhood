import { signOutAccount, type SimpleAuthResult } from './authService';
import { fetchCloudSave, uploadCloudSave, type CloudSaveRecord } from './cloudSave';
import type { ProgressionStore } from '../game/save';
import type { Progression } from '../sim/progression';

type SignInDependencies = {
  fetchCloudSave: typeof fetchCloudSave;
  uploadCloudSave: typeof uploadCloudSave;
  signOutAccount: typeof signOutAccount;
};

type GuestSignInResult =
  | { kind: 'ready'; reload: boolean }
  | { kind: 'cancelled' }
  | { kind: 'error'; error: string };

export async function resolveGuestSignIn(
  userId: string,
  store: Pick<ProgressionStore, 'state' | 'commit'>,
  choose: (record: CloudSaveRecord | null, local: Progression) => Promise<'cloud' | 'local' | 'cancel'>,
  deps: SignInDependencies,
): Promise<GuestSignInResult> {
  const abort = async (error?: string): Promise<GuestSignInResult> => {
    const signedOut = await deps.signOutAccount('local');
    if (!signedOut.ok) {
      return { kind: 'error', error: `${error ? error + ' ' : ''}Could not close the sign-in session. ${signedOut.error}` };
    }
    return error ? { kind: 'error', error } : { kind: 'cancelled' };
  };

  try {
    const cloud = await deps.fetchCloudSave(userId);
    if (!cloud.ok) return abort(`Could not check cloud progress. ${cloud.error}`);
    const choice = await choose(cloud.record, store.state);
    if (choice === 'cancel') return abort();
    if (choice === 'cloud') {
      if (!cloud.record) return abort('No cloud save is available.');
      const state = cloud.record.data;
      const saved = await store.commit(() => ({ ok: true, state }));
      if (!saved.ok) return abort('Could not load cloud progress on this device.');
      return { kind: 'ready', reload: true };
    }
    const uploaded = await deps.uploadCloudSave(userId, store.state);
    if (!uploaded.ok) return abort(`Could not upload local progress. ${uploaded.error}`);
    return { kind: 'ready', reload: false };
  } catch {
    return abort('Could not complete save selection. Please try again.');
  }
}

export async function finishSettingsSignOut(
  store: Pick<ProgressionStore, 'state'>,
  mode: 'sync' | 'local',
  deps: { syncNow: () => Promise<SimpleAuthResult>; signOutAccount: typeof signOutAccount; stop: () => void },
): Promise<{ kind: 'signed-out' } | { kind: 'sync-failed' | 'error'; error: string }> {
  if (mode === 'sync') {
    const snapshot = store.state;
    const synced = await deps.syncNow();
    if (!synced.ok) return { kind: 'sync-failed', error: synced.error };
    if (store.state !== snapshot) {
      return { kind: 'sync-failed', error: 'Progress changed while syncing. Retry to upload the latest save.' };
    }
  }

  const signedOut = await deps.signOutAccount(mode === 'local' ? 'local' : 'global');
  if (!signedOut.ok) return { kind: 'error', error: signedOut.error };
  deps.stop();
  return { kind: 'signed-out' };
}
