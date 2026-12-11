// Shared Admin Mode & Dev Tools gating.
// In dev builds (npm run dev), dev tools are always available.
// In production builds, dev tools (Admin Mode & Animation QA) are hidden by default
// and can be unlocked for the current browser tab with ?dev=1 (or disabled with ?dev=0).

const ADMIN_STORAGE_KEY = 'lantern.admin';
const DEV_SESSION_KEY = 'lantern.dev';
const ADMIN_EVENT = 'lantern:admin-changed';

export function isDevToolsEnabled(): boolean {
  if (import.meta.env?.DEV) return true;
  if (typeof window === 'undefined') return false;
  try {
    const param = new URLSearchParams(window.location.search).get('dev');
    if (param === '1' || param === 'true') {
      window.sessionStorage.setItem(DEV_SESSION_KEY, '1');
      return true;
    }
    if (param === '0' || param === 'false') {
      window.sessionStorage.removeItem(DEV_SESSION_KEY);
      return false;
    }
    return window.sessionStorage.getItem(DEV_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function isAdminMode(): boolean {
  if (!isDevToolsEnabled()) return false;
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(ADMIN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAdminMode(on: boolean): void {
  if (!isDevToolsEnabled()) return;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ADMIN_STORAGE_KEY, on ? '1' : '0');
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT, { detail: on }));
    }
  } catch { /* ignore */ }
}

export function onAdminModeChange(cb: (on: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(isAdminMode());
  window.addEventListener(ADMIN_EVENT, handler);
  return () => window.removeEventListener(ADMIN_EVENT, handler);
}
