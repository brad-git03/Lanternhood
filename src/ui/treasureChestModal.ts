import { getItemIconUrl, MENU_ICON_URLS } from '../game/assets';
import type { ProgressionStore } from '../game/save';
import { effectiveItemStats, EQUIP_RARITIES, EQUIP_RARITY_LABELS, formatEquipClassRestriction, formatEquipStats } from '../sim/equipment';
import { formatDropRatePct } from '../sim/equipmentDrops';
import { formatRandomOption } from '../sim/randomOptions';
import {
  getTreasureChest, MAX_CHESTS_PER_OPENING, totalWeight, type ChestEquipment, type TreasureChest,
} from '../sim/treasureChestCatalog';
import { openTreasureChest, rollTreasureReward, type ChestReward } from '../sim/treasureChests';
import { resolveGearIcon } from './blacksmithModal';
import './treasureChestModal.css';

export const treasureChestControls = `
  <div class="chest-controls" hidden>
    <button type="button" class="equip-mini-btn" data-chest-odds aria-haspopup="dialog">View Rewards</button>
    <div class="chest-quantity" role="group" aria-label="Chests to open">
      <button type="button" class="equip-mini-btn" data-chest-minus aria-label="Decrease quantity">−</button>
      <output data-chest-quantity aria-label="Quantity">1</output>
      <button type="button" class="equip-mini-btn" data-chest-plus aria-label="Increase quantity">+</button>
      <button type="button" class="equip-mini-btn" data-chest-max>MAX</button>
    </div>
    <button type="button" class="equip-mini-btn" data-chest-open aria-haspopup="dialog">Open</button>
    <label class="chest-motion" hidden><input type="checkbox"> Play full animation</label>
  </div>`;

const OPEN_ERRORS: Record<string, string> = {
  'chest-unavailable': 'This chest has no available rewards.',
  'invalid-quantity': 'Choose between 1 and 10 chests.',
  'chest-already-opened': 'Your chest inventory changed. Close this window and try again.',
  'insufficient-chests': 'You no longer have enough chests.',
  'inventory-full': 'Your bag cannot hold the rewards.',
};

const CLASS_WEAPON_ART: Record<string, string> = {
  druid: 'everbloom-root-of-creation',
  necromancer: 'necronomicon-covenant-of-the-abyss',
  cryomancer: 'shard-of-permafrost',
};

function gearTile({ item }: ChestEquipment): HTMLElement {
  const tile = document.createElement('span');
  tile.className = `inventory-slot rarity-${item.rarity}`;
  const icon = new Image();
  const classId = item.kind === 'weapon' ? item.allowedTroops?.[0] : undefined;
  const classIcon = classId ? CLASS_WEAPON_ART[classId] : undefined;
  icon.src = getItemIconUrl(item.id) ?? (classIcon && getItemIconUrl(classIcon)) ?? resolveGearIcon(item.id);
  icon.alt = '';
  icon.draggable = false;
  tile.append(icon);
  return tile;
}

