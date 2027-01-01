import {
  EQUIPMENT, EQUIP_RARITY_LABELS, formatEquipClassRestriction, formatEquipStats, getEquipmentDef,
  type EquipKind, type EquipRarity, type EquipmentDef,
} from './equipment';
import { MANUAL_KINDS, MANUAL_PERCENTAGES, MANUAL_TIERS, type ManualKind, type ManualTier } from './manuals';
import { addLootItems, type Applied, type Progression, type Rejection } from './progression';
import { buyShopTroop, SHOP_TROOPS } from './shop';
import { itemBuyPrice } from './toolShop';
import type { GoodsId } from './townWork';
import {
  CONTRACT_TIER_LABELS, CONTRACT_TIERS, estimateContractOutput, rentWorker, SITE_WORKER,
  TIERED_RENTAL_OFFERS, TRAIT_CHANCE, WORK_SITES, WORKER_KIND_LABELS, WORKER_KINDS,
  type ContractTier, type WorkerKind,
} from './workers';

export const SHOP_CATEGORIES = ['Class', 'Workers', 'Equipments', 'Materials', 'Bonus'] as const;
export type ShopCategory = typeof SHOP_CATEGORIES[number];
export const SHOP_CURRENCY_LABELS = { gold: 'Gold', marks: 'Grave Marks' } as const;
type ShopCurrency = keyof typeof SHOP_CURRENCY_LABELS;

export const SHOP_FILTERS = {
  Class: [],
  Workers: [['all', 'All'], ['short', '2h Shift'], ['standard', '8h Shift'], ['fullday', '24h Shift']],
  Equipments: [['all', 'All'], ['weapon', 'Weapons'], ['common-weapon', 'Common Weapons'], ['rare-weapon', 'Rare Weapons'], ['armor', 'Armor'], ['helm', 'Helms'],
    ['boots', 'Boots'], ['ammo', 'Ammo'], ['accessory', 'Accessories']],
  Materials: [['all', 'All'], ['ore', 'Ores'], ['herb', 'Herbs'], ['part', 'Monster Parts'], ['chest', 'Chests']],
  Bonus: [],
} as const;

interface OfferDetails {
  id: string;
  name: string;
  price: number;
  chips: string[];
}

export type ShopOffer = OfferDetails & (
  { category: 'Class'; icon: string; unlockRank: number } |
  { category: 'Workers'; kind: WorkerKind; tier: ContractTier; filter: ContractTier } |
  { category: 'Equipments'; filter: EquipKind; rarity: EquipRarity; currency: ShopCurrency } |
  { category: 'Materials'; filter: 'ore' | 'herb' | 'part' | 'chest'; goods?: GoodsId } |
  { category: 'Bonus'; kind: ManualKind; tier: ManualTier }
);

const CLASSES: ShopOffer[] = SHOP_TROOPS.map((troop) => ({
  id: troop.id,
  category: 'Class',
  name: troop.name,
  price: troop.price,
  icon: troop.iconId,
  unlockRank: troop.unlockRank,
  chips: [`Rank ${troop.unlockRank}+`, ...troop.statsSummary.split(' · ')],
}));

const OTHER_GEAR: readonly [string, number, string?][] = [
  ['riveted-leather-brigandine', 30, 'Brigandine'], ['chainmail-hauberk', 36, 'Chainmail'],
  ['white-linen-vestment', 24, 'Linen Vestment'], ['open-face-iron-helm', 18, 'Iron Helm'],
  ['apprentice-lantern-hood', 16, 'Lantern Hood'], ['linen-scholar-robe', 22, 'Scholar Robe'],
  ['scuffed-iron-greaves', 16, 'Iron Greaves'], ['woven-cloth-sandals', 12, 'Cloth Sandals'],
  ['soft-sole-boots', 18, 'Soft Boots'], ['fletched-wood-arrows', 8, 'Wood Arrows'],
  ['lead-shot-pouch', 10, 'Lead Shot'], ['tin-wick-charm', 18, 'Wick Charm'],
  ['bronze-cross-medallion', 22, 'Bronze Cross'], ['glass-ember-ring', 24, 'Ember Ring'],
];

