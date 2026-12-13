import type { ProgressionStore } from '../game/save';
import { CHARACTERS } from '../sim/characters';
import { EQUIP_SLOTS, EQUIP_SLOT_LABELS, EQUIP_STAT_LABELS, formatEquipStats, slotToEquipKind, type EquipSlot } from '../sim/equipment';
import {
  availableCardCount, cardSalvage, dismantleMonsterCard, fuseMonsterCards, socketMonsterCard, type CardCopy,
} from '../sim/monsterAlbum';
import { CARD_DROP_CHANCE, CARD_FUSION_COST, CARD_RANKS, MONSTER_CARDS, getMonsterCard, type MonsterCardDef, type MonsterCardId } from '../sim/monsterCards';
import { MONSTERS } from '../sim/monsters';
import { MAP_NAMES } from '../sim/overworld';
import type { Applied, Progression, Rejection } from '../sim/progression';
import './monsterCards.css';

const illustrations = import.meta.glob<string>('../../assets/cards/*.{webp,png}', { eager: true, import: 'default', query: '?url' });
const idleSheets = import.meta.glob<string>('../../assets/monsters/*/*-idle-4dir.png', {
  eager: true, import: 'default', query: '?url',
});
const codexLabel = (card: MonsterCardDef) => {
  const { stat, percent } = card.codex;
  if (stat === 'recoveryMs') return `−${percent}% Recovery`;
  const unit = stat === 'attackSpeedPct' || stat === 'castSpeedPct' ? ' pp' : '%';
  return `+${percent}${unit} ${EQUIP_STAT_LABELS[stat].name}`;
};

function art(card: MonsterCardDef): HTMLElement {
  const url = illustrations[`../../assets/cards/${card.monsterId}.webp`]
    ?? illustrations[`../../assets/cards/${card.monsterId}.png`];
  if (url) {
    const img = new Image();
    img.className = 'monster-card-art';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = card.name;
    img.src = url;
    return img;
  }
  const portrait = document.createElement('div');
  portrait.className = 'monster-card-art monster-card-sprite';
  const canvas = document.createElement('canvas');
  const anim = MONSTERS[card.monsterId].anim;
  const { width, height } = anim.frameSize;
  canvas.width = width;
  canvas.height = height;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', card.name);
  portrait.append(canvas);
  const sprite = new Image();
  const folder = card.monsterId === 'skeleton' ? 'crypt-skeleton' : card.monsterId;
  const stem = folder === 'two-headed-serpent' ? 'serpent' : folder;
  sprite.onload = () => canvas.getContext('2d')?.drawImage(sprite, 0, 0, width, height, 0, 0, width, height);
  sprite.src = idleSheets[`../../assets/monsters/${folder}/${stem}-idle-4dir.png`];
  return portrait;
}

export function mountCardReveal(root: HTMLElement): (id: MonsterCardId) => void {
  const dialog = document.createElement('dialog');
  dialog.className = 'monster-card-reveal';
  dialog.setAttribute('aria-labelledby', 'monster-reveal-title');
  dialog.innerHTML = `
    <div class="monster-reveal-content">
      <div class="monster-reveal-gallery"><div class="monster-reveal-rays" aria-hidden="true"></div><div class="monster-reveal-art"></div></div>
      <h2 id="monster-reveal-title"></h2>
      <p class="monster-card-badge"></p>
      <p class="monster-reveal-stats"></p>
      <p class="monster-reveal-passive"></p>
      <button type="button" autofocus>Continue</button>
    </div>`;
  root.append(dialog);
  const queue: MonsterCardId[] = [];
  function showNext(): void {
    if (dialog.open) return;
    const id = queue.shift();
    const card = id && getMonsterCard(id);
    if (!card) return;
    dialog.querySelector('.monster-reveal-art')!.replaceChildren(art(card));
    dialog.querySelector('h2')!.textContent = `Congratulations! You have obtained ${card.name} card.`;
    dialog.querySelector('.monster-card-badge')!.textContent = `${card.slot} · ${card.rarity} · 1★`;
    dialog.querySelector('.monster-reveal-stats')!.textContent = formatEquipStats(card.stats[1]);
    dialog.querySelector('.monster-reveal-passive')!.textContent = `${card.passive.name} · ${card.passive.description}`;
    dialog.showModal();
  }
  dialog.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', showNext);
  return (id) => { queue.push(id); showNext(); };
}

function button(label: string, run: () => void, disabled = false): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.disabled = disabled;
  el.onclick = run;
  return el;
}

