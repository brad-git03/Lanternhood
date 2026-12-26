import { describe, expect, it } from 'vitest';
import { attemptForge, FORGE_RECIPES, salvageGear } from './blacksmith';
import { combatPowerBreakdown } from './combatPower';
import { createEncounter, stepEncounter } from './encounter';
import { EQUIPMENT_BY_ID } from './equipment';
import { autoEquipBestItems } from './equipUpgrade';
import {
  addLootItems,
  availableEquipCount,
  createProgression,
  equipItem,
  normalizeProgression,
  toggleFavoriteItem,
  type Progression,
} from './progression';
import {
  OPTION_POOLS,
  REFLECT_DAMAGE_CAP_PCT,
  gradeOptionTier,
  isRandomOptionEligible,
  nextEquipInstanceId,
  normalizeEquipInstances,
  optionPoolForItem,
  optionRangeForRarity,
  rollRandomOptionsForItem,
} from './randomOptions';
import { getSellableItems, sellToolShopItems } from './toolShop';
import { ARCHER_TROOP, deriveStats, WARDEN_TROOP } from './troops';

describe('randomOptions', () => {
  it('classifies weapons into melee, ranged, and magic pools and excludes ammo', () => {
    expect(optionPoolForItem(EQUIPMENT_BY_ID['watchmans-shortsword'])).toBe('weapon-melee');
    expect(optionPoolForItem(EQUIPMENT_BY_ID['oak-longbow'])).toBe('weapon-ranged');
    expect(optionPoolForItem(EQUIPMENT_BY_ID['brass-carbine'])).toBe('weapon-ranged');
    expect(optionPoolForItem(EQUIPMENT_BY_ID['ashwood-wand'])).toBe('weapon-magic');
    expect(optionPoolForItem(EQUIPMENT_BY_ID['iron-cap'])).toBe('helm');
    expect(optionPoolForItem(EQUIPMENT_BY_ID['leather-coat'])).toBe('armor');
    expect(optionPoolForItem(EQUIPMENT_BY_ID['swift-greaves'])).toBe('boots');
    expect(optionPoolForItem(EQUIPMENT_BY_ID['ruby-ring'])).toBe('accessory');
    expect(optionPoolForItem(EQUIPMENT_BY_ID['iron-arrows'])).toBeNull();
    expect(isRandomOptionEligible(EQUIPMENT_BY_ID['silver-bolts'])).toBe(false);
  });

  it('grades min to max into green, blue, gold, and red tiers', () => {
    const range = optionRangeForRarity('critDamagePct', 'common'); // 4..20
    expect(gradeOptionTier('critDamagePct', range.min, 'common')).toBe('green');
    expect(gradeOptionTier('critDamagePct', 12, 'common')).toBe('blue');
    expect(gradeOptionTier('critDamagePct', 18, 'common')).toBe('gold');
    expect(gradeOptionTier('critDamagePct', range.max, 'common')).toBe('red');
    // Small range (1..5) still reaches all four tiers
    expect(gradeOptionTier('armorFlat', 1, 'common')).toBe('green');
    expect(gradeOptionTier('armorFlat', 3, 'common')).toBe('blue');
    expect(gradeOptionTier('armorFlat', 4, 'common')).toBe('gold');
    expect(gradeOptionTier('armorFlat', 5, 'common')).toBe('red');
  });

  it('rolls 0 or 1-3 unique options from the item slot pool deterministically', () => {
    const bow = EQUIPMENT_BY_ID['oak-longbow'];
    const pool = new Set(OPTION_POOLS['weapon-ranged']);
    let zeroCount = 0;
    let rolledCount = 0;
    const tierCounts = { green: 0, blue: 0, gold: 0, red: 0 };

    for (let seed = 1; seed <= 200; seed++) {
      const a = rollRandomOptionsForItem(bow, seed);
      const b = rollRandomOptionsForItem(bow, seed);
      expect(a).toEqual(b);

      if (a.options.length === 0) {
        zeroCount++;
        continue;
      }
      rolledCount++;
      expect(a.options.length).toBeGreaterThanOrEqual(1);
      expect(a.options.length).toBeLessThanOrEqual(3);
      const seen = new Set<string>();
      for (const opt of a.options) {
        expect(pool.has(opt.stat)).toBe(true);
        expect(seen.has(opt.stat)).toBe(false);
        seen.add(opt.stat);
        tierCounts[opt.tier]++;
      }
    }

    expect(zeroCount).toBeGreaterThan(0);
    expect(rolledCount).toBeGreaterThan(0);
    // Weighted curve: green + blue significantly outnumber gold + red
    expect(tierCounts.green + tierCounts.blue).toBeGreaterThan(tierCounts.gold + tierCounts.red);
  });

  it('never rolls random options for ammo', () => {
    const ammo = EQUIPMENT_BY_ID['iron-arrows'];
    for (let seed = 1; seed <= 20; seed++) {
      expect(rollRandomOptionsForItem(ammo, seed, { forceRoll: true }).options).toEqual([]);
    }
  });

  it('allocates sequential instance ids and normalizes persisted instances safely', () => {
    const normalized = normalizeEquipInstances({
      'inst:2': {
        id: 'inst:2',
        itemId: 'watchmans-shortsword',
        options: [
          { stat: 'damage', value: 6, tier: 'red' },
          { stat: 'damage', value: 2, tier: 'green' }, // duplicate dropped
        ],
      },
      'bad-key': { id: 'bad-key', itemId: 'watchmans-shortsword', options: [{ stat: 'damage', value: 3, tier: 'blue' }] },
      'inst:5': { id: 'inst:5', itemId: 'iron-arrows', options: [{ stat: 'damage', value: 3, tier: 'blue' }] }, // ammo dropped
    });
    expect(Object.keys(normalized)).toEqual(['inst:2']);
    expect(normalized['inst:2'].options).toHaveLength(1);
    expect(nextEquipInstanceId(normalized)).toBe('inst:3');
  });

  it('supports multiple copies of the same item with different random options, shared temper, CP, auto-equip, salvage, and sell', () => {
    let p = createProgression();
    p = {
      ...p,
      items: { ...p.items, 'frostbite-gladius': 0 },
      itemTemper: { 'watchmans-shortsword': 2 }, // +20% on base stats, shared across all copies
      equipInstances: {
        'inst:1': {
          id: 'inst:1',
          itemId: 'watchmans-shortsword',
          options: [
            { stat: 'damage', value: 6, tier: 'red' },
            { stat: 'critChancePct', value: 5, tier: 'gold' },
          ],
        },
        'inst:2': {
          id: 'inst:2',
          itemId: 'watchmans-shortsword',
          options: [{ stat: 'damage', value: 1, tier: 'green' }],
        },
      },
    };

    expect(availableEquipCount(p, 'inst:1')).toBe(1);
    expect(availableEquipCount(p, 'inst:2')).toBe(1);

    // Auto-equip picks the stronger rolled copy (inst:1) over plain or weaker inst:2
    const auto = autoEquipBestItems(p, 'warden');
    expect(auto.ok).toBe(true);
    if (!auto.ok) return;
    expect(auto.state.equipped.warden?.weapon).toBe('inst:1');
    expect(availableEquipCount(auto.state, 'inst:1')).toBe(0);
    expect(availableEquipCount(auto.state, 'inst:2')).toBe(1);

    // Derived stats include both shared temper (+20% on base DMG) and red +6 DMG option
    const eqInst1 = equipItem(p, 'warden', 'weapon', 'inst:1');
    expect(eqInst1.ok).toBe(true);
    if (!eqInst1.ok) return;
    const statsInst1 = deriveStats(
      WARDEN_TROOP, eqInst1.state.attributes, eqInst1.state.equipped.warden,
      eqInst1.state.customEquipStats, eqInst1.state.itemTemper, eqInst1.state, 1,
    );
    const eqPlain = equipItem(p, 'warden', 'weapon', 'watchmans-shortsword');
    expect(eqPlain.ok).toBe(true);
    if (!eqPlain.ok) return;
    const statsPlain = deriveStats(
      WARDEN_TROOP, eqPlain.state.attributes, eqPlain.state.equipped.warden,
      eqPlain.state.customEquipStats, eqPlain.state.itemTemper, eqPlain.state, 1,
    );
    expect(statsInst1.damage).toBe(statsPlain.damage + 6);
    expect(statsInst1.critChancePct).toBe(statsPlain.critChancePct + 5);
    expect(combatPowerBreakdown(eqInst1.state).total).toBeGreaterThan(combatPowerBreakdown(eqPlain.state).total);

    // Round-trip save normalization preserves equipInstances and equipped instance refs
    const restored = normalizeProgression(JSON.parse(JSON.stringify(auto.state)));
    expect(restored.equipped.warden?.weapon).toBe('inst:1');
    expect(restored.equipInstances['inst:1']?.options).toHaveLength(2);

    // Favorite protects rolled instance from salvage, un-favorited spare can be salvaged or sold
    const fav = toggleFavoriteItem(restored, 'inst:2');
    expect(fav.ok).toBe(true);
    if (!fav.ok) return;
    expect(salvageGear(fav.state, 'inst:2', 1)).toEqual({ ok: false, reason: 'favorite-protected' });

    const sellable = getSellableItems(restored);
    expect(sellable.some((s) => s.itemId === 'inst:2')).toBe(true);
    expect(sellable.some((s) => s.itemId === 'inst:1')).toBe(false); // equipped

    const sold = sellToolShopItems(restored, { 'inst:2': 1 });
    expect(sold.ok).toBe(true);
    if (!sold.ok) return;
    expect(sold.state.equipInstances['inst:2']).toBeUndefined();
    expect(sold.state.equipInstances['inst:1']).toBeDefined();
  });

  it('rolls options on drop (when enabled) and forge, while keeping plain addLootItems unrolled', () => {
    const base = createProgression();
    const plainAdd = addLootItems(base, { 'watchmans-shortsword': 3 });
    expect(plainAdd.ok).toBe(true);
    if (!plainAdd.ok) return;
    expect(Object.keys(plainAdd.state.equipInstances)).toHaveLength(0);

    const dropAdd = addLootItems(base, { 'watchmans-shortsword': 15 }, { rollRandomOptions: true, seed: 42 });
    expect(dropAdd.ok).toBe(true);
    if (!dropAdd.ok) return;
    expect(dropAdd.newInstanceIds.length).toBeGreaterThan(0);
    expect(dropAdd.newInstanceIds.length).toBeLessThan(15);

    // Blacksmith forge can roll options when crafting succeeds
    const recipe = FORGE_RECIPES[0];
    const rich: Progression = {
      ...base,
      gold: recipe.gold,
      town: { ...base.town, goods: { ...base.town.goods, woodLog: 20 } },
      items: { ...base.items, 'chipped-bone': 20, 'rusted-scrap': 20 },
    };
    const forged = attemptForge(rich, recipe.id, 0.01, 7);
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.succeeded).toBe(true);
    if (!forged.instanceId) throw new Error('Expected a rolled item');
    expect(forged.rolledOptions?.length).toBeGreaterThanOrEqual(1);
    expect(forged.state.equipInstances[forged.instanceId]?.options).toEqual(forged.rolledOptions);
    expect(forged.state.items[recipe.itemId]).toBe(rich.items[recipe.itemId]);
  });

  it.each([
    { itemId: 'watchmans-shortsword', slot: 'weapon' },
    { itemId: 'crypt-mail', slot: 'armor' },
  ] as const)('keeps identical rolled copies of $itemId separate from each other and the plain stack', ({ itemId, slot }) => {
    const base = createProgression();
    base.items = { [itemId]: 2 };
    const roll = { rollRandomOptions: true, seed: 7 };
    const first = addLootItems(base, { [itemId]: 1 }, roll);
    if (!first.ok) throw new Error(first.reason);
    const second = addLootItems(first.state, { [itemId]: 1 }, roll);
    if (!second.ok) throw new Error(second.reason);

    expect(first.newInstanceIds).toHaveLength(1);
    expect(second.newInstanceIds).toHaveLength(1);
    const [firstId] = first.newInstanceIds;
    const [secondId] = second.newInstanceIds;
    expect(firstId).not.toBe(secondId);
    expect(second.state.equipInstances[firstId].options).toEqual(second.state.equipInstances[secondId].options);

    const equipped = equipItem(second.state, 'warden', slot, firstId);
    if (!equipped.ok) throw new Error(equipped.reason);
    const reloaded = normalizeProgression(JSON.parse(JSON.stringify(equipped.state)));
    expect(reloaded.items[itemId]).toBe(2);
    expect(reloaded.equipInstances).toEqual(second.state.equipInstances);
    expect(reloaded.equipped.warden?.[slot]).toBe(firstId);
    expect(availableEquipCount(reloaded, firstId)).toBe(0);
    expect(availableEquipCount(reloaded, secondId)).toBe(1);
  });

  it('applies Max HP %, Ranged Damage %, Skill Damage %, and melee Reflect Damage % (capped at 50%)', () => {
    const p = createProgression();
    const withOptions: Progression = {
      ...p,
      equipInstances: {
        'inst:1': {
          id: 'inst:1',
          itemId: 'crypt-mail',
          options: [
            { stat: 'maxHpPct', value: 10, tier: 'red' },
            { stat: 'reflectDamagePct', value: 60, tier: 'red' }, // should clamp to 50%
          ],
        },
        'inst:2': {
          id: 'inst:2',
          itemId: 'oak-longbow',
          options: [{ stat: 'rangedDamagePct', value: 12, tier: 'red' }],
        },
      },
    };
    const wardenStats = deriveStats(
      WARDEN_TROOP, withOptions.attributes, { armor: 'inst:1' },
      undefined, undefined, withOptions, 1,
    );
    const plainWarden = deriveStats(
      WARDEN_TROOP, withOptions.attributes, { armor: 'crypt-mail' },
      undefined, undefined, withOptions, 1,
    );
    expect(wardenStats.maxHp).toBeGreaterThan(plainWarden.maxHp);
    expect(wardenStats.reflectDamagePct).toBe(REFLECT_DAMAGE_CAP_PCT);

    const archerStats = deriveStats(
      ARCHER_TROOP, withOptions.attributes, { weapon: 'inst:2' },
      undefined, undefined, withOptions, 1,
    );
    expect(archerStats.rangedDamagePct).toBe(12);

    // Live encounter check: melee enemy hitting a Warden with 50% reflect takes reflected damage
    const enc = createEncounter(
      {
        id: 'reflect-test',
        label: 'Reflect Test',
        warden: { pos: { gx: 0.5, gy: 0.5 }, facing: 'ne' },
        waves: [[{ id: 'skel', kind: 'skeleton', pos: { gx: 1.5, gy: 0.5 }, facing: 'sw', stats: { maxHp: 300, damage: 20 } }]],
      },
      {
        seed: 101,
        heroStats: { ...wardenStats, maxHp: 500, def: 0, flee: 0, damage: 1, reflectDamagePct: 50 },
      },
    );
    let reflectedHit = false;
    for (let i = 0; i < 300; i++) {
      stepEncounter(enc, 1000 / 60);
      if (enc.events.some((e) => e.type === 'hit' && e.skillId === 'reflect-damage')) {
        reflectedHit = true;
        break;
      }
    }
    expect(reflectedHit).toBe(true);
  });
});
