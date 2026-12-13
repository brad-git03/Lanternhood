import { getItemIconUrl, GRAVE_MARK_URL, MENU_ICON_URLS } from '../game/assets';
import { ITEM_ICONS } from '../game/TownView';
import type { ProgressionStore } from '../game/save';
import { getEquipmentDef, type EquipKind } from '../sim/equipment';
import {
  buyToolShopItem,
  calculateSellSummary,
  getSellableItems,
  GOODS_SELL_PREFIX,
  rollToolShopOffers,
  sellToolShopItems,
  type ToolShopOffer,
} from '../sim/toolShop';
import type { GoodsId } from '../sim/townWork';
import './toolShopModal.css';

type ToolShopTab = 'buy' | 'sell';

const EQUIPMENT_ART: Readonly<Record<string, string>> = {
  'iron-cap': 'open-face-iron-helm',
  'lantern-hood': 'apprentice-lantern-hood',
  'leather-coat': 'boiled-leather-vest',
  'crypt-mail': 'chainmail-hauberk',
  'grave-iron-broadsword': 'templar-broadsword',
  'ember-staff': 'birch-prayer-staff',
  'oak-longbow': 'yew-shortbow',
  'brass-carbine': 'flintlock-pistol',
  'iron-arrows': 'fletched-wood-arrows',
};

const EQUIPMENT_KIND_ART: Record<EquipKind, string> = {
  helm: 'open-face-iron-helm',
  armor: 'riveted-leather-brigandine',
  weapon: 'copper-shortsword',
  ammo: 'lead-shot-pouch',
  boots: 'scuffed-iron-greaves',
  accessory: 'tin-wick-charm',
};

