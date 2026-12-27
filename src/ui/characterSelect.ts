import './characterSelect.css';
import campManifest from '../../assets/ui/char-select/camp-manifest.json';
import CAMP_BG_URL from '../../assets/ui/char-select/camp-bg.webp';
import CAMP_BG_VIDEO_URL from '../../assets/ui/char-select/camp-bg.mp4';
import WARDEN_IDLE_SHEET from '../../assets/ui/char-select/heroes/warden-idle.png';
import WARDEN_SELECT_SHEET from '../../assets/ui/char-select/heroes/warden-select.png';
import WIZARD_IDLE_SHEET from '../../assets/ui/char-select/heroes/wizard-idle.png';
import WIZARD_SELECT_SHEET from '../../assets/ui/char-select/heroes/wizard-select.png';
import PRIEST_IDLE_SHEET from '../../assets/ui/char-select/heroes/priest-idle.png';
import PRIEST_SELECT_SHEET from '../../assets/ui/char-select/heroes/priest-select.png';
import ROGUE_IDLE_SHEET from '../../assets/ui/char-select/heroes/rogue-idle.png';
import ROGUE_SELECT_SHEET from '../../assets/ui/char-select/heroes/rogue-select.png';
import type { ProgressionStore } from '../game/save';
import type { SkillDemoView } from '../game/SkillDemoView';
import {
  completeGuestOnboarding,
  STARTER_HERO_IDS,
  type StarterHeroId,
} from '../sim/progression';
import { SKILL_BY_ID } from '../sim/skills';

const RANDOM_NAMES = [
  'Aldric', 'Lyra', 'Kaelen', 'Seraphina', 'Bramwell', 'Vesper',
  'Rowan', 'Isolde', 'Cinder', 'Thane', 'Mira', 'Orin',
];

interface HeroProfile {
  id: StarterHeroId;
  name: string;
  shortName: string;
  roleLabel: string;
  accent: string;
  hook: string;
  stats: { offense: number; defense: number; support: number };
  showcaseSkills: readonly string[];
  idleSheet: string;
  selectSheet: string;
}

const HERO_PROFILES: readonly HeroProfile[] = [
  {
    id: 'warden',
    name: 'Lantern Warden',
    shortName: 'Warden',
    roleLabel: 'Melee · Tank',
    accent: '#f0b84c',
    hook: 'Lead from the front — soak heavy hits and cleave packs with lantern steel.',
    stats: { offense: 3, defense: 5, support: 2 },
    showcaseSkills: [
      'warden-sweeping-cut',
      'warden-tempered-strike',
      'warden-lantern-flare',
      'warden-sword-spin',
    ],
    idleSheet: WARDEN_IDLE_SHEET,
    selectSheet: WARDEN_SELECT_SHEET,
  },
  {
    id: 'wizard',
    name: 'Wizard',
    shortName: 'Wizard',
    roleLabel: 'Mage · AoE Burst',
    accent: '#59b8ff',
    hook: 'Melt enemy waves from afar with crackling firebolts and storm rain.',
    stats: { offense: 5, defense: 2, support: 2 },
    showcaseSkills: [
      'wizard-firebolt',
      'wizard-storm-rain',
      'wizard-frost-nova',
      'wizard-meteor-storm',
    ],
    idleSheet: WIZARD_IDLE_SHEET,
    selectSheet: WIZARD_SELECT_SHEET,
  },
  {
    id: 'priest',
    name: 'Priest',
    shortName: 'Priest',
    roleLabel: 'Mage · Healer',
    accent: '#9cf0a4',
    hook: 'Keep your squad standing with clutch heals and searing holy light.',
    stats: { offense: 2, defense: 3, support: 5 },
    showcaseSkills: [
      'priest-mend',
      'priest-purifying-light',
      'priest-consecrated-nova',
      'priest-seraphim-sanctuary',
    ],
    idleSheet: PRIEST_IDLE_SHEET,
    selectSheet: PRIEST_SELECT_SHEET,
  },
  {
    id: 'rogue',
    name: 'Rogue',
    shortName: 'Rogue',
    roleLabel: 'Melee · Crit Striker',
    accent: '#e07aff',
    hook: 'Dart through shadows to land rapid, high-crit dagger finishers.',
    stats: { offense: 5, defense: 2, support: 1 },
    showcaseSkills: [
      'rogue-backstab',
      'rogue-fan-of-knives',
      'rogue-shadow-step',
      'rogue-thousand-cuts',
    ],
    idleSheet: ROGUE_IDLE_SHEET,
    selectSheet: ROGUE_SELECT_SHEET,
  },
];

