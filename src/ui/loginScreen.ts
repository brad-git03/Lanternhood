import { isNativeApp } from '../platform';
import { LATEST_APK_DOWNLOAD_URL } from './apkUpdate';
import './loginScreen.css';
import LOGIN_BG_URL from '../../assets/ui/login-bg.webp';
import LOGIN_BG_VIDEO_URL from '../../assets/ui/login-bg.mp4';
import WARDEN_IDLE_URL from '../../assets/characters/lantern-warden/modular/lantern-warden-body-idle-4dir.png';
import WIZARD_IDLE_URL from '../../assets/characters/wizard/source/blender/out/wizard-preview-idle-4dir.png';
import PRIEST_IDLE_URL from '../../assets/characters/priest/source/blender/out/priest-preview-idle-4dir.png';
import ROGUE_IDLE_URL from '../../assets/characters/rogue/modular/rogue-body-idle-4dir.png';
import {
  getCurrentAccount,
  handleAuthUrlCallback,
  isSupabaseConfigured,
  signOutAccount,
  type AuthAccount,
} from '../auth/authService';
import {
  cloudSync,
  fetchCloudSave,
  savesSubstantiallyDiffer,
  summarizeSave,
  uploadCloudSave,
} from '../auth/cloudSave';
import {
  fetchAccountResetAt,
  fetchServerResetState,
  reconcileAccountReset,
  reconcileGlobalWipe,
} from '../auth/progressReset';
import type { ProgressionStore } from '../game/save';
import { DIRECTIONS } from '../sim/clips';
import {
  STARTER_HERO_IDS,
  type StarterHeroId,
} from '../sim/progression';
import { openAuthModal, openSaveConflictModal } from './authModals';
import { openCharacterSelect } from './characterSelect';

interface StarterCardDef {
  id: StarterHeroId;
  name: string;
  roleLabel: string;
  accent: string;
  blurb: string;
  idleSheet: string;
}

const STARTER_CARDS: readonly StarterCardDef[] = [
  {
    id: 'warden',
    name: 'Lantern Warden',
    roleLabel: 'Melee · Tank',
    accent: '#f0b84c',
    blurb: 'Stalwart frontliner who shields allies with lantern-forged steel.',
    idleSheet: WARDEN_IDLE_URL,
  },
  {
    id: 'wizard',
    name: 'Wizard',
    roleLabel: 'Mage · AoE Burst',
    accent: '#59b8ff',
    blurb: 'Commands firebolts and storm rain to shatter clustered foes.',
    idleSheet: WIZARD_IDLE_URL,
  },
  {
    id: 'priest',
    name: 'Priest',
    roleLabel: 'Mage · Healer',
    accent: '#9cf0a4',
    blurb: 'Mends wounded allies and smites the undead with radiant light.',
    idleSheet: PRIEST_IDLE_URL,
  },
  {
    id: 'rogue',
    name: 'Rogue',
    roleLabel: 'Melee · Crit Striker',
    accent: '#e07aff',
    blurb: 'Strikes swiftly from the shadows with lethal critical precision.',
    idleSheet: ROGUE_IDLE_URL,
  },
];

const IDLE_ROW_SW = DIRECTIONS.indexOf('sw');

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function spriteSpanMarkup(sheetUrl: string, extraClass = ''): string {
  const cols = sheetUrl === WIZARD_IDLE_URL || sheetUrl === PRIEST_IDLE_URL ? 6 : 4;
  return `<span class="starter-idle-sprite ${extraClass}" aria-hidden="true" style="--sheet:url('${sheetUrl}');--frames:${cols};--row:${IDLE_ROW_SW};--duration:720ms"></span>`;
}

/**
 * Displays the full-screen login with a looping video background, supporting
 * Supabase email/username accounts (Sign Up, Email Verification, Sign In,
 * Password Reset, Cloud Save Sync) alongside Local Guest Mode.
 * Resolves with the signed-in AuthAccount, or null when playing as a Local Guest.
 */
