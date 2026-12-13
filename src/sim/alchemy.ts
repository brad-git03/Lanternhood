// Alchemy House simulation: batch potion brewing with timing-bar yield % (Bad/Good/Perfect),
// active elixir/tonic buff slots, and material transmutation.

import type { Applied, Progression, Rejection } from './progression';
import type { GoodsId } from './townWork';

export type BrewRating = 'bad' | 'good' | 'perfect';
export type PotionSlot = 'elixir' | 'tonic';

export const BREW_YIELD_PCT: Record<BrewRating, number> = {
  perfect: 1.0,
  good: 0.8,
  bad: 0.4,
};

export interface PotionDef {
  id: string;
  name: string;
  slot: PotionSlot;
  description: string;
  bonuses: {
    maxHpPct?: number;
    damagePct?: number;
    magicAttackPct?: number;
    speedPct?: number;
    armorFlat?: number;
    luckBonus?: number;
  };
}

export const POTIONS: readonly PotionDef[] = [
  {
    id: 'potion-vitality-draught',
    name: 'Vitality Draught',
    slot: 'elixir',
    description: '+15% Max HP for your active party.',
    bonuses: { maxHpPct: 15 },
  },
  {
    id: 'potion-fury-elixir',
    name: 'Ember Fury Elixir',
    slot: 'elixir',
    description: '+15% ATK and MATK for your active party.',
    bonuses: { damagePct: 15, magicAttackPct: 15 },
  },
  {
    id: 'potion-quicksilver-tonic',
    name: 'Quicksilver Tonic',
    slot: 'tonic',
    description: '+15% Attack and Cast Speed for your active party.',
    bonuses: { speedPct: 15 },
  },
  {
    id: 'potion-fortune-brew',
    name: 'Golden Fortune Brew',
    slot: 'tonic',
    description: '+10% Crit Chance & Crit Damage.',
    bonuses: { luckBonus: 10 },
  },
  {
    id: 'potion-healing-vial',
    name: 'Salmon Ward Vial',
    slot: 'elixir',
    description: '+10% Max HP and +3 Armor for your active party.',
    bonuses: { maxHpPct: 10, armorFlat: 3 },
  },
];

export const POTION_BY_ID: Readonly<Record<string, PotionDef>> = Object.fromEntries(
  POTIONS.map((p) => [p.id, p]),
);

export interface BrewRecipe {
  id: string;
  potionId: string;
  name: string;
  marks: number;
  goods: Partial<Record<GoodsId, number>>;
  items: Record<string, number>;
  /** Timing bar parameters (0..100 track). */
  targetCenter: number;
  goodHalfWidth: number;
  perfectHalfWidth: number;
  /** Full track sweeps per second. */
  needleSpeed: number;
}

export const BREW_RECIPES: readonly BrewRecipe[] = [
  {
    id: 'brew-vitality',
    potionId: 'potion-vitality-draught',
    name: 'Vitality Draught',
    marks: 2,
    goods: { redHerb: 1 },
    items: { 'slime-gel': 1 },
    targetCenter: 50,
    goodHalfWidth: 18,
    perfectHalfWidth: 5,
    needleSpeed: 0.85,
  },
  {
    id: 'brew-ward-vial',
    potionId: 'potion-healing-vial',
    name: 'Salmon Ward Vial',
    marks: 2,
    goods: { redHerb: 1, salmon: 1 },
    items: {},
    targetCenter: 55,
    goodHalfWidth: 17,
    perfectHalfWidth: 5,
    needleSpeed: 0.9,
  },
  {
    id: 'brew-quicksilver',
    potionId: 'potion-quicksilver-tonic',
    name: 'Quicksilver Tonic',
    marks: 3,
    goods: { blueHerb: 1 },
    items: { 'bog-slime-gland': 1 },
    targetCenter: 46,
    goodHalfWidth: 15,
    perfectHalfWidth: 4.5,
    needleSpeed: 1.05,
  },
  {
    id: 'brew-fury',
    potionId: 'potion-fury-elixir',
    name: 'Ember Fury Elixir',
    marks: 4,
    goods: { redHerb: 2 },
    items: { 'solar-ember-core': 1 },
    targetCenter: 52,
    goodHalfWidth: 13,
    perfectHalfWidth: 4,
    needleSpeed: 1.2,
  },
  {
    id: 'brew-fortune',
    potionId: 'potion-fortune-brew',
    name: 'Golden Fortune Brew',
    marks: 4,
    goods: { blueHerb: 1, goldSalmon: 1 },
    items: {},
    targetCenter: 48,
    goodHalfWidth: 13,
    perfectHalfWidth: 4,
    needleSpeed: 1.15,
  },
];

