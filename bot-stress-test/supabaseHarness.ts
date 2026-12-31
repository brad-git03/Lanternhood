import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { normalizeProgression, type Progression } from '../src/sim/progression';
import { normalizeDevConfig, updateDevConfig } from '../src/sim/devConfig';
import type { MetricsCollector } from './metrics';
import type { BotProvisionedAccount, StressTestConfig } from './types';

export const BOT_EMAIL_PREFIX = 'loadtest-bot-';
export const BOT_EMAIL_DOMAIN = '@loadtest.invalid';

function createAdminClient(url: string, serviceRoleKey: string): SupabaseClient {
  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function createBotAnonClient(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function makeBotUsername(runId: string, botIndex: number): string {
  // Must satisfy ^[A-Za-z0-9_-]{3,20}$
  const shortRun = runId.replace(/[^A-Za-z0-9]/g, '').slice(-6) || 'run001';
  const idx = String(botIndex + 1).padStart(2, '0');
  return `lt_${shortRun}_${idx}`.slice(0, 20);
}

export function isLoadTestBotEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const lower = email.toLowerCase();
  return lower.startsWith(BOT_EMAIL_PREFIX) && lower.endsWith(BOT_EMAIL_DOMAIN);
}

/**
 * Provisions N confirmed bot accounts via Supabase Admin API so live tests don't hit
 * SMTP email rate limits. Every account is tagged with `loadtest-bot-*@loadtest.invalid`.
 */
export async function provisionBotAccounts(config: StressTestConfig): Promise<BotProvisionedAccount[]> {
  const admin = createAdminClient(config.supabaseUrl, config.supabaseServiceRoleKey);
  const accounts: BotProvisionedAccount[] = [];

  for (let i = 0; i < config.botCount; i++) {
    const idx = String(i + 1).padStart(2, '0');
    const botId = `bot-${idx}`;
    const username = makeBotUsername(config.runId, i);
    const email = `${BOT_EMAIL_PREFIX}${config.runId}-${idx}${BOT_EMAIL_DOMAIN}`;
    const password = `LtBot!${config.runId}#${idx}Aa9`;

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        username,
        terms_accepted_at: new Date().toISOString(),
        terms_version: '2026-12-13',
        loadtest: true,
        loadtest_run_id: config.runId,
      },
    });

    if (error || !data.user) {
      throw new Error(`Failed to provision ${email}: ${error?.message ?? 'no user returned'}`);
    }

    accounts.push({
      botIndex: i,
      botId,
      userId: data.user.id,
      email,
      username,
      password,
    });
  }

  return accounts;
}

/**
 * Deletes only the provisioned bot accounts from this run.
 * `public.profiles` and `public.player_saves` cascade on `auth.users(id)` delete.
 */
export async function cleanupBotAccounts(
  supabaseUrl: string,
  serviceRoleKey: string,
  accounts: readonly BotProvisionedAccount[],
): Promise<{ deletedCount: number; failedCount: number; errors: string[] }> {
  const admin = createAdminClient(supabaseUrl, serviceRoleKey);
  let deletedCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  for (const acc of accounts) {
    if (!isLoadTestBotEmail(acc.email)) {
      failedCount += 1;
      errors.push(`Refused to delete non-bot account: ${acc.email}`);
      continue;
    }
    const { error } = await admin.auth.admin.deleteUser(acc.userId);
    if (error) {
      failedCount += 1;
      errors.push(`deleteUser(${acc.email}): ${error.message}`);
    } else {
      deletedCount += 1;
    }
  }

  return { deletedCount, failedCount, errors };
}

/**
 * Sweeps any orphaned `loadtest-bot-*@loadtest.invalid` accounts left by an interrupted run.
 */
export async function cleanupAllOrphanedBots(
  supabaseUrl: string,
  serviceRoleKey: string,
): Promise<{ deletedCount: number; failedCount: number; errors: string[] }> {
  const admin = createAdminClient(supabaseUrl, serviceRoleKey);
  let deletedCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  let page = 1;
  const perPage = 200;
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) {
      errors.push(`listUsers(page=${page}): ${error.message}`);
      break;
    }
    const users = data?.users ?? [];
    if (users.length === 0) break;

    for (const user of users) {
      if (!isLoadTestBotEmail(user.email)) continue;
      const del = await admin.auth.admin.deleteUser(user.id);
      if (del.error) {
        failedCount += 1;
        errors.push(`deleteUser(${user.email}): ${del.error.message}`);
      } else {
        deletedCount += 1;
      }
    }

    if (users.length < perPage) break;
    page += 1;
  }

  return { deletedCount, failedCount, errors };
}

/**
 * Mirrors `reachedMilestone` in `src/auth/cloudSave.ts` so bots trigger immediate
 * cloud saves at the exact same gameplay milestones as real players.
 */
