// Blacksmith Forgery simulation: tiered gear forging with success % & pity,
// +1..+5 equipment tempering with safe failure, and spare gear salvaging.

import { normalizeEnchantDraft, normalizeWeaponEnchants } from './enchanting';
import { CLASS_LEGACIES } from './classLegacy';
import { EQUIPMENT_BY_ID, formatEquipStats } from './equipment';
import { availableEquipCount, type Applied, type Progression, type Rejection } from './progression';
import {
  hashSeed,
  isRandomOptionEligible,
  nextEquipInstanceId,
  rollRandomOptionsForItem,
  type RandomOption,
} from './randomOptions';
import { itemSellPrice } from './toolShop';
import type { GoodsId } from './townWork';

export const MAX_TEMPER_LEVEL = 5;
export const TEMPER_SUCCESS_RATES = [95, 80, 65, 50, 35] as const;
export const TEMPER_PITY_STEP_PCT = [50, 50, 34, 25, 25] as const;
export const TEMPER_CRYSTAL_BOOST_PCT = 15;
export const FORGE_PITY_STEP_PCT = 10;

export interface ForgeRecipe {
  id: string;
  itemId: string;
  name: string;
  tier: 1 | 2 | 3;
  baseSuccessPct: number;
  gold: number;
  marks?: number;
  legacyId?: string;
  goods: Partial<Record<GoodsId, number>>;
  items: Record<string, number>;
}

