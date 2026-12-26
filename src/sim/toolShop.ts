// Tool Shop simulation: random Gold offers, sellable inventory filtering
// (excluding equipped copies and favorites), and pure buy/sell progression operations.

import { normalizeEnchantDraft, normalizeWeaponEnchants } from './enchanting';
import { EQUIPMENT, EQUIPMENT_BY_ID, formatEquipStats, type EquipmentDef } from './equipment';
import { getItemMeta, ITEM_CATALOG, type DropRarity } from './monsters';
import { availableEquipCount, type Applied, type Progression, type Rejection } from './progression';
import { formatRandomOption } from './randomOptions';
import { nextRandom } from './rng';
import type { GoodsId } from './townWork';

export type ToolShopCategory = 'gear' | 'material' | 'goods';

export const GOODS_SELL_PREFIX = 'goods:';

export const GOODS_SELL_PRICES: Record<GoodsId, number> = {
  redHerb: 10,
  blueHerb: 20,
  woodLog: 10,
  oakLog: 20,
  salmon: 10,
  goldSalmon: 30,
};

export const GOODS_SELL_NAMES: Record<GoodsId, string> = {
  redHerb: 'Red Herb',
  blueHerb: 'Blue Herb',
  woodLog: 'Wood Log',
  oakLog: 'Oak Log',
  salmon: 'Salmon',
  goldSalmon: 'Gold Salmon',
};

const GOODS_IDS: readonly GoodsId[] = ['redHerb', 'blueHerb', 'woodLog', 'oakLog', 'salmon', 'goldSalmon'];

export interface ToolShopOffer {
  id: string;
  itemId: string;
  name: string;
  category: ToolShopCategory;
  summary: string;
  price: number;
  stock: number;
}

export interface SellableItem {
  itemId: string;
  name: string;
  category: ToolShopCategory;
  rarity?: DropRarity;
  summary: string;
  sellableQty: number;
  unitPrice: number;
}

const RARITY_BUY_PRICE: Record<DropRarity, number> = {
  common: 40,
  uncommon: 80,
  rare: 160,
  epic: 280,
};

function equipStatScore(item: EquipmentDef): number {
  const s = item.stats;
  let score = 0;
  score += Math.abs(s.maxHp ?? 0) * 0.5;
  score += Math.abs(s.damage ?? 0) * 2.2;
  score += Math.abs(s.magicAttack ?? 0) * 2.2;
  score += Math.abs(s.armorFlat ?? 0) * 2.5;
  score += Math.abs(s.attackSpeedPct ?? 0) * 0.8;
  score += Math.abs(s.castSpeedPct ?? 0) * 0.8;
  score += Math.abs(s.critChancePct ?? 0) * 1.1;
  score += Math.abs(s.critDamagePct ?? 0) * 0.4;
  score += Math.abs(s.moveSpeed ?? 0) * 6;
  score += Math.abs(s.range ?? 0) * 4;
  score += Math.abs(s.recoveryMs ?? 0) * 0.04;
  return Math.max(4, Math.round(score));
}

export function itemBuyPrice(itemId: string): number {
  const eq = EQUIPMENT_BY_ID[itemId];
  if (eq) return Math.max(80, Math.round(equipStatScore(eq) * 1.5) * 10);
  const meta = ITEM_CATALOG[itemId];
  if (meta) return RARITY_BUY_PRICE[meta.rarity] ?? 40;
  return 60;
}

export function itemSellPrice(itemId: string): number {
  return Math.max(20, Math.floor(itemBuyPrice(itemId) * 0.5));
}

/** Share of Tool Shop gear slots that roll Rare (10%) vs Common (90%). Legendary & Mythic are excluded. */
export const TOOL_SHOP_RARE_CHANCE = 0.1;

