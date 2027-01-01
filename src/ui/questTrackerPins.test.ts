import { describe, expect, it } from 'vitest';
import { createQuestPinStore, HIDDEN_QUESTS_KEY, hudToggleSwitchHtml } from './questTrackerPins';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

describe('createQuestPinStore', () => {
  it('defaults newly active quests to pinned (shown on HUD)', () => {
    const pins = createQuestPinStore(memoryStorage());
    expect(pins.isPinned('ch5-frozen-in-time')).toBe(true);
    expect(pins.isPinned('lq-trailhead')).toBe(true);
    expect(pins.hiddenIds()).toEqual([]);
  });

  it('persists unpinned quests and restores them on reload', () => {
    const storage = memoryStorage();
    const first = createQuestPinStore(storage);
    first.setPinned('lq-trailhead', false);
    expect(first.isPinned('lq-trailhead')).toBe(false);
    expect(first.isPinned('ch5-frozen-in-time')).toBe(true);

    const reloaded = createQuestPinStore(storage);
    expect(reloaded.isPinned('lq-trailhead')).toBe(false);
    expect(reloaded.isPinned('ch5-frozen-in-time')).toBe(true);

    expect(reloaded.toggle('lq-trailhead')).toBe(true);
    expect(reloaded.isPinned('lq-trailhead')).toBe(true);

    const afterRePin = createQuestPinStore(storage);
    expect(afterRePin.isPinned('lq-trailhead')).toBe(true);
    expect(afterRePin.hiddenIds()).toEqual([]);
  });

  it('handles corrupt or missing storage gracefully', () => {
    const corrupt = memoryStorage({ [HIDDEN_QUESTS_KEY]: '{not-json' });
    const pins = createQuestPinStore(corrupt);
    expect(pins.isPinned('any-quest')).toBe(true);

    const noStorage = createQuestPinStore(null);
    expect(noStorage.toggle('q1')).toBe(false);
    expect(noStorage.isPinned('q1')).toBe(false);
  });

  it('renders an accessible switch button', () => {
    const onHtml = hudToggleSwitchHtml('q1', 'Frozen in Time', true);
    expect(onHtml).toContain('role="switch"');
    expect(onHtml).toContain('aria-checked="true"');
    expect(onHtml).toContain('data-toggle-hud="q1"');

    const offHtml = hudToggleSwitchHtml('q1', 'Frozen in Time', false);
    expect(offHtml).toContain('aria-checked="false"');
  });
});
