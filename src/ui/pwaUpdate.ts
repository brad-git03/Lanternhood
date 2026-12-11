import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';

const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;

export function mountPwaUpdateBanner(): void {
  if (
    import.meta.env.DEV
    || Capacitor.isNativePlatform()
    || typeof window === 'undefined'
    || !('serviceWorker' in navigator)
  ) {
    return;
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
        window.setInterval(() => {
          if (!document.hidden) void registration.update();
        }, UPDATE_CHECK_INTERVAL_MS);
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) void registration.update();
        });
      },
    });
  };

  // Defer SW registration until after initial page load so precaching never
  // competes with first-open game assets on mobile networks.
  if (document.readyState === 'complete') {
    start();
  } else {
    window.addEventListener('load', start, { once: true });
  }
}
