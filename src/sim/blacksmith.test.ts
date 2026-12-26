import { describe, expect, it } from 'vitest';
import {
  attemptForge,
  attemptTemper,
  FORGE_RECIPES,
  forgeSuccessPct,
  isTemperGuaranteed,
  MAX_TEMPER_LEVEL,
  salvageGear,
  temperPityPct,
  temperPityStepForLevel,
  temperSuccessPct,
} from './blacksmith';
import { createProgression, equipItem, normalizeProgression, toggleFavoriteItem } from './progression';
import { deriveStats, WARDEN_TROOP } from './troops';

describe('blacksmith', () => {
  it('forges gear on roll < chance and grants +10% pity + 50% drop refund on failure', () => {
    const recipe = FORGE_RECIPES[0]; // watchmans-shortsword: 90%, 2 woodLog, 2 chipped-bone, 1 rusted-scrap
    let p = createProgression();
    p = {
      ...p,
      gold: 300,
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
      gold: 1000,
      materials: { cyanCrystal: 10, purpleCrystal: 10 },
      items: { ...p.items, 'watchmans-shortsword': 1, 'rusted-scrap': 20, 'chipped-bone': 10 },
    };
    const eq = equipItem(p, 'warden', 'weapon', 'watchmans-shortsword');
    if (eq.ok) p = eq.state;
    const baseStats = deriveStats(WARDEN_TROOP, p.attributes, p.equipped.warden, p.customEquipStats, p.itemTemper);

    // Safe failure at +0 -> +1
    const fail = attemptTemper(p, 'watchmans-shortsword', 0.99);
    expect(fail.ok).toBe(true);
    if (!fail.ok) return;
    expect(fail.succeeded).toBe(false);
    expect(fail.newLevel).toBe(0);

    // Boosted +1 (95 + 15 -> capped at 100%)
    expect(temperSuccessPct(0, true)).toBe(100);
    const up = attemptTemper(fail.state, 'watchmans-shortsword', 0.99, true);
    expect(up.ok).toBe(true);
    if (!up.ok) return;
    expect(up.succeeded).toBe(true);
    expect(up.newLevel).toBe(1);

    const boostedStats = deriveStats(WARDEN_TROOP, up.state.attributes, up.state.equipped.warden, up.state.customEquipStats, up.state.itemTemper);
    expect(boostedStats.damage).toBeGreaterThanOrEqual(baseStats.damage);

    // Cannot exceed MAX_TEMPER_LEVEL
    const maxed = { ...up.state, itemTemper: { 'watchmans-shortsword': MAX_TEMPER_LEVEL } };
    const over = attemptTemper(maxed, 'watchmans-shortsword', 0.0);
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
    expect(res.gold).toBeGreaterThan(0);
    expect(res.state.gold).toBe(res.gold);
  });

  it('fills Guaranteed Refine pity on failure, guarantees at 100% without wasting boost crystals, and resets on success', () => {
    expect(temperPityStepForLevel(0)).toBe(50);
    expect(temperPityStepForLevel(1)).toBe(50);
    expect(temperPityStepForLevel(2)).toBe(34);
    expect(temperPityStepForLevel(3)).toBe(25);
    expect(temperPityStepForLevel(4)).toBe(25);

    let p = createProgression();
    p = {
      ...p,
      gold: 2000,
      materials: { cyanCrystal: 5, purpleCrystal: 5 },
      items: { ...p.items, 'watchmans-shortsword': 1, 'rusted-scrap': 40, 'chipped-bone': 20 },
    };

    // Fail twice at +0 -> +1: 0 -> 50 -> 100 (Guaranteed)
    const f1 = attemptTemper(p, 'watchmans-shortsword', 0.99);
    expect(f1.ok).toBe(true);
    if (!f1.ok) return;
    expect(f1.succeeded).toBe(false);
    expect(f1.newPityPct).toBe(50);
    expect(temperPityPct(f1.state, 'watchmans-shortsword')).toBe(50);
    expect(isTemperGuaranteed(f1.state, 'watchmans-shortsword')).toBe(false);

    const f2 = attemptTemper(f1.state, 'watchmans-shortsword', 0.99);
    expect(f2.ok).toBe(true);
    if (!f2.ok) return;
    expect(f2.succeeded).toBe(false);
    expect(f2.newPityPct).toBe(100);
    expect(isTemperGuaranteed(f2.state, 'watchmans-shortsword')).toBe(true);
    expect(temperSuccessPct(0, false, 100)).toBe(100);

    // Guaranteed attempt succeeds even on roll 0.9999, ignores crystal boost cost, and resets pity
    const cyanBefore = f2.state.materials.cyanCrystal;
    const g = attemptTemper(f2.state, 'watchmans-shortsword', 0.9999, true);
    expect(g.ok).toBe(true);
    if (!g.ok) return;
    expect(g.succeeded).toBe(true);
    expect(g.guaranteed).toBe(true);
    expect(g.newLevel).toBe(1);
    expect(g.newPityPct).toBe(0);
    expect(g.state.materials.cyanCrystal).toBe(cyanBefore);
    expect(g.state.temperPity['watchmans-shortsword']).toBeUndefined();

    // Older saves without temperPity normalize cleanly and clamp out-of-range values
    const migrated = normalizeProgression({ temperPity: { 'watchmans-shortsword': 150, 'iron-cap': -5 } });
    expect(migrated.temperPity['watchmans-shortsword']).toBe(100);
    expect(migrated.temperPity['iron-cap']).toBeUndefined();
  });
});
