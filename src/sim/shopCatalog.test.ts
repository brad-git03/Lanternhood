import { afterEach, describe, expect, it } from 'vitest';
import { resetDevConfig, updateDevConfig } from './devConfig';
import { boostedCombatXp, elapseManuals } from './manuals';
import { rollDropsFromTable } from './monsters';
import { createProgression, normalizeProgression } from './progression';
import { SHOP_CATALOG, buyShopOffer } from './shopCatalog';

describe('shop catalog', () => {
  afterEach(resetDevConfig);

  const rich = () => ({ ...createProgression(), marks: 200 });

  it('stocks twenty one-time recruits with scaled Rank prices and respects legacy hires and sold stock', () => {
    updateDevConfig({ exclusiveClassShopOpen: true });
    const recruits = SHOP_CATALOG.filter((offer) => offer.category === 'Class');
    expect(recruits).toHaveLength(20);
    expect(recruits).toContainEqual(expect.objectContaining({
      id: 'aegis-sage', name: 'Aegis Sage', price: 250, unlockRank: 10, icon: 'aegis-sage-aegis-ward',
    }));
    const wealthy = () => ({ ...createProgression(), marks: 2000 });
    for (const offer of recruits) {
      const purchase = buyShopOffer(wealthy(), offer.id, 1);
      expect(purchase.ok).toBe(true);
      if (purchase.ok) expect(buyShopOffer(purchase.state, offer.id, 1)).toEqual({ ok: false, reason: 'out-of-stock' });
    }
    const legacy = normalizeProgression({ marks: 200, hiredTroops: { archer: 2 }, shopStock: { archer: 1 } });
    expect(legacy.hiredTroops.archer).toBe(2);
    expect(buyShopOffer(legacy, 'archer', 1)).toEqual({ ok: false, reason: 'out-of-stock' });
  });

  it('buys equipment and brewing goods in stacks with one wallet deduction', () => {
    const p = rich();
    const gear = buyShopOffer(p, 'watchmans-shortsword', 3);
    expect(gear.ok && gear.state.marks).toBe(158);
    expect(gear.ok && gear.state.items['watchmans-shortsword']).toBe(p.items['watchmans-shortsword'] + 3);
    const herbs = buyShopOffer(p, 'red-herb', 4);
    expect(herbs.ok && herbs.state.town.goods.redHerb).toBe(4);
    expect(herbs.ok && herbs.state.marks).toBe(192);
    expect(buyShopOffer(p, 'red-herb', 0.5)).toEqual({ ok: false, reason: 'invalid-quantity' });
    expect(buyShopOffer(p, 'red-herb', 101)).toEqual({ ok: false, reason: 'insufficient-marks' });
  });

  it('extends an identical manual, requests tier-specific consent, and keeps the other buff', () => {
    const first = buyShopOffer(rich(), 'exp-25', 1);
    if (!first.ok) throw Error(first.reason);
    const elapsed = { ...first.state, manuals: elapseManuals(first.state.manuals, 120_000) };
    const extended = buyShopOffer(elapsed, 'exp-25', 1);
    if (!extended.ok) throw Error(extended.reason);
    expect(extended.state.manuals.exp).toEqual({ tier: 25, remainingMs: 1_680_000 });
    expect(buyShopOffer(extended.state, 'exp-50', 1, 100)).toEqual({ ok: false, reason: 'replace-manual' });
    const drop = buyShopOffer(extended.state, 'drop-100', 1);
    if (!drop.ok) throw Error(drop.reason);
    const replaced = buyShopOffer(drop.state, 'exp-50', 1, 25);
    if (!replaced.ok) throw Error(replaced.reason);
    expect(normalizeProgression(replaced.state).manuals).toEqual({
      exp: { tier: 50, remainingMs: 1_800_000 }, drop: { tier: 100, remainingMs: 1_800_000 },
    });
    expect(elapseManuals(replaced.state.manuals, 1_800_000)).toEqual({});
    expect(normalizeProgression({}).manuals).toEqual({});
  });

  it('applies a seeded chance multiplier and scales combat XP', () => {
    const table = [{ itemId: 'scrap', name: 'Scrap', rarity: 'common' as const, dropRate: 0.5, minQty: 1, maxQty: 1 }];
    expect(rollDropsFromTable(table, 1).drops).toHaveLength(0);
    expect(rollDropsFromTable(table, 1, false, 100).drops).toHaveLength(1);
    expect(boostedCombatXp(12, 25)).toBe(15);
  });
});

