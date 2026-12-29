import { describe, expect, it } from 'vitest';
import { ProgressionStore } from '../game/save';
import {
  clearNewItems,
  createProgression,
  equipItem,
  normalizeProgression,
  sortNewestFirst,
  trackNewlyAcquiredItems,
  unequipItem,
} from './progression';

describe('NEW item badge tracking and newest-first ordering', () => {
  it('marks brand-new items (0 -> 1+) and new rolled gear instances as NEW with monotonic order', () => {
    const base = createProgression();
    const withDrop = {
      ...base,
      items: { ...base.items, 'slime-gel': 2 },
      equipInstances: {
        ...base.equipInstances,
        'inst:1': { id: 'inst:1', itemId: 'iron-cap', options: [{ stat: 'maxHp' as const, value: 12, tier: 'blue' as const }] },
      },
    };

    const tracked = trackNewlyAcquiredItems(base, withDrop, 1_000);
    expect(tracked.newItems).toEqual(['slime-gel', 'inst:1']);
    expect(tracked.itemAcquiredAt['slime-gel']).toBe(1_000);
    expect(tracked.itemAcquiredAt['inst:1']).toBe(1_001);

    // Gaining more of an already-owned stack does NOT re-mark it NEW or reorder it.
    const cleared = clearNewItems(tracked, ['slime-gel']);
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;

    const gainedMore = {
      ...cleared.state,
      items: { ...cleared.state.items, 'slime-gel': 5 },
    };
    const afterMore = trackNewlyAcquiredItems(cleared.state, gainedMore, 2_000);
    expect(afterMore.newItems).toEqual(['inst:1']);
    expect(afterMore.itemAcquiredAt['slime-gel']).toBe(1_000);
  });

  it('prunes consumed items and marks them NEW again if re-acquired later', () => {
    const base = createProgression();
    const acquired = trackNewlyAcquiredItems(
      base,
      { ...base, items: { ...base.items, 'chipped-bone': 1 } },
      1_000,
    );
    expect(acquired.newItems).toContain('chipped-bone');

    const { 'chipped-bone': _removed, ...restItems } = acquired.items;
    const consumed = trackNewlyAcquiredItems(acquired, { ...acquired, items: restItems }, 2_000);
    expect(consumed.newItems).not.toContain('chipped-bone');
    expect(consumed.itemAcquiredAt['chipped-bone']).toBeUndefined();

    const reacquired = trackNewlyAcquiredItems(
      consumed,
      { ...consumed, items: { ...consumed.items, 'chipped-bone': 1 } },
      3_000,
    );
    expect(reacquired.newItems).toContain('chipped-bone');
    expect(reacquired.itemAcquiredAt['chipped-bone']).toBe(3_000);
  });

  it('clears NEW on equip and never marks NEW on unequip', () => {
    const raw = createProgression();
    const { 'crypt-mail': _starter, ...itemsWithoutArmor } = raw.items;
    const base = { ...raw, items: itemsWithoutArmor };
    const withArmor = trackNewlyAcquiredItems(
      base,
      { ...base, items: { ...base.items, 'crypt-mail': 1 } },
      5_000,
    );
    expect(withArmor.newItems).toContain('crypt-mail');

    const equipped = equipItem(withArmor, 'warden', 'armor', 'crypt-mail');
    expect(equipped.ok).toBe(true);
    if (!equipped.ok) return;
    expect(equipped.state.newItems).not.toContain('crypt-mail');
    expect(equipped.state.itemAcquiredAt['crypt-mail']).toBe(5_000);

    const unequipped = unequipItem(equipped.state, 'warden', 'armor');
    expect(unequipped.ok).toBe(true);
    if (!unequipped.ok) return;
    const reconciled = trackNewlyAcquiredItems(equipped.state, unequipped.state, 6_000);
    expect(reconciled.newItems).not.toContain('crypt-mail');
    expect(reconciled.itemAcquiredAt['crypt-mail']).toBe(5_000);
  });

  it('sorts newest-acquired items to index 0 even after NEW clears, keeping legacy items in original order', () => {
    const entries = [
      { id: 'crystal:cyan' },
      { id: 'crystal:purple' },
      { id: 'loot:legacy-a' },
      { id: 'loot:first-new' },
      { id: 'loot:second-new' },
      { id: 'loot:legacy-b' },
    ];
    const sorted = sortNewestFirst(
      entries,
      (e) => (e.id.startsWith('loot:') ? e.id.slice(5) : null),
      { 'first-new': 100, 'second-new': 200 },
    );
    expect(sorted.map((e) => e.id)).toEqual([
      'loot:second-new',
      'loot:first-new',
      'crystal:cyan',
      'crystal:purple',
      'loot:legacy-a',
      'loot:legacy-b',
    ]);
  });

  it('persists through normalizeProgression and automatically tracks commits in ProgressionStore', async () => {
    const store = new ProgressionStore();
    await store.commit((p) => ({
      ok: true,
      state: { ...p, items: { ...p.items, 'slime-gel': 1 } },
    }));
    await store.commit((p) => ({
      ok: true,
      state: {
        ...p,
        equipInstances: {
          ...p.equipInstances,
          'inst:42': { id: 'inst:42', itemId: 'iron-cap', options: [{ stat: 'maxHp' as const, value: 12, tier: 'blue' as const }] },
        },
      },
    }));

    expect(store.state.newItems).toEqual(['slime-gel', 'inst:42']);
    expect(store.state.itemAcquiredAt['inst:42']).toBeGreaterThan(store.state.itemAcquiredAt['slime-gel']);

    // Persists across save/reload normalization and drops unowned refs.
    const normalized = normalizeProgression({
      ...store.state,
      newItems: [...store.state.newItems, 'ghost-item'],
      itemAcquiredAt: { ...store.state.itemAcquiredAt, 'ghost-item': 999_999 },
    });
    expect(normalized.newItems).toEqual(['slime-gel', 'inst:42']);
    expect(normalized.itemAcquiredAt['ghost-item']).toBeUndefined();
    expect(normalized.itemAcquiredAt['inst:42']).toBe(store.state.itemAcquiredAt['inst:42']);

    // Clearing one item leaves the other NEW and preserves sort order.
    await store.commit((p) => clearNewItems(p, ['inst:42']));
    expect(store.state.newItems).toEqual(['slime-gel']);
    expect(store.state.itemAcquiredAt['inst:42']).toBeGreaterThan(store.state.itemAcquiredAt['slime-gel']);
  });
});
