import expManual from '../../assets/ui/items/exp-manual.png';
import dropManual from '../../assets/ui/items/drop-manual.png';
import { getItemIconUrl, GOLD_COIN_URL, GRAVE_MARK_URL, MENU_ICON_URLS, SKILL_ICONS } from '../game/assets';
import type { createManualClock } from '../game/manualClock';
import type { ProgressionStore } from '../game/save';
import { MANUAL_KINDS, type ManualKind, type ManualTier } from '../sim/manuals';
import { workerPortrait } from '../game/workerArt';
import { activeWorkers, SITE_BY_ID, TRAIT_BY_ID, WORK_MAPS, workerCapacity, WORKER_KIND_LABELS } from '../sim/workers';
import { getDevConfig, onDevConfigChange } from '../sim/devConfig';
import { currentTroopCount, isShopClassListed, isShopHeroUnlocked, offerStock, troopLimit } from '../sim/shop';
import {
  buyShopOffer, isStackable, MANUAL_LABELS, SHOP_CATALOG, SHOP_CATEGORIES, SHOP_CURRENCY_LABELS, SHOP_FILTERS,
  shopCurrency, shopOwned,
  type ShopCategory, type ShopOffer,
} from '../sim/shopCatalog';
import './shop.css';

const MANUAL_ART = { exp: expManual, drop: dropManual };
const CATEGORY_ART: Record<ShopCategory, string> = {
  Class: MENU_ICON_URLS.troops,
  Workers: MENU_ICON_URLS.worker,
  Equipments: getItemIconUrl('watchmans-shortsword')!,
  Materials: getItemIconUrl('red-herb')!,
  Bonus: expManual,
};

const ERROR_MESSAGES: Record<string, string> = {
  'insufficient-marks': 'Not enough Grave Marks.',
  'insufficient-gold': 'Not enough Gold.',
  'troop-limit-reached': 'Party capacity is full.',
  'worker-limit-reached': 'Worker capacity is full. Fire a worker or wait for a contract to end.',
  'out-of-stock': 'This recruit is already owned or sold out.',
  'rank-locked': 'Increase your Adventurer Rank to recruit this class.',
  'invalid-quantity': 'Choose a valid quantity.',
  'unknown-offer': 'This item is unavailable.',
};

const number = (value: number) => value.toLocaleString();
const img = (src: string) => `<img src="${src}" alt="" draggable="false">`;
const coin = img(GRAVE_MARK_URL);
const goldCoin = img(GOLD_COIN_URL);
const priceChip = (price: number, currency: ReturnType<typeof shopCurrency>, showLabel = false) =>
  `${currency === 'gold' ? goldCoin : coin}<span>${number(price)}${showLabel ? ` ${SHOP_CURRENCY_LABELS[currency]}` : ''}</span>`;
const priceLabel = (price: number, currency: ReturnType<typeof shopCurrency>) =>
  `${number(price)} ${SHOP_CURRENCY_LABELS[currency]}`;
const offerArt = (offer: ShopOffer, size = 48) => offer.category === 'Workers' ? workerPortrait(offer.kind, size, 'll-worker-art') : img(
  offer.category === 'Bonus' ? MANUAL_ART[offer.kind]
    : offer.category === 'Class' ? SKILL_ICONS[offer.icon]
      : getItemIconUrl(offer.id) ?? MENU_ICON_URLS.bag,
);
const stats = (offer: ShopOffer) => offer.chips.map((chip) => `<span>${chip}</span>`).join('');
const stepper = `
  <div class="ll-shop-stepper" data-stackable role="group" aria-label="Quantity">
    <button type="button" data-qty="-1" aria-label="Decrease quantity">−</button>
    <output data-quantity aria-label="Quantity">1</output>
    <button type="button" data-qty="1" aria-label="Increase quantity">+</button>
  </div>`;
