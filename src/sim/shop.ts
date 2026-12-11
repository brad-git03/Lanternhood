// Troop Shop catalog, limited stock, troop capacity limit, and pure purchase & party operations.

import { CHARACTERS, type Role } from './characters';
import { homeRecruits } from './home';
import { fitFormationPattern, formationTemplate, isSingleFile } from './formationPattern';
import type { Applied, Progression, Rejection } from './progression';
import { PARTY } from './troops';

export const BASE_TROOP_LIMIT = 23;
export const MAX_ACTIVE_PARTY = 5;

export interface ShopTroopOffer {
  id: string;
  name: string;
  role: Role;
  description: string;
  price: number;
  initialStock: number;
  iconId: string;
  statsSummary: string;
}

export const SHOP_TROOPS: readonly ShopTroopOffer[] = [
  {
    id: 'vanguard',
    name: 'Iron Vanguard',
    role: 'melee',
    description: 'Armored frontline defender trained to hold the crypt choke.',
    price: 20,
    initialStock: 1,
    iconId: 'warden-sword-swing',
    statsSummary: '42 HP · 8 ATK · Melee',
  },
  {
    id: 'pyromancer',
    name: 'Ash Pyromancer',
    role: 'mage',
    description: 'Volatile spellcaster who hurls concentrated ember bolts.',
    price: 25,
    initialStock: 1,
    iconId: 'wizard-fireball',
    statsSummary: '26 HP · 9 MATK · Mage',
  },
  {
    id: 'cleric',
    name: 'Lantern Cleric',
    role: 'mage',
    description: 'Devoted acolyte skilled in restorative wards and mend.',
    price: 25,
    initialStock: 1,
    iconId: 'priest-mend',
    statsSummary: '30 HP · 7 MATK · Support',
  },
  {
    id: 'bard',
    name: CHARACTERS.bard.name,
    role: CHARACTERS.bard.role,
    description: 'Inspires allies with Battle Song and weakens foes with Discord.',
    price: 25,
    initialStock: 1,
    iconId: 'bard-sound-wave',
    statsSummary: `${CHARACTERS.bard.base.maxHp} HP · ${CHARACTERS.bard.base.magicAttack} MATK · Song`,
  },
  {
    id: 'merchant',
    name: CHARACTERS.merchant.name,
    role: CHARACTERS.merchant.role,
    description: 'Marks weak points, stuns foes with Coin Burst, and boosts Grave Marks.',
    price: 30,
    initialStock: 1,
    iconId: 'merchant-greed-is-good',
    statsSummary: `${CHARACTERS.merchant.base.maxHp} HP · ${CHARACTERS.merchant.base.damage} ATK · Greed`,
  },
  {
    id: 'rogue',
    name: CHARACTERS.rogue.name,
    role: CHARACTERS.rogue.role,
    description: 'Blinks behind weak targets for high-crit Backstabs and Twin Strikes.',
    price: 25,
    initialStock: 1,
    iconId: 'rogue-backstab',
    statsSummary: `${CHARACTERS.rogue.base.maxHp} HP · ${CHARACTERS.rogue.base.damage} ATK · Crit`,
  },
  {
    id: 'ninja',
    name: CHARACTERS.ninja.name,
    role: CHARACTERS.ninja.role,
    description: 'Throws shuriken fans, inflicts Shadow Star bleed, and retreats in smoke.',
    price: 25,
    initialStock: 1,
    iconId: 'ninja-shuriken-fan',
    statsSummary: `${CHARACTERS.ninja.base.maxHp} HP · ${CHARACTERS.ninja.base.damage} ATK · Ranged`,
  },
  {
    id: 'brawler',
    name: CHARACTERS.brawler.name,
    role: CHARACTERS.brawler.role,
    description: 'Unleashes rapid flurries, interrupts with Spinning Kick, and counters.',
    price: 25,
    initialStock: 1,
    iconId: 'brawler-flurry-of-blows',
    statsSummary: `${CHARACTERS.brawler.base.maxHp} HP · ${CHARACTERS.brawler.base.damage} ATK · Melee`,
  },
  {
    id: 'crusader',
    name: CHARACTERS.crusader.name,
    role: CHARACTERS.crusader.role,
    description: 'Taunts foes with Enrage Call, smites undead, and raises a holy ward.',
    price: 30,
    initialStock: 1,
    iconId: 'crusader-judgement-smite',
    statsSummary: `${CHARACTERS.crusader.base.maxHp} HP · ${CHARACTERS.crusader.base.damage} ATK · Tank`,
  },
  {
    id: 'gunner',
    name: CHARACTERS.gunner.name,
    role: CHARACTERS.gunner.role,
    description: 'Fires armor-piercing rounds and close-range buckshot blasts.',
    price: 30,
    initialStock: 1,
    iconId: 'gunner-armor-piercing-round',
    statsSummary: `${CHARACTERS.gunner.base.maxHp} HP · ${CHARACTERS.gunner.base.damage} ATK · Ranged`,
  },
  {
    id: 'reaper',
    name: CHARACTERS.reaper.name,
    role: CHARACTERS.reaper.role,
    description: 'Cleaves foes with Blood Harvest and executes low-HP targets.',
    price: 30,
    initialStock: 1,
    iconId: 'reaper-blood-harvest',
    statsSummary: `${CHARACTERS.reaper.base.maxHp} HP · ${CHARACTERS.reaper.base.damage} ATK · Melee`,
  },
  {
    id: 'dragoon',
    name: CHARACTERS.dragoon.name,
    role: CHARACTERS.dragoon.role,
    description: 'Vaults into battle with Skyward Leap and pierces lines with the halberd.',
    price: 30,
    initialStock: 1,
    iconId: 'dragoon-skyward-leap',
    statsSummary: `${CHARACTERS.dragoon.base.maxHp} HP · ${CHARACTERS.dragoon.base.damage} ATK · Melee`,
  },
  {
    id: 'samurai',
    name: CHARACTERS.samurai.name,
    role: CHARACTERS.samurai.role,
    description: 'Dual-wields katanas with Triple Slash, Death Mark, and Crimson Iaido.',
    price: 30,
    initialStock: 1,
    iconId: 'samurai-triple-slash',
    statsSummary: `${CHARACTERS.samurai.base.maxHp} HP · ${CHARACTERS.samurai.base.damage} ATK · Melee`,
  },
  {
    id: 'alchemist',
    name: CHARACTERS.alchemist.name,
    role: CHARACTERS.alchemist.role,
    description: 'Hurls Miasma Pools, restorative Tonics, and Volatile Flasks from range.',
    price: 30,
    initialStock: 1,
    iconId: 'alchemist-miasma-pool',
    statsSummary: `${CHARACTERS.alchemist.base.maxHp} HP · ${CHARACTERS.alchemist.base.magicAttack} MATK · Ranged`,
  },
  {
    id: 'aegis-sage',
    name: CHARACTERS['aegis-sage'].name,
    role: 'mage',
    description: 'Shields frontline allies, binds enemies, and blocks area attacks.',
    price: 30,
    initialStock: 1,
    iconId: 'aegis-sage-aegis-ward',
    statsSummary: `${CHARACTERS['aegis-sage'].base.maxHp} HP · ${CHARACTERS['aegis-sage'].base.magicAttack} MATK · Ranged`,
  },
  {
    id: 'archer',
    name: CHARACTERS.archer.name,
    role: CHARACTERS.archer.role,
    description: 'Pins approaching enemies, pierces lined-up targets, and calls down a volley.',
    price: 30,
    initialStock: 1,
    iconId: 'archer-pinning-shot',
    statsSummary: `${CHARACTERS.archer.base.maxHp} HP · ${CHARACTERS.archer.base.damage} ATK · Ranged`,
  },
  {
    id: 'fencer',
    name: CHARACTERS.fencer.name,
    role: CHARACTERS.fencer.role,
    description: 'A rapier duelist who lunges, parries and ripostes, then exposes foes for a Thousandfold Thrust.',
    price: 30,
    initialStock: 1,
    iconId: 'fencer-piercing-lunge',
    statsSummary: `${CHARACTERS.fencer.base.maxHp} HP · ${CHARACTERS.fencer.base.damage} ATK · Melee`,
  },
  ...([
    ['druid', 'Heals allies over time and protects them with bark and a restorative garden.', 'rejuvenation'],
    ['necromancer', 'Raises skeleton warriors and blasts enemies with shadow magic.', 'raise-skeleton'],
    ['cryomancer', 'Stacks Chill with ice spells and controls space with frozen ground.', 'frost-lance'],
  ] as const).map(([id, description, icon]) => ({
    id, name: CHARACTERS[id].name, description, role: CHARACTERS[id].role, price: 30, initialStock: 1,
    iconId: id + '-' + icon,
    statsSummary: `${CHARACTERS[id].base.maxHp} HP · ${CHARACTERS[id].base.magicAttack} MATK · Ranged`,
  })),
] as const;