export const BREW_RECIPE_BY_ID: Readonly<Record<string, BrewRecipe>> = Object.fromEntries(
  BREW_RECIPES.map((r) => [r.id, r]),
);

/** Classify a 0..100 needle position into 'perfect', 'good', or 'bad'. */
export function evaluateTimingGauge(positionPct: number, recipe: BrewRecipe): BrewRating {
  const dist = Math.abs(positionPct - recipe.targetCenter);
  if (dist <= recipe.perfectHalfWidth) return 'perfect';
  if (dist <= recipe.goodHalfWidth) return 'good';
  return 'bad';
}

/** Compute output potion count from batch size and rating. */
export function computeBatchYield(batchQty: number, rating: BrewRating, singleRoll = 0.25): number {
  const qty = Math.max(0, Math.floor(batchQty));
  if (qty <= 0) return 0;
  if (qty === 1) {
    if (rating === 'bad') return singleRoll < BREW_YIELD_PCT.bad ? 1 : 0;
    return 1;
  }
  return Math.max(1, Math.round(qty * BREW_YIELD_PCT[rating]));
}

/** Maximum batch size affordable for `recipe`. */
export function maxBrewBatch(p: Progression, recipe: BrewRecipe): number {
  let max = Infinity;
  if (recipe.marks > 0) max = Math.min(max, Math.floor(p.marks / recipe.marks));
  for (const [g, need] of Object.entries(recipe.goods)) {
    if (need && need > 0) max = Math.min(max, Math.floor((p.town.goods[g as GoodsId] ?? 0) / need));
  }
  for (const [id, need] of Object.entries(recipe.items)) {
    if (need > 0) max = Math.min(max, Math.floor((p.items[id] ?? 0) / need));
  }
  return Number.isFinite(max) ? Math.max(0, max) : 0;
}

/** Execute a batch brew: deducts ALL committed ingredients and credits `yieldQty` potions. */
export function brewPotionBatch(
  p: Progression,
  recipeId: string,
  batchQty: number,
  rating: BrewRating,
  singleRoll = 0.25,
): Applied<{ rating: BrewRating; yieldQty: number; yieldPct: number; potionId: string }> | Rejection {
  const recipe = BREW_RECIPE_BY_ID[recipeId];
  if (!recipe) return { ok: false, reason: 'unknown-recipe' };
  const qty = Math.floor(batchQty);
  if (qty <= 0) return { ok: false, reason: 'invalid-quantity' };
  if (qty > maxBrewBatch(p, recipe)) return { ok: false, reason: 'insufficient-materials' };

  const yieldQty = computeBatchYield(qty, rating, singleRoll);
  const nextGoods = { ...p.town.goods };
  for (const [g, need] of Object.entries(recipe.goods)) {
    const key = g as GoodsId;
    nextGoods[key] = Math.max(0, nextGoods[key] - (need ?? 0) * qty);
  }

  const nextItems = { ...p.items };
  for (const [id, need] of Object.entries(recipe.items)) {
    const rem = Math.max(0, (nextItems[id] ?? 0) - need * qty);
    if (rem <= 0) delete nextItems[id];
    else nextItems[id] = rem;
  }
  if (yieldQty > 0) {
    nextItems[recipe.potionId] = (nextItems[recipe.potionId] ?? 0) + yieldQty;
  }

  return {
    ok: true,
    rating,
    yieldQty,
    yieldPct: Math.round(BREW_YIELD_PCT[rating] * 100),
    potionId: recipe.potionId,
    state: {
      ...p,
      marks: p.marks - recipe.marks * qty,
      items: nextItems,
      town: { ...p.town, goods: nextGoods },
    },
  };
}

/** Activate 1 potion from `p.items` into the matching elixir or tonic slot. */
export function activatePotion(p: Progression, potionId: string): Applied<{ potionId: string }> | Rejection {
  const def = POTION_BY_ID[potionId];
  if (!def) return { ok: false, reason: 'unknown-potion' };
  if ((p.items[potionId] ?? 0) <= 0) return { ok: false, reason: 'none-owned' };

  const nextItems = { ...p.items };
  const rem = nextItems[potionId] - 1;
  if (rem <= 0) delete nextItems[potionId];
  else nextItems[potionId] = rem;

  return {
    ok: true,
    potionId,
    state: {
      ...p,
      items: nextItems,
      activeElixir: def.slot === 'elixir' ? potionId : p.activeElixir,
      activeTonic: def.slot === 'tonic' ? potionId : p.activeTonic,
    },
  };
}

