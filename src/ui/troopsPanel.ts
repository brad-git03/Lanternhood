import { blenderLoop, hasBlenderKit } from '../sim/class/blender';
import { hpRegenPerTick, manaRegenPerTick } from '../sim/characters';
import { attributeEditorMarkup, mountAttributeEditor } from './attributeEditor';
import { GRAVE_MARK_URL, MENU_ICON_URLS, SKILL_ICONS } from '../game/assets';
import type { ProgressionStore } from '../game/save';
import { SkillDemoView } from '../game/SkillDemoView';
import { DIRECTIONS } from '../sim/clips';
import { hasSkillDemo, type LiveClassId } from '../sim/encounter';
import { editFormationPreset, placeFormationFollower, setFormation } from '../sim/formation';
import {
  fitFormationPattern, FORMATION_DEPTH, FORMATION_HALF_WIDTH, FORMATION_TEMPLATES, formationTemplate,
  isSingleFile, type FormationCell, type FormationTemplate,
} from '../sim/formationPattern';
import {
  autoEquipActiveSkills, downgradeSkill, equipActiveSkill, getActiveSkillSlots,
  getTroopProgress, MAX_ACTIVE_SKILL_SLOTS, respecSkills, setActiveSkillSlot, SKILL_RESPEC_COST,
  skillLevel, skillPrereqMet, unlockAllTroopSkills, upgradeSkill, xpToNext,
  type Attribute, type Progression,
} from '../sim/progression';
import { activePartyLimit, addTroopToParty, ALL_TROOP_INFO, MAX_ACTIVE_PARTY, reserveTroopRoster, unlockAllCharacters } from '../sim/shop';
import { rankRequiredForSlot } from '../sim/adventurerRank';
import { onDevConfigChange } from '../sim/devConfig';
import {
  buildTroopSkillTree, computeSkillPreviewStats, getChildSkillIds, getParentSkillId,
  type SkillTreeNode,
} from '../sim/skillTree';
import { formatSkillCooldown, formatSkillCost, isEmergencyRetreatSkill, isInnateSkill, SKILL_BY_ID, skillsForTroop } from '../sim/skills';
import { deriveStats, DEX_CAST_SPEED_CAP_PCT, EQUIPMENT_CAST_SPEED_CAP_PCT, RECRUIT_KIT, recruitStats, ROSTER, troopCycleMs } from '../sim/troops';
import { EQUIP_SLOTS, isAmmoSlotSupported } from '../sim/equipment';
import { mountEquipmentPane } from './equipmentModal';
import { summarizeUnseenEquipUpgrades } from '../sim/equipUpgrade';
import { elementPillHtml } from './elementPill';
import { isAdminMode, isLocalDevAdminMode, onAdminModeChange } from './admin';

export type TroopsTab = 'party' | 'stats' | 'skills' | 'equipment';

const TAB_ICONS: Record<TroopsTab, string> = {
  party: '<svg class="troops-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><circle cx="5.5" cy="5" r="2.2"/><circle cx="11" cy="5.5" r="1.9"/><path d="M1.5 13c.4-2.6 2-4 4-4s3.6 1.4 4 4z"/><path d="M9.5 13c.2-1.8 1.2-3 2.7-3 1.4 0 2.3 1.1 2.5 3z"/></svg>',
  stats: '<svg class="troops-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="9" width="3" height="5"/><rect x="6.5" y="5.5" width="3" height="8.5"/><rect x="11" y="2.5" width="3" height="11.5"/></svg>',
  skills: '<svg class="troops-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5l1.8 4.4 4.7.5-3.5 3.1 1 4.7L8 11.7l-4 2.5 1-4.7-3.5-3.1 4.7-.5z"/></svg>',
  equipment: '<svg class="troops-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5l5.5 2.2v4.6c0 3.1-2.3 5.3-5.5 6.3C4.8 13.6 2.5 11.4 2.5 8.3V3.7z"/></svg>',
};

const TROOPS_TABS: ReadonlyArray<{ id: TroopsTab; label: string }> = [
  { id: 'party', label: 'Party & Formation' },
  { id: 'stats', label: 'Stats' },
  { id: 'skills', label: 'Skills' },
  { id: 'equipment', label: 'Equipment' },
];

type RoleFilter = 'all' | 'melee' | 'ranged' | 'mage';

const renderedWalk = import.meta.glob<string>(
  '../../assets/characters/*/source/blender/out/*-preview-walk-4dir.png',
  { eager: true, import: 'default' },
);
const walkSheets = import.meta.glob<string>('../../assets/characters/*/modular/*-body-walk-4dir.png', {
  eager: true, query: '?url', import: 'default',
});
const flatWalkSheets = import.meta.glob<string>('../../assets/characters/*/*-body-walk-4dir.png', {
  eager: true, query: '?url', import: 'default',
});

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function walkPreview(id: string, extraClass = ''): string {
  const base = RECRUIT_KIT[id] ?? id;
  const kit = base === 'warden' ? id === 'warden' ? 'lantern-warden' : 'crimson-knight' : base;
  const previewUrl = renderedWalk[`../../assets/characters/${kit}/source/blender/out/${kit}-preview-walk-4dir.png`];
  const url = previewUrl
    ?? walkSheets[`../../assets/characters/${kit}/modular/${kit}-body-walk-4dir.png`]
    ?? flatWalkSheets[`../../assets/characters/${kit}/${kit}-body-walk-4dir.png`];
  const loop = hasBlenderKit(kit) ? blenderLoop(kit, 'walk') : null;
  const frames = loop ? loop.framesPerDirection : 8;
  return `<span class="troops-walk${extraClass ? ` ${extraClass}` : ''}" aria-hidden="true" style="--sheet:url('${url}');--frames:${frames};--row:${DIRECTIONS.indexOf('sw')};--duration:${loop ? loop.durationMs.reduce((a, b) => a + b, 0) : frames * 100}ms"></span>`;
}

function detectTemplateLabel(pattern: readonly FormationCell[]): string {
  if (pattern.length === 0) return 'Solo';
  for (const name of FORMATION_TEMPLATES) {
    const tpl = formationTemplate(name, pattern.length);
    if (tpl.every((cell, i) => cell.side === pattern[i]?.side && cell.row === pattern[i]?.row)) {
      return name;
    }
  }
  return 'Custom';
}

