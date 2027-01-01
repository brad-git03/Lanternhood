import './style.css';
import './ui/onboarding.css';
import { ProgressionStore } from './game/save';
import { clearPwaCachesAndReload, mountPwaUpdateBanner } from './ui/pwaUpdate';
import { initNativeAndroid } from './ui/nativeAndroid';
import { showLoginScreen } from './ui/loginScreen';
import { mountMapLoading } from './ui/mapLoading';
import { DUEL_SESSION_KEY } from './server/duelProtocol';

mountPwaUpdateBanner();
initNativeAndroid();
(window as Window & { __APP_BOOTED__?: boolean }).__APP_BOOTED__ = true;
document.getElementById('boot-splash')?.remove();

let staleRecoveryTriggered = false;
const mapLoading = mountMapLoading(() => void recoverStaleAssets());

async function recoverStaleAssets(): Promise<void> {
  if (staleRecoveryTriggered) return;
  staleRecoveryTriggered = true;
  const reloaded = await clearPwaCachesAndReload();
  if (!reloaded) {
    mapLoading.showRetry(
      'Game assets failed to load (possible stale cache after update). Tap below to refresh.',
      () => void clearPwaCachesAndReload(true),
    );
  }
}

async function start(): Promise<void> {
  const store = new ProgressionStore();
  await store.load();
  let titleDuel: Promise<ReturnType<typeof import('./titleDuel')['mountTitleDuel']>> | undefined;
  let leavingTitle = false;
  function openTitleDuel(resume = false) {
    titleDuel ??= import('./titleDuel').then(({ mountTitleDuel }) => mountTitleDuel(mapLoading));
    void titleDuel.then((duel) => {
      if (leavingTitle) return;
      if (resume) duel.resume();
      else duel.open();
    }).catch(() => {
      titleDuel = undefined;
      const status = document.getElementById('login-status');
      if (status) status.textContent = 'Could not open the duel menu. Try again.';
    });
  }
  const activeAccount = await showLoginScreen(store, () => openTitleDuel(), () => {
    try {
      if (sessionStorage.getItem(DUEL_SESSION_KEY)) openTitleDuel(true);
    } catch { /* Session storage may be unavailable. */ }
  });
  leavingTitle = true;
  if (titleDuel) await titleDuel.then((duel) => duel.destroy()).catch(() => {});
  const gameBootPromise = import('./gameBoot');

  const onReady: { showTitle: (() => void) | null } = { showTitle: null };
  await mapLoading.show(
    'home',
    'Home',
    async () => {
      mapLoading.setProgress(8, 'Loading game engine…');
      const { bootGame } = await gameBootPromise;
      mapLoading.setProgress(16, 'Starting renderer…');
      onReady.showTitle = await bootGame(store, activeAccount, mapLoading, recoverStaleAssets);
    },
    { realProgress: true, initialStatus: 'Loading game engine…' },
  );
  onReady.showTitle?.();
}

void start();
