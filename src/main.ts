import './style.css';
import './ui/onboarding.css';
import { ProgressionStore } from './game/save';
import { mountPwaUpdateBanner } from './ui/pwaUpdate';
import { initNativeAndroid } from './ui/nativeAndroid';
import { showLoginScreen } from './ui/loginScreen';

if (import.meta.env.DEV && window.top === window.self) {
  void import('./ui/mobilePreview').then(({ mountMobilePreviewLauncher }) => mountMobilePreviewLauncher());
}

mountPwaUpdateBanner();
initNativeAndroid();
(window as Window & { __APP_BOOTED__?: boolean }).__APP_BOOTED__ = true;
document.getElementById('boot-splash')?.remove();

async function start(): Promise<void> {
  const store = new ProgressionStore();
  await store.load();
  // Begin preloading Phaser and the game bundle in the background while the player is on the login screen.
  const gameBootPromise = import('./gameBoot');
  const activeAccount = await showLoginScreen(store);
  const { bootGame } = await gameBootPromise;
  await bootGame(store, activeAccount);
}

void start();
