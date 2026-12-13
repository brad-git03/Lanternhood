import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';

const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;
const STALE_RELOAD_KEY = 'lantern:stale-asset-reload';
const STALE_RELOAD_COOLDOWN_MS = 30_000;

export async function clearPwaCachesAndReload(force = false): Promise<boolean> {
  if (import.meta.env.DEV || Capacitor.isNativePlatform() || typeof window === 'undefined') {
    return false;
  }
  if (!force) {
    try {
      const last = Number(window.sessionStorage.getItem(STALE_RELOAD_KEY) || '0');
      if (last && Date.now() - last < STALE_RELOAD_COOLDOWN_MS) return false;
      window.sessionStorage.setItem(STALE_RELOAD_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors in private browsing modes.
    }
  }
  const clearSw = 'serviceWorker' in navigator
    ? navigator.serviceWorker.getRegistrations().then((regs) => Promise.all(regs.map((r) => r.unregister())))
    : Promise.resolve();
  const clearCaches = 'caches' in window
    ? caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
    : Promise.resolve();
  await Promise.allSettled([clearSw, clearCaches]);
  window.location.replace(`${window.location.pathname}?r=${Date.now()}`);
  return true;
}

export function mountPwaUpdateBanner(): void {
  if (
    import.meta.env.DEV
    || Capacitor.isNativePlatform()
    || typeof window === 'undefined'
    || !('serviceWorker' in navigator)
  ) {
    return;
  }

  // Clean up legacy asset cache from before the v2 bump so stale blobs do not consume quota.
  if ('caches' in window) {
    void caches.delete('game-assets-cache').catch(() => {});
  }

  // Only reload when an existing SW controller is replaced by a newer deploy.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  let registered = false;
  const start = () => {
    if (registered) return;
    registered = true;
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        if (hadController) void registration.update();
        window.setInterval(() => {
          if (!document.hidden) void registration.update();
        }, UPDATE_CHECK_INTERVAL_MS);
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) void registration.update();
        });
      },
    });
  };

  // Returning visitors with an existing SW check for updates immediately so a
  // stale shell reloads right away; first-time visitors defer until after load.
  if (hadController || document.readyState === 'complete') {
    start();
  } else {
    window.addEventListener('load', start, { once: true });
  }
}
