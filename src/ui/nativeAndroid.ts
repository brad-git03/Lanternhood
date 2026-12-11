import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { initApkUpdateChecker } from './apkUpdate';

const EXIT_WINDOW_MS = 2000;

let exitToastEl: HTMLDivElement | null = null;
let exitToastTimer: number | undefined;
let lastBackPressMs = 0;

function showExitToast(): void {
  if (!exitToastEl) {
    exitToastEl = document.createElement('div');
    exitToastEl.setAttribute('role', 'status');
    exitToastEl.setAttribute('aria-live', 'polite');
    Object.assign(exitToastEl.style, {
      position: 'fixed',
      left: '50%',
      bottom: 'max(20px, env(safe-area-inset-bottom))',
      transform: 'translateX(-50%)',
      zIndex: '10000',
      padding: '8px 16px',
      borderRadius: '4px',
      border: '2px solid #d59f4d',
      background: 'rgba(18, 13, 22, 0.94)',
      color: '#f6ead4',
      font: '600 13px/1.2 "Pixelify Sans", ui-sans-serif, system-ui, sans-serif',
      boxShadow: '0 6px 20px rgba(0, 0, 0, 0.7)',
      pointerEvents: 'none',
      transition: 'opacity 180ms ease',
    });
    exitToastEl.textContent = 'Press Back again to exit';
    document.body.append(exitToastEl);
  }
  exitToastEl.style.opacity = '1';
  if (exitToastTimer !== undefined) window.clearTimeout(exitToastTimer);
  exitToastTimer = window.setTimeout(() => {
    if (exitToastEl) exitToastEl.style.opacity = '0';
    exitToastTimer = undefined;
  }, EXIT_WINDOW_MS);
}

/**
 * Configures native Android behavior when running inside the Capacitor APK:
 * - Marks the document with `is-native-android`
 * - Intercepts the Android hardware Back button to close open modals first,
 *   requiring a second press within 2 seconds to exit the app.
 */
export function initNativeAndroid(): void {
  if (!Capacitor.isNativePlatform()) return;

  document.documentElement.classList.add('is-native-android');

  void App.addListener('backButton', () => {
    const openDialogs = Array.from(
      document.querySelectorAll<HTMLDialogElement>('dialog[open]:not(.map-loading)'),
    );
    if (openDialogs.length > 0) {
      const topDialog = openDialogs[openDialogs.length - 1];
      const cancelEvent = new Event('cancel', { cancelable: true });
      if (topDialog.dispatchEvent(cancelEvent)) {
        topDialog.close();
      }
      lastBackPressMs = 0;
      return;
    }

    const now = Date.now();
    if (now - lastBackPressMs <= EXIT_WINDOW_MS) {
      void App.exitApp();
      return;
    }
    lastBackPressMs = now;
    showExitToast();
  });

  initApkUpdateChecker();
}
