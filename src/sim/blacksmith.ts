// Blacksmith Forgery simulation: tiered gear forging with success % & pity,
// +1..+5 equipment tempering with safe failure, and spare gear salvaging.

import { normalizeEnchantDraft, normalizeWeaponEnchants } from './enchanting';
import { EQUIPMENT_BY_ID, formatEquipStats } from './equipment';
import { availableEquipCount, type Applied, type Progression, type Rejection } from './progression';
import { itemSellPrice } from './toolShop';
import type { GoodsId } from './townWork';

export const MAX_TEMPER_LEVEL = 5;
export const TEMPER_SUCCESS_RATES = [95, 80, 65, 50, 35] as const;
export const TEMPER_CRYSTAL_BOOST_PCT = 15;
export const FORGE_PITY_STEP_PCT = 10;

export interface ForgeRecipe {
  id: string;
  itemId: string;
  name: string;
  tier: 1 | 2 | 3;
  baseSuccessPct: number;
  marks: number;
  goods: Partial<Record<GoodsId, number>>;
  items: Record<string, number>;
}

export const FORGE_RECIPES: readonly ForgeRecipe[] = [
  // Tier 1 (90% base)
  {
    id: 'forge-copper-shortsword',
    itemId: 'copper-shortsword',
    name: 'Copper Shortsword',
    tier: 1,
    baseSuccessPct: 90,
    marks: 6,
    goods: { woodLog: 2 },
    items: { 'chipped-bone': 2, 'rusted-scrap': 1 },
  },
  {
    id: 'forge-iron-cap',
    itemId: 'iron-cap',
    name: 'Iron Cap',
    tier: 1,
    baseSuccessPct: 90,
    marks: 6,
    goods: {},
    items: { 'rusted-scrap': 3, 'chipped-bone': 2 },
  },
  {
    id: 'forge-leather-coat',
    itemId: 'leather-coat',
    name: 'Leather Coat',
    tier: 1,
    baseSuccessPct: 90,
    marks: 6,
    goods: { woodLog: 2 },
    items: { 'tattered-shroud': 3 },
  },
  {
    id: 'forge-swift-greaves',
    itemId: 'swift-greaves',
    name: 'Swift Greaves',
    tier: 1,
    baseSuccessPct: 90,
    marks: 6,
    goods: {},
    items: { 'rusted-scrap': 2, 'bat-wing': 2 },
  },
  {
    id: 'forge-ember-staff',
    itemId: 'ember-staff',
    name: 'Ember Staff',
    tier: 1,
    baseSuccessPct: 90,
    marks: 8,
    goods: { woodLog: 3 },
    items: { 'slime-gel': 2 },
  },
  {
    id: 'forge-oak-longbow',
    itemId: 'oak-longbow',
    name: 'Oak Longbow',
    tier: 1,
    baseSuccessPct: 90,
    marks: 8,
    goods: { oakLog: 3 },
    items: { 'bat-wing': 2 },
  },

  // Tier 2 (75% base)
  {
    id: 'forge-grave-iron-broadsword',
    itemId: 'grave-iron-broadsword',
    name: 'Grave Iron Broadsword',
    tier: 2,
    baseSuccessPct: 75,
    marks: 14,
    goods: { oakLog: 2 },
    items: { 'rusted-scrap': 4, 'clay-core': 2 },
  },
  {
    id: 'forge-crypt-mail',
    itemId: 'crypt-mail',
    name: 'Crypt Mail',
    tier: 2,
    baseSuccessPct: 75,
    marks: 14,
    goods: {},
    items: { 'rusted-scrap': 5, 'cracked-chitin-plate': 3 },
  },
  {
    id: 'forge-lantern-hood',
    itemId: 'lantern-hood',
    name: 'Lantern Hood',
    tier: 2,
    baseSuccessPct: 75,
    marks: 12,
    goods: {},
    items: { 'ancient-mycelium-bark': 3, 'bog-slime-gland': 2 },
  },
  {
    id: 'forge-brass-carbine',
    itemId: 'brass-carbine',
    name: 'Brass Carbine',
    tier: 2,
    baseSuccessPct: 75,
    marks: 15,
    goods: { oakLog: 2 },
    items: { 'rusted-scrap': 4, 'sun-baked-sand-core': 2 },
  },
  {
    id: 'forge-ruby-ring',
    itemId: 'ruby-ring',
    name: 'Ruby Ring',
    tier: 2,
    baseSuccessPct: 75,
    marks: 15,
    goods: {},
    items: { 'runed-sandstone-fragment': 2, 'solar-ember-core': 2 },
  },

  // Tier 3 (60% base)
  {
    id: 'forge-templar-broadsword',
    itemId: 'templar-broadsword',
    name: 'Templar Broadsword',
    tier: 3,
    baseSuccessPct: 60,
    marks: 25,
    goods: { oakLog: 3 },
    items: { 'serpent-ember-heart': 1, 'sovereign-spore-heart': 2 },
  },
  {
    id: 'forge-ashwood-wand',
    itemId: 'ashwood-wand',
    name: 'Ashwood Wand',
    tier: 3,
    baseSuccessPct: 60,
    marks: 25,
    goods: { oakLog: 3 },
    items: { 'treant-amber-eye': 1, 'amber-touched-core': 1 },
  },
  {
    id: 'forge-yew-shortbow',
    itemId: 'yew-shortbow',
    name: 'Yew Shortbow',
    tier: 3,
    baseSuccessPct: 60,
    marks: 25,
    goods: { oakLog: 3 },
    items: { 'serpent-scale': 4, 'sunscarred-relic': 1 },
  },
  {
    id: 'forge-chainmail-hauberk',
    itemId: 'chainmail-hauberk',
    name: 'Chainmail Hauberk',
    tier: 3,
    baseSuccessPct: 60,
    marks: 24,
    goods: {},
    items: { 'serpent-scale': 4, 'sovereign-spore-heart': 2 },
  },
  {
    id: 'forge-lantern-charm',
    itemId: 'lantern-charm',
    name: 'Lantern Charm',
    tier: 3,
    baseSuccessPct: 60,
    marks: 22,
    goods: {},
    items: { 'crown-of-mirewood': 1, 'skyless-crest': 1 },
  },
];