export const SHOP_OFFER_BY_ID: Readonly<Record<string, ShopTroopOffer>> = Object.fromEntries(
  SHOP_TROOPS.map((o) => [o.id, o]),
);

/** Remaining stock for an offer (defaults to initialStock when not yet recorded). */
export function offerStock(p: Progression, offerId: string): number {
  const offer = SHOP_OFFER_BY_ID[offerId];
  if (!offer) return 0;
  if (p.hiredTroops[offerId] > 0) return 0;
  const saved = p.shopStock[offerId];
  if (typeof saved !== 'number' || !Number.isInteger(saved) || saved < 0) return offer.initialStock;
  return Math.min(offer.initialStock, saved);
}

/** Total hired troops bought from the Shop. */
export function totalHiredTroops(p: Progression): number {
  let sum = 0;
  for (const offer of SHOP_TROOPS) {
    const count = p.hiredTroops[offer.id];
    if (typeof count === 'number' && Number.isInteger(count) && count > 0) sum += count;
  }
  return sum;
}

/** Maximum number of troops the player can hold in their total roster. */
export function troopLimit(_p: Progression): number {
  return BASE_TROOP_LIMIT;
}

/** Maximum number of troops allowed in the active party at once. */
export function activePartyLimit(_p?: Progression): number {
  return MAX_ACTIVE_PARTY;
}

