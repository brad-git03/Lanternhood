import { describe, expect, it } from 'vitest';
import {
  attemptForge,
  attemptTemper,
  FORGE_RECIPES,
  forgeSuccessPct,
  MAX_TEMPER_LEVEL,
  salvageGear,
  temperSuccessPct,
} from './blacksmith';
import { createProgression, equipItem, toggleFavoriteItem } from './progression';
import { deriveStats, WARDEN_TROOP } from './troops';

describe('blacksmith', () => {
  it('forges gear on roll < chance and grants +10% pity + 50% drop refund on failure', () => {
    const recipe = FORGE_RECIPES[0]; // copper-shortsword: 90%, 2 woodLog, 2 chipped-bone, 1 rusted-scrap
    let p = createProgression();
    p = {
      ...p,
      marks: 30,
      town: { ...p.town, goods: { ...p.town.goods, woodLog: 10 } },
      items: { ...p.items, 'chipped-bone': 4, 'rusted-scrap': 2 },
    };

    // Fail with roll 0.95 (>= 0.90)
    const failed = attemptForge(p, recipe.id, 0.95);
    expect(failed.ok).toBe(true);
    if (!failed.ok) return;
    expect(failed.succeeded).toBe(false);
    expect(forgeSuccessPct(failed.state, recipe)).toBe(100);
    // 50% of 2 chipped-bone = 1 refunded (so spent 1)
    expect(failed.state.items['chipped-bone']).toBe(3);

    // Next attempt has 100% chance and resets pity
    const ok = attemptForge(failed.state, recipe.id, 0.99);
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.succeeded).toBe(true);
    expect(ok.state.forgePity[recipe.id]).toBeUndefined();
  });

  it('tempers gear up to +5 with safe failure and crystal boost, scaling derived stats', () => {
    let p = createProgression();
    p = {
      ...p,
      marks: 100,
      materials: { cyanCrystal: 10, purpleCrystal: 10 },
      items: { ...p.items, 'copper-shortsword': 1, 'rusted-scrap': 20, 'chipped-bone': 10 },
    };
    const eq = equipItem(p, 'warden', 'weapon', 'copper-shortsword');
    if (eq.ok) p = eq.state;
    const baseStats = deriveStats(WARDEN_TROOP, p.attributes, p.equipped.warden, p.customEquipStats, p.itemTemper);

    // Safe failure at +0 -> +1
    const fail = attemptTemper(p, 'copper-shortsword', 0.99);
    expect(fail.ok).toBe(true);
    if (!fail.ok) return;
    expect(fail.succeeded).toBe(false);
    expect(fail.newLevel).toBe(0);

    // Boosted +1 (95 + 15 -> capped at 100%)
    expect(temperSuccessPct(0, true)).toBe(100);
    const up = attemptTemper(fail.state, 'copper-shortsword', 0.99, true);
    expect(up.ok).toBe(true);
    if (!up.ok) return;
    expect(up.succeeded).toBe(true);
    expect(up.newLevel).toBe(1);

    const boostedStats = deriveStats(WARDEN_TROOP, up.state.attributes, up.state.equipped.warden, up.state.customEquipStats, up.state.itemTemper);
    expect(boostedStats.damage).toBeGreaterThanOrEqual(baseStats.damage);

    // Cannot exceed MAX_TEMPER_LEVEL
    const maxed = { ...up.state, itemTemper: { 'copper-shortsword': MAX_TEMPER_LEVEL } };
    const over = attemptTemper(maxed, 'copper-shortsword', 0.0);
    expect(over).toEqual({ ok: false, reason: 'max-temper-reached' });
  });

  it('salvages spare gear while protecting equipped and favorite items', () => {
    let p = createProgression();
    p = { ...p, items: { 'iron-cap': 2, 'leather-coat': 1 } };
    const eq = equipItem(p, 'warden', 'helm', 'iron-cap');
    if (eq.ok) p = eq.state;
    const fav = toggleFavoriteItem(p, 'leather-coat');
    if (fav.ok) p = fav.state;

    // Cannot salvage favorite
    expect(salvageGear(p, 'leather-coat', 1)).toEqual({ ok: false, reason: 'favorite-protected' });
    // Can salvage 1 spare iron-cap, but not 2
    expect(salvageGear(p, 'iron-cap', 2)).toEqual({ ok: false, reason: 'insufficient-spare' });
    const res = salvageGear(p, 'iron-cap', 1);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.items['iron-cap']).toBe(1);
    expect(res.state.items['rusted-scrap']).toBeGreaterThan(0);
  });
});