const HERO_BY_ID: Record<StarterHeroId, HeroProfile> = Object.fromEntries(
  HERO_PROFILES.map((h) => [h.id, h]),
) as Record<StarterHeroId, HeroProfile>;

const AUTO_CYCLE_MS = 3800;
const MANUAL_HOLD_MS = 9000;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function statPipsMarkup(value: number): string {
  return Array.from({ length: 5 }, (_, i) =>
    `<span class="cs-stat-pip${i < value ? ' is-filled' : ''}" aria-hidden="true"></span>`,
  ).join('');
}

export interface CharacterSelectOptions {
  defaultName?: string;
  accountLabel?: string;
}

/**
 * Full-screen interactive 2.5D Wayside Lantern Camp character selection screen.
 * Clicking a starter hero smoothly zooms the camera onto them, slides in the
 * Left RPG Hero/Name Card, and auto-cycles their live combat skills on the
 * Right via SkillDemoView.
 */
export function openCharacterSelect(
  store: ProgressionStore,
  host: HTMLElement,
  onComplete: () => void | Promise<void>,
  options?: CharacterSelectOptions,
): void {
  document.getElementById('char-select-overlay')?.remove();

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobileQuery = window.matchMedia('(max-width: 780px)');

  const initialName = (options?.defaultName ?? '').trim().slice(0, 24);
  const saveHintLabel = options?.accountLabel ?? 'saved locally as Guest';
  const stageW = campManifest.stage.width;
  const stageH = campManifest.stage.height;

  let selectedId: StarterHeroId | null = null;
  let activeSkillIdx = 0;
  let mobileTab: 'hero' | 'skills' = 'hero';
  let disposed = false;

  let demoView: SkillDemoView | null = null;
  let demoInitPromise: Promise<void> | null = null;
  let skillIcons: Readonly<Record<string, string>> = {};
  let cycleTimer: number | null = null;
  let rafId = 0;

  // Per-hero sprite animation state
  const heroAnim = new Map<StarterHeroId, { mode: 'idle' | 'select'; startMs: number; lastFrame: number }>();
  for (const id of STARTER_HERO_IDS) {
    heroAnim.set(id, { mode: 'idle', startMs: performance.now() + Math.random() * 600, lastFrame: -1 });
  }

  const overlay = document.createElement('section');
  overlay.id = 'char-select-overlay';
  overlay.className = 'char-select-overlay';
  overlay.dataset.mobileTab = mobileTab;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Choose Your First Hero');

  const hotspotsMarkup = HERO_PROFILES.map((hero) => {
    const spec = campManifest.heroes[hero.id];
    const widthPct = ((spec.idle.frameWidth * spec.scale) / stageW) * 100;
    const heightPct = ((spec.idle.frameHeight * spec.scale) / stageH) * 100;
    return `
      <button
        type="button"
        class="cs-hero-hotspot"
        data-hero-id="${hero.id}"
        style="left:${(spec.anchorX * 100).toFixed(4)}%;top:${(spec.anchorY * 100).toFixed(4)}%;width:${widthPct.toFixed(4)}%;height:${heightPct.toFixed(4)}%;--hero-accent:${hero.accent}"
        aria-label="Inspect ${hero.name}, ${hero.roleLabel}"
      >
        <span class="cs-hero-ring" aria-hidden="true"></span>
        <span
          class="cs-hero-sprite"
          data-hero-sprite="${hero.id}"
          aria-hidden="true"
          style="background-image:url('${hero.idleSheet}');background-size:${spec.idle.frames * 100}% 100%"
        ></span>
        <span class="cs-hero-nameplate">
          <strong>${hero.name}</strong>
          <span>${hero.roleLabel}</span>
        </span>
      </button>
    `;
  }).join('');

  const switcherDotsMarkup = HERO_PROFILES.map((hero) => `
    <button
      type="button"
      class="cs-switch-dot"
      data-switch-id="${hero.id}"
      style="--dot-accent:${hero.accent}"
    >${hero.shortName}</button>
  `).join('');

  overlay.innerHTML = `
    <div class="cs-stage-viewport" id="cs-stage-viewport">
      <div class="cs-camera-rig" id="cs-camera-rig">
        <img class="cs-backdrop-poster" src="${CAMP_BG_URL}" alt="" draggable="false">
        <video class="cs-backdrop-video" id="cs-backdrop-video" autoplay muted loop playsinline preload="none" disablepictureinpicture></video>
        ${hotspotsMarkup}
      </div>
      <div class="cs-vignette" aria-hidden="true"></div>
    </div>

    <header class="cs-top-bar">
      <button type="button" class="cs-top-btn" id="cs-back-login">◂ Back to Login</button>
      <div class="cs-overview-banner">
        <span class="cs-overview-eyebrow">WAYSIDE LANTERN CAMP</span>
        <h2 class="cs-overview-title">Choose Your First Hero</h2>
        <p class="cs-overview-sub">Tap a hero by the lantern to preview their skills — you can recruit the rest as you play.</p>
      </div>
      <span></span>
    </header>

    <div class="cs-mobile-tabs" role="tablist" aria-label="Character setup tabs">
      <button type="button" class="cs-mobile-tab is-active" data-mobile-tab-btn="hero" role="tab" aria-selected="true">Hero &amp; Name</button>
      <button type="button" class="cs-mobile-tab" data-mobile-tab-btn="skills" role="tab" aria-selected="false">Skill Preview</button>
    </div>

    <aside class="cs-panel cs-panel-left" id="cs-panel-left" aria-label="Hero details and adventurer name">
      <div class="cs-hero-header">
        <span class="cs-role-pill" id="cs-role-pill"></span>
        <h3 class="cs-hero-title" id="cs-hero-title"></h3>
        <p class="cs-hero-hook" id="cs-hero-hook"></p>
      </div>

      <div class="cs-stat-bars" id="cs-stat-bars" aria-label="Class strengths"></div>

      <div class="cs-name-field">
        <label class="cs-name-label" for="cs-name-input">
          <span>Adventurer Name</span>
          <span class="cs-name-count"><span id="cs-name-count">${initialName.length}</span> / 24</span>
        </label>
        <div class="cs-name-row">
          <input
            id="cs-name-input"
            class="cs-name-input"
            type="text"
            maxlength="24"
            autocomplete="nickname"
            placeholder="Enter your name…"
            value="${escapeHtml(initialName)}"
          >
          <button type="button" class="cs-dice-btn" id="cs-random-name" title="Roll a random fantasy name" aria-label="Roll random name">🎲</button>
        </div>
        <span class="cs-name-hint">${escapeHtml(saveHintLabel)}</span>
      </div>

      <p class="cs-error" id="cs-error" role="alert"></p>
      <button type="button" class="cs-cta-btn" id="cs-begin-btn">Begin Adventure ▸</button>
      <p class="cs-reassurance">Don't worry — you can recruit all 4 heroes and 15+ more classes as you play!</p>
    </aside>

    <aside class="cs-panel cs-panel-right" id="cs-panel-right" aria-label="Live combat skill preview">
      <div class="cs-skill-header">
        <span class="cs-skill-eyebrow">LIVE SKILL PREVIEW</span>
        <span class="cs-skill-cat-pill" id="cs-skill-cat">Active</span>
      </div>

      <div class="cs-demo-stage" id="cs-demo-stage">
        <div class="cs-demo-loading" id="cs-demo-loading">Loading combat preview…</div>
      </div>

      <div class="cs-active-skill-meta">
        <h4 class="cs-active-skill-name" id="cs-active-skill-name"></h4>
        <p class="cs-active-skill-desc" id="cs-active-skill-desc"></p>
      </div>

      <div class="cs-skill-pills" id="cs-skill-pills" role="tablist" aria-label="Hero showcase skills"></div>
    </aside>

    <nav class="cs-bottom-bar" aria-label="Switch starter hero">
      <button type="button" class="cs-switch-arrow" id="cs-prev-hero" aria-label="Previous hero">◀</button>
      ${switcherDotsMarkup}
      <button type="button" class="cs-switch-arrow" id="cs-next-hero" aria-label="Next hero">▶</button>
      <button type="button" class="cs-camp-back-btn" id="cs-back-camp">Camp View</button>
    </nav>
  `;

  host.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('is-visible'));

  const $ = <T extends HTMLElement>(id: string) => overlay.querySelector<T>(`#${id}`)!;
  const viewportEl = $('cs-stage-viewport');
  const rigEl = $('cs-camera-rig');
  const videoEl = $<HTMLVideoElement>('cs-backdrop-video');
  const leftPanel = $('cs-panel-left');
  const rightPanel = $('cs-panel-right');
  const rolePillEl = $('cs-role-pill');
  const heroTitleEl = $('cs-hero-title');
  const heroHookEl = $('cs-hero-hook');
  const statBarsEl = $('cs-stat-bars');
  const nameInput = $<HTMLInputElement>('cs-name-input');
  const nameCountEl = $('cs-name-count');
  const errorEl = $('cs-error');
  const beginBtn = $<HTMLButtonElement>('cs-begin-btn');
  const skillCatEl = $('cs-skill-cat');
  const demoStageEl = $('cs-demo-stage');
  const demoLoadingEl = $('cs-demo-loading');
  const activeSkillNameEl = $('cs-active-skill-name');
  const activeSkillDescEl = $('cs-active-skill-desc');
  const skillPillsEl = $('cs-skill-pills');

  const hotspotEls = new Map<StarterHeroId, HTMLButtonElement>();
  const spriteEls = new Map<StarterHeroId, HTMLElement>();
  for (const hero of HERO_PROFILES) {
    const btn = overlay.querySelector<HTMLButtonElement>(`[data-hero-id="${hero.id}"]`);
    const sp = overlay.querySelector<HTMLElement>(`[data-hero-sprite="${hero.id}"]`);
    if (btn) hotspotEls.set(hero.id, btn);
    if (sp) spriteEls.set(hero.id, sp);
  }
  const switchDots = [...overlay.querySelectorAll<HTMLButtonElement>('[data-switch-id]')];
  const mobileTabBtns = [...overlay.querySelectorAll<HTMLButtonElement>('[data-mobile-tab-btn]')];

  // Start looping backdrop video unless reduced motion is preferred.
  if (!reducedMotion.matches) {
    videoEl.addEventListener('playing', () => videoEl.classList.add('is-playing'), { once: true });
    videoEl.src = CAMP_BG_VIDEO_URL;
    videoEl.load();
    void videoEl.play().catch(() => {});
  }

  // Eagerly warm up SkillDemoView in the background while the player views the wide camp.
  window.setTimeout(() => {
    if (!disposed) void ensureDemoReady();
  }, 120);

  // ---- 2.5D Camera Framing Math ----
  const updateCameraTransform = () => {
    const rect = viewportEl.getBoundingClientRect();
    const vpW = Math.max(1, rect.width);
    const vpH = Math.max(1, rect.height);
    const coverScale = Math.max(vpW / stageW, vpH / stageH);

    if (!selectedId) {
      rigEl.style.transform = `translate(-50%, -50%) scale(${coverScale.toFixed(5)})`;
      return;
    }

    const spec = campManifest.heroes[selectedId];
    const isMobile = mobileQuery.matches;
    const zoomMultiplier = isMobile ? Math.min(spec.zoomScale, 1.85) : spec.zoomScale;
    const finalScale = coverScale * zoomMultiplier;

    const targetX = spec.zoomTarget.x;
    const targetY = spec.zoomTarget.y;
    const desiredScreenX = isMobile ? 0.5 : spec.zoomTarget.screenX;
    const desiredScreenY = isMobile ? 0.21 : spec.zoomTarget.screenY;

    let offsetX = (desiredScreenX - 0.5) * vpW - (targetX - 0.5) * stageW * finalScale;
    let offsetY = (desiredScreenY - 0.5) * vpH - (targetY - 0.5) * stageH * finalScale;

    // Clamp so stage edges never expose empty background bars
    const maxOffsetX = Math.max(0, (stageW * finalScale - vpW) / 2);
    const maxOffsetY = Math.max(0, (stageH * finalScale - vpH) / 2);
    offsetX = Math.max(-maxOffsetX, Math.min(maxOffsetX, offsetX));
    offsetY = Math.max(-maxOffsetY, Math.min(maxOffsetY, offsetY));

    rigEl.style.transform =
      `translate(calc(-50% + ${offsetX.toFixed(1)}px), calc(-50% + ${offsetY.toFixed(1)}px)) scale(${finalScale.toFixed(5)})`;
  };

  const resizeObserver = new ResizeObserver(() => updateCameraTransform());
  resizeObserver.observe(viewportEl);
  updateCameraTransform();

  // ---- Sprite Strip Animation Loop ----
  const tickSprites = (now: number) => {
    if (disposed) return;
    for (const hero of HERO_PROFILES) {
      const sp = spriteEls.get(hero.id);
      const state = heroAnim.get(hero.id);
      if (!sp || !state) continue;
      const spec = campManifest.heroes[hero.id];
      const clip = state.mode === 'select' ? spec.select : spec.idle;
      const elapsed = Math.max(0, now - state.startMs);
      const rawFrame = reducedMotion.matches ? 0 : Math.floor((elapsed / 1000) * clip.fps);

      if (state.mode === 'select' && rawFrame >= clip.frames) {
        state.mode = 'idle';
        state.startMs = now;
        state.lastFrame = -1;
        sp.style.backgroundImage = `url('${hero.idleSheet}')`;
        sp.style.backgroundSize = `${spec.idle.frames * 100}% 100%`;
        sp.style.backgroundPosition = '0% 0%';
        continue;
      }

      const frame = rawFrame % clip.frames;
      if (frame !== state.lastFrame) {
        state.lastFrame = frame;
        const pct = clip.frames > 1 ? (frame / (clip.frames - 1)) * 100 : 0;
        sp.style.backgroundPosition = `${pct.toFixed(4)}% 0%`;
      }
    }
    rafId = requestAnimationFrame(tickSprites);
  };
  rafId = requestAnimationFrame(tickSprites);

  // ---- Live Combat Skill Preview (SkillDemoView) ----
  const clearCycleTimer = () => {
    if (cycleTimer !== null) {
      window.clearTimeout(cycleTimer);
      cycleTimer = null;
    }
  };

  const ensureDemoReady = (): Promise<void> => {
    if (demoInitPromise) return demoInitPromise;
    demoInitPromise = Promise.all([
      import('../game/SkillDemoView'),
      import('../game/assets'),
    ]).then(([{ SkillDemoView: DemoCtor }, { SKILL_ICONS }]) => {
      if (disposed) return;
      skillIcons = SKILL_ICONS;
      renderSkillPills();
      demoView = new DemoCtor(demoStageEl, undefined, () => {
        if (disposed) return;
        demoLoadingEl.classList.add('is-hidden');
        syncSkillDemo(false);
      });
    });
    return demoInitPromise;
  };

  const renderSkillPills = () => {
    if (!selectedId) return;
    const hero = HERO_BY_ID[selectedId];
    skillPillsEl.innerHTML = hero.showcaseSkills.map((skillId, idx) => {
      const def = SKILL_BY_ID[skillId];
      const iconUrl = skillIcons[skillId];
      const iconHtml = iconUrl
        ? `<img class="cs-skill-pill-icon" src="${iconUrl}" alt="" draggable="false">`
        : `<span class="cs-skill-pill-icon" aria-hidden="true"></span>`;
      const isActive = idx === activeSkillIdx;
      return `
        <button
          type="button"
          class="cs-skill-pill${isActive ? ' is-active' : ''}"
          data-skill-idx="${idx}"
          role="tab"
          aria-selected="${isActive}"
          style="--cycle-ms:${AUTO_CYCLE_MS}ms"
        >
          ${iconHtml}
          <span class="cs-skill-pill-label">${escapeHtml(def?.name ?? skillId)}</span>
          <span class="cs-skill-pill-bar" aria-hidden="true"></span>
        </button>
      `;
    }).join('');

    skillPillsEl.querySelectorAll<HTMLButtonElement>('[data-skill-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.skillIdx);
        if (Number.isNaN(idx)) return;
        activeSkillIdx = idx;
        syncSkillDemo(true);
        scheduleAutoCycle(MANUAL_HOLD_MS);
      });
    });
  };

  const syncSkillDemo = (manualTrigger: boolean) => {
    if (!selectedId) return;
    const hero = HERO_BY_ID[selectedId];
    const skillId = hero.showcaseSkills[activeSkillIdx] ?? hero.showcaseSkills[0];
    const def = SKILL_BY_ID[skillId];

    activeSkillNameEl.textContent = def?.name ?? skillId;
    activeSkillDescEl.textContent = def?.description ?? '';
    skillCatEl.textContent = def?.ultimate ? 'Ultimate' : (def?.category ?? 'active').toUpperCase();

    skillPillsEl.querySelectorAll<HTMLButtonElement>('[data-skill-idx]').forEach((btn) => {
      const isActive = Number(btn.dataset.skillIdx) === activeSkillIdx;
      btn.classList.toggle('is-active', isActive);
      btn.classList.remove('is-cycling');
      if (isActive && !manualTrigger && !reducedMotion.matches) {
        // Force reflow so the progress bar restarts cleanly.
        void btn.offsetWidth;
        btn.classList.add('is-cycling');
      }
      btn.setAttribute('aria-selected', String(isActive));
    });

    demoView?.select(
      {
        classId: selectedId,
        skillId,
        skillLevel: 1,
        guardSkin: false,
      },
      manualTrigger,
    );
  };

  const scheduleAutoCycle = (delayMs = AUTO_CYCLE_MS) => {
    clearCycleTimer();
    if (!selectedId || reducedMotion.matches) return;
    cycleTimer = window.setTimeout(() => {
      if (disposed || !selectedId) return;
      const hero = HERO_BY_ID[selectedId];
      activeSkillIdx = (activeSkillIdx + 1) % hero.showcaseSkills.length;
      syncSkillDemo(false);
      scheduleAutoCycle(AUTO_CYCLE_MS);
    }, delayMs);
  };

  // ---- Selection & State Transitions ----
  const selectHero = (id: StarterHeroId) => {
    const changed = selectedId !== id;
    selectedId = id;
    activeSkillIdx = 0;

    const hero = HERO_BY_ID[id];
    overlay.classList.add('is-zoomed');
    leftPanel.style.setProperty('--panel-accent', hero.accent);
    rightPanel.style.setProperty('--panel-accent', hero.accent);

    // Update hero hotspot visual states + trigger select flourish
    for (const h of HERO_PROFILES) {
      const btn = hotspotEls.get(h.id);
      const sp = spriteEls.get(h.id);
      const spec = campManifest.heroes[h.id];
      const isChosen = h.id === id;
      btn?.classList.toggle('is-selected', isChosen);
      btn?.classList.toggle('is-dimmed', !isChosen);
      btn?.setAttribute('aria-pressed', String(isChosen));

      if (isChosen && changed && sp && !reducedMotion.matches) {
        heroAnim.set(h.id, { mode: 'select', startMs: performance.now(), lastFrame: -1 });
        sp.style.backgroundImage = `url('${h.selectSheet}')`;
        sp.style.backgroundSize = `${spec.select.frames * 100}% 100%`;
        sp.style.backgroundPosition = '0% 0%';
      }
    }

    switchDots.forEach((dot) => {
      dot.classList.toggle('is-active', dot.dataset.switchId === id);
    });

    // Update Left Panel
    rolePillEl.textContent = hero.roleLabel;
    heroTitleEl.textContent = hero.name;
    heroHookEl.textContent = hero.hook;
    statBarsEl.innerHTML = `
      <div class="cs-stat-row"><span class="cs-stat-label">Offense</span><div class="cs-stat-pips">${statPipsMarkup(hero.stats.offense)}</div></div>
      <div class="cs-stat-row"><span class="cs-stat-label">Defense</span><div class="cs-stat-pips">${statPipsMarkup(hero.stats.defense)}</div></div>
      <div class="cs-stat-row"><span class="cs-stat-label">Support</span><div class="cs-stat-pips">${statPipsMarkup(hero.stats.support)}</div></div>
    `;
    errorEl.textContent = '';

    // Update Right Panel & Camera
    renderSkillPills();
    updateCameraTransform();
    void ensureDemoReady().then(() => {
      if (disposed || selectedId !== id) return;
      syncSkillDemo(false);
      scheduleAutoCycle(AUTO_CYCLE_MS);
    });
  };

  const resetToCampOverview = () => {
    selectedId = null;
    clearCycleTimer();
    overlay.classList.remove('is-zoomed');
    for (const h of HERO_PROFILES) {
      const btn = hotspotEls.get(h.id);
      btn?.classList.remove('is-selected', 'is-dimmed');
      btn?.setAttribute('aria-pressed', 'false');
    }
    switchDots.forEach((dot) => dot.classList.remove('is-active'));
    demoView?.select(undefined);
    updateCameraTransform();
  };

  const cycleHero = (delta: number) => {
    const currentIdx = selectedId ? STARTER_HERO_IDS.indexOf(selectedId) : 0;
    const nextIdx = (currentIdx + delta + STARTER_HERO_IDS.length) % STARTER_HERO_IDS.length;
    selectHero(STARTER_HERO_IDS[nextIdx]);
  };

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    clearCycleTimer();
    cancelAnimationFrame(rafId);
    resizeObserver.disconnect();
    window.removeEventListener('keydown', onKeyDown);
    videoEl.pause();
    demoView?.dispose();
    demoView = null;
    overlay.classList.add('is-leaving');
    window.setTimeout(() => overlay.remove(), 240);
  };

  // ---- Event Wiring ----
  const triggerSelectFlourish = (id: StarterHeroId) => {
    if (reducedMotion.matches) return;
    const hero = HERO_BY_ID[id];
    const sp = spriteEls.get(id);
    const spec = campManifest.heroes[id];
    const cur = heroAnim.get(id);
    if (!sp || cur?.mode === 'select') return;
    heroAnim.set(id, { mode: 'select', startMs: performance.now(), lastFrame: -1 });
    sp.style.backgroundImage = `url('${hero.selectSheet}')`;
    sp.style.backgroundSize = `${spec.select.frames * 100}% 100%`;
    sp.style.backgroundPosition = '0% 0%';
  };

  for (const hero of HERO_PROFILES) {
    const btn = hotspotEls.get(hero.id);
    if (!btn) continue;
    btn.addEventListener('click', () => selectHero(hero.id));
    btn.addEventListener('mouseenter', () => {
      if (!selectedId) triggerSelectFlourish(hero.id);
    });
    btn.addEventListener('focus', () => {
      if (!selectedId) triggerSelectFlourish(hero.id);
    });
  }

  switchDots.forEach((dot) => {
    dot.addEventListener('click', () => {
      const id = dot.dataset.switchId as StarterHeroId | undefined;
      if (id) selectHero(id);
    });
  });

  $('cs-prev-hero').addEventListener('click', () => cycleHero(-1));
  $('cs-next-hero').addEventListener('click', () => cycleHero(1));
  $('cs-back-camp').addEventListener('click', () => resetToCampOverview());
  $('cs-back-login').addEventListener('click', () => cleanup());

  mobileTabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.mobileTabBtn === 'skills' ? 'skills' : 'hero';
      mobileTab = next;
      overlay.dataset.mobileTab = next;
      mobileTabBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
    });
  });

  nameInput.addEventListener('input', () => {
    nameCountEl.textContent = String(nameInput.value.trim().length);
    if (errorEl.textContent) errorEl.textContent = '';
  });

  $('cs-random-name').addEventListener('click', () => {
    const current = nameInput.value.trim();
    const pool = RANDOM_NAMES.filter((n) => n !== current);
    const pick = pool[Math.floor(Math.random() * pool.length)] ?? RANDOM_NAMES[0];
    nameInput.value = pick;
    nameCountEl.textContent = String(pick.length);
    errorEl.textContent = '';
    nameInput.focus();
  });

  beginBtn.addEventListener('click', async () => {
    if (!selectedId) return;
    const rawName = nameInput.value.trim();
    if (!rawName) {
      errorEl.textContent = 'Please enter a name for your adventurer.';
      if (mobileQuery.matches && mobileTab !== 'hero') {
        mobileTab = 'hero';
        overlay.dataset.mobileTab = 'hero';
      }
      nameInput.focus();
      return;
    }
    beginBtn.disabled = true;
    try {
      const res = await store.commit((p) => completeGuestOnboarding(p, selectedId!, rawName));
      if (!res.ok) {
        errorEl.textContent = 'Please enter a valid name (1–24 characters).';
        beginBtn.disabled = false;
        return;
      }
      cleanup();
      await onComplete();
    } catch {
      errorEl.textContent = 'Could not save your profile. Please try again.';
      beginBtn.disabled = false;
    }
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (disposed) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (selectedId) resetToCampOverview();
      else cleanup();
      return;
    }
    if (document.activeElement === nameInput) {
      if (e.key === 'Enter') {
        e.preventDefault();
        beginBtn.click();
      }
      return;
    }
    if (selectedId) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); cycleHero(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); cycleHero(1); }
    }
  };
  window.addEventListener('keydown', onKeyDown);
}
