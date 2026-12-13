// Floating Equip / Keep bubble shown when newly acquired equipment is
// compatible with and stronger than what an active-party troop currently wears.
import { getItemIconUrl } from '../game/assets';
import { sound } from '../game/audio';
import type { ProgressionStore } from '../game/save';
import {
  EQUIP_RARITY_LABELS,
  EQUIP_SLOT_LABELS,
  EQUIPMENT_BY_ID,
} from '../sim/equipment';
import {
  detectNewlyAcquiredEquipment,
  findEquipUpgradesForItem,
  type EquipUpgradeTarget,
} from '../sim/equipUpgrade';
import { equipItem, markUnseenEquipUpgrades } from '../sim/progression';
import { getPortraitStyle } from './partyCards';

const AUTO_DISMISS_MS = 12_000;

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hasBlockingModalOpen(): boolean {
  return Boolean(document.querySelector('dialog[open]:not(.map-loading)'));
}

export interface EquipLootBubbleHandle {
  /** Re-sync baseline items snapshot (e.g. after loading a save). */
  syncBaseline(): void;
  /** Manually enqueue an equipment item ID (e.g. for QA/testing). */
  enqueue(itemId: string): void;
  destroy(): void;
}

export function mountEquipLootBubble(
  appRoot: HTMLElement,
  store: ProgressionStore,
  onEquipped?: () => void,
): EquipLootBubbleHandle {
  const host = document.createElement('aside');
  host.id = 'equip-loot-bubble';
  host.className = 'equip-loot-bubble';
  host.setAttribute('role', 'region');
  host.setAttribute('aria-label', 'New stronger equipment');
  host.setAttribute('aria-live', 'polite');
  host.hidden = true;
  appRoot.append(host);

  let prevItems: Record<string, number> = { ...store.state.items };
  const queue: string[] = [];
  let activeItemId: string | null = null;
  let activeTargets: EquipUpgradeTarget[] = [];
  let selectedTroopId: string | null = null;

  // Auto-dismiss countdown state (paused on hover/focus or while a modal is open).
  let remainingMs = AUTO_DISMISS_MS;
  let lastTickAt = 0;
  let rafId = 0;
  let pausedByUser = false;
  let progressBarEl: HTMLElement | null = null;

  function stopTimer(): void {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function startTimer(): void {
    stopTimer();
    lastTickAt = performance.now();
    const tick = (now: number) => {
      if (!activeItemId) {
        rafId = 0;
        return;
      }
      const dt = Math.max(0, now - lastTickAt);
      lastTickAt = now;
      if (!pausedByUser && !hasBlockingModalOpen()) {
        remainingMs = Math.max(0, remainingMs - dt);
        if (progressBarEl) {
          progressBarEl.style.transform = `scaleX(${(remainingMs / AUTO_DISMISS_MS).toFixed(4)})`;
        }
        if (remainingMs <= 0) {
          dismissActive();
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function dismissActive(): void {
    stopTimer();
    activeItemId = null;
    activeTargets = [];
    selectedTroopId = null;
    host.hidden = true;
    host.innerHTML = '';
    progressBarEl = null;
    tryShowNext();
  }

  function renderActive(): void {
    if (!activeItemId) return;
    const item = EQUIPMENT_BY_ID[activeItemId];
    if (!item || activeTargets.length === 0) {
      dismissActive();
      return;
    }
    const target = activeTargets.find((t) => t.troopId === selectedTroopId) ?? activeTargets[0];
    selectedTroopId = target.troopId;

    const iconUrl = getItemIconUrl(item.id);
    const iconHtml = iconUrl
      ? `<img src="${iconUrl}" width="36" height="36" alt="">`
      : `<span class="elb-icon-fallback">${esc(item.name.slice(0, 2))}</span>`;

    const cpLabel = target.cpDelta > 0 ? `+${target.cpDelta} CP` : 'Empty slot';
    const subTag = target.isEmptySlot && target.cpDelta > 0 ? 'Empty slot' : EQUIP_SLOT_LABELS[target.slot];
    const deltasHtml = target.statDeltas.length > 0
      ? target.statDeltas.map((d) => `<span class="elb-stat-chip">${esc(d)}</span>`).join('')
      : '<span class="elb-stat-chip">Upgrade</span>';

    const totalWaiting = queue.length + 1;
    const queueBadge = totalWaiting > 1
      ? `<span class="elb-queue-badge" title="${queue.length} more upgrade${queue.length === 1 ? '' : 's'} waiting">1 of ${totalWaiting}</span>`
      : '';

    const portraitsHtml = activeTargets.map((t) => {
      const style = getPortraitStyle(t.troopId);
      const isSelected = t.troopId === target.troopId;
      const bgStyle = style
        ? ` style="background-image:${style.backgroundImage};background-position:${style.backgroundPosition}"`
        : '';
      const fallback = style ? '' : esc(t.troopName.slice(0, 2));
      const cpHint = t.cpDelta > 0 ? ` (+${t.cpDelta} CP)` : ' (Empty slot)';
      return `<button type="button"
        class="elb-hero-btn${isSelected ? ' selected' : ''}"
        data-elb-troop="${esc(t.troopId)}"
        aria-pressed="${isSelected}"
        title="${esc(t.troopName)}${cpHint}">
        <span class="elb-hero-portrait"${bgStyle}>${fallback}</span>
      </button>`;
    }).join('');

    host.className = `equip-loot-bubble rarity-${item.rarity}`;
    host.innerHTML = `
      <div class="elb-top">
        <span class="elb-kicker">Stronger Gear</span>
        <div class="elb-top-right">
          ${queueBadge}
          <span class="elb-rarity rarity-${item.rarity}">${esc(EQUIP_RARITY_LABELS[item.rarity])}</span>
        </div>
      </div>
      <div class="elb-main">
        <div class="elb-item-icon rarity-${item.rarity}">${iconHtml}</div>
        <div class="elb-item-info">
          <strong class="elb-item-name">${esc(item.name)}</strong>
          <div class="elb-meta-row">
            <span class="elb-slot-label">${esc(subTag)}</span>
            <span class="elb-cp-delta">${esc(cpLabel)}</span>
          </div>
          <div class="elb-stats">${deltasHtml}</div>
        </div>
      </div>
      <div class="elb-heroes-row">
        <span class="elb-for-label">For <b>${esc(target.troopName)}</b></span>
        <div class="elb-hero-list" role="group" aria-label="Choose character to equip">
          ${portraitsHtml}
        </div>
      </div>
      <div class="elb-actions">
        <button type="button" class="elb-btn elb-btn-keep" data-elb-action="keep">Keep</button>
        <button type="button" class="elb-btn elb-btn-equip" data-elb-action="equip">Equip</button>
      </div>
      <div class="elb-timer-track" aria-hidden="true">
        <div class="elb-timer-fill" style="transform:scaleX(${(remainingMs / AUTO_DISMISS_MS).toFixed(4)})"></div>
      </div>
    `;
    progressBarEl = host.querySelector<HTMLElement>('.elb-timer-fill');
    host.hidden = false;

    for (const btn of host.querySelectorAll<HTMLButtonElement>('[data-elb-troop]')) {
      btn.addEventListener('click', () => {
        selectedTroopId = btn.dataset.elbTroop ?? null;
        sound.ui('ui_click');
        renderActive();
      });
    }

    host.querySelector<HTMLButtonElement>('[data-elb-action="keep"]')?.addEventListener('click', () => {
      sound.ui('ui_click');
      dismissActive();
    });

    host.querySelector<HTMLButtonElement>('[data-elb-action="equip"]')?.addEventListener('click', async () => {
      if (!activeItemId) return;
      const itemId = activeItemId;
      const chosen = activeTargets.find((t) => t.troopId === selectedTroopId) ?? activeTargets[0];
      if (!chosen) {
        dismissActive();
        return;
      }
      sound.ui('ui_click');
      await store.commit((cur) => equipItem(cur, chosen.troopId, chosen.slot, itemId));
      onEquipped?.();
      dismissActive();
    });
  }

  function tryShowNext(): void {
    if (activeItemId) return;
    if (hasBlockingModalOpen()) return;

    while (queue.length > 0) {
      const nextId = queue.shift()!;
      const targets = findEquipUpgradesForItem(store.state, nextId);
      if (targets.length === 0) continue;
      activeItemId = nextId;
      activeTargets = targets;
      selectedTroopId = targets[0].troopId;
      remainingMs = AUTO_DISMISS_MS;
      renderActive();
      startTimer();
      return;
    }
  }

  function enqueueItems(itemIds: string[]): void {
    if (itemIds.length === 0) return;
    const upgradeIds: string[] = [];
    for (const id of itemIds) {
      const targets = findEquipUpgradesForItem(store.state, id);
      if (targets.length === 0) continue;
      upgradeIds.push(id);
      if (activeItemId !== id && !queue.includes(id)) {
        queue.push(id);
      }
    }
    if (upgradeIds.length > 0) {
      void store.commit((cur) => markUnseenEquipUpgrades(cur, upgradeIds));
    }
    if (activeItemId) {
      // Refresh queue badge count if another upgrade arrived while one is open.
      renderActive();
    } else {
      tryShowNext();
    }
  }

  host.addEventListener('pointerenter', () => { pausedByUser = true; });
  host.addEventListener('pointerleave', () => { pausedByUser = false; });
  host.addEventListener('focusin', () => { pausedByUser = true; });
  host.addEventListener('focusout', () => { pausedByUser = false; });

  // Watch for <dialog> open/close so queued bubbles appear as soon as a modal closes.
  const modalObserver = new MutationObserver(() => {
    if (!hasBlockingModalOpen() && !activeItemId && queue.length > 0) {
      tryShowNext();
    }
  });
  modalObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ['open'],
    subtree: true,
  });

  let destroyed = false;
  store.onChange((p) => {
    if (destroyed) return;
    const gained = detectNewlyAcquiredEquipment(prevItems, p.items);
    prevItems = { ...p.items };
    if (gained.length > 0) {
      enqueueItems(gained);
      return;
    }
    // If an active bubble is visible, re-validate in case the player equipped/changed gear elsewhere.
    if (activeItemId) {
      const refreshed = findEquipUpgradesForItem(p, activeItemId);
      if (refreshed.length === 0) {
        dismissActive();
      } else {
        activeTargets = refreshed;
        if (!refreshed.some((t) => t.troopId === selectedTroopId)) {
          selectedTroopId = refreshed[0].troopId;
        }
        renderActive();
      }
    }
  });

  return {
    syncBaseline() {
      prevItems = { ...store.state.items };
    },
    enqueue(itemId: string) {
      enqueueItems([itemId]);
    },
    destroy() {
      destroyed = true;
      stopTimer();
      modalObserver.disconnect();
      host.remove();
    },
  };
}