export function reachedCloudMilestone(saved: Progression, previous: Progression): boolean {
  return (!previous.onboarded && saved.onboarded)
    || saved.claimedRuns.length > previous.claimedRuns.length
    || saved.claimedMiningRuns.length > previous.claimedMiningRuns.length
    || saved.claimedRaids.length > previous.claimedRaids.length
    || saved.claimedGuildWars.length > previous.claimedGuildWars.length
    || saved.journalChapter > previous.journalChapter
    || saved.adventurerRank > previous.adventurerRank
    || saved.gacha.summons > previous.gacha.summons
    || Object.entries(saved.lanternQuests).some(([id, q]) => q.claimed && !previous.lanternQuests[id]?.claimed)
    || Object.entries(saved.fieldStagesCleared).some(([map, stage]) => stage > (previous.fieldStagesCleared[map] ?? 0))
    || Object.entries(saved.troopProgress).some(([id, troop]) => troop.level > (previous.troopProgress[id]?.level ?? 1));
}

function orderedJson(save: Progression): string {
  return JSON.stringify(save, (_key, value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map((k) => [k, record[k]]));
  });
}

export class BotSupabaseSession {
  private readonly client: SupabaseClient;
  private wipeEpoch = 0;
  private latestState: Progression | null = null;
  private dirty = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private inFlight: Promise<void> | null = null;
  saveSyncsSent = 0;
  saveSyncErrors = 0;

  constructor(
    readonly account: BotProvisionedAccount,
    private readonly config: StressTestConfig,
    private readonly metrics: MetricsCollector,
  ) {
    this.client = createBotAnonClient(config.supabaseUrl, config.supabaseAnonKey);
  }

  async bootAndSignIn(): Promise<void> {
    // 1. Sign in with normal player credentials
    const signInRes = await this.metrics.measure(this.account.botId, 'sb:auth:signin', async () => {
      const { data, error } = await this.client.auth.signInWithPassword({
        email: this.account.email,
        password: this.account.password,
      });
      return {
        ok: !error && Boolean(data.session),
        statusCode: error?.status,
        error: error?.message,
      };
    });
    if (!signInRes.ok) {
      throw new Error(`Sign-in failed for ${this.account.botId}: ${signInRes.error}`);
    }

    // 2. Read profile (mirrors resolveAccountFromUser)
    await this.metrics.measure(this.account.botId, 'sb:profiles:read', async () => {
      const { data, error } = await this.client
        .from('profiles')
        .select('username')
        .eq('id', this.account.userId)
        .maybeSingle();
      const bytes = data ? Buffer.byteLength(JSON.stringify(data), 'utf8') : 0;
      return {
        ok: !error,
        bytesReceived: bytes,
        error: error?.message,
      };
    });

    // 3. Read server_reset_state to obtain current wipe_epoch
    await this.metrics.measure(this.account.botId, 'sb:reset_state:read', async () => {
      const { data, error } = await this.client
        .from('server_reset_state')
        .select('wipe_epoch')
        .eq('id', 'global')
        .maybeSingle();
      if (!error && data && typeof data.wipe_epoch === 'number') {
        this.wipeEpoch = data.wipe_epoch;
      }
      const bytes = data ? Buffer.byteLength(JSON.stringify(data), 'utf8') : 0;
      return {
        ok: !error,
        bytesReceived: bytes,
        error: error?.message,
      };
    });

    // 4. Fetch live game_config
    await this.syncLiveConfig();

    // 5. Fetch initial cloud save (empty on fresh account, mirrors boot flow)
    await this.metrics.measure(this.account.botId, 'sb:save:fetch', async () => {
      const { data, error } = await this.client
        .from('player_saves')
        .select('save_data, updated_at')
        .eq('user_id', this.account.userId)
        .maybeSingle();
      const bytes = data ? Buffer.byteLength(JSON.stringify(data), 'utf8') : 0;
      return {
        ok: !error,
        bytesReceived: bytes,
        error: error?.message,
      };
    });
  }

  async syncLiveConfig(): Promise<boolean> {
    const res = await this.metrics.measure(this.account.botId, 'sb:game_config:read', async () => {
      const { data, error } = await this.client
        .from('game_config')
        .select('config, updated_at, updated_by_email')
        .eq('id', 'global')
        .maybeSingle();
      if (!error && data?.config && typeof data.config === 'object') {
        updateDevConfig(normalizeDevConfig(data.config));
      }
      const bytes = data ? Buffer.byteLength(JSON.stringify(data), 'utf8') : 0;
      return {
        ok: !error,
        bytesReceived: bytes,
        error: error?.message,
      };
    });
    return res.ok;
  }

