import DUMMY_TEST_ICON from '../../assets/monsters/training-dummy/training-dummy-idle.png';
import type { CryptScene } from '../game/CryptScene';
import type { OverworldScene } from '../game/OverworldScene';
import { getItemIconUrl, CRYSTAL_FRAGMENT_URLS, GRAVE_MARK_URL, MENU_ICON_URLS, MVP_URL } from '../game/assets';
import type { ProgressionStore } from '../game/save';
import { combatPowerBreakdown } from '../sim/combatPower';
import { summarizeUnseenEquipUpgrades } from '../sim/equipUpgrade';
import { countClaimableJournalTasks, getRankTier } from '../sim/adventurerRank';
import { HUD_SCALE_DEFAULT, HUD_SCALE_MAX, HUD_SCALE_MIN, resetTutorialForReplay, setHudScale, setPlayerName, setCrispZoom, setRaidsDisabled, setShowFps, setSound, type SoundSettings } from '../sim/progression';
import { onDevConfigChange } from '../sim/devConfig';
import { featureLockTooltip, resolveFeatureVisibility, type DockFeatureId } from '../sim/featureGates';
import type { FieldStage } from '../sim/fieldStages';
import { isDevToolsEnabled } from './admin';
import { sound } from '../game/audio';
import { mountEnchantModal } from './enchantModal';
import { getPortraitStyle } from './partyCards';
import type { Location } from './overworld';
import { mountWorldMap } from './worldMap';
import { mountMinimap } from './minimap';
import { mountMonsterAlbum } from './monsterCards';
import { isSupabaseConfigured, signOutAccount, type AuthAccount } from '../auth/authService';
import { cloudSync, uploadCloudSave } from '../auth/cloudSave';
import { openAuthModal } from './authModals';
import { UI_ICONS } from './icons';

export interface FloatingHudOptions {
  appRoot: HTMLElement;
  scene: CryptScene;
  world?: OverworldScene;
  store: ProgressionStore;
  getLocation: () => Location;
  getActiveFieldStage?: () => FieldStage;
  isWorldReady: () => boolean;
  onTravel: (id: Location, stage?: FieldStage) => void;
  onZoom: (zoom: number | 'auto') => void;
  onOpenDevPanel?: () => void;
  onOpenJournal?: () => void;
  onReplayTutorial?: () => void;
  getAccount?: () => AuthAccount | null;
  onAccountChange?: (account: AuthAccount | null) => void;
}

export interface FloatingHudHandle {
  topBar: HTMLElement;
  refresh: () => void;
}

