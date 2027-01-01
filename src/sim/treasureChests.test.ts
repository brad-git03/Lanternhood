import { describe, expect, it } from 'vitest';
import { EQUIPMENT } from './equipment';
import { createProgression, normalizeProgression, type Progression } from './progression';
import { nextRandom } from './rng';
import { getTreasureChest } from './treasureChestCatalog';
import { openTreasureChest, rollTreasureReward } from './treasureChests';

const id = 'treasure-chest';
const stocked = (): Progression => ({ ...createProgression(), items: { [id]: 12 } });

function seededRandom() {
  let seed = 945;
  return () => {
    const next = nextRandom(seed);
    seed = next.state;
    return next.value;
  };
}

describe('Treasure Chest rewards', () => {
  it('offers all catalog gear with the supported rarity percentages and weighted categories', () => {
    const chest = getTreasureChest(id)!;
    const tierWeights = Object.fromEntries(chest.tiers.map(({ rarity, weight }) => [rarity, weight]));
    expect(tierWeights).toEqual({ common: 85, rare: 12, legendary: 2.8, mythic: .2 });
    expect(chest.tiers.flatMap((tier) => tier.categories.flatMap((category) => category.items.map(({ item }) => item.id))).sort())
      .toEqual(EQUIPMENT.map((item) => item.id).sort());
    for (const [roll, rarity] of [[.849, 'common'], [.851, 'rare'], [.971, 'legendary'], [.999, 'mythic']] as const) {
      expect(rollTreasureReward(chest, () => roll)?.item.rarity).toBe(rarity);
    }
    const values = [.1, .4, .1];
    expect(rollTreasureReward(chest, () => values.shift()!)?.item.kind).toBe('armor');
  });

  it('gives bulk and single openings the same per-chest rolls', () => {
    const bulk = openTreasureChest(stocked(), id, 10, 1, seededRandom());
    if (!bulk.ok) throw Error(bulk.reason);
    let state = stocked();
    const random = seededRandom();
    for (let i = 0; i < 10; i++) {
      const single = openTreasureChest(state, id, 1, i + 1, random);
      if (!single.ok) throw Error(single.reason);
      expect(single.rewards).toEqual([bulk.rewards[i]]);
      state = single.state;
    }
    expect(state.items).toEqual(bulk.state.items);
    expect(state.equipInstances).toEqual(bulk.state.equipInstances);
  });

  it('rejects invalid counts, depleted stacks and already-committed openings after loading', () => {
    const p = stocked();
    expect(openTreasureChest(p, id, 11, 1)).toMatchObject({ ok: false, reason: 'invalid-quantity' });
    expect(openTreasureChest(p, id, 1.5, 1)).toMatchObject({ ok: false, reason: 'invalid-quantity' });
    const result = openTreasureChest(p, id, 10, 1, seededRandom());
    if (!result.ok) throw Error(result.reason);
    const reloaded = normalizeProgression(JSON.parse(JSON.stringify(result.state)));
    expect(reloaded.items[id]).toBe(2);
    expect(Object.keys(reloaded.equipInstances).length + Object.values(reloaded.items).reduce((n, count) => n + count, 0))
      .toBe(12);
    expect(openTreasureChest(reloaded, id, 1, 1)).toMatchObject({ ok: false, reason: 'chest-already-opened' });
    expect(openTreasureChest(reloaded, id, 3, 2)).toMatchObject({ ok: false, reason: 'insufficient-chests' });
    expect(p.items).toEqual({ [id]: 12 });
  });
});
