import DUMMY_TEST_ICON from '../../assets/monsters/training-dummy/training-dummy-idle.png';
import type { CryptScene } from '../game/CryptScene';
import type { OverworldScene } from '../game/OverworldScene';
import { getItemIconUrl, CRYSTAL_FRAGMENT_URLS, GOLD_COIN_URL, GRAVE_MARK_URL, MENU_ICON_URLS, MVP_URL } from '../game/assets';
import type { ProgressionStore } from '../game/save';
import { adventurerRankCpModifiers, combatPowerBreakdown } from '../sim/combatPower';
import { summarizeUnseenEquipUpgrades } from '../sim/equipUpgrade';
import { countClaimableJournalTasks, getRankTier } from '../sim/adventurerRank';
import { getTroopProgress, HUD_SCALE_DEFAULT, HUD_SCALE_MAX, HUD_SCALE_MIN, resetTutorialForReplay, setHudScale, setPlayerName, setCrispZoom, setRaidsDisabled, setShowFps, setSound, type SoundSettings } from '../sim/progression';
import { onDevConfigChange } from '../sim/devConfig';
import { featureLockTooltip, resolveFeatureVisibility, type DockFeatureId } from '../sim/featureGates';
import { hasFieldStages, type FieldStage } from '../sim/fieldStages';
import { fieldStageMonsterLevelRange } from '../sim/fieldsEncounter';
import { DROP_LEVEL_FACTOR_TOOLTIP, levelGapDropPct } from '../sim/levelDifference';
import { isWildMap } from '../sim/overworld';
import { sound } from '../game/audio';
import { dayNightClock, isOutdoorMap, type DayNightState } from '../game/dayNight';
import { mountEnchantModal } from './enchantModal';
import { getPortraitStyle } from './partyCards';
import type { Location } from './overworld';
import { mountWorldMap } from './worldMap';
import { mountMinimap } from './minimap';
import { mountPartyQuestHud } from './partyQuestHud';
import { mountMonsterAlbum } from './monsterCards';
import { mountAdventureGuide } from './adventureGuide';
import { countClaimableMilestones } from '../sim/monsterAlbum';
import { isSupabaseConfigured, signOutAccount, type AuthAccount } from '../auth/authService';
import { cloudSync, fetchCloudSave, summarizeSave, uploadCloudSave } from '../auth/cloudSave';
import { finishSettingsSignOut, resolveGuestSignIn } from '../auth/settingsAccount';
import { getDesktopApi } from '../platform';
import { openAuthModal, openSaveConflictModal } from './authModals';
import { isVerifiedAdmin, onAdminAccessChange } from './admin';
import {
  PING_POLL_MS,
  formatPerfLabel,
  formatPerfTooltip,
  fpsTier,
  measurePing,
  pingTier,
  resolvePingTarget,
  worstTier,
  type PingSample,
} from './pingMeter';
import { UI_ICONS } from './icons';
import { mountMailInbox } from './mailInbox';
import { mountGiftCodePanel } from './giftCodePanel';

export interface FloatingHudOptions {
  appRoot: HTMLElement;
  scene: CryptScene;
  world?: OverworldScene;
  store: ProgressionStore;
  getLocation: () => Location;
  getActiveFieldStage?: () => FieldStage;
  isWorldReady: () => boolean;
  onTravel: (id: Location, stage?: FieldStage) => void;
  onOpenDungeons: (trigger: HTMLElement) => void;
  onZoom: (zoom: number | 'auto') => void;
  onOpenJournal?: () => void;
  onReplayTutorial?: () => void;
  getAccount?: () => AuthAccount | null;
  onAccountChange?: (account: AuthAccount | null) => void;
}

export interface FloatingHudHandle {
  topBar: HTMLElement;
  questHost: HTMLElement;
  revealQuest: () => void;
  refresh: () => void;
}