export const FORGE_RECIPE_BY_ID: Readonly<Record<string, ForgeRecipe>> = Object.fromEntries(
  FORGE_RECIPES.map((r) => [r.id, r]),
);

export function forgeRecipeSummary(recipe: ForgeRecipe): string {
  const eq = EQUIPMENT_BY_ID[recipe.itemId];
  return eq ? formatEquipStats(eq.stats) : recipe.name;
}

export function forgeSuccessPct(p: Progression, recipe: ForgeRecipe): number {
  const pity = Math.max(0, p.forgePity[recipe.id] ?? 0);
  return Math.min(100, recipe.baseSuccessPct + pity);
}

export function canAffordForge(p: Progression, recipe: ForgeRecipe): boolean {
  if (p.marks < recipe.marks) return false;
  for (const [g, need] of Object.entries(recipe.goods)) {
    if ((p.town.goods[g as GoodsId] ?? 0) < (need ?? 0)) return false;
  }
  for (const [id, need] of Object.entries(recipe.items)) {
    if ((p.items[id] ?? 0) < need) return false;
  }
  return true;
}

/** Attempt to forge `recipeId` with `roll` in [0, 1). Failed attempts grant +10% pity and refund 50% of drops. */
export function attemptForge(
  p: Progression,
  recipeId: string,
  roll: number,
): Applied<{ succeeded: boolean; chancePct: number; itemId: string }> | Rejection {
  const recipe = FORGE_RECIPE_BY_ID[recipeId];
  if (!recipe) return { ok: false, reason: 'unknown-recipe' };
  if (!canAffordForge(p, recipe)) return { ok: false, reason: 'insufficient-materials' };

  const chancePct = forgeSuccessPct(p, recipe);
  const succeeded = roll < chancePct / 100;

  const nextGoods = { ...p.town.goods };
  for (const [g, need] of Object.entries(recipe.goods)) {
    const key = g as GoodsId;
    nextGoods[key] = Math.max(0, nextGoods[key] - (need ?? 0));
  }

  const nextItems = { ...p.items };
  for (const [id, need] of Object.entries(recipe.items)) {
    const spent = succeeded ? need : need - Math.floor(need * 0.5);
    const rem = Math.max(0, (nextItems[id] ?? 0) - spent);
    if (rem <= 0) delete nextItems[id];
    else nextItems[id] = rem;
  }

  const nextPity = { ...p.forgePity };
  if (succeeded) {
    nextItems[recipe.itemId] = (nextItems[recipe.itemId] ?? 0) + 1;
    delete nextPity[recipe.id];
  } else {
    nextPity[recipe.id] = Math.min(100, (nextPity[recipe.id] ?? 0) + FORGE_PITY_STEP_PCT);
  }

  return {
    ok: true,
    succeeded,
    chancePct,
    itemId: recipe.itemId,
    state: {
      ...p,
      marks: p.marks - recipe.marks,
      items: nextItems,
      forgePity: nextPity,
      town: { ...p.town, goods: nextGoods },
    },
  };
}

