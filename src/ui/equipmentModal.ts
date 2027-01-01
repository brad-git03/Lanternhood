import { lanternSheet } from '../game/assets';
import { isLanternClass } from '../sim/class/lanternhood';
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
  wandSheet,
  WARDEN_GRIPS,
  getItemIconUrl,
  type WeaponDef,
} from '../game/assets';
import { getWeaponVisual } from '../game/weaponAssets';
import { drawAltarPortrait } from '../game/summonRite';
import { GACHA_BANNERS, GACHA_CLASS_BY_ID, skinsForClass } from '../sim/gacha';
import { SAMURAI_CLIP_META } from '../sim/class';
import { frameAt } from '../sim/clips';
import type { Grip } from '../sim/animation';
import type { ProgressionStore } from '../game/save';
import {
  EQUIP_RARITY_LABELS,
  EQUIP_SLOT_LABELS,
  EQUIP_SLOTS,
  EQUIP_STAT_KEYS,
  EQUIP_STAT_LABELS,
  EQUIPMENT,
  canTroopEquip,
  effectiveItemStats,
  formatEquipClassRestriction,
  formatConditionalEquipBonuses,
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
  clearNewItems,
  clearUnseenEquipUpgrades,
  equipItem,
  equipSkin,
  getTroopProgress,
  resetCustomEquipStats,
  setCustomEquipStats,
  sortNewestFirst,
  unequipAllItems,
  unequipItem,
  type Progression,
} from '../sim/progression';
import { autoEquipBestItems, summarizeUnseenEquipUpgrades, type UnseenUpgradeSummary } from '../sim/equipUpgrade';
import {
  formatRandomOption,
  resolveEquipDef,
  resolveEquipItemId,
  resolveEquipOptions,
  type RandomOption,
} from '../sim/randomOptions';
import { deriveStats, ROSTER, type TroopDef } from '../sim/troops';
import { isAdminMode, isDevToolsEnabled, onAdminModeChange, setAdminMode } from './admin';
import { elementPillHtml } from './elementPill';
import { UI_ICONS } from './icons';

const EQUIPMENT_PREVIEW = { size: 288, maxScale: 4, groundY: 240 };
const BAG_DISPLAY_CELLS = 42;
const LEFT_LOADOUT_SLOTS = ['helm', 'armor', 'boots'] as const;
const RIGHT_LOADOUT_SLOTS = ['weapon', 'accessory1', 'accessory2'] as const;
const TILE_SIZE = 64;