function equipmentOffer(gear: EquipmentDef, price: number, currency: ShopCurrency, name = gear.name): ShopOffer {
  const classReq = formatEquipClassRestriction(gear);
  const chips = [
    EQUIP_RARITY_LABELS[gear.rarity],
    ...(classReq ? [classReq] : []),
    ...formatEquipStats(gear.stats, gear).split(' · '),
  ];
  return { id: gear.id, price, name, filter: gear.kind, rarity: gear.rarity, currency, category: 'Equipments', chips };
}

const WEAPONS = (['common', 'rare'] as const).flatMap((rarity) =>
  EQUIPMENT.filter((gear) => gear.kind === 'weapon' && gear.rarity === rarity).map((gear) => {
    const goldPrice = itemBuyPrice(gear.id);
    // Express Rare prices on the Marks scale and round up to a multiple of five.
    return rarity === 'common'
      ? equipmentOffer(gear, goldPrice, 'gold')
      : equipmentOffer(gear, Math.ceil(goldPrice / 50) * 5, 'marks');
  }),
);

const MATERIALS: ShopOffer[] = [
  { id: 'rusted-scrap', name: 'Iron Scrap', category: 'Materials', filter: 'ore', price: 3, chips: ['Ore', 'Smithing'] },
  { id: 'clay-core', name: 'Clay Core', category: 'Materials', filter: 'ore', price: 4, chips: ['Ore', 'Smithing'] },
  { id: 'sun-baked-sand-core', name: 'Sand Core', category: 'Materials', filter: 'ore', price: 5, chips: ['Ore', 'Smithing'] },
  { id: 'red-herb', name: 'Red Herb', category: 'Materials', filter: 'herb', goods: 'redHerb', price: 2, chips: ['Herb', 'Brewing'] },
  { id: 'blue-herb', name: 'Blue Herb', category: 'Materials', filter: 'herb', goods: 'blueHerb', price: 2, chips: ['Herb', 'Brewing'] },
  { id: 'chipped-bone', name: 'Chipped Bone', category: 'Materials', filter: 'part', price: 2, chips: ['Monster Part', 'Smithing'] },
  { id: 'bat-wing', name: 'Bat Wing', category: 'Materials', filter: 'part', price: 3, chips: ['Monster Part', 'Smithing'] },
  { id: 'slime-gel', name: 'Slime Gel', category: 'Materials', filter: 'part', price: 2, chips: ['Monster Part', 'Brewing'] },
  { id: 'cracked-chitin-plate', name: 'Chitin Plate', category: 'Materials', filter: 'part', price: 6, chips: ['Monster Part', 'Smithing'] },
  { id: 'treasure-chest', name: 'Treasure Chest', category: 'Materials', filter: 'chest', price: 100,
    chips: ['Consumable', 'One random equipment reward'] },
];

const baseSiteFor = (kind: WorkerKind) => WORK_SITES.find((s) => SITE_WORKER[s.kind] === kind)!;
const WORKERS: ShopOffer[] = CONTRACT_TIERS.flatMap((tier) => WORKER_KINDS.map((kind): ShopOffer => {
  const offer = TIERED_RENTAL_OFFERS[kind][tier];
  const baseEst = estimateContractOutput(baseSiteFor(kind), offer.durationMs);
  const chips = [
    CONTRACT_TIER_LABELS[tier],
    offer.gathers,
    `~${baseEst}+ items`,
    `${Math.round(TRAIT_CHANCE * 100)}% trait chance`,
  ];
  if (offer.discountLabel) chips.push(offer.discountLabel);
  return {
    id: tier === 'short' ? `rent-${kind}` : `rent-${kind}-${tier}`,
    category: 'Workers',
    kind,
    tier,
    filter: tier,
    name: `${WORKER_KIND_LABELS[kind]} · ${CONTRACT_TIER_LABELS[tier]}`,
    price: offer.price,
    chips,
  };
}));

export const MANUAL_LABELS: Record<ManualKind, string> = { exp: 'EXP Manual', drop: 'Drop Manual' };

