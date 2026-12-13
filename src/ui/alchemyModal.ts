import { GRAVE_MARK_URL, MENU_ICON_URLS } from '../game/assets';
import { ITEM_NAMES } from '../game/TownView';
import type { ProgressionStore } from '../game/save';
import {
  activatePotion,
  BREW_RECIPES,
  brewPotionBatch,
  evaluateTimingGauge,
  maxBrewBatch,
  POTION_BY_ID,
  TRANSMUTE_RECIPES,
  transmuteMaterial,
  type BrewRecipe,
} from '../sim/alchemy';
import { getItemMeta } from '../sim/monsters';
import type { GoodsId } from '../sim/townWork';
import type { ModalHandle } from './blacksmithModal';
import './craftModals.css';

type AlchemyTab = 'brew' | 'transmute';

const FLASK_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6"/><path d="M10 3v5.5L5 17a3 3 0 0 0 2.6 4.5h8.8A3 3 0 0 0 19 17l-5-8.5V3"/><path d="M7.5 14h9"/></svg>`;

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function mountAlchemyModal(
  appRoot: HTMLElement,
  store: ProgressionStore,
  onChanged: () => void,
): ModalHandle {
  const host = document.createElement('div');
  host.innerHTML = `
    <dialog id="alchemy-modal" class="tool-shop-dialog craft-dialog" aria-labelledby="alch-title">
      <div class="ts-frame">
        <header class="ts-header">
          <div class="ts-title-group">
            <span class="ts-badge-icon">${FLASK_SVG}</span>
            <div>
              <h2 id="alch-title">Alchemy House</h2>
              <p class="ts-subtitle">Batch-brew potions with the timing gauge, or transmute materials.</p>
            </div>
          </div>
          <div class="ts-wallet-pill">
            <img src="${GRAVE_MARK_URL}" width="20" height="20" alt="">
            <strong id="alch-marks">0</strong>
            <span>Marks</span>
          </div>
        </header>

        <nav class="ts-menu-bar" role="tablist" aria-label="Alchemy options">
          <button id="alch-tab-brew" type="button" role="tab" class="ts-menu-btn" aria-selected="true">Brew</button>
          <button id="alch-tab-tx" type="button" role="tab" class="ts-menu-btn" aria-selected="false">Transmute</button>
          <button id="alch-btn-exit" type="button" class="ts-menu-btn is-exit">Exit</button>
        </nav>

        <div class="alch-buff-strip">
          <span>Active Elixir: <strong id="alch-active-elixir">None</strong></span>
          <span>Active Tonic: <strong id="alch-active-tonic">None</strong></span>
        </div>

        <div id="alch-notice" class="ts-notice" role="status" aria-live="polite"></div>

        <section id="alch-brew-panel" class="ts-panel">
          <div id="alch-recipe-grid" class="craft-grid"></div>
          <div class="alch-brew-stage">
            <div class="alch-batch-row">
              <div>
                <strong id="alch-selected-name">Select a potion</strong>
                <span id="alch-selected-owned" class="ts-subtitle" style="display:block;"></span>
              </div>
              <div class="alch-batch-controls">
                <span class="ts-subtitle">Batch:</span>
                <button type="button" class="ts-secondary-btn" data-batch-set="1">1</button>
                <button type="button" class="ts-secondary-btn" data-batch-set="10">10</button>
                <button type="button" class="ts-secondary-btn" data-batch-set="max">Max</button>
                <input id="alch-batch-input" class="alch-batch-input" type="number" min="1" value="1" aria-label="Batch quantity">
                <button id="alch-activate-btn" type="button" class="ts-secondary-btn">Drink 1</button>
              </div>
            </div>

            <div class="alch-gauge-wrap">
              <div id="alch-gauge-track" class="alch-gauge-track">
                <div id="alch-zone-good" class="alch-zone-good"></div>
                <div id="alch-zone-perfect" class="alch-zone-perfect"></div>
                <div id="alch-needle" class="alch-needle" style="left: 0%;"></div>
              </div>
              <div class="alch-gauge-legend">
                <span>Bad: 40% yield · Good (Green): 80% yield · Perfect (Center): 100% yield</span>
                <button id="alch-brew-action" type="button" class="ts-buy-btn">Start Brew</button>
              </div>
            </div>
          </div>
        </section>

        <section id="alch-tx-panel" class="ts-panel" hidden>
          <div id="alch-tx-grid" class="craft-grid"></div>
        </section>
      </div>
    </dialog>
  `;
  appRoot.appendChild(host);

  const modal = host.querySelector<HTMLDialogElement>('#alchemy-modal')!;
  const marksEl = host.querySelector<HTMLElement>('#alch-marks')!;
  const activeElixirEl = host.querySelector<HTMLElement>('#alch-active-elixir')!;
  const activeTonicEl = host.querySelector<HTMLElement>('#alch-active-tonic')!;
  const noticeEl = host.querySelector<HTMLElement>('#alch-notice')!;
  const tabBrew = host.querySelector<HTMLButtonElement>('#alch-tab-brew')!;
  const tabTx = host.querySelector<HTMLButtonElement>('#alch-tab-tx')!;
  const exitBtn = host.querySelector<HTMLButtonElement>('#alch-btn-exit')!;
  const brewPanel = host.querySelector<HTMLElement>('#alch-brew-panel')!;
  const txPanel = host.querySelector<HTMLElement>('#alch-tx-panel')!;
  const recipeGrid = host.querySelector<HTMLElement>('#alch-recipe-grid')!;
  const txGrid = host.querySelector<HTMLElement>('#alch-tx-grid')!;
  const selNameEl = host.querySelector<HTMLElement>('#alch-selected-name')!;
  const selOwnedEl = host.querySelector<HTMLElement>('#alch-selected-owned')!;
  const batchInput = host.querySelector<HTMLInputElement>('#alch-batch-input')!;
  const activateBtn = host.querySelector<HTMLButtonElement>('#alch-activate-btn')!;
  const zoneGood = host.querySelector<HTMLElement>('#alch-zone-good')!;
  const zonePerfect = host.querySelector<HTMLElement>('#alch-zone-perfect')!;
  const needleEl = host.querySelector<HTMLElement>('#alch-needle')!;
  const brewActionBtn = host.querySelector<HTMLButtonElement>('#alch-brew-action')!;

  let activeTab: AlchemyTab = 'brew';
  let selectedRecipe: BrewRecipe = BREW_RECIPES[0];
  let brewingActive = false;
  let needlePct = 0;
  let needleDir = 1;
  let lastFrameAt = 0;
  let rafId = 0;

  function stopGauge(): void {
    brewingActive = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    brewActionBtn.textContent = 'Start Brew';
  }

  function setNotice(msg: string, isError = false): void {
    noticeEl.textContent = msg;
    noticeEl.classList.toggle('is-error', isError);
  }

  function renderZones(): void {
    const r = selectedRecipe;
    const goodLeft = Math.max(0, r.targetCenter - r.goodHalfWidth);
    const goodWidth = Math.min(100 - goodLeft, r.goodHalfWidth * 2);
    zoneGood.style.left = `${goodLeft}%`;
    zoneGood.style.width = `${goodWidth}%`;

    const perfLeft = Math.max(0, r.targetCenter - r.perfectHalfWidth);
    const perfWidth = Math.min(100 - perfLeft, r.perfectHalfWidth * 2);
    zonePerfect.style.left = `${perfLeft}%`;
    zonePerfect.style.width = `${perfWidth}%`;
  }

  function clampBatchInput(): number {
    const max = maxBrewBatch(store.state, selectedRecipe);
    const parsed = Math.max(1, Math.floor(Number(batchInput.value) || 1));
    const clamped = max > 0 ? Math.min(max, parsed) : 1;
    batchInput.value = String(clamped);
    return clamped;
  }

  function renderBrew(): void {
    const p = store.state;
    recipeGrid.innerHTML = BREW_RECIPES.map((r) => {
      const pot = POTION_BY_ID[r.potionId];
      const max = maxBrewBatch(p, r);
      const selected = r.id === selectedRecipe.id;
      const chips: string[] = [
        `<span class="craft-ing-chip${p.marks < r.marks ? ' is-short' : ''}">${r.marks} Marks</span>`,
        ...Object.entries(r.goods).map(([g, need]) => {
          const have = p.town.goods[g as GoodsId] ?? 0;
          return `<span class="craft-ing-chip${have < (need ?? 0) ? ' is-short' : ''}">${ITEM_NAMES[g as GoodsId]} ${have}/${need}</span>`;
        }),
        ...Object.entries(r.items).map(([id, need]) => {
          const have = p.items[id] ?? 0;
          return `<span class="craft-ing-chip${have < need ? ' is-short' : ''}">${esc(getItemMeta(id).name)} ${have}/${need}</span>`;
        }),
      ];
      return `
        <article class="craft-card${selected ? ' is-selected' : ''}" data-brew-select="${r.id}" style="cursor:pointer;">
          <div class="ts-offer-top">
            <div class="ts-icon-box"><img src="${MENU_ICON_URLS.bag}" alt=""></div>
            <div class="ts-offer-meta">
              <h3 class="ts-offer-name">${esc(r.name)}</h3>
              <span class="ts-offer-cat">${pot.slot} · Max Batch: ${max}</span>
              <p class="ts-offer-summary">${esc(pot.description)}</p>
            </div>
          </div>
          <div class="craft-ing-list">${chips.join('')}</div>
        </article>
      `;
    }).join('');

    const potDef = POTION_BY_ID[selectedRecipe.potionId];
    const owned = p.items[selectedRecipe.potionId] ?? 0;
    const max = maxBrewBatch(p, selectedRecipe);
    selNameEl.textContent = `${selectedRecipe.name} (${potDef.slot})`;
    selOwnedEl.textContent = `Owned: ${owned} · Max affordable batch: ${max}`;
    activateBtn.disabled = owned <= 0 || brewingActive;
    brewActionBtn.disabled = !brewingActive && max <= 0;
    clampBatchInput();
    renderZones();
  }

  function renderTransmute(): void {
    const p = store.state;
    const outputLabel = (r: (typeof TRANSMUTE_RECIPES)[number]) =>
      r.outputType === 'cyanCrystal' ? 'Cyan Crystal'
        : r.outputType === 'purpleCrystal' ? 'Purple Crystal'
          : getItemMeta(r.outputId).name;
    txGrid.innerHTML = TRANSMUTE_RECIPES.map((r) => {
      const have = r.inputGoodsId ? (p.town.goods[r.inputGoodsId] ?? 0) : (p.items[r.inputItemId ?? ''] ?? 0);
      const inputName = r.inputGoodsId ? (ITEM_NAMES[r.inputGoodsId] ?? r.inputGoodsId) : getItemMeta(r.inputItemId ?? '').name;
      const can = have >= r.inputQty && p.marks >= r.marks;
      return `
        <article class="craft-card">
          <div class="ts-offer-top">
            <div class="ts-icon-box"><img src="${MENU_ICON_URLS.bag}" alt=""></div>
            <div class="ts-offer-meta">
              <h3 class="ts-offer-name">${esc(r.name)}</h3>
              <span class="ts-offer-cat">${r.inputGoodsId ? 'Town Goods' : 'Transmute'}</span>
              <p class="ts-offer-summary">${r.inputQty}× ${esc(inputName)} + ${r.marks} Marks → ${r.outputQty}× ${esc(outputLabel(r))}</p>
            </div>
          </div>
          <div class="craft-ing-list">
            <span class="craft-ing-chip${have < r.inputQty ? ' is-short' : ''}">${esc(inputName)} ${have}/${r.inputQty}</span>
            <span class="craft-ing-chip${p.marks < r.marks ? ' is-short' : ''}">${r.marks} Marks</span>
          </div>
          <div class="ts-offer-foot">
            <span></span>
            <button type="button" class="ts-buy-btn" data-tx-id="${r.id}" ${can ? '' : 'disabled'}>Transmute</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function render(): void {
    const p = store.state;
    marksEl.textContent = String(p.marks);
    activeElixirEl.textContent = p.activeElixir ? (POTION_BY_ID[p.activeElixir]?.name ?? p.activeElixir) : 'None';
    activeTonicEl.textContent = p.activeTonic ? (POTION_BY_ID[p.activeTonic]?.name ?? p.activeTonic) : 'None';
    if (activeTab === 'brew') renderBrew();
    else renderTransmute();
  }

  function stepNeedle(now: number): void {
    if (!brewingActive) return;
    const dt = Math.min(0.05, (now - lastFrameAt) / 1000);
    lastFrameAt = now;
    needlePct += needleDir * selectedRecipe.needleSpeed * 100 * dt;
    if (needlePct >= 100) {
      needlePct = 100;
      needleDir = -1;
    } else if (needlePct <= 0) {
      needlePct = 0;
      needleDir = 1;
    }
    needleEl.style.left = `${needlePct.toFixed(2)}%`;
    rafId = requestAnimationFrame(stepNeedle);
  }

  async function finishBrew(): Promise<void> {
    const pos = needlePct;
    stopGauge();
    const batch = clampBatchInput();
    const rating = evaluateTimingGauge(pos, selectedRecipe);
    const res = await store.commit((cur) => brewPotionBatch(cur, selectedRecipe.id, batch, rating, Math.random()));
    if (!res.ok) {
      setNotice('Not enough ingredients or Grave Marks for that batch.', true);
      render();
      return;
    }
    const label = rating === 'perfect' ? 'PERFECT!' : rating === 'good' ? 'GOOD!' : 'BAD...';
    setNotice(`${label} (${res.yieldPct}% yield) — Brewed ${res.yieldQty} / ${batch} ${selectedRecipe.name}.`, rating === 'bad');
    render();
    onChanged();
  }

  function startBrew(): void {
    if (maxBrewBatch(store.state, selectedRecipe) <= 0) return;
    clampBatchInput();
    brewingActive = true;
    needlePct = 0;
    needleDir = 1;
    lastFrameAt = performance.now();
    needleEl.style.left = '0%';
    brewActionBtn.textContent = 'Stop & Brew!';
    setNotice('Hit Stop & Brew (or Space) when the vertical line enters the green box!');
    render();
    rafId = requestAnimationFrame(stepNeedle);
  }

  function switchTab(tab: AlchemyTab): void {
    stopGauge();
    activeTab = tab;
    tabBrew.setAttribute('aria-selected', String(tab === 'brew'));
    tabTx.setAttribute('aria-selected', String(tab === 'transmute'));
    brewPanel.hidden = tab !== 'brew';
    txPanel.hidden = tab !== 'transmute';
    setNotice('');
    render();
  }

  tabBrew.addEventListener('click', () => switchTab('brew'));
  tabTx.addEventListener('click', () => switchTab('transmute'));
  exitBtn.addEventListener('click', () => {
    stopGauge();
    modal.close();
  });
  modal.addEventListener('close', () => stopGauge());

  recipeGrid.addEventListener('click', (e) => {
    if (brewingActive) return;
    const card = (e.target as HTMLElement).closest<HTMLElement>('[data-brew-select]');
    if (!card) return;
    const found = BREW_RECIPES.find((r) => r.id === card.dataset.brewSelect);
    if (!found) return;
    selectedRecipe = found;
    setNotice('');
    render();
  });

  brewPanel.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-batch-set]');
    if (!btn || brewingActive) return;
    const max = Math.max(1, maxBrewBatch(store.state, selectedRecipe));
    const mode = btn.dataset.batchSet;
    batchInput.value = mode === 'max' ? String(max) : String(Math.min(max, Number(mode)));
  });

  brewActionBtn.addEventListener('click', () => {
    if (brewingActive) void finishBrew();
    else startBrew();
  });

  modal.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && brewingActive) {
      e.preventDefault();
      void finishBrew();
    }
  });

  activateBtn.addEventListener('click', async () => {
    const res = await store.commit((cur) => activatePotion(cur, selectedRecipe.potionId));
    if (!res.ok) return;
    setNotice(`Activated ${selectedRecipe.name}!`);
    render();
    onChanged();
  });

  txGrid.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-tx-id]');
    if (!btn) return;
    const res = await store.commit((cur) => transmuteMaterial(cur, btn.dataset.txId!, 1));
    if (!res.ok) {
      setNotice('Missing materials or Grave Marks.', true);
      return;
    }
    setNotice('Transmutation complete!');
    render();
    onChanged();
  });

  return {
    open() {
      stopGauge();
      switchTab(activeTab);
      if (!modal.open) modal.showModal();
    },
    close() {
      stopGauge();
      if (modal.open) modal.close();
    },
    get isOpen() {
      return modal.open;
    },
  };
}
