// Shared Admin Access, Admin Mode & Dev Tools gating.
// Access is granted to Supabase accounts listed in `public.admin_users`
// (verified via the `is_current_user_admin` RPC), or locally when running on
// the Vite dev server (`import.meta.env.DEV` + localhost). Production and
// Capacitor builds strip the dev branch and remain strictly fail-closed.

import { checkIsCurrentUserAdmin } from '../auth/authService';
import { isLocalHost } from './pingMeter';

const ADMIN_STORAGE_KEY = 'lantern.admin';
const ADMIN_EVENT = 'lantern:admin-changed';
const ADMIN_ACCESS_EVENT = 'lantern:admin-access-changed';

let verifiedAdmin = false;

export function resolveLocalDevAdmin(isDev: boolean, hostname?: string | null): boolean {
  if (!isDev) return false;
  if (!hostname || !hostname.trim()) return false;
  return isLocalHost(hostname);
}

export function isLocalDevAdmin(): boolean {
  if (!import.meta.env.DEV) return false;
  if (typeof window === 'undefined') return false;
  return resolveLocalDevAdmin(true, window.location?.hostname);
}

export function isVerifiedAdmin(): boolean {
  return verifiedAdmin || isLocalDevAdmin();
}

export function isDevToolsEnabled(): boolean {
  return isVerifiedAdmin();
}

export function setVerifiedAdmin(isAdmin: boolean): void {
  const prevEffective = isVerifiedAdmin();
  verifiedAdmin = Boolean(isAdmin);
  const nextEffective = isVerifiedAdmin();
  if (prevEffective !== nextEffective && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ADMIN_ACCESS_EVENT, { detail: nextEffective }));
    window.dispatchEvent(new CustomEvent(ADMIN_EVENT, { detail: isAdminMode() }));
  }
}

export async function refreshVerifiedAdmin(): Promise<boolean> {
  const isAdmin = await checkIsCurrentUserAdmin();
  setVerifiedAdmin(isAdmin);
  return isVerifiedAdmin();
}

export function isAdminMode(): boolean {
  if (!isVerifiedAdmin()) return false;
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(ADMIN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isLocalDevAdminMode(): boolean {
  return isLocalDevAdmin() && isAdminMode();
}

export function setAdminMode(on: boolean): void {
  if (!isVerifiedAdmin()) return;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ADMIN_STORAGE_KEY, on ? '1' : '0');
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT, { detail: on }));
    }
  } catch { /* ignore */ }
}

export function onAdminAccessChange(cb: (isAdmin: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(isVerifiedAdmin());
  window.addEventListener(ADMIN_ACCESS_EVENT, handler);
  return () => window.removeEventListener(ADMIN_ACCESS_EVENT, handler);
}

export function onAdminModeChange(cb: (on: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(isAdminMode());
  window.addEventListener(ADMIN_EVENT, handler);
  return () => window.removeEventListener(ADMIN_EVENT, handler);
}
