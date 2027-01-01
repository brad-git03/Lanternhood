import { CRYSTAL_FRAGMENT_URLS, getItemIconUrl, GOLD_COIN_URL, MENU_ICON_URLS } from '../game/assets';
import paleReaperIcon from '../../assets/characters/reaper/weapons/frostveil-pale-reaper/frostveil-pale-reaper.png';
import { RefineFxCanvas } from '../game/refineFx';
import { ITEM_NAMES } from '../game/TownView';
import type { ProgressionStore } from '../game/save';
import {
  attemptForge,
  attemptTemper,
  canAffordForge,
  canAffordTemper,
  FORGE_RECIPES,
  forgeRecipeSummary,
  forgeSuccessPct,
  isTemperGuaranteed,
  MAX_TEMPER_LEVEL,
  salvageGear,
  salvageYieldForItem,
  temperCostForLevel,
  temperPityPct,
  temperPityStepForLevel,
  temperSuccessPct,
} from '../sim/blacksmith';
import { combatStatsPower, heroGearEffectsPower } from '../sim/combatPower';
import { AFFIX_NAMES, ENCHANT_RARITIES, enchantRarityIndex } from '../sim/enchanting';
import {
  effectiveItemStats,
  EQUIP_RARITY_LABELS,
  EQUIP_STAT_KEYS,
  EQUIP_STAT_LABELS,
  EQUIPMENT_BY_ID,
  formatEquipClassRestriction,
  slotToEquipKind,
  type EquipKind,
  type EquipSlot,
  type EquipStatKey,
} from '../sim/equipment';
import { getItemMeta } from '../sim/monsters';
import { availableEquipCount, getTroopProgress, type Progression } from '../sim/progression';
import { formatRandomOption, resolveEquipDef, resolveEquipItemId, resolveEquipOptions } from '../sim/randomOptions';
import { deriveStats, ROSTER, type TroopDef } from '../sim/troops';
import type { GoodsId } from '../sim/townWork';
import { elementPillHtml } from './elementPill';
import { UI_ICONS } from './icons';
import { getPortraitStyle } from './partyCards';
import './craftModals.css';
import './blacksmithModal.css';

type BlacksmithTab = 'refine' | 'forge' | 'salvage';

const REFINE_CATEGORIES: ReadonlyArray<{ kind: EquipKind; label: string; icon: string; slots: readonly EquipSlot[] }> = [
  { kind: 'weapon', label: 'Weapon', icon: UI_ICONS.equipWeapon, slots: ['weapon'] },
  { kind: 'helm', label: 'Helm', icon: UI_ICONS.equipHelm, slots: ['helm'] },
  { kind: 'armor', label: 'Armor', icon: UI_ICONS.equipArmor, slots: ['armor'] },
  { kind: 'boots', label: 'Boots', icon: UI_ICONS.equipBoots, slots: ['boots'] },
  { kind: 'accessory', label: 'Accessory', icon: UI_ICONS.equipAccessory, slots: ['accessory1', 'accessory2'] },
  { kind: 'ammo', label: 'Ammo', icon: UI_ICONS.equipAmmo, slots: ['ammo'] },
];

const ROSTER_BY_ID: Readonly<Record<string, TroopDef>> = Object.fromEntries(
  ROSTER.map((t) => [t.id, t]),
);

const EQUIPMENT_ART: Readonly<Record<string, string>> = {
  'iron-cap': 'open-face-iron-helm',
  'lantern-hood': 'apprentice-lantern-hood',
  'leather-coat': 'boiled-leather-vest',
  'crypt-mail': 'chainmail-hauberk',
  'oak-longbow': 'yew-shortbow',
  'brass-carbine': 'flintlock-pistol',
  'iron-arrows': 'fletched-wood-arrows',
};

const EQUIPMENT_KIND_ART: Record<EquipKind, string> = {
  helm: 'open-face-iron-helm',
  armor: 'riveted-leather-brigandine',
  weapon: 'watchmans-shortsword',
  ammo: 'lead-shot-pouch',
  boots: 'scuffed-iron-greaves',
  accessory: 'tin-wick-charm',
};

const ANVIL_SVG = UI_ICONS.anvil;

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Icon URL for any item: its own icon, the equipment art it borrows, or the bag. */
export function resolveGearIcon(itemId: string): string {
  const direct = getItemIconUrl(itemId);
  if (direct) return direct;
  if (itemId === 'frostveil-pale-reaper') return paleReaperIcon;
  const equip = EQUIPMENT_BY_ID[itemId];
  if (equip) {
    const mapped = EQUIPMENT_ART[itemId] ?? EQUIPMENT_KIND_ART[equip.kind];
    const eqUrl = getItemIconUrl(mapped);
    if (eqUrl) return eqUrl;
  }
  return MENU_ICON_URLS.bag;
}