const buy = `<button class="ll-shop-buy" data-action="buy" type="button"></button>`;
const balance = `
  <div class="ll-shop-balance">
    <div class="ll-shop-pill" title="Gold" aria-label="Gold">${goldCoin}<span>Gold</span><strong data-gold></strong></div>
    <div class="ll-shop-pill" title="Grave Marks" aria-label="Grave Marks">${coin}<span>Grave Marks</span><strong data-marks></strong></div>
    <div class="ll-shop-pill" aria-label="Party capacity">${img(MENU_ICON_URLS.troops)}<span>Party Capacity</span><strong data-capacity></strong></div>
    <div class="ll-shop-pill" aria-label="Worker capacity">${img(MENU_ICON_URLS.worker)}<span>Worker Capacity</span><strong data-worker-capacity></strong></div>
  </div>`;
const manualPills = () => MANUAL_KINDS.map((kind) => `
  <span class="ll-shop-pill ll-manual-pill" data-manual="${kind}" hidden>
    ${img(MANUAL_ART[kind])}<span class="ll-manual-label">${MANUAL_LABELS[kind]}</span>
    <time></time>
  </span>`).join('');

export function mountShop(
  store: ProgressionStore,
  clock: ReturnType<typeof createManualClock>,
  isPartyLocked: () => boolean = () => false,
): void {
  const host = document.createElement('div');
  host.innerHTML = `
    <dialog id="shop-modal" class="ll-shop" aria-labelledby="shop-title">
      <div class="ll-shop-frame">
        <header class="ll-shop-header">
          <div class="ll-shop-title">${img(MENU_ICON_URLS.shop)}<h2 id="shop-title">Shop</h2></div>
          ${balance}
          <button type="button" class="ll-shop-square" data-action="close" aria-label="Close Shop">×</button>
        </header>
        <aside class="ll-shop-nav">
          <div class="ll-shop-nav-links">
          <nav class="ll-shop-categories" aria-label="Shop categories">
            ${SHOP_CATEGORIES.map((category) => `<button type="button" data-category="${category}">
              ${img(CATEGORY_ART[category])}<span>${category}</span>
            </button>`).join('')}
          </nav>
          <div class="ll-shop-filters" role="group" aria-label="Filter items" hidden></div>
          </div>
          <div class="ll-shop-status">
            ${balance}
            <meter min="0" aria-label="Party capacity used" data-party-meter></meter>
            <meter min="0" aria-label="Worker capacity used" data-worker-meter></meter>
          </div>
        </aside>
        <section class="ll-shop-stock" aria-label="Shop stock">
          <div class="ll-shop-stock-heading"><h3 data-section></h3><span data-offer-count></span></div>
          <ul class="ll-shop-grid" aria-label="Items"></ul>
        </section>
        <aside class="ll-shop-inspector" aria-label="Selected item">
          <div class="ll-shop-detail">
            <div class="ll-shop-preview" data-detail-art></div>
            <h3 data-detail-name></h3>
            <div class="ll-shop-chips" data-detail-stats></div>
            <div class="ll-shop-controls">${stepper}${buy}</div>
          </div>
          <section class="ll-shop-manuals" aria-label="Active manuals">
            <h3>Active Manuals</h3>
            <div class="ll-manual-list">${manualPills()}<span data-no-manuals>None active</span></div>
          </section>
        </aside>
        <div class="ll-shop-dock" aria-label="Purchase controls">
          <div class="ll-shop-dock-item" data-dock-item></div>
          ${stepper}${buy}
          <button type="button" class="ll-shop-square" data-action="info" aria-label="Item details" aria-haspopup="dialog">i</button>
        </div>
      </div>
    </dialog>
    <dialog class="ll-shop-pop ll-shop-sheet" aria-labelledby="ll-shop-sheet-title">
      <header><h3 id="ll-shop-sheet-title">Item Details</h3>
        <button type="button" class="ll-shop-square" aria-label="Close details" data-action="close">×</button>
      </header>
      <div class="ll-shop-detail">
        <div class="ll-shop-preview" data-detail-art></div>
        <h3 data-detail-name></h3>
        <div class="ll-shop-chips" data-detail-stats></div>
        <div class="ll-shop-controls">${stepper}${buy}</div>
      </div>
      <section class="ll-shop-manuals" aria-label="Active manuals">
        <h3>Active Manuals</h3>
        <div class="ll-manual-list">${manualPills()}<span data-no-manuals>None active</span></div>
      </section>
    </dialog>
    <dialog class="ll-shop-pop ll-shop-confirm" aria-labelledby="ll-shop-confirm-title">
      <header><h3 id="ll-shop-confirm-title">Confirm Purchase</h3></header>
      <div class="ll-shop-order"></div>
      <footer>
        <button type="button" data-action="cancel" autofocus>Cancel</button>
        <button type="button" class="ll-shop-buy" data-action="confirm">Confirm</button>
      </footer>
    </dialog>
    <dialog class="ll-shop-pop ll-shop-error" aria-labelledby="ll-shop-error-title" aria-describedby="ll-shop-error-message">
      <header><h3 id="ll-shop-error-title">Purchase Blocked</h3></header>
      <p id="ll-shop-error-message"><span aria-hidden="true">!</span><strong></strong></p>
      <footer><button type="button" data-action="close" autofocus>OK</button></footer>
    </dialog>
    <dialog class="ll-shop-pop ll-shop-hired" aria-labelledby="ll-shop-hired-title">
      <header><h3 id="ll-shop-hired-title">Worker Hired</h3></header>
      <div class="ll-shop-hired-body"></div>
      <footer><button type="button" data-action="close" autofocus>OK</button></footer>
    </dialog>
    <aside class="ll-manual-widget" aria-label="Active Manuals" hidden>${manualPills()}</aside>`;
  document.body.append(host);

  const get = <T extends HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
  const all = <T extends HTMLElement>(selector: string) => host.querySelectorAll<T>(selector);
  const dialog = get<HTMLDialogElement>('.ll-shop');
  const sheet = get<HTMLDialogElement>('.ll-shop-sheet');
  const confirm = get<HTMLDialogElement>('.ll-shop-confirm');
  const error = get<HTMLDialogElement>('.ll-shop-error');
  const hired = get<HTMLDialogElement>('.ll-shop-hired');
  const widget = get('.ll-manual-widget');
  const order = get('.ll-shop-order');
  const filters = get('.ll-shop-filters');
  const grid = get('.ll-shop-grid');
  const stock = get('.ll-shop-stock');
  const opener = document.querySelector<HTMLButtonElement>('#floating-shop-btn')!;
  const confirmButton = get<HTMLButtonElement>('[data-action="confirm"]');
  let category: ShopCategory = 'Class';
  let filter = 'all';
  let selected = SHOP_CATALOG[0];
  let quantity = 1;
  let pending = false;

  function manualStatus(kind: ManualKind): string | undefined {
    const manual = clock.current()[kind];
    if (!manual) return;
    const secs = Math.ceil(manual.remainingMs / 1_000);
    return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  }

  function renderTimers(): void {
    let active = false;
    for (const kind of MANUAL_KINDS) {
      const value = manualStatus(kind);
      if (value) active = true;
      for (const pill of all(`[data-manual="${kind}"]`)) {
        pill.hidden = !value;
        if (!value) continue;
        const timer = pill.querySelector('time')!;
        if (timer.textContent === value) continue;
        timer.textContent = value;
        pill.setAttribute('aria-label', `${MANUAL_LABELS[kind]} · ${value} remaining`);
        pill.title = pill.getAttribute('aria-label')!;
      }
    }
    widget.hidden = !active;
    for (const empty of all('[data-no-manuals]')) empty.hidden = active;
  }

  function renderSelection(): void {
    for (const button of all<HTMLButtonElement>('[data-item]')) {
      button.setAttribute('aria-pressed', String(button.dataset.item === selected.id));
    }
    for (const el of all('[data-detail-art]')) el.innerHTML = offerArt(selected, 160);
    for (const el of all('[data-detail-name]')) el.textContent = selected.name;
    for (const el of all('[data-detail-stats]')) el.innerHTML = stats(selected);
    get('[data-dock-item]').innerHTML = `${offerArt(selected)}<strong>${selected.name}</strong>`;
    for (const el of all('[data-stackable]')) el.hidden = !isStackable(selected);
    renderQuantity();
  }

  function renderQuantity(): void {
    for (const el of all('[data-quantity]')) el.textContent = number(quantity);
    for (const el of all<HTMLButtonElement>('[data-qty]')) {
      el.disabled = el.dataset.qty === '-1' ? quantity <= 1 : quantity >= 999;
    }
    const cost = selected.price * quantity;
    const currency = shopCurrency(selected);
    const rankLocked = selected.category === 'Class' && !isShopHeroUnlocked(store.state, selected.id);
    const soldOut = selected.category === 'Class' && !rankLocked && offerStock(store.state, selected.id) < 1;
    for (const action of all<HTMLButtonElement>('[data-action="buy"]')) {
      if (rankLocked && selected.category === 'Class') {
        action.disabled = true;
        action.innerHTML = `🔒 Requires Rank ${selected.unlockRank}`;
        action.setAttribute('aria-label', `${selected.name} requires Adventurer Rank ${selected.unlockRank}`);
      } else if (soldOut) {
        action.disabled = true;
        action.innerHTML = 'Owned';
        action.setAttribute('aria-label', `${selected.name} already owned`);
      } else {
        action.disabled = false;
        const verb = selected.category === 'Workers' ? 'Rent' : 'Buy';
        action.innerHTML = `${verb} ${priceChip(cost, currency)}`;
        action.setAttribute('aria-label', `${verb} ${selected.name} for ${priceLabel(cost, currency)}`);
      }
    }
  }

  function badge(offer: ShopOffer): string {
    const owned = shopOwned(store.state, offer);
    if (offer.category === 'Class') {
      if (!isShopHeroUnlocked(store.state, offer.id)) return `🔒 Rank ${offer.unlockRank}`;
      return offerStock(store.state, offer.id) ? '1 Left' : 'Owned';
    }
    if (offer.category === 'Bonus') return owned ? 'Active' : 'Instant';
    if (offer.category === 'Workers') return `${number(owned)} hired`;
    return `Owned ×${number(owned)}`;
  }

  function renderStock(resetScroll = false): void {
    const config = getDevConfig();
    const offers = SHOP_CATALOG.filter((offer) => offer.category === category
      && (offer.category !== 'Class' || isShopClassListed(offer.id, config)) && (
      filter === 'all' || ('filter' in offer && offer.filter === filter)
      || (offer.category === 'Equipments' && `${offer.rarity}-${offer.filter}` === filter)
    ));
    if (!offers.includes(selected)) {
      selected = offers[0];
      quantity = 1;
    }
    get('[data-section]').textContent = SHOP_FILTERS[category].find(([id]) => id === filter && id !== 'all')?.[1] ?? category;
    get('[data-offer-count]').textContent = `${offers.length} offers`;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.item;
    grid.innerHTML = offers.map((offer) => {
      const rankLocked = offer.category === 'Class' && !isShopHeroUnlocked(store.state, offer.id);
      const currency = shopCurrency(offer);
      const price = priceLabel(offer.price, currency);
      return `<li><button type="button" class="ll-shop-card${rankLocked ? ' is-rank-locked' : ''}" data-item="${offer.id}">
      <span class="ll-shop-card-art">${offerArt(offer)}</span>
      <strong>${offer.name}</strong>
      <span class="ll-shop-card-meta"><span class="ll-shop-price" title="${price}" aria-label="${price}">${priceChip(offer.price, currency)}</span>
        <span class="ll-shop-owned">${badge(offer)}</span></span>
    </button></li>`;
    }).join('');
    if (resetScroll) stock.scrollTop = 0;
    if (focused) grid.querySelector<HTMLElement>(`[data-item="${focused}"]`)?.focus({ preventScroll: true });
    renderSelection();
  }

  function renderNav(): void {
    for (const button of all<HTMLButtonElement>('[data-category]')) {
      button.setAttribute('aria-pressed', String(button.dataset.category === category));
    }
    filters.hidden = !SHOP_FILTERS[category].length;
    filters.innerHTML = SHOP_FILTERS[category].map(([id, label]) => `
      <button type="button" data-filter="${id}" aria-pressed="${id === filter}">${label}</button>`).join('');
  }

  function renderBalance(): void {
    const p = store.state;
    const count = currentTroopCount(p);
    const limit = troopLimit(p);
    for (const el of all('[data-gold]')) el.textContent = number(p.gold);
    for (const el of all('[data-marks]')) el.textContent = number(p.marks);
    for (const el of all('[data-capacity]')) {
      el.textContent = `${count} / ${limit}`;
      el.classList.toggle('is-full', count >= limit);
    }
    const meter = get<HTMLMeterElement>('[data-party-meter]');
    meter.max = limit;
    meter.value = count;
    const workers = activeWorkers(p.town.workers).length;
    const cap = workerCapacity(p);
    for (const el of all('[data-worker-capacity]')) {
      el.textContent = `${workers} / ${cap}`;
      el.classList.toggle('is-full', workers >= cap);
    }
    const workerMeter = get<HTMLMeterElement>('[data-worker-meter]');
    workerMeter.max = cap;
    workerMeter.value = workers;
  }

  function showHired(id: string): void {
    const w = store.state.town.workers[id];
    if (!w) return;
    const trait = w.traitId ? TRAIT_BY_ID[w.traitId] : undefined;
    const hours = Math.round((w.expiresAtMs - w.hiredAtMs) / 3_600_000);
    const mapName = WORK_MAPS.find((m) => m.id === w.mapId)?.name ?? w.mapId;
    const siteName = w.siteId ? SITE_BY_ID[w.siteId]?.name : null;
    const assignmentHint = siteName
      ? `Auto-assigned to ${mapName} · ${siteName}. Gathers continuously (including offline) until the ${hours}h contract ends.`
      : `Unlock a compatible work site, then assign them in Workers. Their ${hours}h contract runs in real time.`;
    get('.ll-shop-hired-body').innerHTML = `
      <div class="ll-shop-hired-card${trait ? ' has-trait' : ''}">
        ${workerPortrait(w.kind, 96)}
        <div>
          <strong>${w.name}</strong>
          <span>${WORKER_KIND_LABELS[w.kind]} · ${hours}h contract</span>
          ${trait
            ? `<em class="ll-shop-trait">★ ${trait.name}</em><small>${trait.description}</small>`
            : '<small>No unique trait this time.</small>'}
        </div>
      </div>
      <p class="ll-shop-hired-hint">${assignmentHint}</p>`;
    hired.showModal();
  }

  function showError(message: string): void {
    get('#ll-shop-error-message strong').textContent = message;
    error.showModal();
  }

  function requestPurchase(offer: ShopOffer, qty: number): void {
    const manuals = clock.current();
    const active = offer.category === 'Bonus' ? manuals[offer.kind] : undefined;
    const replaceTier = offer.category === 'Bonus' && active?.tier !== offer.tier ? active?.tier : undefined;
    const p = { ...store.state, manuals };
    const quote = buyShopOffer(p, offer.id, qty, replaceTier);
    if (!quote.ok) {
      showError(ERROR_MESSAGES[quote.reason] ?? 'Purchase unavailable.');
      return;
    }
    const cost = offer.price * qty;
    const currency = shopCurrency(offer);
    get('#ll-shop-confirm-title').textContent = replaceTier ? 'Replace Active Manual?'
      : offer.category === 'Workers' ? 'Confirm Rental' : 'Confirm Purchase';
    order.innerHTML = `
      <div class="ll-shop-order-item">${offerArt(offer)}<strong>${offer.name} ×${qty}</strong></div>
      <div><span>Cost</span><span class="ll-shop-price">${priceChip(cost, currency, true)}</span></div>
      <div><span>Balance after</span><span class="ll-shop-price">${priceChip(quote.state[currency], currency, true)}</span></div>
      ${replaceTier ? `<p class="ll-shop-replace">Replaces the active +${replaceTier}% tier.</p>` : ''}`;
    confirmButton.onclick = () => void commitPurchase(offer, qty, replaceTier);
    confirm.showModal();
  }

  async function commitPurchase(offer: ShopOffer, qty: number, replaceTier?: ManualTier): Promise<void> {
    if (pending) return;
    pending = true;
    for (const button of confirm.querySelectorAll('button')) button.disabled = true;
    try {
      // The shop pauses the clock. Commit older field time before applying the purchase.
      await clock.flush();
      const before = new Set(Object.keys(store.state.town.workers));
      const result = await store.commit((p) => buyShopOffer(p, offer.id, qty, replaceTier, {
        autoAddToParty: !isPartyLocked(),
      }));
      confirm.close();
      if (result.ok && offer.category === 'Workers') {
        const worker = Object.values(store.state.town.workers).find((w) => !before.has(w.id));
        if (worker) showHired(worker.id);
      }
      if (!result.ok) {
        if (result.reason === 'replace-manual') requestPurchase(offer, qty);
        else showError(ERROR_MESSAGES[result.reason] ?? 'Purchase unavailable.');
      }
    } catch {
      confirm.close();
      showError('Could not save. Try again.');
    } finally {
      pending = false;
      for (const button of confirm.querySelectorAll('button')) button.disabled = false;
    }
  }

  host.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('button');
    if (!button || button.disabled) return;
    const { action, category: tab, filter: next, item, qty } = button.dataset;
    if (tab) {
      if (tab === category) return;
      category = tab as ShopCategory;
      filter = 'all';
      renderNav();
      renderStock(true);
    } else if (next) {
      filter = next;
      for (const option of all('[data-filter]')) option.setAttribute('aria-pressed', String(option === button));
      renderStock(true);
    } else if (item) {
      const offer = SHOP_CATALOG.find((entry) => entry.id === item)!;
      if (selected !== offer) quantity = 1;
      selected = offer;
      renderSelection();
    } else if (qty) {
      quantity += Number(qty);
      renderQuantity();
    } else if (action === 'buy') {
      requestPurchase(selected, quantity);
    } else if (action === 'info') {
      sheet.showModal();
    } else if (action === 'close' || action === 'cancel') {
      button.closest('dialog')?.close();
    }
  });

  opener.addEventListener('click', () => {
    clock.pause();
    renderNav();
    renderBalance();
    renderStock();
    renderTimers();
    dialog.showModal();
  });
  dialog.addEventListener('close', () => opener.focus({ preventScroll: true }));
  confirm.addEventListener('cancel', (event) => { if (pending) event.preventDefault(); });
  const portraitLayout = window.matchMedia('(max-width: 720px) and (min-height: 501px), (max-width: 639px)');
  portraitLayout.addEventListener('change', () => {
    if (!portraitLayout.matches && sheet.open) sheet.close();
  });
  store.onChange(() => {
    if (dialog.open) {
      renderBalance();
      renderStock();
    }
    renderTimers();
  });
  onDevConfigChange(() => {
    if (dialog.open) {
      renderBalance();
      renderStock();
    }
  });
  window.setInterval(renderTimers, 200);
  renderTimers();
}

