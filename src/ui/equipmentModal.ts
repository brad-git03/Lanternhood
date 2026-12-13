import { lanternSheet } from '../game/assets';
import { isLanternClass } from '../sim/class/lanternhood';
// Troop Equipment modal: character-in-the-middle paper-doll with icon-only slots,
// floating hover tooltip, icon bag grid, and live custom stat editor.
import {
  ARCHER_BOW_IDLE_URL, aegisSageSheet,
  BARD_HAND_GEAR_SHEETS,
  BRAWLER_BRACER_SHEETS,
  COPPER_SWORD,
  CRUSADER_MACE_SHEETS,
  CRUSADER_SHIELD_SHEETS,
  GUNNER_CARBINE_SHEETS,
  MERCHANT_HAND_GEAR_SHEETS,
  NINJA_HAND_GEAR_SHEETS,
  REAPER_SCYTHE_SHEETS,
  DRAGOON_HALBERD_SHEETS, FENCER_HAND_GEAR_SHEETS, ALCHEMIST_FLASK_SHEETS, SAMURAI_MAIN_KATANA_SHEETS, SAMURAI_OFF_KATANA_SHEETS,
  ROGUE_HAND_GEAR_SHEETS,
  SWORD_URL,
  TROOP_IDLE_SPRITES,
  troopIdleSprite,
  WAND_URLS,
  WANDS,
  WARDEN_GRIPS,
  getItemIconUrl,
  type WeaponDef,
} from '../game/assets';
import { getWeaponVisual } from '../game/weaponAssets';
import { drawAltarPortrait } from '../game/summonRite';
import { GACHA_BANNERS, GACHA_CLASS_BY_ID, skinsForClass } from '../sim/gacha';
import { CASTER_KITS, SAMURAI_CLIP_META } from '../sim/class';
import { frameAt } from '../sim/clips';
import type { Grip } from '../sim/animation';
import type { ProgressionStore } from '../game/save';
import {
  EQUIP_SLOT_LABELS,
  EQUIP_SLOTS,
  EQUIP_STAT_KEYS,
  EQUIP_STAT_LABELS,
  EQUIPMENT,
  canTroopEquip,
  effectiveItemStats,
  formatEquipStats,
  getEquipmentDef,
  isAmmoSlotSupported,
  slotToEquipKind,
  type EquipKind,
  type EquipSlot,
  type EquipStatKey,
  type EquipStats,
  type EquipmentDef,
} from '../sim/equipment';
import {
  availableEquipCount,
  clearUnseenEquipUpgrades,
  equipItem,
  equipSkin,
  getTroopProgress,
  resetCustomEquipStats,
  setCustomEquipStats,
  unequipItem,
  type Progression,
} from '../sim/progression';
import { summarizeUnseenEquipUpgrades, type UnseenUpgradeSummary } from '../sim/equipUpgrade';
import { deriveStats, ROSTER, type TroopDef } from '../sim/troops';
import { isAdminMode, isDevToolsEnabled, onAdminModeChange, setAdminMode } from './admin';
import { elementPillHtml } from './elementPill';

// The shared canvas leaves room for long weapons while keeping sprite pixels the same size.
const EQUIPMENT_PREVIEW = { size: 288, scale: 3, groundY: 240 };

const KIND_ICONS: Record<EquipKind, string> = {
  helm: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13a7 7 0 0 1 14 0v4H5v-4Z"/><path d="M9 17v-3h6v3"/><path d="M12 6v4"/></svg>`,
  armor: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4l4 2 4-2 4 3-2 4v9H6v-9L4 7l4-3Z"/><path d="M12 6v14"/></svg>`,
  weapon: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4.5 19.5 4.5 19.5 9.5 10 19l-5-5 9.5-9.5Z"/><path d="M5 19l3-3"/><path d="M7 13l4 4"/></svg>`,
  ammo: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 19 5"/><path d="M14 5h5v5"/><path d="M4 15l3 1 1 3"/><path d="M9 11l4 4"/></svg>`,
  boots: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h6v8l5 2v5H6V4Z"/><path d="M6 16h12"/></svg>`,
  accessory: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="14" r="5.5"/><path d="M9 8.5 12 4l3 4.5"/></svg>`,
};

const ITEM_COLORS: Record<EquipKind, string> = {
  helm: '#9fb4d8',
  armor: '#c69a6b',
  weapon: '#efc883',
  ammo: '#8fd4a4',
  boots: '#b7afac',
  accessory: '#e88b9c',
};

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Stats where a smaller number is the better one. */
const LOWER_IS_BETTER: ReadonlySet<EquipStatKey> = new Set(['recoveryMs']);

interface StatCompareRow {
  key: EquipStatKey;
  label: string;
  suffix: string;
  value: number;
  diff: number;
  /** 1 = this item is better on this stat, -1 = worse, 0 = equal. */
  better: number;
}

function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

function fmtSigned(n: number): string {
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtNum(Math.abs(n))}`;
}

/** Compare one item's stats against another's, key by key (union of both). */
function compareStats(stats: EquipStats, other: EquipStats): StatCompareRow[] {
  const rows: StatCompareRow[] = [];
  for (const key of EQUIP_STAT_KEYS) {
    const value = stats[key] ?? 0;
    const otherVal = other[key] ?? 0;
    if (value === 0 && otherVal === 0) continue;
    const diff = Number((value - otherVal).toFixed(2));
    const sign = Math.sign(diff);
    rows.push({
      key,
      label: EQUIP_STAT_LABELS[key].name,
      suffix: EQUIP_STAT_LABELS[key].suffix ?? '',
      value,
      diff,
      better: LOWER_IS_BETTER.has(key) ? -sign : sign,
    });
  }
  return rows;
}

