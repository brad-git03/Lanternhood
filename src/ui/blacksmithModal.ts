import { getItemIconUrl, GRAVE_MARK_URL, MENU_ICON_URLS } from '../game/assets';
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
  MAX_TEMPER_LEVEL,
  salvageGear,
  salvageYieldForItem,
  temperCostForLevel,
  temperSuccessPct,
} from '../sim/blacksmith';
import { EQUIPMENT_BY_ID, formatEquipStats, type EquipKind } from '../sim/equipment';
import { getItemMeta } from '../sim/monsters';
import { availableEquipCount } from '../sim/progression';
import type { GoodsId } from '../sim/townWork';
import './craftModals.css';

type BlacksmithTab = 'forge' | 'upgrade' | 'salvage';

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

const ANVIL_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h16l-2 4H7L4 9Z"/><path d="M9 13v4l-2 3h10l-2-3v-4"/><path d="M2 9h2"/></svg>`;

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Icon URL for any item: its own icon, the equipment art it borrows, or the bag. */
export function resolveGearIcon(itemId: string): string {
  const direct = getItemIconUrl(itemId);
  if (direct) return direct;
  const equip = EQUIPMENT_BY_ID[itemId];
  if (equip) {
    const mapped = EQUIPMENT_ART[itemId] ?? EQUIPMENT_KIND_ART[equip.kind];
    const eqUrl = getItemIconUrl(mapped);
    if (eqUrl) return eqUrl;
  }
  return MENU_ICON_URLS.bag;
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
): ModalHandle {
  const host = document.createElement('div');
  host.innerHTML = `
    <dialog id="blacksmith-modal" class="tool-shop-dialog craft-dialog" aria-labelledby="bs-title">
      <div class="ts-frame">
        <header class="ts-header">
          <div class="ts-title-group">
            <span class="ts-badge-icon">${ANVIL_SVG}</span>
            <div>
              <h2 id="bs-title">Blacksmith Forgery</h2>
              <p class="ts-subtitle">Forge gear, temper equipment up to +5, or salvage spare items.</p>
            </div>
          </div>
          <div class="ts-wallet-pill">
            <img src="${GRAVE_MARK_URL}" width="20" height="20" alt="">
            <strong id="bs-marks">0</strong>
            <span>Marks</span>
          </div>
        </header>

        <nav class="ts-menu-bar" style="grid-template-columns: repeat(4, minmax(0, 1fr));" role="tablist" aria-label="Blacksmith options">
          <button id="bs-tab-forge" type="button" role="tab" class="ts-menu-btn" aria-selected="true">Forge</button>
          <button id="bs-tab-upgrade" type="button" role="tab" class="ts-menu-btn" aria-selected="false">Upgrade</button>
          <button id="bs-tab-salvage" type="button" role="tab" class="ts-menu-btn" aria-selected="false">Salvage</button>
          <button id="bs-btn-exit" type="button" class="ts-menu-btn is-exit">Exit</button>
        </nav>

        <div id="bs-notice" class="ts-notice" role="status" aria-live="polite"></div>

        <section id="bs-forge-panel" class="ts-panel"><div id="bs-forge-grid" class="craft-grid"></div></section>
        <section id="bs-upgrade-panel" class="ts-panel" hidden>
          <label class="craft-boost-label">
            <input id="bs-boost-check" type="checkbox">
            <span>Use Crystal Boost (+15% Upgrade Success Chance)</span>
          </label>
          <div id="bs-upgrade-grid" class="craft-grid"></div>
        </section>
        <section id="bs-salvage-panel" class="ts-panel" hidden><div id="bs-salvage-grid" class="craft-grid"></div></section>
      </div>
    </dialog>
  `;
  appRoot.appendChild(host);

  const modal = host.querySelector<HTMLDialogElement>('#blacksmith-modal')!;
  const marksEl = host.querySelector<HTMLElement>('#bs-marks')!;
  const noticeEl = host.querySelector<HTMLElement>('#bs-notice')!;
  const tabForge = host.querySelector<HTMLButtonElement>('#bs-tab-forge')!;
  const tabUpgrade = host.querySelector<HTMLButtonElement>('#bs-tab-upgrade')!;
  const tabSalvage = host.querySelector<HTMLButtonElement>('#bs-tab-salvage')!;
  const exitBtn = host.querySelector<HTMLButtonElement>('#bs-btn-exit')!;
  const forgePanel = host.querySelector<HTMLElement>('#bs-forge-panel')!;
  const upgradePanel = host.querySelector<HTMLElement>('#bs-upgrade-panel')!;
  const salvagePanel = host.querySelector<HTMLElement>('#bs-salvage-panel')!;
  const forgeGrid = host.querySelector<HTMLElement>('#bs-forge-grid')!;
  const upgradeGrid = host.querySelector<HTMLElement>('#bs-upgrade-grid')!;
  const salvageGrid = host.querySelector<HTMLElement>('#bs-salvage-grid')!;
  const boostCheck = host.querySelector<HTMLInputElement>('#bs-boost-check')!;

  let activeTab: BlacksmithTab = 'forge';

  function setNotice(msg: string, isError = false): void {
    noticeEl.textContent = msg;
    noticeEl.classList.toggle('is-error', isError);
  }

  function renderForge(): void {
    const p = store.state;
    forgeGrid.innerHTML = FORGE_RECIPES.map((r) => {
      const pct = forgeSuccessPct(p, r);
      const pity = p.forgePity[r.id] ?? 0;
      const can = canAffordForge(p, r);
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
        <article class="craft-card">
          <div class="ts-offer-top">
            <div class="ts-icon-box"><img src="${resolveGearIcon(r.itemId)}" alt=""></div>
            <div class="ts-offer-meta">
              <h3 class="ts-offer-name">${esc(r.name)}</h3>
              <span class="ts-offer-cat">Tier ${r.tier}</span>
              <p class="ts-offer-summary">${esc(forgeRecipeSummary(r))}</p>
            </div>
          </div>
          <div class="craft-ing-list">${chips.join('')}</div>
          <div class="ts-offer-foot">
            <span class="craft-rate-pill">${pct}%${pity > 0 ? ` (+${pity}% pity)` : ''}</span>
            <button type="button" class="ts-buy-btn" data-forge-id="${r.id}" ${can ? '' : 'disabled'}>Forge</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderUpgrade(): void {
    const p = store.state;
    const boost = boostCheck.checked;
    const ownedGear = Object.keys(p.items)
      .filter((id) => (p.items[id] ?? 0) > 0 && Boolean(EQUIPMENT_BY_ID[id]))
      .sort((a, b) => EQUIPMENT_BY_ID[a].name.localeCompare(EQUIPMENT_BY_ID[b].name));

    if (ownedGear.length === 0) {
      upgradeGrid.innerHTML = `<p class="ts-empty-state">No equipment owned to upgrade.</p>`;
      return;
    }

    upgradeGrid.innerHTML = ownedGear.map((id) => {
      const eq = EQUIPMENT_BY_ID[id];
      const level = p.itemTemper[id] ?? 0;
      const cost = temperCostForLevel(level);
      if (!cost) {
        return `
          <article class="craft-card">
            <div class="ts-offer-top">
              <div class="ts-icon-box"><img src="${resolveGearIcon(id)}" alt=""></div>
              <div class="ts-offer-meta">
                <h3 class="ts-offer-name">${esc(eq.name)} +${MAX_TEMPER_LEVEL}</h3>
                <span class="ts-offer-cat">Max Temper</span>
                <p class="ts-offer-summary">${esc(formatEquipStats(eq.stats))}</p>
              </div>
            </div>
            <div class="ts-offer-foot"><span class="craft-rate-pill">+50% Stats</span><button type="button" class="ts-buy-btn" disabled>Maxed</button></div>
          </article>
        `;
      }
      const pct = temperSuccessPct(level, boost);
      const can = canAffordTemper(p, id, boost);
      const needCyan = cost.cyanCrystal + (boost && cost.boostCrystal === 'cyan' ? 1 : 0);
      const needPurple = cost.purpleCrystal + (boost && cost.boostCrystal === 'purple' ? 1 : 0);
      const chips: string[] = [
        `<span class="craft-ing-chip${p.marks < cost.marks ? ' is-short' : ''}">${cost.marks} Marks</span>`,
        ...(needCyan > 0 ? [`<span class="craft-ing-chip${p.materials.cyanCrystal < needCyan ? ' is-short' : ''}">Cyan ${p.materials.cyanCrystal}/${needCyan}</span>`] : []),
        ...(needPurple > 0 ? [`<span class="craft-ing-chip${p.materials.purpleCrystal < needPurple ? ' is-short' : ''}">Purple ${p.materials.purpleCrystal}/${needPurple}</span>`] : []),
        ...Object.entries(cost.items).map(([matId, need]) => {
          const have = p.items[matId] ?? 0;
          return `<span class="craft-ing-chip${have < need ? ' is-short' : ''}">${esc(getItemMeta(matId).name)} ${have}/${need}</span>`;
        }),
      ];
      return `
        <article class="craft-card">
          <div class="ts-offer-top">
            <div class="ts-icon-box"><img src="${resolveGearIcon(id)}" alt=""></div>
            <div class="ts-offer-meta">
              <h3 class="ts-offer-name">${esc(eq.name)}${level > 0 ? ` +${level}` : ''}</h3>
              <span class="ts-offer-cat">Next: +${cost.targetLevel} (+${cost.targetLevel * 10}% stats)</span>
              <p class="ts-offer-summary">${esc(formatEquipStats(eq.stats))}</p>
            </div>
          </div>
          <div class="craft-ing-list">${chips.join('')}</div>
          <div class="ts-offer-foot">
            <span class="craft-rate-pill">${pct}% Chance</span>
            <button type="button" class="ts-buy-btn" data-temper-id="${esc(id)}" ${can ? '' : 'disabled'}>Upgrade</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderSalvage(): void {
    const p = store.state;
    const spareGear = Object.keys(p.items)
      .filter((id) => Boolean(EQUIPMENT_BY_ID[id]) && !p.favoriteItems[id] && availableEquipCount(p, id) > 0)
      .sort((a, b) => EQUIPMENT_BY_ID[a].name.localeCompare(EQUIPMENT_BY_ID[b].name));

    if (spareGear.length === 0) {
      salvageGrid.innerHTML = `<p class="ts-empty-state">No spare gear to salvage. Equipped and Favorite items are protected.</p>`;
      return;
    }

    salvageGrid.innerHTML = spareGear.map((id) => {
      const eq = EQUIPMENT_BY_ID[id];
      const spare = availableEquipCount(p, id);
      const y = salvageYieldForItem(id);
      return `
        <article class="craft-card">
          <div class="ts-offer-top">
            <div class="ts-icon-box"><img src="${resolveGearIcon(id)}" alt=""></div>
            <div class="ts-offer-meta">
              <h3 class="ts-offer-name">${esc(eq.name)} (×${spare})</h3>
              <span class="ts-offer-cat">${eq.kind}</span>
              <p class="ts-offer-summary">Yield: ${y.scrap} Scrap${y.woodLog ? `, ${y.woodLog} Wood` : ''}, ${y.marks} Marks</p>
            </div>
          </div>
          <div class="ts-offer-foot">
            <span class="ts-price-tag"><img src="${GRAVE_MARK_URL}" width="15" height="15" alt="">+${y.marks}</span>
            <button type="button" class="ts-buy-btn" data-salvage-id="${esc(id)}">Salvage 1</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function render(): void {
    marksEl.textContent = String(store.state.marks);
    if (activeTab === 'forge') renderForge();
    else if (activeTab === 'upgrade') renderUpgrade();
    else renderSalvage();
  }

  function switchTab(tab: BlacksmithTab): void {
    activeTab = tab;
    tabForge.setAttribute('aria-selected', String(tab === 'forge'));
    tabUpgrade.setAttribute('aria-selected', String(tab === 'upgrade'));
    tabSalvage.setAttribute('aria-selected', String(tab === 'salvage'));
    forgePanel.hidden = tab !== 'forge';
    upgradePanel.hidden = tab !== 'upgrade';
    salvagePanel.hidden = tab !== 'salvage';
    setNotice('');
    render();
  }

  tabForge.addEventListener('click', () => switchTab('forge'));
  tabUpgrade.addEventListener('click', () => switchTab('upgrade'));
  tabSalvage.addEventListener('click', () => switchTab('salvage'));
  exitBtn.addEventListener('click', () => modal.close());
  boostCheck.addEventListener('change', () => render());

  forgeGrid.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-forge-id]');
    if (!btn) return;
    const recipeId = btn.dataset.forgeId!;
    const res = await store.commit((cur) => attemptForge(cur, recipeId, Math.random()));
    if (!res.ok) {
      setNotice('Missing required materials or Grave Marks.', true);
      return;
    }
    const name = EQUIPMENT_BY_ID[res.itemId]?.name ?? res.itemId;
    setNotice(
      res.succeeded
        ? `Success (${res.chancePct}%)! Forged ${name}.`
        : `Forge failed (${res.chancePct}%). +10% pity added & 50% drops refunded.`,
      !res.succeeded,
    );
    render();
    onChanged();
  });

  upgradeGrid.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-temper-id]');
    if (!btn) return;
    const itemId = btn.dataset.temperId!;
    const res = await store.commit((cur) => attemptTemper(cur, itemId, Math.random(), boostCheck.checked));
    if (!res.ok) {
      setNotice('Missing required materials, crystals, or Grave Marks.', true);
      return;
    }
    const name = EQUIPMENT_BY_ID[itemId]?.name ?? itemId;
    setNotice(
      res.succeeded
        ? `Upgrade succeeded (${res.chancePct}%)! ${name} is now +${res.newLevel}.`
        : `Upgrade failed (${res.chancePct}%). ${name} remains safely at +${res.newLevel}.`,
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
    setNotice(`Salvaged for ${res.scrap} Rusted Scrap${res.woodLog ? `, ${res.woodLog} Wood Log` : ''} and ${res.marks} Marks.`);
    render();
    onChanged();
  });

  return {
    open() {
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
