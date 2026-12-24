import type { ProgressionStore } from '../game/save';
import { getSupabaseClient } from './supabaseClient';

export interface ServerResetState {
  wipeEpoch: number;
  lastResetLabel: string;
  lastResetAt: string | null;
}

const WIPE_EPOCH_KEY = 'last-lantern.wipeEpoch';
const ACCOUNT_RESET_PREFIX = 'last-lantern.accountResetAck.';

export interface ResetStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): ResetStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage errors in restricted contexts
  }
  return null;
}

export function getLocalWipeEpoch(storage: ResetStorage | null = defaultStorage()): number {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(WIPE_EPOCH_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function setLocalWipeEpoch(epoch: number, storage: ResetStorage | null = defaultStorage()): void {
  if (!storage) return;
  const safe = Number.isFinite(epoch) && epoch >= 0 ? Math.trunc(epoch) : 0;
  try {
    storage.setItem(WIPE_EPOCH_KEY, String(safe));
  } catch {
    // ignore storage errors
  }
}

export function getAccountResetAck(userId: string, storage: ResetStorage | null = defaultStorage()): string | null {
  if (!storage || !userId) return null;
  try {
    return storage.getItem(`${ACCOUNT_RESET_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

export function setAccountResetAck(
  userId: string,
  resetAt: string,
  storage: ResetStorage | null = defaultStorage(),
): void {
  if (!storage || !userId || !resetAt) return;
  try {
    storage.setItem(`${ACCOUNT_RESET_PREFIX}${userId}`, resetAt);
  } catch {
    // ignore storage errors
  }
}

export function formatGlobalResetNotice(label: string): string {
  const clean = label.trim();
  if (clean) {
    return `Progress was reset for ${clean}. Please sign up or start a new adventure.`;
  }
  return 'All game progress was reset for a new test phase. Please sign up or start a new adventure.';
}

export async function fetchServerResetState(): Promise<
  { ok: true; state: ServerResetState } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { data, error } = await client
      .from('server_reset_state')
      .select('wipe_epoch, last_reset_label, last_reset_at')
      .eq('id', 'global')
      .maybeSingle();

    if (error) return { ok: false, error: error.message };
    if (!data) {
      return { ok: true, state: { wipeEpoch: 0, lastResetLabel: '', lastResetAt: null } };
    }
    const rawEpoch = typeof data.wipe_epoch === 'number' ? data.wipe_epoch : Number(data.wipe_epoch ?? 0);
    return {
      ok: true,
      state: {
        wipeEpoch: Number.isFinite(rawEpoch) && rawEpoch >= 0 ? Math.trunc(rawEpoch) : 0,
        lastResetLabel: typeof data.last_reset_label === 'string' ? data.last_reset_label : '',
        lastResetAt: typeof data.last_reset_at === 'string' ? data.last_reset_at : null,
      },
    };
  } catch {
    return { ok: false, error: 'Could not check server reset state.' };
  }
}

export async function fetchAccountResetAt(
  userId: string,
): Promise<{ ok: true; resetAt: string | null } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { data, error } = await client
      .from('profiles')
      .select('progress_reset_at')
      .eq('id', userId)
      .maybeSingle();

    if (error) return { ok: false, error: error.message };
    const resetAt = typeof data?.progress_reset_at === 'string' ? data.progress_reset_at : null;
    return { ok: true, resetAt };
  } catch {
    return { ok: false, error: 'Could not check account reset status.' };
  }
}

export interface GlobalWipeReconcileResult {
  wiped: boolean;
  notice: string | null;
}

export async function reconcileGlobalWipe(
  store: Pick<ProgressionStore, 'state' | 'reset'>,
  serverState: ServerResetState,
  options?: {
    hadSession?: boolean;
    signOutLocal?: () => Promise<unknown>;
    storage?: ResetStorage | null;
  },
): Promise<GlobalWipeReconcileResult> {
  const storage = options?.storage === undefined ? defaultStorage() : options.storage;
  const localEpoch = getLocalWipeEpoch(storage);

  if (serverState.wipeEpoch <= localEpoch) {
    return { wiped: false, notice: null };
  }

  const hadProgress = Boolean(store.state.onboarded);
  const hadSession = Boolean(options?.hadSession);

  if (hadProgress) {
    await store.reset();
  }
  if (hadSession && options?.signOutLocal) {
    await options.signOutLocal();
  }

  setLocalWipeEpoch(serverState.wipeEpoch, storage);

  if (!hadProgress && !hadSession) {
    return { wiped: false, notice: null };
  }

  return {
    wiped: true,
    notice: formatGlobalResetNotice(serverState.lastResetLabel),
  };
}

export interface AccountResetReconcileResult {
  wiped: boolean;
  notice: string | null;
}

export async function reconcileAccountReset(
  userId: string,
  store: Pick<ProgressionStore, 'state' | 'reset'>,
  hasCloudSave: boolean,
  resetAt: string | null,
  storage: ResetStorage | null = defaultStorage(),
): Promise<AccountResetReconcileResult> {
  if (!resetAt) {
    return { wiped: false, notice: null };
  }

  const ack = getAccountResetAck(userId, storage);
  if (ack === resetAt) {
    return { wiped: false, notice: null };
  }

  setAccountResetAck(userId, resetAt, storage);

  if (hasCloudSave) {
    return { wiped: false, notice: null };
  }

  if (store.state.onboarded) {
    await store.reset();
    return {
      wiped: true,
      notice: 'Your account progress was reset by an administrator. Starting fresh!',
    };
  }

  return { wiped: false, notice: null };
}
