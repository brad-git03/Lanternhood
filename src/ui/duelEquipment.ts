import { getItemIconUrl } from '../game/assets';
import { DUEL_CLASSES, DUEL_LEVEL, duelGear, type DuelBuild } from '../sim/duel';
import { EQUIP_SLOT_LABELS, formatEquipStats, slotToEquipKind, type EquipmentDef, type EquipSlot } from '../sim/equipment';
import { deriveStats } from '../sim/troops';
import { compareStats, fmtSigned, ITEM_COLORS, KIND_ICONS } from './equipmentPresentation';
import { drawEquipmentPreview, EQUIPMENT_PREVIEW } from './equipmentPreview';
import './troopsPanel.css';

const WEAPON_AND_ACCESSORY_SLOTS = ['weapon', 'accessory1', 'accessory2'] as const;
const ARMOR_SLOTS = ['helm', 'armor', 'boots'] as const;

function gearIcon(container: HTMLElement, slot: EquipSlot, item?: EquipmentDef) {
  const kind = slotToEquipKind(slot);
  container.style.color = item ? ITEM_COLORS[kind] : '';
  const url = item && getItemIconUrl(item.id);
  if (!url) {
    container.innerHTML = KIND_ICONS[kind];
    return;
  }
  const image = document.createElement('img');
  image.className = 'equip-item-icon';
  image.src = url;
  image.alt = '';
  container.replaceChildren(image);
}