const KIND_ICONS: Record<EquipKind, string> = {
  helm: UI_ICONS.equipHelm,
  armor: UI_ICONS.equipArmor,
  weapon: UI_ICONS.equipWeapon,
  ammo: UI_ICONS.equipAmmo,
  boots: UI_ICONS.equipBoots,
  accessory: UI_ICONS.equipAccessory,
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

const LOWER_IS_BETTER: ReadonlySet<EquipStatKey> = new Set(['recoveryMs']);

interface StatCompareRow {
  key: EquipStatKey;
  label: string;
  suffix: string;
  value: number;
  diff: number;
  better: number;
}

function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

function fmtSigned(n: number): string {
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtNum(Math.abs(n))}`;
}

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
  getAvailableTroopIds: () => readonly string[];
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
    <div class="equip-armory-grid">
      <section class="equip-card equip-paperdoll-col" aria-label="Equipped gear">
        <div class="equip-section-title">Loadout</div>
        <div class="equip-pd-head">
          <button class="equip-qa-btn equip-troop-arrow" type="button" data-equip-cycle="-1" aria-label="Previous troop">&lt;</button>
          <div class="equip-pd-title-wrap">
            <h3 id="equip-hero-name" class="equip-hero-name" aria-live="polite"></h3>
            <div id="equip-hero-meta" class="equip-hero-meta"></div>
            <span id="equip-role-badge" class="equip-role-chip"></span>
          </div>
          <button class="equip-qa-btn equip-troop-arrow" type="button" data-equip-cycle="1" aria-label="Next troop">&gt;</button>
        </div>
        <div class="equip-paperdoll-body">
          <div id="equip-paperdoll" class="equip-paperdoll">
            <div class="equip-slot-stack" data-loadout-left></div>
            <div class="equip-pedestal">
              <span class="equip-pedestal-glow" aria-hidden="true"></span>
              <span class="equip-pedestal-floor" aria-hidden="true"></span>
              <div id="equip-preview-art"></div>
            </div>
            <div class="equip-slot-stack" data-loadout-right></div>
            <div class="equip-ammo-slot" data-loadout-ammo></div>
          </div>
          <section class="equip-stats-pane" aria-label="Character stats">
            <div class="equip-section-title">Character Stats</div>
            <div id="equip-live-stats" class="equip-live-stats"></div>
            <div id="equip-slot-summary" class="equip-slot-summary"></div>
          </section>
        </div>
        <div class="equip-quick-actions" role="group" aria-label="Equipment quick actions">
          <button id="equip-auto-best-btn" class="equip-qa-btn is-primary" type="button">Auto-Equip Best</button>
          <button id="equip-unequip-all-btn" class="equip-qa-btn" type="button">Unequip All</button>
          <button id="equip-skins-tab" class="equip-qa-btn is-skins" type="button" aria-pressed="false">Skins</button>
        </div>
      </section>

      <section class="equip-card equip-bag-pane" aria-label="Gear inventory">
        <div class="equip-bag-head">
          <strong id="equip-bag-title" class="equip-section-title">Backpack</strong>
          <div class="equip-bag-actions">
            <button id="equip-admin-toggle" class="equip-mini-btn equip-admin-btn" type="button" aria-pressed="false" title="Admin mode: unlock all class weapons and edit custom stats" hidden>Admin: Off</button>
          </div>
        </div>
        <div id="equip-skins-note" class="equip-skins-note" hidden></div>
        <div class="equip-bag-layout">
          <div id="equip-bag-slots" class="equip-bag-slots" role="group" aria-label="Gear categories"></div>
          <div class="equip-bag-items">
            <p id="equip-bag-empty" class="equip-empty-msg" hidden>No owned gear for this slot.</p>
            <div id="equip-bag-grid" class="equip-bag-grid" role="group" aria-labelledby="equip-bag-title"></div>
          </div>
        </div>
        <div class="equip-bag-legend" id="equip-bag-legend" aria-hidden="true">
          <span><i class="up">▲</i> Better</span>
          <span><i class="down">▼</i> Worse</span>
          <span><i class="mixed">◆</i> Trade-off</span>
        </div>
      </section>
    </div>
    <div id="equip-item-details" class="equip-card equip-inspector-pane" popover="manual" role="dialog" aria-labelledby="equip-inspected-item-name">
      <header class="equip-details-head">
        <div class="equip-section-title">Item Details</div>
        <button class="inventory-close" type="button" aria-label="Close item details">×</button>
      </header>
      <div id="equip-inspector-body" class="equip-inspector-body"></div>
      <details id="equip-custom-box" class="equip-card equip-custom-box" hidden>
        <summary><strong>Custom Stats</strong><small>Admin</small></summary>
        <div id="equip-custom-body"></div>
      </details>
    </div>
  `;

  const adminToggleBtn = container.querySelector<HTMLButtonElement>('#equip-admin-toggle')!;
  const heroNameEl = container.querySelector<HTMLElement>('#equip-hero-name')!;
  const heroMetaEl = container.querySelector<HTMLElement>('#equip-hero-meta')!;
  const roleBadgeEl = container.querySelector<HTMLElement>('#equip-role-badge')!;
  const paperdollEl = container.querySelector<HTMLElement>('#equip-paperdoll')!;
  const previewArtEl = container.querySelector<HTMLElement>('#equip-preview-art')!;
  const leftSlotsEl = container.querySelector<HTMLElement>('[data-loadout-left]')!;
  const rightSlotsEl = container.querySelector<HTMLElement>('[data-loadout-right]')!;
  const ammoSlotEl = container.querySelector<HTMLElement>('[data-loadout-ammo]')!;
  const troopArrowBtns = container.querySelectorAll<HTMLButtonElement>('[data-equip-cycle]');
  const autoBestBtn = container.querySelector<HTMLButtonElement>('#equip-auto-best-btn')!;
  const unequipAllBtn = container.querySelector<HTMLButtonElement>('#equip-unequip-all-btn')!;
  const skinsTabBtn = container.querySelector<HTMLButtonElement>('#equip-skins-tab')!;
  const inspectorBodyEl = container.querySelector<HTMLElement>('#equip-inspector-body')!;
  const inspectorPopover = container.querySelector<HTMLElement>('#equip-item-details')!;
  const inspectorCloseBtn = inspectorPopover.querySelector<HTMLButtonElement>('button')!;
  const liveStatsEl = container.querySelector<HTMLElement>('#equip-live-stats')!;
  const slotSummaryEl = container.querySelector<HTMLElement>('#equip-slot-summary')!;
  const bagSlotsEl = container.querySelector<HTMLElement>('#equip-bag-slots')!;
  const bagTitleEl = container.querySelector<HTMLElement>('#equip-bag-title')!;
  const bagGridEl = container.querySelector<HTMLElement>('#equip-bag-grid')!;
  const equipmentPanel = container.closest<HTMLElement>('#troops-panel-equipment')!;
  const bagEmptyEl = container.querySelector<HTMLElement>('#equip-bag-empty')!;
  const armoryGridEl = bagGridEl.closest<HTMLElement>('.equip-armory-grid')!;
  const customBoxEl = container.querySelector<HTMLDetailsElement>('#equip-custom-box')!;
  const customBodyEl = container.querySelector<HTMLElement>('#equip-custom-body')!;
  const bagLegendEl = container.querySelector<HTMLElement>('#equip-bag-legend')!;
  const skinsNoteEl = container.querySelector<HTMLElement>('#equip-skins-note')!;

  let selectedSlot: EquipSlot | null = null;
  let bagView: 'gear' | 'skins' = 'gear';
  let inspectedItemId: string | null = null;
  let lastTroopId = '';
  let previewKey = '';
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

  function slotsFor(troopId: string): EquipSlot[] {
    return EQUIP_SLOTS.filter((s) => s !== 'ammo' || isAmmoSlotSupported(troopId));
  }

  const viewedUpgradeIds = new Set<string>();
  function flushViewedUpgrades(): void {
    if (viewedUpgradeIds.size === 0) return;
    const ids = [...viewedUpgradeIds];
    viewedUpgradeIds.clear();
    void store.commit((cur) => clearUnseenEquipUpgrades(cur, ids));
  }

  function selectSlot(slot: EquipSlot | null): void {
    if (slot !== selectedSlot || bagView !== 'gear') {
      flushViewedUpgrades();
      bagGridEl.scrollTop = 0;
    }
    selectedSlot = slot;
    bagView = 'gear';
    closeItemDetails();
    render();
  }

  function renderHeader(p: Progression, troop: TroopDef): void {
    const eq = p.equipped[troop.id] ?? {};
    const slots = slotsFor(troop.id);
    const count = slots.filter((s) => eq[s]).length;
    const prog = getTroopProgress(p, troop.id);
    heroNameEl.textContent = troop.name;
    heroMetaEl.textContent = `Lv ${prog.level} · ${count} / ${slots.length} Equipped`;
    roleBadgeEl.textContent = troop.role.toUpperCase();
    roleBadgeEl.className = `equip-role-chip role-${troop.role}`;
    unequipAllBtn.disabled = count === 0;
  }

  function renderSlotButton(
    p: Progression,
    troop: TroopDef,
    slot: EquipSlot,
    unseen: UnseenUpgradeSummary,
  ): string {
    const ammoLocked = slot === 'ammo' && !isAmmoSlotSupported(troop.id);
    const itemRef = p.equipped[troop.id]?.[slot];
    const item = itemRef ? resolveEquipDef(itemRef, p.equipInstances) : undefined;
    const kind = slotToEquipKind(slot);
    const isActive = bagView === 'gear' && selectedSlot === slot;
    const label = slot === 'ammo' ? 'Ammo' : EQUIP_SLOT_LABELS[slot];
    const color = item ? ITEM_COLORS[item.kind] : 'currentColor';
    const rarityCls = item ? ` rarity-${item.rarity}` : '';
    const customDot = item && p.customEquipStats[item.id] ? '<span class="equip-custom-dot" title="Custom stats"></span>' : '';
    const upgradeDot = unseen.slotsByTroop.get(troop.id)?.has(slot)
      ? '<span class="equip-upgrade-dot" title="New stronger equipment"></span>'
      : '';
    const iconUrl = item ? getItemIconUrl(item.id) : undefined;
    const iconHtml = iconUrl && !ammoLocked
      ? `<img class="equip-item-icon" src="${iconUrl}" alt="" width="${TILE_SIZE}" height="${TILE_SIZE}">`
      : KIND_ICONS[kind];
    const stats = item && itemRef
      ? formatEquipStats(statsWithOptions(item, resolveEquipOptions(itemRef, p.equipInstances), p.customEquipStats), item)
      : '';
    const title = ammoLocked ? 'Ammo is available to Archer and Gunner' : item ? [item.name, stats].filter(Boolean).join('\n') : `${label} (Empty)`;

    return `<div class="equip-slot-with-label" ${ammoLocked ? `title="${title}"` : ''}><button type="button"
      class="equip-slot-square${isActive ? ' active' : ''}${item ? ' filled' : ''}${ammoLocked ? ' locked' : ''}${rarityCls}"
      data-equip-slot="${slot}"
      ${ammoLocked ? 'disabled' : `title="${esc(title)}"`}
      aria-pressed="${isActive}"
      aria-label="${esc(label)}${ammoLocked ? ' unavailable' : item ? `: ${esc(item.name)}` : ' (Empty)'}">
      <span class="equip-slot-icon" style="color:${color}">${iconHtml}${customDot}${upgradeDot}</span>
    </button><span class="equip-slot-label">${esc(label)}</span></div>`;
  }

  function drawTroopSprite(canvas: HTMLCanvasElement, troopId: string, equippedWeaponId?: string, skinId?: string): void {
    stopSpriteAnim();
    const spec = troopIdleSprite(troopId, skinId ?? null);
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
    } else if (troopId === 'wizard' || troopId === 'priest') {
      mainOvUrl = wandSheet(troopId, 'idle');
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
      if (!bodyImg || !active || !canvas.isConnected) return;
      const idleBody = (mainOvImg || offOvImg || gripImg) && cuffImg ? cuffImg : bodyImg;
      const { maxScale, groundY } = EQUIPMENT_PREVIEW;
      const frameWidth = troopId === 'reaper' ? 88 : Math.floor(idleBody.width / spec.cols);
      const halfFrame = Math.max(spec.groundAnchor.x, frameWidth - spec.groundAnchor.x);
      const scale = Math.min(maxScale, (canvas.width / 2 - 4) / halfFrame, (groundY - 8) / spec.groundAnchor.y);
      const dx = canvas.width / 2 - spec.groundAnchor.x * scale;
      const dy = groundY - spec.groundAnchor.y * scale;
      const startTime = performance.now();

      const drawSheetFrame = (img: HTMLImageElement, frameIdx: number, bobY: number) => {
        const imgFw = troopId === 'reaper' ? 88 : Math.floor(img.width / spec.cols);
        if (troopId === 'reaper') frameIdx = Math.floor(frameIdx * (img.width / imgFw) / spec.cols);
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
    const focusedSlot = (document.activeElement as HTMLElement | null)?.dataset.equipSlot;
    leftSlotsEl.innerHTML = LEFT_LOADOUT_SLOTS.map((slot) => renderSlotButton(p, troop, slot, unseen)).join('');
    rightSlotsEl.innerHTML = RIGHT_LOADOUT_SLOTS.map((slot) => renderSlotButton(p, troop, slot, unseen)).join('');
    ammoSlotEl.innerHTML = renderSlotButton(p, troop, 'ammo', unseen);
    if (focusedSlot) paperdollEl.querySelector<HTMLButtonElement>(`[data-equip-slot="${focusedSlot}"]`)?.focus({ preventScroll: true });

    const equippedWeaponRef = p.equipped[troop.id]?.weapon;
    const equippedWeaponBase = equippedWeaponRef ? resolveEquipItemId(equippedWeaponRef, p.equipInstances) : undefined;
    const skinId = p.skins.equipped[troop.id] ?? undefined;
    const key = `${troop.id}:${equippedWeaponBase ?? ''}:${skinId ?? ''}`;
    if (key === previewKey) return;
    previewKey = key;
    previewArtEl.innerHTML = TROOP_IDLE_SPRITES[troop.id]
      ? `<canvas class="equip-sprite-canvas" width="${EQUIPMENT_PREVIEW.size}" height="${EQUIPMENT_PREVIEW.size}" role="img" aria-label="${esc(troop.name)} idle preview"></canvas>`
      : `<span class="equip-avatar-fallback">${esc(troop.name.slice(0, 2))}</span>`;
    const canvas = previewArtEl.querySelector('canvas');
    if (canvas) drawTroopSprite(canvas, troop.id, equippedWeaponBase, skinId);
  }

  interface BagEntry {
    ref: string;
    item: EquipmentDef;
    options: readonly RandomOption[];
    slot: EquipSlot;
  }

  function statsWithOptions(
    item: EquipmentDef,
    options: readonly RandomOption[],
    customEquipStats?: Progression['customEquipStats'],
  ): EquipStats {
    const base = effectiveItemStats(item, customEquipStats);
    if (options.length === 0) return base;
    const merged: EquipStats = { ...base };
    for (const opt of options) {
      if (opt.stat in EQUIP_STAT_LABELS) {
        const key = opt.stat as EquipStatKey;
        merged[key] = Number(((merged[key] ?? 0) + opt.value).toFixed(2));
      }
    }
    return merged;
  }

  function renderRandomOptionsHtml(options: readonly RandomOption[]): string {
    if (options.length === 0) return '';
    return `
      <div class="equip-ro-section" aria-label="Random options">
        <div class="equip-ro-heading">Random Options</div>
        ${options.map((opt) => `<div class="equip-ro-line equip-ro-tier-${opt.tier}">${esc(formatRandomOption(opt))}</div>`).join('')}
      </div>
    `;
  }

  function renderInspector(p: Progression, troop: TroopDef, entry: BagEntry): void {
    const { slot, ref: inspectedRef, item, options: itemOptions } = entry;
    const currentEquippedRef = p.equipped[troop.id]?.[slot] ?? null;
    const currentEquipped = currentEquippedRef ? resolveEquipDef(currentEquippedRef, p.equipInstances) ?? null : null;
    const currentOptions = currentEquippedRef ? resolveEquipOptions(currentEquippedRef, p.equipInstances) : [];

    const admin = isAdminMode();
    const adminUnlocked = admin && item.kind === 'weapon';
    const spare = availableEquipCount(p, inspectedRef);
    const isEquippedHere = currentEquippedRef === inspectedRef;
    const stats = effectiveItemStats(item, p.customEquipStats);
    const temper = p.itemTemper?.[item.id] ?? 0;
    const iconUrl = getItemIconUrl(item.id);
    const iconHtml = iconUrl
      ? `<img class="equip-item-icon" src="${iconUrl}" alt="" width="44" height="44">`
      : KIND_ICONS[item.kind];

    let verdictHtml = '';
    let statsHtml = '';
    if (isEquippedHere) {
      const rows = compareStats(stats, stats);
      verdictHtml = `<span class="equip-verdict-pill is-equipped">Currently Equipped</span>`;
      statsHtml = rows.length === 0
        ? ''
        : rows.map((r) => `<div class="equip-insp-row"><span>${esc(r.label)}</span><b>${fmtSigned(r.value)}${r.suffix}</b></div>`).join('');
    } else {
      const nextCombined = statsWithOptions(item, itemOptions, p.customEquipStats);
      const otherCombined = currentEquipped ? statsWithOptions(currentEquipped, currentOptions, p.customEquipStats) : {};
      const rows = compareStats(nextCombined, otherCombined);
      const verdict = compareVerdict(rows);
      const vsName = currentEquipped ? currentEquipped.name : 'Empty Slot';
      verdictHtml = `<span class="equip-verdict-pill ${verdict.cls}">${verdict.icon ? `${verdict.icon} ` : ''}${verdict.label} vs ${esc(vsName)}</span>`;
      const baseRows = compareStats(stats, currentEquipped ? effectiveItemStats(currentEquipped, p.customEquipStats) : {});
      statsHtml = baseRows.length === 0
        ? ''
        : baseRows.map((r) => {
            const cls = r.better === 0 ? 'same' : r.better > 0 ? 'up' : 'down';
            const diffHtml = r.better === 0
              ? ''
              : `<em class="${cls}">${r.better > 0 ? '▲' : '▼'} ${fmtSigned(r.diff)}${r.suffix}</em>`;
            return `<div class="equip-insp-row ${cls}"><span>${esc(r.label)}: <b>${fmtSigned(r.value)}${r.suffix}</b></span>${diffHtml}</div>`;
          }).join('');
    }
    statsHtml += formatConditionalEquipBonuses(item)
      .map((line) => `<div class="equip-insp-row"><span>${esc(line)}</span></div>`).join('');
    if (!statsHtml) statsHtml = '<div class="equip-insp-row"><span>No stat bonuses</span></div>';

    const canEquip = !isEquippedHere && (adminUnlocked || spare > 0);
    const actionBtnHtml = isEquippedHere
      ? `<button id="equip-inspector-unequip-btn" type="button" class="equip-insp-cta is-secondary">Unequip ${esc(EQUIP_SLOT_LABELS[slot])}</button>`
      : `<button id="equip-inspector-equip-btn" type="button" class="equip-insp-cta is-primary" ${canEquip ? '' : 'disabled'}>
          ${canEquip ? `Equip ${esc(EQUIP_SLOT_LABELS[slot])}` : 'None Spare in Bag'}
        </button>`;

    const restoreActionFocus = inspectorBodyEl.contains(document.activeElement);
    inspectorBodyEl.innerHTML = `
      <div class="equip-insp-scroll">
        <div class="equip-insp-head">
          <span class="equip-insp-icon rarity-${item.rarity}" style="color:${ITEM_COLORS[item.kind]}">${iconHtml}</span>
          <div class="equip-insp-title-col">
            <strong id="equip-inspected-item-name" class="equip-insp-name">${esc(item.name)}</strong>
            <div class="equip-insp-sub">
              <span class="rarity-text-${item.rarity}">${esc(EQUIP_RARITY_LABELS[item.rarity].toUpperCase())}</span>
              <span>· ${esc(item.kind.toUpperCase())}</span>
              ${temper > 0 ? `<span class="equip-temper-tag">+${temper}</span>` : ''}
            </div>
            <div class="equip-insp-pills">
              ${(() => {
                const req = formatEquipClassRestriction(item);
                return req ? `<span class="equip-class-pill">${esc(req)}</span>` : '';
              })()}
              ${item.element ? elementPillHtml(item.element) : ''}
              ${verdictHtml}
            </div>
          </div>
        </div>
        <div class="equip-insp-stats">${statsHtml}</div>
        ${renderRandomOptionsHtml(itemOptions)}
        ${item.description ? `<p class="equip-insp-desc">${esc(item.description)}</p>` : ''}
      </div>
      <div class="equip-insp-actions">${actionBtnHtml}</div>
    `;
    if (restoreActionFocus) inspectorBodyEl.querySelector<HTMLButtonElement>('.equip-insp-cta:not(:disabled)')?.focus({ preventScroll: true });

    inspectorBodyEl.querySelector<HTMLButtonElement>('#equip-inspector-equip-btn')?.addEventListener('click', async () => {
      if (!canEquip) return;
      await store.commit((cur) => equipItem(cur, troop.id, slot, inspectedRef, { admin: adminUnlocked }));
      options.onChanged?.();
      render();
    });

    inspectorBodyEl.querySelector<HTMLButtonElement>('#equip-inspector-unequip-btn')?.addEventListener('click', async () => {
      await store.commit((cur) => unequipItem(cur, troop.id, slot));
      options.onChanged?.();
      render();
    });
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
      `<div class="equip-stat-row" title="${esc(label)}"><span class="equip-stat-short">${esc(short)}:</span><b>${value}</b>${d}</div>`;
    const r1 = (n: number) => Number(n.toFixed(2));

    liveStatsEl.innerHTML = `
      <div class="equip-stats-grid">
        ${row('Max HP', 'HP', String(Math.round(withGear.maxHp)), delta(Math.round(withGear.maxHp), Math.round(base.maxHp)))}
        ${row('Defense', 'DEF', String(withGear.def ?? 0), delta(withGear.def ?? 0, base.def ?? 0))}
        ${row('Damage', 'DMG', String(r1(withGear.damage)), delta(withGear.damage, base.damage))}
        ${row('Magic Defense', 'MDEF', String(withGear.mdef ?? 0), delta(withGear.mdef ?? 0, base.mdef ?? 0))}
        ${row('Magic Attack', 'MATK', String(r1(withGear.magicAttack)), delta(withGear.magicAttack, base.magicAttack))}
        ${row('Attack Speed', 'ASPD', `${withGear.attackSpeedPct >= 0 ? '+' : ''}${r1(withGear.attackSpeedPct)}%`, delta(withGear.attackSpeedPct, base.attackSpeedPct, '%'))}
        ${row('Crit Chance', 'CRIT', `${r1(withGear.critChancePct)}%`, delta(withGear.critChancePct, base.critChancePct, '%'))}
        ${row('Cast Speed', 'CSPD', `${withGear.castSpeedPct >= 0 ? '+' : ''}${r1(withGear.castSpeedPct)}%`, delta(withGear.castSpeedPct, base.castSpeedPct, '%'))}
        ${row('Crit Damage', 'CDMG', `${r1(withGear.critDamagePct)}%`, delta(withGear.critDamagePct, base.critDamagePct, '%'))}
        ${row('Move Speed', 'SPD', String(r1(withGear.moveSpeed)), delta(withGear.moveSpeed, base.moveSpeed))}
        ${row('Attack Range', 'RNG', String(r1(withGear.range)), delta(withGear.range, base.range))}
      </div>
    `;

    const eq = p.equipped[troop.id] ?? {};
    const totals: EquipStats = {};
    for (const slot of slotsFor(troop.id)) {
      const ref = eq[slot];
      const item = ref ? resolveEquipDef(ref, p.equipInstances) : undefined;
      if (!item || !ref) continue;
      const s = statsWithOptions(item, resolveEquipOptions(ref, p.equipInstances), p.customEquipStats);
      for (const key of EQUIP_STAT_KEYS) {
        if (s[key]) totals[key] = Number(((totals[key] ?? 0) + s[key]!).toFixed(2));
      }
    }
    const formattedTotals = formatEquipStats(totals);
    slotSummaryEl.innerHTML = `
      <span class="equip-gear-total-label">GEAR BONUS TOTAL:</span>
      <span class="equip-gear-total">${esc(formattedTotals || 'None')}</span>
    `;
  }

  function renderSkins(p: Progression, troop: TroopDef): void {
    bagTitleEl.textContent = 'SKINS';
    bagLegendEl.hidden = true;
    bagEmptyEl.hidden = true;
    skinsNoteEl.hidden = false;
    const skins = skinsForClass(troop.id);
    const owned = skins.filter((sk) => p.skins.owned.includes(sk.id)).length;
    const worn = p.skins.equipped[troop.id] ?? null;
    skinsNoteEl.textContent = !skins.length
      ? 'No skins for this class yet'
      : worn ? `Wearing ${skins.find((sk) => sk.id === worn)?.name ?? worn}` : `${owned} / ${skins.length} owned`;

    if (!skins.length) {
      bagGridEl.innerHTML = `<p class="equip-empty-msg">No skins for ${esc(troop.name)} yet. Skins come from skin banners in the Lantern Rite.</p>`;
      return;
    }
    const cards = [{ id: null as string | null, name: `${troop.name}`, note: 'Original look', owned: true }, ...skins.map((s) => {
      const banner = GACHA_BANNERS.find((b) => b.kind === 'skin' && b.featured === s.id);
      const isOwned = p.skins.owned.includes(s.id);
      return { id: s.id as string | null, name: s.name, note: isOwned ? 'Legend Skin' : `Summon on ${banner?.title ?? 'a skin banner'}`, owned: isOwned };
    })];
    bagGridEl.innerHTML = `<div class="equip-skin-grid" role="list">${cards.map((c) => {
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

  function renderBag(p: Progression, troop: TroopDef, unseen: UnseenUpgradeSummary): BagEntry[] {
    const troopUnseenSlots = unseen.slotsByTroop.get(troop.id);
    const focusedCategory = (document.activeElement as HTMLElement | null)?.dataset.bagSlot;
    const slots: EquipSlot[] = [...LEFT_LOADOUT_SLOTS, ...RIGHT_LOADOUT_SLOTS];
    if (isAmmoSlotSupported(troop.id)) slots.push('ammo');
    bagSlotsEl.innerHTML = [null, ...slots].map((slot) => {
      const on = slot === selectedSlot;
      const label = slot ? EQUIP_SLOT_LABELS[slot] : 'All Gear';
      const icon = slot ? `<span class="equip-tab-glyph">${KIND_ICONS[slotToEquipKind(slot)]}</span>` : '';
      const dot = slot && troopUnseenSlots?.has(slot) ? '<span class="equip-upgrade-dot" title="New stronger equipment"></span>' : '';
      return `<button type="button" class="equip-bag-slot-ico${on ? ' active' : ''}" aria-pressed="${on}"
        data-bag-slot="${slot ?? 'all'}">${icon}<span>${label}</span>${dot}
      </button>`;
    }).join('');
    if (focusedCategory) bagSlotsEl.querySelector<HTMLButtonElement>(`[data-bag-slot="${focusedCategory}"]`)?.focus({ preventScroll: true });

    skinsTabBtn.classList.toggle('active', bagView === 'skins');
    skinsTabBtn.setAttribute('aria-pressed', String(bagView === 'skins'));
    armoryGridEl.classList.toggle('is-skins', bagView === 'skins');
    if (bagView === 'skins') {
      renderSkins(p, troop);
      return [];
    }

    const admin = isAdminMode();
    const equipped = p.equipped[troop.id] ?? {};
    const visibleSlots = selectedSlot ? [selectedSlot] : [...slots].sort((a, b) => Number(Boolean(equipped[a])) - Number(Boolean(equipped[b])));
    const entries = new Map<string, BagEntry>();
    const addEntry = (ref: string, item: EquipmentDef, entryOptions: readonly RandomOption[], slot: EquipSlot, adminUnlocked: boolean) => {
      const wearing = equipped[slot] === ref;
      if (!wearing && (entries.has(ref) || (!adminUnlocked && availableEquipCount(p, ref) <= 0))) return;
      entries.set(ref, { ref, item, options: entryOptions, slot });
    };
    for (const slot of visibleSlots) {
      const compatibleDefs = EQUIPMENT.filter((item) => canTroopEquip(troop.id, troop.role, slot, item));
      const compatibleIds = new Set(compatibleDefs.map((item) => item.id));
      for (const inst of Object.values(p.equipInstances ?? {})) {
        const item = getEquipmentDef(inst.itemId);
        if (item && compatibleIds.has(item.id)) addEntry(inst.id, item, inst.options, slot, false);
      }
      for (const item of compatibleDefs) addEntry(item.id, item, [], slot, admin && slot === 'weapon');
    }
    const compatible = sortNewestFirst([...entries.values()], (entry) => entry.ref, p.itemAcquiredAt);
    const newItemSet = new Set(p.newItems ?? []);

    skinsNoteEl.hidden = true;
    bagLegendEl.hidden = false;
    bagTitleEl.textContent = 'Backpack';

    bagEmptyEl.hidden = compatible.length > 0;
    bagEmptyEl.textContent = selectedSlot ? 'No owned gear for this slot.' : 'No compatible gear owned.';

    if (selectedSlot) {
      for (const id of unseen.itemsByTroopSlot.get(`${troop.id}:${selectedSlot}`) ?? []) viewedUpgradeIds.add(id);
    }

    const TIER_RANK: Record<string, number> = { green: 1, blue: 2, gold: 3, red: 4 };
    const scrollTop = bagGridEl.scrollTop;
    const focusedItem = (document.activeElement as HTMLElement | null)?.dataset.bagItem;
    const comparisons = new Map(visibleSlots.map((slot) => {
      const currentRef = equipped[slot];
      const currentItem = currentRef ? resolveEquipDef(currentRef, p.equipInstances) : undefined;
      const stats = currentItem && currentRef
        ? statsWithOptions(currentItem, resolveEquipOptions(currentRef, p.equipInstances), p.customEquipStats)
        : {};
      return [slot, stats];
    }));
    const tiles = compatible.map(({ ref, item, options: entryOptions, slot }) => {
      const currentEquippedId = equipped[slot];
      const itemStats = statsWithOptions(item, entryOptions, p.customEquipStats);
      const verdict = currentEquippedId === ref
        ? null
        : compareVerdict(compareStats(itemStats, comparisons.get(slot) ?? {}));
      const verdictMark = verdict && verdict.icon
        ? `<span class="equip-verdict-mark ${verdict.cls}" title="${verdict.label}">${verdict.icon}</span>`
        : '';
      const adminUnlocked = admin && item.kind === 'weapon';
      const spare = availableEquipCount(p, ref);
      const isEquippedHere = currentEquippedId === ref;
      const isInspected = inspectedItemId === ref;
      const color = ITEM_COLORS[item.kind];
      const isNew = newItemSet.has(ref);
      const newBadge = isNew ? '<span class="equip-new-badge" aria-hidden="true">NEW</span>' : '';
      const customDot = p.customEquipStats[item.id] ? '<span class="equip-custom-dot"></span>' : '';
      const upgradeDot = !isNew && unseen.itemsByTroopSlot.get(`${troop.id}:${slot}`)?.includes(ref)
        ? '<span class="equip-upgrade-dot" title="New stronger equipment"></span>'
        : '';
      const bestTier = entryOptions.reduce<string>(
        (best, o) => ((TIER_RANK[o.tier] ?? 0) > (TIER_RANK[best] ?? 0) ? o.tier : best),
        '',
      );
      const rolledBadge = entryOptions.length > 0
        ? `<span class="equip-rolled-badge tier-${bestTier}" title="${entryOptions.length} random option${entryOptions.length === 1 ? '' : 's'}">✦${entryOptions.length}</span>`
        : '';
      const iconUrl = getItemIconUrl(item.id);
      const iconHtml = iconUrl
        ? `<img class="equip-item-icon" src="${iconUrl}" alt="" width="${TILE_SIZE}" height="${TILE_SIZE}">`
        : KIND_ICONS[item.kind];
      const badge = isEquippedHere ? 'EQ' : (adminUnlocked && entryOptions.length === 0) ? '∞' : (entryOptions.length > 0 ? '' : `x${spare}`);
      const badgeHtml = badge ? `<span class="equip-qty-badge${isEquippedHere ? ' eq' : ''}">${badge}</span>` : '';
      const tooltip = [item.name, formatEquipStats(itemStats, item), verdict?.label].filter(Boolean).join('\n');
      return `<button type="button" aria-haspopup="dialog" aria-controls="equip-item-details" aria-expanded="${isInspected}"
        class="equip-bag-tile rarity-${item.rarity}${isEquippedHere ? ' equipped' : ''}${isInspected ? ' inspected' : ''}${entryOptions.length > 0 ? ' is-rolled' : ''}${isNew ? ' is-new' : ''}"
        data-bag-item="${ref}"
        title="${esc(tooltip)}"
        aria-label="${isNew ? 'New · ' : ''}${esc(item.name)}${verdict && verdict.icon ? ` (${verdict.label})` : ''}">
        <span class="equip-bag-icon" style="color:${color}">${iconHtml}</span>
        ${newBadge}
        ${customDot}
        ${upgradeDot}
        ${verdictMark}
        ${rolledBadge}
        ${badgeHtml}
      </button>`;
    }).join('');
    const emptyCells = '<span class="equip-bag-placeholder" aria-hidden="true"></span>'
      .repeat(Math.max(0, BAG_DISPLAY_CELLS - compatible.length));
    bagGridEl.innerHTML = tiles + emptyCells;
    bagGridEl.scrollTop = scrollTop;
    if (focusedItem) focusBagItem(focusedItem);
    for (const btn of bagGridEl.querySelectorAll<HTMLButtonElement>('[data-bag-item]')) {
      btn.addEventListener('click', () => {
        const entry = entries.get(btn.dataset.bagItem!);
        if (!entry) return;
        if (inspectedItemId === entry.ref) {
          closeItemDetails(true);
          return;
        }
        if (inspectedItemId) closeItemDetails();
        inspectedItemId = entry.ref;
        btn.classList.add('inspected');
        btn.setAttribute('aria-expanded', 'true');
        renderInspector(store.state, troop, entry);
        renderCustomEditor(store.state);
        inspectorPopover.showPopover();
        positionItemDetails();
        if (inspectedItemId) inspectorCloseBtn.focus({ preventScroll: true });
        if (unseen.itemsByTroopSlot.get(`${troop.id}:${entry.slot}`)?.includes(entry.ref)) viewedUpgradeIds.add(entry.ref);
        if ((store.state.newItems ?? []).includes(entry.ref)) {
          btn.classList.remove('is-new');
          btn.querySelector('.equip-new-badge')?.remove();
          void store.commit((cur) => clearNewItems(cur, [entry.ref]));
        }
      });
    }

    return compatible;
  }

  let customEditorItemId: string | null = null;
  let customEditorDirty = false;
  let customStatusText = '';

  function renderCustomEditor(p: Progression, force = false): void {
    customBoxEl.hidden = !isAdminMode() || bagView === 'skins';
    if (customBoxEl.hidden) {
      customEditorItemId = null;
      customEditorDirty = false;
      customStatusText = '';
      customBodyEl.innerHTML = '';
      return;
    }
    const targetId = inspectedItemId;
    const item = targetId ? resolveEquipDef(targetId, p.equipInstances) : undefined;
    if (!item) {
      customEditorItemId = null;
      customEditorDirty = false;
      customStatusText = '';
      customBodyEl.innerHTML = `
        <div class="equip-custom-empty">
          <span>Click any item in the bag to edit custom stats.</span>
        </div>
      `;
      return;
    }

    // Preserve active edits and input focus across background store updates (e.g. worker/combat ticks).
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    if (!force && item.id === customEditorItemId && (customEditorDirty || (activeEl && customBodyEl.contains(activeEl)))) {
      return;
    }
    if (item.id !== customEditorItemId) {
      customStatusText = '';
    }
    customEditorItemId = item.id;
    customEditorDirty = false;

    const stats = effectiveItemStats(item, p.customEquipStats);
    const hasCustom = Boolean(p.customEquipStats[item.id]);
    const editableKeys = EQUIP_STAT_KEYS;

    customBodyEl.innerHTML = `
      <div class="equip-custom-head">
        <strong>${esc(item.name)}</strong>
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
        ${customStatusText ? `<span class="equip-custom-status" role="status">${esc(customStatusText)}</span>` : ''}
      </div>
    `;

    const saveCustomStats = async () => {
      const next: EquipStats = {};
      for (const input of customBodyEl.querySelectorAll<HTMLInputElement>('[data-custom-stat]')) {
        const key = input.dataset.customStat as keyof EquipStats;
        const parsed = Number(input.value);
        if (Number.isFinite(parsed)) next[key] = parsed;
      }
      customEditorDirty = false;
      const res = await store.commit((cur) => setCustomEquipStats(cur, item.id, next));
      customStatusText = res.ok ? 'Custom stats saved.' : res.reason;
      options.onChanged?.();
      renderCustomEditor(store.state, true);
      render();
    };

    for (const input of customBodyEl.querySelectorAll<HTMLInputElement>('[data-custom-stat]')) {
      input.addEventListener('input', () => {
        customEditorDirty = true;
        customStatusText = '';
      });
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          void saveCustomStats();
        }
      });
    }

    customBodyEl.querySelector('#equip-save-custom')?.addEventListener('click', () => {
      void saveCustomStats();
    });

    customBodyEl.querySelector('#equip-reset-custom')?.addEventListener('click', async () => {
      customEditorDirty = false;
      const res = await store.commit((cur) => resetCustomEquipStats(cur, item.id));
      customStatusText = res.ok ? 'Reset to default stats.' : res.reason;
      options.onChanged?.();
      renderCustomEditor(store.state, true);
      render();
    });
  }

  function render(): void {
    const p = store.state;
    const troop = selectedTroop();
    if (troop.id !== lastTroopId) {
      closeItemDetails();
      lastTroopId = troop.id;
      bagGridEl.scrollTop = 0;
    }
    if (selectedSlot === 'ammo' && !isAmmoSlotSupported(troop.id)) {
      selectedSlot = null;
    }
    const devEnabled = isDevToolsEnabled();
    const admin = isAdminMode();
    adminToggleBtn.hidden = !devEnabled;
    adminToggleBtn.setAttribute('aria-pressed', String(admin));
    adminToggleBtn.textContent = admin ? 'Admin: On' : 'Admin: Off';
    adminToggleBtn.classList.toggle('on', admin);
    const canCycle = options.getAvailableTroopIds().length > 1;
    for (const btn of troopArrowBtns) btn.disabled = !canCycle;
    const unseen = summarizeUnseenEquipUpgrades(p);
    renderHeader(p, troop);
    renderPaperdoll(p, troop, unseen);
    const compatible = renderBag(p, troop, unseen);
    renderLiveStats(p, troop);
    if (inspectedItemId) {
      const entry = compatible.find((item) => item.ref === inspectedItemId);
      if (entry) {
        renderInspector(p, troop, entry);
        renderCustomEditor(p);
        positionItemDetails();
      } else {
        closeItemDetails(true);
      }
    }
  }

  function focusBagItem(ref: string): void {
    findBagItem(ref)?.focus({ preventScroll: true });
  }

  function findBagItem(ref: string): HTMLButtonElement | null {
    return bagGridEl.querySelector<HTMLButtonElement>(`[data-bag-item="${CSS.escape(ref)}"]`);
  }

  function positionItemDetails(): void {
    const tile = inspectedItemId ? findBagItem(inspectedItemId) : null;
    if (!tile) return;
    const anchor = tile.getBoundingClientRect();
    const grid = bagGridEl.getBoundingClientRect();
    const panel = equipmentPanel.getBoundingClientRect();
    const { innerWidth, innerHeight } = window;
    const visibleTop = Math.max(grid.top, panel.top, 0);
    const visibleBottom = Math.min(grid.bottom, panel.bottom, innerHeight);
    if (anchor.bottom <= visibleTop || anchor.top >= visibleBottom) {
      closeItemDetails();
      return;
    }

    const gap = 8;
    const margin = 10;
    const width = inspectorPopover.offsetWidth;
    const right = innerWidth - margin - anchor.right - gap;
    const left = anchor.left - gap - margin;
    const above = Math.max(0, Math.max(anchor.top, visibleTop) - gap - margin);
    const below = Math.max(0, innerHeight - margin - Math.min(anchor.bottom, visibleBottom) - gap);
    let x: number;
    let y: number;
    if (right >= width || left >= width) {
      inspectorPopover.style.maxHeight = `${innerHeight - margin * 2}px`;
      x = right >= width ? anchor.right + gap : anchor.left - gap - width;
      y = Math.max(margin, Math.min(anchor.top, innerHeight - margin - inspectorPopover.offsetHeight));
    } else {
      const openBelow = below >= above;
      inspectorPopover.style.maxHeight = `${openBelow ? below : above}px`;
      x = Math.max(margin, Math.min(anchor.left, innerWidth - margin - width));
      y = openBelow
        ? Math.min(anchor.bottom, visibleBottom) + gap
        : Math.max(anchor.top, visibleTop) - gap - inspectorPopover.offsetHeight;
    }
    inspectorPopover.style.left = `${x}px`;
    inspectorPopover.style.top = `${y}px`;
  }

  for (const btn of troopArrowBtns) {
    btn.addEventListener('click', () => {
      const ids = options.getAvailableTroopIds();
      if (ids.length < 2) return;
      const index = ids.indexOf(selectedTroop().id);
      const direction = Number(btn.dataset.equipCycle);
      const next = index < 0 ? (direction < 0 ? ids.length - 1 : 0) : (index + direction + ids.length) % ids.length;
      flushViewedUpgrades();
      options.onSelectTroop(ids[next]);
    });
  }
  paperdollEl.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-equip-slot]:not(:disabled)');
    if (button) selectSlot(button.dataset.equipSlot as EquipSlot);
  });
  bagSlotsEl.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-bag-slot]');
    if (button) selectSlot(button.dataset.bagSlot === 'all' ? null : button.dataset.bagSlot as EquipSlot);
  });
  function closeItemDetails(restoreFocus = false): void {
    if (!inspectedItemId) return;
    const tile = findBagItem(inspectedItemId);
    inspectedItemId = null;
    inspectorPopover.hidePopover();
    tile?.classList.remove('inspected');
    tile?.setAttribute('aria-expanded', 'false');
    customBoxEl.open = false;
    customEditorItemId = null;
    customEditorDirty = false;
    customStatusText = '';
    if (restoreFocus && active) tile?.focus({ preventScroll: true });
  }
  inspectorCloseBtn.addEventListener('click', () => closeItemDetails(true));
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !inspectedItemId) return;
    event.preventDefault();
    event.stopPropagation();
    closeItemDetails(true);
  }, { capture: true });
  document.addEventListener('pointerdown', (event) => {
    if (!inspectedItemId || !(event.target instanceof Element) || inspectorPopover.contains(event.target)) return;
    if (event.target.closest('[data-bag-item]')?.closest('#equip-bag-grid') === bagGridEl) return;
    closeItemDetails();
  }, { capture: true });
  window.addEventListener('resize', positionItemDetails);
  bagGridEl.addEventListener('scroll', positionItemDetails);
  equipmentPanel.addEventListener('scroll', positionItemDetails);
  customBoxEl.addEventListener('toggle', positionItemDetails);
  adminToggleBtn.addEventListener('click', () => {
    setAdminMode(!isAdminMode());
  });
  skinsTabBtn.addEventListener('click', () => {
    closeItemDetails();
    flushViewedUpgrades();
    bagView = bagView === 'skins' ? 'gear' : 'skins';
    render();
  });
  autoBestBtn.addEventListener('click', async () => {
    const troop = selectedTroop();
    await store.commit((cur) => autoEquipBestItems(cur, troop.id));
    closeItemDetails();
    options.onChanged?.();
    render();
  });
  unequipAllBtn.addEventListener('click', async () => {
    const troop = selectedTroop();
    await store.commit((cur) => unequipAllItems(cur, troop.id));
    closeItemDetails();
    options.onChanged?.();
    render();
  });
  onAdminModeChange(() => {
    if (active) render();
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
      closeItemDetails();
      stopSpriteAnim();
      previewKey = '';
    },
  };
}