export function mountMonsterAlbum(root: HTMLElement, store: ProgressionStore, opener: HTMLButtonElement): void {
  const dialog = document.createElement('dialog');
  dialog.id = 'monster-album';
  dialog.className = 'monster-album';
  dialog.setAttribute('aria-labelledby', 'monster-album-title');
  dialog.innerHTML = `
    <header><h2 id="monster-album-title">Monster Album</h2><button type="button" autofocus>Close</button></header>
    <p class="monster-album-totals"></p>
    <div class="monster-album-columns">
      <nav aria-label="Monster cards"></nav>
      <div class="monster-album-detail"></div>
    </div>
    <p class="monster-album-status" role="status"></p>`;
  root.append(dialog);
  const nav = dialog.querySelector('nav')!;
  const detail = dialog.querySelector<HTMLDivElement>('.monster-album-detail')!;
  const totals = dialog.querySelector('.monster-album-totals')!;
  const status = dialog.querySelector('.monster-album-status')!;
  dialog.querySelector('button')!.onclick = () => dialog.close();
  let selected: MonsterCardId = 'earthlime';
  let rank: CardCopy['rank'] = 1;
  let selectedSocket = '';
  let saving = false;
  let snapshot = '';

  async function commit(op: (p: Progression) => Applied | Rejection): Promise<void> {
    if (saving) return;
    saving = true;
    try {
      const result = await store.commit(op);
      status.textContent = result.ok ? 'Saved.' : result.reason;
    } catch {
      status.textContent = 'Save failed. Try again.';
    } finally {
      saving = false;
    }
  }

  function render(): void {
    const p = store.state;
    const album = p.monsterAlbum;
    const card = getMonsterCard(selected)!;
    const unlocked = album.unlocked.includes(selected);
    snapshot = JSON.stringify([album, p.equipped, p.materials]);
    totals.textContent = `${album.unlocked.length} / ${MONSTER_CARDS.length} discovered · ${p.materials.cyanCrystal} Cyan · ${p.materials.purpleCrystal} Purple`;
    nav.replaceChildren(...MONSTER_CARDS.map((entry) => {
      const tab = button(entry.name, () => {
        selected = entry.monsterId;
        rank = 1;
        selectedSocket = '';
        status.textContent = '';
        render();
        nav.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus();
      });
      tab.classList.toggle('locked', !album.unlocked.includes(entry.monsterId));
      tab.setAttribute('aria-current', String(selected === entry.monsterId));
      return tab;
    }));
    detail.innerHTML = `
      <div class="monster-album-summary">
        <div class="monster-album-art"></div>
        <div><h3></h3><p class="monster-card-badge"></p><p class="monster-album-source"></p><p class="monster-album-passive"></p><p class="monster-album-codex"></p></div>
      </div>
      <div class="monster-album-ranks" aria-label="Card ranks"></div>
      <div class="monster-album-actions"></div>
      <ul class="monster-album-sockets"></ul>`;
    const portrait = art(card);
    if (!unlocked) portrait.classList.add('locked');
    detail.querySelector('.monster-album-art')!.append(portrait);
    detail.querySelector('h3')!.textContent = card.name;
    detail.querySelector('.monster-card-badge')!.textContent = `${card.slot} · ${card.rarity}`;
    const dropChance = (CARD_DROP_CHANCE[card.rarity] * 100).toFixed(3);
    detail.querySelector('.monster-album-source')!.textContent = `${MAP_NAMES[card.zone]} · ${dropChance}% drop`;
    detail.querySelector('.monster-album-passive')!.textContent = `${card.passive.name} · ${card.passive.description}`;
    detail.querySelector('.monster-album-codex')!.textContent = `Codex · ${codexLabel(card)} · ${unlocked ? 'Active' : 'Locked'}`;
    const ranks = detail.querySelector('.monster-album-ranks')!;
    for (const value of CARD_RANKS) {
      const free = availableCardCount(album, { monsterId: selected, rank: value });
      const owned = album.counts[selected]?.[value] ?? 0;
      const tab = button(`${value}★ · ${free}/${owned} free · ${formatEquipStats(card.stats[value])}`, () => {
        rank = value;
        render();
        ranksForCurrent().focus();
      });
      tab.setAttribute('aria-pressed', String(rank === value));
      ranks.append(tab);
    }
    const copy = { monsterId: selected, rank };
    const free = availableCardCount(album, copy);
    const reward = cardSalvage(copy);
    const actions = detail.querySelector('.monster-album-actions')!;
    const sockets = detail.querySelector('.monster-album-sockets')!;
    const picker = document.createElement('select');
    picker.setAttribute('aria-label', 'Matching equipment slot');
    picker.add(new Option('Choose equipment slot', ''));
    for (const troop of Object.values(CHARACTERS)) {
      for (const slot of EQUIP_SLOTS) {
        if (slotToEquipKind(slot) !== card.slot) continue;
        const attached = album.sockets[troop.id]?.[slot];
        const equipped = p.equipped[troop.id]?.[slot];
        const label = `${troop.name} · ${EQUIP_SLOT_LABELS[slot]}`;
        if (equipped) picker.add(new Option(`${label}${attached ? ` (${getMonsterCard(attached.monsterId)?.name} ${attached.rank}★)` : ''}`, `${troop.id}:${slot}`));
        if (attached?.monsterId !== selected) continue;
        const item = document.createElement('li');
        item.append(`${label} · ${attached.rank}★${equipped ? '' : ' · Inactive'} `,
          button('Unsocket', () => void commit((state) => socketMonsterCard(state, troop.id, slot, null))));
        sockets.append(item);
      }
    }
    picker.value = selectedSocket;
    if (!picker.value) picker.value = '';
    const attach = button('Socket', () => {
      const [troop, slot] = picker.value.split(':');
      void commit((state) => socketMonsterCard(state, troop, slot as EquipSlot, copy));
    }, !free || !picker.value);
    picker.onchange = () => { selectedSocket = picker.value; attach.disabled = !free || !picker.value; };
    const fuse = button(`Fuse ${CARD_FUSION_COST} → ${rank + 1}★`, () => void commit((state) => fuseMonsterCards(state, copy)), free < CARD_FUSION_COST);
    if (rank === 3) fuse.hidden = true;
    const salvage = `Dismantle → ${reward.cyanCrystal} Cyan${reward.purpleCrystal ? ` + ${reward.purpleCrystal} Purple` : ''}`;
    actions.append(picker, attach, fuse, button(salvage, () => void commit((state) => dismantleMonsterCard(state, copy)), !free));
  }

  function ranksForCurrent(): HTMLButtonElement {
    return detail.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!;
  }

  opener.onclick = () => {
    status.textContent = '';
    render();
    dialog.showModal();
  };
  store.onChange((p) => {
    if (dialog.open && snapshot !== JSON.stringify([p.monsterAlbum, p.equipped, p.materials])) render();
  });
}
