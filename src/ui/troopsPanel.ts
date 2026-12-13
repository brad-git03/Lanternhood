import { isLanternClass } from '../sim/class/lanternhood';
import { attributeEditorMarkup, mountAttributeEditor } from './attributeEditor';
import { GRAVE_MARK_URL, MENU_ICON_URLS, SKILL_ICONS } from '../game/assets';
import type { ProgressionStore } from '../game/save';
import { SkillDemoView } from '../game/SkillDemoView';
import { DIRECTIONS } from '../sim/clips';
import { hasSkillDemo, type LiveClassId } from '../sim/encounter';
import { editFormationPreset, placeFormationFollower, setFormation } from '../sim/formation';
import {
  fitFormationPattern, FORMATION_DEPTH, FORMATION_HALF_WIDTH, FORMATION_TEMPLATES, formationTemplate,
  isSingleFile, type FormationTemplate,
} from '../sim/formationPattern';
import {
  autoEquipActiveSkills, downgradeSkill, equipActiveSkill, getActiveSkillSlots,
  getTroopProgress, MAX_ACTIVE_SKILL_SLOTS, respecSkills, setActiveSkillSlot, SKILL_RESPEC_COST,
  skillLevel, skillPrereqMet, unlockAllTroopSkills, upgradeSkill, xpToNext,
} from '../sim/progression';
import { activePartyLimit, addTroopToParty, ALL_TROOP_INFO, MAX_ACTIVE_PARTY, reserveTroopRoster } from '../sim/shop';
import { rankRequiredForSlot } from '../sim/adventurerRank';
import { onDevConfigChange } from '../sim/devConfig';
import {
  buildTroopSkillTree, computeSkillPreviewStats, getChildSkillIds, getParentSkillId,
  type SkillTreeNode,
} from '../sim/skillTree';
import { formatSkillCooldown, isEmergencyRetreatSkill, isInnateSkill, SKILL_BY_ID, skillsForTroop } from '../sim/skills';
import { deriveStats, RECRUIT_KIT, recruitStats, ROSTER, troopCycleMs } from '../sim/troops';
import { mountEquipmentPane } from './equipmentModal';
import { summarizeUnseenEquipUpgrades } from '../sim/equipUpgrade';
import { elementPillHtml } from './elementPill';
import { isAdminMode, onAdminModeChange } from './admin';

export type TroopsTab = 'party' | 'stats' | 'skills' | 'equipment' | 'presets';

const TROOPS_TABS: ReadonlyArray<{ id: TroopsTab; label: string }> = [
  { id: 'party', label: 'Party & Formation' },
  { id: 'stats', label: 'Stats' },
  { id: 'skills', label: 'Skills' },
  { id: 'equipment', label: 'Equipment' },
  { id: 'presets', label: 'Presets' },
];


