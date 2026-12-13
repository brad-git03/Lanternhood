// Shared Admin Access, Admin Mode & Dev Tools gating.
// Access is granted exclusively to Supabase accounts listed in `public.admin_users`
// (verified via the `is_current_user_admin` RPC). Guests and non-admin accounts
// never see admin/dev tools, Dummy Test, Battle Arena, or dev config overrides.

import { checkIsCurrentUserAdmin } from '../auth/authService';

const ADMIN_STORAGE_KEY = 'lantern.admin';
const ADMIN_EVENT = 'lantern:admin-changed';
const ADMIN_ACCESS_EVENT = 'lantern:admin-access-changed';

let verifiedAdmin = false;

export function isVerifiedAdmin(): boolean {
  return verifiedAdmin;
}

export function isDevToolsEnabled(): boolean {
  return verifiedAdmin;
}

export function setVerifiedAdmin(isAdmin: boolean): void {
  const next = Boolean(isAdmin);
  const changed = verifiedAdmin !== next;
  verifiedAdmin = next;
  if (changed && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ADMIN_ACCESS_EVENT, { detail: next }));
    window.dispatchEvent(new CustomEvent(ADMIN_EVENT, { detail: isAdminMode() }));
  }
}

export async function refreshVerifiedAdmin(): Promise<boolean> {
  const isAdmin = await checkIsCurrentUserAdmin();
  setVerifiedAdmin(isAdmin);
  return isAdmin;
}

export function isAdminMode(): boolean {
  if (!verifiedAdmin) return false;
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(ADMIN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAdminMode(on: boolean): void {
  if (!verifiedAdmin) return;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ADMIN_STORAGE_KEY, on ? '1' : '0');
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT, { detail: on }));
    }
  } catch { /* ignore */ }
}

export function onAdminAccessChange(cb: (isAdmin: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(verifiedAdmin);
  window.addEventListener(ADMIN_ACCESS_EVENT, handler);
  return () => window.removeEventListener(ADMIN_ACCESS_EVENT, handler);
}

export function onAdminModeChange(cb: (on: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(isAdminMode());
  window.addEventListener(ADMIN_EVENT, handler);
  return () => window.removeEventListener(ADMIN_EVENT, handler);
}