export const FORGE_RECIPES: readonly ForgeRecipe[] = [
  // Tier 1 (90% base)
  {
    id: 'forge-watchmans-shortsword',
    itemId: 'watchmans-shortsword',
    name: "Watchman's Shortsword",
    tier: 1,
    baseSuccessPct: 90,
    gold: 60,
    goods: { woodLog: 2 },
    items: { 'chipped-bone': 2, 'rusted-scrap': 1 },
  },
  {
    id: 'forge-iron-cap',
    itemId: 'iron-cap',
    name: 'Iron Cap',
    tier: 1,
    baseSuccessPct: 90,
    gold: 60,
    goods: {},
    items: { 'rusted-scrap': 3, 'chipped-bone': 2 },
  },
  {
    id: 'forge-leather-coat',
    itemId: 'leather-coat',
    name: 'Leather Coat',
    tier: 1,
    baseSuccessPct: 90,
    gold: 60,
    goods: { woodLog: 2 },
    items: { 'tattered-shroud': 3 },
  },
  {
    id: 'forge-swift-greaves',
    itemId: 'swift-greaves',
    name: 'Swift Greaves',
    tier: 1,
    baseSuccessPct: 90,
    gold: 60,
    goods: {},
    items: { 'rusted-scrap': 2, 'bat-wing': 2 },
  },
  {
    id: 'forge-ashwood-wand',
    itemId: 'ashwood-wand',
    name: 'Ashwood Wand',
    tier: 1,
    baseSuccessPct: 90,
    gold: 80,
    goods: { woodLog: 3 },
    items: { 'slime-gel': 2 },
  },
  {
    id: 'forge-oak-longbow',
    itemId: 'oak-longbow',
    name: 'Oak Longbow',
    tier: 1,
    baseSuccessPct: 90,
    gold: 80,
    goods: { oakLog: 3 },
    items: { 'bat-wing': 2 },
  },

  // Tier 2 (75% base)
  {
    id: 'forge-frostbite-gladius',
    itemId: 'frostbite-gladius',
    name: 'Frostbite Gladius',
    tier: 2,
    baseSuccessPct: 75,
    gold: 140,
    goods: { oakLog: 2 },
    items: { 'rusted-scrap': 4, 'clay-core': 2 },
  },
  {
    id: 'forge-crypt-mail',
    itemId: 'crypt-mail',
    name: 'Crypt Mail',
    tier: 2,
    baseSuccessPct: 75,
    gold: 140,
    goods: {},
    items: { 'rusted-scrap': 5, 'cracked-chitin-plate': 3 },
  },
  {
    id: 'forge-lantern-hood',
    itemId: 'lantern-hood',
    name: 'Lantern Hood',
    tier: 2,
    baseSuccessPct: 75,
    gold: 120,
    goods: {},
    items: { 'ancient-mycelium-bark': 3, 'bog-slime-gland': 2 },
  },
  {
    id: 'forge-brass-carbine',
    itemId: 'brass-carbine',
    name: 'Brass Carbine',
    tier: 2,
    baseSuccessPct: 75,
    gold: 150,
    goods: { oakLog: 2 },
    items: { 'rusted-scrap': 4, 'sun-baked-sand-core': 2 },
  },
  {
    id: 'forge-ruby-ring',
    itemId: 'ruby-ring',
    name: 'Ruby Ring',
    tier: 2,
    baseSuccessPct: 75,
    gold: 150,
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
    gold: 250,
    goods: { oakLog: 3 },
    items: { 'serpent-ember-heart': 1, 'sovereign-spore-heart': 2 },
  },
  {
    id: 'forge-ashwood-wand',
    itemId: 'ashwood-wand',
    name: 'Ashwood Wand',
    tier: 3,
    baseSuccessPct: 60,
    gold: 250,
    goods: { oakLog: 3 },
    items: { 'treant-amber-eye': 1, 'amber-touched-core': 1 },
  },
  {
    id: 'forge-yew-shortbow',
    itemId: 'yew-shortbow',
    name: 'Yew Shortbow',
    tier: 3,
    baseSuccessPct: 60,
    gold: 250,
    goods: { oakLog: 3 },
    items: { 'serpent-scale': 4, 'sunscarred-relic': 1 },
  },
  {
    id: 'forge-chainmail-hauberk',
    itemId: 'chainmail-hauberk',
    name: 'Chainmail Hauberk',
    tier: 3,
    baseSuccessPct: 60,
    gold: 240,
    goods: {},
    items: { 'serpent-scale': 4, 'sovereign-spore-heart': 2 },
  },
  {
    id: 'forge-lantern-charm',
    itemId: 'lantern-charm',
    name: 'Lantern Charm',
    tier: 3,
    baseSuccessPct: 60,
    gold: 220,
    goods: {},
    items: { 'crown-of-mirewood': 1, 'skyless-crest': 1 },
  },
  ...CLASS_LEGACIES.map(({ id, recipe }): ForgeRecipe => ({
    ...recipe,
    name: EQUIPMENT_BY_ID[recipe.itemId].name,
    tier: 3,
    baseSuccessPct: 100,
    gold: 0,
    goods: {},
    legacyId: id,
  })),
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
  if (p.gold < recipe.gold || p.marks < (recipe.marks ?? 0)) return false;
  if (recipe.legacyId && p.classLegacies[recipe.legacyId]?.stage !== 'completed') return false;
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
  optionSeed?: number,
  expectedLegacyCrafts?: number,
): Applied<{ succeeded: boolean; chancePct: number; itemId: string; instanceId?: string; rolledOptions?: readonly RandomOption[] }> | Rejection {
  const recipe = FORGE_RECIPE_BY_ID[recipeId];
  if (!recipe) return { ok: false, reason: 'unknown-recipe' };
  const legacy = recipe.legacyId ? p.classLegacies[recipe.legacyId] : undefined;
  if (recipe.legacyId && legacy?.stage !== 'completed') return { ok: false, reason: 'recipe-locked' };
  // The button's saved revision identifies its offer across queued requests and tabs.
  if (legacy && legacy.crafts !== expectedLegacyCrafts) return { ok: false, reason: 'stale-forge-offer' };
  if (!canAffordForge(p, recipe)) return { ok: false, reason: 'insufficient-materials' };

  const chancePct = forgeSuccessPct(p, recipe);
  const succeeded = Boolean(legacy) || roll < chancePct / 100;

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
  const nextInstances = { ...(p.equipInstances ?? {}) };
  let instanceId: string | undefined;
  let rolledOptions: readonly RandomOption[] | undefined;
  if (succeeded) {
    const eq = EQUIPMENT_BY_ID[recipe.itemId];
    if (eq && isRandomOptionEligible(eq)) {
      const seed = optionSeed ?? hashSeed(recipe.id, roll, Object.keys(nextInstances).length, p.gold);
      const rolled = rollRandomOptionsForItem(eq, seed);
      if (rolled.options.length > 0) {
        instanceId = nextEquipInstanceId(nextInstances);
        nextInstances[instanceId] = { id: instanceId, itemId: recipe.itemId, options: rolled.options };
        rolledOptions = rolled.options;
      } else {
        nextItems[recipe.itemId] = (nextItems[recipe.itemId] ?? 0) + 1;
      }
    } else {
      nextItems[recipe.itemId] = (nextItems[recipe.itemId] ?? 0) + 1;
    }
    delete nextPity[recipe.id];
  } else {
    nextPity[recipe.id] = Math.min(100, (nextPity[recipe.id] ?? 0) + FORGE_PITY_STEP_PCT);
  }

  return {
    ok: true,
    succeeded,
    chancePct,
    itemId: recipe.itemId,
    ...(instanceId ? { instanceId, rolledOptions } : {}),
    state: {
      ...p,
      gold: p.gold - recipe.gold,
      marks: p.marks - (recipe.marks ?? 0),
      classLegacies: legacy && recipe.legacyId
        ? { ...p.classLegacies, [recipe.legacyId]: { ...legacy, crafts: legacy.crafts + 1 } }
        : p.classLegacies,
      items: nextItems,
      equipInstances: instanceId ? nextInstances : (p.equipInstances ?? {}),
      forgePity: nextPity,
      town: { ...p.town, goods: nextGoods },
    },
  };
}