/** Total current troops across base party, Emberstead building recruits, and Shop hires. */
export function currentTroopCount(p: Progression): number {
  return PARTY.length + homeRecruits(p.home) + totalHiredTroops(p);
}

export interface CurrentTroopEntry {
  id: string;
  name: string;
  role: Role | 'recruit';
  count: number;
  source: 'party' | 'home' | 'shop';
}

/** Breakdown of every troop currently in the player's roster. */
export function currentTroopRoster(p: Progression): CurrentTroopEntry[] {
  const entries: CurrentTroopEntry[] = PARTY.map((t) => ({
    id: t.id,
    name: t.name,
    role: t.role,
    count: 1,
    source: 'party',
  }));
  const recruits = homeRecruits(p.home);
  if (recruits > 0) {
    entries.push({
      id: 'home-recruits',
      name: 'Emberstead Recruits',
      role: 'recruit',
      count: recruits,
      source: 'home',
    });
  }
  for (const offer of SHOP_TROOPS) {
    const count = p.hiredTroops[offer.id] ?? 0;
    if (count > 0) {
      entries.push({
        id: offer.id,
        name: offer.name,
        role: offer.role,
        count,
        source: 'shop',
      });
    }
  }
  return entries;
}

/** Purchase one troop from the Shop, respecting stock, troop limit, and Grave Marks. */
export function buyShopTroop(
  p: Progression,
  offerId: string,
  autoAddToParty = true,
): Applied<{ offerId: string; stockLeft: number; troopCount: number }> | Rejection {
  const offer = SHOP_OFFER_BY_ID[offerId];
  if (!offer) return { ok: false, reason: 'unknown-offer' };

  const stock = offerStock(p, offerId);
  if (stock < 1) return { ok: false, reason: 'out-of-stock' };

  const count = currentTroopCount(p);
  const limit = troopLimit(p);
  if (count >= limit) return { ok: false, reason: 'troop-limit-reached' };

  if (p.marks < offer.price) return { ok: false, reason: 'insufficient-marks' };

  const nextStock = stock - 1;
  const nextCount = count + 1;
  const nextActive = autoAddToParty && p.activeParty.length < activePartyLimit(p)
    ? [...p.activeParty, offerId]
    : p.activeParty;
  return {
    ok: true,
    offerId,
    stockLeft: nextStock,
    troopCount: nextCount,
    state: {
      ...p,
      marks: p.marks - offer.price,
      shopStock: { ...p.shopStock, [offerId]: nextStock },
      hiredTroops: { ...p.hiredTroops, [offerId]: (p.hiredTroops[offerId] ?? 0) + 1 },
      activeParty: nextActive,
      formationPattern: fitFormationPattern(p.formationPattern, nextActive.length - 1),
    },
  };
}

export interface TroopDisplayInfo {
  id: string;
  name: string;
  role: Role;
  iconId: string;
  statsSummary: string;
  source: 'base' | 'shop';
}

