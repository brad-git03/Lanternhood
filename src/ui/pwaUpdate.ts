import { registerSW } from 'virtual:pwa-register';

const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;

export function mountPwaUpdateBanner(): void {
  if (import.meta.env.DEV || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  let toast: HTMLDivElement | null = null;
  let updateSW: ((reloadPage?: boolean) => Promise<void>) | null = null;

  const showToast = () => {
    if (toast) {
      toast.hidden = false;
      return;
    }
    toast = document.createElement('div');
    toast.className = 'pwa-update-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.innerHTML = `
      <span class="pwa-update-text">New game update available</span>
      <button type="button" class="pwa-update-reload">Reload</button>
      <button type="button" class="pwa-update-dismiss" aria-label="Dismiss update notice" title="Later">×</button>
    `;
    toast.querySelector<HTMLButtonElement>('.pwa-update-reload')!.addEventListener('click', () => {
      void updateSW?.(true);
    });
    toast.querySelector<HTMLButtonElement>('.pwa-update-dismiss')!.addEventListener('click', () => {
      if (toast) toast.hidden = true;
    });
    document.body.appendChild(toast);
  };

  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      showToast();
    },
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
}