const TOOL_SHOP_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`;

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function resolveItemIcon(itemId: string): string {
  if (itemId.startsWith(GOODS_SELL_PREFIX)) {
    const g = itemId.slice(GOODS_SELL_PREFIX.length) as GoodsId;
    if (ITEM_ICONS[g]) return ITEM_ICONS[g];
  }
  const direct = getItemIconUrl(itemId);
  if (direct) return direct;
  const equip = getEquipmentDef(itemId);
  if (equip) {
    const mapped = EQUIPMENT_ART[itemId] ?? EQUIPMENT_KIND_ART[equip.kind];
    const eqUrl = getItemIconUrl(mapped);
    if (eqUrl) return eqUrl;
  }
  return MENU_ICON_URLS.bag;
}

export interface ToolShopModalHandle {
  open(): void;
  close(): void;
  readonly isOpen: boolean;
}

export function mountToolShopModal(
  appRoot: HTMLElement,
  store: ProgressionStore,
  onChanged: () => void,
): ToolShopModalHandle {
  const host = document.createElement('div');
  host.innerHTML = `
    <dialog id="tool-shop-modal" class="tool-shop-dialog" aria-labelledby="tool-shop-title">
      <div class="ts-frame">
        <header class="ts-header">
          <div class="ts-title-group">
            <span class="ts-badge-icon">${TOOL_SHOP_SVG}</span>
            <div>
              <h2 id="tool-shop-title">Lanternhold Tool Shop</h2>
              <p class="ts-subtitle">Gear, tools &amp; monster loot traded in Grave Marks.</p>
            </div>
          </div>
          <div class="ts-wallet-pill" aria-label="Your Grave Marks">
            <img src="${GRAVE_MARK_URL}" width="20" height="20" alt="">
            <strong id="ts-marks">0</strong>
            <span>Marks</span>
          </div>
        </header>

        <nav class="ts-menu-bar" role="tablist" aria-label="Tool Shop options">
          <button id="ts-tab-buy" type="button" role="tab" class="ts-menu-btn" aria-selected="true">Buy</button>
          <button id="ts-tab-sell" type="button" role="tab" class="ts-menu-btn" aria-selected="false">Sell</button>
          <button id="ts-btn-exit" type="button" class="ts-menu-btn is-exit">Exit</button>
        </nav>

        <div id="ts-notice" class="ts-notice" role="status" aria-live="polite"></div>

        <section id="ts-buy-panel" class="ts-panel" aria-label="Buy items">
          <div id="ts-buy-grid" class="ts-buy-grid"></div>
        </section>

        <section id="ts-sell-panel" class="ts-panel" aria-label="Sell items" hidden>
          <div class="ts-sell-toolbar">
            <p class="ts-sell-hint">Click items to select. Equipped &amp; Favorite items are protected and hidden.</p>
            <div class="ts-sell-actions">
              <button id="ts-select-all" type="button" class="ts-secondary-btn">Select All</button>
            </div>
          </div>
          <div id="ts-sell-grid" class="ts-sell-grid"></div>
          <div id="ts-confirm-bar" class="ts-confirm-bar" hidden>
            <div>
              Confirm selling <strong id="ts-confirm-count">0</strong> item(s) for
              <span class="ts-confirm-price">
                <img src="${GRAVE_MARK_URL}" width="18" height="18" alt="">
                × <span id="ts-confirm-marks">0</span>
              </span>?
            </div>
            <div class="ts-sell-actions">
              <button id="ts-confirm-cancel" type="button" class="ts-secondary-btn">Cancel</button>
              <button id="ts-confirm-sell" type="button" class="ts-buy-btn">Confirm Sell</button>
            </div>
          </div>
          <footer class="ts-sell-footer">
            <div class="ts-total-display">
              <span>Selected (<span id="ts-sel-count">0</span>):</span>
              <img src="${GRAVE_MARK_URL}" width="18" height="18" alt="">
              <strong>× <span id="ts-sel-marks">0</span></strong>
            </div>
            <button id="ts-sell-trigger" type="button" class="ts-buy-btn" disabled>Sell</button>
          </footer>
        </section>
      </div>
    </dialog>
  `;
  appRoot.appendChild(host);

  const modal = host.querySelector<HTMLDialogElement>('#tool-shop-modal')!;
  const marksEl = host.querySelector<HTMLElement>('#ts-marks')!;
  const noticeEl = host.querySelector<HTMLElement>('#ts-notice')!;
  const buyTabBtn = host.querySelector<HTMLButtonElement>('#ts-tab-buy')!;
  const sellTabBtn = host.querySelector<HTMLButtonElement>('#ts-tab-sell')!;
  const exitBtn = host.querySelector<HTMLButtonElement>('#ts-btn-exit')!;
  const buyPanel = host.querySelector<HTMLElement>('#ts-buy-panel')!;
  const buyGrid = host.querySelector<HTMLElement>('#ts-buy-grid')!;
  const sellPanel = host.querySelector<HTMLElement>('#ts-sell-panel')!;
  const sellGrid = host.querySelector<HTMLElement>('#ts-sell-grid')!;
  const selectAllBtn = host.querySelector<HTMLButtonElement>('#ts-select-all')!;
  const sellTriggerBtn = host.querySelector<HTMLButtonElement>('#ts-sell-trigger')!;
  const selCountEl = host.querySelector<HTMLElement>('#ts-sel-count')!;
  const selMarksEl = host.querySelector<HTMLElement>('#ts-sel-marks')!;
  const confirmBar = host.querySelector<HTMLElement>('#ts-confirm-bar')!;
  const confirmCountEl = host.querySelector<HTMLElement>('#ts-confirm-count')!;
  const confirmMarksEl = host.querySelector<HTMLElement>('#ts-confirm-marks')!;
  const confirmSellBtn = host.querySelector<HTMLButtonElement>('#ts-confirm-sell')!;
  const confirmCancelBtn = host.querySelector<HTMLButtonElement>('#ts-confirm-cancel')!;

  let activeTab: ToolShopTab = 'buy';
  let offers: ToolShopOffer[] = [];
  let selections: Record<string, number> = {};
  let confirmingSell = false;
  let visitCounter = 0;

  function setNotice(msg: string, isError = false): void {
    noticeEl.textContent = msg;
    noticeEl.classList.toggle('is-error', isError);
  }

  function renderWallet(): void {
    marksEl.textContent = String(store.state.marks);
  }

  function renderBuy(): void {
    const marks = store.state.marks;
    buyGrid.innerHTML = offers.map((offer, idx) => {
      const soldOut = offer.stock <= 0;
      const canAfford = marks >= offer.price;
      const btnLabel = soldOut ? 'Sold Out' : !canAfford ? 'Need Marks' : 'Buy';
      return `
        <article class="ts-offer-card${soldOut ? ' is-sold' : ''}">
          <div class="ts-offer-top">
            <div class="ts-icon-box">
              <img src="${resolveItemIcon(offer.itemId)}" alt="">
            </div>
            <div class="ts-offer-meta">
              <h3 class="ts-offer-name">${esc(offer.name)}</h3>
              <span class="ts-offer-cat">${offer.category === 'gear' ? 'Gear' : 'Material'} · Stock ${offer.stock}</span>
              <p class="ts-offer-summary">${esc(offer.summary)}</p>
            </div>
          </div>
          <div class="ts-offer-foot">
            <span class="ts-price-tag">
              <img src="${GRAVE_MARK_URL}" width="16" height="16" alt="">
              ${offer.price}
            </span>
            <button type="button" class="ts-buy-btn" data-buy-idx="${idx}" ${soldOut || !canAfford ? 'disabled' : ''}>${btnLabel}</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderSell(): void {
    const p = store.state;
    const sellable = getSellableItems(p);
    const sellableIds = new Set(sellable.map((s) => s.itemId));
    for (const id of Object.keys(selections)) {
      if (!sellableIds.has(id)) delete selections[id];
    }

    if (sellable.length === 0) {
      sellGrid.innerHTML = `<p class="ts-empty-state">No sellable items available. Equipped gear and Favorite items are protected.</p>`;
      selectAllBtn.disabled = true;
      selectAllBtn.textContent = 'Select All';
    } else {
      selectAllBtn.disabled = false;
      const allSelected = sellable.every((item) => (selections[item.itemId] ?? 0) >= item.sellableQty);
      selectAllBtn.textContent = allSelected ? 'Clear Selection' : 'Select All';

      sellGrid.innerHTML = sellable.map((item) => {
        const chosen = Math.min(item.sellableQty, Math.max(0, selections[item.itemId] ?? 0));
        const selected = chosen > 0;
        return `
          <div class="ts-sell-card${selected ? ' is-selected' : ''}" data-sell-id="${esc(item.itemId)}" role="button" tabindex="0" aria-pressed="${selected}">
            <div class="ts-sell-card-head">
              <img src="${resolveItemIcon(item.itemId)}" alt="">
              <div class="ts-sell-card-title">
                <strong>${esc(item.name)}</strong>
                <span>${item.category === 'gear' ? 'Gear' : item.category === 'goods' ? 'Town Good' : 'Material'} · Owned: ${item.sellableQty}</span>
              </div>
            </div>
            <div class="ts-sell-card-foot">
              <span class="ts-price-tag">
                <img src="${GRAVE_MARK_URL}" width="14" height="14" alt="">
                ${item.unitPrice} ea
              </span>
              <span class="ts-qty-stepper">
                <button type="button" class="ts-qty-btn" data-step-id="${esc(item.itemId)}" data-delta="-1" aria-label="Decrease ${esc(item.name)}">−</button>
                <strong>${chosen}/${item.sellableQty}</strong>
                <button type="button" class="ts-qty-btn" data-step-id="${esc(item.itemId)}" data-delta="1" aria-label="Increase ${esc(item.name)}">+</button>
              </span>
            </div>
          </div>
        `;
      }).join('');
    }

    const summary = calculateSellSummary(p, selections);
    selCountEl.textContent = String(summary.totalCount);
    selMarksEl.textContent = String(summary.totalMarks);
    sellTriggerBtn.disabled = summary.totalCount <= 0;

    if (confirmingSell && summary.totalCount > 0) {
      confirmCountEl.textContent = String(summary.totalCount);
      confirmMarksEl.textContent = String(summary.totalMarks);
      confirmBar.hidden = false;
    } else {
      confirmingSell = false;
      confirmBar.hidden = true;
    }
  }

  function switchTab(tab: ToolShopTab): void {
    activeTab = tab;
    confirmingSell = false;
    buyTabBtn.setAttribute('aria-selected', String(tab === 'buy'));
    sellTabBtn.setAttribute('aria-selected', String(tab === 'sell'));
    buyPanel.hidden = tab !== 'buy';
    sellPanel.hidden = tab !== 'sell';
    setNotice('');
    if (tab === 'buy') renderBuy();
    else renderSell();
  }

  buyTabBtn.addEventListener('click', () => switchTab('buy'));
  sellTabBtn.addEventListener('click', () => switchTab('sell'));
  exitBtn.addEventListener('click', () => modal.close());

  buyGrid.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-buy-idx]');
    if (!btn) return;
    const offer = offers[Number(btn.dataset.buyIdx)];
    if (!offer) return;
    const res = await store.commit((cur) => buyToolShopItem(cur, offer));
    if (!res.ok) {
      setNotice(res.reason === 'insufficient-marks' ? 'Not enough Grave Marks.' : 'Item is out of stock.', true);
      renderWallet();
      renderBuy();
      return;
    }
    offer.stock = Math.max(0, offer.stock - 1);
    setNotice(`Bought ${offer.name} for ${offer.price} Grave Marks.`);
    renderWallet();
    renderBuy();
    onChanged();
  });

  sellGrid.addEventListener('click', (e) => {
    const stepBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-step-id]');
    if (stepBtn) {
      e.stopPropagation();
      const id = stepBtn.dataset.stepId!;
      const delta = Number(stepBtn.dataset.delta);
      const item = getSellableItems(store.state).find((s) => s.itemId === id);
      if (!item) return;
      const cur = selections[id] ?? 0;
      const next = Math.min(item.sellableQty, Math.max(0, cur + delta));
      if (next <= 0) delete selections[id];
      else selections[id] = next;
      confirmingSell = false;
      renderSell();
      return;
    }

    const card = (e.target as HTMLElement).closest<HTMLElement>('[data-sell-id]');
    if (!card) return;
    const id = card.dataset.sellId!;
    const item = getSellableItems(store.state).find((s) => s.itemId === id);
    if (!item) return;
    if ((selections[id] ?? 0) > 0) delete selections[id];
    else selections[id] = item.sellableQty;
    confirmingSell = false;
    renderSell();
  });

  selectAllBtn.addEventListener('click', () => {
    const sellable = getSellableItems(store.state);
    const allSelected = sellable.length > 0 && sellable.every((i) => (selections[i.itemId] ?? 0) >= i.sellableQty);
    selections = {};
    if (!allSelected) {
      for (const item of sellable) selections[item.itemId] = item.sellableQty;
    }
    confirmingSell = false;
    renderSell();
  });

  sellTriggerBtn.addEventListener('click', () => {
    const summary = calculateSellSummary(store.state, selections);
    if (summary.totalCount <= 0) return;
    confirmingSell = true;
    renderSell();
  });

  confirmCancelBtn.addEventListener('click', () => {
    confirmingSell = false;
    renderSell();
  });

  confirmSellBtn.addEventListener('click', async () => {
    const snapshot = { ...selections };
    const res = await store.commit((cur) => sellToolShopItems(cur, snapshot));
    if (!res.ok) {
      setNotice('Nothing valid selected to sell.', true);
      confirmingSell = false;
      renderSell();
      return;
    }
    selections = {};
    confirmingSell = false;
    setNotice(`Sold ${res.totalCount} item(s) for ${res.totalMarks} Grave Marks.`);
    renderWallet();
    renderSell();
    onChanged();
  });

  return {
    open() {
      visitCounter += 1;
      const seed = (Date.now() ^ (visitCounter * 2654435761)) >>> 0;
      offers = rollToolShopOffers(seed, 6);
      selections = {};
      confirmingSell = false;
      renderWallet();
      switchTab(activeTab);
      if (!modal.open) modal.showModal();
    },
    close() {
      if (modal.open) modal.close();
    },
    get isOpen() {
      return modal.open;
    },
  };
}
