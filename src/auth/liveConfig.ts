// Live global game config sync (Supabase `public.game_config` -> local `devConfig`).
// Fetches global rates & feature rollout flags on game boot and silently re-checks
// when the player returns to the tab (throttled to every 60 seconds).

import { normalizeDevConfig, updateDevConfig, type DevConfig } from '../sim/devConfig';
import { getSupabaseClient } from './supabaseClient';

export interface LiveGameConfigRecord {
  config: DevConfig;
  updatedAt: string | null;
  updatedByEmail: string | null;
}

const RESYNC_INTERVAL_MS = 60_000;

export async function fetchLiveGameConfig(): Promise<
  { ok: true; record: LiveGameConfigRecord | null } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  try {
    const { data, error } = await client
      .from('game_config')
      .select('config, updated_at, updated_by_email')
      .eq('id', 'global')
      .maybeSingle();

    if (error) {
      return { ok: false, error: error.message };
    }
    if (!data || !data.config || typeof data.config !== 'object') {
      return { ok: true, record: null };
    }

    return {
      ok: true,
      record: {
        config: normalizeDevConfig(data.config),
        updatedAt: typeof data.updated_at === 'string' ? data.updated_at : null,
        updatedByEmail: typeof data.updated_by_email === 'string' ? data.updated_by_email : null,
      },
    };
  } catch {
    return { ok: false, error: 'Could not load live game config.' };
  }
}

export function startLiveConfigSync(onApplied?: (cfg: DevConfig) => void): () => void {
  let lastFetchMs = 0;
  let inFlight = false;
  let stopped = false;

  const pull = async (force = false): Promise<void> => {
    if (stopped || inFlight) return;
    const now = Date.now();
    if (!force && now - lastFetchMs < RESYNC_INTERVAL_MS) return;

    inFlight = true;
    lastFetchMs = now;
    try {
      const res = await fetchLiveGameConfig();
      if (stopped || !res.ok || !res.record) return;
      const applied = updateDevConfig(res.record.config);
      onApplied?.(applied);
    } finally {
      inFlight = false;
    }
  };

  void pull(true);

  const onVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void pull(false);
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  return () => {
    stopped = true;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
  };
}