export interface TemperCost {
  targetLevel: number;
  baseSuccessPct: number;
  gold: number;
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
    return { targetLevel, baseSuccessPct, gold: 60, cyanCrystal: 0, purpleCrystal: 0, items: { 'rusted-scrap': 2 }, boostCrystal: 'cyan' };
  }
  if (targetLevel === 2) {
    return { targetLevel, baseSuccessPct, gold: 100, cyanCrystal: 0, purpleCrystal: 0, items: { 'rusted-scrap': 4, 'chipped-bone': 2 }, boostCrystal: 'cyan' };
  }
  if (targetLevel === 3) {
    return { targetLevel, baseSuccessPct, gold: 150, cyanCrystal: 2, purpleCrystal: 0, items: { 'clay-core': 2 }, boostCrystal: 'cyan' };
  }
  if (targetLevel === 4) {
    return { targetLevel, baseSuccessPct, gold: 220, cyanCrystal: 0, purpleCrystal: 2, items: { 'solar-ember-core': 1 }, boostCrystal: 'purple' };
  }
  return { targetLevel, baseSuccessPct, gold: 300, cyanCrystal: 0, purpleCrystal: 4, items: { 'sovereign-spore-heart': 1 }, boostCrystal: 'purple' };
}

export function temperPityPct(p: Progression, itemId: string): number {
  return Math.max(0, Math.min(100, Math.floor(p.temperPity?.[itemId] ?? 0)));
}

export function temperPityStepForLevel(currentLevel: number): number {
  if (currentLevel < 0 || currentLevel >= MAX_TEMPER_LEVEL) return 0;
  return TEMPER_PITY_STEP_PCT[currentLevel] ?? 25;
}

export function isTemperGuaranteed(p: Progression, itemId: string): boolean {
  return temperPityPct(p, itemId) >= 100;
}

export function temperSuccessPct(currentLevel: number, useCrystalBoost: boolean, pityPct = 0): number {
  const cost = temperCostForLevel(currentLevel);
  if (!cost) return 0;
  if (pityPct >= 100) return 100;
  return Math.min(100, cost.baseSuccessPct + (useCrystalBoost ? TEMPER_CRYSTAL_BOOST_PCT : 0));
}

function ownsBaseGear(p: Progression, itemId: string): boolean {
  if ((p.items[itemId] ?? 0) > 0) return true;
  if (!p.equipInstances) return false;
  return Object.values(p.equipInstances).some((inst) => inst.itemId === itemId);
}

export function canAffordTemper(p: Progression, itemId: string, useCrystalBoost: boolean): boolean {
  if (!ownsBaseGear(p, itemId)) return false;
  const curLevel = p.itemTemper[itemId] ?? 0;
  const cost = temperCostForLevel(curLevel);
  if (!cost) return false;
  if (p.gold < cost.gold) return false;
  const effectiveBoost = useCrystalBoost && !isTemperGuaranteed(p, itemId);
  const needCyan = cost.cyanCrystal + (effectiveBoost && cost.boostCrystal === 'cyan' ? 1 : 0);
  const needPurple = cost.purpleCrystal + (effectiveBoost && cost.boostCrystal === 'purple' ? 1 : 0);
  if (p.materials.cyanCrystal < needCyan) return false;
  if (p.materials.purpleCrystal < needPurple) return false;
  for (const [id, need] of Object.entries(cost.items)) {
    if ((p.items[id] ?? 0) < need) return false;
  }
  return true;
}

