import { getCurrentAccount, signInWithIdentifier, isSupabaseConfigured, type AuthAccount } from '../auth/authService';
import { fetchLiveGameConfig, type LiveGameConfigRecord } from '../auth/liveConfig';
import { getSupabaseClient } from '../auth/supabaseClient';
import { normalizeDevConfig, type DevConfig } from '../sim/devConfig';
import type { AdminPlayerFullSave, AdminPlayerRecord, AdminProgressResetRecord } from './types';

export { isSupabaseConfigured, type AuthAccount, type LiveGameConfigRecord };

function asInt(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return parseInt(value.trim(), 10);
  return fallback;
}

function asStr(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function normalizeRow(row: Record<string, unknown>): AdminPlayerRecord {
  const mat = (row.materials && typeof row.materials === 'object' ? row.materials : {}) as Record<string, unknown>;
  const gacha = (row.gacha && typeof row.gacha === 'object' ? row.gacha : {}) as Record<string, unknown>;

  return {
    userId: String(row.user_id ?? ''),
    email: String(row.email ?? ''),
    username: String(row.username ?? ''),
    emailConfirmedAt: asStr(row.email_confirmed_at),
    createdAt: String(row.created_at ?? new Date(0).toISOString()),
    lastSignInAt: asStr(row.last_sign_in_at),
    termsVersion: asStr(row.terms_version),
    termsAcceptedAt: asStr(row.terms_accepted_at),
    isAdmin: Boolean(row.is_admin),
    hasSave: Boolean(row.has_save),
    saveUpdatedAt: asStr(row.save_updated_at),
    playerName: asStr(row.player_name),
    playerUid: asStr(row.player_uid),
    onboarded: Boolean(row.onboarded),
    starterHeroId: asStr(row.starter_hero_id),
    level: Math.max(1, asInt(row.level, 1)),
    xp: Math.max(0, asInt(row.xp, 0)),
    marks: Math.max(0, asInt(row.marks, 0)),
    adventurerRank: Math.max(1, Math.min(9, asInt(row.adventurer_rank, 1))),
    adventurerRankXp: Math.max(0, asInt(row.adventurer_rank_xp, 0)),
    journalChapter: Math.max(1, Math.min(7, asInt(row.journal_chapter, 1))),
    cryptHighestCleared: Math.max(0, Math.min(10, asInt(row.crypt_highest_cleared, 0))),
    guildWarRank: Math.max(1, Math.min(5, asInt(row.guild_war_rank, 1))),
    guildWarTrophies: Math.max(0, asInt(row.guild_war_trophies, 0)),
    claimedRunsCount: Math.max(0, asInt(row.claimed_runs_count, 0)),
    activeParty: asStringArray(row.active_party),
    materials: {
      cyanCrystal: Math.max(0, asInt(mat.cyanCrystal, 0)),
      purpleCrystal: Math.max(0, asInt(mat.purpleCrystal, 0)),
    },
    gacha: {
      summons: Math.max(0, asInt(gacha.summons, 0)),
      shards: Math.max(0, asInt(gacha.shards, 0)),
      pity: Math.max(0, asInt(gacha.pity, 0)),
      skinPity: Math.max(0, asInt(gacha.skinPity, 0)),
    },
  };
}

export async function getAdminSessionAccount(): Promise<AuthAccount | null> {
  return getCurrentAccount();
}

export async function signInAdmin(identifier: string, password: string) {
  return signInWithIdentifier(identifier, password);
}

export async function signOutAdmin(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.auth.signOut();
  } catch {
    // ignore sign-out errors
  }
}

export async function checkIsCurrentUserAdmin(): Promise<{ ok: true; isAdmin: boolean } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured in this environment.' };
  }
  try {
    const { data, error } = await client.rpc('is_current_user_admin');
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true, isAdmin: Boolean(data) };
  } catch {
    return { ok: false, error: 'Failed to verify admin privileges.' };
  }
}

export async function fetchAdminPlayers(): Promise<{ ok: true; players: AdminPlayerRecord[] } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured in this environment.' };
  }
  try {
    const { data, error } = await client.rpc('admin_list_players');
    if (error) {
      return { ok: false, error: error.message };
    }
    const rows = Array.isArray(data) ? data : [];
    const players = rows.map((r) => normalizeRow(r as Record<string, unknown>));
    return { ok: true, players };
  } catch {
    return { ok: false, error: 'Could not fetch player directory.' };
  }
}

