import randomClassBoxIcon from '../../assets/ui/items/random-class-box.png';
import randomExclusiveClassBoxIcon from '../../assets/ui/items/random-exclusive-class-box.png';
import { rollRandomClassBox } from '../auth/mailService';
import { CHARACTERS, type CharacterId } from '../sim/characters';
import { classBoxCharacterId, classBoxItemName, isRandomClassBox } from '../sim/classBoxCatalog';
import { classBoxTier, creditRandomClassBox, openNamedClassBox } from '../sim/classBoxes';
import cyanIcon from '../../assets/ui/cyan-crystal-icon.png';
import purpleIcon from '../../assets/ui/purple-crystal-icon.png';
import { getItemIconUrl, GOLD_COIN_URL, GRAVE_MARK_URL, MENU_ICON_URLS } from '../game/assets';
import type { ProgressionStore } from '../game/save';
import { activatePotion, POTION_BY_ID } from '../sim/alchemy';
import { formatEquipClassRestriction, getEquipmentDef, type EquipKind } from '../sim/equipment';
import { formatRandomOption, type RandomOption } from '../sim/randomOptions';
import { getItemMeta } from '../sim/monsters';
import { clearNewItems, setRaidsDisabled, sortNewestFirst, toggleFavoriteItem } from '../sim/progression';
import { raidSafeRemainingMs } from '../sim/raids';
import { activePartyLimit } from '../sim/shop';
import { getTreasureChest } from '../sim/treasureChestCatalog';
import { UI_ICONS } from './icons';
import { mountTreasureChests, treasureChestControls } from './treasureChestModal';
import { mountTroopsPanel, troopsPanelMarkup } from './troopsPanel';
import './inventory.css';
import './troopsPanel.css';

type BagCategory = 'materials' | 'gear';
type BagFilter = 'all' | BagCategory;
type RaidFilter = 'all' | 'victory' | 'defeat';

interface BagItem {
  id: string;
  category: BagCategory;
  name: string;
  quantity: number;
  label: string;
  description: string;
  tone: string;
  art: string;
  randomOptions?: readonly RandomOption[];
}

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

const RAIDS_SVG = UI_ICONS.raidShield;

