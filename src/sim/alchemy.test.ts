import { describe, expect, it } from 'vitest';
import {
  activatePotion,
  BREW_RECIPE_BY_ID,
  brewPotionBatch,
  computeBatchYield,
  evaluateTimingGauge,
  transmuteMaterial,
} from './alchemy';
import { createProgression } from './progression';
import { deriveStats, WARDEN_TROOP } from './troops';

describe('alchemy', () => {
  it('classifies timing bar positions into bad, good, and perfect', () => {
    const recipe = BREW_RECIPE_BY_ID['brew-vitality']; // center 50, good 18, perfect 5
    expect(evaluateTimingGauge(50, recipe)).toBe('perfect');
    expect(evaluateTimingGauge(54, recipe)).toBe('perfect');
    expect(evaluateTimingGauge(62, recipe)).toBe('good');
    expect(evaluateTimingGauge(15, recipe)).toBe('bad');
  });

  it('deducts full batch ingredients and scales output yield by rating (50 herbs example)', () => {
    const base = createProgression();
    const p = {
      ...base,
      gold: 2000,
      town: { ...base.town, goods: { ...base.town.goods, redHerb: 50 } },
      items: { ...base.items, 'slime-gel': 50 },
    };

    expect(computeBatchYield(50, 'perfect')).toBe(50);
    expect(computeBatchYield(50, 'good')).toBe(40);
    expect(computeBatchYield(50, 'bad')).toBe(20);

    const goodBrew = brewPotionBatch(p, 'brew-vitality', 50, 'good');
    expect(goodBrew.ok).toBe(true);
    if (!goodBrew.ok) return;
    expect(goodBrew.yieldQty).toBe(40);
    expect(goodBrew.yieldPct).toBe(80);
    // All 50 herbs and 50 slime-gel deducted
    expect(goodBrew.state.town.goods.redHerb).toBe(0);
    expect(goodBrew.state.items['slime-gel']).toBeUndefined();
    expect(goodBrew.state.items['potion-vitality-draught']).toBe(40);
  });

  it('activates at most 1 elixir and 1 tonic and applies bonuses to derived stats', () => {
    let p = createProgression();
    p = { ...p, items: { 'potion-vitality-draught': 1, 'potion-quicksilver-tonic': 1 } };
    const baseStats = deriveStats(WARDEN_TROOP, p.attributes);

    const a1 = activatePotion(p, 'potion-vitality-draught');
    expect(a1.ok).toBe(true);
    if (!a1.ok) return;
    const a2 = activatePotion(a1.state, 'potion-quicksilver-tonic');
    expect(a2.ok).toBe(true);
    if (!a2.ok) return;

    const buffed = deriveStats(WARDEN_TROOP, a2.state.attributes, undefined, undefined, undefined, a2.state);
    expect(buffed.maxHp).toBeGreaterThan(baseStats.maxHp);
    expect(buffed.attackSpeedPct).toBe(baseStats.attackSpeedPct + 15);
  });

  it('transmutes monster shards into Crypt crystals', () => {
    const p = {
      ...createProgression(),
      gold: 200,
      items: { 'cyan-crystal-sliver': 6 },
    };
    const res = transmuteMaterial(p, 'tx-cyan-crystal', 2);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.materials.cyanCrystal).toBe(2);
    expect(res.state.items['cyan-crystal-sliver']).toBeUndefined();
    expect(res.state.gold).toBe(120);
  });

  it('transmutes surplus town goods into Crypt crystals', () => {
    const base = createProgression();
    const p = {
      ...base,
      gold: 100,
      town: { ...base.town, goods: { ...base.town.goods, redHerb: 20, goldSalmon: 4 } },
    };
    const r1 = transmuteMaterial(p, 'tx-herb-cyan', 2);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.town.goods.redHerb).toBe(0);
    expect(r1.state.materials.cyanCrystal).toBe(4);
    expect(r1.state.gold).toBe(60);

    const r2 = transmuteMaterial(r1.state, 'tx-gold-salmon-purple', 1);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.town.goods.goldSalmon).toBe(0);
    expect(r2.state.materials.purpleCrystal).toBe(2);
    expect(r2.state.gold).toBe(30);
  });
});