/** Generate a seeded random assortment of Tool Shop offers priced in Gold (Common 90% / Rare 10%; no Legendary/Mythic). */
export function rollToolShopOffers(seed: number, count = 6): ToolShopOffer[] {
  let state = (seed >>> 0) || 1;
  const commonPool = EQUIPMENT.filter((e) => e.rarity === 'common');
  const rarePool = EQUIPMENT.filter((e) => e.rarity === 'rare');
  const matPool = Object.values(ITEM_CATALOG);
  const offers: ToolShopOffer[] = [];
  const used = new Set<string>();

  // Pick mostly gear (up to 4) and 2 materials when available.
  const totalEligibleGear = commonPool.length + rarePool.length;
  const gearTarget = Math.min(totalEligibleGear, Math.max(1, count - Math.min(2, matPool.length)));
  for (let i = 0; i < gearTarget && (commonPool.length > 0 || rarePool.length > 0); i++) {
    const tierRoll = nextRandom(state);
    state = tierRoll.state;
    const wantRare = tierRoll.value < TOOL_SHOP_RARE_CHANCE;
    const pool = wantRare
      ? (rarePool.length > 0 ? rarePool : commonPool)
      : (commonPool.length > 0 ? commonPool : rarePool);
    const r = nextRandom(state);
    state = r.state;
    const idx = Math.floor(r.value * pool.length);
    const eq = pool.splice(idx, 1)[0];
    if (!eq || used.has(eq.id)) continue;
    used.add(eq.id);
    offers.push({
      id: `offer-${eq.id}`,
      itemId: eq.id,
      name: eq.name,
      category: 'gear',
      summary: formatEquipStats(eq.stats),
      price: itemBuyPrice(eq.id),
      stock: 1,
    });
  }

  for (let i = 0; offers.length < count && matPool.length > 0; i++) {
    const r = nextRandom(state);
    state = r.state;
    const idx = Math.floor(r.value * matPool.length);
    const mat = matPool.splice(idx, 1)[0];
    if (!mat || used.has(mat.itemId)) continue;
    used.add(mat.itemId);
    const stockRoll = nextRandom(state);
    state = stockRoll.state;
    offers.push({
      id: `offer-${mat.itemId}`,
      itemId: mat.itemId,
      name: mat.name,
      category: 'material',
      summary: `${mat.rarity.charAt(0).toUpperCase()}${mat.rarity.slice(1)} material`,
      price: itemBuyPrice(mat.itemId),
      stock: 1 + Math.floor(stockRoll.value * 3),
    });
  }

  return offers;
}

/** Purchase one unit of `offer` from the Tool Shop using Gold. */
export function buyToolShopItem(
  p: Progression,
  offer: ToolShopOffer,
): Applied<{ itemId: string; price: number }> | Rejection {
  if (offer.stock <= 0) return { ok: false, reason: 'out-of-stock' };
  if (p.gold < offer.price) return { ok: false, reason: 'insufficient-gold' };
  const prev = Math.max(0, Math.floor(p.items[offer.itemId] ?? 0));
  return {
    ok: true,
    itemId: offer.itemId,
    price: offer.price,
    state: {
      ...p,
      gold: p.gold - offer.price,
      items: {
        ...p.items,
        [offer.itemId]: prev + 1,
      },
    },
  };
}

/** List all items currently eligible for selling (excludes equipped copies and favorites). */
export function getSellableItems(p: Progression): SellableItem[] {
  const list: SellableItem[] = [];
  for (const [itemId, rawQty] of Object.entries(p.items)) {
    const qty = Math.max(0, Math.floor(rawQty));
    if (qty <= 0) continue;
    if (p.favoriteItems[itemId]) continue;

    const eq = EQUIPMENT_BY_ID[itemId];
    if (eq) {
      const spare = availableEquipCount(p, itemId);
      if (spare <= 0) continue;
      list.push({
        itemId,
        name: eq.name,
        category: 'gear',
        summary: formatEquipStats(eq.stats),
        sellableQty: spare,
        unitPrice: itemSellPrice(itemId),
      });
      continue;
    }

    const meta = getItemMeta(itemId);
    list.push({
      itemId,
      name: meta.name,
      category: 'material',
      rarity: meta.rarity,
      summary: `${meta.rarity.charAt(0).toUpperCase()}${meta.rarity.slice(1)} drop`,
      sellableQty: qty,
      unitPrice: itemSellPrice(itemId),
    });
  }

  for (const inst of Object.values(p.equipInstances ?? {})) {
    if (p.favoriteItems[inst.id]) continue;
    if (availableEquipCount(p, inst.id) <= 0) continue;
    const eq = EQUIPMENT_BY_ID[inst.itemId];
    if (!eq) continue;
    list.push({
      itemId: inst.id,
      name: eq.name,
      category: 'gear',
      summary: inst.options.map(formatRandomOption).join(' · '),
      sellableQty: 1,
      unitPrice: itemSellPrice(inst.itemId),
    });
  }

  for (const g of GOODS_IDS) {
    const qty = Math.max(0, Math.floor(p.town.goods[g] ?? 0));
    if (qty <= 0) continue;
    list.push({
      itemId: `${GOODS_SELL_PREFIX}${g}`,
      name: GOODS_SELL_NAMES[g],
      category: 'goods',
      summary: 'Town good',
      sellableQty: qty,
      unitPrice: GOODS_SELL_PRICES[g],
    });
  }

  const order: Record<ToolShopCategory, number> = { gear: 0, goods: 1, material: 2 };
  list.sort((a, b) => {
    if (a.category !== b.category) return order[a.category] - order[b.category];
    return a.name.localeCompare(b.name);
  });
  return list;
}