export function showLoginScreen(store: ProgressionStore): Promise<AuthAccount | null> {
  return new Promise<AuthAccount | null>((resolve) => {
    const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0';
    const root = document.createElement('section');
    root.id = 'login-screen';
    root.className = 'login-screen';
    root.setAttribute('aria-label', 'The Last Lantern Sign In');

    let activeAccount: AuthAccount | null = null;
    let topBanner: { text: string; tone: 'ok' | 'error' } | null = null;
    let mounted = false;

    const finishToHome = (account: AuthAccount | null, enableCloudSync = true) => {
      if (account && enableCloudSync) {
        cloudSync.start(account.userId, store);
      } else {
        cloudSync.stop();
      }
      const video = root.querySelector<HTMLVideoElement>('.login-bg-video');
      root.classList.add('is-leaving');
      window.setTimeout(() => {
        video?.pause();
        root.remove();
        resolve(account);
      }, 280);
    };

    const enterWithAccount = async (account: AuthAccount, statusEl?: HTMLElement) => {
      if (statusEl) {
        statusEl.textContent = 'Checking cloud save…';
        statusEl.dataset.tone = '';
      }

      const [cloudRes, accountResetRes] = await Promise.all([
        fetchCloudSave(account.userId),
        fetchAccountResetAt(account.userId),
      ]);
      if (!cloudRes.ok) {
        if (statusEl) {
          statusEl.textContent = `Could not check cloud saves. Playing locally with sync paused. ${cloudRes.error}`;
          statusEl.dataset.tone = 'error';
        }
        if (store.state.onboarded) {
          finishToHome(account, false);
        } else {
          openCharacterSelect(store, root, () => finishToHome(account, false), {
            defaultName: account.username,
            accountLabel: `sync paused for @${account.username}`,
          });
        }
        return;
      }

      const cloudRecord = cloudRes.record;
      if (accountResetRes.ok) {
        const accountReset = await reconcileAccountReset(
          account.userId,
          store,
          Boolean(cloudRecord),
          accountResetRes.resetAt,
        );
        if (accountReset.wiped && accountReset.notice && statusEl) {
          statusEl.textContent = accountReset.notice;
          statusEl.dataset.tone = 'ok';
        }
      }

      const localState = store.state;

      if (cloudRecord) {
        if (savesSubstantiallyDiffer(localState, cloudRecord.data)) {
          const choice = await openSaveConflictModal({
            host: root,
            mode: 'conflict',
            username: account.username,
            local: summarizeSave(localState),
            cloud: summarizeSave(cloudRecord.data, cloudRecord.updatedAt),
          });
          if (choice === 'cloud') {
            await store.commit(() => ({ ok: true, state: cloudRecord.data }));
          } else {
            await uploadCloudSave(account.userId, store.state);
          }
        } else {
          await store.commit(() => ({ ok: true, state: cloudRecord.data }));
        }
        finishToHome(account);
        return;
      }

      // No cloud save exists yet for this account.
      if (localState.onboarded) {
        const choice = await openSaveConflictModal({
          host: root,
          mode: 'link-guest',
          username: account.username,
          local: summarizeSave(localState),
        });
        if (choice === 'local') {
          await uploadCloudSave(account.userId, store.state);
          finishToHome(account);
          return;
        }
        // Start fresh for this new account.
        await store.reset();
      }

      openCharacterSelect(
        store,
        root,
        async () => {
          await uploadCloudSave(account.userId, store.state);
          finishToHome(account);
        },
        {
          defaultName: account.username,
          accountLabel: `synced to @${account.username}`,
        },
      );
    };

    const renderScreen = () => {
      const state = store.state;
      const isReturningGuest = Boolean(state.onboarded);
      const authReady = isSupabaseConfigured();
      const leadId = (STARTER_HERO_IDS as readonly string[]).includes(state.starterHeroId ?? '')
        ? (state.starterHeroId as StarterHeroId)
        : (STARTER_HERO_IDS as readonly string[]).includes(state.activeParty[0] ?? '')
          ? (state.activeParty[0] as StarterHeroId)
          : 'warden';
      const leadCard = STARTER_CARDS.find((c) => c.id === leadId) ?? STARTER_CARDS[0];

      root.innerHTML = `
        <div class="login-bg-stage" aria-hidden="true" style="background-image:url('${LOGIN_BG_URL}')">
          <video class="login-bg-video" autoplay muted loop playsinline preload="none" disablepictureinpicture></video>
          <div class="login-bg-vignette"></div>
        </div>

        <div class="login-content">
          <header class="login-brand">
            <span class="login-brand-eyebrow">LANTERNHOLD CHRONICLES</span>
            <h1 class="login-brand-title">THE LAST LANTERN</h1>
            <p class="login-brand-sub">Keep the flame alive through crypt, wilds, and town.</p>
          </header>

          <div class="login-panel" role="region" aria-label="Sign in options">
            ${topBanner ? `
              <div class="login-verified-banner" data-tone="${topBanner.tone}" role="status">
                ${escapeHtml(topBanner.text)}
              </div>
            ` : ''}

            ${activeAccount ? `
              <div class="login-returning-banner is-cloud">
                <div class="login-returning-sprite">${spriteSpanMarkup(leadCard.idleSheet, 'is-playing is-compact')}</div>
                <div class="login-returning-meta">
                  <span class="login-returning-tag is-cloud">VERIFIED ACCOUNT · CLOUD SYNC</span>
                  <strong class="login-returning-name">@${escapeHtml(activeAccount.username)}</strong>
                  <span class="login-returning-uid">${escapeHtml(activeAccount.email)}</span>
                </div>
              </div>
              <button id="login-account-continue-btn" type="button" class="login-btn login-btn-primary">
                <span>Continue as @${escapeHtml(activeAccount.username)}</span>
              </button>
              <div class="login-secondary-row">
                <button id="login-signout-btn" type="button" class="login-btn login-btn-ghost">Sign Out</button>
                <button id="login-import-btn" type="button" class="login-btn login-btn-ghost">Import Save</button>
              </div>
            ` : `
              ${authReady ? `
                <div class="login-account-row">
                  <button id="login-signin-btn" type="button" class="login-btn login-btn-primary">
                    <span>Sign In</span>
                  </button>
                  <button id="login-signup-btn" type="button" class="login-btn login-btn-ghost">
                    <span>Create Account</span>
                  </button>
                </div>
                <p class="login-local-note">Create an account with email verification to back up your progress to the cloud.</p>
              ` : ''}

              <div class="login-divider" aria-hidden="true"><span>${authReady ? 'OR PLAY AS GUEST' : 'LOCAL GUEST MODE'}</span></div>

              ${isReturningGuest ? `
                <div class="login-returning-banner">
                  <div class="login-returning-sprite">${spriteSpanMarkup(leadCard.idleSheet, 'is-playing is-compact')}</div>
                  <div class="login-returning-meta">
                    <span class="login-returning-tag">LOCAL GUEST SAVE</span>
                    <strong class="login-returning-name">${escapeHtml(state.playerName)}</strong>
                    <span class="login-returning-uid">UID #${escapeHtml(state.playerUid)}</span>
                  </div>
                </div>
                <button id="login-continue-btn" type="button" class="login-btn ${authReady ? 'login-btn-ghost' : 'login-btn-primary'}">
                  <span>Continue as ${escapeHtml(state.playerName)}</span>
                </button>
                <div class="login-secondary-row">
                  <button id="login-new-guest-btn" type="button" class="login-btn login-btn-ghost">New Guest</button>
                  <button id="login-import-btn" type="button" class="login-btn login-btn-ghost">Import Save</button>
                </div>
              ` : `
                <button id="login-guest-btn" type="button" class="login-btn ${authReady ? 'login-btn-ghost' : 'login-btn-primary'}">
                  <span>Play Game as Guest</span>
                </button>
                <p class="login-local-note">Guest progress saves locally on this device. You can link it to an account anytime.</p>
                <div class="login-secondary-row">
                  <button id="login-import-btn" type="button" class="login-btn login-btn-ghost">Import Save Backup</button>
                </div>
              `}
            `}

            <div class="login-divider login-divider-social" aria-hidden="true"><span>SOCIAL SIGN IN</span></div>

            <div class="login-oauth-row">
              <button type="button" class="login-btn login-btn-oauth" disabled title="Google OAuth sign-in is coming soon">
                <span class="login-oauth-icon" aria-hidden="true">G</span>
                <span>Google</span>
                <span class="login-soon-pill">Soon</span>
              </button>
              <button type="button" class="login-btn login-btn-oauth" disabled title="Discord OAuth sign-in is coming soon">
                <span class="login-oauth-icon" aria-hidden="true">D</span>
                <span>Discord</span>
                <span class="login-soon-pill">Soon</span>
              </button>
            </div>

            <p id="login-status" class="login-status" role="status"></p>
            <input id="login-import-file" type="file" accept="application/json,.json" hidden>
          </div>

          <footer class="login-footer">
            <span>v${escapeHtml(appVersion)} · ${activeAccount ? `Signed in as @${escapeHtml(activeAccount.username)}` : (authReady ? 'Cloud & Guest Mode' : 'Local Guest Mode')}</span>
            ${isNativeApp() ? '' : `
              <a class="login-apk-link" href="${LATEST_APK_DOWNLOAD_URL}" target="_blank" rel="noopener noreferrer">
                Download Android APK
              </a>
            `}
          </footer>
        </div>
      `;

      const statusEl = root.querySelector<HTMLElement>('#login-status')!;
      const importFile = root.querySelector<HTMLInputElement>('#login-import-file')!;
      const video = root.querySelector<HTMLVideoElement>('.login-bg-video')!;
      video.muted = true;
      const playBackgroundVideo = () => {
        const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const saveData = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
        if (reducedMotion || saveData) return;
        const start = () => {
          if (!root.isConnected || root.classList.contains('is-leaving')) return;
          if (!video.getAttribute('src')) {
            video.src = LOGIN_BG_VIDEO_URL;
            video.load();
          }
          void video.play().catch(() => video.classList.remove('is-playing'));
        };
        window.requestAnimationFrame(() => window.setTimeout(start, 120));
      };
      video.addEventListener('playing', () => {
        video.classList.toggle('is-playing', !video.paused);
      });
      video.addEventListener('error', () => video.classList.remove('is-playing'));

      root.querySelector<HTMLButtonElement>('#login-account-continue-btn')?.addEventListener('click', () => {
        if (!activeAccount) return;
        void enterWithAccount(activeAccount, statusEl);
      });

      root.querySelector<HTMLButtonElement>('#login-signout-btn')?.addEventListener('click', async () => {
        statusEl.textContent = 'Signing out…';
        statusEl.dataset.tone = '';
        await signOutAccount();
        cloudSync.stop();
        activeAccount = null;
        topBanner = { text: 'Signed out. Your local save remains on this device.', tone: 'ok' };
        renderScreen();
      });

      root.querySelector<HTMLButtonElement>('#login-signin-btn')?.addEventListener('click', () => {
        openAuthModal({
          host: root,
          initialView: 'signin',
          onSignedIn: (account) => {
            activeAccount = account;
            topBanner = null;
            renderScreen();
            void enterWithAccount(account, root.querySelector<HTMLElement>('#login-status') ?? undefined);
          },
        });
      });

      root.querySelector<HTMLButtonElement>('#login-signup-btn')?.addEventListener('click', () => {
        openAuthModal({
          host: root,
          initialView: 'signup',
          onSignedIn: (account) => {
            activeAccount = account;
            topBanner = null;
            renderScreen();
            void enterWithAccount(account, root.querySelector<HTMLElement>('#login-status') ?? undefined);
          },
        });
      });

      root.querySelector<HTMLButtonElement>('#login-continue-btn')?.addEventListener('click', () => {
        finishToHome(null);
      });

      root.querySelector<HTMLButtonElement>('#login-guest-btn')?.addEventListener('click', () => {
        openCharacterSelect(store, root, () => finishToHome(null));
      });

      root.querySelector<HTMLButtonElement>('#login-new-guest-btn')?.addEventListener('click', async () => {
        if (!window.confirm('Start a brand-new Guest save? Your current local save on this device will be replaced.')) {
          return;
        }
        try {
          await store.reset();
          openCharacterSelect(store, root, () => finishToHome(null));
        } catch {
          statusEl.textContent = 'Could not reset local save.';
          statusEl.dataset.tone = 'error';
        }
      });

      root.querySelector<HTMLButtonElement>('#login-import-btn')?.addEventListener('click', () => {
        importFile.value = '';
        importFile.click();
      });

      importFile.addEventListener('change', async () => {
        const file = importFile.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const res = await store.importJson(text);
          if (res.ok) {
            if (activeAccount) {
              await uploadCloudSave(activeAccount.userId, store.state);
            }
            statusEl.textContent = 'Save imported! Entering Lanternhold…';
            statusEl.dataset.tone = 'ok';
            window.setTimeout(() => finishToHome(activeAccount), 320);
          } else {
            statusEl.textContent = res.error;
            statusEl.dataset.tone = 'error';
          }
        } catch {
          statusEl.textContent = 'Could not read that save file.';
          statusEl.dataset.tone = 'error';
        }
      });

      if (!mounted) {
        document.body.appendChild(root);
        mounted = true;
      }
      playBackgroundVideo();
    };

    const boot = async () => {
      const callback = await handleAuthUrlCallback();
      if (callback.kind === 'verified') {
        activeAccount = callback.account;
        topBanner = { text: callback.message, tone: 'ok' };
      } else if (callback.kind === 'error') {
        activeAccount = await getCurrentAccount();
        topBanner = { text: callback.message, tone: 'error' };
      } else {
        activeAccount = await getCurrentAccount();
      }

      if (isSupabaseConfigured()) {
        const resetRes = await fetchServerResetState();
        if (resetRes.ok) {
          const reconciled = await reconcileGlobalWipe(store, resetRes.state, {
            hadSession: Boolean(activeAccount),
            signOutLocal: () => signOutAccount('local'),
          });
          if (reconciled.wiped) {
            activeAccount = null;
            if (reconciled.notice && (!topBanner || topBanner.tone !== 'error')) {
              topBanner = { text: reconciled.notice, tone: 'ok' };
            }
          }
        }
      }

      renderScreen();

      if (callback.kind === 'recovery') {
        openAuthModal({
          host: root,
          initialView: 'reset-password',
          initialBanner: { text: 'Enter a new password for your account below.', tone: 'ok' },
          onSignedIn: (account) => {
            activeAccount = account;
            renderScreen();
          },
          onPasswordUpdated: async () => {
            activeAccount = await getCurrentAccount();
            topBanner = { text: 'Password updated! You can now continue into Lanternhold.', tone: 'ok' };
            renderScreen();
          },
        });
      }
    };

    void boot();
  });
}