export const ALL_TROOP_INFO: Readonly<Record<string, TroopDisplayInfo>> = {
  warden: {
    id: 'warden',
    name: CHARACTERS.warden.name,
    role: CHARACTERS.warden.role,
    iconId: 'warden-sword-swing',
    statsSummary: `${CHARACTERS.warden.base.maxHp} HP · ${CHARACTERS.warden.base.damage} ATK · Melee`,
    source: 'base',
  },
  wizard: {
    id: 'wizard',
    name: CHARACTERS.wizard.name,
    role: CHARACTERS.wizard.role,
    iconId: 'wizard-fireball',
    statsSummary: `${CHARACTERS.wizard.base.maxHp} HP · ${CHARACTERS.wizard.base.magicAttack} MATK · Mage`,
    source: 'base',
  },
  priest: {
    id: 'priest',
    name: CHARACTERS.priest.name,
    role: CHARACTERS.priest.role,
    iconId: 'priest-mend',
    statsSummary: `${CHARACTERS.priest.base.maxHp} HP · ${CHARACTERS.priest.base.magicAttack} MATK · Support`,
    source: 'base',
  },
  bard: {
    id: 'bard',
    name: CHARACTERS.bard.name,
    role: CHARACTERS.bard.role,
    iconId: 'bard-sound-wave',
    statsSummary: `${CHARACTERS.bard.base.maxHp} HP · ${CHARACTERS.bard.base.magicAttack} MATK · Song`,
    source: 'base',
  },
  merchant: {
    id: 'merchant',
    name: CHARACTERS.merchant.name,
    role: CHARACTERS.merchant.role,
    iconId: 'merchant-greed-is-good',
    statsSummary: `${CHARACTERS.merchant.base.maxHp} HP · ${CHARACTERS.merchant.base.damage} ATK · Greed`,
    source: 'base',
  },
  rogue: {
    id: 'rogue',
    name: CHARACTERS.rogue.name,
    role: CHARACTERS.rogue.role,
    iconId: 'rogue-backstab',
    statsSummary: `${CHARACTERS.rogue.base.maxHp} HP · ${CHARACTERS.rogue.base.damage} ATK · Crit`,
    source: 'base',
  },
  ...Object.fromEntries(
    SHOP_TROOPS.map((o) => [
      o.id,
      {
        id: o.id,
        name: o.name,
        role: o.role,
        iconId: o.iconId,
        statsSummary: o.statsSummary,
        source: (['bard', 'merchant', 'rogue', 'ninja', 'brawler', 'crusader', 'gunner', 'reaper', 'dragoon', 'samurai', 'alchemist'].includes(o.id)) ? ('base' as const) : ('shop' as const),
      },
    ]),
  ),
};

export function ownedTroopCounts(p: Progression): Record<string, number> {
  const counts: Record<string, number> = {
    warden: 1, wizard: 1, priest: 1, bard: 1, merchant: 1, rogue: 1,
    ninja: 1, brawler: 1, crusader: 1, gunner: 1, reaper: 1, dragoon: 1, samurai: 1, alchemist: 1,
  };
  for (const offer of SHOP_TROOPS) {
    const hired = p.hiredTroops[offer.id] ?? 0;
    if (hired > 0) counts[offer.id] = (counts[offer.id] ?? 0) + hired;
  }
  return counts;
}

export function activePartyCounts(p: Progression): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const id of p.activeParty) counts[id] = (counts[id] ?? 0) + 1;
  return counts;
}

export interface ReserveTroopEntry {
  info: TroopDisplayInfo;
  available: number;
}

export function reserveTroopRoster(p: Progression): ReserveTroopEntry[] {
  const owned = ownedTroopCounts(p);
  const active = activePartyCounts(p);
  const out: ReserveTroopEntry[] = [];
  for (const [id, total] of Object.entries(owned)) {
    const avail = total - (active[id] ?? 0);
    const info = ALL_TROOP_INFO[id];
    if (avail > 0 && info) out.push({ info, available: avail });
  }
  return out;
}

export function addTroopToParty(
  p: Progression,
  troopId: string,
): Applied<{ troopId: string; activeCount: number }> | Rejection {
  if (!ALL_TROOP_INFO[troopId]) return { ok: false, reason: 'unknown-troop' };
  const owned = ownedTroopCounts(p)[troopId] ?? 0;
  const active = activePartyCounts(p)[troopId] ?? 0;
  if (active >= owned) return { ok: false, reason: 'none-in-reserve' };
  if (p.activeParty.length >= activePartyLimit(p)) return { ok: false, reason: 'party-full' };
  const nextParty = [...p.activeParty, troopId];
  return {
    ok: true,
    troopId,
    activeCount: nextParty.length,
    state: { ...p, activeParty: nextParty, formationPattern: fitFormationPattern(p.formationPattern, nextParty.length - 1) },
  };
}

export function removeTroopFromParty(
  p: Progression,
  troopId: string,
): Applied<{ troopId: string; activeCount: number }> | Rejection {
  const idx = p.activeParty.lastIndexOf(troopId);
  if (idx === -1) return { ok: false, reason: 'not-in-party' };
  if (p.activeParty.length <= 1) return { ok: false, reason: 'minimum-one-troop' };
  const nextParty = [...p.activeParty.slice(0, idx), ...p.activeParty.slice(idx + 1)];
  const pattern = fitFormationPattern(p.formationPattern, p.activeParty.length - 1);
  if (!isSingleFile(pattern)) pattern.splice(Math.max(0, idx - 1), 1);
  return {
    ok: true,
    troopId,
    activeCount: nextParty.length,
    state: {
      ...p, activeParty: nextParty,
      formationPattern: isSingleFile(pattern) ? formationTemplate('Single File', nextParty.length - 1) : pattern,
    },
  };
}