function line(tag: 'p' | 'strong' | 'span', value: string, className?: string): HTMLElement {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

function rewardOdds(chest: TreasureChest): HTMLElement {
  const list = document.createElement('div');
  list.className = 'chest-odds';
  list.append(line('p', 'Chance per chest. Expand a rarity to see its categories and individual drops.'));
  const tierWeight = totalWeight(chest.tiers);
  for (const tier of chest.tiers) {
    const section = document.createElement('details');
    const summary = document.createElement('summary');
    summary.className = `rarity-text-${tier.rarity}`;
    const tierChance = tier.weight / tierWeight;
    summary.textContent = `${EQUIP_RARITY_LABELS[tier.rarity]} · ${formatDropRatePct(tierChance)}`;
    section.append(summary);
    const categoryWeight = totalWeight(tier.categories);
    for (const category of tier.categories) {
      const group = document.createElement('details');
      const heading = document.createElement('summary');
      const categoryChance = tierChance * category.weight / categoryWeight;
      heading.textContent = `${category.kind} · ${formatDropRatePct(categoryChance)}`;
      const entries = document.createElement('ul');
      const itemWeight = totalWeight(category.items);
      for (const reward of category.items) {
        const item = document.createElement('li');
        const chance = formatDropRatePct(categoryChance * reward.weight / itemWeight);
        item.append(gearTile(reward), line('span', `${reward.item.name} · Lv. ${reward.level}`), line('strong', chance));
        entries.append(item);
      }
      group.append(heading, entries);
      section.append(group);
    }
    list.append(section);
  }
  if (!chest.tiers.length) list.append(line('p', OPEN_ERRORS['chest-unavailable']));
  return list;
}

export function mountTreasureChests(bag: HTMLDialogElement, store: ProgressionStore): (id: string) => void {
  const controls = bag.querySelector<HTMLElement>('.chest-controls')!;
  const control = (action: string) => controls.querySelector<HTMLButtonElement>(`[data-chest-${action}]`)!;
  const quantityOutput = controls.querySelector<HTMLOutputElement>('output')!;
  const motionChoice = controls.querySelector<HTMLLabelElement>('.chest-motion')!;
  const fullMotion = motionChoice.querySelector<HTMLInputElement>('input')!;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  motionChoice.hidden = !reducedMotion.matches;
  reducedMotion.addEventListener('change', ({ matches }) => {
    fullMotion.checked = false;
    motionChoice.hidden = !matches;
  });
  const dialog = document.createElement('dialog');
  dialog.className = 'inventory-dialog chest-dialog';
  dialog.setAttribute('aria-labelledby', 'chest-title');
  dialog.innerHTML = `
    <div class="inventory-frame">
      <header class="inventory-header">
        <img width="40" height="40" alt="">
        <h2 id="chest-title"></h2>
        <button type="button" class="inventory-close" aria-label="Close treasure chest" autofocus>×</button>
      </header>
      <div class="chest-stage"></div>
      <p class="chest-status" role="status" hidden></p>
      <footer class="inventory-wallet chest-footer">
        <button type="button" class="equip-mini-btn" data-skip hidden>Skip Animation</button>
        <button type="button" class="equip-mini-btn" data-again hidden>Open Again</button>
        <button type="button" class="equip-mini-btn" data-done>Close</button>
      </footer>
    </div>`;
  document.body.append(dialog);
  const stage = dialog.querySelector<HTMLElement>('.chest-stage')!;
  const status = dialog.querySelector<HTMLElement>('.chest-status')!;
  const title = dialog.querySelector<HTMLElement>('h2')!;
  const headerIcon = dialog.querySelector<HTMLImageElement>('header img')!;
  const skip = dialog.querySelector<HTMLButtonElement>('[data-skip]')!;
  const again = dialog.querySelector<HTMLButtonElement>('[data-again]')!;
  const done = dialog.querySelector<HTMLButtonElement>('[data-done]')!;
  const closeButton = dialog.querySelector<HTMLButtonElement>('.inventory-close')!;
  let selectedId = '';
  let quantity = 1;
  let activeId = '';
  let lastQuantity = 1;
  let rewards: ChestReward[] = [];
  let phase: 'idle' | 'odds' | 'saving' | 'revealing' | 'results' | 'error' = 'idle';
  let timer: ReturnType<typeof setTimeout> | undefined;

  const limit = (id: string) => Math.min(MAX_CHESTS_PER_OPENING, store.state.items[id] ?? 0);

  function renderControls(): void {
    const chest = getTreasureChest(selectedId);
    const available = limit(selectedId);
    controls.hidden = !chest;
    quantity = Math.max(1, Math.min(quantity, available));
    quantityOutput.value = String(quantity);
    control('minus').disabled = quantity <= 1;
    control('plus').disabled = quantity >= available;
    control('max').disabled = quantity >= available;
    control('open').disabled = !chest?.tiers.length || available === 0;
    control('open').textContent = quantity === 1 ? 'Open' : `Open ×${quantity}`;
  }

  function setPhase(next: typeof phase, message = ''): void {
    phase = next;
    status.textContent = message;
    status.hidden = !message;
    closeButton.disabled = phase === 'saving';
    skip.hidden = phase !== 'revealing';
    again.hidden = phase !== 'results' || limit(activeId) === 0;
    done.hidden = phase === 'saving' || phase === 'revealing';
    done.textContent = phase === 'results' ? 'Continue' : 'Close';
    title.textContent = phase === 'results' ? 'Equipment Rewards' : getTreasureChest(activeId)?.name ?? 'Treasure Chest';
  }

  function clearAnimation(): void {
    clearTimeout(timer);
    timer = undefined;
    stage.replaceChildren();
  }

  function close(): void {
    if (phase !== 'saving') dialog.close();
  }

  function showResults(animate: boolean): void {
    if (phase !== 'revealing') return;
    clearAnimation();
    const highest = Math.max(...rewards.map(({ item }) => EQUIP_RARITIES.indexOf(item.rarity)));
    const rarity = EQUIP_RARITIES[highest];
    const grid = document.createElement('div');
    grid.className = rewards.length === 1 ? 'chest-grid chest-single' : 'chest-grid';
    if (animate) grid.dataset.reveal = rarity;
    grid.dataset.tone = rarity;
    const countHighest = rewards.filter(({ item }) => item.rarity === rarity).length;
    if (highest >= 2) {
      stage.append(line('p', `${EQUIP_RARITY_LABELS[rarity]} reward${countHighest > 1 ? `s ×${countHighest}` : ''}`,
        `chest-feature rarity-text-${rarity}`));
    }

    for (const reward of rewards) {
      const { item, level, options } = reward;
      const itemRarity = EQUIP_RARITY_LABELS[item.rarity];
      const classRestriction = formatEquipClassRestriction(item);
      const stats = formatEquipStats(effectiveItemStats(item, store.state.customEquipStats));
      const card = document.createElement('article');
      card.className = `chest-reward rarity-${item.rarity}`;
      if (rarity === item.rarity) card.classList.add('chest-featured');
      card.dataset.tone = item.rarity;
      card.title = [item.name, stats, ...options.map(formatRandomOption)].filter(Boolean).join('\n');
      card.append(
        gearTile(reward),
        line('strong', item.name),
        line('span', `${itemRarity} · Lv. ${level}`, `rarity-text-${item.rarity}`),
      );
      if (classRestriction) card.append(line('span', classRestriction));
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'Stats';
      details.append(summary, line('p', stats || item.description));
      for (const option of options) details.append(line('p', formatRandomOption(option), `bag-ro-tier-${option.tier}`));
      card.append(details);
      grid.append(card);
    }
    if (animate && highest > 0) {
      const burst = document.createElement('div');
      burst.className = 'chest-runes';
      burst.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < (highest >= 2 ? 12 : 6); i++) {
        const rune = line('span', highest >= 2 ? ['✦', '◇', '✧'][i % 3] : '✦');
        rune.style.setProperty('--angle', `${i * (highest >= 2 ? 30 : 60)}deg`);
        burst.append(rune);
      }
      grid.append(burst);
    }
    stage.append(grid);
    setPhase('results', `${rewards.length} equipment reward${rewards.length === 1 ? '' : 's'} added to your bag.`);
    done.focus({ preventScroll: true });
  }

  function playReels(chest: TreasureChest): void {
    const single = rewards.length === 1;
    const box = document.createElement('div');
    box.className = 'chest-opening-art';
    box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 2; i++) {
      const sprite = new Image();
      sprite.src = headerIcon.src;
      sprite.alt = '';
      box.append(sprite);
    }
    const sparks = document.createElement('div');
    sparks.className = 'chest-sparks';
    for (let i = 0; i < 8; i++) {
      const spark = line('span', '✦');
      spark.style.setProperty('--angle', `${i * 45}deg`);
      sparks.append(spark);
    }
    box.append(sparks);
    const grid = document.createElement('div');
    grid.className = single ? 'chest-grid chest-single' : 'chest-grid';
    grid.setAttribute('aria-hidden', 'true');
    rewards.forEach((reward, index) => {
      const reel = document.createElement('div');
      reel.className = 'chest-reel';
      const track = document.createElement('div');
      track.className = 'chest-track';
      const landing = single ? 23 : 17;
      // The surrounding cells are decorative. The landing cell is the saved result.
      for (let i = 0; i <= landing + 7; i++) {
        track.append(gearTile(i === landing ? reward : rollTreasureReward(chest)!));
      }
      const stopAt = single ? 3300 : 2700 + Math.round(750 * index / (rewards.length - 1));
      const delay = single ? 650 : 900;
      track.style.setProperty('--reel-delay', `${delay}ms`);
      track.style.setProperty('--reel-duration', `${stopAt - delay}ms`);
      track.style.setProperty('--reel-slowdown', String(landing - 4));
      track.style.setProperty('--reel-landing', String(landing));
      reel.append(track);
      grid.append(reel);
    });
    stage.append(grid, box);
    timer = setTimeout(() => showResults(true), single ? 3380 : 3500);
  }

  function playReducedReveal(): void {
    const art = new Image();
    art.src = headerIcon.src;
    art.alt = '';
    art.className = 'chest-calm-art';
    stage.append(art);
    timer = setTimeout(() => showResults(false), 700);
  }

  async function open(id: string, requested: number): Promise<void> {
    if (phase !== 'idle' && phase !== 'results') return;
    const chest = getTreasureChest(id);
    const count = Math.min(requested, limit(id));
    if (!chest?.tiers.length || count < 1) return;
    clearAnimation();
    activeId = id;
    lastQuantity = count;
    headerIcon.src = getItemIconUrl(chest.icon) ?? MENU_ICON_URLS.bag;
    const opening = (store.state.treasureChestOpenings[id] ?? 0) + 1;
    setPhase('saving', 'Saving rewards…');
    if (!dialog.open) dialog.showModal();
    try {
      const result = await store.commit((p) => openTreasureChest(p, id, count, opening));
      if (!result.ok) {
        setPhase('error', OPEN_ERRORS[result.reason] ?? 'The chest could not be opened.');
        done.focus();
        return;
      }
      if (!dialog.open) return;
      rewards = result.rewards;
    } catch {
      setPhase('error', 'The chest opening could not be saved. Try again.');
      done.focus();
      return;
    }

    setPhase('revealing', 'Revealing equipment rewards…');
    skip.focus({ preventScroll: true });
    if (reducedMotion.matches && !fullMotion.checked) {
      playReducedReveal();
    } else {
      playReels(chest);
    }
  }

  control('minus').addEventListener('click', () => { quantity--; renderControls(); });
  control('plus').addEventListener('click', () => { quantity++; renderControls(); });
  control('max').addEventListener('click', () => { quantity = limit(selectedId); renderControls(); });
  control('open').addEventListener('click', () => void open(selectedId, quantity));
  control('odds').addEventListener('click', () => {
    const chest = getTreasureChest(selectedId);
    if (phase !== 'idle' || !chest) return;
    activeId = selectedId;
    headerIcon.src = getItemIconUrl(chest.icon) ?? MENU_ICON_URLS.bag;
    setPhase('odds');
    title.textContent = `${chest.name} Rewards`;
    stage.replaceChildren(rewardOdds(chest));
    dialog.showModal();
  });
  skip.addEventListener('click', () => showResults(false));
  again.addEventListener('click', () => void open(activeId, lastQuantity));
  done.addEventListener('click', close);
  closeButton.addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => {
    clearAnimation();
    rewards = [];
    setPhase('idle');
    if (bag.open && !bag.contains(document.activeElement)) {
      const selected = bag.querySelector<HTMLElement>('.inventory-slot[aria-pressed="true"]');
      (selected ?? bag.querySelector<HTMLElement>('[data-bag-filter][aria-pressed="true"]'))?.focus();
    }
  });

  return (id) => {
    if (selectedId !== id) quantity = 1;
    selectedId = id;
    renderControls();
  };
}