export function mountFloatingHud({
  appRoot,
  scene,
  world,
  store,
  getLocation,
  getActiveFieldStage,
  isWorldReady,
  onTravel,
  onZoom,
  onOpenDevPanel,
  onOpenJournal,
  onReplayTutorial,
  getAccount,
  onAccountChange,
}: FloatingHudOptions): FloatingHudHandle {
  const bar = document.createElement('div');
  bar.id = 'floating-top-hud';
  bar.className = 'floating-top-hud';
  bar.innerHTML = `
    <section class="player-hud-card" aria-label="Player status">
      <div class="fh-avatar" aria-hidden="true"><span id="fh-avatar">X</span></div>
      <div class="fh-info">
        <div class="fh-identity">
          <strong class="fh-name" id="fh-name">Xynezak</strong>
          <span class="fh-uid" id="fh-uid">UID #000000</span>
        </div>
        <span class="fh-rank" id="fh-rank">Adventurer Rank 1</span>
        <div class="fh-meta">
          <span class="fh-cp" id="fh-cp">CP 0</span>
          <span class="fh-fps" id="fh-fps" data-tier="good" title="Gameplay frame rate">
            <i aria-hidden="true"></i>
            <b id="fh-fps-val">-- FPS</b>
          </span>
          <span class="fh-marks" title="Grave Marks">
            <img src="${GRAVE_MARK_URL}" width="14" height="14" alt="">
            <b id="fh-marks">0</b>
          </span>
        </div>
      </div>
    </section>

    <div class="mobile-menu-scrim" hidden></div>
    <nav class="mobile-quick-dock" aria-label="Quick actions">
      <button id="mobile-menu-toggle" class="dock-icon-btn" type="button" aria-label="Menu" data-tooltip="Menu" aria-expanded="false" aria-controls="floating-game-menu">
        <span class="mobile-menu-symbol" aria-hidden="true"></span>
        <span class="mobile-dock-label">Menu</span>
        <span id="mobile-menu-upgrade-dot" class="equip-upgrade-dot" aria-label="New stronger equipment" hidden></span>
      </button>
    </nav>
    <nav id="floating-game-menu" class="floating-nav-dock" aria-label="Game menu" hidden>
      <div class="mobile-menu-header">
        <strong>Game Menu</strong>
        <button id="mobile-menu-close" type="button" aria-label="Close game menu">×</button>
      </div>
      <section class="menu-section" data-menu-section="quick">
        <h3 class="menu-section-title">Quick Access</h3>
        <div class="menu-section-grid" data-menu-grid="quick">
          <button id="floating-home-btn" class="dock-icon-btn" type="button" aria-label="Home" data-tooltip="Home">
            <img src="${MENU_ICON_URLS.home}" width="28" height="28" alt="">
          </button>
          <button id="floating-map-btn" class="dock-icon-btn" type="button" aria-label="Map" data-tooltip="Map" aria-haspopup="dialog" disabled>
            <img src="${MENU_ICON_URLS.map}" width="28" height="28" alt="">
          </button>
          <button id="floating-troops-btn" class="dock-icon-btn" type="button" aria-label="Troops" data-tooltip="Troops" aria-haspopup="dialog">
            <img src="${MENU_ICON_URLS.troops}" width="28" height="28" alt="">
            <span id="floating-troops-badge" class="floating-badge">3/6</span>
            <span id="floating-troops-upgrade-dot" class="equip-upgrade-dot" aria-label="New stronger equipment" hidden></span>
          </button>
          <button id="floating-bag-btn" class="dock-icon-btn" type="button" aria-label="Bag" data-tooltip="Bag" aria-haspopup="dialog">
            <img src="${MENU_ICON_URLS.bag}" width="28" height="28" alt="">
            <span id="floating-bag-badge" class="floating-badge" hidden>0</span>
          </button>
        </div>
      </section>
      <section class="menu-section" data-menu-section="shop">
        <h3 class="menu-section-title">Shop &amp; Summon</h3>
        <div class="menu-section-grid" data-menu-grid="shop">
          <button id="floating-summon-btn" class="dock-icon-btn highlight" type="button" aria-label="Lantern Rite summon" data-tooltip="Summon" aria-haspopup="dialog" aria-controls="summon-modal">
            <img src="${MENU_ICON_URLS.summon}" width="28" height="28" alt="">
          </button>
          <button id="floating-shop-btn" class="dock-icon-btn highlight" type="button" aria-label="Shop" data-tooltip="Shop" aria-haspopup="dialog" aria-controls="shop-modal">
            <img src="${MENU_ICON_URLS.shop}" width="28" height="28" alt="">
          </button>
        </div>
      </section>
      <section class="menu-section" data-menu-section="battle">
        <h3 class="menu-section-title">Battle</h3>
        <div class="menu-section-grid" data-menu-grid="battle">
          <button id="floating-raids-btn" class="dock-icon-btn" type="button" aria-label="Raids" data-tooltip="Raids" aria-haspopup="dialog">
            <img src="${MENU_ICON_URLS.raid}" width="28" height="28" alt="">
            <span id="floating-raids-badge" class="floating-badge" hidden>0</span>
          </button>
          <button id="floating-boss-raid-btn" class="dock-icon-btn" type="button" aria-label="Boss Raid" data-tooltip="Boss Raid" aria-haspopup="dialog">
            <img src="${MVP_URL}" width="28" height="28" alt="">
          </button>
          <button id="floating-guild-war-btn" class="dock-icon-btn" type="button" aria-label="Guild War" data-tooltip="Guild War" aria-haspopup="dialog">
            <img src="${CRYSTAL_FRAGMENT_URLS.cyan}" width="28" height="28" alt="">
          </button>
          <button id="floating-battle-arena-btn" class="dock-icon-btn" type="button" aria-label="Battle Arena" data-tooltip="Battle Arena" aria-haspopup="dialog" aria-controls="battle-arena" disabled>
            <img src="${MENU_ICON_URLS.equipment}" width="28" height="28" alt="">
          </button>
          <button id="floating-dummy-test-btn" class="dock-icon-btn" type="button" aria-label="Dummy Test" data-tooltip="Dummy Test">
            <span class="dummy-test-dock-icon" style="background-image: url('${DUMMY_TEST_ICON}')" aria-hidden="true"></span>
          </button>
        </div>
      </section>
      <section class="menu-section" data-menu-section="character">
        <h3 class="menu-section-title">Character &amp; Town</h3>
        <div class="menu-section-grid" data-menu-grid="character">
          <button id="floating-journal-btn" class="dock-icon-btn" type="button" aria-label="Adventurer's Journal" data-tooltip="Journal" aria-haspopup="dialog" aria-controls="rank-journal-modal">
            <span class="dock-journal-glyph" aria-hidden="true">📜</span>
            <span id="floating-journal-badge" class="floating-badge" hidden>0</span>
          </button>
          <button id="floating-workers-btn" class="dock-icon-btn" type="button" aria-label="Workers" data-tooltip="Workers" aria-haspopup="dialog" aria-controls="workers-modal" hidden>
            <img src="${MENU_ICON_URLS.worker}" width="28" height="28" alt="">
            <span id="floating-workers-badge" class="floating-badge" hidden>0</span>
          </button>
          <button id="floating-enchant-btn" class="dock-icon-btn" type="button" aria-label="Arcane Enchanting Altar" data-tooltip="Enchanting" aria-haspopup="dialog" aria-controls="enchant-modal">
            <img src="${getItemIconUrl('verdant-rune-stone')}" width="28" height="28" alt="">
          </button>
          <button id="floating-monster-album-btn" class="dock-icon-btn" type="button" aria-label="Monster Album" data-tooltip="Monster Album" aria-haspopup="dialog" aria-controls="monster-album">
            <span class="monster-dock-icon" aria-hidden="true">✦</span>
          </button>
          <button id="floating-status-btn" class="dock-icon-btn" type="button" aria-label="Status" data-tooltip="Status" aria-haspopup="dialog">
            <img src="${MENU_ICON_URLS.status}" width="28" height="28" alt="">
          </button>
        </div>
      </section>
      <section class="menu-section" data-menu-section="system">
        <h3 class="menu-section-title">System</h3>
        <div class="menu-section-grid" data-menu-grid="system">
          <button id="floating-settings-btn" class="dock-icon-btn" type="button" aria-label="Settings" data-tooltip="Settings" aria-haspopup="dialog">
            <img src="${MENU_ICON_URLS.settings}" width="28" height="28" alt="">
          </button>
          <button id="floating-dev-panel-btn" class="dock-icon-btn dev-panel-dock-btn" type="button" aria-label="Developer Control Panel" data-tooltip="Dev Panel" aria-haspopup="dialog" ${isDevToolsEnabled() ? '' : 'hidden'}>
            <span class="dev-dock-icon" aria-hidden="true">DEV</span>
          </button>
          <button id="floating-fullscreen-btn" class="dock-icon-btn mobile-only-dock-btn" type="button" aria-label="Fullscreen" data-tooltip="Fullscreen" aria-pressed="false">
            ${UI_ICONS.fullscreen}
          </button>
        </div>
      </section>
    </nav>
  `;
  appRoot.prepend(bar);
  new ResizeObserver(() => {
    const top = Number.parseFloat(getComputedStyle(bar).top);
    appRoot.style.setProperty('--floating-hud-bottom', `${top + bar.offsetHeight + 8}px`);
  }).observe(bar);

  const modals = document.createElement('div');
  modals.innerHTML = `
    <dialog id="settings-modal" class="dungeon-dialog select-dialog" aria-labelledby="settings-title">
      <div class="scroll-sheet">
        <h2 id="settings-title">Settings</h2>
        <p class="select-sub">Player Profile &amp; Display</p>
        <div class="settings-form">
          <label class="settings-field">
            <span>Player Name</span>
            <input id="settings-name-input" type="text" maxlength="24" placeholder="Enter name">
          </label>
          <div class="settings-uid-row">
            <span>Player UID</span>
            <strong id="settings-uid-val">UID #000000</strong>
          </div>
          <label class="settings-field">
            <span>Crypt Zoom</span>
            <select id="settings-zoom-select">
              <option value="auto">Auto</option>
              <option value="1">1×</option>
              <option value="2">2×</option>
              <option value="3">3×</option>
            </select>
          </label>
          <div class="settings-field">
            <div class="settings-field-head">
              <span>HUD Size (Party &amp; Skills)</span>
              <strong id="settings-hud-scale-val">100%</strong>
            </div>
            <div class="settings-range-row">
              <input id="settings-hud-scale" type="range" min="${Math.round(HUD_SCALE_MIN * 100)}" max="${Math.round(HUD_SCALE_MAX * 100)}" step="5" value="${Math.round(HUD_SCALE_DEFAULT * 100)}" aria-label="HUD Size (Party and Skills)">
              <button id="settings-hud-scale-reset" type="button" class="settings-mini-btn">Reset</button>
            </div>
          </div>
          <label class="settings-toggle-row">
            <span>Disable Home Raids</span>
            <input id="settings-raids-disabled" type="checkbox">
          </label>
          <label class="settings-toggle-row">
            <span>Show FPS Counter</span>
            <input id="settings-show-fps" type="checkbox">
          </label>
          <label class="settings-toggle-row" title="Renders 125%, 150% and 250% map zoom at the next whole zoom, then shrinks it. Every pixel is the same size, but it draws up to 2.6× more pixels.">
            <span>Sharp Pixels at 125–250% Zoom (slower)</span>
            <input id="settings-crisp-zoom" type="checkbox">
          </label>
          <fieldset class="settings-sound">
            <legend>Sound</legend>
            ${(['master', 'effects', 'music', 'ui'] as const).map((k) => `
            <div class="settings-field">
              <div class="settings-field-head">
                <span>${{ master: 'Master Volume', effects: 'Game Effects', music: 'Music', ui: 'Interface' }[k]}</span>
                <strong id="settings-sound-${k}-val">0%</strong>
              </div>
              <div class="settings-range-row">
                <input id="settings-sound-${k}" type="range" min="0" max="100" step="5" aria-label="${{ master: 'Master volume', effects: 'Game effects volume', music: 'Music volume', ui: 'Interface volume' }[k]}">
              </div>
            </div>`).join('')}
            <label class="settings-toggle-row">
              <span>Mute All Sound</span>
              <input id="settings-sound-muted" type="checkbox">
            </label>
          </fieldset>
          <fieldset class="settings-sound settings-save-data" id="settings-account-section">
            <legend>Account &amp; Cloud Sync</legend>
            <p class="settings-save-note" id="settings-account-summary">Local Guest Mode</p>
            <div class="settings-save-actions" id="settings-account-actions">
              <button id="settings-sync-now" type="button" class="settings-mini-btn" hidden>Sync Cloud Save</button>
              <button id="settings-sign-out" type="button" class="settings-mini-btn settings-danger-btn" hidden>Sign Out</button>
              <button id="settings-sign-in" type="button" class="settings-mini-btn" hidden>Sign In</button>
              <button id="settings-sign-up" type="button" class="settings-mini-btn" hidden>Create Account</button>
            </div>
          </fieldset>
          <fieldset class="settings-sound settings-save-data">
            <legend>Beginner Guide &amp; Save Data</legend>
            <p class="settings-save-note">Progress is saved locally in this browser. Export a backup to transfer devices or replay the spotlight guide.</p>
            <div class="settings-save-actions">
              <button id="settings-replay-tutorial" type="button" class="settings-mini-btn">Replay Tutorial</button>
              <button id="settings-export-save" type="button" class="settings-mini-btn">Export Save</button>
              <button id="settings-import-save" type="button" class="settings-mini-btn">Import Save</button>
              <button id="settings-reset-save" type="button" class="settings-mini-btn settings-danger-btn">Reset Save</button>
              <input id="settings-import-file" type="file" accept="application/json,.json" hidden>
            </div>
          </fieldset>
          <p class="settings-version" id="settings-version"></p>
          <p id="settings-status" class="save-state" role="status"></p>
        </div>
        <div class="dungeon-actions">
          <button id="settings-close" type="button">Close</button>
          <button id="settings-save-name" class="highlight" type="button">Save Name</button>
        </div>
      </div>
    </dialog>
  `;
  appRoot.appendChild(modals);

  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const avatarEl = $('fh-avatar');
  const nameEl = $('fh-name');
  const uidEl = $('fh-uid');
  const rankEl = $('fh-rank');
  const cpEl = $('fh-cp');
  const fpsEl = $('fh-fps');
  const fpsValEl = $('fh-fps-val');
  const marksEl = $('fh-marks');

  const homeBtn = $<HTMLButtonElement>('floating-home-btn');
  const mapBtn = $<HTMLButtonElement>('floating-map-btn');
  const troopsBtn = $<HTMLButtonElement>('floating-troops-btn');
  const bagBtn = $<HTMLButtonElement>('floating-bag-btn');
  const journalBtn = $<HTMLButtonElement>('floating-journal-btn');
  const journalBadge = $('floating-journal-badge');
  const gameMenu = $('floating-game-menu');
  const quickGrid = gameMenu.querySelector<HTMLElement>('[data-menu-grid="quick"]')!;
  const quickDock = bar.querySelector<HTMLElement>('.mobile-quick-dock')!;
  const menuScrim = bar.querySelector<HTMLElement>('.mobile-menu-scrim')!;
  const menuToggle = $<HTMLButtonElement>('mobile-menu-toggle');
  const menuClose = $<HTMLButtonElement>('mobile-menu-close');
  const menuButtons = [...gameMenu.querySelectorAll<HTMLButtonElement>('.dock-icon-btn')];
  const desktopPinnedButtons = [homeBtn, mapBtn, troopsBtn, bagBtn];
  const mobileQuickButtons = [mapBtn, troopsBtn, bagBtn];
  const mobileDrawerQuickButtons = [homeBtn];
  const mobileLayout = matchMedia('(orientation: landscape) and (max-height: 500px), (orientation: portrait) and (max-width: 600px) and (pointer: coarse)');

  for (const button of menuButtons) {
    const label = document.createElement('span');
    label.className = 'mobile-dock-label';
    label.textContent = button.dataset.tooltip ?? '';
    label.setAttribute('aria-hidden', 'true');
    button.append(label);
  }

  function setMenuOpen(open: boolean, restoreFocus = false): void {
    menuToggle.setAttribute('aria-expanded', String(open));
    gameMenu.hidden = !open;
    menuScrim.hidden = !open;
    if (open) menuClose.focus({ preventScroll: true });
    else if (restoreFocus) menuToggle.focus({ preventScroll: true });
  }

  function syncMenuLayout(): void {
    quickDock.hidden = false;
    if (mobileLayout.matches) {
      quickGrid.append(...mobileDrawerQuickButtons);
      menuToggle.before(...mobileQuickButtons);
    } else {
      menuToggle.before(...desktopPinnedButtons);
    }
    setMenuOpen(false);
  }
  mobileLayout.addEventListener('change', syncMenuLayout);
  syncMenuLayout();
  menuToggle.addEventListener('click', () => setMenuOpen(gameMenu.hidden, true));
  menuClose.addEventListener('click', () => setMenuOpen(false, true));
  menuScrim.addEventListener('click', () => setMenuOpen(false, true));
  bar.addEventListener('click', (event) => {
    if (menuScrim.hidden || !(event.target instanceof Element)) return;
    const action = event.target.closest<HTMLButtonElement>('.dock-icon-btn');
    if (action && action !== menuToggle && (gameMenu.contains(action) || quickDock.contains(action))) {
      setMenuOpen(false, gameMenu.contains(action));
    }
  }, true);
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || menuScrim.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    setMenuOpen(false, true);
  }, true);

  mountEnchantModal(appRoot, store, $<HTMLButtonElement>('floating-enchant-btn'));
  const statusBtn = $<HTMLButtonElement>('floating-status-btn');
  const settingsBtn = $<HTMLButtonElement>('floating-settings-btn');
  const fullscreenBtn = $<HTMLButtonElement>('floating-fullscreen-btn');
  const canFullscreen = Boolean(document.fullscreenEnabled || (document as unknown as { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled);
  if (!canFullscreen) fullscreenBtn.hidden = true;
  const syncFullscreenBtn = () => {
    const active = Boolean(document.fullscreenElement || (document as unknown as { webkitFullscreenElement?: Element | null }).webkitFullscreenElement);
    fullscreenBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    fullscreenBtn.setAttribute('aria-label', active ? 'Exit Fullscreen' : 'Fullscreen');
    fullscreenBtn.dataset.tooltip = active ? 'Exit Fullscreen' : 'Fullscreen';
    fullscreenBtn.querySelector('.mobile-dock-label')!.textContent = fullscreenBtn.dataset.tooltip;
  };
  document.addEventListener('fullscreenchange', syncFullscreenBtn);
  document.addEventListener('webkitfullscreenchange', syncFullscreenBtn);
  fullscreenBtn.addEventListener('click', async () => {
    const doc = document as unknown as {
      fullscreenElement?: Element | null;
      webkitFullscreenElement?: Element | null;
      exitFullscreen?: () => Promise<void>;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const root = document.documentElement as unknown as {
      requestFullscreen?: () => Promise<void>;
      webkitRequestFullscreen?: () => Promise<void>;
    };
    const orient = screen.orientation as unknown as { lock?: (o: string) => Promise<void>; unlock?: () => void } | undefined;
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
        orient?.unlock?.();
      } else {
        if (root.requestFullscreen) await root.requestFullscreen();
        else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
        await orient?.lock?.('landscape').catch(() => {});
      }
    } catch {
      // Ignore browser permission/gesture restrictions on fullscreen or orientation lock.
    }
  });
  const worldMap = mountWorldMap(appRoot, mapBtn, getLocation, onTravel, store, getActiveFieldStage);
  const minimap = world && mountMinimap(appRoot, world, getLocation, isWorldReady, worldMap);
  const settingsModal = $<HTMLDialogElement>('settings-modal');
  const nameInput = $<HTMLInputElement>('settings-name-input');
  const uidVal = $('settings-uid-val');
  const zoomSelect = $<HTMLSelectElement>('settings-zoom-select');
  const hudScaleInput = $<HTMLInputElement>('settings-hud-scale');
  const hudScaleVal = $('settings-hud-scale-val');
  const hudScaleResetBtn = $<HTMLButtonElement>('settings-hud-scale-reset');
  const raidsDisabledInput = $<HTMLInputElement>('settings-raids-disabled');
  const showFpsInput = $<HTMLInputElement>('settings-show-fps');
  const crispZoomInput = $<HTMLInputElement>('settings-crisp-zoom');
  const soundKeys = ['master', 'effects', 'music', 'ui'] as const;
  const soundInputs = Object.fromEntries(soundKeys.map((k) => [k, $<HTMLInputElement>(`settings-sound-${k}`)])) as Record<typeof soundKeys[number], HTMLInputElement>;
  const soundVals = Object.fromEntries(soundKeys.map((k) => [k, $(`settings-sound-${k}-val`)])) as Record<typeof soundKeys[number], HTMLElement>;
  const soundMutedInput = $<HTMLInputElement>('settings-sound-muted');
  const showSound = (s: SoundSettings) => {
    for (const k of soundKeys) {
      if (document.activeElement !== soundInputs[k]) soundInputs[k].value = String(s[k]);
      soundVals[k].textContent = `${s[k]}%`;
    }
    soundMutedInput.checked = s.muted;
  };
  const liveSound = (): SoundSettings => ({
    master: Number(soundInputs.master.value), effects: Number(soundInputs.effects.value), music: Number(soundInputs.music.value),
    ui: Number(soundInputs.ui.value), muted: soundMutedInput.checked,
  });
  for (const k of soundKeys) {
    soundInputs[k].addEventListener('input', () => {
      soundVals[k].textContent = `${soundInputs[k].value}%`;
      sound.setLevels(liveSound()); // hear the change while dragging
    });
    soundInputs[k].addEventListener('change', async () => {
      const res = await store.commit((p) => setSound(p, { [k]: Number(soundInputs[k].value) }));
      if (res.ok) {
        sound.ui(k === 'ui' ? 'ui_tab-switch' : 'ui_button-click');
        settingsStatus.textContent = 'Sound saved.';
        settingsStatus.className = 'save-state credited';
      } else {
        showSound(store.state.sound);
        settingsStatus.textContent = 'Could not save sound setting.';
        settingsStatus.className = 'save-state failed';
      }
    });
  }
  soundMutedInput.addEventListener('change', async () => {
    const res = await store.commit((p) => setSound(p, { muted: soundMutedInput.checked }));
    if (res.ok) {
      settingsStatus.textContent = soundMutedInput.checked ? 'Sound muted.' : 'Sound on.';
      settingsStatus.className = 'save-state credited';
    } else {
      soundMutedInput.checked = store.state.sound.muted;
    }
  });
  const settingsStatus = $('settings-status');

  mountMonsterAlbum(appRoot, store, bar.querySelector<HTMLButtonElement>('#floating-monster-album-btn')!);

  const DOCK_FEATURE_BUTTONS: ReadonlyArray<{ id: string; feature: DockFeatureId; baseTooltip: string }> = [
    { id: 'floating-shop-btn', feature: 'shop', baseTooltip: 'Shop' },
    { id: 'floating-summon-btn', feature: 'summon', baseTooltip: 'Summon' },
    { id: 'floating-workers-btn', feature: 'workers', baseTooltip: 'Workers' },
    { id: 'floating-monster-album-btn', feature: 'monsterAlbum', baseTooltip: 'Monster Album' },
    { id: 'floating-raids-btn', feature: 'raids', baseTooltip: 'Raids' },
    { id: 'floating-dummy-test-btn', feature: 'dummyTest', baseTooltip: 'Dummy Test' },
    { id: 'floating-enchant-btn', feature: 'enchanting', baseTooltip: 'Enchanting' },
    { id: 'floating-boss-raid-btn', feature: 'bossRaid', baseTooltip: 'Boss Raid' },
    { id: 'floating-battle-arena-btn', feature: 'battleArena', baseTooltip: 'Battle Arena' },
    { id: 'floating-guild-war-btn', feature: 'guildWar', baseTooltip: 'Guild War' },
  ];

  // Block clicks on locked preview buttons before modal handlers fire.
  bar.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const lockedBtn = event.target.closest<HTMLButtonElement>('.dock-icon-btn.is-feature-locked');
    if (!lockedBtn) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    lockedBtn.classList.remove('is-lock-shake');
    void lockedBtn.offsetWidth;
    lockedBtn.classList.add('is-lock-shake');
  }, true);

  const devPanelBtn = bar.querySelector<HTMLButtonElement>('#floating-dev-panel-btn');
  devPanelBtn?.addEventListener('click', () => {
    onOpenDevPanel?.();
  });

  journalBtn.addEventListener('click', () => {
    onOpenJournal?.();
  });

  const replayTutorialBtn = modals.querySelector<HTMLButtonElement>('#settings-replay-tutorial');
  replayTutorialBtn?.addEventListener('click', () => {
    void store.commit((p) => resetTutorialForReplay(p, false)).then(() => {
      settingsModal.close();
      onReplayTutorial?.();
    });
  });

  function applyFeatureGates(): void {
    for (const entry of DOCK_FEATURE_BUTTONS) {
      const btn = bar.querySelector<HTMLButtonElement>(`#${entry.id}`);
      if (!btn) continue;
      const vis = resolveFeatureVisibility(entry.feature, store.state);
      if (vis === 'hidden') {
        btn.hidden = true;
        btn.classList.remove('is-feature-locked');
        btn.removeAttribute('aria-disabled');
      } else if (vis === 'locked') {
        btn.hidden = false;
        btn.classList.add('is-feature-locked');
        btn.setAttribute('aria-disabled', 'true');
        btn.dataset.tooltip = featureLockTooltip(entry.feature);
      } else {
        // Workers button is conditionally shown by overworld when unlocked; other buttons show normally.
        if (entry.id !== 'floating-workers-btn') btn.hidden = false;
        btn.classList.remove('is-feature-locked');
        btn.removeAttribute('aria-disabled');
        btn.dataset.tooltip = entry.baseTooltip;
      }
    }
  }

  onDevConfigChange(() => refresh());

  function refresh(): void {
    const p = store.state;
    applyFeatureGates();
    const loc = getLocation();
    const portrait = getPortraitStyle(p.starterHeroId ?? p.activeParty[0] ?? 'warden');
    avatarEl.textContent = portrait ? '' : (p.playerName.trim()[0] ?? 'X').toUpperCase();
    avatarEl.style.backgroundImage = portrait?.backgroundImage ?? '';
    avatarEl.style.backgroundPosition = portrait?.backgroundPosition ?? '';
    nameEl.textContent = p.playerName;
    uidEl.textContent = `UID #${p.playerUid}`;
    const tier = getRankTier(p.adventurerRank);
    rankEl.textContent = p.activeTitle
      ? `Rank ${p.adventurerRank} · ${p.activeTitle}`
      : `Rank ${p.adventurerRank} · ${tier.name}`;
    rankEl.title = `${tier.name} (${p.adventurerRankXp} Rank EXP)`;
    const claimableTotal = countClaimableJournalTasks(p).total;
    journalBadge.textContent = String(claimableTotal);
    journalBadge.hidden = claimableTotal === 0;
    const hasEquipUpgrade = summarizeUnseenEquipUpgrades(p).hasAny;
    const troopsUpgradeDot = bar.querySelector<HTMLElement>('#floating-troops-upgrade-dot');
    const mobileMenuUpgradeDot = bar.querySelector<HTMLElement>('#mobile-menu-upgrade-dot');
    if (troopsUpgradeDot) troopsUpgradeDot.hidden = !hasEquipUpgrade;
    if (mobileMenuUpgradeDot) mobileMenuUpgradeDot.hidden = !hasEquipUpgrade;
    marksEl.textContent = String(p.marks);
    cpEl.textContent = `CP ${combatPowerBreakdown(p).total}`;

    homeBtn.classList.toggle('active', loc === 'home');
    mapBtn.classList.toggle('active', loc !== 'home' && loc !== 'bossraid' && loc !== 'guildwar' && loc !== 'dummytest' && loc !== 'battlearena');
    const bossRaidBtn = bar.querySelector<HTMLButtonElement>('#floating-boss-raid-btn');
    bossRaidBtn?.classList.toggle('active', loc === 'bossraid');
    const guildWarBtn = bar.querySelector<HTMLButtonElement>('#floating-guild-war-btn');
    guildWarBtn?.classList.toggle('active', loc === 'guildwar');
    const dummyTestBtn = bar.querySelector<HTMLButtonElement>('#floating-dummy-test-btn');
    dummyTestBtn?.classList.toggle('active', loc === 'dummytest');
    dummyTestBtn?.setAttribute('aria-current', loc === 'dummytest' ? 'location' : 'false');
    const arenaBtn = bar.querySelector<HTMLButtonElement>('#floating-battle-arena-btn');
    arenaBtn?.classList.toggle('active', loc === 'battlearena');
    arenaBtn?.setAttribute('aria-current', loc === 'battlearena' ? 'location' : 'false');
    mapBtn.disabled = !isWorldReady();
    worldMap.refresh();
    minimap?.refresh();
    raidsDisabledInput.checked = p.raidsDisabled;
    showFpsInput.checked = p.showFps;
    crispZoomInput.checked = p.crispZoom;
    showSound(p.sound);
    fpsEl.hidden = !p.showFps;
    setFpsMeterActive(p.showFps);
    applyHudScale(p.hudScale);
    if (document.activeElement !== hudScaleInput) {
      const pct = Math.round(p.hudScale * 100);
      hudScaleInput.value = String(pct);
      hudScaleVal.textContent = `${pct}%`;
    }
  }

  function applyHudScale(scale: number): void {
    document.documentElement.style.setProperty('--hud-scale', String(scale));
  }

  homeBtn.addEventListener('click', () => {
    onTravel('home');
    refresh();
  });

  bar.querySelector<HTMLButtonElement>('#floating-boss-raid-btn')?.addEventListener('click', () => {
    onTravel('bossraid');
  });

  bar.querySelector<HTMLButtonElement>('#floating-guild-war-btn')?.addEventListener('click', () => {
    onTravel('guildwar');
  });

  bar.querySelector<HTMLButtonElement>('#floating-dummy-test-btn')?.addEventListener('click', () => {
    onTravel('dummytest');
  });

  statusBtn.addEventListener('click', () => {
    const panel = document.getElementById('status-panel') as HTMLDialogElement | null;
    if (!panel) return;
    if (panel.open) panel.close();
    else panel.showModal();
    statusBtn.classList.toggle('active', panel.open);
  });

  settingsBtn.addEventListener('click', () => {
    nameInput.value = store.state.playerName;
    uidVal.textContent = `UID #${store.state.playerUid}`;
    raidsDisabledInput.checked = store.state.raidsDisabled;
    showFpsInput.checked = store.state.showFps;
    crispZoomInput.checked = store.state.crispZoom;
    showSound(store.state.sound);
    const pct = Math.round(store.state.hudScale * 100);
    hudScaleInput.value = String(pct);
    hudScaleVal.textContent = `${pct}%`;
    settingsStatus.textContent = '';
    settingsModal.showModal();
  });
  $('settings-close').addEventListener('click', () => settingsModal.close());
  $('settings-save-name').addEventListener('click', async () => {
    const res = await store.commit((p) => setPlayerName(p, nameInput.value));
    if (res.ok) {
      settingsStatus.textContent = 'Name updated.';
      settingsStatus.className = 'save-state credited';
      refresh();
    } else {
      settingsStatus.textContent = 'Enter a valid name.';
      settingsStatus.className = 'save-state failed';
    }
  });
  raidsDisabledInput.addEventListener('change', async () => {
    const res = await store.commit((p) => setRaidsDisabled(p, raidsDisabledInput.checked));
    if (res.ok) {
      settingsStatus.textContent = raidsDisabledInput.checked ? 'Home Raids disabled.' : 'Home Raids enabled.';
      settingsStatus.className = 'save-state credited';
    } else {
      raidsDisabledInput.checked = store.state.raidsDisabled;
      settingsStatus.textContent = 'Could not update raid setting.';
      settingsStatus.className = 'save-state failed';
    }
  });
  showFpsInput.addEventListener('change', async () => {
    const res = await store.commit((p) => setShowFps(p, showFpsInput.checked));
    if (res.ok) {
      settingsStatus.textContent = showFpsInput.checked ? 'FPS counter shown.' : 'FPS counter hidden.';
      settingsStatus.className = 'save-state credited';
      refresh();
    } else {
      showFpsInput.checked = store.state.showFps;
      settingsStatus.textContent = 'Could not update FPS setting.';
      settingsStatus.className = 'save-state failed';
    }
  });
  crispZoomInput.addEventListener('change', async () => {
    const res = await store.commit((p) => setCrispZoom(p, crispZoomInput.checked));
    if (res.ok) {
      settingsStatus.textContent = crispZoomInput.checked ? 'Sharp pixels on.' : 'Sharp pixels off for faster in-between zooms.';
      settingsStatus.className = 'save-state credited';
    } else {
      crispZoomInput.checked = store.state.crispZoom;
      settingsStatus.textContent = 'Could not update zoom setting.';
      settingsStatus.className = 'save-state failed';
    }
  });
  zoomSelect.addEventListener('change', () => {
    const v = zoomSelect.value;
    onZoom(v === 'auto' ? 'auto' : Number(v));
  });
  hudScaleInput.addEventListener('input', () => {
    const pct = Number(hudScaleInput.value);
    hudScaleVal.textContent = `${pct}%`;
    applyHudScale(pct / 100);
  });
  hudScaleInput.addEventListener('change', async () => {
    const pct = Number(hudScaleInput.value);
    const res = await store.commit((p) => setHudScale(p, pct / 100));
    if (res.ok) {
      settingsStatus.textContent = `HUD size set to ${pct}%.`;
      settingsStatus.className = 'save-state credited';
    } else {
      settingsStatus.textContent = 'Could not update HUD size.';
      settingsStatus.className = 'save-state failed';
    }
  });
  hudScaleResetBtn.addEventListener('click', async () => {
    const pct = Math.round(HUD_SCALE_DEFAULT * 100);
    hudScaleInput.value = String(pct);
    hudScaleVal.textContent = `${pct}%`;
    applyHudScale(HUD_SCALE_DEFAULT);
    const res = await store.commit((p) => setHudScale(p, HUD_SCALE_DEFAULT));
    if (res.ok) {
      settingsStatus.textContent = `HUD size reset to ${pct}%.`;
      settingsStatus.className = 'save-state credited';
    }
  });

  const exportSaveBtn = $<HTMLButtonElement>('settings-export-save');
  const importSaveBtn = $<HTMLButtonElement>('settings-import-save');
  const resetSaveBtn = $<HTMLButtonElement>('settings-reset-save');
  const importFileInput = $<HTMLInputElement>('settings-import-file');
  const accountSummaryEl = $('settings-account-summary');
  const syncNowBtn = $<HTMLButtonElement>('settings-sync-now');
  const signOutBtn = $<HTMLButtonElement>('settings-sign-out');
  const signInBtn = $<HTMLButtonElement>('settings-sign-in');
  const signUpBtn = $<HTMLButtonElement>('settings-sign-up');
  const versionEl = $('settings-version');

  const refreshAccountSection = () => {
    const account = getAccount?.() ?? null;
    const authReady = isSupabaseConfigured();
    if (account) {
      const syncState = cloudSync.state;
      const syncSuffix = syncState.status === 'syncing'
        ? ' · Syncing…'
        : syncState.status === 'error'
          ? ' · Sync error'
          : syncState.lastSyncedAt
            ? ` · Synced ${new Date(syncState.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : ' · Cloud Sync active';
      accountSummaryEl.textContent = `Signed in as @${account.username} (${account.email})${syncSuffix}`;
      syncNowBtn.hidden = false;
      signOutBtn.hidden = false;
      signInBtn.hidden = true;
      signUpBtn.hidden = true;
    } else if (authReady) {
      accountSummaryEl.textContent = 'Playing as Local Guest. Sign in or create an account to back up your save to the cloud.';
      syncNowBtn.hidden = true;
      signOutBtn.hidden = true;
      signInBtn.hidden = false;
      signUpBtn.hidden = false;
    } else {
      accountSummaryEl.textContent = 'Playing in Local Guest Mode (cloud accounts not configured on this build).';
      syncNowBtn.hidden = true;
      signOutBtn.hidden = true;
      signInBtn.hidden = true;
      signUpBtn.hidden = true;
    }
  };

  cloudSync.onStatusChange(() => refreshAccountSection());
  refreshAccountSection();

  syncNowBtn.addEventListener('click', async () => {
    syncNowBtn.disabled = true;
    const res = await cloudSync.syncNow();
    syncNowBtn.disabled = false;
    if (res.ok) {
      settingsStatus.textContent = 'Cloud save synced.';
      settingsStatus.className = 'save-state credited';
    } else {
      settingsStatus.textContent = `Cloud sync failed: ${res.error}`;
      settingsStatus.className = 'save-state failed';
    }
    refreshAccountSection();
  });

  signOutBtn.addEventListener('click', async () => {
    if (!window.confirm('Sign out of your account? Your progress will be synced first and you will return to the login screen.')) {
      return;
    }
    signOutBtn.disabled = true;
    await cloudSync.syncNow();
    await signOutAccount();
    cloudSync.stop();
    onAccountChange?.(null);
    settingsStatus.textContent = 'Signed out. Returning to login…';
    settingsStatus.className = 'save-state credited';
    window.setTimeout(() => window.location.reload(), 350);
  });

  const openInGameAuth = (initialView: 'signin' | 'signup') => {
    openAuthModal({
      host: appRoot,
      initialView,
      onSignedIn: async (account) => {
        onAccountChange?.(account);
        cloudSync.start(account.userId, store);
        await uploadCloudSave(account.userId, store.state);
        refreshAccountSection();
        settingsStatus.textContent = `Signed in as @${account.username} and synced your save!`;
        settingsStatus.className = 'save-state credited';
      },
    });
  };
  signInBtn.addEventListener('click', () => openInGameAuth('signin'));
  signUpBtn.addEventListener('click', () => openInGameAuth('signup'));
  const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0';
  const buildDate = typeof __BUILD_DATE__ !== 'undefined' ? __BUILD_DATE__ : 'dev';
  versionEl.textContent = `The Last Lantern v${appVersion} · ${buildDate}`;

  exportSaveBtn.addEventListener('click', () => {
    const json = store.exportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const uid = store.state.playerUid || '000000';
    const stamp = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `last-lantern-save-${uid}-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    settingsStatus.textContent = 'Save backup downloaded.';
    settingsStatus.className = 'save-state credited';
  });

  importSaveBtn.addEventListener('click', () => {
    importFileInput.value = '';
    importFileInput.click();
  });

  importFileInput.addEventListener('change', async () => {
    const file = importFileInput.files?.[0];
    if (!file) return;
    if (!window.confirm('Import this save file? Your current progress in this browser will be replaced.')) {
      return;
    }
    try {
      const text = await file.text();
      const res = await store.importJson(text);
      if (res.ok) {
        settingsStatus.textContent = 'Save imported! Reloading…';
        settingsStatus.className = 'save-state credited';
        window.setTimeout(() => window.location.reload(), 450);
      } else {
        settingsStatus.textContent = res.error;
        settingsStatus.className = 'save-state failed';
      }
    } catch {
      settingsStatus.textContent = 'Could not read save file.';
      settingsStatus.className = 'save-state failed';
    }
  });

  resetSaveBtn.addEventListener('click', async () => {
    if (!window.confirm('Reset ALL progress in this browser? Export a backup first — this cannot be undone.')) {
      return;
    }
    try {
      await store.reset();
      settingsStatus.textContent = 'Save reset. Reloading…';
      settingsStatus.className = 'save-state credited';
      window.setTimeout(() => window.location.reload(), 450);
    } catch {
      settingsStatus.textContent = 'Could not reset save.';
      settingsStatus.className = 'save-state failed';
    }
  });

  let fpsRafId: number | null = null;
  let fpsWindowStart = 0;
  let fpsLastFrame = 0;
  let fpsFrames = 0;
  let fpsMaxDeltaMs = 0;

  function resetFpsSample(now: number): void {
    fpsWindowStart = now;
    fpsLastFrame = now;
    fpsFrames = 0;
    fpsMaxDeltaMs = 0;
  }

  function tickFps(now: number): void {
    if (fpsRafId === null) return;
    if (fpsWindowStart === 0) {
      resetFpsSample(now);
    } else {
      const delta = now - fpsLastFrame;
      fpsLastFrame = now;
      fpsFrames += 1;
      if (delta > fpsMaxDeltaMs) fpsMaxDeltaMs = delta;
      const elapsed = now - fpsWindowStart;
      if (elapsed >= 500) {
        const fps = Math.round((fpsFrames * 1000) / elapsed);
        const tier = fps >= 50 ? 'good' : fps >= 30 ? 'warn' : 'lag';
        fpsEl.dataset.tier = tier;
        fpsValEl.textContent = `${fps} FPS`;
        fpsEl.title = `${fps} FPS · max frame ${fpsMaxDeltaMs.toFixed(1)} ms`;
        resetFpsSample(now);
      }
    }
    fpsRafId = window.requestAnimationFrame(tickFps);
  }

  function setFpsMeterActive(active: boolean): void {
    if (active && fpsRafId === null) {
      fpsWindowStart = 0;
      fpsRafId = window.requestAnimationFrame(tickFps);
    } else if (!active && fpsRafId !== null) {
      window.cancelAnimationFrame(fpsRafId);
      fpsRafId = null;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && fpsRafId !== null) fpsWindowStart = 0;
  });

  store.onChange(() => {
    scene.syncEquippedWeapons(store.state);
    world?.syncEquippedWeapons(store.state);
    refresh();
  });
  scene.events.on('hud-sync', refresh);
  window.setInterval(refresh, 400);
  refresh();

  return { topBar: bar, refresh };
}
