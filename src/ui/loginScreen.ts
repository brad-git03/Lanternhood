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
  completeGuestOnboarding,
  STARTER_HERO_IDS,
  type StarterHeroId,
} from '../sim/progression';
import { deriveStats, ROSTER } from '../sim/troops';
import { openAuthModal, openSaveConflictModal } from './authModals';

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

const RANDOM_NAMES = [
  'Aldric', 'Lyra', 'Kaelen', 'Seraphina', 'Bramwell', 'Vesper',
  'Rowan', 'Isolde', 'Cinder', 'Thane', 'Mira', 'Orin',
];

const IDLE_ROW_SW = DIRECTIONS.indexOf('sw');

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function starterStatsSummary(id: StarterHeroId): { hp: number; atkLabel: string; atkVal: number; critPct: number } {
  const def = ROSTER.find((t) => t.id === id) ?? ROSTER[0];
  const stats = deriveStats(def, { str: 0, agi: 0, vit: 0, dex: 0, int: 0, luk: 0 }, undefined, undefined, undefined, undefined, 1);
  const isMage = def.role === 'mage';
  return {
    hp: stats.maxHp,
    atkLabel: isMage ? 'MATK' : 'ATK',
    atkVal: isMage ? stats.magicAttack : stats.damage,
    critPct: Math.round(stats.critChancePct),
  };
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
          openOnboardingModal(store, root, () => finishToHome(account, false), {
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

      openOnboardingModal(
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
        openOnboardingModal(store, root, () => finishToHome(null));
      });

      root.querySelector<HTMLButtonElement>('#login-new-guest-btn')?.addEventListener('click', async () => {
        if (!window.confirm('Start a brand-new Guest save? Your current local save on this device will be replaced.')) {
          return;
        }
        try {
          await store.reset();
          openOnboardingModal(store, root, () => finishToHome(null));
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

function openOnboardingModal(
  store: ProgressionStore,
  host: HTMLElement,
  onComplete: () => void | Promise<void>,
  options?: { defaultName?: string; accountLabel?: string },
): void {
  const existing = document.getElementById('guest-onboarding-modal') as HTMLDialogElement | null;
  if (existing) existing.remove();

  let selectedIdx = 0;
  let step: 1 | 2 = 1;
  let touchStartX: number | null = null;
  const initialName = (options?.defaultName ?? '').trim().slice(0, 24);
  const saveHintLabel = options?.accountLabel ?? 'saved locally as Guest';

  const dialog = document.createElement('dialog');
  dialog.id = 'guest-onboarding-modal';
  dialog.className = 'pixel-onboarding-dialog';
  dialog.setAttribute('aria-labelledby', 'onboarding-title');

  const cardsMarkup = STARTER_CARDS.map((card, idx) => {
    const stats = starterStatsSummary(card.id);
    return `
      <button
        type="button"
        class="starter-card"
        data-starter-idx="${idx}"
        data-starter-id="${card.id}"
        style="--card-accent:${card.accent}"
        aria-pressed="${idx === 0 ? 'true' : 'false'}"
      >
        <div class="starter-card-stage">
          <span class="starter-card-aura" aria-hidden="true"></span>
          ${spriteSpanMarkup(card.idleSheet)}
        </div>
        <strong class="starter-card-name">${card.name}</strong>
        <span class="starter-card-role">${card.roleLabel}</span>
        <div class="starter-card-stats">
          <span>HP <b>${stats.hp}</b></span>
          <span>${stats.atkLabel} <b>${stats.atkVal}</b></span>
          <span>CRIT <b>${stats.critPct}%</b></span>
        </div>
      </button>
    `;
  }).join('');

  dialog.innerHTML = `
    <div class="pixel-onboarding-frame">
      <header class="pixel-onboarding-header">
        <div class="onboarding-steps" aria-label="Setup steps">
          <span class="onboarding-step-pill" data-step-pill="1">1. Choose Hero</span>
          <span class="onboarding-step-sep" aria-hidden="true">▸</span>
          <span class="onboarding-step-pill" data-step-pill="2">2. Your Name</span>
        </div>
        <h2 id="onboarding-title" class="onboarding-title">Choose Your First Hero</h2>
        <button id="onboarding-close" type="button" class="onboarding-close" aria-label="Back to login">×</button>
      </header>

      <div class="onboarding-body">
        <section id="onboarding-step-1" class="onboarding-pane" aria-label="Character selection">
          <div class="starter-carousel">
            <button id="carousel-prev" type="button" class="carousel-nav-btn" aria-label="Previous hero">◀</button>
            <div id="starter-carousel-track" class="starter-carousel-track" role="listbox" aria-label="Starter heroes">
              ${cardsMarkup}
            </div>
            <button id="carousel-next" type="button" class="carousel-nav-btn" aria-label="Next hero">▶</button>
          </div>
          <div class="starter-carousel-dots" id="starter-carousel-dots" role="tablist" aria-label="Hero slides">
            ${STARTER_CARDS.map((c, idx) => `<button type="button" class="carousel-dot" data-dot-idx="${idx}" aria-label="Select ${c.name}"></button>`).join('')}
          </div>
          <p id="starter-blurb" class="starter-blurb"></p>
        </section>

        <section id="onboarding-step-2" class="onboarding-pane" aria-label="Adventurer name setup" hidden>
          <div class="name-setup-hero">
            <div id="name-setup-sprite" class="name-setup-pedestal"></div>
            <div class="name-setup-hero-meta">
              <strong id="name-setup-hero-name"></strong>
              <span id="name-setup-hero-role"></span>
            </div>
          </div>
          <label class="name-setup-field" for="onboarding-name-input">
            <span>Adventurer Name</span>
            <div class="name-input-row">
              <input
                id="onboarding-name-input"
                type="text"
                maxlength="24"
                autocomplete="nickname"
                placeholder="Enter your name…"
                value="${escapeHtml(initialName)}"
              >
              <button id="onboarding-random-name" type="button" class="onboarding-dice-btn" title="Roll a random fantasy name" aria-label="Random name">🎲</button>
            </div>
            <span class="name-setup-hint"><span id="onboarding-name-count">${initialName.length}</span> / 24 characters · ${escapeHtml(saveHintLabel)}</span>
          </label>
          <p id="onboarding-error" class="onboarding-error" role="alert"></p>
        </section>
      </div>

      <footer class="pixel-onboarding-footer">
        <button id="onboarding-back-btn" type="button" class="onboarding-btn onboarding-btn-secondary">Back</button>
        <button id="onboarding-next-btn" type="button" class="onboarding-btn onboarding-btn-primary">Next: Set Name ▸</button>
      </footer>
    </div>
  `;

  host.appendChild(dialog);

  const $ = <T extends HTMLElement>(id: string) => dialog.querySelector<T>(`#${id}`)!;
  const titleEl = $('onboarding-title');
  const step1El = $('onboarding-step-1');
  const step2El = $('onboarding-step-2');
  const stepPills = [...dialog.querySelectorAll<HTMLElement>('[data-step-pill]')];
  const cards = [...dialog.querySelectorAll<HTMLButtonElement>('.starter-card')];
  const dots = [...dialog.querySelectorAll<HTMLButtonElement>('.carousel-dot')];
  const track = $('starter-carousel-track');
  const blurbEl = $('starter-blurb');
  const nameSpriteEl = $('name-setup-sprite');
  const nameHeroNameEl = $('name-setup-hero-name');
  const nameHeroRoleEl = $('name-setup-hero-role');
  const nameInput = $<HTMLInputElement>('onboarding-name-input');
  const nameCountEl = $('onboarding-name-count');
  const errorEl = $('onboarding-error');
  const backBtn = $<HTMLButtonElement>('onboarding-back-btn');
  const nextBtn = $<HTMLButtonElement>('onboarding-next-btn');

  const syncCarousel = () => {
    const total = STARTER_CARDS.length;
    const prevIdx = (selectedIdx - 1 + total) % total;
    const nextIdx = (selectedIdx + 1) % total;
    const current = STARTER_CARDS[selectedIdx];

    cards.forEach((card, idx) => {
      const isSelected = idx === selectedIdx;
      let pos: 'center' | 'left' | 'right' | 'far' = 'far';
      if (isSelected) pos = 'center';
      else if (idx === prevIdx) pos = 'left';
      else if (idx === nextIdx) pos = 'right';
      card.dataset.pos = pos;
      card.classList.toggle('is-selected', isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
    });

    dots.forEach((dot, idx) => {
      dot.classList.toggle('is-active', idx === selectedIdx);
      dot.setAttribute('aria-selected', String(idx === selectedIdx));
    });

    blurbEl.textContent = current.blurb;
  };

  const syncStep = () => {
    step1El.hidden = step !== 1;
    step2El.hidden = step !== 2;
    stepPills.forEach((pill) => {
      const pNum = Number(pill.dataset.stepPill);
      pill.classList.toggle('is-current', pNum === step);
      pill.classList.toggle('is-done', pNum < step);
    });

    if (step === 1) {
      titleEl.textContent = 'Choose Your First Hero';
      backBtn.textContent = 'Back';
      nextBtn.textContent = 'Next: Set Name ▸';
      errorEl.textContent = '';
      syncCarousel();
    } else {
      const chosen = STARTER_CARDS[selectedIdx];
      titleEl.textContent = 'Name Your Adventurer';
      backBtn.textContent = '◂ Change Hero';
      nextBtn.textContent = 'Enter Home ▸';
      nameSpriteEl.style.setProperty('--card-accent', chosen.accent);
      nameSpriteEl.innerHTML = `<span class="starter-card-aura" aria-hidden="true"></span>${spriteSpanMarkup(chosen.idleSheet, 'is-playing')}`;
      nameHeroNameEl.textContent = chosen.name;
      nameHeroRoleEl.textContent = chosen.roleLabel;
      nameCountEl.textContent = String(nameInput.value.trim().length);
      window.setTimeout(() => nameInput.focus(), 30);
    }
  };

  const move = (delta: number) => {
    selectedIdx = (selectedIdx + delta + STARTER_CARDS.length) % STARTER_CARDS.length;
    syncCarousel();
  };

  $('carousel-prev').addEventListener('click', () => move(-1));
  $('carousel-next').addEventListener('click', () => move(1));

  cards.forEach((card, idx) => {
    card.addEventListener('click', () => {
      selectedIdx = idx;
      syncCarousel();
    });
  });

  dots.forEach((dot, idx) => {
    dot.addEventListener('click', () => {
      selectedIdx = idx;
      syncCarousel();
    });
  });

  track.addEventListener('touchstart', (e) => {
    touchStartX = e.touches[0]?.clientX ?? null;
  }, { passive: true });
  track.addEventListener('touchend', (e) => {
    if (touchStartX === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX;
    const dx = endX - touchStartX;
    touchStartX = null;
    if (Math.abs(dx) >= 36) move(dx < 0 ? 1 : -1);
  }, { passive: true });

  dialog.addEventListener('keydown', (e) => {
    if (step === 1) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); move(1); }
    } else if (step === 2 && e.key === 'Enter' && document.activeElement === nameInput) {
      e.preventDefault();
      nextBtn.click();
    }
  });

  nameInput.addEventListener('input', () => {
    nameCountEl.textContent = String(nameInput.value.trim().length);
    if (errorEl.textContent) errorEl.textContent = '';
  });

  $('onboarding-random-name').addEventListener('click', () => {
    const current = nameInput.value.trim();
    const pool = RANDOM_NAMES.filter((n) => n !== current);
    const pick = pool[Math.floor(Math.random() * pool.length)] ?? RANDOM_NAMES[0];
    nameInput.value = pick;
    nameCountEl.textContent = String(pick.length);
    errorEl.textContent = '';
    nameInput.focus();
  });

  $('onboarding-close').addEventListener('click', () => {
    dialog.close();
    dialog.remove();
  });

  backBtn.addEventListener('click', () => {
    if (step === 1) {
      dialog.close();
      dialog.remove();
    } else {
      step = 1;
      syncStep();
    }
  });

  nextBtn.addEventListener('click', async () => {
    if (step === 1) {
      step = 2;
      syncStep();
      return;
    }
    const rawName = nameInput.value.trim();
    if (!rawName) {
      errorEl.textContent = 'Please enter a name for your adventurer.';
      nameInput.focus();
      return;
    }
    const chosen = STARTER_CARDS[selectedIdx];
    nextBtn.disabled = true;
    try {
      const res = await store.commit((p) => completeGuestOnboarding(p, chosen.id, rawName));
      if (!res.ok) {
        errorEl.textContent = 'Please enter a valid name (1–24 characters).';
        nextBtn.disabled = false;
        return;
      }
      dialog.close();
      dialog.remove();
      await onComplete();
    } catch {
      errorEl.textContent = 'Could not save your profile. Please try again.';
      nextBtn.disabled = false;
    }
  });

  syncStep();
  dialog.showModal();
}