  async checkAndClaimMail(): Promise<{ checked: boolean; claimed: number }> {
    const listRes = await this.metrics.measure<Array<{ id: string; claimed_at: string | null; attachments?: unknown[] }>>(
      this.account.botId,
      'sb:mail:list',
      async () => {
        const { data, error } = await this.client.rpc('list_mail');
        const bytes = data ? Buffer.byteLength(JSON.stringify(data), 'utf8') : 0;
        return {
          ok: !error,
          value: Array.isArray(data) ? data : [],
          bytesReceived: bytes,
          error: error?.message,
        };
      },
    );

    if (!listRes.ok) return { checked: false, claimed: 0 };

    let claimed = 0;
    const claimable = (listRes.value ?? []).filter((m) => !m.claimed_at && Array.isArray(m.attachments) && m.attachments.length > 0);
    for (const mail of claimable.slice(0, 3)) {
      const res = await this.metrics.measure(this.account.botId, 'sb:mail:claim', async () => {
        const { data, error } = await this.client.rpc('claim_mail', { p_mail_id: mail.id });
        const bytes = data ? Buffer.byteLength(JSON.stringify(data), 'utf8') : 0;
        return {
          ok: !error,
          bytesReceived: bytes,
          error: error?.message,
        };
      });
      if (res.ok) claimed += 1;
    }

    return { checked: true, claimed };
  }

  async onProgressionCommit(prev: Progression, next: Progression): Promise<void> {
    this.latestState = next;
    this.dirty = true;
    if (reachedCloudMilestone(next, prev)) {
      await this.flushSave();
    } else if (this.flushTimer === null) {
      const batchMs = Math.max(500, Math.round(4_000 * Math.max(0.1, this.config.pacingScale)));
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        void this.flushSave();
      }, batchMs);
    }
  }

  async flushSave(): Promise<void> {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.inFlight) {
      await this.inFlight;
    }
    if (!this.dirty || !this.latestState) return;

    const snapshot = this.latestState;
    this.dirty = false;

    const run = async () => {
      const payloadBytes = Buffer.byteLength(JSON.stringify(snapshot), 'utf8');
      this.saveSyncsSent += 1;
      const res = await this.metrics.measure(this.account.botId, 'sb:save:upsert', async () => {
        const updatedAt = new Date().toISOString();
        const { error } = await this.client
          .from('player_saves')
          .upsert(
            {
              user_id: this.account.userId,
              save_data: snapshot,
              updated_at: updatedAt,
              wipe_epoch: this.wipeEpoch,
            },
            { onConflict: 'user_id' },
          );
        return {
          ok: !error,
          bytesSent: payloadBytes,
          error: error?.message,
        };
      });
      if (!res.ok) {
        this.saveSyncErrors += 1;
      }
    };

    this.inFlight = run().finally(() => {
      this.inFlight = null;
    });
    await this.inFlight;

    if (this.dirty) {
      await this.flushSave();
    }
  }

  async verifySaveIntegrity(expected: Progression): Promise<{ ok: boolean; detail: string }> {
    // Guarantee the exact final normalized snapshot is flushed before reading back
    const expectedNorm = normalizeProgression(expected);
    this.latestState = expectedNorm;
    this.dirty = true;
    await this.flushSave();

    const res = await this.metrics.measure<Progression | null>(this.account.botId, 'sb:save:verify', async () => {
      const { data, error } = await this.client
        .from('player_saves')
        .select('save_data, updated_at')
        .eq('user_id', this.account.userId)
        .maybeSingle();
      const bytes = data ? Buffer.byteLength(JSON.stringify(data), 'utf8') : 0;
      return {
        ok: !error && Boolean(data?.save_data),
        value: data?.save_data ? normalizeProgression(data.save_data) : null,
        bytesReceived: bytes,
        error: error?.message ?? (!data?.save_data ? 'No cloud save row found' : undefined),
      };
    });

    if (!res.ok || !res.value) {
      return { ok: false, detail: res.error ?? 'Failed to fetch save for verification' };
    }

    const remote = res.value;
    if (orderedJson(remote) !== orderedJson(expectedNorm)) {
      return {
        ok: false,
        detail: `Mismatch: remote(ch=${remote.journalChapter}, rank=${remote.adventurerRank}, xp=${remote.adventurerRankXp}) vs local(ch=${expectedNorm.journalChapter}, rank=${expectedNorm.adventurerRank}, xp=${expectedNorm.adventurerRankXp})`,
      };
    }

    return {
      ok: true,
      detail: `Exact match (Ch ${remote.journalChapter}, Rank ${remote.adventurerRank}, ${remote.adventurerRankXp} XP)`,
    };
  }

  async close(): Promise<void> {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.inFlight) {
      await this.inFlight;
    }
    await this.client.auth.signOut().catch(() => {});
  }
}