function compareVerdict(rows: readonly StatCompareRow[]): { cls: 'up' | 'down' | 'mixed' | 'same'; label: string; icon: string } {
  const ups = rows.some((r) => r.better > 0);
  const downs = rows.some((r) => r.better < 0);
  if (ups && !downs) return { cls: 'up', label: 'Upgrade', icon: '▲' };
  if (downs && !ups) return { cls: 'down', label: 'Downgrade', icon: '▼' };
  if (ups && downs) return { cls: 'mixed', label: 'Trade-off', icon: '◆' };
  return { cls: 'same', label: 'Same stats', icon: '' };
}

export interface EquipmentPaneOptions {
  getSelectedTroopId: () => string;
  onSelectTroop: (troopId: string) => void;
  onChanged?: () => void;
}

export interface EquipmentPaneHandle {
  render(): void;
  activate(): void;
  deactivate(): void;
}

export function mountEquipmentPane(
  container: HTMLElement,
  store: ProgressionStore,
  options: EquipmentPaneOptions,
): EquipmentPaneHandle {
  container.innerHTML = `
    <div class="equip-pane-sheet">
      <header class="equip-hero-head">
        <button id="equip-prev-troop" class="equip-nav-btn" type="button" aria-label="Previous character" title="Previous character (←)">&laquo;</button>
        <div class="equip-hero-title">
          <h3 id="equip-hero-name" class="equip-hero-name" aria-live="polite"></h3>
          <div id="equip-hero-meta" class="equip-hero-meta"></div>
        </div>
        <button id="equip-next-troop" class="equip-nav-btn" type="button" aria-label="Next character" title="Next character (→)">&raquo;</button>
      </header>
      <section class="equip-paperdoll-pane" aria-label="Equipped gear">
        <div id="equip-paperdoll" class="equip-paperdoll"></div>
      </section>
      <aside class="equip-side">
        <section class="equip-stats-pane" aria-label="Character stats">
          <div class="equip-section-title">Character Stats</div>
          <div id="equip-live-stats" class="equip-live-stats"></div>
          <div id="equip-slot-summary" class="equip-slot-summary"></div>
        </section>
        <section id="equip-custom-box" class="equip-custom-box" aria-label="Custom stats (admin)" hidden></section>
      </aside>
      <section class="equip-bag-pane" aria-label="Gear inventory">
        <div class="equip-bag-head">
          <strong id="equip-bag-title" class="equip-section-title">WEAPON BAG</strong>
          <div id="equip-bag-slots" class="equip-bag-slots" role="tablist" aria-label="Gear slot or skins"></div>
          <div class="equip-bag-actions">
            <label id="equip-all-weapons-wrap" class="equip-all-weapons" style="display:none;">
              <input id="equip-all-weapons-chk" type="checkbox">
              <span>All classes</span>
            </label>
            <button id="equip-unequip-btn" class="equip-mini-btn" type="button" hidden>Unequip</button>
            <button id="equip-admin-toggle" class="equip-mini-btn equip-admin-btn" type="button" aria-pressed="false" title="Admin mode: unlock all weapons for any character and edit custom stats">Admin: Off</button>
          </div>
        </div>
        <div class="equip-bag-views">
          <button id="equip-skins-tab" type="button" class="equip-bag-slot skins" aria-pressed="false">Skins</button>
          <span id="equip-skins-note" class="equip-skins-note"></span>
        </div>
        <div id="equip-bag-grid" class="equip-bag-grid" role="list"></div>
        <div class="equip-bag-legend" id="equip-bag-legend" aria-hidden="true">
          <span><i class="up">▲</i> Better than equipped</span>
          <span><i class="down">▼</i> Worse than equipped</span>
          <span><i class="mixed">◆</i> Trade-off</span>
        </div>
      </section>
      <div id="equip-tooltip" class="equip-tooltip" role="tooltip" hidden></div>
    </div>
  `;

  const sheetEl = container.querySelector<HTMLElement>('.equip-pane-sheet')!;
  const adminToggleBtn = container.querySelector<HTMLButtonElement>('#equip-admin-toggle')!;
  const prevBtn = container.querySelector<HTMLButtonElement>('#equip-prev-troop')!;
  const nextBtn = container.querySelector<HTMLButtonElement>('#equip-next-troop')!;
  const heroNameEl = container.querySelector<HTMLElement>('#equip-hero-name')!;
  const heroMetaEl = container.querySelector<HTMLElement>('#equip-hero-meta')!;
  const paperdollEl = container.querySelector<HTMLElement>('#equip-paperdoll')!;
  const liveStatsEl = container.querySelector<HTMLElement>('#equip-live-stats')!;
  const slotSummaryEl = container.querySelector<HTMLElement>('#equip-slot-summary')!;
  const bagSlotsEl = container.querySelector<HTMLElement>('#equip-bag-slots')!;
  const bagTitleEl = container.querySelector<HTMLElement>('#equip-bag-title')!;
  const allWeaponsWrap = container.querySelector<HTMLLabelElement>('#equip-all-weapons-wrap')!;
  const allWeaponsChk = container.querySelector<HTMLInputElement>('#equip-all-weapons-chk')!;
  const unequipBtn = container.querySelector<HTMLButtonElement>('#equip-unequip-btn')!;
  const bagGridEl = container.querySelector<HTMLElement>('#equip-bag-grid')!;
  const customBoxEl = container.querySelector<HTMLElement>('#equip-custom-box')!;
  const tooltipEl = container.querySelector<HTMLElement>('#equip-tooltip')!;
  const bagLegendEl = container.querySelector<HTMLElement>('#equip-bag-legend')!;
  const skinsTabBtn = container.querySelector<HTMLButtonElement>('#equip-skins-tab')!;
  const skinsNoteEl = container.querySelector<HTMLElement>('#equip-skins-note')!;

  let selectedSlot: EquipSlot = 'weapon';
  /** The bag shows gear for the selected slot, or the troop's skins. */
  let bagView: 'gear' | 'skins' = 'gear';
  let inspectedItemId: string | null = null;
  let showAllClassWeapons = false;
  let spriteAnimRaf = 0;
  let active = false;

  function stopSpriteAnim(): void {
    if (spriteAnimRaf) {
      cancelAnimationFrame(spriteAnimRaf);
      spriteAnimRaf = 0;
    }
  }

  function selectedTroop(): TroopDef {
    const id = options.getSelectedTroopId();
    return ROSTER.find((t) => t.id === id) ?? ROSTER[0];
  }

  function showTooltip(
    item: EquipmentDef,
    anchor: HTMLElement,
    extraNote?: string,
    compare?: { equipped: EquipmentDef | null },
  ): void {
    const p = store.state;
    const stats = effectiveItemStats(item, p.customEquipStats);
    const hasCustom = Boolean(p.customEquipStats[item.id]);
    const roleHint = item.allowedTroops
      ? item.allowedTroops.join(', ')
      : item.allowedRoles
        ? item.allowedRoles.join(', ')
        : 'All troops';

    let statsHtml: string;
    let verdictHtml = '';
    if (compare) {
      const other = compare.equipped ? effectiveItemStats(compare.equipped, p.customEquipStats) : {};
      const rows = compareStats(stats, other);
      const verdict = compareVerdict(rows);
      statsHtml = rows.length === 0
        ? '<div class="equip-tt-row">No stat bonuses</div>'
        : rows.map((r) => {
            const cls = r.better === 0 ? 'same' : r.better > 0 ? 'up' : 'down';
            const diff = r.better === 0
              ? ''
              : `<em class="${cls}">${r.better > 0 ? '▲' : '▼'} ${fmtSigned(r.diff)}${r.suffix}</em>`;
            return `<div class="equip-tt-row ${cls}"><span>${esc(r.label)}</span><b>${fmtSigned(r.value)}${r.suffix}</b>${diff}</div>`;
          }).join('');
      const vsName = compare.equipped ? compare.equipped.name : 'empty slot';
      verdictHtml = `<div class="equip-tt-verdict ${verdict.cls}">${verdict.label}<small>vs ${esc(vsName)}</small></div>`;
    } else {
      const rows = compareStats(stats, stats);
      statsHtml = rows.length === 0
        ? '<div class="equip-tt-row">No stat bonuses</div>'
        : rows.map((r) => `<div class="equip-tt-row"><span>${esc(r.label)}</span><b>${fmtSigned(r.value)}${r.suffix}</b></div>`).join('');
    }

    tooltipEl.innerHTML = `
      <div class="equip-tt-head">
        <strong class="equip-tt-name">${esc(item.name)}${hasCustom ? ' <span class="equip-tt-custom">Custom</span>' : ''}</strong>
        <span class="equip-tt-kind">${esc(item.kind.toUpperCase())} · ${esc(roleHint)}</span>
      </div>
      ${verdictHtml}
      <div class="equip-tt-stats">${statsHtml}</div>
      ${item.element ? `<div class="equip-tt-row equip-tt-element"><span>${item.kind === 'armor' ? 'Armor element' : 'Endow element'}</span><b>${elementPillHtml(item.element)}</b></div>` : ''}
      <p class="equip-tt-desc">${esc(item.description)}</p>
      ${extraNote ? `<div class="equip-tt-note">${esc(extraNote)}</div>` : ''}
    `;
    tooltipEl.hidden = false;

    const sheetRect = sheetEl.getBoundingClientRect();
    const rect = anchor.getBoundingClientRect();
    const ttRect = tooltipEl.getBoundingClientRect();
    let left = rect.right - sheetRect.left + 8;
    if (left + ttRect.width > sheetRect.width - 8) {
      left = Math.max(8, rect.left - sheetRect.left - ttRect.width - 8);
    }
    let top = rect.top - sheetRect.top;
    if (top + ttRect.height > sheetRect.height - 8) {
      top = Math.max(8, sheetRect.height - ttRect.height - 8);
    }
    tooltipEl.style.left = `${Math.round(left)}px`;
    tooltipEl.style.top = `${Math.round(top)}px`;
  }

  function hideTooltip(): void {
    tooltipEl.hidden = true;
  }

  function slotsFor(troopId: string): EquipSlot[] {
    return EQUIP_SLOTS.filter((s) => s !== 'ammo' || isAmmoSlotSupported(troopId));
  }

  function renderHeader(p: Progression, troop: TroopDef, unseen: UnseenUpgradeSummary): void {
    const idx = Math.max(0, ROSTER.findIndex((t) => t.id === troop.id));
    const eq = p.equipped[troop.id] ?? {};
    const slots = slotsFor(troop.id);
    const count = slots.filter((s) => eq[s]).length;
    const prog = getTroopProgress(p, troop.id);
    const roleLabel = `${troop.role[0].toUpperCase()}${troop.role.slice(1)}`;
    const hasHere = unseen.troopIds.has(troop.id);
    const hasOther = [...unseen.troopIds].some((id) => id !== troop.id);
    heroNameEl.innerHTML = `${esc(troop.name)}${hasHere ? '<span class="equip-upgrade-dot inline" title="New stronger equipment"></span>' : ''}`;
    nextBtn.classList.toggle('has-upgrade-dot', hasOther);
    heroMetaEl.innerHTML = `
      <span class="equip-role-chip role-${esc(troop.role)}">${esc(roleLabel)}</span>
      <span>Lv ${prog.level}</span>
      <span>${count} / ${slots.length} equipped</span>
      <span class="equip-hero-index">${idx + 1} / ${ROSTER.length}</span>
    `;
  }

  const viewedUpgradeIds = new Set<string>();
  function flushViewedUpgrades(): void {
    if (viewedUpgradeIds.size === 0) return;
    const ids = [...viewedUpgradeIds];
    viewedUpgradeIds.clear();
    void store.commit((cur) => clearUnseenEquipUpgrades(cur, ids));
  }

  function cycleTroop(step: number): void {
    flushViewedUpgrades();
    const cur = selectedTroop();
    const idx = Math.max(0, ROSTER.findIndex((t) => t.id === cur.id));
    const next = ROSTER[(idx + step + ROSTER.length) % ROSTER.length];
    options.onSelectTroop(next.id);
    if (selectedSlot === 'ammo' && !isAmmoSlotSupported(next.id)) {
      selectedSlot = 'weapon';
    }
    inspectedItemId = store.state.equipped[next.id]?.[selectedSlot] ?? null;
    hideTooltip();
    render();
  }

  function selectSlot(troop: TroopDef, slot: EquipSlot): void {
    if (slot !== selectedSlot) flushViewedUpgrades();
    selectedSlot = slot;
    bagView = 'gear';
    inspectedItemId = store.state.equipped[troop.id]?.[slot] ?? null;
    hideTooltip();
    render();
  }

  function renderSlotButton(
    p: Progression,
    troop: TroopDef,
    slot: EquipSlot,
    side: 'left' | 'right' | 'top',
    unseen: UnseenUpgradeSummary,
  ): string {
    const ammoLocked = slot === 'ammo' && !isAmmoSlotSupported(troop.id);
    const itemId = p.equipped[troop.id]?.[slot];
    const item = itemId ? getEquipmentDef(itemId) : undefined;
    const kind = slotToEquipKind(slot);
    const active = selectedSlot === slot;
    const color = item ? ITEM_COLORS[item.kind] : 'currentColor';
    const customDot = item && p.customEquipStats[item.id] ? '<span class="equip-custom-dot" title="Custom stats"></span>' : '';
    const upgradeDot = unseen.slotsByTroop.get(troop.id)?.has(slot)
      ? '<span class="equip-upgrade-dot" title="New stronger equipment"></span>'
      : '';
    const iconUrl = item ? getItemIconUrl(item.id) : undefined;
    const iconHtml = iconUrl
      ? `<img class="equip-item-icon" src="${iconUrl}" alt="" width="48" height="48">`
      : KIND_ICONS[kind];
    const slotLabel = ammoLocked ? 'Ranged' : EQUIP_SLOT_LABELS[slot];
    const itemLabel = ammoLocked ? 'Archer & Gunner only' : item ? item.name : 'Empty';
    const statLine = item ? formatEquipStats(effectiveItemStats(item, p.customEquipStats)) : '';

    return `<button type="button"
      class="equip-slot side-${side}${active ? ' active' : ''}${item ? ' filled' : ''}${ammoLocked ? ' locked' : ''}"
      data-equip-slot="${slot}"
      ${ammoLocked ? 'disabled title="Ammunition is for Archer and Gunner only"' : ''}
      aria-label="${esc(EQUIP_SLOT_LABELS[slot])}${item ? `: ${esc(item.name)}` : ' (Empty)'}">
      <span class="equip-slot-icon" style="color:${color}">${iconHtml}${customDot}${upgradeDot}</span>
      <span class="equip-slot-text">
        <span class="equip-slot-tag">${esc(slotLabel)}</span>
        <span class="equip-slot-item${item ? '' : ' empty'}">${esc(itemLabel)}</span>
        ${statLine && side !== 'top' ? `<span class="equip-slot-stats">${esc(statLine)}</span>` : ''}
      </span>
    </button>`;
  }

  function drawTroopSprite(canvas: HTMLCanvasElement, troopId: string, equippedWeaponId?: string): void {
    stopSpriteAnim();
    const spec = troopIdleSprite(troopId);
    const ctx = canvas.getContext('2d');
    if (!spec || !ctx) return;

    const customVisual = getWeaponVisual(equippedWeaponId);
    let mainOvUrl: string | undefined;
    let offOvUrl: string | undefined;
    let gripWeapon: { url: string; def: WeaponDef; grips: readonly Grip[] } | null = null;

    if (customVisual && customVisual.troopId === troopId && customVisual.overlays.idle) {
      mainOvUrl = customVisual.overlays.idle.mainUrl;
      offOvUrl = customVisual.overlays.idle.offhandUrl;
    } else if (troopId === 'bard') mainOvUrl = BARD_HAND_GEAR_SHEETS.idle;
    else if (troopId === 'merchant') mainOvUrl = MERCHANT_HAND_GEAR_SHEETS.idle;
    else if (troopId === 'rogue') mainOvUrl = ROGUE_HAND_GEAR_SHEETS.idle;
    else if (troopId === 'ninja') mainOvUrl = NINJA_HAND_GEAR_SHEETS.idle;
    else if (troopId === 'brawler') mainOvUrl = BRAWLER_BRACER_SHEETS.idle;
    else if (troopId === 'crusader') {
      mainOvUrl = CRUSADER_MACE_SHEETS.idle;
      offOvUrl = CRUSADER_SHIELD_SHEETS.idle;
    } else if (troopId === 'gunner') mainOvUrl = GUNNER_CARBINE_SHEETS.idle;
    else if (troopId === 'reaper') mainOvUrl = REAPER_SCYTHE_SHEETS.idle;
    else if (troopId === 'dragoon') mainOvUrl = DRAGOON_HALBERD_SHEETS.idle;
    else if (isLanternClass(troopId)) mainOvUrl = lanternSheet(troopId, 'equipment', 'idle');
    else if (troopId === 'fencer') mainOvUrl = FENCER_HAND_GEAR_SHEETS.idle;
    else if (troopId === 'aegis-sage') mainOvUrl = aegisSageSheet('grimoire', 'idle');
    else if (troopId === 'alchemist') mainOvUrl = ALCHEMIST_FLASK_SHEETS.idle;
    else if (troopId === 'samurai') {
      mainOvUrl = SAMURAI_MAIN_KATANA_SHEETS.idle;
      offOvUrl = SAMURAI_OFF_KATANA_SHEETS.idle;
    }
    else if (troopId === 'archer') mainOvUrl = ARCHER_BOW_IDLE_URL;
    else if (troopId === 'warden') {
      gripWeapon = { url: SWORD_URL, def: COPPER_SWORD, grips: WARDEN_GRIPS.se.idle };
    } else if (troopId === 'wizard') {
      gripWeapon = { url: WAND_URLS.wizard, def: WANDS.wizard, grips: CASTER_KITS.wizard.grips.se.idle };
    } else if (troopId === 'priest') {
      gripWeapon = { url: WAND_URLS.priest, def: WANDS.priest, grips: CASTER_KITS.priest.grips.se.idle };
    }

    const loadImg = (url?: string): Promise<HTMLImageElement | null> =>
      url
        ? new Promise((resolve) => {
            const im = new Image();
            im.onload = () => resolve(im);
            im.onerror = () => resolve(null);
            im.src = url;
          })
        : Promise.resolve(null);

    void Promise.all([
      loadImg(spec.url),
      loadImg(spec.cuffUrl),
      loadImg(mainOvUrl),
      loadImg(offOvUrl),
      loadImg(gripWeapon?.url),
    ]).then(([bodyImg, cuffImg, mainOvImg, offOvImg, gripImg]) => {
      if (!bodyImg || !canvas.isConnected) return;
      const idleBody = (mainOvImg || offOvImg || gripImg) && cuffImg ? cuffImg : bodyImg;
      const { scale, groundY } = EQUIPMENT_PREVIEW;
      const dx = canvas.width / 2 - spec.groundAnchor.x * scale;
      const dy = groundY - spec.groundAnchor.y * scale;
      const startTime = performance.now();

      const drawSheetFrame = (img: HTMLImageElement, frameIdx: number, bobY: number) => {
        const imgFw = Math.floor(img.width / spec.cols);
        const imgFh = Math.floor(img.height / 4);
        ctx.drawImage(img, frameIdx * imgFw, 0, imgFw, imgFh, dx, dy + bobY, imgFw * scale, imgFh * scale);
      };

      const tick = (now: number) => {
        if (!canvas.isConnected) {
          spriteAnimRaf = 0;
          return;
        }
        const elapsed = now - startTime;
        const frameIdx = frameAt(spec.clip, elapsed);
        const bobY = spec.cols === 1 ? Math.round(Math.sin(elapsed / 380)) : 0;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = false;
        drawSheetFrame(idleBody, frameIdx, bobY);
        const overlays = troopId === 'samurai' && SAMURAI_CLIP_META.idle.sockets.se[frameIdx].drawOrder[0] === 'off'
          ? [offOvImg, mainOvImg] : [mainOvImg, offOvImg];
        for (const overlay of overlays) {
          if (overlay) drawSheetFrame(overlay, frameIdx, bobY);
        }
        const grip = gripWeapon?.grips[frameIdx];
        if (gripImg && gripWeapon && grip && grip.visible !== false) {
          const { def } = gripWeapon;
          const flip = grip.flipX === true;
          const px = flip ? def.width - def.pivot.x : def.pivot.x;
          ctx.save();
          ctx.translate(dx + grip.x * scale, dy + bobY + grip.y * scale);
          ctx.rotate((grip.angleDegrees * Math.PI) / 180);
          if (flip) ctx.scale(-1, 1);
          ctx.drawImage(
            gripImg,
            -px * scale,
            -def.pivot.y * scale,
            def.width * scale,
            def.height * scale,
          );
          ctx.restore();
        }
        spriteAnimRaf = requestAnimationFrame(tick);
      };

      spriteAnimRaf = requestAnimationFrame(tick);
    });
  }

  function renderPaperdoll(p: Progression, troop: TroopDef, unseen: UnseenUpgradeSummary): void {
    const hasSprite = Boolean(TROOP_IDLE_SPRITES[troop.id]);

    paperdollEl.innerHTML = `
      <div class="equip-pd-col left">
        ${renderSlotButton(p, troop, 'weapon', 'left', unseen)}
        ${renderSlotButton(p, troop, 'ammo', 'left', unseen)}
        ${renderSlotButton(p, troop, 'accessory1', 'left', unseen)}
      </div>
      <div class="equip-pd-center">
        ${renderSlotButton(p, troop, 'helm', 'top', unseen)}
        <div class="equip-pedestal">
          <span class="equip-pedestal-glow" aria-hidden="true"></span>
          <span class="equip-pedestal-floor" aria-hidden="true"></span>
          ${hasSprite
            ? `<canvas class="equip-sprite-canvas" width="${EQUIPMENT_PREVIEW.size}" height="${EQUIPMENT_PREVIEW.size}" aria-label="${esc(troop.name)}"></canvas>`
            : `<span class="equip-avatar-fallback">${esc(troop.name.slice(0, 2))}</span>`}
        </div>
      </div>
      <div class="equip-pd-col right">
        ${renderSlotButton(p, troop, 'armor', 'right', unseen)}
        ${renderSlotButton(p, troop, 'boots', 'right', unseen)}
        ${renderSlotButton(p, troop, 'accessory2', 'right', unseen)}
      </div>
    `;

    const spriteCanvas = paperdollEl.querySelector<HTMLCanvasElement>('.equip-sprite-canvas');
    if (spriteCanvas) drawTroopSprite(spriteCanvas, troop.id, p.equipped[troop.id]?.weapon);

    for (const btn of paperdollEl.querySelectorAll<HTMLButtonElement>('[data-equip-slot]')) {
      const slot = btn.dataset.equipSlot as EquipSlot;
      btn.addEventListener('click', () => selectSlot(troop, slot));
      const itemId = p.equipped[troop.id]?.[slot];
      const item = itemId ? getEquipmentDef(itemId) : undefined;
      if (item) {
        btn.addEventListener('mouseenter', () => showTooltip(item, btn, 'Click slot to change or edit'));
        btn.addEventListener('mouseleave', hideTooltip);
        btn.addEventListener('focus', () => showTooltip(item, btn, 'Click slot to change or edit'));
        btn.addEventListener('blur', hideTooltip);
      }
    }
  }

  function renderLiveStats(p: Progression, troop: TroopDef): void {
    const prog = getTroopProgress(p, troop.id);
    const base = deriveStats(troop, prog.attributes, undefined, undefined, undefined, undefined, prog.level);
    const withGear = deriveStats(troop, prog.attributes, p.equipped[troop.id], p.customEquipStats, p.itemTemper, p, prog.level);
    const delta = (val: number, baseVal: number, suffix = '') => {
      const d = Number((val - baseVal).toFixed(2));
      if (d === 0) return '';
      const sign = d > 0 ? '+' : '';
      return ` <em class="${d > 0 ? 'pos' : 'neg'}">(${sign}${d}${suffix})</em>`;
    };

    const row = (label: string, short: string, value: string, d: string) =>
      `<div class="equip-stat-row"><span class="equip-stat-label"><abbr title="${esc(label)}">${esc(short)}</abbr><small>${esc(label)}</small></span><b>${value}</b><span class="equip-stat-delta">${d}</span></div>`;
    const r1 = (n: number) => Number(n.toFixed(2));

    liveStatsEl.innerHTML = `
      <div class="equip-stats-grid">
        ${row('Max HP', 'HP', String(withGear.maxHp), delta(withGear.maxHp, base.maxHp))}
        ${row('Damage', 'DMG', String(r1(withGear.damage)), delta(withGear.damage, base.damage))}
        ${row('Magic Attack', 'MATK', String(r1(withGear.magicAttack)), delta(withGear.magicAttack, base.magicAttack))}
        ${row('Magic Defense', 'MDEF', String(withGear.mdef ?? 0), delta(withGear.mdef ?? 0, base.mdef ?? 0))}
        ${row('Defense', 'DEF', String(withGear.def ?? 0), delta(withGear.def ?? 0, base.def ?? 0))}
        ${row('Attack Speed', 'ASPD', `+${r1(withGear.attackSpeedPct)}%`, delta(withGear.attackSpeedPct, base.attackSpeedPct, '%'))}
        ${row('Cast Speed', 'CSPD', `+${r1(withGear.castSpeedPct)}%`, delta(withGear.castSpeedPct, base.castSpeedPct, '%'))}
        ${row('Crit Chance', 'CRIT', `${r1(withGear.critChancePct)}%`, delta(withGear.critChancePct, base.critChancePct, '%'))}
        ${row('Crit Damage', 'CDMG', `${r1(withGear.critDamagePct)}%`, delta(withGear.critDamagePct, base.critDamagePct, '%'))}
        ${row('Move Speed', 'SPD', String(r1(withGear.moveSpeed)), delta(withGear.moveSpeed, base.moveSpeed))}
        ${row('Attack Range', 'RNG', String(r1(withGear.range)), delta(withGear.range, base.range))}
      </div>
    `;

    const eq = p.equipped[troop.id] ?? {};
    const totals: EquipStats = {};
    for (const slot of slotsFor(troop.id)) {
      const item = eq[slot] ? getEquipmentDef(eq[slot]!) : undefined;
      if (!item) continue;
      const s = effectiveItemStats(item, p.customEquipStats);
      for (const key of EQUIP_STAT_KEYS) {
        if (s[key]) totals[key] = Number(((totals[key] ?? 0) + s[key]!).toFixed(2));
      }
    }
    slotSummaryEl.innerHTML = `
      <div class="equip-section-subtitle">Gear bonus total</div>
      <div class="equip-gear-total">${esc(formatEquipStats(totals))}</div>
    `;
  }

  function renderSkins(p: Progression, troop: TroopDef): void {
    bagTitleEl.textContent = 'Skins';
    allWeaponsWrap.style.display = 'none';
    unequipBtn.hidden = true;
    bagLegendEl.hidden = true;
    const skins = skinsForClass(troop.id);
    const worn = p.skins.equipped[troop.id] ?? null;
    if (!skins.length) {
      bagGridEl.innerHTML = `<p class="equip-empty-msg">No skins for ${esc(troop.name)} yet. Skins come from skin banners in the Lantern Rite.</p>`;
      return;
    }
    const cards = [{ id: null as string | null, name: `${troop.name}`, note: 'Original look', owned: true }, ...skins.map((s) => {
      const banner = GACHA_BANNERS.find((b) => b.kind === 'skin' && b.featured === s.id);
      const owned = p.skins.owned.includes(s.id);
      return { id: s.id as string | null, name: s.name, note: owned ? 'Legend Skin' : `Summon on ${banner?.title ?? 'a skin banner'}`, owned };
    })];
    bagGridEl.innerHTML = `<div class="equip-skin-grid">${cards.map((c) => {
      const on = c.id === worn;
      const action = on ? '<span class="equip-skin-state on">Wearing</span>'
        : c.owned ? `<button type="button" class="equip-mini-btn" data-skin-equip="${c.id ?? ''}">Wear</button>`
          : '<span class="equip-skin-state locked">Locked</span>';
      return `<div class="equip-skin-card${on ? ' worn' : ''}${c.owned ? '' : ' locked'}" role="listitem">
        <canvas width="128" height="84" data-skin-art="${c.id ?? ''}" aria-hidden="true"></canvas>
        <strong>${esc(c.name)}</strong>
        <small>${esc(c.note)}</small>
        ${action}
      </div>`;
    }).join('')}</div>`;
    for (const cv of bagGridEl.querySelectorAll<HTMLCanvasElement>('[data-skin-art]')) {
      const id = cv.dataset.skinArt;
      if (id) void drawAltarPortrait(cv, { kind: 'skin', id }, 76);
      else if (GACHA_CLASS_BY_ID[troop.id]) void drawAltarPortrait(cv, { kind: 'class', id: troop.id }, 76);
    }
    for (const btn of bagGridEl.querySelectorAll<HTMLButtonElement>('[data-skin-equip]')) {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.skinEquip || null;
        await store.commit((cur) => equipSkin(cur, troop.id, id));
        options.onChanged?.();
        render();
      });
    }
  }

  function renderBag(p: Progression, troop: TroopDef, unseen: UnseenUpgradeSummary): void {
    const troopUnseenSlots = unseen.slotsByTroop.get(troop.id);
    bagSlotsEl.innerHTML = slotsFor(troop.id).map((slot) => {
      const on = bagView === 'gear' && slot === selectedSlot;
      const dot = troopUnseenSlots?.has(slot) ? '<span class="equip-upgrade-dot" title="New stronger equipment"></span>' : '';
      return `<button type="button" role="tab" class="equip-bag-slot${on ? ' active' : ''}" aria-selected="${on}" data-bag-slot="${slot}">${esc(EQUIP_SLOT_LABELS[slot])}${dot}</button>`;
    }).join('');
    for (const btn of bagSlotsEl.querySelectorAll<HTMLButtonElement>('[data-bag-slot]')) {
      btn.addEventListener('click', () => { bagView = 'gear'; selectSlot(troop, btn.dataset.bagSlot as EquipSlot); });
    }
    const skins = skinsForClass(troop.id);
    const owned = skins.filter((sk) => p.skins.owned.includes(sk.id)).length;
    skinsTabBtn.classList.toggle('active', bagView === 'skins');
    skinsTabBtn.setAttribute('aria-pressed', String(bagView === 'skins'));
    const worn = p.skins.equipped[troop.id];
    skinsNoteEl.textContent = !skins.length ? 'No skins for this class yet'
      : worn ? `Wearing ${skins.find((sk) => sk.id === worn)?.name ?? worn}` : `${owned} / ${skins.length} owned`;
    if (bagView === 'skins') { renderSkins(p, troop); return; }
    bagLegendEl.hidden = false;
    const admin = isAdminMode();
    const isWeaponSlot = selectedSlot === 'weapon';
    bagTitleEl.textContent = `${EQUIP_SLOT_LABELS[selectedSlot]} Bag`;
    allWeaponsWrap.style.display = admin && isWeaponSlot ? 'inline-flex' : 'none';
    allWeaponsChk.checked = showAllClassWeapons;
    const currentEquippedId = p.equipped[troop.id]?.[selectedSlot];
    const currentEquipped = currentEquippedId ? getEquipmentDef(currentEquippedId) ?? null : null;
    unequipBtn.hidden = !currentEquippedId;


    const compatible = EQUIPMENT.filter((item) => {
      if (admin && isWeaponSlot && showAllClassWeapons) return item.kind === 'weapon';
      return canTroopEquip(troop.id, troop.role, selectedSlot, item);
    });
    if (compatible.length === 0) {
      bagGridEl.innerHTML = `<p class="equip-empty-msg">No compatible gear for this slot.</p>`;
      return;
    }

    const slotUnseenItems = unseen.itemsByTroopSlot.get(`${troop.id}:${selectedSlot}`) ?? [];
    for (const id of slotUnseenItems) viewedUpgradeIds.add(id);

    bagGridEl.innerHTML = compatible.map((item) => {
      const verdict = currentEquippedId === item.id
        ? null
        : compareVerdict(compareStats(
            effectiveItemStats(item, p.customEquipStats),
            currentEquipped ? effectiveItemStats(currentEquipped, p.customEquipStats) : {},
          ));
      const verdictMark = verdict && verdict.icon
        ? `<span class="equip-verdict-mark ${verdict.cls}" title="${verdict.label}">${verdict.icon}</span>`
        : '';
      const adminUnlocked = admin && item.kind === 'weapon';
      const spare = availableEquipCount(p, item.id);
      const isEquippedHere = currentEquippedId === item.id;
      const isInspected = inspectedItemId === item.id;
      const disabled = !isEquippedHere && !adminUnlocked && spare <= 0;
      const color = ITEM_COLORS[item.kind];
      const customDot = p.customEquipStats[item.id] ? '<span class="equip-custom-dot"></span>' : '';
      const upgradeDot = slotUnseenItems.includes(item.id)
        ? '<span class="equip-upgrade-dot" title="New stronger equipment"></span>'
        : '';
      const iconUrl = getItemIconUrl(item.id);
      const iconHtml = iconUrl
        ? `<img class="equip-item-icon" src="${iconUrl}" alt="" width="40" height="40">`
        : KIND_ICONS[item.kind];
      const badge = isEquippedHere ? 'EQ' : adminUnlocked ? '∞' : `x${spare}`;
      return `<button type="button" role="listitem"
        class="equip-bag-tile${isEquippedHere ? ' equipped' : ''}${isInspected ? ' inspected' : ''}${disabled ? ' empty-qty' : ''}"
        data-bag-item="${item.id}"
        aria-label="${esc(item.name)}${verdict && verdict.icon ? ` (${verdict.label})` : ''}">
        <span class="equip-bag-icon" style="color:${color}">${iconHtml}</span>
        <span class="equip-bag-name">${esc(item.name)}</span>
        ${customDot}
        ${upgradeDot}
        ${verdictMark}
        <span class="equip-qty-badge${isEquippedHere ? ' eq' : ''}">${badge}</span>
      </button>`;
    }).join('');

    for (const btn of bagGridEl.querySelectorAll<HTMLButtonElement>('[data-bag-item]')) {
      const itemId = btn.dataset.bagItem!;
      const item = getEquipmentDef(itemId)!;
      const adminUnlocked = admin && item.kind === 'weapon';
      const spare = availableEquipCount(p, itemId);
      const isEquippedHere = currentEquippedId === itemId;
      const note = isEquippedHere
        ? `Currently equipped${admin ? ' · Click to edit stats' : ''}`
        : adminUnlocked
          ? 'Admin unlocked · Click to equip'
          : spare > 0
            ? 'Click to equip'
            : 'None spare in bag';
      const compare = isEquippedHere ? undefined : { equipped: currentEquipped };

      btn.addEventListener('mouseenter', () => showTooltip(item, btn, note, compare));
      btn.addEventListener('mouseleave', hideTooltip);
      btn.addEventListener('focus', () => showTooltip(item, btn, note, compare));
      btn.addEventListener('blur', hideTooltip);

      btn.addEventListener('click', async () => {
        inspectedItemId = itemId;
        if (!isEquippedHere && (adminUnlocked || spare > 0)) {
          await store.commit((cur) => equipItem(cur, troop.id, selectedSlot, itemId, { admin: adminUnlocked }));
          options.onChanged?.();
        }
        render();
      });
    }
  }

  function renderCustomEditor(p: Progression, troop: TroopDef): void {
    customBoxEl.hidden = !isAdminMode();
    if (customBoxEl.hidden) {
      customBoxEl.innerHTML = '';
      return;
    }
    const targetId = inspectedItemId ?? p.equipped[troop.id]?.[selectedSlot] ?? null;
    const item = targetId ? getEquipmentDef(targetId) : undefined;
    if (!item) {
      customBoxEl.innerHTML = `
        <div class="equip-custom-empty">
          <strong>Custom Stats · Admin</strong>
          <span>Click any item in the bag to equip it or set custom stats.</span>
        </div>
      `;
      return;
    }

    const stats = effectiveItemStats(item, p.customEquipStats);
    const hasCustom = Boolean(p.customEquipStats[item.id]);
    const editableKeys = EQUIP_STAT_KEYS;

    customBoxEl.innerHTML = `
      <div class="equip-custom-head">
        <strong>Custom Stats · ${esc(item.name)} <small>Admin</small></strong>
        ${hasCustom ? '<span class="equip-tt-custom">Modified</span>' : ''}
      </div>
      <div class="equip-custom-grid">
        ${editableKeys.map((k) => {
          const val = stats[k] ?? 0;
          const step = k === 'moveSpeed' || k === 'range' ? '0.05' : '1';
          return `<label class="equip-stat-field">
            <span>${esc(EQUIP_STAT_LABELS[k].short)}</span>
            <input type="number" step="${step}" data-custom-stat="${k}" value="${val}">
          </label>`;
        }).join('')}
      </div>
      <div class="equip-custom-actions">
        <button type="button" id="equip-save-custom">Save Custom Stats</button>
        <button type="button" id="equip-reset-custom" ${hasCustom ? '' : 'disabled'}>Reset</button>
      </div>
    `;

    customBoxEl.querySelector('#equip-save-custom')?.addEventListener('click', async () => {
      const next: EquipStats = {};
      for (const input of customBoxEl.querySelectorAll<HTMLInputElement>('[data-custom-stat]')) {
        const key = input.dataset.customStat as keyof EquipStats;
        const parsed = Number(input.value);
        if (Number.isFinite(parsed)) next[key] = parsed;
      }
      await store.commit((cur) => setCustomEquipStats(cur, item.id, next));
      options.onChanged?.();
      render();
    });

    customBoxEl.querySelector('#equip-reset-custom')?.addEventListener('click', async () => {
      await store.commit((cur) => resetCustomEquipStats(cur, item.id));
      options.onChanged?.();
      render();
    });
  }

  function render(): void {
    const p = store.state;
    const troop = selectedTroop();
    if (selectedSlot === 'ammo' && !isAmmoSlotSupported(troop.id)) {
      selectedSlot = 'weapon';
    }
    const devEnabled = isDevToolsEnabled();
    const admin = isAdminMode();
    adminToggleBtn.hidden = !devEnabled;
    adminToggleBtn.setAttribute('aria-pressed', String(admin));
    adminToggleBtn.textContent = admin ? 'Admin: On' : 'Admin: Off';
    adminToggleBtn.classList.toggle('on', admin);
    const unseen = summarizeUnseenEquipUpgrades(p);
    renderHeader(p, troop, unseen);
    renderPaperdoll(p, troop, unseen);
    renderLiveStats(p, troop);
    renderBag(p, troop, unseen);
    renderCustomEditor(p, troop);
  }

  adminToggleBtn.addEventListener('click', () => {
    setAdminMode(!isAdminMode());
  });
  skinsTabBtn.addEventListener('click', () => {
    flushViewedUpgrades();
    bagView = bagView === 'skins' ? 'gear' : 'skins';
    render();
  });
  prevBtn.addEventListener('click', () => cycleTroop(-1));
  nextBtn.addEventListener('click', () => cycleTroop(1));
  sheetEl.addEventListener('keydown', (e) => {
    if (!active || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); cycleTroop(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); cycleTroop(1); }
  });
  allWeaponsChk.addEventListener('change', () => {
    showAllClassWeapons = allWeaponsChk.checked;
    render();
  });
  onAdminModeChange(() => {
    if (active) render();
  });

  unequipBtn.addEventListener('click', async () => {
    const troop = selectedTroop();
    await store.commit((cur) => unequipItem(cur, troop.id, selectedSlot));
    options.onChanged?.();
    render();
  });

  return {
    render() {
      if (active) render();
    },
    activate() {
      active = true;
      render();
    },
    deactivate() {
      flushViewedUpgrades();
      active = false;
      stopSpriteAnim();
      hideTooltip();
    },
  };
}
