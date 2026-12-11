import { describe, expect, it } from 'vitest';
import { createProgression, normalizeProgression } from './progression';
import {
  addTroopToParty, BASE_TROOP_LIMIT, buyShopTroop, currentTroopCount, currentTroopRoster,
  offerStock, removeTroopFromParty, reserveTroopRoster, SHOP_TROOPS, troopLimit,
} from './shop';

describe('troop shop', () => {
  it('starts with default party count and full limited stock', () => {
    const p = createProgression();
    expect(currentTroopCount(p)).toBe(14);
    expect(troopLimit(p)).toBe(BASE_TROOP_LIMIT);
    expect(offerStock(p, 'vanguard')).toBe(1);
    expect(offerStock(p, 'cleric')).toBe(1);
    expect(currentTroopRoster(p)).toHaveLength(14);
  });

  it('buys a troop, decrements stock, deducts marks, and adds to roster', () => {
    const p = { ...createProgression(), marks: 100 };
    const res = buyShopTroop(p, 'vanguard');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.stockLeft).toBe(0);
    expect(res.troopCount).toBe(15);
    expect(res.state.marks).toBe(80);
    expect(offerStock(res.state, 'vanguard')).toBe(0);
    expect(currentTroopCount(res.state)).toBe(15);
    expect(currentTroopRoster(res.state).some((t) => t.id === 'vanguard' && t.count === 1)).toBe(true);
  });

  it('refuses purchase when out of stock or insufficient marks', () => {
    const poor = { ...createProgression(), marks: 5 };
    expect(buyShopTroop(poor, 'vanguard')).toEqual({ ok: false, reason: 'insufficient-marks' });

    const rich = { ...createProgression(), marks: 200 };
    const first = buyShopTroop(rich, 'cleric');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(buyShopTroop(first.state, 'cleric')).toEqual({ ok: false, reason: 'out-of-stock' });
  });

  it('refuses purchase with troop-limit-reached when at or above troop limit', () => {
    let p = { ...createProgression(), marks: 500 };
    const order = ['vanguard', 'archer', 'pyromancer', 'cleric', 'aegis-sage', 'fencer', 'druid', 'necromancer', 'cryomancer'];
    for (const id of order) {
      const res = buyShopTroop(p, id);
      expect(res.ok).toBe(true);
      if (res.ok) p = res.state;
    }
    expect(currentTroopCount(p)).toBe(BASE_TROOP_LIMIT);
    expect(buyShopTroop(p, 'reaper')).toEqual({ ok: false, reason: 'troop-limit-reached' });
  });

  it('normalizes shopStock and hiredTroops safely', () => {
    const norm = normalizeProgression({
      shopStock: { vanguard: 1, cleric: 99, unknown: 3, pyromancer: -1 },
      hiredTroops: { vanguard: 1, unknown: 5, archer: 0 },
    });
    expect(norm.shopStock).toEqual({ vanguard: 1, cleric: SHOP_TROOPS.find((o) => o.id === 'cleric')!.initialStock });
    expect(norm.hiredTroops).toEqual({ vanguard: 1 });
  });

  it('adds and removes troops between activeParty and reserve, keeping at least 1 active', () => {
    const p = createProgression();
    expect(p.activeParty).toEqual([
      'warden', 'wizard', 'priest', 'bard', 'merchant', 'rogue',
      'ninja', 'brawler', 'crusader', 'gunner', 'reaper', 'dragoon', 'samurai', 'alchemist',
    ]);
    expect(reserveTroopRoster(p)).toEqual([]);

    const r1 = removeTroopFromParty(p, 'wizard');
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.activeParty).toEqual([
      'warden', 'priest', 'bard', 'merchant', 'rogue',
      'ninja', 'brawler', 'crusader', 'gunner', 'reaper', 'dragoon', 'samurai', 'alchemist',
    ]);
    expect(reserveTroopRoster(r1.state).map((e) => [e.info.id, e.available])).toEqual([['wizard', 1]]);

    let cur = r1.state;
    for (const id of ['priest', 'bard', 'merchant', 'rogue', 'ninja', 'brawler', 'crusader', 'gunner', 'reaper', 'dragoon', 'samurai', 'alchemist']) {
      const r = removeTroopFromParty(cur, id);
      expect(r.ok).toBe(true);
      if (r.ok) cur = r.state;
    }
    expect(cur.activeParty).toEqual(['warden']);
    expect(removeTroopFromParty(cur, 'warden')).toEqual({ ok: false, reason: 'minimum-one-troop' });

    const a1 = addTroopToParty(cur, 'wizard');
    expect(a1.ok).toBe(true);
    if (!a1.ok) return;
    expect(a1.state.activeParty).toEqual(['warden', 'wizard']);
    expect(addTroopToParty(a1.state, 'wizard')).toEqual({ ok: false, reason: 'none-in-reserve' });
  });
});