export function mountBagAndLogs(
  store: ProgressionStore,
  textures: Phaser.Textures.TextureManager,
  isPartyLocked: () => boolean = () => false,
): () => void {
  const modals = document.createElement('div');
  modals.innerHTML = `
    <dialog id="raid-logs-modal" class="dungeon-dialog bag-shop-dialog" aria-labelledby="raid-logs-title">
      <div class="scroll-sheet">
      <div class="bs-header">
        <div class="bs-title-group">
          <span class="bs-header-icon">${RAIDS_SVG}</span>
          <div>
            <h2 id="raid-logs-title">Raid Logs</h2>
            <p class="bs-subtitle">Defense history for Emberstead, victories, and plundered loot.</p>
          </div>
        </div>
        <button id="raid-logs-close" class="skills-close" type="button" aria-label="Close Raid Logs">×</button>
      </div>
      <div class="bs-wallet-strip">
        <div class="crystal-pill"><strong id="raid-logs-total">0</strong><span>Total</span></div>
        <div class="crystal-pill"><strong id="raid-logs-wins" class="raid-win-text">0</strong><span>Victories</span></div>
        <div class="crystal-pill"><strong id="raid-logs-losses" class="raid-loss-text">0</strong><span>Defeats</span></div>
        <span id="raid-logs-safe" class="bs-total-pill"></span>
        <label class="raid-toggle-pill">
          <input id="raid-logs-disable-toggle" type="checkbox">
          <span>Disable Raids</span>
        </label>
      </div>
      <div class="bs-filters" role="tablist" aria-label="Filter raid logs">
        <button type="button" role="tab" data-raid-filter="all" aria-selected="true">All</button>
        <button type="button" role="tab" data-raid-filter="victory" aria-selected="false">Victories</button>
        <button type="button" role="tab" data-raid-filter="defeat" aria-selected="false">Defeats</button>
      </div>
      <div class="bs-body">
        <ul id="raid-logs-list" class="raid-logs-list" aria-live="polite"></ul>
      </div>
      <div class="bs-footer">
        <p class="muted small">Shows up to the 30 most recent Home Raids.</p>
        <button id="raid-logs-done" type="button">Close</button>
      </div>
      </div>
    </dialog>

    ${troopsPanelMarkup}

    <dialog id="bag-modal" class="inventory-dialog" aria-labelledby="bag-title">
      <div class="inventory-frame">
        <header class="inventory-header">
          <img src="${MENU_ICON_URLS.bag}" width="40" height="40" alt="">
          <h2 id="bag-title">Adventurer's Bag</h2>
          <button id="bag-close" type="button" aria-label="Close Bag">×</button>
        </header>
        <div class="inventory-body">
          <div class="inventory-filters" role="group" aria-label="Bag categories">
            <button type="button" data-bag-filter="all" aria-pressed="true">All</button>
            <button type="button" data-bag-filter="gear" aria-pressed="false">Gear</button>
            <button type="button" data-bag-filter="materials" aria-pressed="false">Materials</button>
          </div>
          <ul id="bag-grid" class="bag-grid" aria-label="Inventory items"></ul>
          <section id="bag-inspector" class="inventory-inspector" aria-label="Item details" aria-live="polite">
            <div id="bag-preview" class="inventory-preview" aria-hidden="true"></div>
            <div class="inventory-detail">
              <p id="bag-item-type" class="inventory-type"></p>
              <h3 id="bag-item-name"></h3>
              <p id="bag-item-description"></p>
              <p id="bag-item-quantity" class="inventory-owned"></p>
              <button id="bag-favorite-btn" type="button" class="equip-mini-btn" hidden>★ Favorite</button>
              <button id="bag-open-class-box-btn" type="button" class="equip-mini-btn" hidden>Use</button>
              <p id="bag-box-status" role="status" hidden></p>
              <button id="bag-use-potion-btn" type="button" class="equip-mini-btn" hidden>Drink Potion</button>
              ${treasureChestControls}
            </div>
          </section>
        </div>
        <footer class="inventory-wallet" aria-label="Bag totals">
          <span><img src="${GOLD_COIN_URL}" width="20" height="20" alt=""><strong id="bag-gold">0</strong> Gold</span>
          <span><img src="${GRAVE_MARK_URL}" width="20" height="20" alt=""><strong id="bag-marks">0</strong> Grave Marks</span>
          <span><img src="${cyanIcon}" width="20" height="20" alt=""><strong id="bag-cyan">0</strong> Cyan</span>
          <span><img src="${purpleIcon}" width="20" height="20" alt=""><strong id="bag-purple">0</strong> Purple</span>
          <span id="bag-total-count">0 items</span>
        </footer>
      </div>
    </dialog>

  `;
  document.body.appendChild(modals);

  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const raidsBtn = $<HTMLButtonElement>('floating-raids-btn');
  const raidsBadge = $('floating-raids-badge');
  const troopsBtn = $<HTMLButtonElement>('floating-troops-btn');
  const troopsBadge = $('floating-troops-badge');
  const bagBtn = $<HTMLButtonElement>('floating-bag-btn');
  const bagBadge = $('floating-bag-badge');
  const bagNewDot = document.getElementById('floating-bag-new-dot');

  const raidLogsModal = $<HTMLDialogElement>('raid-logs-modal');
  const raidLogsList = $('raid-logs-list');
  const raidDisableToggle = $<HTMLInputElement>('raid-logs-disable-toggle');
  const raidFilterBtns = [...modals.querySelectorAll<HTMLButtonElement>('[data-raid-filter]')];

  const troopsModal = $<HTMLDialogElement>('troops-modal');
  const renderTroops = mountTroopsPanel(troopsModal, troopsBtn, store, textures, isPartyLocked);

  const bagModal = $<HTMLDialogElement>('bag-modal');
  const bagGrid = $<HTMLUListElement>('bag-grid');
  const bagInspector = $('bag-inspector');
  const bagPreview = $('bag-preview');
  const bagItemType = $('bag-item-type');
  const bagItemName = $('bag-item-name');
  const bagItemDescription = $('bag-item-description');
  const bagItemQuantity = $('bag-item-quantity');
  const bagFavoriteBtn = $<HTMLButtonElement>('bag-favorite-btn');
  const openBoxButton = $<HTMLButtonElement>('bag-open-class-box-btn');
  const boxStatus = $('bag-box-status');
  let openingBox = false;
  let classBoxRitual: ReturnType<typeof import('./classBoxRitual')['mountClassBoxRitual']> | undefined;
  const bagUsePotionBtn = $<HTMLButtonElement>('bag-use-potion-btn');
  const bagFilterBtns = [...bagModal.querySelectorAll<HTMLButtonElement>('[data-bag-filter]')];
  const selectTreasureChest = mountTreasureChests(bagModal, store);


  let raidFilter: RaidFilter = 'all';
  let bagFilter: BagFilter = 'all';
  let selectedBagId: string | undefined;
  let visibleBagItems: BagItem[] = [];

  function inspectBagItem(item: BagItem | undefined): void {
    if (selectedBagId !== item?.id) boxStatus.hidden = true;
    selectedBagId = item?.id;
    const rawBoxId = item?.id.startsWith('loot:') ? item.id.slice(5) : '';
    openBoxButton.hidden = !classBoxItemName(rawBoxId);
    openBoxButton.disabled = openingBox;
    selectTreasureChest(rawBoxId);
    for (const button of bagGrid.querySelectorAll<HTMLButtonElement>('[data-bag-index]')) {
      button.setAttribute('aria-pressed', String(visibleBagItems[Number(button.dataset.bagIndex)] === item));
    }

    bagInspector.dataset.tone = item?.tone ?? 'common';
    bagPreview.innerHTML = item?.art ?? `<img src="${MENU_ICON_URLS.bag}" alt="">`;
    bagItemType.textContent = item?.label ?? '';
    bagItemName.textContent = item?.name ?? (bagFilter === 'all' ? 'Your bag is empty' : 'No items in this category');
    bagItemDescription.textContent = item?.description ?? (bagFilter === 'all'
      ? 'Find loot in the wilds or mine crystals in The Crypt.'
      : 'Choose another category to see more of your inventory.');
    if (item?.randomOptions?.length) {
      const list = document.createElement('div');
      list.className = 'bag-ro-list';
      for (const opt of item.randomOptions) {
        const line = document.createElement('div');
        line.className = `bag-ro-line bag-ro-tier-${opt.tier}`;
        line.textContent = formatRandomOption(opt);
        list.append(line);
      }
      bagItemDescription.append(list);
    }
    bagItemQuantity.textContent = item ? `Owned ×${item.quantity}` : '';
    if (item && item.id.startsWith('loot:')) {
      const rawId = item.id.slice(5);
      const isFav = Boolean(store.state.favoriteItems[rawId]);
      bagFavoriteBtn.hidden = false;
      bagFavoriteBtn.setAttribute('aria-pressed', String(isFav));
      bagFavoriteBtn.textContent = isFav ? '★ Favorited (Protected)' : '☆ Mark Favorite';
      const pot = POTION_BY_ID[rawId];
      bagUsePotionBtn.hidden = !pot;
      if (pot) bagUsePotionBtn.textContent = `Drink (${pot.slot})`;
    } else {
      bagFavoriteBtn.hidden = true;
      bagUsePotionBtn.hidden = true;
    }
  }

  function markBagItemSeen(rawId: string): void {
    if (!rawId || !(store.state.newItems ?? []).includes(rawId)) return;
    void store.commit((cur) => clearNewItems(cur, [rawId]));
  }

  bagUsePotionBtn.addEventListener('click', async () => {
    if (!selectedBagId || !selectedBagId.startsWith('loot:')) return;
    const rawId = selectedBagId.slice(5);
    markBagItemSeen(rawId);
    await store.commit((cur) => activatePotion(cur, rawId));
    renderBag();
  });

  openBoxButton.addEventListener('click', async () => {
    const boxId = selectedBagId?.slice(5) ?? '';
    if (openingBox || !classBoxItemName(boxId) || !store.state.items[boxId]) return;
    markBagItemSeen(boxId);
    openingBox = openBoxButton.disabled = true;
    boxStatus.hidden = true;
    function status(message: string) {
      boxStatus.textContent = message;
      boxStatus.hidden = false;
    }

    try {
      if (!isRandomClassBox(boxId)) {
        const result = await store.commit((p) => openNamedClassBox(p, boxId, !isPartyLocked()));
        if (!result.ok) status('This class is already owned or your roster is full.');
        else status('Class added to your roster.');
        return;
      }
      if (!classBoxRitual) {
        const { mountClassBoxRitual } = await import('./classBoxRitual');
        classBoxRitual = mountClassBoxRitual();
      }
      const opening = (store.state.classBoxOpenings[boxId] ?? 0) + 1;
      const roll = await rollRandomClassBox(boxId, opening);
      if (!roll.ok) {
        status(roll.error);
        return;
      }
      let outcome: 'recruited' | 'shards' = 'recruited';
      let shards = 0;
      const result = await store.commit((p) => {
        const applied = creditRandomClassBox(p, boxId, opening, roll.data, !isPartyLocked());
        if (applied.ok) {
          outcome = applied.outcome;
          shards = applied.shards;
        }
        return applied;
      });
      if (!result.ok) {
        if (result.reason !== 'box-already-opened') status('The box reward could not be saved. Try opening again.');
        return;
      }
      const className = CHARACTERS[roll.data as CharacterId]?.name ?? roll.data;
      await classBoxRitual.show({
        classId: roll.data,
        className,
        tier: classBoxTier(roll.data),
        outcome,
        shards,
      });
    } catch {
      status('The box could not be opened. Try again.');
    } finally {
      openingBox = openBoxButton.disabled = false;
    }
  });

  bagFavoriteBtn.addEventListener('click', async () => {
    if (!selectedBagId || !selectedBagId.startsWith('loot:')) return;
    const rawId = selectedBagId.slice(5);
    markBagItemSeen(rawId);
    await store.commit((cur) => toggleFavoriteItem(cur, rawId));
    renderBag();
  });

  function renderBag(): void {
    const p = store.state;
    const items: BagItem[] = [
      {
        id: 'crystal:cyan', category: 'materials', name: 'Cyan Crystal', quantity: p.materials.cyanCrystal,
        label: 'Material', description: 'Mined in The Crypt. Used to upgrade troop skills.',
        tone: 'cyan', art: `<img src="${cyanIcon}" alt="">`,
      },
      {
        id: 'crystal:purple', category: 'materials', name: 'Purple Crystal', quantity: p.materials.purpleCrystal,
        label: 'Material', description: 'Rare crypt crystal used for higher-tier skill upgrades.',
        tone: 'rare', art: `<img src="${purpleIcon}" alt="">`,
      },
    ];

    for (const [itemId, quantity] of Object.entries(p.items)) {
      if (quantity < 1) continue;
      const chest = getTreasureChest(itemId);
      if (chest) {
        items.push({
          id: `loot:${itemId}`, category: 'materials', name: chest.name, quantity,
          label: 'Consumable', description: chest.description, tone: 'uncommon',
          art: `<img src="${getItemIconUrl(chest.icon) ?? MENU_ICON_URLS.bag}" alt="">`,
        });
        continue;
      }
      const boxName = classBoxItemName(itemId);
      if (boxName) {
        const isExclusiveBox =
          itemId === 'random-exclusive-class-box' ||
          classBoxTier(classBoxCharacterId(itemId) ?? '') === 'mythic';
        const boxIcon = isExclusiveBox ? randomExclusiveClassBoxIcon : randomClassBoxIcon;
        items.push({
          id: `loot:${itemId}`, category: 'materials', name: boxName, quantity,
          label: isExclusiveBox ? 'Exclusive Class Box' : 'Class Box',
          description: itemId === 'random-exclusive-class-box'
            ? 'Use to summon one random exclusive class.'
            : itemId === 'random-class-box'
              ? 'Use to summon one random class (5% exclusive).'
              : 'Use to recruit this class.',
          tone: isExclusiveBox ? 'rare' : 'uncommon',
          art: `<img src="${boxIcon}" alt="">`,
        });
        continue;
      }
      const equip = getEquipmentDef(itemId);
      const pot = POTION_BY_ID[itemId];
      const meta = getItemMeta(itemId);
      const rarity = equip?.rarity ?? meta.rarity;
      const iconId = equip && (EQUIPMENT_ART[itemId] ?? EQUIPMENT_KIND_ART[equip.kind]);
      const iconUrl = getItemIconUrl(itemId) ?? (iconId && getItemIconUrl(iconId)) ?? MENU_ICON_URLS.bag;
      const classReq = equip ? formatEquipClassRestriction(equip) : null;
      items.push({
        id: `loot:${itemId}`, category: equip ? 'gear' : 'materials', name: equip?.name ?? pot?.name ?? meta.name, quantity,
        label: pot ? `${pot.slot} potion` : `${rarity} ${equip?.kind ?? 'drop'}${classReq ? ` · ${classReq}` : ''}`,
        description: equip?.description ?? pot?.description ?? 'Dropped by monsters in the wilds.',
        tone: pot ? 'uncommon' : rarity, art: `<img src="${iconUrl}" alt="">`,
      });
    }

    for (const inst of Object.values(p.equipInstances ?? {})) {
      const equip = getEquipmentDef(inst.itemId);
      if (!equip) continue;
      const iconId = EQUIPMENT_ART[inst.itemId] ?? EQUIPMENT_KIND_ART[equip.kind];
      const iconUrl = getItemIconUrl(inst.itemId) ?? (iconId && getItemIconUrl(iconId)) ?? MENU_ICON_URLS.bag;
      const classReq = formatEquipClassRestriction(equip);
      items.push({
        id: `loot:${inst.id}`, category: 'gear', name: equip.name, quantity: 1,
        label: `${equip.rarity} ${equip.kind}${classReq ? ` · ${classReq}` : ''}`,
        description: equip.description,
        tone: equip.rarity,
        art: `<img src="${iconUrl}" alt="">`,
        randomOptions: inst.options,
      });
    }

    const sortedItems = sortNewestFirst(
      items,
      (item) => (item.id.startsWith('loot:') ? item.id.slice(5) : null),
      p.itemAcquiredAt,
    );
    const newItemSet = new Set(p.newItems ?? []);

    const total = sortedItems.reduce((sum, item) => sum + item.quantity, 0);
    $('bag-gold').textContent = p.gold.toLocaleString();
    $('bag-marks').textContent = String(p.marks);
    $('bag-cyan').textContent = String(p.materials.cyanCrystal);
    $('bag-purple').textContent = String(p.materials.purpleCrystal);
    $('bag-total-count').textContent = `${total} ${total === 1 ? 'item' : 'items'}`;

    for (const btn of bagFilterBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.bagFilter === bagFilter));
    }

    const focused = bagGrid.contains(document.activeElement) ? document.activeElement as HTMLButtonElement : null;
    const focusedId = focused && visibleBagItems[Number(focused.dataset.bagIndex)]?.id;
    const scrollTop = bagGrid.scrollTop;
    visibleBagItems = sortedItems.filter((item) => item.quantity > 0 && (bagFilter === 'all' || item.category === bagFilter));

    const cells = visibleBagItems.map((item, index) => {
      const cell = document.createElement('li');
      const button = document.createElement('button');
      const rawId = item.id.startsWith('loot:') ? item.id.slice(5) : '';
      const isNew = Boolean(rawId && newItemSet.has(rawId));
      button.type = 'button';
      button.className = isNew ? 'inventory-slot is-new' : 'inventory-slot';
      button.dataset.bagIndex = String(index);
      button.dataset.tone = item.tone;
      button.setAttribute('aria-label', `${isNew ? 'New · ' : ''}${item.name} (×${item.quantity})`);
      button.setAttribute('aria-controls', 'bag-inspector');
      const newBadge = isNew ? '<span class="inventory-new-badge" aria-hidden="true">NEW</span>' : '';
      button.innerHTML = `${item.art}${newBadge}<span class="inventory-quantity">${item.quantity.toLocaleString()}</span>`;
      cell.append(button);
      return cell;
    });

    for (let index = cells.length; index < 24; index++) {
      const empty = document.createElement('li');
      empty.className = 'inventory-empty-slot';
      empty.setAttribute('aria-hidden', 'true');
      cells.push(empty);
    }

    bagGrid.replaceChildren(...cells);
    bagGrid.scrollTop = scrollTop;
    inspectBagItem(visibleBagItems.find((item) => item.id === selectedBagId) ?? visibleBagItems[0]);
    if (focused) {
      const index = visibleBagItems.findIndex((item) => item.id === focusedId);
      const nextFocus = cells[index]?.firstElementChild as HTMLButtonElement | undefined;
      (nextFocus ?? bagFilterBtns.find((button) => button.dataset.bagFilter === bagFilter))?.focus({ preventScroll: true });
    }
  }

  function formatRaidTime(ts: number): string {
    if (!ts) return 'Recent';
    try {
      return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return 'Recent';
    }
  }

  function renderRaidLogs(): void {
    const p = store.state;
    const logs = p.raidLogs;
    const wins = logs.filter((l) => l.outcome === 'victory').length;
    const losses = logs.length - wins;
    $('raid-logs-total').textContent = String(logs.length);
    $('raid-logs-wins').textContent = String(wins);
    $('raid-logs-losses').textContent = String(losses);

    const safeMs = raidSafeRemainingMs(p, Date.now());
    const safeEl = $('raid-logs-safe');
    raidDisableToggle.checked = p.raidsDisabled;
    if (p.raidsDisabled) {
      safeEl.textContent = 'Raids disabled';
      safeEl.className = 'bs-total-pill';
    } else if (safeMs > 0) {
      const mins = Math.floor(safeMs / 60000);
      const secs = Math.ceil((safeMs % 60000) / 1000);
      safeEl.textContent = `Protected · ${mins}:${String(secs % 60).padStart(2, '0')}`;
      safeEl.className = 'bs-total-pill safe';
    } else {
      safeEl.textContent = 'Vulnerable to raids';
      safeEl.className = 'bs-total-pill';
    }

    for (const btn of raidFilterBtns) {
      btn.setAttribute('aria-selected', String(btn.dataset.raidFilter === raidFilter));
    }

    const filtered = raidFilter === 'all' ? logs : logs.filter((l) => l.outcome === raidFilter);
    if (filtered.length === 0) {
      raidLogsList.innerHTML = `
        <li class="bag-empty">
          <strong>No ${raidFilter === 'all' ? '' : `${raidFilter} `}raids recorded yet</strong>
          <p>Emberstead's defense history, rewards, and plunder reports will appear here after your next raid.</p>
        </li>`;
      return;
    }

    raidLogsList.innerHTML = filtered.map((entry) => {
      const win = entry.outcome === 'victory';
      const chips: string[] = [];
      const fmtDelta = (val: number, label: string, img?: string) => {
        if (val === 0) return;
        const sign = val > 0 ? '+' : '−';
        const cls = val > 0 ? 'gain' : 'loss';
        const icon = img ? `<img src="${img}" width="14" height="14" alt="">` : '';
        chips.push(`<span class="raid-chip ${cls}">${icon}${sign}${Math.abs(val)} ${label}</span>`);
      };
      fmtDelta(entry.marksDelta, 'Marks', GRAVE_MARK_URL);
      fmtDelta(entry.cyanDelta, 'Cyan');
      fmtDelta(entry.purpleDelta, 'Purple');
      if (chips.length === 0) chips.push('<span class="raid-chip neutral">No economy change</span>');

      return `
        <li class="raid-log-card ${win ? 'victory' : 'defeat'}">
          <div class="raid-log-top">
            <span class="raid-outcome-pill ${win ? 'victory' : 'defeat'}">${win ? 'Victory' : 'Defeat'}</span>
            <span class="raid-badge ${entry.kind === 'rival' ? 'rival' : 'monster'}">${entry.kind === 'rival' ? 'Rival Raid' : 'Monster Raid'}</span>
            <strong class="raid-log-title">${entry.title}</strong>
            <span class="raid-log-time">${formatRaidTime(entry.timestamp)}</span>
          </div>
          <div class="raid-log-meta">
            Defenders standing: ${entry.defendersStanding}/${entry.defendersTotal} · Raiders defeated: ${entry.raidersDefeated}/${entry.raidersTotal}
          </div>
          <div class="raid-chips">${chips.join('')}</div>
        </li>`;
    }).join('');
  }

  function render(): void {
    const p = store.state;
    const limit = activePartyLimit(p);
    raidsBadge.textContent = String(p.raidLogs.length);
    raidsBadge.hidden = p.raidLogs.length < 1;

    troopsBadge.textContent = `${p.activeParty.length}/${limit}`;
    troopsBadge.classList.toggle('warn', p.activeParty.length >= limit);

    const lootTotal = Object.values(p.items).reduce((s, n) => s + n, 0) + Object.keys(p.equipInstances ?? {}).length;
    const totalInv = p.materials.cyanCrystal + p.materials.purpleCrystal + lootTotal;
    bagBadge.textContent = String(totalInv);
    bagBadge.hidden = totalInv < 1;
    if (bagNewDot) bagNewDot.hidden = (p.newItems ?? []).length === 0;

    if (raidLogsModal.open) renderRaidLogs();
    if (troopsModal.open) renderTroops();
    if (bagModal.open) renderBag();
  }

  raidsBtn.addEventListener('click', () => {
    renderRaidLogs();
    if (!raidLogsModal.open) raidLogsModal.showModal();
  });

  for (const btn of raidFilterBtns) {
    btn.addEventListener('click', () => {
      raidFilter = (btn.dataset.raidFilter as RaidFilter) || 'all';
      renderRaidLogs();
    });
  }

  bagBtn.addEventListener('click', () => {
    selectedBagId = undefined;
    bagGrid.scrollTop = 0;
    renderBag();
    if (!bagModal.open) bagModal.showModal();
  });

  for (const btn of bagFilterBtns) {
    btn.addEventListener('click', () => {
      bagFilter = btn.dataset.bagFilter as BagFilter;
      bagGrid.scrollTop = 0;
      renderBag();
    });
  }

  bagGrid.addEventListener('click', (e) => {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-bag-index]');
    if (!button) return;
    const clicked = visibleBagItems[Number(button.dataset.bagIndex)];
    inspectBagItem(clicked);
    if (clicked?.id.startsWith('loot:')) {
      markBagItemSeen(clicked.id.slice(5));
    }
  });

  const wireClose = (modal: HTMLDialogElement, closeId: string, opener: HTMLButtonElement, doneId?: string) => {
    $(closeId).addEventListener('click', () => modal.close());
    if (doneId) $(doneId).addEventListener('click', () => modal.close());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.close();
    });
    modal.addEventListener('close', () => opener.focus());
  };

  wireClose(raidLogsModal, 'raid-logs-close', raidsBtn, 'raid-logs-done');
  wireClose(troopsModal, 'troops-close', troopsBtn);
  wireClose(bagModal, 'bag-close', bagBtn);

  raidDisableToggle.addEventListener('change', async () => {
    const res = await store.commit((p) => setRaidsDisabled(p, raidDisableToggle.checked));
    if (!res.ok) raidDisableToggle.checked = store.state.raidsDisabled;
    renderRaidLogs();
  });

  store.onChange(render);
  render();
  return render;
}
