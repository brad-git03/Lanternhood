import type { ProgressionStore } from '../game/save';
import { normalizeProgression, type Progression } from '../sim/progression';
import { getLocalWipeEpoch } from './progressReset';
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

function orderedSaveJson(save: Progression): string {
  return JSON.stringify(save, (_key, value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map((key) => [key, record[key]]));
  });
}

// A reload can happen before an autosave. Preserve the choice to keep local progress
// even when the only changes are things such as worker goods or a loot drop.
export function savesSubstantiallyDiffer(local: Progression, cloud: Progression): boolean {
  return local.onboarded && orderedSaveJson(local) !== orderedSaveJson(cloud);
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

type CloudSaveResult = { ok: true; updatedAt: string } | { ok: false; error: string };

export async function uploadCloudSave(
  userId: string,
  state: Progression,
  wipeEpoch = getLocalWipeEpoch(),
): Promise<CloudSaveResult> {
  try {
    const client = getSupabaseClient();
    if (!client) return { ok: false, error: 'Cloud save service is not configured.' };

    const updatedAt = new Date().toISOString();
    const { error } = await client
      .from('player_saves')
      .upsert(
        {
          user_id: userId,
          save_data: state,
          updated_at: updatedAt,
          wipe_epoch: wipeEpoch,
        },
        { onConflict: 'user_id' },
      );

    if (error) {
      // Backwards-compatible fallback if migration 006_progress_reset.sql is not yet applied
      if (/wipe_epoch/i.test(error.message) && !/Progress reset required/i.test(error.message)) {
        const retry = await client
          .from('player_saves')
          .upsert(
            {
              user_id: userId,
              save_data: state,
              updated_at: updatedAt,
            },
            { onConflict: 'user_id' },
          );
        if (retry.error) return { ok: false, error: retry.error.message };
        return { ok: true, updatedAt };
      }
      return { ok: false, error: error.message };
    }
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

const AUTOSAVE_MS = 25_000;

interface SyncSession {
  userId: string;
  store: ProgressionStore;
  unsubscribe: () => void;
  timer: ReturnType<typeof setTimeout> | null;
}

function reachedMilestone(saved: Progression, previous: Progression): boolean {
  return (!previous.onboarded && saved.onboarded)
    || saved.claimedRuns.length > previous.claimedRuns.length
    || saved.claimedMiningRuns.length > previous.claimedMiningRuns.length
    || saved.claimedRaids.length > previous.claimedRaids.length
    || saved.claimedGuildWars.length > previous.claimedGuildWars.length
    || saved.journalChapter > previous.journalChapter
    || saved.adventurerRank > previous.adventurerRank
    || saved.gacha.summons > previous.gacha.summons
    || Object.entries(saved.treasureChestOpenings).some(([id, count]) => count > (previous.treasureChestOpenings[id] ?? 0))
    || Object.entries(saved.lanternQuests).some(([id, quest]) => quest.claimed && !previous.lanternQuests[id]?.claimed)
    || Object.entries(saved.classLegacies).some(([id, entry]) => entry
      && (entry.stage !== previous.classLegacies[id]?.stage || entry.crafts > (previous.classLegacies[id]?.crafts ?? 0)))
    || Object.entries(saved.fieldStagesCleared).some(([map, stage]) => stage > (previous.fieldStagesCleared[map] ?? 0))
    || Object.entries(saved.troopProgress).some(([id, troop]) => troop.level > (previous.troopProgress[id]?.level ?? 1));
}

export class CloudSaveSyncManager {
  private session: SyncSession | null = null;
  private inFlight: { session: SyncSession; snapshot: Progression; result: Promise<CloudSaveResult> } | null = null;
  private listeners: ((s: CloudSyncState) => void)[] = [];
  state: CloudSyncState = { status: 'idle', lastSyncedAt: null, lastError: null };

  get active(): boolean {
    return this.session !== null;
  }

  start(userId: string, store: ProgressionStore): void {
    if (this.session?.userId === userId && this.session.store === store) return;
    if (this.session) this.stop();
    const unsubscribe = store.onCommit((saved, previous) => {
      if (reachedMilestone(saved, previous)) void this.flush(session);
      else this.scheduleSync(session);
    });
    const session: SyncSession = { userId, store, unsubscribe, timer: null };
    this.session = session;
  }

  stop(): void {
    if (this.session) {
      this.session.unsubscribe();
      this.clearTimer(this.session);
      this.session = null;
    }
    this.setState({ status: 'idle', lastSyncedAt: null, lastError: null });
  }

  onStatusChange(fn: (s: CloudSyncState) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private scheduleSync(session: SyncSession): void {
    // Start the batch clock on the first commit. More commits share the same deadline.
    if (session.timer !== null) return;
    session.timer = setTimeout(() => {
      session.timer = null;
      void this.flush(session);
    }, AUTOSAVE_MS);
  }

  private clearTimer(session: SyncSession): void {
    if (session.timer !== null) {
      clearTimeout(session.timer);
      session.timer = null;
    }
  }

  syncNow(): Promise<CloudSaveResult> {
    return this.flush(this.session);
  }

  private async flush(session: SyncSession | null): Promise<CloudSaveResult> {
    while (session && this.session === session) {
      const snapshot = session.store.state;
      if (this.inFlight) {
        if (this.inFlight.session === session && this.inFlight.snapshot === snapshot) {
          return this.inFlight.result;
        }
        await this.inFlight.result;
        continue;
      }

      this.clearTimer(session);
      const result = uploadCloudSave(session.userId, snapshot).then((res) => {
        this.inFlight = null;
        if (this.session === session) {
          if (res.ok) {
            this.setState({ status: 'synced', lastSyncedAt: res.updatedAt, lastError: null });
          } else if (/Progress reset required/i.test(res.error)) {
            this.setState({
              ...this.state,
              status: 'error',
              lastError: 'Progress was reset by an admin. Reload the game to start fresh.',
            });
          } else {
            this.scheduleSync(session);
            this.setState({ ...this.state, status: 'error', lastError: res.error });
          }
        }
        return res;
      });
      this.inFlight = { session, snapshot, result };
      this.setState({ ...this.state, status: 'syncing', lastError: null });
      return result;
    }
    return { ok: false, error: 'Not signed in.' };
  }

  private setState(next: CloudSyncState): void {
    this.state = next;
    for (const fn of this.listeners) fn(next);
  }
}

export const cloudSync = new CloudSaveSyncManager();
