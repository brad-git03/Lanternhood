import type { ProgressionStore } from '../game/save';
import { normalizeProgression, type Progression } from '../sim/progression';
import { getSupabaseClient } from './supabaseClient';

export interface CloudSaveRecord {
  data: Progression;
  updatedAt: string;
}

export interface SaveSummary {
  playerName: string;
  playerUid: string;
  level: number;
  marks: number;
  cryptHighestCleared: number;
  onboarded: boolean;
  updatedAt?: string;
}

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export function summarizeSave(p: Progression, updatedAt?: string): SaveSummary {
  return {
    playerName: p.playerName || 'Adventurer',
    playerUid: p.playerUid || '000000',
    level: p.level,
    marks: p.marks,
    cryptHighestCleared: p.cryptHighestCleared,
    onboarded: Boolean(p.onboarded),
    updatedAt,
  };
}

/**
 * Returns true when two progression states represent meaningfully different saves
 * (so we only prompt the player on login when there is an actual local-vs-cloud difference).
 */
export function savesSubstantiallyDiffer(local: Progression, cloud: Progression): boolean {
  if (!local.onboarded) return false;
  if (local.playerUid !== cloud.playerUid) return true;
  if (local.playerName !== cloud.playerName) return true;
  if (local.level !== cloud.level || local.xp !== cloud.xp) return true;
  if (local.marks !== cloud.marks) return true;
  if (local.cryptHighestCleared !== cloud.cryptHighestCleared) return true;
  if (local.claimedRuns.length !== cloud.claimedRuns.length) return true;
  if (JSON.stringify(local.activeParty) !== JSON.stringify(cloud.activeParty)) return true;
  if (JSON.stringify(local.materials) !== JSON.stringify(cloud.materials)) return true;
  return false;
}

export async function fetchCloudSave(userId: string): Promise<{ ok: true; record: CloudSaveRecord | null } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Cloud save service is not configured.' };

  try {
    const { data, error } = await client
      .from('player_saves')
      .select('save_data, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return { ok: false, error: error.message };
    }
    if (!data || !data.save_data || typeof data.save_data !== 'object') {
      return { ok: true, record: null };
    }
    return {
      ok: true,
      record: {
        data: normalizeProgression(data.save_data),
        updatedAt: typeof data.updated_at === 'string' ? data.updated_at : new Date().toISOString(),
      },
    };
  } catch {
    return { ok: false, error: 'Could not load cloud save.' };
  }
}

export async function uploadCloudSave(userId: string, state: Progression): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Cloud save service is not configured.' };

  const updatedAt = new Date().toISOString();
  try {
    const { error } = await client
      .from('player_saves')
      .upsert(
        {
          user_id: userId,
          save_data: state,
          updated_at: updatedAt,
        },
        { onConflict: 'user_id' },
      );

    if (error) return { ok: false, error: error.message };
    return { ok: true, updatedAt };
  } catch {
    return { ok: false, error: 'Could not sync save to cloud.' };
  }
}

export interface CloudSyncState {
  status: CloudSyncStatus;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export class CloudSaveSyncManager {
  private userId: string | null = null;
  private store: ProgressionStore | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private syncing = false;
  private pending = false;
  private attached = false;
  private listeners: ((s: CloudSyncState) => void)[] = [];
  state: CloudSyncState = { status: 'idle', lastSyncedAt: null, lastError: null };

  start(userId: string, store: ProgressionStore): void {
    this.userId = userId;
    this.store = store;
    if (!this.attached) {
      this.attached = true;
      store.onChange(() => {
        if (!this.userId) return;
        this.scheduleSync();
      });
    }
  }

  stop(): void {
    this.userId = null;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.setState({ status: 'idle', lastSyncedAt: this.state.lastSyncedAt, lastError: null });
  }

  onStatusChange(fn: (s: CloudSyncState) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private scheduleSync(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.syncNow();
    }, 2500);
  }

  async syncNow(): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
    if (!this.userId || !this.store) {
      return { ok: false, error: 'Not signed in.' };
    }
    if (this.syncing) {
      this.pending = true;
      return { ok: true, updatedAt: this.state.lastSyncedAt ?? new Date().toISOString() };
    }
    this.syncing = true;
    this.setState({ ...this.state, status: 'syncing', lastError: null });
    const res = await uploadCloudSave(this.userId, this.store.state);
    this.syncing = false;

    if (res.ok) {
      this.setState({ status: 'synced', lastSyncedAt: res.updatedAt, lastError: null });
    } else {
      this.setState({ ...this.state, status: 'error', lastError: res.error });
    }

    if (this.pending && this.userId) {
      this.pending = false;
      this.scheduleSync();
    }
    return res;
  }

  private setState(next: CloudSyncState): void {
    this.state = next;
    for (const fn of this.listeners) fn(next);
  }
}

export const cloudSync = new CloudSaveSyncManager();