function renderRadarSvg(
  saved: Record<Attribute, number>,
  drafted: Record<Attribute, number>,
  hasStaged: boolean,
): string {
  const cx = 92;
  const cy = 78;
  const maxR = 52;
  const order: readonly Attribute[] = ['str', 'agi', 'vit', 'int', 'dex', 'luk'];
  const maxVal = Math.max(18, ...order.map((a) => Math.max(saved[a] ?? 0, drafted[a] ?? 0)));
  const pt = (index: number, ratio: number): [number, number] => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / 6;
    return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio];
  };
  const poly = (vals: Record<Attribute, number>) =>
    order.map((a, i) => {
      const r = Math.max(0.16, Math.min(1, (vals[a] ?? 0) / maxVal));
      const [x, y] = pt(i, r);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  const rings = [0.33, 0.66, 1].map((r) => {
    const pts = order.map((_, i) => pt(i, r).map((v) => v.toFixed(1)).join(',')).join(' ');
    return `<polygon class="radar-ring" points="${pts}" />`;
  }).join('');
  const spokes = order.map((_, i) => {
    const [x, y] = pt(i, 1);
    return `<line class="radar-spoke" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" />`;
  }).join('');
  const labels = order.map((a, i) => {
    const [x, y] = pt(i, 1.26);
    const boosted = (drafted[a] ?? 0) > (saved[a] ?? 0);
    return `<text class="radar-label${boosted ? ' is-boosted' : ''}" x="${x.toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="middle">${a.toUpperCase()}</text>`;
  }).join('');
  return `<svg class="stats-radar-svg" viewBox="0 0 184 156" role="img" aria-label="Attribute profile radar chart">
    ${rings}
    ${spokes}
    ${hasStaged ? `<polygon class="radar-poly-draft" points="${poly(drafted)}" />` : ''}
    <polygon class="radar-poly-saved" points="${poly(saved)}" />
    ${labels}
  </svg>`;
}

export const troopsPanelMarkup = `
  <dialog id="troops-modal" class="inventory-dialog troops-dialog" aria-labelledby="troops-title">
    <div class="inventory-frame troops-frame">
      <header class="inventory-header">
        <img src="${MENU_ICON_URLS.troops}" width="40" height="40" alt="">
        <h2 id="troops-title">My Party</h2>
        <span id="troops-cap-pill" class="troops-header-pill"></span>
        <button id="troops-close" class="inventory-close" type="button" aria-label="Close My Party">×</button>
      </header>
      <div class="troops-shell">
        <nav class="troops-sidebar" role="tablist" aria-label="My Party sections">
          ${TROOPS_TABS.map((t, idx) => `
            <button type="button" role="tab" class="troops-tab${idx === 0 ? ' active' : ''}"
              id="troops-tab-${t.id}" data-tab="${t.id}" aria-selected="${idx === 0}"
              aria-controls="troops-panel-${t.id}" tabindex="${idx === 0 ? '0' : '-1'}">
              ${TAB_ICONS[t.id]}<span>${t.label}</span>${t.id === 'equipment' ? '<span id="troops-tab-equipment-dot" class="equip-upgrade-dot" aria-label="New stronger equipment" hidden></span>' : ''}
            </button>
          `).join('')}
        </nav>
        <div class="troops-main">
          <!-- TAB 1: PARTY & FORMATION (+ INTEGRATED PRESETS) -->
          <section id="troops-panel-party" class="troops-panel troops-content" role="tabpanel" aria-labelledby="troops-tab-party" data-panel="party">
            <div id="troops-party-lock-banner" class="troops-lock-banner" role="status" hidden>
              <span>Party, formation, and loading presets are locked here. Return to Home or a Town to edit your party.</span>
              <button id="troops-return-home" type="button" class="troops-return-home-btn">Return Home</button>
            </div>
            <section class="troops-card troops-presets-strip" aria-label="Saved party and formation presets">
              <div class="presets-strip-row">
                <span class="presets-strip-label">Presets</span>
                <div id="troops-presets-cards" class="presets-cards" role="list"></div>
                <div class="presets-strip-actions">
                  <button type="button" class="preset-btn-primary" data-preset-ui="save">+ Save New</button>
                  <button type="button" class="preset-btn" data-preset="update" title="Overwrite selected preset with current party and formation">Update</button>
                  <button type="button" class="preset-btn" data-preset-ui="rename" title="Rename selected preset">Rename</button>
                  <button type="button" class="preset-btn preset-btn-del" data-preset="delete" aria-label="Delete selected preset" title="Delete selected preset">🗑</button>
                </div>
              </div>
              <div id="troops-preset-editor" class="presets-inline-editor" hidden>
                <span id="troops-preset-editor-label" class="presets-editor-label">New Preset Name</span>
                <input id="troops-preset-name" maxlength="32" placeholder="e.g. Crypt Boss, Fast Farm..." aria-label="Preset name">
                <button id="troops-preset-confirm" type="button" class="preset-btn-primary">Confirm</button>
                <button id="troops-preset-cancel" type="button" class="preset-btn">Cancel</button>
              </div>
            </section>
            <div class="troops-party-grid">
              <section class="troops-card troops-active-col" aria-label="Active party">
                <div class="troops-heading">
                  <h3>Active Party</h3>
                  <span id="troops-deployed-count"></span>
                </div>
                <div id="troops-leader" class="troops-leader-wrap"></div>
                <div class="troops-sublabel">Followers</div>
                <div id="troops-roster" class="troops-follower-list" aria-label="Followers in marching order"></div>
                <div id="troops-party-summary" class="troops-party-summary"></div>
              </section>
              <section class="troops-card troops-pattern-col" aria-labelledby="troops-pattern-title">
                <div class="troops-heading">
                  <h3 id="troops-pattern-title">Formation Pattern</h3>
                </div>
                <div class="troops-template-bar" aria-label="Starting patterns">
                  ${FORMATION_TEMPLATES.map((name) => `<button type="button" class="troops-template-btn" data-template="${name}">${name}</button>`).join('')}
                </div>
                <div class="troops-pattern-scroll">
                  <div id="troops-pattern-grid" class="troops-pattern-grid" role="group" aria-label="Formation boxes"></div>
                </div>
                <p id="troops-pattern-hint" class="troops-pattern-hint">Select a follower, then click a tile to move or swap.</p>
                <p id="troops-pattern-status" role="status"></p>
              </section>
              <section class="troops-card troops-reserve-col" aria-label="Reserve roster">
                <div class="troops-heading">
                  <h3>Reserve Roster</h3>
                  <div class="troops-skills-actions">
                    <span id="troops-reserve-count"></span>
                    <button id="troops-chars-unlock-all" type="button" class="troops-respec-btn" title="Unlock all 20 hero classes (local dev Admin Mode)" hidden>Unlock All</button>
                  </div>
                </div>
                <div id="troops-reserve-filters" class="troops-role-filters" role="group" aria-label="Filter reserve by role">
                  <button type="button" class="role-filter-btn active" data-role-filter="all" aria-pressed="true">All</button>
                  <button type="button" class="role-filter-btn" data-role-filter="melee" aria-pressed="false">Melee</button>
                  <button type="button" class="role-filter-btn" data-role-filter="ranged" aria-pressed="false">Ranged</button>
                  <button type="button" class="role-filter-btn" data-role-filter="mage" aria-pressed="false">Mage</button>
                </div>
                <div id="troops-reserve-list" class="troops-reserve-grid"></div>
                <p class="troops-reserve-hint">Click a reserve hero to add or swap into the selected party slot.</p>
              </section>
            </div>
          </section>

          <!-- TAB 2: STATS -->
          <section id="troops-panel-stats" class="troops-panel troops-content" role="tabpanel" aria-labelledby="troops-tab-stats" data-panel="stats" hidden>
            <div id="troops-strip-stats" class="troops-portrait-strip" role="group" aria-label="Select troop"></div>
            <div class="troops-stats-grid">
              <section class="troops-card troops-stats-hero" aria-labelledby="troops-selected">
                <div class="stats-hero-head">
                  <div>
                    <h3 id="troops-selected"></h3>
                    <span id="troops-stats-subrole" class="stats-hero-subrole"></span>
                  </div>
                  <span id="troops-stats-role-chip" class="equip-role-chip"></span>
                </div>
                <div class="stats-pedestal-stage">
                  <span class="stats-pedestal-glow" aria-hidden="true"></span>
                  <span class="stats-pedestal-floor" aria-hidden="true"></span>
                  <div id="troops-stats-sprite" class="stats-pedestal-sprite"></div>
                </div>
                <div class="stats-xp-block">
                  <div id="troops-level-row" class="troops-level-row"></div>
                  <div class="troops-xp-track" aria-label="Experience progress">
                    <div id="troops-xp-fill" class="troops-xp-fill"></div>
                  </div>
                </div>
                <div class="stats-radar-block">
                  <div class="stats-radar-title">Attribute Profile</div>
                  <div id="troops-stats-radar" class="stats-radar-wrap"></div>
                </div>
              </section>
              <section class="troops-card troops-stats-attrs" aria-label="Base attributes">
                <div class="troops-heading">
                  <h3>Base Attributes</h3>
                  <span id="troops-stat-points-pill" class="troops-points-pill"></span>
                </div>
                ${attributeEditorMarkup}
              </section>
              <section class="troops-card troops-stats-derived" aria-label="Derived combat stats">
                <div class="troops-heading">
                  <h3>Combat Stats</h3>
                  <span id="troops-stats-preview-pill" class="stats-preview-pill" hidden></span>
                </div>
                <div id="troops-stats-groups" class="troops-stats-groups"></div>
              </section>
            </div>
          </section>

          <!-- TAB 3: SKILLS -->
          <section id="troops-panel-skills" class="troops-panel troops-content" role="tabpanel" aria-labelledby="troops-tab-skills" data-panel="skills" hidden>
            <div id="troops-strip-skills" class="troops-portrait-strip" role="group" aria-label="Select troop"></div>
            <div class="troops-skills-grid">
              <section class="troops-card skill-tree-card" aria-label="Skill tree">
                <div class="troops-heading skill-tree-head">
                  <h3 id="troops-skill-tree-heading">Skill Tree</h3>
                  <div class="troops-skills-actions">
                    <span id="troops-skill-points-pill" class="troops-points-pill"></span>
                    <button id="troops-skills-respec" type="button" class="troops-respec-btn">Respec (${SKILL_RESPEC_COST} Gold)</button>
                    <button id="troops-skills-unlock-all" type="button" class="troops-respec-btn" title="Unlock all skills for active and reserve troops" hidden>Unlock All</button>
                  </div>
                </div>
                <div id="troops-skill-tree-viewport" class="skill-tree-viewport">
                  <div id="troops-skill-tree" class="skill-tree-canvas"></div>
                </div>
              </section>
              <div class="troops-skills-center">
                <section class="troops-card skill-demo-card" aria-label="Live skill preview">
                  <div class="troops-heading">
                    <h3>Skill Preview</h3>
                    <button id="troops-skill-replay" type="button" class="skill-replay-btn">Replay</button>
                  </div>
                  <div id="troops-skill-animation" class="skill-preview-animation" aria-hidden="true"></div>
                </section>
                <section class="troops-card skills-hotkey-card" aria-label="Active Skill Hotkeys">
                  <div class="troops-heading">
                    <h3>Active Hotkeys</h3>
                    <button id="troops-hotkey-auto" type="button" class="hotkey-auto-btn">Auto Equip</button>
                  </div>
                  <div id="troops-hotkey-slots" class="skills-hotkey-slots" role="group" aria-label="Active skill hotkey slots"></div>
                </section>
              </div>
              <section class="troops-card skill-inspector-card" aria-label="Skill details and upgrade">
                <div id="troops-skill-preview" class="skill-inspector-inner">
                  <div id="troops-skill-preview-title" class="skill-preview-title"></div>
                  <div id="troops-skill-preview-details" class="skill-preview-body"></div>
                  <div id="troops-skill-inspector-actions" class="skill-inspector-actions"></div>
                </div>
              </section>
            </div>
          </section>

          <!-- TAB 4: EQUIPMENT -->
          <section id="troops-panel-equipment" class="troops-panel troops-content" role="tabpanel" aria-labelledby="troops-tab-equipment" data-panel="equipment" hidden>
            <div id="troops-strip-equipment" class="troops-portrait-strip" role="group" aria-label="Select troop"></div>
            <div id="troops-equipment-pane"></div>
          </section>
        </div>
      </div>
      <footer class="inventory-wallet">
        <span>Changes apply to your next wild deployment or Crypt run.</span>
        <p id="troops-notice" role="status"></p>
      </footer>
    </div>
    <div id="troops-hotkey-picker" class="hotkey-picker-backdrop" hidden>
      <div class="hotkey-picker-modal" role="dialog" aria-modal="true" aria-labelledby="troops-hotkey-picker-title">
        <div class="hotkey-picker-header">
          <h4 id="troops-hotkey-picker-title">Assign Hotkey Slot</h4>
          <button id="troops-hotkey-picker-close" type="button" class="hotkey-picker-close" aria-label="Close skill picker">×</button>
        </div>
        <div id="troops-hotkey-picker-list" class="hotkey-picker-list"></div>
      </div>
    </div>
  </dialog>`;

export function mountTroopsPanel(
  dialog: HTMLDialogElement,
  opener: HTMLButtonElement,
  store: ProgressionStore,
  textures: Phaser.Textures.TextureManager,
  isPartyLocked: () => boolean = () => false,
): () => void {
  const renderAttributes = mountAttributeEditor(dialog.querySelector('.attribute-editor')!, store, () => render());
  const get = <T extends HTMLElement>(id: string) => dialog.querySelector<T>(`#${id}`)!;
  const presetNameInput = get<HTMLInputElement>('troops-preset-name');
  const presetEditorEl = get('troops-preset-editor');
  const presetEditorLabel = get('troops-preset-editor-label');
  const notice = get('troops-notice');
  const unlockAllBtn = get<HTMLButtonElement>('troops-skills-unlock-all');
  const unlockAllCharsBtn = get<HTMLButtonElement>('troops-chars-unlock-all');
  const syncAdminControls = () => {
    unlockAllBtn.hidden = !isAdminMode();
    unlockAllCharsBtn.hidden = !isLocalDevAdminMode();
  };
  syncAdminControls();
  onAdminModeChange(syncAdminControls);

  const patternGrid = get('troops-pattern-grid');
  const patternStatus = get('troops-pattern-status');
  const width = FORMATION_HALF_WIDTH * 2 + 1;
  patternGrid.style.setProperty('--pattern-width', String(width));
  patternGrid.innerHTML = `<div class="pattern-front" aria-label="Leader fixed at front">
    <span class="pattern-front-badge">▲ Leader</span>
    <span id="troops-pattern-leader-tile" class="pattern-leader-tile"></span>
  </div>`;
  const patternBoxes = Array.from({ length: FORMATION_DEPTH * width }, (_, index) => {
    const button = document.createElement('button');
    button.className = 'inventory-slot pattern-box';
    button.type = 'button';
    button.dataset.box = String(index);
    button.tabIndex = index === FORMATION_HALF_WIDTH ? 0 : -1;
    patternGrid.append(button);
    return button;
  });

  let selected = 0;
  let selectedRosterKit: string | null = null;
  let selectedSkillNodeId: string | null = null;
  let selectedPresetName = '';
  let presetEditorMode: 'save' | 'rename' | null = null;
  let reserveRoleFilter: RoleFilter = 'all';
  let formulaOpen = false;
  let pickerSlotIndex: number | null = null;
  let treePanX = 0;
  let treePanY = 0;
  let suppressNextTreeClick = false;
  let activeTab: TroopsTab = 'party';
  let skillDemo: SkillDemoView | undefined;
  let dragged: number | null = null;
  let busy = false;
  let partySignature = '';

  const sidebar = dialog.querySelector<HTMLElement>('.troops-sidebar')!;
  const tabButtons = [...sidebar.querySelectorAll<HTMLButtonElement>('[data-tab]')];
  const panels = new Map<TroopsTab, HTMLElement>(
    TROOPS_TABS.map((t) => [t.id, dialog.querySelector<HTMLElement>(`[data-panel="${t.id}"]`)!]),
  );

  function rosterIdsForStrip(p: Progression): Array<{ id: string; kit: string; partyIndex: number | null }> {
    const list: Array<{ id: string; kit: string; partyIndex: number | null }> = [];
    const seenKits = new Set<string>();
    p.activeParty.forEach((id, idx) => {
      const kit = RECRUIT_KIT[id] ?? id;
      list.push({ id, kit, partyIndex: idx });
      seenKits.add(kit);
    });
    for (const entry of reserveTroopRoster(p)) {
      const kit = RECRUIT_KIT[entry.info.id] ?? entry.info.id;
      if (seenKits.has(kit)) continue;
      seenKits.add(kit);
      list.push({ id: entry.info.id, kit, partyIndex: null });
    }
    return list;
  }

  function selectedTroopId(): string {
    const party = store.state.activeParty;
    if (selectedRosterKit) return selectedRosterKit;
    return party[Math.min(selected, party.length - 1)] ?? party[0] ?? ROSTER[0].id;
  }

  function selectedKitId(): string {
    const id = selectedTroopId();
    return RECRUIT_KIT[id] ?? id;
  }

  function selectTroopFromStrip(partyIndex: number | null, kitId: string): void {
    if (partyIndex !== null && partyIndex >= 0 && partyIndex < store.state.activeParty.length) {
      selected = partyIndex;
      selectedRosterKit = null;
    } else {
      selectedRosterKit = kitId;
    }
    selectedSkillNodeId = null;
    pickerSlotIndex = null;
    treePanX = 0;
    treePanY = 0;
    render(true);
  }

  function renderPortraitStrip(container: HTMLElement, p: Progression, mode: 'stats' | 'skills' | 'equipment'): void {
    const entries = rosterIdsForStrip(p);
    const unseen = mode === 'equipment' ? summarizeUnseenEquipUpgrades(p) : null;
    const curId = selectedTroopId();
    container.innerHTML = entries.map(({ id, kit, partyIndex }) => {
      const info = ALL_TROOP_INFO[id];
      if (!info) return '';
      const prog = getTroopProgress(p, kit);
      const isSelected = partyIndex !== null
        ? !selectedRosterKit && partyIndex === selected
        : selectedRosterKit === id || curId === id;
      let subBadge = '';
      let hasDot = false;
      if (mode === 'stats') {
        hasDot = prog.unspentPoints > 0;
        subBadge = `<span class="strip-sub${hasDot ? ' is-gold' : ''}">${prog.unspentPoints} Pts</span>`;
      } else if (mode === 'skills') {
        hasDot = prog.unspentSkillPoints > 0;
        subBadge = `<span class="strip-sub${hasDot ? ' is-gold' : ''}">${prog.unspentSkillPoints} SP</span>`;
      } else {
        const slots = EQUIP_SLOTS.filter((s) => s !== 'ammo' || isAmmoSlotSupported(kit));
        const eq = p.equipped[kit] ?? {};
        const count = slots.filter((s) => eq[s]).length;
        hasDot = Boolean(unseen?.troopIds.has(kit));
        subBadge = `<span class="strip-sub">${count}/${slots.length}</span>`;
      }
      const shortName = info.name.replace(/^Lantern\s+/i, '');
      return `<button type="button" class="troop-strip-card${isSelected ? ' active' : ''}"
        data-strip-party="${partyIndex ?? ''}" data-strip-kit="${esc(id)}" aria-pressed="${isSelected}">
        <span class="strip-sprite-box">${walkPreview(id, 'troops-walk-sm')}</span>
        <span class="strip-meta">
          <strong>${esc(shortName)}</strong>
          <small>Lv ${prog.level}</small>
          ${subBadge}
        </span>
        ${hasDot ? '<span class="strip-dot" aria-hidden="true"></span>' : ''}
      </button>`;
    }).join('');
  }

  function syncSkillDemo(replay = false): void {
    if (!dialog.open || activeTab !== 'skills') {
      skillDemo?.select(undefined);
      return;
    }
    const kit = selectedKitId();
    if (!ROSTER.some((troop) => troop.id === kit)) {
      skillDemo?.select(undefined);
      return;
    }
    const node = SKILL_BY_ID[selectedSkillNodeId ?? ''];
    skillDemo ??= new SkillDemoView(get('troops-skill-animation'), textures);
    skillDemo.select({ classId: kit as LiveClassId, skillId: node?.id ?? null,
      skillLevel: node?.ultimate ? Math.max(1, skillLevel(store.state, node.id)) : undefined,
      weaponId: hasBlenderKit(kit) || ['alchemist', 'archer', 'brawler'].includes(kit)
        ? store.state.equipped[selectedTroopId()]?.weapon ?? store.state.equipped[kit]?.weapon : undefined,
      guardSkin: kit === 'warden' && selectedTroopId() !== 'warden' }, replay);
  }

  const equipmentPane = mountEquipmentPane(get('troops-equipment-pane'), store, {
    getSelectedTroopId: selectedKitId,
    getAvailableTroopIds: () => [...new Set(rosterIdsForStrip(store.state).map(({ kit }) => kit))],
    onSelectTroop: (kitId) => {
      const idx = store.state.activeParty.findIndex((id) => (RECRUIT_KIT[id] ?? id) === kitId);
      if (idx >= 0) {
        selected = idx;
        selectedRosterKit = null;
      } else {
        selectedRosterKit = kitId;
      }
      render();
    },
    onChanged: () => render(),
  });

  function setActiveTab(tab: TroopsTab): void {
    activeTab = tab;
    for (const btn of tabButtons) {
      const isSelected = btn.dataset.tab === tab;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
      btn.tabIndex = isSelected ? 0 : -1;
    }
    for (const [id, panel] of panels) {
      panel.hidden = id !== tab;
    }
    if (tab === 'equipment') equipmentPane.activate();
    else equipmentPane.deactivate();
    syncSkillDemo();
  }

  function openPresetEditor(mode: 'save' | 'rename'): void {
    presetEditorMode = mode;
    presetEditorEl.hidden = false;
    presetEditorLabel.textContent = mode === 'save' ? 'Save New Preset' : `Rename "${selectedPresetName}"`;
    presetNameInput.value = mode === 'rename' ? selectedPresetName : '';
    presetNameInput.focus();
    presetNameInput.select();
  }

  function closePresetEditor(): void {
    presetEditorMode = null;
    presetEditorEl.hidden = true;
    presetNameInput.value = '';
  }

  function render(replaySkill = false): void {
    const p = store.state;
    const party = p.activeParty;
    selected = Math.min(selected, party.length - 1);
    const partyId = party[selected];
    const partyInfo = ALL_TROOP_INFO[partyId];
    const limit = activePartyLimit(p);
    const locked = isPartyLocked();

    get('troops-cap-pill').textContent = `Party ${party.length} / ${limit}`;
    get('troops-deployed-count').textContent = `${party.length} / ${limit} Deployed`;
    const equipTabDot = dialog.querySelector<HTMLElement>('#troops-tab-equipment-dot');
    if (equipTabDot) equipTabDot.hidden = !summarizeUnseenEquipUpgrades(p).hasAny;
    get('troops-party-lock-banner').hidden = !locked;

    // ---- Presets Strip ----
    if (!p.formationPresets.some((pr) => pr.name === selectedPresetName)) {
      selectedPresetName = p.formationPresets[0]?.name ?? '';
    }
    const presetsCardsEl = get('troops-presets-cards');
    if (p.formationPresets.length === 0) {
      presetsCardsEl.innerHTML = '<span class="presets-empty">No presets saved yet — click + Save New to store this party &amp; formation.</span>';
    } else {
      presetsCardsEl.innerHTML = p.formationPresets.map((pr) => {
        const isSel = pr.name === selectedPresetName;
        const tplLabel = detectTemplateLabel(pr.pattern);
        const miniSprites = pr.party.slice(0, 5).map((tid) => walkPreview(tid, 'troops-walk-xs')).join('');
        return `<button type="button" class="preset-card${isSel ? ' active' : ''}" data-preset-card="${esc(pr.name)}" role="listitem"
          aria-pressed="${isSel}" title="${locked ? 'Locked in field' : `Click to load ${pr.name}`}">
          <span class="preset-card-top">
            <strong>${esc(pr.name)}</strong>
            <span class="preset-tpl-tag">${esc(tplLabel)}</span>
          </span>
          <span class="preset-card-minis">${miniSprites}</span>
        </button>`;
      }).join('');
    }
    const hasSelectedPreset = Boolean(selectedPresetName);
    dialog.querySelector<HTMLButtonElement>('[data-preset="update"]')!.disabled = !hasSelectedPreset;
    dialog.querySelector<HTMLButtonElement>('[data-preset-ui="rename"]')!.disabled = !hasSelectedPreset;
    dialog.querySelector<HTMLButtonElement>('[data-preset="delete"]')!.disabled = !hasSelectedPreset;

    // ---- Active Party Column ----
    const signature = `${locked ? '1' : '0'}:${limit}:${party.join(',')}:${party.map((tid) => getTroopProgress(p, RECRUIT_KIT[tid] ?? tid).level).join(',')}`;
    if (signature !== partySignature) {
      const leaderId = party[0];
      const leaderInfo = ALL_TROOP_INFO[leaderId];
      const leaderKit = RECRUIT_KIT[leaderId] ?? leaderId;
      const leaderLv = getTroopProgress(p, leaderKit).level;
      get('troops-leader').innerHTML = `
        <button class="party-member-card is-leader" type="button" data-position="0" aria-label="Leader, ${esc(leaderInfo.name)}">
          <span class="party-member-sprite">${walkPreview(leaderId)}</span>
          <span class="party-member-info">
            <strong>${esc(leaderInfo.name)}</strong>
            <span class="party-member-tags">
              <span class="equip-role-chip role-${esc(leaderInfo.role)}">${esc(leaderInfo.role)}</span>
              <small>Lv ${leaderLv}</small>
            </span>
          </span>
          <span class="party-leader-badge">★ LEADER</span>
        </button>`;

      const followerRows = party.slice(1).map((tid, idx) => {
        const pos = idx + 1;
        const tInfo = ALL_TROOP_INFO[tid];
        const tKit = RECRUIT_KIT[tid] ?? tid;
        const lv = getTroopProgress(p, tKit).level;
        return `<div class="party-follower-row" data-position-row="${pos}">
          <button class="party-member-card is-follower" type="button" data-position="${pos}"
            aria-label="Follower ${pos}, ${esc(tInfo.name)}" draggable="${!locked}">
            <span class="party-rank-num">${pos}</span>
            <span class="party-member-sprite">${walkPreview(tid, 'troops-walk-sm')}</span>
            <span class="party-member-info">
              <strong>${esc(tInfo.name)}</strong>
              <span class="party-member-tags">
                <span class="equip-role-chip role-${esc(tInfo.role)}">${esc(tInfo.role)}</span>
                <small>Lv ${lv}</small>
              </span>
            </span>
          </button>
          <div class="party-row-actions" aria-label="Reorder ${esc(tInfo.name)}">
            <button type="button" class="party-icon-btn" data-row-pos="${pos}" data-row-move="earlier" ${locked || pos <= 1 ? 'disabled' : ''} title="Move earlier" aria-label="Move ${esc(tInfo.name)} earlier">↑</button>
            <button type="button" class="party-icon-btn" data-row-pos="${pos}" data-row-move="later" ${locked || pos >= party.length - 1 ? 'disabled' : ''} title="Move later" aria-label="Move ${esc(tInfo.name)} later">↓</button>
            <button type="button" class="party-icon-btn" data-row-pos="${pos}" data-row-move="leader" ${locked ? 'disabled' : ''} title="Make leader" aria-label="Make ${esc(tInfo.name)} leader">★</button>
            <button type="button" class="party-icon-btn is-remove" data-row-pos="${pos}" data-row-move="reserve" ${locked ? 'disabled' : ''} title="Move to reserve" aria-label="Move ${esc(tInfo.name)} to reserve">×</button>
          </div>
        </div>`;
      });

      const openSlots: string[] = [];
      for (let slotNum = Math.max(2, p.activeParty.length + 1); slotNum <= limit; slotNum++) {
        openSlots.push(`<div class="party-open-slot" aria-label="Party Slot ${slotNum} open">
          <span class="troop-open-icon" aria-hidden="true">+</span>
          <strong>Slot ${slotNum} Open</strong>
          <span class="troop-open-hint">${locked ? 'Return Home to deploy' : 'Click a Reserve hero'}</span>
        </div>`);
      }

      const lockedSlots: string[] = [];
      for (let slotNum = limit + 1; slotNum <= MAX_ACTIVE_PARTY; slotNum++) {
        const reqRank = rankRequiredForSlot(slotNum);
        lockedSlots.push(`<div class="party-locked-slot" aria-label="Party Slot ${slotNum} locked, unlocks at Adventurer Rank ${reqRank}">
          <span class="troop-locked-icon" aria-hidden="true">🔒</span>
          <strong>Slot ${slotNum} Locked</strong>
          <span class="troop-locked-rank">Rank ${reqRank}</span>
        </div>`);
      }

      get('troops-roster').innerHTML = followerRows.join('') + openSlots.join('') + lockedSlots.join('');
      partySignature = signature;
    }

    dialog.querySelectorAll<HTMLButtonElement>('[data-position]').forEach((button) => {
      const isSel = Number(button.dataset.position) === selected;
      button.setAttribute('aria-pressed', String(isSel));
      button.classList.toggle('is-selected', isSel);
    });

    // Party Summary (Total HP + role counts)
    let totalHp = 0;
    const roleCounts = { melee: 0, ranged: 0, mage: 0 };
    for (const tid of party) {
      const tKit = RECRUIT_KIT[tid] ?? tid;
      const tDef = ROSTER.find((r) => r.id === tKit);
      const tInfo = ALL_TROOP_INFO[tid];
      if (tInfo && tInfo.role in roleCounts) roleCounts[tInfo.role as keyof typeof roleCounts]++;
      if (tDef) {
        const tProg = getTroopProgress(p, tKit);
        const derived = deriveStats(tDef, tProg.attributes, p.equipped[tKit], p.customEquipStats, p.itemTemper, p, tProg.level);
        const finalStats = tKit === tid ? derived : recruitStats(tid, derived);
        totalHp += Math.round(finalStats.maxHp);
      }
    }
    const roleParts: string[] = [];
    if (roleCounts.melee) roleParts.push(`${roleCounts.melee} Melee`);
    if (roleCounts.ranged) roleParts.push(`${roleCounts.ranged} Ranged`);
    if (roleCounts.mage) roleParts.push(`${roleCounts.mage} Mage`);
    get('troops-party-summary').innerHTML = `
      <div class="party-summary-title">Party Summary</div>
      <div class="party-summary-row">
        <span>Total HP: <strong class="party-hp-val">${totalHp}</strong></span>
        <span class="party-roles-val">${roleParts.join(' · ')}</span>
      </div>`;

    // ---- Formation Grid ----
    const leaderTileEl = get('troops-pattern-leader-tile');
    leaderTileEl.innerHTML = walkPreview(party[0], 'troops-walk-sm');
    const pattern = fitFormationPattern(p.formationPattern, party.length - 1);
    const occupants = new Map(pattern.map((cell, index) => [`${cell.side},${cell.row}`, index + 1]));
    patternBoxes.forEach((box, index) => {
      const side = index % width - FORMATION_HALF_WIDTH;
      const row = Math.floor(index / width) + 1;
      const rank = occupants.get(`${side},${row}`);
      const column = side === 0 ? 'center' : `${Math.abs(side)} ${side < 0 ? 'left' : 'right'}`;
      box.dataset.occupied = String(rank !== undefined);
      box.innerHTML = rank === undefined
        ? ''
        : `${walkPreview(party[rank], 'troops-walk-sm')}<span class="pattern-box-rank">#${rank}</span>`;
      box.disabled = locked;
      box.setAttribute('aria-label', `Row ${row}, ${column}, ${rank === undefined ? 'empty' : ALL_TROOP_INFO[party[rank]].name}`);
      box.setAttribute('aria-pressed', String(rank !== undefined && selected === rank));
    });
    get('troops-pattern-hint').textContent = locked
      ? 'Formation is locked while in a field or combat instance.'
      : selected === 0
        ? 'Select a follower, then click a tile to move or swap.'
        : `Placing ${partyInfo.name}. Click any tile to move or swap.`;
    dialog.querySelectorAll<HTMLButtonElement>('[data-template]').forEach((button) => {
      const template = formationTemplate(button.dataset.template as FormationTemplate, pattern.length);
      button.setAttribute('aria-pressed', String(pattern.length > 0 &&
        template.every((cell, i) => cell.side === pattern[i].side && cell.row === pattern[i].row)));
      button.disabled = locked || pattern.length === 0;
    });

    // ---- Reserve Roster ----
    const reserve = reserveTroopRoster(p);
    const totalReserveCount = reserve.reduce((sum, entry) => sum + entry.available, 0);
    get('troops-reserve-count').textContent = `${totalReserveCount} Available`;
    dialog.querySelectorAll<HTMLButtonElement>('[data-role-filter]').forEach((btn) => {
      const on = btn.dataset.roleFilter === reserveRoleFilter;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const filteredReserve = reserve.filter(({ info: troop }) =>
      reserveRoleFilter === 'all' || troop.role === reserveRoleFilter,
    );
    get('troops-reserve-list').innerHTML = filteredReserve.map(({ info: troop, available }) => {
      const kit = RECRUIT_KIT[troop.id] ?? troop.id;
      const lv = getTroopProgress(p, kit).level;
      return `<button class="reserve-hero-card" type="button" data-reserve="${esc(troop.id)}"${locked ? ' disabled' : ''}
        aria-label="${locked ? `${troop.name} (locked in field)` : `${party.length < limit ? 'Add' : 'Swap selected troop for'} ${troop.name}`}">
        ${available > 1 ? `<span class="reserve-qty-badge">×${available}</span>` : ''}
        <span class="reserve-sprite-box">${walkPreview(troop.id)}</span>
        <strong>${esc(troop.name)}</strong>
        <small>Lv ${lv} · <span class="role-txt-${esc(troop.role)}">${esc(troop.role)}</span></small>
      </button>`;
    }).join('') || `<p class="reserve-empty-msg">${totalReserveCount === 0 ? 'No troops in reserve.' : `No ${reserveRoleFilter} troops in reserve.`}</p>`;

    // ---- Portrait Strips (Stats, Skills, Equipment) ----
    renderPortraitStrip(get('troops-strip-stats'), p, 'stats');
    renderPortraitStrip(get('troops-strip-skills'), p, 'skills');
    renderPortraitStrip(get('troops-strip-equipment'), p, 'equipment');

    // ---- Selected Troop Data ----
    const id = selectedTroopId();
    const info = ALL_TROOP_INFO[id];
    const kit = RECRUIT_KIT[id] ?? id;
    const troop = ROSTER.find((entry) => entry.id === kit)!;
    const prog = getTroopProgress(p, kit);
    const draft = renderAttributes(kit, prog, troop.role, {
      equipped: p.equipped[kit],
      customEquipStats: p.customEquipStats,
      itemTemper: p.itemTemper,
      equipInstances: p.equipInstances,
    });
    const savedBase = deriveStats(troop, draft.savedAttributes, p.equipped[kit], p.customEquipStats, p.itemTemper, p, prog.level);
    const draftBase = deriveStats(troop, draft.attributes, p.equipped[kit], p.customEquipStats, p.itemTemper, p, prog.level);
    const savedStats = kit === id ? savedBase : recruitStats(id, savedBase);
    const stats = kit === id ? draftBase : recruitStats(id, draftBase);
    const number = (n: number) => Number(n.toFixed(2));

    // ---- Stats Tab ----
    get('troops-stat-points-pill').textContent = draft.totalStaged > 0
      ? `${draft.remaining} / ${prog.unspentPoints} Pts Left`
      : `${draft.remaining} Stat Point${draft.remaining === 1 ? '' : 's'}`;
    get('troops-stats-sprite').innerHTML = walkPreview(id, 'troops-walk-lg');
    get('troops-selected').textContent = info.name;
    get('troops-stats-subrole').textContent = selectedRosterKit ? 'Reserve' : selected === 0 ? 'Leader' : `Follower #${selected}`;
    const roleChipEl = get('troops-stats-role-chip');
    roleChipEl.textContent = info.role.toUpperCase();
    roleChipEl.className = `equip-role-chip role-${info.role}`;

    const neededXp = xpToNext(prog.level);
    const xpPct = Math.min(100, Math.round((prog.xp / Math.max(1, neededXp)) * 100));
    get('troops-level-row').innerHTML = `<strong>Level ${prog.level}</strong><span>${prog.xp.toLocaleString()} / ${neededXp.toLocaleString()} XP</span>`;
    get<HTMLElement>('troops-xp-fill').style.width = `${xpPct}%`;

    get('troops-stats-radar').innerHTML = renderRadarSvg(draft.savedAttributes, draft.attributes, draft.totalStaged > 0);
    const previewPill = get('troops-stats-preview-pill');
    previewPill.hidden = draft.totalStaged === 0;
    previewPill.textContent = `Previewing +${draft.totalStaged} (${draft.stagedCost} Pts)`;

    const fmtDelta = (nextVal: number, prevVal: number, suffix = '', lowerBetter = false): string => {
      const diff = Number((nextVal - prevVal).toFixed(2));
      if (diff === 0) return '';
      const good = lowerBetter ? diff < 0 : diff > 0;
      const sign = diff > 0 ? '+' : '−';
      return ` <em class="stat-preview-delta${good ? ' is-up' : ' is-down'}">(${sign}${Math.abs(diff)}${suffix})</em>`;
    };

    const statGroups: Array<{ title: string; rows: Array<[string, string]> }> = [
      {
        title: 'Offense',
        rows: [
          ['Damage', `${number(stats.damage)}${fmtDelta(stats.damage, savedStats.damage)}`],
          ['Magic Attack', `${number(stats.magicAttack)}${fmtDelta(stats.magicAttack, savedStats.magicAttack)}`],
          ['Hit', `${number(stats.hit ?? 0)}${fmtDelta(stats.hit ?? 0, savedStats.hit ?? 0)}`],
          ['Crit Chance', `${number(Math.min(100, stats.critChancePct))}%${fmtDelta(Math.min(100, stats.critChancePct), Math.min(100, savedStats.critChancePct), '%')}`],
          ['Crit Damage', `${number(stats.critDamagePct)}%${fmtDelta(stats.critDamagePct, savedStats.critDamagePct, '%')}`],
          ['Attack Range', `${number(stats.range)} tiles`],
        ],
      },
      {
        title: 'Defense',
        rows: [
          ['Max HP', `${Math.round(stats.maxHp)}${fmtDelta(Math.round(stats.maxHp), Math.round(savedStats.maxHp))}`],
          ['Max MP', `${Math.round(stats.maxMp ?? 0)}${fmtDelta(Math.round(stats.maxMp ?? 0), Math.round(savedStats.maxMp ?? 0))}`],
          ['HP Regen / 10s', `${number(hpRegenPerTick(stats))} HP${fmtDelta(hpRegenPerTick(stats), hpRegenPerTick(savedStats))}`],
          ['Mana Regen / 10s', `${number(manaRegenPerTick(stats))} MP${fmtDelta(manaRegenPerTick(stats), manaRegenPerTick(savedStats))}`],
          ['DEF', `${number(stats.def ?? 0)}${fmtDelta(stats.def ?? 0, savedStats.def ?? 0)}`],
          ['MDEF', `${number(stats.mdef ?? 0)}${fmtDelta(stats.mdef ?? 0, savedStats.mdef ?? 0)}`],
          ['Flee', `${number(stats.flee ?? 0)}${fmtDelta(stats.flee ?? 0, savedStats.flee ?? 0)}`],
        ],
      },
      {
        title: 'Utility & Speed',
        rows: [
          ['Attack Speed', `${stats.attackSpeedPct >= 0 ? '+' : ''}${number(stats.attackSpeedPct)}%${fmtDelta(stats.attackSpeedPct, savedStats.attackSpeedPct, '%')}`],
          ['Cast Speed', `+${number(stats.castSpeedPct)}%${fmtDelta(stats.castSpeedPct, savedStats.castSpeedPct, '%')}`],
          ['DEX Cast Speed', `${number(stats.castSpeedSources?.dexPct ?? 0)}% / ${DEX_CAST_SPEED_CAP_PCT}%`],
          ['Gear Cast Speed', `${number(stats.castSpeedSources?.gearPct ?? 0)}% / ${EQUIPMENT_CAST_SPEED_CAP_PCT}%`],
          ['Move Speed', `${number(stats.moveSpeed)} tiles/s${fmtDelta(stats.moveSpeed, savedStats.moveSpeed)}`],
          ['Attack Cycle', `${(troopCycleMs(troop, stats) / 1000).toFixed(2)} s${fmtDelta(troopCycleMs(troop, stats) / 1000, troopCycleMs(troop, savedStats) / 1000, 's', true)}`],
        ],
      },
    ];
    get('troops-stats-groups').innerHTML = statGroups.map((g) => `
      <section class="troops-stat-group">
        <h4>${g.title}</h4>
        <dl>${g.rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
      </section>`).join('');

    // ---- Skills Tab ----
    get('troops-skill-points-pill').textContent = `${prog.unspentSkillPoints} SP`;
    const activeSlots = getActiveSkillSlots(p, kit);
    const treeNodes = buildTroopSkillTree(id);
    if (!selectedSkillNodeId || !treeNodes.some((n) => n.id === selectedSkillNodeId)) {
      selectedSkillNodeId = treeNodes[0]?.id ?? null;
    }
    const respecBtn = get<HTMLButtonElement>('troops-skills-respec');
    const hasAllocatedSkills = treeNodes.some(
      (n) => n.skillId && !isInnateSkill(SKILL_BY_ID[n.skillId]!) && skillLevel(p, n.skillId) > 0,
    );
    respecBtn.disabled = !hasAllocatedSkills || p.gold < SKILL_RESPEC_COST;

    const selectedNode = treeNodes.find((n) => n.id === selectedSkillNodeId) ?? treeNodes[0];
    const previewTitle = get('troops-skill-preview-title');
    const previewDetails = get('troops-skill-preview-details');
    const inspectorActions = get('troops-skill-inspector-actions');
    const skillId = selectedNode?.skillId;
    if (!skillId) {
      previewTitle.innerHTML = `<h3>${selectedNode?.placeholderLabel ?? 'No skills available'}</h3>`;
      previewDetails.innerHTML = selectedNode?.isPlaceholder ? '<p class="skill-preview-desc">Reserved for a future ability.</p>' : '';
      inspectorActions.innerHTML = '';
    } else {
      const def = SKILL_BY_ID[skillId]!;
      const lv = skillLevel(p, skillId);
      const preview = computeSkillPreviewStats(skillId, lv, stats);
      if (preview) {
        const iconUrl = SKILL_ICONS[skillId] ?? GRAVE_MARK_URL;
        const isRetreat = isEmergencyRetreatSkill(skillId);
        const isInnate = preview.kind === 'basic' || isRetreat;
        const levelLabel = isInnate
          ? 'Lv 1 / 1'
          : lv === 0
            ? `Locked (Lv 0 / ${preview.maxLevel})`
            : `Lv ${lv} / ${preview.maxLevel}`;
        const slotIndex = activeSlots.indexOf(skillId);
        const isEquipped = slotIndex !== -1;

        const parentSkillId = getParentSkillId(treeNodes, skillId);
        const parentUnlocked = skillPrereqMet(p, skillId) && (!parentSkillId || skillLevel(p, parentSkillId) >= 1);
        const canUpgrade = !isInnate && parentUnlocked && lv < def.maxLevel && prog.unspentSkillPoints >= 1;

        const totalBonusHtml = lv > 1 && preview.powerBonusPct > 0
          ? ` <span class="skill-upgrade-delta">(+${preview.powerBonusPct}%)</span>`
          : '';
        const nextDeltaHtml = preview.nextPowerDeltaPct !== null
          ? ` <span class="skill-upgrade-next">Next Lv: <span class="skill-upgrade-delta">${preview.nextPowerDeltaPct >= 0 ? `+${preview.nextPowerDeltaPct}%` : `${preview.nextPowerDeltaPct}%`}</span></span>`
          : '';
        const damageHtml = preview.damageCurrent
          ? `${preview.damageCurrent}${preview.damageNextDelta !== null && preview.damageNextDelta !== 0
            ? ` <span class="skill-upgrade-delta">(${preview.damageNextDelta > 0 ? `+${preview.damageNextDelta}` : preview.damageNextDelta})</span>`
            : ''}`
          : null;
        const statusHtml = preview.statusEffect
          ? `${preview.statusEffect}${preview.statusNextDeltaPct !== null && preview.statusNextDeltaPct !== 0
            ? ` <span class="skill-upgrade-delta">(${preview.statusNextDeltaPct > 0 ? `+${preview.statusNextDeltaPct}%` : `${preview.statusNextDeltaPct}%`})</span>`
            : ''}`
          : null;

        previewTitle.innerHTML = `
          <img class="skill-preview-icon" src="${iconUrl}" width="44" height="44" alt="">
          <div class="skill-preview-title-meta">
            <h3>${esc(preview.name)}</h3>
            <div class="skill-preview-badge-row">
              <span class="skill-kind-tag">${preview.ultimate ? 'Ultimate' : isRetreat ? 'Retreat' : preview.kind}</span>
              <span class="skill-lv-tag">${levelLabel}</span>
            </div>
          </div>`;

        previewDetails.innerHTML = `
          ${hasSkillDemo(skillId) ? '' : '<p class="skill-preview-availability">Animation pending</p>'}
          <p class="skill-preview-desc">${preview.description}${totalBonusHtml}${nextDeltaHtml}</p>
          <dl class="skill-preview-specs">
            <div><dt>Type</dt><dd><span class="skill-type-pill is-${preview.typeLabel.toLowerCase()}">${preview.typeLabel}</span></dd></div>
            ${preview.element ? `<div><dt>Element</dt><dd>${elementPillHtml(preview.element, preview.elementLabel!, preview.endowedElement)}</dd></div>` : ''}
            ${statusHtml ? `<div><dt>Status Effect</dt><dd>${statusHtml}</dd></div>` : ''}
            ${damageHtml ? `<div><dt>Damage</dt><dd>${damageHtml}</dd></div>` : ''}
            ${preview.ultimate?.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('') ?? ''}
            <div><dt>Range</dt><dd>${preview.range}</dd></div>
            <div><dt>Spread</dt><dd>${preview.aoe}</dd></div>
            <div><dt>Critical</dt><dd>${preview.critical}</dd></div>
            ${preview.castTime ? `<div><dt>Cast Time</dt><dd>${preview.castTime}</dd></div>` : ''}
            <div><dt>Cooldown</dt><dd>${preview.cooldown}</dd></div>
            <div><dt>${preview.costLabel}</dt><dd>${preview.mpCost}</dd></div>
            ${preview.duration ? `<div><dt>Duration</dt><dd>${preview.duration}</dd></div>` : ''}
          </dl>
          ${preview.formula.length ? `<details class="skill-formula"${formulaOpen ? ' open' : ''}>
            <summary>How it scales</summary>
            <dl>${preview.formula.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
          </details>` : ''}`;
        previewDetails.querySelector<HTMLDetailsElement>('.skill-formula')?.addEventListener('toggle', (event) => {
          formulaOpen = (event.currentTarget as HTMLDetailsElement).open;
        });

        const upgradeBtnHtml = !isInnate
          ? `<button type="button" class="skill-upgrade-cta" data-skill-plus="${skillId}" ${canUpgrade ? '' : 'disabled'}>
              ${lv >= def.maxLevel ? 'Max Level Reached' : lv === 0 ? 'Learn Skill (1 SP)' : 'Upgrade Skill (1 SP)'}
            </button>`
          : '';
        const equipBtnHtml = preview.kind === 'active' && !isRetreat && lv >= 1
          ? `<button type="button" class="skill-equip-cta${isEquipped ? ' is-equipped' : ''}" data-equip-skill="${skillId}">
              ${isEquipped ? `Slot ${slotIndex + 1} · Remove` : 'Equip to Hotkey'}
            </button>`
          : '';
        inspectorActions.innerHTML = upgradeBtnHtml + equipBtnHtml;
      }
    }

    // Skill Tree SVG + Nodes
    const maxTier = Math.max(0, ...treeNodes.map((n) => n.tier));
    const totalTiers = maxTier + 1;
    const nodeMap = new Map<string, SkillTreeNode>(treeNodes.map((n) => [n.id, n]));
    const lines = treeNodes
      .filter((n) => n.parentId && nodeMap.has(n.parentId))
      .map((n) => {
        const parent = nodeMap.get(n.parentId!)!;
        const x1 = ((parent.col + 0.5) / 3) * 100;
        const y1 = ((parent.tier + 0.5) / totalTiers) * 100;
        const x2 = ((n.col + 0.5) / 3) * 100;
        const y2 = ((n.tier + 0.5) / totalTiers) * 100;
        const activeLine = !n.isPlaceholder && n.skillId && skillLevel(p, n.skillId) > 0;
        return `<line x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%" class="skill-tree-line${activeLine ? ' is-active' : ''}" />`;
      })
      .join('');

    const nodesHtml = treeNodes.map((node) => {
      const style = `grid-column:${node.col + 1};grid-row:${node.tier + 1}`;
      const isSelected = selectedSkillNodeId === node.id;
      if (node.isPlaceholder) {
        return `<div class="skill-node is-placeholder${isSelected ? ' is-selected' : ''}" style="${style}">
          <button type="button" class="skill-node-btn" data-select-node="${node.id}">
            <span class="skill-node-placeholder-icon" aria-hidden="true">?</span>
            <strong>${node.placeholderLabel ?? 'Coming Soon'}</strong>
            <small>Future Skill</small>
          </button>
        </div>`;
      }
      const nSkillId = node.skillId!;
      const def = SKILL_BY_ID[nSkillId]!;
      const lv = skillLevel(p, nSkillId);
      const isInnate = isInnateSkill(def);
      const parentSkillId = getParentSkillId(treeNodes, nSkillId);
      const childSkillIds = getChildSkillIds(treeNodes, nSkillId);
      const parentUnlocked = skillPrereqMet(p, nSkillId) && (!parentSkillId || skillLevel(p, parentSkillId) >= 1);
      const canPlus = !isInnate && parentUnlocked && lv < def.maxLevel && prog.unspentSkillPoints >= 1;
      const hasActiveChild = childSkillIds.some((cid) => skillLevel(p, cid) >= 1);
      const holdsChildPrereq = childSkillIds.some(
        (cid) => SKILL_BY_ID[cid]?.prereq?.skillId === nSkillId && skillLevel(p, cid) >= 1 && lv <= (SKILL_BY_ID[cid]?.prereq?.level ?? 1),
      );
      const canMinus = !isInnate && lv > 0 && !(lv === 1 && hasActiveChild) && !holdsChildPrereq;
      const stateClass = isInnate || lv > 0 ? 'is-unlocked' : parentUnlocked ? 'is-available' : 'is-locked';
      const lockedLabel = def.prereq ? `Req Lv ${def.prereq.level}` : 'Locked';
      const controls = isSelected && !isInnate
        ? `<div class="skill-node-controls">
            <button type="button" class="skill-node-adj" data-skill-minus="${nSkillId}" ${canMinus ? '' : 'disabled'} aria-label="Decrease ${def.name}">−</button>
            <button type="button" class="skill-node-adj" data-skill-plus="${nSkillId}" ${canPlus ? '' : 'disabled'} aria-label="Increase ${def.name}">+</button>
          </div>`
        : '';
      const slotIdx = activeSlots.indexOf(nSkillId);
      const hotkeyBadge = slotIdx !== -1
        ? `<span class="skill-node-hotkey" title="Equipped in Hotkey ${slotIdx + 1}">${slotIdx + 1}</span>`
        : '';
      return `<div class="skill-node ${stateClass}${isSelected ? ' is-selected' : ''}${slotIdx !== -1 ? ' is-equipped' : ''}" style="${style}">
        ${hotkeyBadge}
        <button type="button" class="skill-node-btn" data-select-node="${node.id}" aria-pressed="${isSelected}">
          <img src="${SKILL_ICONS[nSkillId] ?? GRAVE_MARK_URL}" width="32" height="32" alt="">
          <strong>${def.name}</strong>
          <small>${isInnate ? 'Lv 1' : lv === 0 ? (parentUnlocked ? 'Lv 0' : lockedLabel) : `Lv ${lv}/${def.maxLevel}`}</small>
        </button>
        ${controls}
      </div>`;
    }).join('');

    get('troops-skill-tree').innerHTML = `
      <svg class="skill-tree-svg" aria-hidden="true">${lines}</svg>
      <div class="skill-tree-grid" style="--tree-rows:${totalTiers}">${nodesHtml}</div>`;
    applyTreePan();

    // Active Skill Hotkeys (3 stacked full-width rows)
    const unlockedActives = skillsForTroop(kit as Parameters<typeof skillsForTroop>[0])
      .filter((s) => s.kind === 'active' && !isInnateSkill(s) && skillLevel(p, s.id) >= 1);
    const hasEmptySlot = activeSlots.some((s) => s === null);
    const hasUnequippedActive = unlockedActives.some((s) => !activeSlots.includes(s.id));
    get<HTMLButtonElement>('troops-hotkey-auto').disabled = !hasEmptySlot || !hasUnequippedActive;

    get('troops-hotkey-slots').innerHTML = Array.from({ length: MAX_ACTIVE_SKILL_SLOTS }, (_, idx) => {
      const sid = activeSlots[idx] ?? null;
      const def = sid ? SKILL_BY_ID[sid] : undefined;
      const isTargeted = pickerSlotIndex === idx;
      if (def) {
        const iconUrl = SKILL_ICONS[def.id] ?? GRAVE_MARK_URL;
        const lv = skillLevel(p, def.id);
        return `<div class="hotkey-slot is-filled${isTargeted ? ' is-targeted' : ''}">
          <button type="button" class="hotkey-slot-btn" data-hotkey-slot="${idx}" aria-pressed="${isTargeted}" title="${esc(def.name)} · Click to change Slot ${idx + 1}">
            <span class="hotkey-num">${idx + 1}</span>
            <img src="${iconUrl}" width="28" height="28" alt="">
            <span class="hotkey-meta">
              <strong>${esc(def.name)}</strong>
              <small>Lv ${lv} · ${formatSkillCooldown(def)} · ${formatSkillCost(def)}</small>
            </span>
          </button>
          <button type="button" class="hotkey-clear" data-clear-slot="${idx}" aria-label="Remove ${esc(def.name)} from slot ${idx + 1}" title="Remove">×</button>
        </div>`;
      }
      return `<div class="hotkey-slot is-empty${isTargeted ? ' is-targeted' : ''}">
        <button type="button" class="hotkey-slot-btn" data-hotkey-slot="${idx}" aria-pressed="${isTargeted}" title="Click to assign an active skill to Slot ${idx + 1}">
          <span class="hotkey-num">${idx + 1}</span>
          <span class="hotkey-empty-label">Empty Slot · Click to assign</span>
        </button>
      </div>`;
    }).join('');

    // Hotkey Picker Modal
    const pickerEl = get('troops-hotkey-picker');
    if (pickerSlotIndex !== null && activeTab === 'skills') {
      const curSid = activeSlots[pickerSlotIndex] ?? null;
      get('troops-hotkey-picker-title').textContent = `${info.name} · Hotkey Slot ${pickerSlotIndex + 1}`;
      const listHtml = unlockedActives.length > 0
        ? unlockedActives.map((s) => {
          const iconUrl = SKILL_ICONS[s.id] ?? GRAVE_MARK_URL;
          const lv = skillLevel(p, s.id);
          const inSlot = activeSlots.indexOf(s.id);
          const isHere = inSlot === pickerSlotIndex;
          const tag = isHere
            ? '<span class="picker-slot-tag is-current">Equipped Here</span>'
            : inSlot !== -1
              ? `<span class="picker-slot-tag">In Slot ${inSlot + 1}</span>`
              : '';
          return `<button type="button" class="hotkey-picker-item${isHere ? ' is-current' : ''}" data-pick-skill="${s.id}">
            <img src="${iconUrl}" width="32" height="32" alt="">
            <span class="hotkey-picker-info">
              <strong>${esc(s.name)} ${tag}</strong>
              <small>Lv ${lv}/${s.maxLevel} · ${formatSkillCooldown(s)} · ${formatSkillCost(s)}</small>
            </span>
          </button>`;
        }).join('')
        : '<p class="hotkey-picker-empty">No active skills unlocked yet. Unlock an active skill in the Skill Tree first.</p>';
      const clearHtml = curSid
        ? '<button type="button" class="hotkey-picker-clear" data-pick-clear="1">Clear Slot</button>'
        : '';
      get('troops-hotkey-picker-list').innerHTML = listHtml + clearHtml;
      pickerEl.hidden = false;
    } else {
      pickerEl.hidden = true;
    }

    syncSkillDemo(replaySkill);
    equipmentPane.render();
  }

  function applyTreePan(): void {
    const viewport = dialog.querySelector<HTMLElement>('#troops-skill-tree-viewport');
    const canvas = dialog.querySelector<HTMLElement>('#troops-skill-tree');
    if (!viewport || !canvas) return;
    const minX = Math.min(0, viewport.clientWidth - canvas.scrollWidth);
    const minY = Math.min(0, viewport.clientHeight - canvas.scrollHeight);
    treePanX = Math.max(minX, Math.min(0, treePanX));
    treePanY = Math.max(minY, Math.min(0, treePanY));
    canvas.style.transform = `translate(${treePanX}px, ${treePanY}px)`;
  }

  async function change(
    operation: Parameters<ProgressionStore['commit']>[0],
    success: () => void,
    message: string,
    feedback = notice,
  ): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      const result = await store.commit(operation);
      if (result.ok) success();
      feedback.textContent = result.ok ? message : result.reason;
    } catch {
      feedback.textContent = 'Could not save the change. Try again.';
    } finally {
      busy = false;
      render();
    }
  }

  function editParty(from: number, to: number | null): void {
    if (isPartyLocked()) return;
    const shown = [...store.state.activeParty];
    if (from === to || !shown[from]) return;
    const order = shown.map((_, index) => index);
    order.splice(from, 1);
    if (to !== null) order.splice(to, 0, from);
    const party = order.map((index) => shown[index]);
    void change((p) => {
      if (p.activeParty.join(',') !== shown.join(',')) return { ok: false, reason: 'The party changed. Try again.' };
      const previous = fitFormationPattern(p.formationPattern, shown.length - 1);
      const pattern = isSingleFile(previous) ? formationTemplate('Single File', party.length - 1) : order.slice(1).map(
        (index) => previous[(index === 0 ? order[0] : index) - 1],
      );
      return setFormation(p, party, pattern);
    }, () => {
      selected = to ?? Math.min(from, party.length - 1);
    }, 'Formation saved.').then(() => {
      if (dialog.open) dialog.querySelector<HTMLButtonElement>(`[data-position="${selected}"]`)?.focus();
    });
  }

  function commitPresetEditor(): void {
    if (!presetEditorMode) return;
    const mode = presetEditorMode;
    const name = presetNameInput.value.trim();
    if (!name) {
      notice.textContent = 'Enter a preset name first.';
      presetNameInput.focus();
      return;
    }
    void change((p) => editFormationPreset(p, mode, selectedPresetName, name), () => {
      selectedPresetName = name;
      closePresetEditor();
    }, mode === 'save' ? `Preset "${name}" saved.` : `Preset renamed to "${name}".`);
  }

  opener.addEventListener('click', () => {
    notice.textContent = '';
    patternStatus.textContent = '';
    if (!dialog.open) {
      render();
      if (activeTab === 'equipment') equipmentPane.activate();
      dialog.showModal();
      syncSkillDemo();
    }
  });
  dialog.addEventListener('close', () => {
    closePresetEditor();
    equipmentPane.deactivate();
    skillDemo?.select(undefined);
  });
  sidebar.addEventListener('keydown', (event) => {
    const current = tabButtons.findIndex((btn) => btn === event.target);
    if (current < 0) return;
    let next = current;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (current + 1) % tabButtons.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (current - 1 + tabButtons.length) % tabButtons.length;
    else return;
    event.preventDefault();
    const targetTab = tabButtons[next].dataset.tab as TroopsTab;
    setActiveTab(targetTab);
    tabButtons[next].focus();
  });

  presetNameInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitPresetEditor();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closePresetEditor();
    }
  });

  function focusBox(index: number): void {
    patternBoxes.find((button) => button.tabIndex === 0)!.tabIndex = -1;
    patternBoxes[index].tabIndex = 0;
    patternBoxes[index].focus();
  }
  patternGrid.addEventListener('keydown', (event) => {
    const index = Number((event.target as HTMLButtonElement).dataset.box);
    if (!Number.isInteger(index)) return;
    let next = index;
    if (event.key === 'ArrowLeft' && index % width > 0) next--;
    if (event.key === 'ArrowRight' && index % width < width - 1) next++;
    if (event.key === 'ArrowUp' && index >= width) next -= width;
    if (event.key === 'ArrowDown' && index + width < patternBoxes.length) next += width;
    if (next !== index) {
      event.preventDefault();
      event.stopPropagation();
      focusBox(next);
    }
  });

  const treeViewport = get('troops-skill-tree-viewport');
  let panPointerId: number | null = null;
  let panStartX = 0;
  let panStartY = 0;
  let panOrigX = 0;
  let panOrigY = 0;
  let panMoved = false;
  treeViewport.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    panPointerId = event.pointerId;
    panStartX = event.clientX;
    panStartY = event.clientY;
    panOrigX = treePanX;
    panOrigY = treePanY;
    panMoved = false;
  });
  treeViewport.addEventListener('pointermove', (event) => {
    if (panPointerId !== event.pointerId) return;
    const dx = event.clientX - panStartX;
    const dy = event.clientY - panStartY;
    if (!panMoved && Math.hypot(dx, dy) > 5) {
      panMoved = true;
      treeViewport.classList.add('is-panning');
      try { treeViewport.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    }
    if (panMoved) {
      treePanX = panOrigX + dx;
      treePanY = panOrigY + dy;
      applyTreePan();
    }
  });
  const endTreePan = (event: PointerEvent) => {
    if (panPointerId !== event.pointerId) return;
    if (panMoved) {
      suppressNextTreeClick = true;
      setTimeout(() => { suppressNextTreeClick = false; }, 0);
    }
    panPointerId = null;
    panMoved = false;
    treeViewport.classList.remove('is-panning');
  };
  treeViewport.addEventListener('pointerup', endTreePan);
  treeViewport.addEventListener('pointercancel', endTreePan);
  treeViewport.addEventListener('wheel', (event) => {
    event.preventDefault();
    treePanX -= event.deltaX;
    treePanY -= event.deltaY;
    applyTreePan();
  }, { passive: false });
  window.addEventListener('resize', applyTreePan);

  window.addEventListener('open-troops-panel', (event) => {
    const detail = (event as CustomEvent<{ tab?: TroopsTab | 'presets' }>).detail;
    notice.textContent = '';
    patternStatus.textContent = '';
    if (detail?.tab) {
      const normalized: TroopsTab = detail.tab === 'presets' ? 'party' : detail.tab;
      setActiveTab(normalized);
    }
    render();
    if (!dialog.open) dialog.showModal();
    syncSkillDemo();
  });

  dialog.addEventListener('click', (event) => {
    if (suppressNextTreeClick) {
      suppressNextTreeClick = false;
      return;
    }
    const targetEl = event.target as HTMLElement;
    if (targetEl.id === 'troops-hotkey-picker') {
      pickerSlotIndex = null;
      render();
      return;
    }
    const button = targetEl.closest<HTMLButtonElement>('button');
    if (!button || button.disabled || busy) return;
    if (button.id === 'troops-return-home') {
      document.querySelector<HTMLButtonElement>('#floating-home-btn')?.click();
      window.setTimeout(() => render(), 80);
      return;
    }
    const {
      tab, stripParty, stripKit, position, rowPos, rowMove, reserve, roleFilter,
      presetCard, preset, presetUi, box, template,
      selectNode, skillPlus, skillMinus,
      equipSkill, hotkeySlot, clearSlot, pickSkill, pickClear,
    } = button.dataset;

    if (button.id === 'troops-hotkey-picker-close') {
      pickerSlotIndex = null;
      render();
      return;
    }
    if (button.id === 'troops-skill-replay') {
      syncSkillDemo(true);
      return;
    }
    if (button.id === 'troops-preset-confirm') {
      commitPresetEditor();
      return;
    }
    if (button.id === 'troops-preset-cancel') {
      closePresetEditor();
      return;
    }
    if (button.id === 'troops-hotkey-auto') {
      const kit = selectedKitId();
      pickerSlotIndex = null;
      void change((p) => autoEquipActiveSkills(p, kit), () => {}, 'Auto-equipped unlocked active skills.');
      return;
    }
    if (button === unlockAllBtn) {
      if (!isAdminMode()) return;
      unlockAllBtn.disabled = true;
      void change((p) => isAdminMode()
        ? unlockAllTroopSkills(p)
        : { ok: false, reason: 'Enable Admin Mode to unlock all skills.' },
      () => {}, 'All owned troop skills unlocked.').finally(() => { unlockAllBtn.disabled = false; });
      return;
    }
    if (button === unlockAllCharsBtn) {
      if (!isLocalDevAdminMode()) return;
      unlockAllCharsBtn.disabled = true;
      void change((p) => isLocalDevAdminMode()
        ? unlockAllCharacters(p)
        : { ok: false, reason: 'Enable Admin Mode on localhost to unlock all characters.' },
      () => {}, 'All 20 characters unlocked.').finally(() => { unlockAllCharsBtn.disabled = false; });
      return;
    }
    if (button.id === 'troops-skills-respec') {
      const kit = selectedKitId();
      pickerSlotIndex = null;
      void change((p) => respecSkills(p, kit), () => {}, 'Skills reset. Skill Points refunded.');
      return;
    }

    if (tab !== undefined) {
      pickerSlotIndex = null;
      setActiveTab(tab as TroopsTab);
    } else if (stripKit !== undefined) {
      const partyIdx = stripParty !== undefined && stripParty !== '' ? Number(stripParty) : null;
      selectTroopFromStrip(partyIdx, stripKit);
    } else if (roleFilter !== undefined) {
      reserveRoleFilter = roleFilter as RoleFilter;
      render();
    } else if (presetUi === 'save' || presetUi === 'rename') {
      openPresetEditor(presetUi);
    } else if (presetCard !== undefined) {
      selectedPresetName = presetCard;
      closePresetEditor();
      if (isPartyLocked()) {
        notice.textContent = 'Return to Home or a Town to load a saved preset.';
        render();
        return;
      }
      void change((p) => editFormationPreset(p, 'load', presetCard, ''), () => {
        selected = 0;
      }, `Loaded preset "${presetCard}".`);
    } else if (preset === 'update' || preset === 'delete') {
      if (!selectedPresetName) return;
      const chosen = selectedPresetName;
      closePresetEditor();
      void change((p) => editFormationPreset(p, preset, chosen, ''), () => {
        if (preset === 'delete') selectedPresetName = '';
      }, preset === 'delete' ? `Deleted preset "${chosen}".` : `Updated preset "${chosen}".`);
    } else if (hotkeySlot !== undefined) {
      pickerSlotIndex = Number(hotkeySlot);
      render();
    } else if (pickSkill !== undefined && pickerSlotIndex !== null) {
      const slot = pickerSlotIndex;
      const kit = selectedKitId();
      pickerSlotIndex = null;
      const name = SKILL_BY_ID[pickSkill]?.name ?? pickSkill;
      void change((p) => setActiveSkillSlot(p, kit, slot, pickSkill), () => {}, `Equipped ${name} to Slot ${slot + 1}.`);
    } else if (pickClear !== undefined && pickerSlotIndex !== null) {
      const slot = pickerSlotIndex;
      const kit = selectedKitId();
      pickerSlotIndex = null;
      void change((p) => setActiveSkillSlot(p, kit, slot, null), () => {}, `Cleared Hotkey Slot ${slot + 1}.`);
    } else if (clearSlot !== undefined) {
      const idx = Number(clearSlot);
      const kit = selectedKitId();
      if (pickerSlotIndex === idx) pickerSlotIndex = null;
      void change((p) => setActiveSkillSlot(p, kit, idx, null), () => {}, `Cleared Hotkey Slot ${idx + 1}.`);
    } else if (equipSkill !== undefined) {
      const kit = selectedKitId();
      const slots = getActiveSkillSlots(store.state, kit);
      const existingIdx = slots.indexOf(equipSkill);
      if (existingIdx !== -1) {
        void change((p) => setActiveSkillSlot(p, kit, existingIdx, null), () => {}, `Removed from Hotkey Slot ${existingIdx + 1}.`);
      } else {
        void change((p) => equipActiveSkill(p, kit, equipSkill), () => {}, 'Equipped to Active Skill Hotkey.');
      }
    } else if (selectNode !== undefined) {
      selectedSkillNodeId = selectNode;
      render(true);
      dialog.querySelector<HTMLButtonElement>(`[data-select-node="${CSS.escape(selectNode)}"]`)?.focus({ preventScroll: true });
    } else if (skillPlus !== undefined) {
      const tree = buildTroopSkillTree(selectedTroopId());
      const parentId = getParentSkillId(tree, skillPlus);
      void change((p) => upgradeSkill(p, skillPlus, parentId), () => {}, 'Skill upgraded.');
    } else if (skillMinus !== undefined) {
      const tree = buildTroopSkillTree(selectedTroopId());
      const childIds = getChildSkillIds(tree, skillMinus);
      const p = store.state;
      const refundsPoint = skillLevel(p, skillMinus) > (p.adminSkillRanks?.[skillMinus] ?? 0);
      void change((p) => downgradeSkill(p, skillMinus, childIds), () => {},
        refundsPoint ? 'Skill Point refunded.' : 'Skill downgraded.');
    } else if (position !== undefined) {
      selected = Number(position);
      selectedRosterKit = null;
      patternStatus.textContent = '';
      render();
    } else if (rowMove !== undefined && rowPos !== undefined) {
      if (isPartyLocked()) return;
      const pos = Number(rowPos);
      const to = rowMove === 'leader' ? 0 : rowMove === 'earlier' ? pos - 1 : rowMove === 'later' ? pos + 1 : null;
      editParty(pos, to);
    } else if (box !== undefined) {
      if (isPartyLocked()) return;
      const index = Number(box);
      focusBox(index);
      const target = { side: index % width - FORMATION_HALF_WIDTH, row: Math.floor(index / width) + 1 };
      const rank = selected;
      const p = store.state;
      if (rank === 0) {
        const follower = p.formationPattern.findIndex((cell) => cell.row === target.row && cell.side === target.side);
        if (follower >= 0) { selected = follower + 1; render(); }
        else patternStatus.textContent = 'Select a follower first.';
        return;
      }
      if (p.formationPattern[rank - 1]?.row === target.row && p.formationPattern[rank - 1]?.side === target.side) return;
      void change((current) => current.activeParty.join(',') === p.activeParty.join(',')
        ? placeFormationFollower(current, rank, target) : { ok: false, reason: 'The party changed. Try again.' },
      () => {}, 'Box saved to the active formation.', patternStatus);
    } else if (template) {
      if (isPartyLocked()) return;
      void change((p) => setFormation(p, p.activeParty, formationTemplate(template as FormationTemplate, p.activeParty.length - 1)),
        () => {}, `${template} applied to the active formation.`, patternStatus);
    } else if (reserve) {
      if (isPartyLocked()) return;
      const index = selected;
      const shown = store.state.activeParty.join(',');
      void change((p) => {
        if (p.activeParty.join(',') !== shown) return { ok: false, reason: 'The party changed. Try again.' };
        if (p.activeParty.length < activePartyLimit(p)) return addTroopToParty(p, reserve);
        return setFormation(p, p.activeParty.map((tid, i) => i === index ? reserve : tid));
      }, () => {}, 'Formation saved.');
    }
  });

  dialog.addEventListener('dragstart', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-position][draggable="true"]');
    if (!button || busy || isPartyLocked()) { event.preventDefault(); return; }
    dragged = Number(button.dataset.position);
    event.dataTransfer?.setData('text/plain', button.dataset.position!);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  });
  dialog.addEventListener('dragover', (event) => {
    if (!isPartyLocked() && dragged !== null && (event.target as HTMLElement).closest('[data-position]:not([data-position="0"])')) event.preventDefault();
  });
  dialog.addEventListener('drop', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-position]:not([data-position="0"])');
    if (isPartyLocked() || dragged === null || !target) return;
    event.preventDefault();
    editParty(dragged, Number(target.dataset.position));
    dragged = null;
  });
  dialog.addEventListener('dragend', () => { dragged = null; });
  onDevConfigChange(() => { if (dialog.open) render(); });
  return render;
}