export interface TemperCost {
  targetLevel: number;
  baseSuccessPct: number;
  marks: number;
  cyanCrystal: number;
  purpleCrystal: number;
  items: Record<string, number>;
  boostCrystal: 'cyan' | 'purple';
}

export function temperCostForLevel(currentLevel: number): TemperCost | null {
  if (currentLevel < 0 || currentLevel >= MAX_TEMPER_LEVEL) return null;
  const targetLevel = currentLevel + 1;
  const baseSuccessPct = TEMPER_SUCCESS_RATES[currentLevel];
  if (targetLevel === 1) {
    return { targetLevel, baseSuccessPct, marks: 6, cyanCrystal: 0, purpleCrystal: 0, items: { 'rusted-scrap': 2 }, boostCrystal: 'cyan' };
  }
  if (targetLevel === 2) {
    return { targetLevel, baseSuccessPct, marks: 10, cyanCrystal: 0, purpleCrystal: 0, items: { 'rusted-scrap': 4, 'chipped-bone': 2 }, boostCrystal: 'cyan' };
  }
  if (targetLevel === 3) {
    return { targetLevel, baseSuccessPct, marks: 15, cyanCrystal: 2, purpleCrystal: 0, items: { 'clay-core': 2 }, boostCrystal: 'cyan' };
  }
  if (targetLevel === 4) {
    return { targetLevel, baseSuccessPct, marks: 22, cyanCrystal: 0, purpleCrystal: 2, items: { 'solar-ember-core': 1 }, boostCrystal: 'purple' };
  }
  return { targetLevel, baseSuccessPct, marks: 30, cyanCrystal: 0, purpleCrystal: 4, items: { 'sovereign-spore-heart': 1 }, boostCrystal: 'purple' };
}

export function temperSuccessPct(currentLevel: number, useCrystalBoost: boolean): number {
  const cost = temperCostForLevel(currentLevel);
  if (!cost) return 0;
  return Math.min(100, cost.baseSuccessPct + (useCrystalBoost ? TEMPER_CRYSTAL_BOOST_PCT : 0));
}

export function canAffordTemper(p: Progression, itemId: string, useCrystalBoost: boolean): boolean {
  if ((p.items[itemId] ?? 0) <= 0) return false;
  const curLevel = p.itemTemper[itemId] ?? 0;
  const cost = temperCostForLevel(curLevel);
  if (!cost) return false;
  if (p.marks < cost.marks) return false;
  const needCyan = cost.cyanCrystal + (useCrystalBoost && cost.boostCrystal === 'cyan' ? 1 : 0);
  const needPurple = cost.purpleCrystal + (useCrystalBoost && cost.boostCrystal === 'purple' ? 1 : 0);
  if (p.materials.cyanCrystal < needCyan) return false;
  if (p.materials.purpleCrystal < needPurple) return false;
  for (const [id, need] of Object.entries(cost.items)) {
    if ((p.items[id] ?? 0) < need) return false;
  }
  return true;
}