const walkSheets = import.meta.glob<string>('../../assets/characters/*/modular/*-body-walk-4dir.png', {
  eager: true, query: '?url', import: 'default',
});
const flatWalkSheets = import.meta.glob<string>('../../assets/characters/*/*-body-walk-4dir.png', {
  eager: true, query: '?url', import: 'default',
});
function walkPreview(id: string): string {
  const base = RECRUIT_KIT[id] ?? id;
  const kit = base === 'warden' ? id === 'warden' ? 'lantern-warden' : 'crimson-knight' : base;
  const url = walkSheets[`../../assets/characters/${kit}/modular/${kit}-body-walk-4dir.png`]
    ?? flatWalkSheets[`../../assets/characters/${kit}/${kit}-body-walk-4dir.png`];
  const frames = isLanternClass(kit) || ['ninja', 'brawler', 'crusader', 'gunner', 'reaper', 'dragoon', 'samurai', 'alchemist', 'aegis-sage', 'fencer'].includes(kit) ? 6 : 4;
  return `<span class="troops-walk" aria-hidden="true" style="--sheet:url('${url}');--frames:${frames};--row:${DIRECTIONS.indexOf('sw')};--duration:${frames * 100}ms"></span>`;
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
              <span>${t.label}</span>${t.id === 'equipment' ? '<span id="troops-tab-equipment-dot" class="equip-upgrade-dot" aria-label="New stronger equipment" hidden></span>' : ''}
            </button>
          `).join('')}
        </nav>
        <div class="troops-main">
          <section id="troops-panel-party" class="troops-panel troops-content" role="tabpanel" aria-labelledby="troops-tab-party" data-panel="party">
            <div id="troops-party-lock-banner" class="troops-lock-banner" role="status" hidden>
              Party and formation are locked here. Return to Home or a Town to change your party.
            </div>
            <div class="troops-party-layout">
              <div class="troops-party-left">
                <div class="troops-formation">
                  <section><h3>Main Leader</h3><div id="troops-leader"></div></section>
                  <section>
                    <div class="troops-heading"><h3>Roster</h3></div>
                    <div id="troops-roster" class="troops-slots" aria-label="Followers in marching order"></div>
                  </section>
                </div>
                <div id="troops-actions" class="troops-controls" aria-label="Formation controls">
                  <button type="button" data-move="earlier">Move earlier</button>
                  <button type="button" data-move="later">Move later</button>
                  <button type="button" data-move="leader">Make leader</button>
                  <button type="button" data-move="reserve">Move to reserve</button>
                </div>
                <section class="troops-reserves">
                  <div class="troops-heading"><h3>Reserve</h3><span id="troops-reserve-count"></span></div>
                  <div id="troops-reserve-list" class="troops-slots"></div>
                </section>
              </div>
              <section class="troops-pattern" aria-labelledby="troops-pattern-title">
                <h3 id="troops-pattern-title">Formation pattern</h3>
                <div class="troops-controls" aria-label="Starting patterns">
                  ${FORMATION_TEMPLATES.map((name) => `<button type="button" data-template="${name}">${name}</button>`).join('')}
                </div>
                <p id="troops-pattern-hint">Select a follower, then choose a box. Occupied boxes swap.</p>
                <div class="troops-pattern-scroll">
                  <div id="troops-pattern-grid" class="troops-pattern-grid" role="group" aria-label="Formation boxes"></div>
                </div>
                <p id="troops-pattern-status" role="status"></p>
              </section>
            </div>
          </section>

          <section id="troops-panel-stats" class="troops-panel troops-content" role="tabpanel" aria-labelledby="troops-tab-stats" data-panel="stats" hidden>
            <div class="troops-top-bar">
              <div id="troops-switcher-stats" class="troops-switcher" role="group" aria-label="Select troop"></div>
              <span id="troops-stat-points-pill" class="troops-points-pill"></span>
            </div>
            <div class="troops-stats-layout">
              <section class="troops-card troops-stats-overview" aria-labelledby="troops-selected">
                <div class="troops-showcase-head">
                  <div id="troops-stats-sprite" class="troops-showcase-sprite"></div>
                  <div class="troops-showcase-meta">
                    <h3 id="troops-selected"></h3>
                    <div id="troops-level-row" class="troops-level-row"></div>
                    <div class="troops-xp-track" aria-label="Experience progress">
                      <div id="troops-xp-fill" class="troops-xp-fill"></div>
                    </div>
                  </div>
                </div>
                <div class="troops-attr-section">
                  <div class="troops-heading"><h4>Base Attributes</h4><span id="troops-attr-hint">Spend Stat Points</span></div>
                  ${attributeEditorMarkup}
                </div>
              </section>
              <section class="troops-card troops-stats-derived" aria-label="Derived combat stats">
                <h3>Combat Stats</h3>
                <div id="troops-stats-groups" class="troops-stats-groups"></div>
              </section>
            </div>
          </section>

          <section id="troops-panel-skills" class="troops-panel troops-content" role="tabpanel" aria-labelledby="troops-tab-skills" data-panel="skills" hidden>
            <div class="troops-skills-topbar">
              <div class="skills-topbar-spacer" aria-hidden="true"></div>
              <div class="skills-char-nav" role="group" aria-label="Select character">
                <button id="troops-skill-prev" type="button" class="skills-nav-btn" aria-label="Previous character">&lt;&lt;</button>
                <div class="skills-char-title-wrap">
                  <h3 id="troops-skill-char-title">Lantern Warden</h3>
                  <span id="troops-skill-char-role" class="skills-char-role">Leader</span>
                </div>
                <button id="troops-skill-next" type="button" class="skills-nav-btn" aria-label="Next character">&gt;&gt;</button>
              </div>
              <div class="troops-skills-actions">
                <span id="troops-skill-points-pill" class="troops-points-pill"></span>
                <button id="troops-skills-respec" type="button" class="troops-respec-btn">Respec (${SKILL_RESPEC_COST} Marks)</button>
                <button id="troops-skills-unlock-all" type="button" class="troops-respec-btn" title="Unlock all skills for active and reserve troops" hidden>Unlock all skills</button>
              </div>
            </div>
            <div class="troops-skills-layout">
              <section class="troops-card skill-preview-card" aria-label="Skill preview">
                <div id="troops-skill-preview" class="skill-preview-stage">
                  <div id="troops-skill-preview-title" class="skill-preview-title"></div>
                  <div id="troops-skill-animation" class="skill-preview-animation" aria-hidden="true"></div>
                  <div id="troops-skill-preview-details" class="skill-preview-body"></div>
                </div>
              </section>
              <section class="troops-card skill-tree-card" aria-label="Skill tree">
                <div class="troops-heading">
                  <h3 id="troops-skill-tree-heading">Skill Tree</h3>
                  <span id="troops-skill-tree-hint">Drag or scroll to pan · Click a skill to preview</span>
                </div>
                <div id="troops-skill-tree-viewport" class="skill-tree-viewport">
                  <div id="troops-skill-tree" class="skill-tree-canvas"></div>
                </div>
              </section>
            </div>
            <section class="troops-card skills-hotkey-bar" aria-label="Active Skill Hotkeys">
              <div class="skills-hotkey-head">
                <div class="skills-hotkey-head-left">
                  <button id="troops-hotkey-auto" type="button" class="hotkey-auto-btn">Auto Equip</button>
                  <h4>Active Skill Hotkey</h4>
                </div>
                <span id="troops-hotkey-hint" class="skills-hotkey-hint">Up to 3 active skills per character · Click a slot to assign</span>
              </div>
              <div id="troops-hotkey-slots" class="skills-hotkey-slots" role="group" aria-label="Active skill hotkey slots"></div>
            </section>
          </section>

          <section id="troops-panel-equipment" class="troops-panel troops-content" role="tabpanel" aria-labelledby="troops-tab-equipment" data-panel="equipment" hidden>
            <div id="troops-equipment-pane"></div>
          </section>

          <section id="troops-panel-presets" class="troops-panel troops-content" role="tabpanel" aria-labelledby="troops-tab-presets" data-panel="presets" hidden>
            <div id="troops-presets-lock-banner" class="troops-lock-banner" role="status" hidden>
              Loading presets is locked here. Return to Home or a Town to change your party.
            </div>
            <section class="troops-presets" aria-labelledby="troops-presets-heading">
              <h3 id="troops-presets-heading">Formation presets</h3>
              <div class="troops-controls">
                <select id="troops-preset" aria-label="Saved formation"></select>
                <button type="button" data-preset="load">Load</button>
                <button type="button" data-preset="update">Update</button>
                <button type="button" data-preset="delete">Delete</button>
              </div>
              <div class="troops-controls">
                <input id="troops-preset-name" maxlength="32" placeholder="Preset name" aria-label="Preset name">
                <button type="button" data-preset="save">Save new</button>
                <button type="button" data-preset="rename">Rename</button>
              </div>
            </section>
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
  const presetSelect = get<HTMLSelectElement>('troops-preset');
  const presetName = get<HTMLInputElement>('troops-preset-name');
  const notice = get('troops-notice');
  const unlockAllBtn = get<HTMLButtonElement>('troops-skills-unlock-all');
  const syncAdminControls = () => { unlockAllBtn.hidden = !isAdminMode(); };
  syncAdminControls();
  onAdminModeChange(syncAdminControls);
  const patternGrid = get('troops-pattern-grid');
  const patternStatus = get('troops-pattern-status');
  const width = FORMATION_HALF_WIDTH * 2 + 1;
  patternGrid.style.setProperty('--pattern-width', String(width));
  patternGrid.innerHTML = `<span class="pattern-front" aria-label="Leader fixed at front">▲ Leader</span>`;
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
  /** Keeps "How it scales" open across re-renders once the player opens it. */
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
  let nextPreset: string | undefined;

  const sidebar = dialog.querySelector<HTMLElement>('.troops-sidebar')!;
  const tabButtons = [...sidebar.querySelectorAll<HTMLButtonElement>('[data-tab]')];
  const panels = new Map<TroopsTab, HTMLElement>(
    TROOPS_TABS.map((t) => [t.id, dialog.querySelector<HTMLElement>(`[data-panel="${t.id}"]`)!]),
  );

  function skillRosterIds(p: typeof store.state): string[] {
    const party = p.activeParty;
    const seen = new Set(party);
    const reserve = reserveTroopRoster(p).map((r) => r.info.id).filter((id) => !seen.has(id));
    return [...party, ...reserve];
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
      skillLevel: node?.ultimate ? Math.max(1,skillLevel(store.state,node.id)) : undefined,
      weaponId: isLanternClass(kit) || ['aegis-sage', 'alchemist', 'archer', 'brawler', 'crusader', 'fencer'].includes(kit)
        ? store.state.equipped[kit]?.weapon : undefined,
      guardSkin: kit === 'warden' && selectedTroopId() !== 'warden' }, replay);
  }

  const equipmentPane = mountEquipmentPane(get('troops-equipment-pane'), store, {
    getSelectedTroopId: selectedKitId,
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

  function render(replaySkill = false): void {
    const p = store.state;
    const party = p.activeParty;
    selected = Math.min(selected, party.length - 1);
    const partyId = party[selected];
    const partyInfo = ALL_TROOP_INFO[partyId];
    const limit = activePartyLimit(p);
    const locked = isPartyLocked();
    get('troops-cap-pill').textContent = `${party.length} / ${limit} active`;
    const equipTabDot = dialog.querySelector<HTMLElement>('#troops-tab-equipment-dot');
    if (equipTabDot) equipTabDot.hidden = !summarizeUnseenEquipUpgrades(p).hasAny;
    get('troops-party-lock-banner').hidden = !locked;
    get('troops-presets-lock-banner').hidden = !locked;
    const signature = `${locked ? '1' : '0'}:${limit}:${party.join(',')}`;
    if (signature !== partySignature) {
      const slots = party.map((troopId, i) => {
        const name = ALL_TROOP_INFO[troopId].name;
        return `<button class="inventory-slot troop-slot" type="button" data-position="${i}"
          aria-label="${i === 0 ? 'Leader' : `Follower ${i}`}, ${name}" draggable="${!locked && i > 0}">
          ${walkPreview(troopId)}<strong>${name}</strong>${i > 0 ? `<span class="troop-rank">${i}</span>` : ''}
        </button>`;
      });
      const lockedSlots: string[] = [];
      for (let slotNum = limit + 1; slotNum <= MAX_ACTIVE_PARTY; slotNum++) {
        const reqRank = rankRequiredForSlot(slotNum);
        lockedSlots.push(`<div class="inventory-slot troop-slot is-locked-slot" aria-label="Party Slot ${slotNum} locked, unlocks at Adventurer Rank ${reqRank}">
          <span class="troop-locked-icon" aria-hidden="true">🔒</span>
          <strong>Slot ${slotNum}</strong>
          <span class="troop-locked-rank">Rank ${reqRank}</span>
        </div>`);
      }
      get('troops-leader').innerHTML = slots[0];
      const followersHtml = slots.slice(1).join('') + lockedSlots.join('');
      get('troops-roster').innerHTML = followersHtml || '<p>Add a follower from reserve.</p>';
      partySignature = signature;
    }
    dialog.querySelectorAll<HTMLButtonElement>('[data-position]').forEach((button) => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.position) === selected));
    });
    dialog.querySelector<HTMLButtonElement>('[data-move="earlier"]')!.disabled = locked || selected <= 1;
    dialog.querySelector<HTMLButtonElement>('[data-move="later"]')!.disabled = locked || selected === 0 || selected === party.length - 1;
    dialog.querySelector<HTMLButtonElement>('[data-move="leader"]')!.disabled = locked || selected === 0;
    dialog.querySelector<HTMLButtonElement>('[data-move="reserve"]')!.disabled = locked || party.length === 1;

    const pattern = fitFormationPattern(p.formationPattern, party.length - 1);
    const occupants = new Map(pattern.map((cell, index) => [`${cell.side},${cell.row}`, index + 1]));
    patternBoxes.forEach((box, index) => {
      const side = index % width - FORMATION_HALF_WIDTH;
      const row = Math.floor(index / width) + 1;
      const rank = occupants.get(`${side},${row}`);
      const column = side === 0 ? 'center' : `${Math.abs(side)} ${side < 0 ? 'left' : 'right'}`;
      box.dataset.occupied = String(rank !== undefined);
      box.textContent = rank === undefined ? '' : String(rank);
      box.disabled = locked;
      box.setAttribute('aria-label', `Row ${row}, ${column}, ${rank === undefined ? 'empty' : ALL_TROOP_INFO[party[rank]].name}`);
      box.setAttribute('aria-pressed', String(rank !== undefined && selected === rank));
    });
    get('troops-pattern-hint').textContent = locked
      ? 'Formation is locked while in a field or combat instance.'
      : selected === 0
        ? 'Select a follower, then choose a box. Occupied boxes swap.'
        : `Placing ${partyInfo.name}. Choose a box to move or swap.`;
    dialog.querySelectorAll<HTMLButtonElement>('[data-template]').forEach((button) => {
      const template = formationTemplate(button.dataset.template as FormationTemplate, pattern.length);
      button.setAttribute('aria-pressed', String(pattern.length > 0 &&
        template.every((cell, i) => cell.side === pattern[i].side && cell.row === pattern[i].row)));
      button.disabled = locked || pattern.length === 0;
    });

    const previousPreset = nextPreset ?? presetSelect.value;
    nextPreset = undefined;
    presetSelect.replaceChildren(new Option('Choose a preset', ''), ...p.formationPresets.map(({ name }) => new Option(name, name)));
    presetSelect.value = p.formationPresets.some(({ name }) => name === previousPreset) ? previousPreset : '';
    syncPresetButtons();

    const reserve = reserveTroopRoster(p);
    get('troops-reserve-count').textContent = `${reserve.reduce((sum, entry) => sum + entry.available, 0)} available`;
    get('troops-reserve-list').innerHTML = reserve.map(({ info: troop, available }) => `
      <button class="inventory-slot troop-slot" type="button" data-reserve="${troop.id}"${locked ? ' disabled' : ''}
        aria-label="${locked ? `${troop.name} (locked in field)` : `${party.length < limit ? 'Add' : 'Swap selected troop for'} ${troop.name}`}">
        ${walkPreview(troop.id)}<strong>${troop.name}</strong>
        <span>${locked ? 'Locked' : party.length < limit ? 'Add' : 'Swap'} · ×${available}</span>
      </button>`).join('') || '<p>No troops in reserve.</p>';

    const id = selectedTroopId();
    const info = ALL_TROOP_INFO[id];
    const kit = RECRUIT_KIT[id] ?? id;
    const switcherHtml = [
      ...party.map((troopId, i) => {
        const troopInfo = ALL_TROOP_INFO[troopId];
        const isCurrent = !selectedRosterKit && i === selected;
        return `<button type="button" class="troops-switch-btn${isCurrent ? ' active' : ''}" data-switch-idx="${i}" aria-pressed="${isCurrent}">
          <span>${troopInfo.name}</span><small>${i === 0 ? 'Leader' : `#${i}`}</small>
        </button>`;
      }),
      ...(selectedRosterKit
        ? [`<button type="button" class="troops-switch-btn active" data-switch-kit="${selectedRosterKit}" aria-pressed="true">
            <span>${ALL_TROOP_INFO[selectedRosterKit]?.name ?? selectedRosterKit}</span><small>Reserve</small>
          </button>`]
        : []),
    ].join('');
    get('troops-switcher-stats').innerHTML = switcherHtml;

    const troop = ROSTER.find((entry) => entry.id === kit)!;
    const prog = getTroopProgress(p, kit);
    const draft = renderAttributes(kit, prog);
    const base = deriveStats(troop, draft.attributes, p.equipped[kit], p.customEquipStats, p.itemTemper, p, prog.level);
    const stats = kit === id ? base : recruitStats(id, base);
    const number = (n: number) => Number(n.toFixed(2));

    // ---- Stats Tab ----
    get('troops-stat-points-pill').textContent = `${draft.remaining} Stat Point${draft.remaining === 1 ? '' : 's'}`;
    get('troops-stats-sprite').innerHTML = walkPreview(id);
    get('troops-selected').textContent = `${info.name} · ${info.role}`;
    const neededXp = xpToNext(prog.level);
    const xpPct = Math.min(100, Math.round((prog.xp / Math.max(1, neededXp)) * 100));
    get('troops-level-row').innerHTML = `<strong>Level ${prog.level}</strong><span>${prog.xp} / ${neededXp} XP</span>`;
    get<HTMLElement>('troops-xp-fill').style.width = `${xpPct}%`;
    get('troops-attr-hint').textContent = `${draft.remaining} available to spend`;

    const statGroups: Array<{ title: string; rows: Array<[string, string | number]> }> = [
      {
        title: 'Offense',
        rows: [
          ['Damage', stats.damage],
          ['Magic Attack', stats.magicAttack],
          ['Crit Chance', `${number(Math.min(100, stats.critChancePct))}%`],
          ['Crit Damage', `${number(stats.critDamagePct)}%`],
          ['Attack Range', `${number(stats.range)} tiles`],
        ],
      },
      {
        title: 'Defense',
        rows: [
          ['Max HP', stats.maxHp],
          ['Max MP', stats.maxMp ?? 0],
          ['DEF', stats.def ?? 0],
          ['MDEF', stats.mdef ?? 0],
        ],
      },
      {
        title: 'Utility & Speed',
        rows: [
          ['Attack Speed', `${stats.attackSpeedPct >= 0 ? '+' : ''}${number(stats.attackSpeedPct)}%`],
          ['Cast Speed', `+${number(stats.castSpeedPct)}%`],
          ['Move Speed', `${number(stats.moveSpeed)} tiles/s`],
          ['Attack Cycle', `${(troopCycleMs(troop, stats) / 1000).toFixed(2)} s`],
        ],
      },
    ];
    get('troops-stats-groups').innerHTML = statGroups.map((g) => `
      <section class="troops-stat-group">
        <h4>${g.title}</h4>
        <dl>${g.rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
      </section>`).join('');

    // ---- Skills Tab ----
    get('troops-skill-char-title').textContent = info.name;
    get('troops-skill-char-role').textContent = selectedRosterKit
      ? 'Reserve'
      : selected === 0
        ? 'Leader'
        : `#${selected}`;
    const skillList = skillRosterIds(p);
    get<HTMLButtonElement>('troops-skill-prev').disabled = skillList.length <= 1;
    get<HTMLButtonElement>('troops-skill-next').disabled = skillList.length <= 1;

    get('troops-skill-points-pill').textContent = `${prog.unspentSkillPoints} Skill Point${prog.unspentSkillPoints === 1 ? '' : 's'}`;
    const activeSlots = getActiveSkillSlots(p, kit);
    const treeNodes = buildTroopSkillTree(id);
    if (!selectedSkillNodeId || !treeNodes.some((n) => n.id === selectedSkillNodeId)) {
      selectedSkillNodeId = treeNodes[0]?.id ?? null;
    }
    const respecBtn = get<HTMLButtonElement>('troops-skills-respec');
    const hasAllocatedSkills = treeNodes.some(
      (n) => n.skillId && !isInnateSkill(SKILL_BY_ID[n.skillId]!) && skillLevel(p, n.skillId) > 0,
    );
    respecBtn.disabled = !hasAllocatedSkills || p.marks < SKILL_RESPEC_COST;

    const selectedNode = treeNodes.find((n) => n.id === selectedSkillNodeId) ?? treeNodes[0];
    const previewTitle = get('troops-skill-preview-title');
    const previewDetails = get('troops-skill-preview-details');
    const skillId = selectedNode?.skillId;
    if (!skillId) {
      previewTitle.innerHTML = `<h3>${selectedNode?.placeholderLabel ?? 'No skills available'}</h3>`;
      previewDetails.innerHTML = selectedNode?.isPlaceholder ? '<p class="skill-preview-desc">Reserved for a future ability.</p>' : '';
    } else {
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
        const equipBtnHtml = preview.kind === 'active' && !isRetreat && lv >= 1
          ? `<button type="button" class="skill-equip-btn${isEquipped ? ' is-equipped' : ''}" data-equip-skill="${skillId}">${isEquipped ? `Slot ${slotIndex + 1} · Remove` : 'Equip Hotkey'}</button>`
          : '';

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
            <img class="skill-preview-icon" src="${iconUrl}" width="40" height="40" alt="">
            <h3>${preview.name}</h3>
            <div class="skill-preview-badge-col">
              <span class="skill-kind-tag">${preview.ultimate ? 'Ultimate' : isRetreat ? 'Retreat' : preview.kind}</span>
              <span class="skill-lv-tag">${levelLabel}</span>
              ${equipBtnHtml}
            </div>`;
        previewDetails.innerHTML = `
            ${hasSkillDemo(skillId) ? '' : '<p class="skill-preview-availability">Animation pending</p>'}
            <p class="skill-preview-desc">${preview.description}${totalBonusHtml}${nextDeltaHtml}</p>
            <dl class="skill-preview-specs">
              <div><dt>Type</dt><dd><span class="skill-type-pill is-${preview.typeLabel.toLowerCase()}">${preview.typeLabel}</span></dd></div>
              ${statusHtml ? `<div><dt>Status Effect</dt><dd>${statusHtml}</dd></div>` : ''}
              ${damageHtml ? `<div><dt>Damage</dt><dd>${damageHtml}</dd></div>` : ''}
              ${preview.ultimate?.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('') ?? ''}
              ${preview.element ? `<div><dt>Element</dt><dd>${elementPillHtml(preview.element, preview.elementLabel!, preview.endowedElement)}</dd></div>` : ''}
              <div><dt>Range</dt><dd>${preview.range}</dd></div>
              <div><dt>Spread</dt><dd>${preview.aoe}</dd></div>
              <div><dt>Critical</dt><dd>${preview.critical}</dd></div>
              <div><dt>Cooldown</dt><dd>${preview.cooldown}</dd></div>
              <div><dt>MP Cost</dt><dd>${preview.mpCost}</dd></div>
              ${preview.duration ? `<div><dt>Duration</dt><dd>${preview.duration}</dd></div>` : ''}
            </dl>
            ${preview.formula.length ? `<details class="skill-formula"${formulaOpen ? ' open' : ''}>
              <summary>How it scales</summary>
              <dl>${preview.formula.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
            </details>` : ''}`;
        previewDetails.querySelector<HTMLDetailsElement>('.skill-formula')?.addEventListener('toggle', (event) => {
          formulaOpen = (event.currentTarget as HTMLDetailsElement).open;
        });
      }
    }

    // Render Node-Based Skill Tree with SVG connectors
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
      const skillId = node.skillId!;
      const def = SKILL_BY_ID[skillId]!;
      const lv = skillLevel(p, skillId);
      const isInnate = isInnateSkill(def);
      const parentSkillId = getParentSkillId(treeNodes, skillId);
      const childSkillIds = getChildSkillIds(treeNodes, skillId);
      const parentUnlocked = skillPrereqMet(p, skillId) && (!parentSkillId || skillLevel(p, parentSkillId) >= 1);
      const canPlus = !isInnate && parentUnlocked && lv < def.maxLevel && prog.unspentSkillPoints >= 1;
      const hasActiveChild = childSkillIds.some((cid) => skillLevel(p, cid) >= 1);
      const holdsChildPrereq = childSkillIds.some(
        (cid) => SKILL_BY_ID[cid]?.prereq?.skillId === skillId && skillLevel(p, cid) >= 1 && lv <= (SKILL_BY_ID[cid]?.prereq?.level ?? 1),
      );
      const canMinus = !isInnate && lv > 0 && !(lv === 1 && hasActiveChild) && !holdsChildPrereq;
      const stateClass = isInnate || lv > 0 ? 'is-unlocked' : parentUnlocked ? 'is-available' : 'is-locked';
      const lockedLabel = def.prereq ? `Req Lv ${def.prereq.level}` : 'Locked';
      const controls = isSelected && !isInnate
        ? `<div class="skill-node-controls">
            <button type="button" class="skill-node-adj" data-skill-minus="${skillId}" ${canMinus ? '' : 'disabled'} aria-label="Decrease ${def.name}">−</button>
            <button type="button" class="skill-node-adj" data-skill-plus="${skillId}" ${canPlus ? '' : 'disabled'} aria-label="Increase ${def.name}">+</button>
          </div>`
        : '';
      const slotIdx = activeSlots.indexOf(skillId);
      const hotkeyBadge = slotIdx !== -1
        ? `<span class="skill-node-hotkey" title="Equipped in Hotkey ${slotIdx + 1}">${slotIdx + 1}</span>`
        : '';
      return `<div class="skill-node ${stateClass}${isSelected ? ' is-selected' : ''}${slotIdx !== -1 ? ' is-equipped' : ''}" style="${style}">
        ${hotkeyBadge}
        <button type="button" class="skill-node-btn" data-select-node="${node.id}" aria-pressed="${isSelected}">
          <img src="${SKILL_ICONS[skillId] ?? GRAVE_MARK_URL}" width="32" height="32" alt="">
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

    // Render Active Skill Hotkey slots (3 per character)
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
        return `<div class="hotkey-slot is-filled${isTargeted ? ' is-targeted' : ''}">
          <button type="button" class="hotkey-slot-btn" data-hotkey-slot="${idx}" aria-pressed="${isTargeted}" title="${def.name} · Click to change skill in Slot ${idx + 1}">
            <span class="hotkey-num">${idx + 1}</span>
            <img src="${iconUrl}" width="28" height="28" alt="">
            <span class="hotkey-meta">
              <strong>${def.name}</strong>
              <small>Lv ${skillLevel(p, def.id)}</small>
            </span>
          </button>
          <button type="button" class="hotkey-clear" data-clear-slot="${idx}" aria-label="Remove ${def.name} from slot ${idx + 1}" title="Remove from slot ${idx + 1}">×</button>
        </div>`;
      }
      return `<div class="hotkey-slot is-empty${isTargeted ? ' is-targeted' : ''}">
        <button type="button" class="hotkey-slot-btn" data-hotkey-slot="${idx}" aria-pressed="${isTargeted}" title="Click to choose an unlocked active skill for Slot ${idx + 1}">
          <span class="hotkey-num">${idx + 1}</span>
          <span class="hotkey-empty-label">Empty Slot</span>
        </button>
      </div>`;
    }).join('');
    get('troops-hotkey-hint').textContent = 'Up to 3 active skills per character · Click a slot to assign';

    // Render Hotkey Picker Modal if open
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
              <strong>${s.name} ${tag}</strong>
              <small>Lv ${lv}/${s.maxLevel} · ${formatSkillCooldown(s)} · ${s.manaCost} MP</small>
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

  function syncPresetButtons(): void {
    const locked = isPartyLocked();
    dialog.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((button) => {
      const action = button.dataset.preset;
      button.disabled = (action !== 'save' && !presetSelect.value) || (action === 'load' && locked);
    });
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
    const detail = (event as CustomEvent<{ tab?: TroopsTab }>).detail;
    notice.textContent = '';
    patternStatus.textContent = '';
    if (detail?.tab) setActiveTab(detail.tab);
    render();
    if (!dialog.open) dialog.showModal();
    syncSkillDemo();
  });
  presetSelect.addEventListener('change', syncPresetButtons);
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
    const {
      tab, switchIdx, position, move, reserve, preset, box, template,
      selectNode, skillPlus, skillMinus,
      equipSkill, hotkeySlot, clearSlot, pickSkill, pickClear,
    } = button.dataset;
    if (button.id === 'troops-hotkey-picker-close') {
      pickerSlotIndex = null;
      render();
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
    if (button.id === 'troops-skills-respec') {
      const kit = selectedKitId();
      pickerSlotIndex = null;
      void change((p) => respecSkills(p, kit), () => {}, 'Skills reset. Skill Points refunded.');
      return;
    }
    if (button.id === 'troops-skill-prev' || button.id === 'troops-skill-next') {
      const p = store.state;
      const list = skillRosterIds(p);
      if (list.length > 1) {
        const curIdx = Math.max(0, list.indexOf(selectedTroopId()));
        const step = button.id === 'troops-skill-next' ? 1 : -1;
        const nextIdx = (curIdx + step + list.length) % list.length;
        const nextId = list[nextIdx];
        if (nextIdx < p.activeParty.length) {
          selected = nextIdx;
          selectedRosterKit = null;
        } else {
          selectedRosterKit = nextId;
        }
        selectedSkillNodeId = null;
        pickerSlotIndex = null;
        treePanX = 0;
        treePanY = 0;
        render(true);
      }
      return;
    }
    if (tab !== undefined) {
      pickerSlotIndex = null;
      setActiveTab(tab as TroopsTab);
    } else if (switchIdx !== undefined) {
      selected = Number(switchIdx);
      selectedRosterKit = null;
      selectedSkillNodeId = null;
      pickerSlotIndex = null;
      treePanX = 0;
      treePanY = 0;
      render();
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
    } else if (move) {
      if (isPartyLocked()) return;
      const to = move === 'leader' ? 0 : move === 'earlier' ? selected - 1 : move === 'later' ? selected + 1 : null;
      editParty(selected, to);
    } else if (reserve) {
      if (isPartyLocked()) return;
      const index = selected;
      const shown = store.state.activeParty.join(',');
      void change((p) => {
        if (p.activeParty.join(',') !== shown) return { ok: false, reason: 'The party changed. Try again.' };
        if (p.activeParty.length < activePartyLimit(p)) return addTroopToParty(p, reserve);
        return setFormation(p, p.activeParty.map((id, i) => i === index ? reserve : id));
      }, () => {}, 'Formation saved.');
    } else if (preset === 'save' || preset === 'load' || preset === 'update' || preset === 'rename' || preset === 'delete') {
      if (preset === 'load' && isPartyLocked()) return;
      const chosen = presetSelect.value;
      const name = presetName.value;
      void change((p) => editFormationPreset(p, preset, chosen, name), () => {
        if (preset === 'save' || preset === 'rename') {
          nextPreset = name.trim();
          presetName.value = '';
        }
        if (preset === 'load') selected = 0;
      }, preset === 'load' ? 'Formation loaded.' : preset === 'delete' ? 'Preset deleted.' : 'Preset saved.');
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