/** Attempt to temper/refine `itemId` by +1 level (up to +5). Failure is safe (never destroys/downgrades) and fills Guaranteed Refine pity. */
export function attemptTemper(
  p: Progression,
  itemId: string,
  roll: number,
  useCrystalBoost = false,
): Applied<{
  succeeded: boolean;
  newLevel: number;
  chancePct: number;
  guaranteed: boolean;
  prevPityPct: number;
  newPityPct: number;
}> | Rejection {
  if (!EQUIPMENT_BY_ID[itemId] || !ownsBaseGear(p, itemId)) {
    return { ok: false, reason: 'unknown-or-unowned-item' };
  }
  const curLevel = p.itemTemper[itemId] ?? 0;
  const cost = temperCostForLevel(curLevel);
  if (!cost) return { ok: false, reason: 'max-temper-reached' };
  const prevPityPct = temperPityPct(p, itemId);
  const guaranteed = prevPityPct >= 100;
  const effectiveBoost = useCrystalBoost && !guaranteed;
  if (!canAffordTemper(p, itemId, effectiveBoost)) return { ok: false, reason: 'insufficient-materials' };

  const chancePct = temperSuccessPct(curLevel, effectiveBoost, prevPityPct);
  const succeeded = guaranteed || roll < chancePct / 100;

  const needCyan = cost.cyanCrystal + (effectiveBoost && cost.boostCrystal === 'cyan' ? 1 : 0);
  const needPurple = cost.purpleCrystal + (effectiveBoost && cost.boostCrystal === 'purple' ? 1 : 0);

  const nextItems = { ...p.items };
  for (const [id, need] of Object.entries(cost.items)) {
    const rem = Math.max(0, (nextItems[id] ?? 0) - need);
    if (rem <= 0) delete nextItems[id];
    else nextItems[id] = rem;
  }

  const newLevel = succeeded ? curLevel + 1 : curLevel;
  const nextTemper = { ...p.itemTemper };
  if (newLevel > 0) nextTemper[itemId] = newLevel;

  const nextTemperPity = { ...(p.temperPity ?? {}) };
  let newPityPct = 0;
  if (succeeded) {
    delete nextTemperPity[itemId];
    newPityPct = 0;
  } else {
    newPityPct = Math.min(100, prevPityPct + temperPityStepForLevel(curLevel));
    nextTemperPity[itemId] = newPityPct;
  }

  return {
    ok: true,
    succeeded,
    newLevel,
    chancePct,
    guaranteed,
    prevPityPct,
    newPityPct,
    state: {
      ...p,
      gold: p.gold - cost.gold,
      materials: {
        cyanCrystal: p.materials.cyanCrystal - needCyan,
        purpleCrystal: p.materials.purpleCrystal - needPurple,
      },
      items: nextItems,
      itemTemper: nextTemper,
      temperPity: nextTemperPity,
    },
  };
}

export interface SalvageYield {
  gold: number;
  scrap: number;
  woodLog: number;
}

export function salvageYieldForItem(itemId: string): SalvageYield {
  const baseGold = Math.max(20, Math.floor(itemSellPrice(itemId) * 0.5));
  const eq = EQUIPMENT_BY_ID[itemId];
  const scrap = eq && (eq.kind === 'armor' || eq.kind === 'helm' || eq.kind === 'weapon') ? 2 : 1;
  const woodLog = eq && (eq.kind === 'weapon' || eq.kind === 'boots') ? 1 : 0;
  return { gold: baseGold, scrap, woodLog };
}

/** Salvage `qty` spare, non-favorite copies of `itemRef` (plain itemId or `inst:<n>`) into scrap, wood, and Gold. */
export function salvageGear(
  p: Progression,
  itemRef: string,
  qty = 1,
): Applied<SalvageYield> | Rejection {
  const count = Math.floor(qty);
  if (count <= 0) return { ok: false, reason: 'invalid-quantity' };
  const inst = p.equipInstances?.[itemRef];
  const baseItemId = inst ? inst.itemId : itemRef;
  if (!EQUIPMENT_BY_ID[baseItemId]) return { ok: false, reason: 'unknown-item' };
  if (p.favoriteItems[itemRef]) return { ok: false, reason: 'favorite-protected' };
  if (availableEquipCount(p, itemRef) < count) return { ok: false, reason: 'insufficient-spare' };

  const per = salvageYieldForItem(baseItemId);
  const gold = per.gold * count;
  const scrap = per.scrap * count;
  const woodLog = per.woodLog * count;

  const nextItems = { ...p.items };
  const nextInstances = { ...(p.equipInstances ?? {}) };
  if (inst) {
    delete nextInstances[itemRef];
  } else {
    const rem = (nextItems[itemRef] ?? 0) - count;
    if (rem <= 0) delete nextItems[itemRef];
    else nextItems[itemRef] = rem;
  }
  if (scrap > 0) nextItems['rusted-scrap'] = (nextItems['rusted-scrap'] ?? 0) + scrap;

  return {
    ok: true,
    gold,
    scrap,
    woodLog,
    state: {
      ...p,
      gold: p.gold + gold,
      items: nextItems,
      equipInstances: inst ? nextInstances : (p.equipInstances ?? {}),
      weaponEnchants: normalizeWeaponEnchants(p.weaponEnchants, nextItems, nextInstances),
      enchantDraft: normalizeEnchantDraft(p.enchantDraft, nextItems, nextInstances),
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
