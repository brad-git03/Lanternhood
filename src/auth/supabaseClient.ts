import { Capacitor } from '@capacitor/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;

function readEnv(key: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY' | 'VITE_PUBLIC_SITE_URL'): string {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  return (env?.[key] ?? '').trim();
}

export function isSupabaseConfigured(): boolean {
  return Boolean(readEnv('VITE_SUPABASE_URL') && readEnv('VITE_SUPABASE_ANON_KEY'));
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(readEnv('VITE_SUPABASE_URL'), readEnv('VITE_SUPABASE_ANON_KEY'), {
      auth: {
        flowType: 'pkce',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

/**
 * Returns the public web URL Supabase should redirect to after email confirmation
 * or password reset. On Capacitor Android builds, prefers VITE_PUBLIC_SITE_URL so
 * email links open the hosted web app instead of a localhost capacitor origin.
 */
export function getAuthRedirectUrl(query?: Record<string, string>): string {
  const configured = readEnv('VITE_PUBLIC_SITE_URL').replace(/\/+$/, '');
  const base = configured || (!Capacitor.isNativePlatform() && typeof window !== 'undefined'
    ? window.location.origin
    : 'https://lanternhood.workers.dev');

  if (!query || Object.keys(query).length === 0) {
    return `${base}/`;
  }
  const params = new URLSearchParams(query);
  return `${base}/?${params.toString()}`;
}