export function formatCompactNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs < 10_000) return Math.round(value).toLocaleString();
  if (abs < 1_000_000) {
    const scaled = value / 1_000;
    const text = Math.abs(scaled) >= 100 ? Math.round(scaled).toString() : scaled.toFixed(1).replace(/\.0$/, '');
    return `${text}K`;
  }
  const scaled = value / 1_000_000;
  const text = Math.abs(scaled) >= 100 ? Math.round(scaled).toString() : scaled.toFixed(2).replace(/\.?0+$/, '');
  return `${text}M`;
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
  onOpenDungeons,
  onZoom,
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
      <button class="fh-avatar" id="fh-avatar-btn" type="button" aria-haspopup="dialog" aria-controls="settings-modal" aria-label="Open player profile and settings">
        <span class="fh-avatar-frame" aria-hidden="true"><span id="fh-avatar">X</span></span>
        <em class="fh-rank-badge" id="fh-rank-badge" aria-label="Adventurer Rank 1">1</em>
      </button>
      <div class="fh-info">
        <div class="fh-top-row">
          <strong class="fh-name" id="fh-name">Xynezak</strong>
          <button class="fh-cp" id="fh-cp" type="button" aria-haspopup="dialog" title="View Combat Power breakdown">CP 0</button>
          <button class="fh-tod" id="fh-tod" type="button" title="Time of day — click to cycle Auto / Day / Dusk / Night" hidden>
            <span id="fh-tod-icon" aria-hidden="true">☀️</span>
            <i class="fh-tod-auto" id="fh-tod-auto" aria-hidden="true"></i>
          </button>
        </div>
        <div class="fh-meta">
          <span class="fh-gold" id="fh-gold-wrap" title="Gold">
            <img src="${GOLD_COIN_URL}" width="13" height="13" alt="">
            <span class="fh-currency-label">Gold</span>
            <b id="fh-gold">0</b>
          </span>
          <span class="fh-marks" id="fh-marks-wrap" title="Grave Marks">
            <img src="${GRAVE_MARK_URL}" width="13" height="13" alt="">
            <span class="fh-currency-label">Marks</span>
            <b id="fh-marks">0</b>
          </span>
        </div>
      </div>
    </section>
    <div class="fh-map-metrics" hidden>
    <span class="fh-fps" id="fh-fps" data-tier="good" title="Gameplay frame rate and ping">
      <i aria-hidden="true"></i>
      <b id="fh-fps-val">-- FPS · -- ms</b>
    </span>
    <div class="fh-drop-wrap" id="fh-drop-wrap" hidden>
      <button type="button" class="fh-drop-penalty" id="fh-drop-penalty" data-tier="warn" aria-expanded="false" aria-controls="fh-drop-popover">
        <i aria-hidden="true"></i>
        <b id="fh-drop-penalty-val">Drop 100%</b>
      </button>
      <div class="fh-drop-popover" id="fh-drop-popover" role="tooltip" hidden></div>
    </div>
    </div>

    <div class="mobile-menu-scrim" hidden></div>
    <nav class="mobile-quick-dock" aria-label="Quick actions">
      <button id="mobile-menu-toggle" class="dock-icon-btn" type="button" aria-label="Menu" data-tooltip="Menu" aria-expanded="false" aria-controls="floating-game-menu">
        <span class="mobile-menu-symbol" aria-hidden="true"></span>
        <span class="mobile-dock-label">Menu</span>
        <span id="mobile-menu-upgrade-dot" class="equip-upgrade-dot" aria-label="New stronger equipment" hidden></span>
        <span id="mobile-mail-badge" class="floating-badge" aria-hidden="true" hidden></span>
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
          <button id="floating-dungeons-btn" class="dock-icon-btn" type="button" aria-label="Dungeons" data-tooltip="Dungeons" aria-haspopup="dialog" aria-controls="dungeon-select" hidden>
            <img src="${getItemIconUrl('crypt-warden-seal')}" width="28" height="28" alt="">
          </button>
          <button id="floating-troops-btn" class="dock-icon-btn" type="button" aria-label="Troops" data-tooltip="Troops" aria-haspopup="dialog">
            <img src="${MENU_ICON_URLS.troops}" width="28" height="28" alt="">
            <span id="floating-troops-badge" class="floating-badge">3/6</span>
            <span id="floating-troops-upgrade-dot" class="equip-upgrade-dot" aria-label="New stronger equipment" hidden></span>
          </button>
          <button id="floating-bag-btn" class="dock-icon-btn" type="button" aria-label="Bag" data-tooltip="Bag" aria-haspopup="dialog">
            <img src="${MENU_ICON_URLS.bag}" width="28" height="28" alt="">
            <span id="floating-bag-badge" class="floating-badge" hidden>0</span>
            <span id="floating-bag-new-dot" class="bag-new-dot" aria-label="New items in bag" hidden></span>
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
          <button id="floating-battle-arena-btn" class="dock-icon-btn" type="button" aria-label="Battle Arena" data-tooltip="Battle Arena" aria-haspopup="dialog" aria-controls="battle-arena" disabled hidden>
            <img src="${MENU_ICON_URLS.equipment}" width="28" height="28" alt="">
          </button>
          <button id="floating-dummy-test-btn" class="dock-icon-btn" type="button" aria-label="Dummy Test" data-tooltip="Dummy Test" hidden>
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
          <button id="floating-guide-btn" class="dock-icon-btn" type="button" aria-label="Adventure Guide" data-tooltip="Adventure Guide" aria-haspopup="dialog" aria-controls="adventure-guide-modal">
            <span class="dock-journal-glyph" aria-hidden="true">📘</span>
          </button>
          <button id="floating-workers-btn" class="dock-icon-btn" type="button" aria-label="Workers" data-tooltip="Workers" aria-haspopup="dialog" aria-controls="workers-modal" hidden>
            <img src="${MENU_ICON_URLS.worker}" width="28" height="28" alt="">
            <span id="floating-workers-badge" class="floating-badge" hidden>0</span>
          </button>
          <button id="floating-enchant-btn" class="dock-icon-btn" type="button" aria-label="Arcane Enchanting Altar" data-tooltip="Enchanting" aria-haspopup="dialog" aria-controls="enchant-modal">
            <img src="${getItemIconUrl('verdant-rune-stone')}" width="28" height="28" alt="">
          </button>
          <button id="floating-monster-album-btn" class="dock-icon-btn" type="button" aria-label="Monster Album" data-tooltip="Monster Album" aria-haspopup="dialog" aria-controls="monster-album">
            <span class="dock-journal-glyph" aria-hidden="true">📖</span>
          </button>
        </div>
      </section>
      <section class="menu-section" data-menu-section="system">
        <h3 class="menu-section-title">System</h3>
        <div class="menu-section-grid" data-menu-grid="system">
          <button id="floating-settings-btn" class="dock-icon-btn" type="button" aria-label="Settings" data-tooltip="Settings" aria-haspopup="dialog">
            <img src="${MENU_ICON_URLS.settings}" width="28" height="28" alt="">
          </button>
          <button id="floating-mail-btn" class="dock-icon-btn" type="button" aria-label="Mail" data-tooltip="Mail" aria-haspopup="dialog" aria-controls="mail-inbox">
            <span class="mail-dock-glyph" aria-hidden="true">✉</span>
            <span id="floating-mail-badge" class="floating-badge" aria-hidden="true" hidden></span>
          </button>
          <button id="floating-gift-code-btn" class="dock-icon-btn" type="button" aria-label="Redeem a Code" data-tooltip="Redeem a Code" aria-haspopup="dialog" aria-controls="gift-code-modal">
            <span class="gift-dock-glyph" aria-hidden="true">🎁</span>
          </button>
          <button id="floating-fullscreen-btn" class="dock-icon-btn mobile-only-dock-btn" type="button" aria-label="Fullscreen" data-tooltip="Fullscreen" aria-pressed="false">
            ${UI_ICONS.fullscreen}
          </button>
        </div>
      </section>
    </nav>
  `;
  appRoot.prepend(bar);
  const partyQuest = mountPartyQuestHud(bar, store, () => {
    const location = getLocation();
    if (location === 'crypt') return scene.encounter;
    if (isWildMap(location)) {
      const fields = world?.activeFields;
      return fields?.mapId === location ? fields.encounter : undefined;
    }
    if (location === 'bossraid' || location === 'guildwar' || location === 'dummytest') {
      return world?.partyInput.session?.encounter;
    }
    return location === 'home' ? world?.activeRaid?.encounter : undefined;
  });
  const playerCard = bar.querySelector<HTMLElement>('.player-hud-card')!;
  const positionParty = () => {
    const rect = playerCard.getBoundingClientRect();
    appRoot.style.setProperty('--player-card-right', rect.right + 'px');
    appRoot.style.setProperty('--player-card-top', rect.top + 'px');
  };
  new ResizeObserver(positionParty).observe(playerCard);
  window.addEventListener('resize', positionParty);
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
          <div class="settings-uid-row">
            <span>Adventurer Rank</span>
            <strong id="settings-rank-val">Rank 1 · Lantern Initiate</strong>
          </div>
          <label class="settings-field">
            <span>Party controls</span>
            <select id="settings-field-input">
              <option value="controller">Controller mode</option>
              <option value="desktop">Desktop mode</option>
            </select>
            <small id="settings-field-help"></small>
          </label>
          <label class="settings-toggle-row">
            <span>Target Snap (Desktop Aim)</span>
            <input id="settings-target-snap" type="checkbox" checked>
          </label>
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
            <span>Show FPS &amp; Ping</span>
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
              <button id="settings-sign-out-local" type="button" class="settings-mini-btn settings-danger-btn" hidden>Sign Out Without Syncing</button>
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
          <fieldset class="settings-sound settings-save-data" id="settings-desktop-section" hidden>
            <legend>Desktop App</legend>
            <label class="settings-toggle-row">
              <span>Fullscreen (F11 / Alt+Enter)</span>
              <input id="settings-desktop-fullscreen" type="checkbox">
            </label>
            <p class="settings-save-note" id="settings-desktop-patch-info">Checking patch info…</p>
            <div class="settings-save-actions">
              <button id="settings-desktop-update" type="button" class="settings-mini-btn">Check for Updates</button>
              <button id="settings-desktop-quit" type="button" class="settings-mini-btn settings-danger-btn">Quit Game</button>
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

    <dialog id="cp-breakdown-modal" class="dungeon-modal cp-breakdown-modal" aria-labelledby="cp-breakdown-title">
      <div class="dungeon-shell">
        <div class="dungeon-head">
          <h2 id="cp-breakdown-title">Combat Power</h2>
          <button id="cp-breakdown-x" type="button" class="dungeon-close" aria-label="Close">×</button>
        </div>
        <div id="cp-breakdown-body" class="cp-breakdown-body"></div>
        <div class="dungeon-actions">
          <button id="cp-breakdown-close" type="button" class="highlight">Close</button>
        </div>
      </div>
    </dialog>
  `;
  appRoot.appendChild(modals);

  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const avatarBtn = $<HTMLButtonElement>('fh-avatar-btn');
  const avatarEl = $('fh-avatar');
  const rankBadgeEl = $('fh-rank-badge');
  const nameEl = $('fh-name');
  const cpEl = $('fh-cp');
  const fpsEl = $('fh-fps');
  const fpsValEl = $('fh-fps-val');
  const metrics = bar.querySelector<HTMLElement>('.fh-map-metrics')!;
  const dropWrapEl = $('fh-drop-wrap');
  const dropPenaltyBtn = $<HTMLButtonElement>('fh-drop-penalty');
  const dropValEl = $('fh-drop-penalty-val');
  const dropPenaltyPop = $('fh-drop-popover');
  const goldWrapEl = $('fh-gold-wrap');
  const goldEl = $('fh-gold');
  const marksWrapEl = $('fh-marks-wrap');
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
  const dungeonsBtn = $<HTMLButtonElement>('floating-dungeons-btn');
  const desktopPinnedButtons = [homeBtn, mapBtn, dungeonsBtn, troopsBtn, bagBtn];
  const mobileQuickButtons = [mapBtn, dungeonsBtn, troopsBtn, bagBtn];
  const mobileDrawerQuickButtons = [homeBtn];
  const mobileLayout = matchMedia('(orientation: landscape) and (max-height: 500px), (orientation: portrait) and (max-width: 600px)');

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
    const focused = document.activeElement;
    quickDock.hidden = false;
    if (mobileLayout.matches) {
      quickGrid.append(...mobileDrawerQuickButtons);
      menuToggle.before(...mobileQuickButtons);
    } else {
      menuToggle.before(...desktopPinnedButtons);
    }
    if (focused instanceof HTMLButtonElement && (quickDock.contains(focused) || gameMenu.contains(focused))) {
      if (focused.getClientRects().length) focused.focus({ preventScroll: true });
      else if (!gameMenu.hidden) menuClose.focus({ preventScroll: true });
    }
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
  const settingsBtn = $<HTMLButtonElement>('floating-settings-btn');
  const mailInbox = mountMailInbox($<HTMLButtonElement>('floating-mail-btn'), $('floating-mail-badge'),
    $('mobile-mail-badge'), store, () => getAccount?.()?.userId);
  mountGiftCodePanel($<HTMLButtonElement>('floating-gift-code-btn'), () => getAccount?.()?.userId,
    mailInbox.refreshAfterDelivery, menuToggle);
  const desktopApi = getDesktopApi();
  const fullscreenBtn = $<HTMLButtonElement>('floating-fullscreen-btn');
  const desktopSection = $<HTMLFieldSetElement>('settings-desktop-section');
  const desktopFullscreenInput = $<HTMLInputElement>('settings-desktop-fullscreen');
  const desktopPatchInfoEl = $('settings-desktop-patch-info');
  const desktopUpdateBtn = $<HTMLButtonElement>('settings-desktop-update');
  const desktopQuitBtn = $<HTMLButtonElement>('settings-desktop-quit');
  const canFullscreen = Boolean(desktopApi || document.fullscreenEnabled || (document as unknown as { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled);
  if (!canFullscreen) fullscreenBtn.hidden = true;
  const applyFullscreenUi = (active: boolean) => {
    fullscreenBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    fullscreenBtn.setAttribute('aria-label', active ? 'Exit Fullscreen' : 'Fullscreen');
    fullscreenBtn.dataset.tooltip = active ? 'Exit Fullscreen' : 'Fullscreen';
    fullscreenBtn.querySelector('.mobile-dock-label')!.textContent = fullscreenBtn.dataset.tooltip;
    desktopFullscreenInput.checked = active;
  };
  const syncFullscreenBtn = () => {
    if (desktopApi) {
      void desktopApi.getFullscreen().then(applyFullscreenUi).catch(() => {});
      return;
    }
    const active = Boolean(document.fullscreenElement || (document as unknown as { webkitFullscreenElement?: Element | null }).webkitFullscreenElement);
    applyFullscreenUi(active);
  };
  if (desktopApi) {
    desktopSection.hidden = false;
    syncFullscreenBtn();
    desktopApi.onFullscreenChange(applyFullscreenUi);
    desktopFullscreenInput.addEventListener('change', () => {
      void desktopApi.setFullscreen(desktopFullscreenInput.checked).then(applyFullscreenUi).catch(() => {});
    });
    const renderPatchInfo = (info: Awaited<ReturnType<typeof desktopApi.getPatchInfo>>) => {
      if (!info) {
        desktopPatchInfoEl.textContent = 'Live patching is active in packaged builds.';
        return;
      }
      const modeLabel = info.patched ? `Live patch #${info.buildHash}` : `Build #${info.buildHash}`;
      desktopPatchInfoEl.textContent = `${modeLabel} · Patch folder: ${info.patchDir}`;
    };
    void desktopApi.getPatchInfo().then(renderPatchInfo).catch(() => {});
    let patchReadyToReload = false;
    desktopUpdateBtn.addEventListener('click', () => {
      if (patchReadyToReload) {
        void desktopApi.reloadApp();
        return;
      }
      desktopUpdateBtn.disabled = true;
      desktopUpdateBtn.textContent = 'Checking…';
      void desktopApi.checkForPatch().then((res) => {
        if (res.info) renderPatchInfo(res.info);
        if (res.status === 'updated') {
          patchReadyToReload = true;
          desktopUpdateBtn.disabled = false;
          desktopUpdateBtn.textContent = 'Reload to Apply Update';
          desktopPatchInfoEl.textContent = `Downloaded ${res.downloadedFiles ?? 0} file(s). Click "Reload to Apply Update" to apply.`;
        } else if (res.status === 'up-to-date') {
          desktopUpdateBtn.disabled = false;
          desktopUpdateBtn.textContent = 'Up to Date';
          window.setTimeout(() => {
            if (!patchReadyToReload) desktopUpdateBtn.textContent = 'Check for Updates';
          }, 2500);
        } else {
          desktopUpdateBtn.disabled = false;
          desktopUpdateBtn.textContent = 'Check for Updates';
          desktopPatchInfoEl.textContent = `Could not check for updates (${res.error ?? 'offline'}).`;
        }
      }).catch(() => {
        desktopUpdateBtn.disabled = false;
        desktopUpdateBtn.textContent = 'Check for Updates';
      });
    });
    desktopQuitBtn.addEventListener('click', () => {
      void desktopApi.quit();
    });
  } else {
    document.addEventListener('fullscreenchange', syncFullscreenBtn);
    document.addEventListener('webkitfullscreenchange', syncFullscreenBtn);
  }
  fullscreenBtn.addEventListener('click', async () => {
    if (desktopApi) {
      try {
        applyFullscreenUi(await desktopApi.toggleFullscreen());
      } catch {
        // Ignore IPC errors while closing.
      }
      return;
    }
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
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else {
        if (root.requestFullscreen) await root.requestFullscreen();
        else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
      }
    } catch {
      // Ignore browser permission/gesture restrictions on fullscreen.
    }
  });
  const worldMap = mountWorldMap(appRoot, mapBtn, getLocation, onTravel, store, getActiveFieldStage);
  const minimap = world && mountMinimap(appRoot, world, getLocation, isWorldReady, worldMap);
  const settingsModal = $<HTMLDialogElement>('settings-modal');
  const nameInput = $<HTMLInputElement>('settings-name-input');
  const uidVal = $('settings-uid-val');
  const settingsRankVal = $('settings-rank-val');
  const fieldInput = $<HTMLSelectElement>('settings-field-input');
  const targetSnapInput = $<HTMLInputElement>('settings-target-snap');
  function showFieldInput(): void {
    fieldInput.value = store.state.fieldControls.inputMode;
    targetSnapInput.checked = store.state.fieldControls.targetSnap !== false;
    $('settings-field-help').textContent = fieldInput.value === 'desktop'
      ? 'Click to move. A aims attack, Q/W/R use skills, E dashes, backtick (`) switches troops, move mouse to screen edge to pan wild maps, and F1 recenters.'
      : 'Move with the joystick, WASD or arrows. Use the action buttons or keyboard shortcuts.';
  }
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
  mountAdventureGuide({
    root: appRoot,
    store,
    opener: bar.querySelector<HTMLButtonElement>('#floating-guide-btn')!,
    isWorldReady,
    onTravel: (loc) => onTravel(loc),
    onOpenDungeons,
  });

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

  journalBtn.addEventListener('click', () => {
    onOpenJournal?.();
  });
  if (dropPenaltyBtn && dropPenaltyPop) {
    dropPenaltyBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      const opening = dropPenaltyPop.hidden;
      dropPenaltyPop.hidden = !opening;
      dropPenaltyBtn.setAttribute('aria-expanded', String(opening));
    });
    document.addEventListener('click', (event) => {
      if (dropPenaltyPop.hidden) return;
      if (event.target instanceof Node && (dropPenaltyBtn.contains(event.target) || dropPenaltyPop.contains(event.target))) return;
      dropPenaltyPop.hidden = true;
      dropPenaltyBtn.setAttribute('aria-expanded', 'false');
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !dropPenaltyPop.hidden) {
        dropPenaltyPop.hidden = true;
        dropPenaltyBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }
  dungeonsBtn.addEventListener('click', () => {
    if (isWorldReady()) onOpenDungeons(dungeonsBtn);
  });

  const replayTutorialBtn = modals.querySelector<HTMLButtonElement>('#settings-replay-tutorial');
  replayTutorialBtn?.addEventListener('click', () => {
    void store.commit((p) => resetTutorialForReplay(p, false)).then(() => {
      settingsModal.close();
      onReplayTutorial?.();
    });
  });

  function applyFeatureGates(): void {
    const admin = isVerifiedAdmin();
    dungeonsBtn.hidden = resolveFeatureVisibility('crypt', store.state, undefined, admin) !== 'unlocked';
    for (const entry of DOCK_FEATURE_BUTTONS) {
      const btn = bar.querySelector<HTMLButtonElement>(`#${entry.id}`);
      if (!btn) continue;
      const vis = resolveFeatureVisibility(entry.feature, store.state, undefined, admin);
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
  onAdminAccessChange(() => refresh());

  function refresh(): void {
    mailInbox.syncAccount();
    const p = store.state;
    applyFeatureGates();
    const loc = getLocation();
    const portrait = getPortraitStyle(p.starterHeroId ?? p.activeParty[0] ?? 'warden');
    avatarEl.textContent = portrait ? '' : (p.playerName.trim()[0] ?? 'X').toUpperCase();
    avatarEl.style.backgroundImage = portrait?.backgroundImage ?? '';
    avatarEl.style.backgroundPosition = portrait?.backgroundPosition ?? '';
    nameEl.textContent = p.playerName;
    const tier = getRankTier(p.adventurerRank);
    const titleLabel = p.activeTitle || tier.name;
    rankBadgeEl.textContent = String(p.adventurerRank);
    rankBadgeEl.setAttribute('aria-label', `Adventurer Rank ${p.adventurerRank}`);
    avatarBtn.title = `${p.playerName} · Rank ${p.adventurerRank} · ${titleLabel} · UID #${p.playerUid} — Click for Profile & Settings`;
    const claimableTotal = countClaimableJournalTasks(p).total;
    journalBadge.textContent = String(claimableTotal);
    journalBadge.hidden = claimableTotal === 0;
    const albumClaimable = countClaimableMilestones(p.monsterAlbum);
    const hasEquipUpgrade = summarizeUnseenEquipUpgrades(p).hasAny;
    const troopsUpgradeDot = bar.querySelector<HTMLElement>('#floating-troops-upgrade-dot');
    const mobileMenuUpgradeDot = bar.querySelector<HTMLElement>('#mobile-menu-upgrade-dot');
    if (troopsUpgradeDot) troopsUpgradeDot.hidden = !hasEquipUpgrade;
    if (mobileMenuUpgradeDot) mobileMenuUpgradeDot.hidden = !hasEquipUpgrade && albumClaimable === 0;
    goldEl.textContent = formatCompactNumber(p.gold);
    goldWrapEl.title = `Gold: ${p.gold.toLocaleString()}`;
    marksEl.textContent = formatCompactNumber(p.marks);
    marksWrapEl.title = `Grave Marks: ${p.marks.toLocaleString()}`;
    const cp = combatPowerBreakdown(p);
    cpEl.innerHTML = cp.buffDelta > 0
      ? `CP ${formatCompactNumber(cp.total)} <span class="fh-cp-buff" title="Active Alchemy Buffs">+${formatCompactNumber(cp.buffDelta)}</span>`
      : `CP ${formatCompactNumber(cp.total)}`;
    cpEl.title = cp.buffDelta > 0
      ? `Combat Power: ${cp.total.toLocaleString()} (+${cp.buffDelta.toLocaleString()} Alchemy Buff) — Click for breakdown`
      : `Combat Power: ${cp.total.toLocaleString()} — Click for breakdown`;
    const cpModal = document.getElementById('cp-breakdown-modal') as HTMLDialogElement | null;
    if (cpModal?.open) renderCpBreakdown(p, cp);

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
    const stage = getActiveFieldStage?.() ?? 1;
    const range = isWildMap(loc) && hasFieldStages(loc) ? fieldStageMonsterLevelRange(loc, stage) : null;
    let dropVisible = false;
    if (range) {
      const partyLevel = p.activeParty.reduce((max, id) => Math.max(max, getTroopProgress(p, id).level), 1);
      const pctAtMin = levelGapDropPct(partyLevel - range.min);
      const pctAtMax = levelGapDropPct(partyLevel - range.max);
      const lowPct = Math.min(pctAtMin, pctAtMax);
      const highPct = Math.max(pctAtMin, pctAtMax);
      if (lowPct < 100) {
        const pctText = lowPct === highPct ? `${lowPct}%` : `${lowPct}–${highPct}%`;
        const lvlText = range.min === range.max ? `Lv. ${range.min}` : `Lv. ${range.min}–${range.max}`;
        dropVisible = true;
        dropPenaltyBtn.dataset.tier = lowPct <= 60 ? 'low' : 'warn';
        dropValEl.textContent = `Drop ${pctText}`;
        const tip = `Stage monsters: ${lvlText} · Highest party hero: Lv. ${partyLevel}\n${DROP_LEVEL_FACTOR_TOOLTIP}`;
        dropPenaltyBtn.title = tip;
        dropPenaltyPop.textContent = tip;
      }
    }
    dropWrapEl.hidden = !dropVisible;
    if (!dropVisible) {
      dropPenaltyPop.hidden = true;
      dropPenaltyBtn.setAttribute('aria-expanded', 'false');
    }
    metrics.hidden = fpsEl.hidden && dropWrapEl.hidden;
    const metricsHost = minimap?.metricsHost ?? bar;
    if (metrics.parentElement !== metricsHost) metricsHost.append(metrics);
    partyQuest.refresh(claimableTotal);
    syncTodBadge(dayNightClock.getState());
    todBtn.hidden = !isOutdoorMap(loc);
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

  const cpBreakdownModal = $<HTMLDialogElement>('cp-breakdown-modal');
  const cpBreakdownBody = $('cp-breakdown-body');

  const todBtn = $<HTMLButtonElement>('fh-tod');
  const todIcon = $('fh-tod-icon');
  const todAuto = $('fh-tod-auto');
  function syncTodBadge(st: DayNightState): void {
    todIcon.textContent = st.icon;
    todAuto.hidden = st.mode !== 'auto';
    todBtn.dataset.phase = st.phase;
    todBtn.dataset.mode = st.mode;
    const modeLabel = st.mode === 'auto' ? 'Auto cycle' : 'Locked';
    todBtn.title = `Time of day: ${st.phaseLabel} (${modeLabel}) — click to cycle Auto / Day / Dusk / Night`;
    todBtn.setAttribute('aria-label', `Time of day: ${st.phaseLabel}, ${modeLabel}`);
  }
  todBtn.addEventListener('click', () => {
    sound.ui('ui_button-click');
    syncTodBadge(dayNightClock.cycleMode());
  });
  dayNightClock.subscribe(syncTodBadge);
  window.setInterval(() => {
    if (!todBtn.hidden) syncTodBadge(dayNightClock.getState());
  }, 1500);

  function renderCpBreakdown(p: typeof store.state, cp = combatPowerBreakdown(p)): void {
    const rankMods = adventurerRankCpModifiers(p.adventurerRank);
    const pct = (val: number) => (cp.total > 0 ? Math.round((val / cp.total) * 100) : 0);
    const categories = [
      {
        name: 'Stats & Levels',
        sub: 'Attributes, gear stats, temper, enchant stats, album & codex',
        val: cp.stats,
      },
      {
        name: 'Gear, Enchants & Cards',
        sub: 'Item rarity tiers, elements, enchant procs & card passives',
        val: cp.gearEffects,
      },
      {
        name: 'Combat Skills',
        sub: 'Slotted actives, ultimates, learned passives & retreat',
        val: cp.skills,
      },
      {
        name: 'Adventurer Rank',
        sub: `Rank ${rankMods.rank} · +${rankMods.auraBonusPct}% Party Aura`,
        val: cp.adventurerRank,
      },
    ];
    const heroRows = cp.byHero.map((h) => `
      <div class="cp-hero-row">
        <div class="cp-hero-name">
          ${h.name} <span class="cp-cat-pct">Lv ${h.level}</span>
          <span class="cp-hero-sub">Stats ${(h.stats + h.levelCp).toLocaleString()} · Gear ${h.gearEffects.toLocaleString()} · Skills ${h.skills.toLocaleString()}</span>
        </div>
        <span class="cp-hero-val">${h.total.toLocaleString()}</span>
      </div>
    `).join('');

    cpBreakdownBody.innerHTML = `
      <div class="cp-summary-bar">
        <span class="cp-summary-total">${cp.total.toLocaleString()} CP</span>
        ${cp.buffDelta > 0 ? `<span class="cp-summary-buff">+${cp.buffDelta.toLocaleString()} Alchemy Buff</span>` : ''}
      </div>
      <div class="cp-section-label">Party Breakdown</div>
      <div class="cp-cat-list">
        ${categories.map((c) => `
          <div class="cp-cat-row">
            <div class="cp-cat-name">
              ${c.name}
              <span class="cp-cat-sub">${c.sub}</span>
            </div>
            <span class="cp-cat-val">${c.val.toLocaleString()}<span class="cp-cat-pct">${pct(c.val)}%</span></span>
          </div>
        `).join('')}
      </div>
      <div class="cp-section-label">Active Party (${cp.byHero.length})</div>
      <div class="cp-hero-list">
        ${heroRows || '<div class="cp-cat-sub">No active heroes deployed.</div>'}
      </div>
    `;
  }

  cpEl.addEventListener('click', () => {
    renderCpBreakdown(store.state);
    if (!cpBreakdownModal.open) cpBreakdownModal.showModal();
  });
  $('cp-breakdown-x').addEventListener('click', () => cpBreakdownModal.close());
  $('cp-breakdown-close').addEventListener('click', () => cpBreakdownModal.close());
  cpBreakdownModal.addEventListener('click', (e) => {
    if (e.target === cpBreakdownModal) cpBreakdownModal.close();
  });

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
    if (!isVerifiedAdmin()) return;
    onTravel('dummytest');
  });

  function openSettingsModal(): void {
    showFieldInput();
    const p = store.state;
    const tier = getRankTier(p.adventurerRank);
    nameInput.value = p.playerName;
    uidVal.textContent = `UID #${p.playerUid}`;
    settingsRankVal.textContent = `Rank ${p.adventurerRank} · ${p.activeTitle || tier.name}`;
    raidsDisabledInput.checked = p.raidsDisabled;
    showFpsInput.checked = p.showFps;
    crispZoomInput.checked = p.crispZoom;
    showSound(p.sound);
    const pct = Math.round(p.hudScale * 100);
    hudScaleInput.value = String(pct);
    hudScaleVal.textContent = `${pct}%`;
    settingsStatus.textContent = '';
    settingsModal.showModal();
  }
  settingsBtn.addEventListener('click', openSettingsModal);
  avatarBtn.addEventListener('click', () => {
    sound.ui('ui_button-click');
    openSettingsModal();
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
  fieldInput.addEventListener('change', async () => {
    const inputMode = fieldInput.value === 'desktop' ? 'desktop' : 'controller';
    fieldInput.disabled = true;
    try {
      const result = await store.commit(p => ({
        ok: true, state: { ...p, fieldControls: { ...p.fieldControls, inputMode } },
      }));
      if (!result.ok) throw new Error('Control setting rejected');
      settingsStatus.textContent = 'Party controls saved.';
      settingsStatus.className = 'save-state credited';
    } catch {
      settingsStatus.textContent = 'Could not save party controls.';
      settingsStatus.className = 'save-state failed';
    } finally {
      fieldInput.disabled = false;
      showFieldInput();
    }
  });
  targetSnapInput.addEventListener('change', async () => {
    const targetSnap = targetSnapInput.checked;
    targetSnapInput.disabled = true;
    try {
      const result = await store.commit(p => ({
        ok: true, state: { ...p, fieldControls: { ...p.fieldControls, targetSnap } },
      }));
      if (!result.ok) throw new Error('Target snap setting rejected');
      settingsStatus.textContent = 'Target snap saved.';
      settingsStatus.className = 'save-state credited';
    } catch {
      settingsStatus.textContent = 'Could not save target snap.';
      settingsStatus.className = 'save-state failed';
    } finally {
      targetSnapInput.disabled = false;
      showFieldInput();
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
      settingsStatus.textContent = showFpsInput.checked ? 'FPS & ping counter shown.' : 'FPS & ping counter hidden.';
      settingsStatus.className = 'save-state credited';
      refresh();
    } else {
      showFpsInput.checked = store.state.showFps;
      settingsStatus.textContent = 'Could not update FPS & ping setting.';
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
  const signOutLocalBtn = $<HTMLButtonElement>('settings-sign-out-local');
  const signInBtn = $<HTMLButtonElement>('settings-sign-in');
  const signUpBtn = $<HTMLButtonElement>('settings-sign-up');
  const versionEl = $('settings-version');
  let signOutSyncFailed = false;

  const refreshAccountSection = () => {
    const account = getAccount?.() ?? null;
    signOutLocalBtn.hidden = !account || (!signOutSyncFailed && cloudSync.active);
    signOutBtn.textContent = signOutSyncFailed ? 'Retry Sync & Sign Out' : 'Sign Out';
    const authReady = isSupabaseConfigured();
    if (account) {
      const syncState = cloudSync.state;
      const syncSuffix = !cloudSync.active
        ? ' · Sync paused. Restart to check cloud progress.'
        : syncState.status === 'syncing'
        ? ' · Syncing…'
        : syncState.status === 'error'
          ? ' · Sync error'
          : syncState.lastSyncedAt
            ? ` · Synced ${new Date(syncState.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : ' · Cloud Sync active';
      accountSummaryEl.textContent = `Signed in as @${account.username} (${account.email})${syncSuffix}`;
      syncNowBtn.hidden = !cloudSync.active;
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

  const completeSignOut = async (mode: 'sync' | 'local') => {
    if (signOutBtn.disabled) return;
    signOutBtn.disabled = true;
    signOutLocalBtn.disabled = true;
    let leaving = false;
    try {
      const result = await finishSettingsSignOut(store, mode, {
        syncNow: () => cloudSync.syncNow(),
        signOutAccount,
        stop: () => cloudSync.stop(),
      });
      if (result.kind === 'signed-out') {
        leaving = true;
        onAccountChange?.(null);
        mailInbox.syncAccount();
        refreshAccountSection();
        settingsStatus.textContent = 'Signed out. Returning to login…';
        settingsStatus.className = 'save-state credited';
        window.setTimeout(() => window.location.reload(), 350);
        return;
      }
      if (result.kind === 'sync-failed') signOutSyncFailed = true;
      settingsStatus.textContent = result.kind === 'sync-failed'
        ? `Cloud sync failed. You're still signed in. ${result.error}`
        : `Sign-out failed. ${result.error}`;
      settingsStatus.className = 'save-state failed';
      refreshAccountSection();
    } finally {
      if (!leaving) {
        signOutBtn.disabled = false;
        signOutLocalBtn.disabled = false;
      }
    }
  };

  signOutBtn.addEventListener('click', () => {
    if (signOutSyncFailed || window.confirm('Sync your progress and sign out?')) void completeSignOut('sync');
  });
  signOutLocalBtn.addEventListener('click', () => {
    if (window.confirm('Sign out without uploading the latest progress? Your save will stay on this device.')) {
      void completeSignOut('local');
    }
  });

  const openInGameAuth = (initialView: 'signin' | 'signup') => {
    openAuthModal({
      host: appRoot,
      initialView,
      onSignedIn: async (account) => {
        signInBtn.disabled = true;
        signUpBtn.disabled = true;
        settingsStatus.textContent = 'Checking cloud progress…';
        settingsStatus.className = 'save-state';
        const result = await resolveGuestSignIn(account.userId, store, (record, local) => openSaveConflictModal({
          host: appRoot,
          username: account.username,
          mode: record ? 'conflict' : 'link-guest',
          fromSettings: true,
          local: summarizeSave(local),
          cloud: record ? summarizeSave(record.data, record.updatedAt) : undefined,
        }), { fetchCloudSave, uploadCloudSave, signOutAccount });
        if (result.kind === 'ready' && result.reload) {
          settingsStatus.textContent = 'Cloud save loaded. Reloading…';
          window.location.reload();
          return;
        }
        signInBtn.disabled = false;
        signUpBtn.disabled = false;
        if (result.kind !== 'ready') {
          settingsStatus.textContent = result.kind === 'cancelled' ? 'Sign-in cancelled.' : result.error;
          settingsStatus.className = result.kind === 'error' ? 'save-state failed' : 'save-state';
          return;
        }
        onAccountChange?.(account);
        cloudSync.start(account.userId, store);
        mailInbox.syncAccount();
        signOutSyncFailed = false;
        refreshAccountSection();
        settingsStatus.textContent = `Signed in as @${account.username}. Local save uploaded.`;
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
        if (getAccount?.()) {
          const sync = await cloudSync.syncNow();
          if (!sync.ok) {
            settingsStatus.textContent = `Save imported locally. Cloud sync failed: ${sync.error}`;
            settingsStatus.className = 'save-state failed';
            return;
          }
        }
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
    const account = getAccount?.();
    if (account) cloudSync.stop();
    try {
      await store.reset();
      settingsStatus.textContent = 'Save reset. Reloading…';
      settingsStatus.className = 'save-state credited';
      window.setTimeout(() => window.location.reload(), 450);
    } catch {
      if (account) cloudSync.start(account.userId, store);
      settingsStatus.textContent = 'Could not reset save.';
      settingsStatus.className = 'save-state failed';
    }
  });

  let fpsRafId: number | null = null;
  let fpsWindowStart = 0;
  let fpsLastFrame = 0;
  let fpsFrames = 0;
  let fpsMaxDeltaMs = 0;
  let latestFps: number | null = null;
  let latestMaxDeltaMs = 0;

  const pingTarget = resolvePingTarget();
  let latestPing: PingSample = { status: 'pending', ms: null, target: pingTarget };
  let pingTimerId: number | null = null;
  let pingAbort: AbortController | null = null;
  let pingInFlight = false;

  function renderPerfBadge(): void {
    const fTier = latestFps === null ? null : fpsTier(latestFps);
    const pTier = pingTier(latestPing);
    fpsEl.dataset.tier = worstTier(fTier, pTier);
    fpsValEl.textContent = formatPerfLabel(latestFps, latestPing);
    fpsEl.title = formatPerfTooltip(latestFps, latestMaxDeltaMs, latestPing);
  }

  function runPingProbe(): void {
    if (fpsRafId === null || document.hidden || pingInFlight) return;
    pingInFlight = true;
    const controller = new AbortController();
    pingAbort = controller;
    void measurePing(pingTarget, { signal: controller.signal }).then((sample) => {
      if (pingAbort === controller) pingAbort = null;
      pingInFlight = false;
      if (!sample || fpsRafId === null) return;
      latestPing = sample;
      renderPerfBadge();
    });
  }

  function startPingPolling(): void {
    if (pingTimerId !== null) return;
    runPingProbe();
    pingTimerId = window.setInterval(runPingProbe, PING_POLL_MS);
  }

  function stopPingPolling(): void {
    if (pingTimerId !== null) {
      window.clearInterval(pingTimerId);
      pingTimerId = null;
    }
    if (pingAbort) {
      pingAbort.abort();
      pingAbort = null;
    }
    pingInFlight = false;
  }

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
        latestFps = Math.round((fpsFrames * 1000) / elapsed);
        latestMaxDeltaMs = fpsMaxDeltaMs;
        renderPerfBadge();
        resetFpsSample(now);
      }
    }
    fpsRafId = window.requestAnimationFrame(tickFps);
  }

  function setFpsMeterActive(active: boolean): void {
    if (active && fpsRafId === null) {
      fpsWindowStart = 0;
      fpsRafId = window.requestAnimationFrame(tickFps);
      renderPerfBadge();
      if (!document.hidden) startPingPolling();
    } else if (!active && fpsRafId !== null) {
      window.cancelAnimationFrame(fpsRafId);
      fpsRafId = null;
      stopPingPolling();
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (fpsRafId === null) return;
    if (document.hidden) {
      stopPingPolling();
    } else {
      fpsWindowStart = 0;
      startPingPolling();
    }
  });

  window.addEventListener('online', () => {
    if (fpsRafId !== null && !document.hidden) runPingProbe();
  });

  window.addEventListener('offline', () => {
    if (fpsRafId === null) return;
    latestPing = { status: 'offline', ms: null, target: pingTarget };
    renderPerfBadge();
  });

  store.onChange(() => {
    scene.syncEquippedWeapons(store.state);
    world?.syncEquippedWeapons(store.state);
    refresh();
  });
  scene.events.on('hud-sync', refresh);
  window.setInterval(refresh, 400);
  refresh();

  return { topBar: bar, questHost: partyQuest.quest, revealQuest: partyQuest.revealQuest, refresh };
}