export interface TransmuteRecipe {
  id: string;
  name: string;
  inputItemId?: string;
  inputGoodsId?: GoodsId;
  inputQty: number;
  marks: number;
  outputType: 'cyanCrystal' | 'purpleCrystal' | 'item';
  outputId: string;
  outputQty: number;
}

export const TRANSMUTE_RECIPES: readonly TransmuteRecipe[] = [
  {
    id: 'tx-cyan-crystal',
    name: 'Refine Cyan Crystal',
    inputItemId: 'cyan-crystal-sliver',
    inputQty: 3,
    marks: 4,
    outputType: 'cyanCrystal',
    outputId: 'cyanCrystal',
    outputQty: 1,
  },
  {
    id: 'tx-purple-crystal',
    name: 'Refine Purple Crystal',
    inputItemId: 'dusk-purple-shard',
    inputQty: 3,
    marks: 6,
    outputType: 'purpleCrystal',
    outputId: 'purpleCrystal',
    outputQty: 1,
  },
  {
    id: 'tx-clay-core',
    name: 'Condense Clay Core',
    inputItemId: 'chipped-bone',
    inputQty: 5,
    marks: 3,
    outputType: 'item',
    outputId: 'clay-core',
    outputQty: 1,
  },
  {
    id: 'tx-bog-gland',
    name: 'Distill Bog Gland',
    inputItemId: 'slime-gel',
    inputQty: 4,
    marks: 3,
    outputType: 'item',
    outputId: 'bog-slime-gland',
    outputQty: 1,
  },
  {
    id: 'tx-herb-cyan',
    name: 'Distill Herb Essence',
    inputGoodsId: 'redHerb',
    inputQty: 10,
    marks: 2,
    outputType: 'cyanCrystal',
    outputId: 'cyanCrystal',
    outputQty: 2,
  },
  {
    id: 'tx-blue-purple',
    name: 'Condense Mana Blossom',
    inputGoodsId: 'blueHerb',
    inputQty: 8,
    marks: 3,
    outputType: 'purpleCrystal',
    outputId: 'purpleCrystal',
    outputQty: 2,
  },
  {
    id: 'tx-oak-cyan',
    name: 'Char Oak Resin',
    inputGoodsId: 'oakLog',
    inputQty: 8,
    marks: 2,
    outputType: 'cyanCrystal',
    outputId: 'cyanCrystal',
    outputQty: 2,
  },
  {
    id: 'tx-gold-salmon-purple',
    name: 'Extract Golden Oil',
    inputGoodsId: 'goldSalmon',
    inputQty: 4,
    marks: 3,
    outputType: 'purpleCrystal',
    outputId: 'purpleCrystal',
    outputQty: 2,
  },
];

export function transmuteMaterial(p: Progression, recipeId: string, batch = 1): Applied | Rejection {
  const recipe = TRANSMUTE_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, reason: 'unknown-recipe' };
  const count = Math.floor(batch);
  if (count <= 0) return { ok: false, reason: 'invalid-quantity' };
  if (p.marks < recipe.marks * count) return { ok: false, reason: 'insufficient-marks' };

  const nextItems = { ...p.items };
  const nextGoods = { ...p.town.goods };
  let usedGoods = false;
  if (recipe.inputGoodsId) {
    const have = nextGoods[recipe.inputGoodsId] ?? 0;
    if (have < recipe.inputQty * count) return { ok: false, reason: 'insufficient-materials' };
    nextGoods[recipe.inputGoodsId] = have - recipe.inputQty * count;
    usedGoods = true;
  } else if (recipe.inputItemId) {
    if ((p.items[recipe.inputItemId] ?? 0) < recipe.inputQty * count) {
      return { ok: false, reason: 'insufficient-materials' };
    }
    const rem = nextItems[recipe.inputItemId] - recipe.inputQty * count;
    if (rem <= 0) delete nextItems[recipe.inputItemId];
    else nextItems[recipe.inputItemId] = rem;
  }

  const nextMats = { ...p.materials };
  if (recipe.outputType === 'cyanCrystal') nextMats.cyanCrystal += recipe.outputQty * count;
  else if (recipe.outputType === 'purpleCrystal') nextMats.purpleCrystal += recipe.outputQty * count;
  else nextItems[recipe.outputId] = (nextItems[recipe.outputId] ?? 0) + recipe.outputQty * count;

  return {
    ok: true,
    state: {
      ...p,
      marks: p.marks - recipe.marks * count,
      materials: nextMats,
      items: nextItems,
      town: usedGoods ? { ...p.town, goods: nextGoods } : p.town,
    },
  };
}