export const SHOP_CATALOG: readonly ShopOffer[] = [
  ...CLASSES,
  ...WORKERS,
  ...WEAPONS,
  ...OTHER_GEAR.map(([id, price, name]) => equipmentOffer(getEquipmentDef(id)!, price, 'marks', name)),
  ...MATERIALS,
  ...MANUAL_KINDS.flatMap((kind) => MANUAL_PERCENTAGES.map((tier): ShopOffer => ({
    id: `${kind}-${tier}`, category: 'Bonus', kind, tier,
    name: `${MANUAL_LABELS[kind]} +${tier}%`, price: MANUAL_TIERS[tier].price,
    chips: [`+${tier}% ${kind === 'exp' ? 'EXP' : 'Drop Rate'} · ${MANUAL_TIERS[tier].minutes}m`, 'Field time'],
  }))),
];

const OFFERS = new Map(SHOP_CATALOG.map((offer) => [offer.id, offer]));

export function shopOwned(p: Progression, offer: ShopOffer): number {
  if (offer.category === 'Class') {
    const starter = p.rosterOwnershipV2 && p.starterHeroId === offer.id ? 1 : 0;
    return starter + (p.hiredTroops[offer.id] ?? 0);
  }
  if (offer.category === 'Bonus') return Number(p.manuals[offer.kind]?.tier === offer.tier);
  if (offer.category === 'Workers') return Object.values(p.town.workers).filter((w) => !w.departed && w.kind === offer.kind).length;
  if (offer.category === 'Materials' && offer.goods) return p.town.goods[offer.goods];
  return p.items[offer.id] ?? 0;
}

export function isStackable(offer: ShopOffer): boolean {
  return offer.category === 'Equipments' || offer.category === 'Materials';
}

export function shopCurrency(offer: ShopOffer): ShopCurrency {
  return offer.category === 'Equipments' ? offer.currency : 'marks';
}

export function buyShopOffer(
  p: Progression, id: string, quantity: number, replaceTier?: ManualTier,
  { nowMs = Date.now(), rolls = [Math.random(), Math.random()] as [number, number], autoAddToParty = true } = {},
): Applied | Rejection {
  const offer = OFFERS.get(id);
  if (!offer) return { ok: false, reason: 'unknown-offer' };
  const cost = offer.price * quantity;
  if (!Number.isSafeInteger(cost) || !Number.isSafeInteger(quantity) || quantity < 1 || (!isStackable(offer) && quantity !== 1)) {
    return { ok: false, reason: 'invalid-quantity' };
  }
  if (offer.category === 'Class') return buyShopTroop(p, id, autoAddToParty);
  if (offer.category === 'Workers') {
    const rented = rentWorker(p, offer.kind, nowMs, rolls, offer.tier);
    return rented.ok ? { ok: true, state: rented.state } : { ok: false, reason: rented.reason };
  }
  const currency = shopCurrency(offer);
  if (p[currency] < cost) return { ok: false, reason: currency === 'gold' ? 'insufficient-gold' : 'insufficient-marks' };

  const state = { ...p, [currency]: p[currency] - cost };
  if (offer.category === 'Bonus') {
    const active = p.manuals[offer.kind];
    if (active && active.tier !== offer.tier && active.tier !== replaceTier) {
      return { ok: false, reason: 'replace-manual' };
    }
    const remainingMs = (active?.tier === offer.tier ? active.remainingMs : 0) + MANUAL_TIERS[offer.tier].minutes * 60_000;
    if (!Number.isSafeInteger(remainingMs)) return { ok: false, reason: 'invalid-quantity' };
    return { ok: true, state: { ...state, manuals: { ...p.manuals, [offer.kind]: { tier: offer.tier, remainingMs } } } };
  }
  if (!Number.isSafeInteger(shopOwned(p, offer) + quantity)) return { ok: false, reason: 'invalid-quantity' };
  if (offer.category === 'Materials' && offer.goods) {
    const goods = { ...p.town.goods, [offer.goods]: p.town.goods[offer.goods] + quantity };
    return { ok: true, state: { ...state, town: { ...p.town, goods } } };
  }
  return addLootItems(state, { [id]: quantity });
}