export function calculateSellSummary(
  p: Progression,
  selections: Readonly<Record<string, number>>,
): {
  totalGold: number;
  totalCount: number;
  validItems: { itemId: string; name: string; qty: number; unitPrice: number }[];
} {
  const sellableById = new Map(getSellableItems(p).map((item) => [item.itemId, item]));
  let totalGold = 0;
  let totalCount = 0;
  const validItems: { itemId: string; name: string; qty: number; unitPrice: number }[] = [];

  for (const [itemId, requested] of Object.entries(selections)) {
    const entry = sellableById.get(itemId);
    if (!entry) continue;
    const qty = Math.min(entry.sellableQty, Math.max(0, Math.floor(requested)));
    if (qty <= 0) continue;
    totalCount += qty;
    totalGold += qty * entry.unitPrice;
    validItems.push({ itemId, name: entry.name, qty, unitPrice: entry.unitPrice });
  }

  return { totalGold, totalCount, validItems };
}

/** Sell selected items in exchange for Gold. */
export function sellToolShopItems(
  p: Progression,
  selections: Readonly<Record<string, number>>,
): Applied<{ totalGold: number; totalCount: number }> | Rejection {
  const summary = calculateSellSummary(p, selections);
  if (summary.totalCount <= 0) return { ok: false, reason: 'nothing-selected' };

  const nextItems = { ...p.items };
  const nextInstances = { ...(p.equipInstances ?? {}) };
  let soldInstance = false;
  const nextGoods = { ...p.town.goods };
  let soldGoods = false;
  for (const line of summary.validItems) {
    if (line.itemId.startsWith(GOODS_SELL_PREFIX)) {
      const g = line.itemId.slice(GOODS_SELL_PREFIX.length) as GoodsId;
      const cur = Math.max(0, Math.floor(nextGoods[g] ?? 0));
      nextGoods[g] = Math.max(0, cur - line.qty);
      soldGoods = true;
      continue;
    }
    if (line.itemId in nextInstances) {
      delete nextInstances[line.itemId];
      soldInstance = true;
      continue;
    }
    const cur = Math.max(0, Math.floor(nextItems[line.itemId] ?? 0));
    const rem = cur - line.qty;
    if (rem <= 0) delete nextItems[line.itemId];
    else nextItems[line.itemId] = rem;
  }

  return {
    ok: true,
    totalGold: summary.totalGold,
    totalCount: summary.totalCount,
    state: {
      ...p,
      gold: p.gold + summary.totalGold,
      items: nextItems,
      equipInstances: soldInstance ? nextInstances : (p.equipInstances ?? {}),
      town: soldGoods ? { ...p.town, goods: nextGoods } : p.town,
      weaponEnchants: normalizeWeaponEnchants(p.weaponEnchants, nextItems, nextInstances),
      enchantDraft: normalizeEnchantDraft(p.enchantDraft, nextItems, nextInstances),
      journalFlags: p.journalFlags?.soldDropInMarket
        ? p.journalFlags
        : { ...p.journalFlags, soldDropInMarket: true },
    },
  };
}