/** Attempt to temper `itemId` by +1 level (up to +5). Failure is safe (never destroys/downgrades). */
export function attemptTemper(
  p: Progression,
  itemId: string,
  roll: number,
  useCrystalBoost = false,
): Applied<{ succeeded: boolean; newLevel: number; chancePct: number }> | Rejection {
  if (!EQUIPMENT_BY_ID[itemId] || (p.items[itemId] ?? 0) <= 0) {
    return { ok: false, reason: 'unknown-or-unowned-item' };
  }
  const curLevel = p.itemTemper[itemId] ?? 0;
  const cost = temperCostForLevel(curLevel);
  if (!cost) return { ok: false, reason: 'max-temper-reached' };
  if (!canAffordTemper(p, itemId, useCrystalBoost)) return { ok: false, reason: 'insufficient-materials' };

  const chancePct = temperSuccessPct(curLevel, useCrystalBoost);
  const succeeded = roll < chancePct / 100;

  const needCyan = cost.cyanCrystal + (useCrystalBoost && cost.boostCrystal === 'cyan' ? 1 : 0);
  const needPurple = cost.purpleCrystal + (useCrystalBoost && cost.boostCrystal === 'purple' ? 1 : 0);

  const nextItems = { ...p.items };
  for (const [id, need] of Object.entries(cost.items)) {
    const rem = Math.max(0, (nextItems[id] ?? 0) - need);
    if (rem <= 0) delete nextItems[id];
    else nextItems[id] = rem;
  }

  const newLevel = succeeded ? curLevel + 1 : curLevel;
  const nextTemper = { ...p.itemTemper };
  if (newLevel > 0) nextTemper[itemId] = newLevel;

  return {
    ok: true,
    succeeded,
    newLevel,
    chancePct,
    state: {
      ...p,
      marks: p.marks - cost.marks,
      materials: {
        cyanCrystal: p.materials.cyanCrystal - needCyan,
        purpleCrystal: p.materials.purpleCrystal - needPurple,
      },
      items: nextItems,
      itemTemper: nextTemper,
    },
  };
}

export interface SalvageYield {
  marks: number;
  scrap: number;
  woodLog: number;
}

export function salvageYieldForItem(itemId: string): SalvageYield {
  const baseMarks = Math.max(2, Math.floor(itemSellPrice(itemId) * 0.5));
  const eq = EQUIPMENT_BY_ID[itemId];
  const scrap = eq && (eq.kind === 'armor' || eq.kind === 'helm' || eq.kind === 'weapon') ? 2 : 1;
  const woodLog = eq && (eq.kind === 'weapon' || eq.kind === 'boots') ? 1 : 0;
  return { marks: baseMarks, scrap, woodLog };
}

/** Salvage `qty` spare, non-favorite copies of `itemId` into scrap, wood, and Grave Marks. */
export function salvageGear(
  p: Progression,
  itemId: string,
  qty = 1,
): Applied<SalvageYield> | Rejection {
  const count = Math.floor(qty);
  if (count <= 0) return { ok: false, reason: 'invalid-quantity' };
  if (!EQUIPMENT_BY_ID[itemId]) return { ok: false, reason: 'unknown-item' };
  if (p.favoriteItems[itemId]) return { ok: false, reason: 'favorite-protected' };
  if (availableEquipCount(p, itemId) < count) return { ok: false, reason: 'insufficient-spare' };

  const per = salvageYieldForItem(itemId);
  const marks = per.marks * count;
  const scrap = per.scrap * count;
  const woodLog = per.woodLog * count;

  const nextItems = { ...p.items };
  const rem = (nextItems[itemId] ?? 0) - count;
  if (rem <= 0) delete nextItems[itemId];
  else nextItems[itemId] = rem;
  if (scrap > 0) nextItems['rusted-scrap'] = (nextItems['rusted-scrap'] ?? 0) + scrap;

  return {
    ok: true,
    marks,
    scrap,
    woodLog,
    state: {
      ...p,
      marks: p.marks + marks,
      items: nextItems,
      weaponEnchants: normalizeWeaponEnchants(p.weaponEnchants, nextItems),
      enchantDraft: normalizeEnchantDraft(p.enchantDraft, nextItems),
      town: {
        ...p.town,
        goods: {
          ...p.town.goods,
          woodLog: p.town.goods.woodLog + woodLog,
        },
      },
    },
  };
}