function avatarHtml(troopId: string, name: string): string {
  const style = getPortraitStyle(troopId);
  if (!style) {
    return `<span class="bs-avatar" aria-hidden="true">${esc(name.slice(0, 1))}</span>`;
  }
  const safeBg = style.backgroundImage.replace(/"/g, "'");
  return `<span class="bs-avatar" aria-hidden="true" style="background-image:${safeBg};background-position:${style.backgroundPosition};"></span>`;
}

interface EquippedGearEntry {
  troopId: string;
  troopName: string;
  inActiveParty: boolean;
  slot: EquipSlot;
  kind: EquipKind;
  equipRef: string;
  baseItemId: string;
  name: string;
  level: number;
  ready: boolean;
  maxed: boolean;
}

function collectEquippedEntries(p: Progression, kind?: EquipKind, useBoost = false): EquippedGearEntry[] {
  const activeSet = new Set(p.activeParty);
  const troopOrder: string[] = [
    ...p.activeParty,
    ...Object.keys(p.equipped).filter((id) => !activeSet.has(id)),
  ];
  const seenTroops = new Set<string>();
  const entries: EquippedGearEntry[] = [];

  for (const troopId of troopOrder) {
    if (seenTroops.has(troopId)) continue;
    seenTroops.add(troopId);
    const troop = ROSTER_BY_ID[troopId];
    if (!troop) continue;
    const eqMap = p.equipped[troopId];
    if (!eqMap) continue;

    for (const cat of REFINE_CATEGORIES) {
      if (kind && cat.kind !== kind) continue;
      for (const slot of cat.slots) {
        const equipRef = eqMap[slot];
        if (!equipRef) continue;
        const def = resolveEquipDef(equipRef, p.equipInstances);
        if (!def) continue;
        const baseItemId = resolveEquipItemId(equipRef, p.equipInstances);
        const level = p.itemTemper[baseItemId] ?? 0;
        const maxed = level >= MAX_TEMPER_LEVEL;
        const ready = !maxed && canAffordTemper(p, baseItemId, useBoost);
        entries.push({
          troopId,
          troopName: troop.name,
          inActiveParty: activeSet.has(troopId),
          slot,
          kind: slotToEquipKind(slot),
          equipRef,
          baseItemId,
          name: def.name,
          level,
          ready,
          maxed,
        });
      }
    }
  }
  return entries;
}

function computeTroopCp(p: Progression, troop: TroopDef, temperOverride?: Record<string, number>): number {
  const prog = getTroopProgress(p, troop.id);
  const equipped = p.equipped[troop.id];
  const temperMap = temperOverride ?? p.itemTemper;
  return (
    combatStatsPower(
      deriveStats(troop, prog.attributes, equipped, p.customEquipStats, temperMap, p, prog.level),
      troop.role,
    ) + heroGearEffectsPower(troop.id, equipped, p.weaponEnchants, p.monsterAlbum, p.equipInstances)
  );
}

export interface ModalHandle {
  open(): void;
  close(): void;
  readonly isOpen: boolean;
}

export function mountBlacksmithModal(
  appRoot: HTMLElement,
  store: ProgressionStore,
  onChanged: () => void,
): ModalHandle & { openForge(): void } {
  const host = document.createElement('div');
  host.innerHTML = `
    <dialog id="blacksmith-modal" class="inventory-dialog bs-dialog" aria-labelledby="bs-title">
      <div class="inventory-frame bs-frame">
        <header class="inventory-header bs-header">
          <span class="bs-header-badge" aria-hidden="true">${ANVIL_SVG}</span>
          <h2 id="bs-title">Blacksmith Forgery</h2>
          <div class="bs-wallet-strip">
            <span class="bs-wallet-chip" title="Gold">
              <img src="${GOLD_COIN_URL}" alt="">
              <strong id="bs-marks">0</strong>
            </span>
            <span class="bs-wallet-chip" title="Cyan Crystals">
              <img src="${CRYSTAL_FRAGMENT_URLS.cyan}" alt="">
              <strong id="bs-cyan">0</strong>
            </span>
            <span class="bs-wallet-chip" title="Purple Crystals">
              <img src="${CRYSTAL_FRAGMENT_URLS.purple}" alt="">
              <strong id="bs-purple">0</strong>
            </span>
          </div>
          <button id="bs-btn-exit" class="inventory-close" type="button" aria-label="Close Blacksmith Forgery">×</button>
        </header>

        <div class="bs-shell">
          <nav class="bs-tabs" role="tablist" aria-label="Blacksmith sections">
            <button id="bs-tab-refine" type="button" role="tab" class="bs-tab" aria-selected="true">Refine</button>
            <button id="bs-tab-forge" type="button" role="tab" class="bs-tab" aria-selected="false">Forge</button>
            <button id="bs-tab-salvage" type="button" role="tab" class="bs-tab" aria-selected="false">Salvage</button>
          </nav>

          <div id="bs-notice" class="bs-notice" role="status" aria-live="polite"></div>

          <section id="bs-refine-panel" class="bs-panel">
            <div class="bs-refine-grid">
              <div class="bs-col bs-col-slots">
                <div class="bs-col-head">
                  <h3 class="bs-col-title">Equipment Slots</h3>
                  <span class="bs-col-sub">Equipped only</span>
                </div>
                <div class="bs-col-body">
                  <div id="bs-slot-list" class="bs-slot-list"></div>
                </div>
              </div>

              <div class="bs-col bs-col-pedestal">
                <div class="bs-col-head">
                  <h3 id="bs-pedestal-title" class="bs-col-title">Refine Anvil</h3>
                  <button id="bs-change-gear" type="button" class="bs-change-btn">Change Item</button>
                </div>
                <div id="bs-pedestal-body" class="bs-col-body"></div>
              </div>

              <div class="bs-col bs-col-details">
                <div class="bs-col-head">
                  <h3 class="bs-col-title">Equipment Details</h3>
                  <span id="bs-details-sub" class="bs-col-sub"></span>
                </div>
                <div id="bs-details-body" class="bs-col-body"></div>
              </div>
            </div>
          </section>

          <section id="bs-forge-panel" class="bs-panel" hidden>
            <div id="bs-forge-grid" class="bs-card-grid"></div>
          </section>

          <section id="bs-salvage-panel" class="bs-panel" hidden>
            <div id="bs-salvage-grid" class="bs-card-grid"></div>
          </section>
        </div>

        <div id="bs-picker-overlay" class="bs-picker-backdrop" hidden>
          <div class="bs-picker-card" role="dialog" aria-modal="true" aria-labelledby="bs-picker-title">
            <header class="bs-picker-head">
              <h3 id="bs-picker-title" class="bs-picker-title">Choose Equipped Gear</h3>
              <button id="bs-picker-close" class="inventory-close" type="button" aria-label="Close gear picker">×</button>
            </header>
            <div id="bs-picker-body" class="bs-picker-body"></div>
          </div>
        </div>
      </div>
    </dialog>
  `;
  appRoot.appendChild(host);

  const modal = host.querySelector<HTMLDialogElement>('#blacksmith-modal')!;
  const marksEl = host.querySelector<HTMLElement>('#bs-marks')!;
  const cyanEl = host.querySelector<HTMLElement>('#bs-cyan')!;
  const purpleEl = host.querySelector<HTMLElement>('#bs-purple')!;
  const noticeEl = host.querySelector<HTMLElement>('#bs-notice')!;
  const tabRefine = host.querySelector<HTMLButtonElement>('#bs-tab-refine')!;
  const tabForge = host.querySelector<HTMLButtonElement>('#bs-tab-forge')!;
  const tabSalvage = host.querySelector<HTMLButtonElement>('#bs-tab-salvage')!;
  const exitBtn = host.querySelector<HTMLButtonElement>('#bs-btn-exit')!;
  const refinePanel = host.querySelector<HTMLElement>('#bs-refine-panel')!;
  const forgePanel = host.querySelector<HTMLElement>('#bs-forge-panel')!;
  const salvagePanel = host.querySelector<HTMLElement>('#bs-salvage-panel')!;
  const slotListEl = host.querySelector<HTMLElement>('#bs-slot-list')!;
  const pedestalTitleEl = host.querySelector<HTMLElement>('#bs-pedestal-title')!;
  const changeGearBtn = host.querySelector<HTMLButtonElement>('#bs-change-gear')!;
  const pedestalBodyEl = host.querySelector<HTMLElement>('#bs-pedestal-body')!;
  const detailsSubEl = host.querySelector<HTMLElement>('#bs-details-sub')!;
  const detailsBodyEl = host.querySelector<HTMLElement>('#bs-details-body')!;
  const forgeGrid = host.querySelector<HTMLElement>('#bs-forge-grid')!;
  const salvageGrid = host.querySelector<HTMLElement>('#bs-salvage-grid')!;
  const pickerOverlay = host.querySelector<HTMLElement>('#bs-picker-overlay')!;
  const pickerTitleEl = host.querySelector<HTMLElement>('#bs-picker-title')!;
  const pickerCloseBtn = host.querySelector<HTMLButtonElement>('#bs-picker-close')!;
  const pickerBodyEl = host.querySelector<HTMLElement>('#bs-picker-body')!;

  let activeTab: BlacksmithTab = 'refine';
  let forgingLegacy = false;
  let lastLegacyForgeClick = -Infinity;
  let activeCategory: EquipKind = 'weapon';
  let selectedTarget: { troopId: string; slot: EquipSlot } | null = null;
  let useBoost = false;
  let showReserveInPicker = false;
  let pickerKind: EquipKind | null = null;

  // Ritual state: while animating, UI holds pre-commit displayState until reveal lands.
  let animating = false;
  let frozenState: Progression | null = null;
  let activeFx: RefineFxCanvas | null = null;
  let lastPitySurge = false;
  let lastStamp: { text: string; kind: 'strike' | 'success' | 'fail' } | null = null;

  function currentViewState(): Progression {
    return frozenState ?? store.state;
  }

  function setNotice(msg: string, isError = false): void {
    noticeEl.textContent = msg;
    noticeEl.classList.toggle('is-error', isError);
  }

  function setTabLocks(locked: boolean): void {
    tabRefine.disabled = locked;
    tabForge.disabled = locked;
    tabSalvage.disabled = locked;
    changeGearBtn.disabled = locked;
  }

  function resolveSelectedEntry(p: Progression): EquippedGearEntry | null {
    const all = collectEquippedEntries(p, undefined, useBoost);
    if (selectedTarget) {
      const found = all.find((e) => e.troopId === selectedTarget!.troopId && e.slot === selectedTarget!.slot);
      if (found) {
        activeCategory = found.kind;
        return found;
      }
    }
    const inCat = all.find((e) => e.kind === activeCategory);
    const fallback = inCat ?? all[0] ?? null;
    if (fallback) {
      selectedTarget = { troopId: fallback.troopId, slot: fallback.slot };
      activeCategory = fallback.kind;
    } else {
      selectedTarget = null;
    }
    return fallback;
  }

  function renderWallet(p: Progression): void {
    marksEl.textContent = p.gold.toLocaleString();
    cyanEl.textContent = String(p.materials.cyanCrystal);
    purpleEl.textContent = String(p.materials.purpleCrystal);
  }

  function renderRefineSlots(p: Progression, selected: EquippedGearEntry | null): void {
    const all = collectEquippedEntries(p, undefined, useBoost);
    slotListEl.innerHTML = REFINE_CATEGORIES.map((cat) => {
      const catItems = all.filter((e) => e.kind === cat.kind);
      const hasReady = catItems.some((e) => e.ready);
      const isSelectedCat = selected?.kind === cat.kind || (!selected && activeCategory === cat.kind);
      const subtitle = selected && selected.kind === cat.kind
        ? `${selected.name}${selected.level > 0 ? ` +${selected.level}` : ''}`
        : catItems.length > 0
          ? `${catItems.length} equipped`
          : 'None equipped';
      return `
        <button type="button" class="bs-slot-btn${isSelectedCat ? ' is-active' : ''}"
          data-slot-kind="${cat.kind}" ${animating ? 'disabled' : ''}>
          <span class="bs-slot-ico" aria-hidden="true">${cat.icon}</span>
          <span class="bs-slot-meta">
            <span class="bs-slot-name">${cat.label}</span>
            <span class="bs-slot-count">${esc(subtitle)}</span>
          </span>
          ${hasReady ? '<span class="bs-ready-dot" title="Ready to refine"></span>' : ''}
        </button>
      `;
    }).join('');
  }

  function renderPedestalAndDetails(p: Progression, selected: EquippedGearEntry | null): void {
    if (!selected) {
      pedestalTitleEl.textContent = 'Refine Anvil';
      changeGearBtn.hidden = true;
      pedestalBodyEl.innerHTML = `<div class="bs-empty-box">Equip gear on your troops in <strong>My Party → Equipment</strong> first, then select a slot on the left to refine it here.</div>`;
      detailsSubEl.textContent = '';
      detailsBodyEl.innerHTML = `<div class="bs-empty-box">Select an equipped item to inspect its refine stat gains and Guaranteed Refine progress.</div>`;
      return;
    }

    changeGearBtn.hidden = false;
    const catLabel = REFINE_CATEGORIES.find((c) => c.kind === selected.kind)?.label ?? selected.kind;
    pedestalTitleEl.textContent = `${catLabel} Refine`;

    const def = resolveEquipDef(selected.equipRef, p.equipInstances)!;
    const baseItemId = selected.baseItemId;
    const level = p.itemTemper[baseItemId] ?? 0;
    const cost = temperCostForLevel(level);
    const pity = temperPityPct(p, baseItemId);
    const guaranteed = isTemperGuaranteed(p, baseItemId);
    const effectiveBoost = useBoost && !guaranteed;
    const canRefine = !animating && cost !== null && canAffordTemper(p, baseItemId, effectiveBoost);

    // Materials chips
    let matsHtml = '';
    let chanceHtml = '';
    if (cost) {
      const needCyan = cost.cyanCrystal + (effectiveBoost && cost.boostCrystal === 'cyan' ? 1 : 0);
      const needPurple = cost.purpleCrystal + (effectiveBoost && cost.boostCrystal === 'purple' ? 1 : 0);
      const chips: string[] = [
        `<div class="bs-mat-chip${p.gold < cost.gold ? ' is-short' : ''}">
          <img src="${GOLD_COIN_URL}" alt="">
          <div class="bs-mat-text">
            <span class="bs-mat-name">Gold</span>
            <span class="bs-mat-qty">${p.gold.toLocaleString()} / ${cost.gold.toLocaleString()}</span>
          </div>
        </div>`,
      ];
      if (needCyan > 0) {
        chips.push(`<div class="bs-mat-chip${p.materials.cyanCrystal < needCyan ? ' is-short' : ''}">
          <img src="${CRYSTAL_FRAGMENT_URLS.cyan}" alt="">
          <div class="bs-mat-text">
            <span class="bs-mat-name">Cyan Crystal</span>
            <span class="bs-mat-qty">${p.materials.cyanCrystal} / ${needCyan}</span>
          </div>
        </div>`);
      }
      if (needPurple > 0) {
        chips.push(`<div class="bs-mat-chip${p.materials.purpleCrystal < needPurple ? ' is-short' : ''}">
          <img src="${CRYSTAL_FRAGMENT_URLS.purple}" alt="">
          <div class="bs-mat-text">
            <span class="bs-mat-name">Purple Crystal</span>
            <span class="bs-mat-qty">${p.materials.purpleCrystal} / ${needPurple}</span>
          </div>
        </div>`);
      }
      for (const [matId, need] of Object.entries(cost.items)) {
        const have = p.items[matId] ?? 0;
        const meta = getItemMeta(matId);
        chips.push(`<div class="bs-mat-chip${have < need ? ' is-short' : ''}">
          <img src="${resolveGearIcon(matId)}" alt="">
          <div class="bs-mat-text">
            <span class="bs-mat-name">${esc(meta.name)}</span>
            <span class="bs-mat-qty">${have} / ${need}</span>
          </div>
        </div>`);
      }
      matsHtml = `
        <div class="bs-section-box">
          <span class="bs-section-label">Materials Required (+${level} → +${cost.targetLevel})</span>
          <div class="bs-mats-grid">${chips.join('')}</div>
        </div>
      `;

      const totalPct = temperSuccessPct(level, effectiveBoost, pity);
      const boostCrystalName = cost.boostCrystal === 'cyan' ? '1 Cyan Crystal' : '1 Purple Crystal';
      const chanceText = guaranteed
        ? '100% GUARANTEED!'
        : effectiveBoost
          ? `${cost.baseSuccessPct}% + 15% = ${totalPct}%`
          : `${totalPct}% Chance`;

      chanceHtml = `
        <div class="bs-refine-controls">
          <div class="bs-boost-row">
            <label class="bs-boost-check${guaranteed || animating ? ' is-disabled' : ''}">
              <input id="bs-refine-boost" type="checkbox" ${effectiveBoost ? 'checked' : ''} ${guaranteed || animating ? 'disabled' : ''}>
              <span>${guaranteed ? 'Guaranteed — no crystal boost needed' : `Crystal Boost (+15% · ${boostCrystalName})`}</span>
            </label>
            <span class="bs-chance-pill${guaranteed ? ' is-guaranteed' : ''}">${chanceText}</span>
          </div>
          <button id="bs-refine-action" type="button" class="bs-refine-btn" ${canRefine ? '' : 'disabled'}>
            ${animating ? 'Refining…' : guaranteed ? `Guaranteed Refine → +${cost.targetLevel}` : `Refine to +${cost.targetLevel}`}
          </button>
        </div>
      `;
    } else {
      matsHtml = `
        <div class="bs-section-box">
          <span class="bs-section-label">Maximum Refine Reached</span>
          <p class="bs-desc-text">This equipment has reached <strong>+${MAX_TEMPER_LEVEL}</strong> (+${MAX_TEMPER_LEVEL * 10}% base stats).</p>
        </div>
      `;
      chanceHtml = `
        <div class="bs-refine-controls">
          <button id="bs-refine-action" type="button" class="bs-refine-btn" disabled>Max Refined (+${MAX_TEMPER_LEVEL})</button>
        </div>
      `;
    }

    const stampClass = lastStamp
      ? lastStamp.kind === 'success'
        ? ' is-success'
        : lastStamp.kind === 'fail'
          ? ' is-fail'
          : ''
      : '';

    pedestalBodyEl.innerHTML = `
      <div id="bs-pedestal" class="bs-pedestal${guaranteed ? ' is-guaranteed' : ''}${animating ? ' is-animating' : ''}">
        <div class="bs-pedestal-stage">
          <div id="bs-pedestal-ring" class="bs-pedestal-ring">
            <img class="bs-pedestal-icon" src="${resolveGearIcon(baseItemId)}" alt="${esc(def.name)}">
            <span class="bs-refine-level-badge${level >= MAX_TEMPER_LEVEL ? ' is-max' : ''}">+${level}</span>
          </div>
          <canvas id="bs-refine-fx-canvas" class="bs-refine-fx-canvas" aria-hidden="true"></canvas>
          <span id="bs-fx-stamp" class="bs-fx-stamp${stampClass}" ${lastStamp ? '' : 'hidden'}>${lastStamp ? esc(lastStamp.text) : ''}</span>
        </div>
        <div class="bs-pedestal-name-row">
          <h4 class="bs-pedestal-name">${esc(def.name)}${level > 0 ? ` +${level}` : ''}</h4>
        </div>
        <span class="bs-wearer-pill">
          ${avatarHtml(selected.troopId, selected.troopName)}
          <span>Equipped by <strong>${esc(selected.troopName)}</strong></span>
        </span>
        <div id="bs-skip-hint" class="bs-skip-hint" ${animating ? '' : 'hidden'}>
          <span>Tap pedestal to skip</span>
          <button id="bs-skip-btn" type="button" class="bs-skip-btn">Skip</button>
        </div>
      </div>
      ${matsHtml}
      ${chanceHtml}
    `;

    // Column 3: Details, Before -> After Stat & CP Delta, Guaranteed Refine Bar
    detailsSubEl.textContent = `+${level * 10}% refine bonus`;
    const baseStats = effectiveItemStats(def, p.customEquipStats);
    const curMult = 1 + level * 0.1;
    const nextMult = cost ? 1 + (level + 1) * 0.1 : curMult;
    const statRows: string[] = [];

    for (const key of EQUIP_STAT_KEYS as readonly EquipStatKey[]) {
      const raw = baseStats[key];
      if (typeof raw !== 'number' || raw === 0) continue;
      const meta = EQUIP_STAT_LABELS[key];
      const suffix = meta.suffix ?? '';
      const curVal = Number((raw * curMult).toFixed(2));
      const nextVal = Number((raw * nextMult).toFixed(2));
      const diff = Number((nextVal - curVal).toFixed(2));
      const sign = curVal > 0 ? '+' : '';
      if (cost && diff !== 0) {
        const diffSign = diff > 0 ? '+' : '−';
        statRows.push(`
          <div class="bs-stat-row">
            <span class="bs-stat-name">${meta.name}</span>
            <span class="bs-stat-vals">
              <span>${sign}${fmtNum(curVal)}${suffix}</span>
              <span class="bs-stat-arrow">→</span>
              <span>${sign}${fmtNum(nextVal)}${suffix}</span>
              <span class="bs-stat-delta">(${diffSign}${fmtNum(Math.abs(diff))}${suffix})</span>
            </span>
          </div>
        `);
      } else {
        statRows.push(`
          <div class="bs-stat-row">
            <span class="bs-stat-name">${meta.name}</span>
            <span class="bs-stat-vals"><span>${sign}${fmtNum(curVal)}${suffix}</span></span>
          </div>
        `);
      }
    }

    const troop = ROSTER_BY_ID[selected.troopId];
    let cpHtml = '';
    if (troop && cost) {
      const curCp = computeTroopCp(p, troop);
      const nextCp = computeTroopCp(p, troop, { ...p.itemTemper, [baseItemId]: level + 1 });
      const cpDelta = nextCp - curCp;
      cpHtml = `
        <div class="bs-cp-row">
          <span>${esc(troop.name)} Combat Power</span>
          <span>${curCp} → ${nextCp} <span class="bs-stat-delta">(${cpDelta >= 0 ? '+' : ''}${cpDelta} CP)</span></span>
        </div>
      `;
    } else if (troop) {
      const curCp = computeTroopCp(p, troop);
      cpHtml = `
        <div class="bs-cp-row">
          <span>${esc(troop.name)} Combat Power</span>
          <span>${curCp} CP</span>
        </div>
      `;
    }

    const rolledOpts = resolveEquipOptions(selected.equipRef, p.equipInstances);
    const enchants = def.kind === 'weapon' ? p.weaponEnchants?.[baseItemId] : undefined;
    const extras: string[] = [];
    for (const opt of rolledOpts) {
      extras.push(`<div class="bs-extra-pill">Option: ${esc(formatRandomOption(opt))}</div>`);
    }
    if (enchants) {
      for (const affix of enchants) {
        if (!affix) continue;
        const tier = ENCHANT_RARITIES[enchantRarityIndex(affix.rarity)];
        extras.push(`<div class="bs-extra-pill">Rune: ${esc(tier.name)} ${esc(AFFIX_NAMES[affix.id])}</div>`);
      }
    }

    const stepPct = temperPityStepForLevel(level);
    const pityNote = cost === null
      ? 'Max level reached (+5).'
      : guaranteed
        ? 'Guaranteed Refine is full — your next refine is 100% guaranteed!'
        : `Safe on failure (never downgrades). Each failure adds +${stepPct}% toward a Guaranteed Refine.`;

    detailsBodyEl.innerHTML = `
      <div class="bs-tag-row">
        <span class="bs-rarity-pill" data-rarity="${def.rarity}">${EQUIP_RARITY_LABELS[def.rarity]}</span>
        ${def.element ? elementPillHtml(def.element) : ''}
        <span class="bs-rarity-pill">Refine +${level} / +${MAX_TEMPER_LEVEL}</span>
      </div>
      <p class="bs-desc-text">${esc(def.description)}</p>
      <div class="bs-section-box">
        <span class="bs-section-label">${cost ? `Stat Scaling (+${level * 10}% → +${(level + 1) * 10}%)` : `Refined Stats (+${level * 10}%)`}</span>
        <div class="bs-stat-table">
          ${statRows.length > 0 ? statRows.join('') : '<div class="bs-stat-row"><span class="bs-stat-name">No base stats</span></div>'}
        </div>
        ${cpHtml}
      </div>
      ${extras.length > 0 ? `<div class="bs-section-box"><span class="bs-section-label">Rolled Options & Runes</span><div class="bs-extra-list">${extras.join('')}</div></div>` : ''}
      <div id="bs-pity-box" class="bs-pity-box${guaranteed ? ' is-guaranteed' : ''}${lastPitySurge ? ' is-surge' : ''}">
        <div class="bs-pity-head">
          <span>Guaranteed Refine</span>
          <span class="bs-pity-pct">${cost ? `${pity}%` : 'MAX'}</span>
        </div>
        <div class="bs-pity-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${cost ? pity : 100}">
          <div class="bs-pity-fill" style="width:${cost ? pity : 100}%"></div>
        </div>
        <p class="bs-pity-note">${pityNote}</p>
      </div>
    `;
    lastPitySurge = false;
  }

  function renderRefine(): void {
    const p = currentViewState();
    const selected = resolveSelectedEntry(p);
    renderRefineSlots(p, selected);
    renderPedestalAndDetails(p, selected);
  }

  function openPicker(kind: EquipKind): void {
    if (animating) return;
    pickerKind = kind;
    const cat = REFINE_CATEGORIES.find((c) => c.kind === kind);
    pickerTitleEl.textContent = `Equipped ${cat?.label ?? kind}`;
    renderPicker();
    pickerOverlay.hidden = false;
  }

  function closePicker(): void {
    pickerOverlay.hidden = true;
    pickerKind = null;
  }

  function renderPicker(): void {
    if (!pickerKind) return;
    const p = store.state;
    const entries = collectEquippedEntries(p, pickerKind, useBoost);
    const activeEntries = entries.filter((e) => e.inActiveParty);
    const reserveEntries = entries.filter((e) => !e.inActiveParty);

    if (entries.length === 0) {
      pickerBodyEl.innerHTML = `<div class="bs-empty-box">No troops currently have a <strong>${esc(pickerKind)}</strong> equipped. Equip one in <strong>My Party → Equipment</strong> first.</div>`;
      return;
    }

    const rowHtml = (e: EquippedGearEntry) => {
      const isSelected = selectedTarget?.troopId === e.troopId && selectedTarget?.slot === e.slot;
      const statusClass = e.maxed ? 'is-max' : e.ready ? 'is-ready' : 'is-short';
      const statusLabel = e.maxed ? 'Maxed' : e.ready ? 'Ready' : 'Missing mats';
      return `
        <button type="button" class="bs-picker-row${isSelected ? ' is-selected' : ''}"
          data-pick-troop="${esc(e.troopId)}" data-pick-slot="${esc(e.slot)}">
          <span class="bs-picker-gear-ico"><img src="${resolveGearIcon(e.baseItemId)}" alt=""></span>
          <span class="bs-picker-info">
            <span class="bs-picker-name-line">
              <span class="bs-picker-name">${esc(e.name)}</span>
              <span class="bs-picker-plus">+${e.level}</span>
            </span>
            <span class="bs-picker-wearer">
              ${avatarHtml(e.troopId, e.troopName)}
              <span>${esc(e.troopName)}</span>
            </span>
          </span>
          <span class="bs-picker-status ${statusClass}">${statusLabel}</span>
        </button>
      `;
    };

    const blocks: string[] = [];
    if (activeEntries.length > 0) {
      blocks.push(`<div class="bs-picker-group-head"><span>Active Party (${activeEntries.length})</span></div>`);
      blocks.push(...activeEntries.map(rowHtml));
    }
    if (reserveEntries.length > 0) {
      blocks.push(`
        <div class="bs-picker-group-head">
          <span>Reserve Troops (${reserveEntries.length})</span>
          <button type="button" id="bs-picker-reserve-toggle" class="bs-picker-toggle">
            ${showReserveInPicker ? 'Hide Reserve' : 'Show Reserve'}
          </button>
        </div>
      `);
      if (showReserveInPicker || activeEntries.length === 0) {
        blocks.push(...reserveEntries.map(rowHtml));
      }
    }
    pickerBodyEl.innerHTML = blocks.join('');
  }

  function renderForge(): void {
    const p = store.state;
    forgeGrid.innerHTML = FORGE_RECIPES.map((r) => {
      const pct = forgeSuccessPct(p, r);
      const pity = p.forgePity[r.id] ?? 0;
      const legacy = r.legacyId ? p.classLegacies[r.legacyId] : undefined;
      const locked = Boolean(r.legacyId && legacy?.stage !== 'completed');
      const can = canAffordForge(p, r) && !(r.legacyId && forgingLegacy);
      const chips: string[] = [
        r.marks ? `<span class="craft-ing-chip${p.marks < r.marks ? ' is-short' : ''}">${p.marks.toLocaleString()}/${r.marks.toLocaleString()} Grave Marks</span>`
          : `<span class="craft-ing-chip${p.gold < r.gold ? ' is-short' : ''}">${r.gold} Gold</span>`,
        ...Object.entries(r.goods).map(([g, need]) => {
          const have = p.town.goods[g as GoodsId] ?? 0;
          return `<span class="craft-ing-chip${have < (need ?? 0) ? ' is-short' : ''}">${ITEM_NAMES[g as GoodsId]} ${have}/${need}</span>`;
        }),
        ...Object.entries(r.items).map(([id, need]) => {
          const have = p.items[id] ?? 0;
          return `<span class="craft-ing-chip${have < need ? ' is-short' : ''}">${esc(getItemMeta(id).name)} ${have}/${need}</span>`;
        }),
      ];
      const itemDef = EQUIPMENT_BY_ID[r.itemId];
      const classReq = itemDef ? formatEquipClassRestriction(itemDef) : null;
      return `
        <article class="bs-card">
          <div class="ts-offer-top">
            <div class="ts-icon-box"><img src="${resolveGearIcon(r.itemId)}" alt=""></div>
            <div class="ts-offer-meta">
              <h3 class="ts-offer-name">${esc(r.name)}</h3>
              <span class="ts-offer-cat">${r.legacyId ? 'Legendary' : `Tier ${r.tier}`}${classReq ? ` · ${esc(classReq)}` : ''}</span>
              <p class="ts-offer-summary">${esc(forgeRecipeSummary(r))}</p>
            </div>
          </div>
          <div class="craft-ing-list">${chips.join('')}</div>
          <div class="ts-offer-foot">
            <span class="craft-rate-pill">${locked ? 'Complete the Class Legacy quest' : `${pct}%${pity > 0 ? ` (+${pity}% pity)` : ''}`}</span>
            <button type="button" class="ts-buy-btn" data-forge-id="${r.id}" ${legacy ? `data-legacy-crafts="${legacy.crafts}"` : ''} ${can ? '' : 'disabled'}>${locked ? 'Locked' : 'Forge'}</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderSalvage(): void {
    const p = store.state;
    const plainGear = Object.keys(p.items)
      .filter((id) => Boolean(EQUIPMENT_BY_ID[id]) && !p.favoriteItems[id] && availableEquipCount(p, id) > 0)
      .map((id) => ({ ref: id, baseId: id, optionsText: '' }));
    const rolledGear = Object.values(p.equipInstances ?? {})
      .filter((inst) => Boolean(EQUIPMENT_BY_ID[inst.itemId]) && !p.favoriteItems[inst.id] && availableEquipCount(p, inst.id) > 0)
      .map((inst) => ({
        ref: inst.id,
        baseId: inst.itemId,
        optionsText: inst.options.map(formatRandomOption).join(' · '),
      }));
    const spareGear = [...rolledGear, ...plainGear]
      .sort((a, b) => EQUIPMENT_BY_ID[a.baseId].name.localeCompare(EQUIPMENT_BY_ID[b.baseId].name));

    if (spareGear.length === 0) {
      salvageGrid.innerHTML = `<p class="ts-empty-state">No spare gear to salvage. Equipped and Favorite items are protected.</p>`;
      return;
    }

    salvageGrid.innerHTML = spareGear.map(({ ref, baseId, optionsText }) => {
      const eq = EQUIPMENT_BY_ID[baseId];
      const spare = availableEquipCount(p, ref);
      const y = salvageYieldForItem(baseId);
      return `
        <article class="bs-card">
          <div class="ts-offer-top">
            <div class="ts-icon-box"><img src="${resolveGearIcon(baseId)}" alt=""></div>
            <div class="ts-offer-meta">
              <h3 class="ts-offer-name">${esc(eq.name)} (×${spare})</h3>
              <span class="ts-offer-cat">${eq.kind}</span>
              ${optionsText ? `<p class="ts-offer-summary">${esc(optionsText)}</p>` : ''}
              <p class="ts-offer-summary">Yield: ${y.scrap} Scrap${y.woodLog ? `, ${y.woodLog} Wood` : ''}, ${y.gold} Gold</p>
            </div>
          </div>
          <div class="ts-offer-foot">
            <span class="ts-price-tag"><img src="${GOLD_COIN_URL}" width="15" height="15" alt="">+${y.gold}</span>
            <button type="button" class="ts-buy-btn" data-salvage-id="${esc(ref)}">Salvage 1</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function render(): void {
    renderWallet(currentViewState());
    if (activeTab === 'refine') renderRefine();
    else if (activeTab === 'forge') renderForge();
    else renderSalvage();
  }

  function switchTab(tab: BlacksmithTab): void {
    if (animating) return;
    activeTab = tab;
    tabRefine.setAttribute('aria-selected', String(tab === 'refine'));
    tabForge.setAttribute('aria-selected', String(tab === 'forge'));
    tabSalvage.setAttribute('aria-selected', String(tab === 'salvage'));
    refinePanel.hidden = tab !== 'refine';
    forgePanel.hidden = tab !== 'forge';
    salvagePanel.hidden = tab !== 'salvage';
    closePicker();
    lastStamp = null;
    setNotice('');
    render();
  }

  async function startRefineRitual(): Promise<void> {
    if (animating) return;
    const preState = store.state;
    const selected = resolveSelectedEntry(preState);
    if (!selected) return;

    const baseItemId = selected.baseItemId;
    const guaranteed = isTemperGuaranteed(preState, baseItemId);
    const effectiveBoost = useBoost && !guaranteed;

    // Commit immediately so refreshing or closing never loses materials or allows re-rolling.
    const res = await store.commit((cur) => attemptTemper(cur, baseItemId, Math.random(), effectiveBoost));
    if (!res.ok) {
      setNotice('Missing required materials, crystals, or Gold.', true);
      render();
      return;
    }

    const itemName = EQUIPMENT_BY_ID[baseItemId]?.name ?? baseItemId;
    animating = true;
    frozenState = preState;
    lastStamp = null;
    setTabLocks(true);
    setNotice('Forging on the anvil…');
    render();

    const canvas = pedestalBodyEl.querySelector<HTMLCanvasElement>('#bs-refine-fx-canvas');
    const ringEl = pedestalBodyEl.querySelector<HTMLElement>('#bs-pedestal-ring');
    const stampEl = pedestalBodyEl.querySelector<HTMLElement>('#bs-fx-stamp');
    if (!canvas) {
      animating = false;
      frozenState = null;
      setTabLocks(false);
      render();
      onChanged();
      return;
    }

    activeFx?.stop();
    activeFx = new RefineFxCanvas(canvas);

    const strikeLabels = ['CLANG!', 'CLANG!!', 'CLANG!!!'] as const;
    let revealed = false;

    const handleReveal = () => {
      if (revealed) return;
      revealed = true;
      frozenState = null;
      lastPitySurge = !res.succeeded;
      lastStamp = res.succeeded
        ? { text: `SUCCESS! +${res.newLevel}`, kind: 'success' }
        : { text: 'FAILED', kind: 'fail' };

      setNotice(
        res.succeeded
          ? `Refine succeeded (${res.chancePct}%)! ${itemName} is now +${res.newLevel}.`
          : `Refine failed (${res.chancePct}%). ${itemName} stays safely at +${res.newLevel} (Guaranteed Refine ${res.newPityPct}%).`,
        !res.succeeded,
      );

      // Update wallet & Column 3 immediately while keeping the PixelFX canvas alive for the reveal burst.
      renderWallet(store.state);
      const updated = resolveSelectedEntry(store.state);
      renderRefineSlots(store.state, updated);

      // Update pedestal badge & stamp in place so the canvas stays mounted during the 0.8s reveal tail!
      const badgeEl = pedestalBodyEl.querySelector<HTMLElement>('.bs-refine-level-badge');
      const nameEl = pedestalBodyEl.querySelector<HTMLElement>('.bs-pedestal-name');
      if (badgeEl) {
        badgeEl.textContent = `+${res.newLevel}`;
        badgeEl.classList.toggle('is-max', res.newLevel >= MAX_TEMPER_LEVEL);
      }
      if (nameEl) {
        nameEl.textContent = `${itemName}${res.newLevel > 0 ? ` +${res.newLevel}` : ''}`;
      }
      if (ringEl) {
        ringEl.classList.remove('is-strike-1', 'is-strike-2', 'is-strike-3');
        ringEl.classList.add(res.succeeded ? 'is-success-pop' : 'is-fail-shake');
      }
      if (stampEl) {
        stampEl.hidden = false;
        stampEl.textContent = lastStamp.text;
        stampEl.className = `bs-fx-stamp ${res.succeeded ? 'is-success' : 'is-fail'}`;
      }

      // Refresh Column 3 details & Guaranteed Refine bar right away
      if (updated) {
        const curPedestal = pedestalBodyEl.innerHTML;
        void curPedestal;
        const pNow = store.state;
        // Re-render only Column 3 by calling a focused update
        updateDetailsOnly(pNow, updated);
      }
      onChanged();
    };

    activeFx.play({
      succeeded: res.succeeded,
      guaranteed: res.guaranteed,
      newLevel: res.newLevel,
      reducedMotion: prefersReducedMotion(),
      onStrike: (idx) => {
        if (ringEl) {
          ringEl.classList.remove('is-strike-1', 'is-strike-2', 'is-strike-3');
          void ringEl.offsetWidth;
          ringEl.classList.add(`is-strike-${idx}`);
        }
        if (stampEl) {
          stampEl.hidden = false;
          stampEl.textContent = strikeLabels[idx - 1];
          stampEl.className = 'bs-fx-stamp';
        }
      },
      onReveal: handleReveal,
      onComplete: () => {
        animating = false;
        frozenState = null;
        activeFx = null;
        setTabLocks(false);
        render();
      },
    });
  }

  function updateDetailsOnly(p: Progression, selected: EquippedGearEntry): void {
    const def = resolveEquipDef(selected.equipRef, p.equipInstances);
    if (!def) return;
    const baseItemId = selected.baseItemId;
    const level = p.itemTemper[baseItemId] ?? 0;
    const cost = temperCostForLevel(level);
    const pity = temperPityPct(p, baseItemId);
    const guaranteed = isTemperGuaranteed(p, baseItemId);
    const pityBox = detailsBodyEl.querySelector<HTMLElement>('#bs-pity-box');
    const pityPctEl = detailsBodyEl.querySelector<HTMLElement>('.bs-pity-pct');
    const pityFill = detailsBodyEl.querySelector<HTMLElement>('.bs-pity-fill');
    const pityNoteEl = detailsBodyEl.querySelector<HTMLElement>('.bs-pity-note');
    if (pityBox && pityPctEl && pityFill && pityNoteEl) {
      pityBox.classList.toggle('is-guaranteed', guaranteed);
      pityBox.classList.remove('is-surge');
      if (lastPitySurge) {
        void pityBox.offsetWidth;
        pityBox.classList.add('is-surge');
      }
      pityPctEl.textContent = cost ? `${pity}%` : 'MAX';
      pityFill.style.width = `${cost ? pity : 100}%`;
      const stepPct = temperPityStepForLevel(level);
      pityNoteEl.textContent = cost === null
        ? 'Max level reached (+5).'
        : guaranteed
          ? 'Guaranteed Refine is full — your next refine is 100% guaranteed!'
          : `Safe on failure (never downgrades). Each failure adds +${stepPct}% toward a Guaranteed Refine.`;
    }
  }

  function abortAnimation(): void {
    if (activeFx) {
      activeFx.stop();
      activeFx = null;
    }
    if (animating) {
      animating = false;
      frozenState = null;
      setTabLocks(false);
      onChanged();
    }
  }

  tabRefine.addEventListener('click', () => switchTab('refine'));
  tabForge.addEventListener('click', () => switchTab('forge'));
  tabSalvage.addEventListener('click', () => switchTab('salvage'));
  exitBtn.addEventListener('click', () => {
    abortAnimation();
    modal.close();
  });
  modal.addEventListener('close', () => {
    abortAnimation();
    closePicker();
  });

  slotListEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-slot-kind]');
    if (!btn || animating) return;
    const kind = btn.dataset.slotKind as EquipKind;
    activeCategory = kind;
    openPicker(kind);
  });

  changeGearBtn.addEventListener('click', () => openPicker(activeCategory));
  pickerCloseBtn.addEventListener('click', () => closePicker());
  pickerOverlay.addEventListener('click', (e) => {
    if (e.target === pickerOverlay) closePicker();
  });

  pickerBodyEl.addEventListener('click', (e) => {
    const toggle = (e.target as HTMLElement).closest<HTMLButtonElement>('#bs-picker-reserve-toggle');
    if (toggle) {
      showReserveInPicker = !showReserveInPicker;
      renderPicker();
      return;
    }
    const row = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-pick-troop]');
    if (!row) return;
    selectedTarget = {
      troopId: row.dataset.pickTroop!,
      slot: row.dataset.pickSlot as EquipSlot,
    };
    lastStamp = null;
    setNotice('');
    closePicker();
    render();
  });

  pedestalBodyEl.addEventListener('change', (e) => {
    const input = (e.target as HTMLElement).closest<HTMLInputElement>('#bs-refine-boost');
    if (!input || animating) return;
    useBoost = input.checked;
    render();
  });

  pedestalBodyEl.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('#bs-skip-btn') || (animating && target.closest('#bs-pedestal'))) {
      activeFx?.skip();
      return;
    }
    const refineBtn = target.closest<HTMLButtonElement>('#bs-refine-action');
    if (refineBtn && !refineBtn.disabled) {
      void startRefineRitual();
    }
  });

  forgeGrid.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-forge-id]');
    if (!btn || btn.disabled) return;
    const recipeId = btn.dataset.forgeId!;
    const revision = btn.dataset.legacyCrafts === undefined ? undefined : Number(btn.dataset.legacyCrafts);
    if (revision !== undefined) {
      const now = performance.now();
      // Re-rendering can replace the button between the two clicks of a double-click.
      if (forgingLegacy || e.detail > 1 || now - lastLegacyForgeClick < 500) return;
      lastLegacyForgeClick = now;
      forgingLegacy = true;
      btn.disabled = true;
    }
    let res: Awaited<ReturnType<typeof attemptForge>>;
    try {
      res = await store.commit((cur) => attemptForge(cur, recipeId, Math.random(), undefined, revision));
    } catch {
      setNotice('Could not save. Try forging again.', true);
      return;
    } finally {
      if (revision !== undefined) {
        forgingLegacy = false;
        if (activeTab === 'forge') renderForge();
      }
    }
    if (!res.ok) {
      setNotice(res.reason === 'stale-forge-offer' ? 'Forge offer updated. Check your inventory before trying again.'
        : res.reason === 'recipe-locked' ? 'Complete the Class Legacy quest to unlock this recipe.'
          : revision !== undefined ? 'Missing required materials or Grave Marks.' : 'Missing required materials or Gold.', true);
      return;
    }
    const name = EQUIPMENT_BY_ID[res.itemId]?.name ?? res.itemId;
    const optNote = res.rolledOptions?.length
      ? ` (${res.rolledOptions.length} random ${res.rolledOptions.length === 1 ? 'option' : 'options'}!)`
      : '';
    setNotice(
      res.succeeded
        ? `Success (${res.chancePct}%)! Forged ${name}${optNote}.`
        : `Forge failed (${res.chancePct}%). +10% pity added & 50% drops refunded.`,
      !res.succeeded,
    );
    render();
    onChanged();
  });

  salvageGrid.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-salvage-id]');
    if (!btn) return;
    const itemId = btn.dataset.salvageId!;
    const res = await store.commit((cur) => salvageGear(cur, itemId, 1));
    if (!res.ok) {
      setNotice('Cannot salvage this item.', true);
      return;
    }
    setNotice(`Salvaged for ${res.scrap} Rusted Scrap${res.woodLog ? `, ${res.woodLog} Wood Log` : ''} and ${res.gold.toLocaleString()} Gold.`);
    render();
    onChanged();
  });

  return {
    openForge() {
      switchTab('forge');
      if (!modal.open) modal.showModal();
    },
    open() {
      switchTab(activeTab);
      if (!modal.open) modal.showModal();
    },
    close() {
      abortAnimation();
      if (modal.open) modal.close();
    },
    get isOpen() {
      return modal.open;
    },
  };
}
