// Local persistence for quests hidden from the HUD mini card (#quest-tracker).
// Newly active quests default to shown (pinned); toggling OFF or clicking × adds the id here.

export const HIDDEN_QUESTS_KEY = 'lantern-hidden-quests';

export interface QuestPinStore {
  isPinned: (id: string) => boolean;
  setPinned: (id: string, pinned: boolean) => void;
  toggle: (id: string) => boolean;
  hiddenIds: () => string[];
}

export function createQuestPinStore(storage?: Pick<Storage, 'getItem' | 'setItem'> | null): QuestPinStore {
  const hidden = new Set<string>();
  const backing = storage === undefined ? safeLocalStorage() : storage;

  if (backing) {
    try {
      const raw = backing.getItem(HIDDEN_QUESTS_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === 'string' && item.length > 0) hidden.add(item);
          }
        }
      }
    } catch {
      // Ignore corrupt or inaccessible storage.
    }
  }

  function persist(): void {
    if (!backing) return;
    try {
      backing.setItem(HIDDEN_QUESTS_KEY, JSON.stringify([...hidden]));
    } catch {
      // Storage can be disabled or full.
    }
  }

  function isPinned(id: string): boolean {
    return !hidden.has(id);
  }

  function setPinned(id: string, pinned: boolean): void {
    const changed = pinned ? hidden.delete(id) : !hidden.has(id) && (hidden.add(id), true);
    if (changed) persist();
  }

  function toggle(id: string): boolean {
    const next = !isPinned(id);
    setPinned(id, next);
    return next;
  }

  return {
    isPinned,
    setPinned,
    toggle,
    hiddenIds: () => [...hidden],
  };
}

export function hudToggleSwitchHtml(id: string, title: string, pinned: boolean): string {
  const safeTitle = title.replace(/"/g, '&quot;');
  return `<button type="button" role="switch" aria-checked="${pinned}" class="rj-hud-toggle" data-toggle-hud="${id}" aria-label="Show ${safeTitle} on HUD mini card" title="${pinned ? 'Shown on HUD mini card' : 'Hidden from HUD mini card'}"><span class="rj-hud-toggle-label">Show on HUD</span><span class="rj-hud-switch" aria-hidden="true"><span class="rj-hud-thumb"></span></span></button>`;
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}