export async function fetchAdminPlayerSave(
  userId: string,
): Promise<{ ok: true; save: AdminPlayerFullSave | null } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured in this environment.' };
  }
  try {
    const { data, error } = await client.rpc('admin_get_player_save', { p_user_id: userId });
    if (error) {
      return { ok: false, error: error.message };
    }
    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) {
      return { ok: true, save: null };
    }
    const first = rows[0] as Record<string, unknown>;
    const saveData = (first.save_data && typeof first.save_data === 'object' ? first.save_data : {}) as Record<string, unknown>;
    return {
      ok: true,
      save: {
        userId: String(first.user_id ?? userId),
        saveData,
        updatedAt: asStr(first.updated_at),
      },
    };
  } catch {
    return { ok: false, error: 'Could not load player save data.' };
  }
}

export async function fetchAdminGameConfig(): Promise<
  { ok: true; record: LiveGameConfigRecord | null } | { ok: false; error: string }
> {
  return fetchLiveGameConfig();
}

export async function publishAdminGameConfig(
  config: DevConfig,
): Promise<{ ok: true; record: LiveGameConfigRecord } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured in this environment.' };
  }

  const normalized = normalizeDevConfig(config);
  try {
    const { data, error } = await client.rpc('admin_update_game_config', { p_config: normalized });
    if (error) {
      return { ok: false, error: error.message };
    }
    const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
    return {
      ok: true,
      record: {
        config: row?.config ? normalizeDevConfig(row.config) : normalized,
        updatedAt: asStr(row?.updated_at) ?? new Date().toISOString(),
        updatedByEmail: asStr(row?.updated_by_email),
      },
    };
  } catch {
    return { ok: false, error: 'Could not publish global game config.' };
  }
}

function normalizeResetRecord(row: Record<string, unknown>): AdminProgressResetRecord {
  const scope = row.scope === 'account' ? 'account' : 'global';
  return {
    id: String(row.id ?? ''),
    scope,
    wipeEpoch: Math.max(0, asInt(row.wipe_epoch, 0)),
    label: typeof row.label === 'string' ? row.label : '',
    targetUserId: asStr(row.target_user_id),
    targetUsername: asStr(row.target_username),
    targetEmail: asStr(row.target_email),
    triggeredByEmail: asStr(row.triggered_by_email),
    deletedAccounts: Math.max(0, asInt(row.deleted_accounts, 0)),
    deletedSaves: Math.max(0, asInt(row.deleted_saves, 0)),
    deletedMail: Math.max(0, asInt(row.deleted_mail, 0)),
    deletedGiftCodes: Math.max(0, asInt(row.deleted_gift_codes, 0)),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export async function fetchAdminRole(): Promise<{ ok: true; role: string | null } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured in this environment.' };
  }
  try {
    const { data, error } = await client.rpc('admin_mail_role');
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true, role: typeof data === 'string' ? data : null };
  } catch {
    return { ok: false, error: 'Could not check admin role.' };
  }
}

export async function fetchAdminProgressResets(): Promise<
  { ok: true; resets: AdminProgressResetRecord[] } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured in this environment.' };
  }
  try {
    const { data, error } = await client.rpc('admin_list_progress_resets');
    if (error) {
      return { ok: false, error: error.message };
    }
    const rows = Array.isArray(data) ? data : [];
    return {
      ok: true,
      resets: rows.map((row) => normalizeResetRecord(row as Record<string, unknown>)),
    };
  } catch {
    return { ok: false, error: 'Could not load progress reset history.' };
  }
}

export async function resetAllPlayerProgress(
  label: string,
): Promise<{ ok: true; record: AdminProgressResetRecord } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured in this environment.' };
  }
  try {
    const { data, error } = await client.rpc('admin_reset_all_progress', {
      p_label: label.trim(),
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    const row = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    return { ok: true, record: normalizeResetRecord(row) };
  } catch {
    return { ok: false, error: 'Could not execute global progress reset.' };
  }
}

export async function resetSingleAccountProgress(
  userId: string,
  label: string,
): Promise<{ ok: true; record: AdminProgressResetRecord } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured in this environment.' };
  }
  try {
    const { data, error } = await client.rpc('admin_reset_account_progress', {
      p_user_id: userId,
      p_label: label.trim(),
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    const row = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    return { ok: true, record: normalizeResetRecord(row) };
  } catch {
    return { ok: false, error: 'Could not reset account progress.' };
  }
}
