import { describe, expect, it } from 'vitest';
import { createProgression, equipItem, toggleFavoriteItem } from './progression';
import {
  buyToolShopItem,
  calculateSellSummary,
  getSellableItems,
  rollToolShopOffers,
  sellToolShopItems,
} from './toolShop';

describe('toolShop', () => {
  it('rolls seeded random offers priced in Gold and allows buying', () => {
    const offers = rollToolShopOffers(1337, 6);
    expect(offers).toHaveLength(6);
    for (const o of offers) expect(o.price).toBeGreaterThan(0);

    const p = { ...createProgression(), gold: 2000 };
    const target = offers[0];
    const beforeQty = p.items[target.itemId] ?? 0;
    const bought = buyToolShopItem(p, target);
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    expect(bought.state.gold).toBe(2000 - target.price);
    expect(bought.state.items[target.itemId]).toBe(beforeQty + 1);

    const broke = buyToolShopItem({ ...p, gold: 0 }, target);
    expect(broke).toEqual({ ok: false, reason: 'insufficient-gold' });
  });

  it('excludes equipped copies and favorite items from sellable inventory', () => {
    let p = createProgression();
    p = {
      ...p,
      items: {
        ...p.items,
        'watchmans-shortsword': 2,
        'lantern-hood': 1,
        'bone-shard': 5,
      },
    };
    // Equip 1 watchmans-shortsword (1 spare remains) and 1 lantern-hood (0 spare remain)
    const eq1 = equipItem(p, 'warden', 'weapon', 'watchmans-shortsword');
    expect(eq1.ok).toBe(true);
    if (eq1.ok) p = eq1.state;
    const eq2 = equipItem(p, 'wizard', 'helm', 'lantern-hood');
    expect(eq2.ok).toBe(true);
    if (eq2.ok) p = eq2.state;

    // Mark bone-shard as favorite
    const fav = toggleFavoriteItem(p, 'bone-shard');
    expect(fav.ok).toBe(true);
    if (fav.ok) p = fav.state;

    const sellable = getSellableItems(p);
    const sword = sellable.find((i) => i.itemId === 'watchmans-shortsword');
    expect(sword?.sellableQty).toBe(1);
    expect(sellable.find((i) => i.itemId === 'lantern-hood')).toBeUndefined();
    expect(sellable.find((i) => i.itemId === 'bone-shard')).toBeUndefined();
  });

  it('sells both gear and materials and credits Gold', () => {
    const p = {
      ...createProgression(),
      marks: 10,
      gold: 100,
      items: {
        'iron-cap': 2,
        'bone-shard': 3,
      },
    };
    const summary = calculateSellSummary(p, { 'iron-cap': 1, 'bone-shard': 2 });
    expect(summary.totalCount).toBe(3);
    expect(summary.totalGold).toBeGreaterThan(0);

    const sold = sellToolShopItems(p, { 'iron-cap': 1, 'bone-shard': 2 });
    expect(sold.ok).toBe(true);
    if (!sold.ok) return;
    expect(sold.state.gold).toBe(100 + summary.totalGold);
    expect(sold.state.marks).toBe(10);
    expect(sold.state.items['iron-cap']).toBe(1);
    expect(sold.state.items['bone-shard']).toBe(1);
  });

  it('sells surplus town goods from workers for Gold', () => {
    const base = createProgression();
    const p = {
      ...base,
      marks: 5,
      gold: 50,
      town: {
        ...base.town,
        goods: { ...base.town.goods, redHerb: 10, goldSalmon: 4 },
      },
    };
    const sellable = getSellableItems(p);
    expect(sellable.find((i) => i.itemId === 'goods:redHerb')?.sellableQty).toBe(10);
    expect(sellable.find((i) => i.itemId === 'goods:goldSalmon')?.unitPrice).toBe(30);

    const sold = sellToolShopItems(p, { 'goods:redHerb': 6, 'goods:goldSalmon': 2 });
    expect(sold.ok).toBe(true);
    if (!sold.ok) return;
    expect(sold.totalGold).toBe(6 * 10 + 2 * 30);
    expect(sold.state.gold).toBe(50 + 120);
    expect(sold.state.marks).toBe(5);
    expect(sold.state.town.goods.redHerb).toBe(4);
    expect(sold.state.town.goods.goldSalmon).toBe(2);
  });
});