export function mountDuelEquipment(root: HTMLElement, getBuild: () => DuelBuild) {
  root.innerHTML = `
    <div class="duel-loadout">
      <div class="duel-paperdoll">
        <div class="equip-slot-stack" data-armor-slots></div>
        <div class="duel-equipment-preview">
          <canvas width="${EQUIPMENT_PREVIEW.size}" height="${EQUIPMENT_PREVIEW.size}" role="img"></canvas>
          <div class="equip-ammo-slot" data-ammo-slot></div>
        </div>
        <div class="equip-slot-stack" data-weapon-slots></div>
      </div>
      <p class="duel-equipment-totals" data-equipment-totals></p>
    </div>
    <div class="duel-catalog">
      <div class="duel-catalog-heading">
        <button type="button" data-gear-back>Slots</button>
        <h4 data-gear-category></h4>
      </div>
      <div class="duel-catalog-body">
        <div class="duel-catalog-grid" role="group" aria-label="PvP gear"></div>
        <div class="duel-gear-detail" aria-live="polite"></div>
      </div>
      <div class="duel-gear-actions">
        <button type="button" data-equip>Equip</button>
        <button type="button" data-unequip>Unequip</button>
      </div>
    </div>`;
  const el = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const grid = el('.duel-catalog-grid');
  const detail = el('.duel-gear-detail');
  const equip = el<HTMLButtonElement>('[data-equip]');
  const unequip = el<HTMLButtonElement>('[data-unequip]');
  const canvas = el<HTMLCanvasElement>('canvas');
  let slot: EquipSlot = 'weapon';
  let selectedId: string | undefined;
  let lastClass: DuelBuild['classId'] | undefined;
  let lastWeapon: string | undefined;
  let stopPreview: (() => void) | undefined;
  const slots = new Map<EquipSlot, HTMLButtonElement>();

  function mountSlots(parent: HTMLElement, keys: readonly EquipSlot[]) {
    for (const key of keys) {
      const wrapper = document.createElement('div');
      wrapper.className = 'equip-slot-with-label';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'equip-slot-square';
      button.innerHTML = '<span class="equip-slot-icon" aria-hidden="true"></span>';
      button.addEventListener('click', () => {
        slot = key;
        selectedId = getBuild().gear[key];
        root.dataset.picker = 'open';
        render();
        if (el('[data-gear-back]').getClientRects().length) grid.querySelector('button')?.focus();
      });
      const label = document.createElement('span');
      label.className = 'equip-slot-label';
      label.textContent = EQUIP_SLOT_LABELS[key];
      wrapper.append(button, label);
      parent.append(wrapper);
      slots.set(key, button);
    }
  }

  function renderTotals() {
    const build = getBuild();
    const troop = DUEL_CLASSES.find(({ id }) => id === build.classId)!;
    const stats = deriveStats(troop, build.attributes, build.gear, undefined, undefined, undefined, DUEL_LEVEL);
    el('[data-equipment-totals]').textContent = `${stats.maxHp} HP · ${stats.maxMp ?? 0} MP · ${stats.damage} DMG · ${stats.magicAttack} MATK · ${stats.def ?? 0} DEF`;
  }

  function render() {
    const build = getBuild();
    const troop = DUEL_CLASSES.find(({ id }) => id === build.classId)!;
    if (lastClass !== build.classId) {
      slot = 'weapon';
      selectedId = build.gear.weapon;
      delete root.dataset.picker;
    }
    if (lastClass !== build.classId || lastWeapon !== build.gear.weapon) {
      lastClass = build.classId;
      lastWeapon = build.gear.weapon;
      canvas.setAttribute('aria-label', `${troop.name} equipment preview`);
      stopPreview?.();
      stopPreview = drawEquipmentPreview(canvas, build.classId, lastWeapon, undefined, false);
    }
    for (const [key, button] of slots) {
      const catalog = duelGear(build.classId, key);
      const equipped = catalog.find(({ id }) => id === build.gear[key]);
      button.className = `equip-slot-square${equipped ? ` filled rarity-${equipped.rarity}` : ''}`;
      button.classList.toggle('active', slot === key);
      button.classList.toggle('locked', !catalog.length);
      button.disabled = !catalog.length;
      button.setAttribute('aria-pressed', String(slot === key));
      button.title = `${EQUIP_SLOT_LABELS[key]} · ${equipped?.name ?? (button.disabled ? 'Unavailable for this class' : 'Empty')}`;
      button.setAttribute('aria-label', button.title);
      gearIcon(button.querySelector('span')!, key, equipped);
    }
    el('[data-gear-category]').textContent = `${EQUIP_SLOT_LABELS[slot]} · PvP Gear`;
    const catalog = duelGear(build.classId, slot);
    const equipped = catalog.find(({ id }) => id === build.gear[slot]);
    const otherAccessory = slot === 'accessory1' ? build.gear.accessory2 : slot === 'accessory2' ? build.gear.accessory1 : undefined;
    const selected = catalog.find(({ id }) => id === selectedId);
    unequip.hidden = slot === 'weapon' || !equipped;
    equip.disabled = !selected || selected.id === equipped?.id || selected.id === otherAccessory;
    equip.textContent = selected && selected.id === equipped?.id ? 'Equipped' : 'Equip';
    const focusedItem = (document.activeElement as HTMLElement | null)?.dataset.duelItem;
    grid.replaceChildren(...catalog.map((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `equip-bag-tile rarity-${item.rarity}`;
      button.dataset.duelItem = item.id;
      button.title = item.id === equipped?.id ? `${item.name} · Equipped` : item.name;
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(item.id === selectedId));
      button.innerHTML = '<span class="equip-bag-icon" aria-hidden="true"></span>';
      gearIcon(button.querySelector('span')!, slot, item);
      button.addEventListener('click', () => {
        selectedId = item.id;
        render();
      });
      return button;
    }));
    if (focusedItem) [...grid.querySelectorAll('button')].find((button) =>
      button.dataset.duelItem === focusedItem)?.focus({ preventScroll: true });
    detail.replaceChildren();
    if (!selected) {
      detail.textContent = 'Select an item to compare its stats.';
    } else {
      const title = document.createElement('strong');
      title.textContent = selected.name;
      const stats = document.createElement('small');
      stats.textContent = formatEquipStats(selected.stats, selected);
      detail.append(title, stats);
      const changes = compareStats(selected.stats, equipped?.stats ?? {}).filter(({ diff }) => diff !== 0);
      if (selected.id === otherAccessory) {
        detail.append('Equipped in your other accessory slot.');
      } else if (changes.length) {
        const comparison = document.createElement('div');
        comparison.className = 'duel-gear-comparison';
        comparison.setAttribute('aria-label', 'Changes from equipped item');
        for (const { label, diff, suffix, better } of changes) {
          const change = document.createElement('span');
          change.className = better > 0 ? 'up' : 'down';
          change.textContent = `${fmtSigned(diff)}${suffix} ${label}`;
          comparison.append(change);
        }
        detail.append(comparison);
      }
    }
    renderTotals();
  }

  function showSlots() {
    delete root.dataset.picker;
    slots.get(slot)?.focus({ preventScroll: true });
  }

  mountSlots(el('[data-armor-slots]'), ARMOR_SLOTS);
  mountSlots(el('[data-weapon-slots]'), WEAPON_AND_ACCESSORY_SLOTS);
  mountSlots(el('[data-ammo-slot]'), ['ammo']);
  el('[data-gear-back]').addEventListener('click', showSlots);
  equip.addEventListener('click', () => {
    if (!selectedId || equip.disabled) return;
    getBuild().gear[slot] = selectedId;
    render();
    showSlots();
  });
  unequip.addEventListener('click', () => {
    delete getBuild().gear[slot];
    render();
    showSlots();
  });
  return { render, renderTotals };
}
