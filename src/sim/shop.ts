// Troop Shop catalog, Rank-gated hero unlocks, limited stock, troop capacity limit,
// and pure purchase & party operations.

import { partySlotsForRank } from './adventurerRank';
import { isExclusiveClass } from './classBoxCatalog';
import { CHARACTERS, type Role } from './characters';
import { getDevConfig, type DevConfig } from './devConfig';
import { fitFormationPattern, formationTemplate, isSingleFile } from './formationPattern';
import { homeRecruits } from './home';
import type { Applied, Progression, Rejection } from './progression';
import { PARTY } from './troops';

export const BASE_TROOP_LIMIT = 24;
export const MAX_ACTIVE_PARTY = 5;

export type HeroShopTier = 'starter' | 'common' | 'uncommon' | 'rare1' | 'rare2' | 'mythic1' | 'mythic2';

export interface ShopTroopOffer {
  id: string;
  name: string;
  role: Role;
  description: string;
  price: number;
  initialStock: number;
  iconId: string;
  statsSummary: string;
  /** Minimum Adventurer Rank required to purchase this class in the Shop. */
  unlockRank: number;
  /** Progression bracket for display and pricing. */
  tier: HeroShopTier;
}

/** Legacy 14 base classes owned by pre-v2 saves and non-onboarded sandbox states. */
export const LEGACY_BASE_TROOP_IDS: readonly string[] = [
  'warden', 'wizard', 'priest', 'bard', 'merchant', 'rogue',
  'ninja', 'brawler', 'crusader', 'gunner', 'reaper', 'dragoon', 'samurai', 'alchemist',
];

/**
 * All 20 recruitable hero classes across 6 Adventurer Rank brackets:
 * - Rank 3: Remaining Starters (35) & Commons (50)
 * - Rank 5: Uncommons (100)
 * - Rank 10: Rare I (250)
 * - Rank 15: Rare II / Specialists (450)
 * - Rank 20: Mythic I — Reaper (900)
 * - Rank 25: Mythic II / Prestige — Samurai (1,200)
 */
export const SHOP_TROOPS: readonly ShopTroopOffer[] = [
  // ---- Rank 3: Remaining Starters (35 Marks)
  {
    id: 'warden',
    name: CHARACTERS.warden.name,
    role: CHARACTERS.warden.role,
    description: 'Stalwart frontline lantern bearer who cleaves groups and guards against heavy blows.',
    price: 35,
    initialStock: 1,
    iconId: 'warden-sword-swing',
    statsSummary: `${CHARACTERS.warden.base.maxHp} HP · ${CHARACTERS.warden.base.damage} ATK · Melee`,
    unlockRank: 3,
    tier: 'starter',
  },
  {
    id: 'wizard',
    name: CHARACTERS.wizard.name,
    role: CHARACTERS.wizard.role,
    description: 'Elemental arcanist who rains storms on clusters and hurls searing firebolts.',
    price: 35,
    initialStock: 1,
    iconId: 'wizard-fireball',
    statsSummary: `${CHARACTERS.wizard.base.maxHp} HP · ${CHARACTERS.wizard.base.magicAttack} MATK · Mage`,
    unlockRank: 3,
    tier: 'starter',
  },
  {
    id: 'priest',
    name: CHARACTERS.priest.name,
    role: CHARACTERS.priest.role,
    description: 'Devoted healer who mends wounded allies, shields heavy hits, and smites undead.',
    price: 35,
    initialStock: 1,
    iconId: 'priest-mend',
    statsSummary: `${CHARACTERS.priest.base.maxHp} HP · ${CHARACTERS.priest.base.magicAttack} MATK · Support`,
    unlockRank: 3,
    tier: 'starter',
  },
  {
    id: 'rogue',
    name: CHARACTERS.rogue.name,
    role: CHARACTERS.rogue.role,
    description: 'Blinks behind weak targets for high-crit Backstabs and Twin Strikes.',
    price: 35,
    initialStock: 1,
    iconId: 'rogue-backstab',
    statsSummary: `${CHARACTERS.rogue.base.maxHp} HP · ${CHARACTERS.rogue.base.damage} ATK · Crit`,
    unlockRank: 3,
    tier: 'starter',
  },

  // ---- Rank 3: Common Tier (50 Marks)
  {
    id: 'archer',
    name: CHARACTERS.archer.name,
    role: CHARACTERS.archer.role,
    description: 'Tethers marked targets, pierces lined-up ranks, and rains down arrowstorms.',
    price: 50,
    initialStock: 1,
    iconId: 'archer-predators-tether',
    statsSummary: `${CHARACTERS.archer.base.maxHp} HP · ${CHARACTERS.archer.base.damage} ATK · Ranged`,
    unlockRank: 3,
    tier: 'common',
  },
  {
    id: 'bard',
    name: CHARACTERS.bard.name,
    role: CHARACTERS.bard.role,
    description: 'Inspires allies with Battle Song and weakens foes with Discord.',
    price: 50,
    initialStock: 1,
    iconId: 'bard-sound-wave',
    statsSummary: `${CHARACTERS.bard.base.maxHp} HP · ${CHARACTERS.bard.base.magicAttack} MATK · Song`,
    unlockRank: 3,
    tier: 'common',
  },
  {
    id: 'brawler',
    name: CHARACTERS.brawler.name,
    role: CHARACTERS.brawler.role,
    description: 'Unleashes rapid flurries, interrupts with Spinning Kick, and counters.',
    price: 50,
    initialStock: 1,
    iconId: 'brawler-flurry-of-blows',
    statsSummary: `${CHARACTERS.brawler.base.maxHp} HP · ${CHARACTERS.brawler.base.damage} ATK · Melee`,
    unlockRank: 3,
    tier: 'common',
  },

  // ---- Rank 5: Uncommon Tier (100 Marks)
  {
    id: 'crusader',
    name: CHARACTERS.crusader.name,
    role: CHARACTERS.crusader.role,
    description: 'Taunts foes with Enrage Call, smites undead, and raises a holy ward.',
    price: 100,
    initialStock: 1,
    iconId: 'crusader-judgement-smite',
    statsSummary: `${CHARACTERS.crusader.base.maxHp} HP · ${CHARACTERS.crusader.base.damage} ATK · Tank`,
    unlockRank: 5,
    tier: 'uncommon',
  },
  {
    id: 'ninja',
    name: CHARACTERS.ninja.name,
    role: CHARACTERS.ninja.role,
    description: 'Throws shuriken fans, inflicts Shadow Star bleed, and retreats in smoke.',
    price: 100,
    initialStock: 1,
    iconId: 'ninja-shuriken-fan',
    statsSummary: `${CHARACTERS.ninja.base.maxHp} HP · ${CHARACTERS.ninja.base.damage} ATK · Ranged`,
    unlockRank: 5,
    tier: 'uncommon',
  },
  {
    id: 'gunner',
    name: CHARACTERS.gunner.name,
    role: CHARACTERS.gunner.role,
    description: 'Fires armor-piercing rounds and close-range buckshot blasts.',
    price: 100,
    initialStock: 1,
    iconId: 'gunner-armor-piercing-round',
    statsSummary: `${CHARACTERS.gunner.base.maxHp} HP · ${CHARACTERS.gunner.base.damage} ATK · Ranged`,
    unlockRank: 5,
    tier: 'uncommon',
  },
  {
    id: 'merchant',
    name: CHARACTERS.merchant.name,
    role: CHARACTERS.merchant.role,
    description: 'Marks weak points, stuns foes with Coin Burst, and boosts Grave Marks.',
    price: 100,
    initialStock: 1,
    iconId: 'merchant-greed-is-good',
    statsSummary: `${CHARACTERS.merchant.base.maxHp} HP · ${CHARACTERS.merchant.base.damage} ATK · Greed`,
    unlockRank: 5,
    tier: 'uncommon',
  },

  // ---- Rank 10: Rare I Tier (250 Marks)
  {
    id: 'alchemist',
    name: CHARACTERS.alchemist.name,
    role: CHARACTERS.alchemist.role,
    description: 'Hurls Miasma Pools, restorative Tonics, and Volatile Flasks from range.',
    price: 250,
    initialStock: 1,
    iconId: 'alchemist-miasma-pool',
    statsSummary: `${CHARACTERS.alchemist.base.maxHp} HP · ${CHARACTERS.alchemist.base.magicAttack} MATK · Ranged`,
    unlockRank: 10,
    tier: 'rare1',
  },
  {
    id: 'aegis-sage',
    name: CHARACTERS['aegis-sage'].name,
    role: 'mage',
    description: 'Shields frontline allies, binds enemies, and blocks area attacks.',
    price: 250,
    initialStock: 1,
    iconId: 'aegis-sage-aegis-ward',
    statsSummary: `${CHARACTERS['aegis-sage'].base.maxHp} HP · ${CHARACTERS['aegis-sage'].base.magicAttack} MATK · Ranged`,
    unlockRank: 10,
    tier: 'rare1',
  },
  {
    id: 'fencer',
    name: CHARACTERS.fencer.name,
    role: CHARACTERS.fencer.role,
    description: 'A rapier duelist who lunges, parries and ripostes, then exposes foes for a Thousandfold Thrust.',
    price: 250,
    initialStock: 1,
    iconId: 'fencer-piercing-lunge',
    statsSummary: `${CHARACTERS.fencer.base.maxHp} HP · ${CHARACTERS.fencer.base.damage} ATK · Melee`,
    unlockRank: 10,
    tier: 'rare1',
  },
  {
    id: 'druid',
    name: CHARACTERS.druid.name,
    role: CHARACTERS.druid.role,
    description: 'Heals allies over time and protects them with bark and a restorative garden.',
    price: 250,
    initialStock: 1,
    iconId: 'druid-rejuvenation',
    statsSummary: `${CHARACTERS.druid.base.maxHp} HP · ${CHARACTERS.druid.base.magicAttack} MATK · Ranged`,
    unlockRank: 10,
    tier: 'rare1',
  },

  // ---- Rank 15: Rare II / Specialists (450 Marks)
  {
    id: 'dragoon',
    name: CHARACTERS.dragoon.name,
    role: CHARACTERS.dragoon.role,
    description: 'Vaults into battle with Skyward Leap and pierces lines with the halberd.',
    price: 450,
    initialStock: 1,
    iconId: 'dragoon-skyward-leap',
    statsSummary: `${CHARACTERS.dragoon.base.maxHp} HP · ${CHARACTERS.dragoon.base.damage} ATK · Melee`,
    unlockRank: 15,
    tier: 'rare2',
  },
  {
    id: 'cryomancer',
    name: CHARACTERS.cryomancer.name,
    role: CHARACTERS.cryomancer.role,
    description: 'Stacks Chill with ice spells and controls space with frozen ground.',
    price: 450,
    initialStock: 1,
    iconId: 'cryomancer-frost-lance',
    statsSummary: `${CHARACTERS.cryomancer.base.maxHp} HP · ${CHARACTERS.cryomancer.base.magicAttack} MATK · Ranged`,
    unlockRank: 15,
    tier: 'rare2',
  },
  {
    id: 'necromancer',
    name: CHARACTERS.necromancer.name,
    role: CHARACTERS.necromancer.role,
    description: 'Raises skeleton warriors and blasts enemies with shadow magic.',
    price: 450,
    initialStock: 1,
    iconId: 'necromancer-raise-skeleton',
    statsSummary: `${CHARACTERS.necromancer.base.maxHp} HP · ${CHARACTERS.necromancer.base.magicAttack} MATK · Ranged`,
    unlockRank: 15,
    tier: 'rare2',
  },

  // ---- Rank 20: Mythic I (900 Marks)
  {
    id: 'reaper',
    name: CHARACTERS.reaper.name,
    role: CHARACTERS.reaper.role,
    description: 'Cleaves foes with Blood Harvest and executes low-HP targets.',
    price: 900,
    initialStock: 1,
    iconId: 'reaper-blood-harvest',
    statsSummary: `${CHARACTERS.reaper.base.maxHp} HP · ${CHARACTERS.reaper.base.damage} ATK · Melee`,
    unlockRank: 20,
    tier: 'mythic1',
  },

  // ---- Rank 25: Mythic II / Prestige (1,200 Marks)
  {
    id: 'samurai',
    name: CHARACTERS.samurai.name,
    role: CHARACTERS.samurai.role,
    description: 'Dual-wields katanas with Triple Slash, Death Mark, and Crimson Iaido.',
    price: 1200,
    initialStock: 1,
    iconId: 'samurai-triple-slash',
    statsSummary: `${CHARACTERS.samurai.base.maxHp} HP · ${CHARACTERS.samurai.base.damage} ATK · Melee`,
    unlockRank: 25,
    tier: 'mythic2',
  },
] as const;

export const SHOP_OFFER_BY_ID: Readonly<Record<string, ShopTroopOffer>> = Object.fromEntries(
  SHOP_TROOPS.map((o) => [o.id, o]),
);

/** Legacy starter-clone IDs preserved only for normalizing older saves. */
const LEGACY_CLONE_INFO: Readonly<Record<string, TroopDisplayInfo>> = {
  vanguard: {
    id: 'vanguard',
    name: 'Iron Vanguard',
    role: 'melee',
    iconId: 'warden-sword-swing',
    statsSummary: '42 HP · 8 ATK · Melee',
    source: 'shop',
  },
  pyromancer: {
    id: 'pyromancer',
    name: 'Ash Pyromancer',
    role: 'mage',
    iconId: 'wizard-fireball',
    statsSummary: '26 HP · 9 MATK · Mage',
    source: 'shop',
  },
  cleric: {
    id: 'cleric',
    name: 'Lantern Cleric',
    role: 'mage',
    iconId: 'priest-mend',
    statsSummary: '30 HP · 7 MATK · Support',
    source: 'shop',
  },
};

/** Whether a Shop hero offer is unlocked at the player's current Adventurer Rank. */
export function isShopHeroUnlocked(
  p: Progression,
  offerId: string,
  devConfig: DevConfig = getDevConfig(),
): boolean {
  const offer = SHOP_OFFER_BY_ID[offerId];
  if (!offer) return false;
  if (!devConfig.featureGatingEnabled || devConfig.bypassRankHeroGates) return true;
  if (!p.onboarded && !p.rosterOwnershipV2) return true;
  return p.adventurerRank >= offer.unlockRank;
}

/** Minimum Adventurer Rank required to buy a Shop hero offer. */
export function shopHeroUnlockRank(offerId: string): number {
  return SHOP_OFFER_BY_ID[offerId]?.unlockRank ?? 1;
}

/** Remaining stock for an offer (0 if already owned as starter or already hired). */
export function offerStock(p: Progression, offerId: string): number {
  const offer = SHOP_OFFER_BY_ID[offerId];
  if (!offer) return 0;
  if (p.rosterOwnershipV2 && p.starterHeroId === offerId) return 0;
  if ((p.hiredTroops[offerId] ?? 0) > 0) return 0;
  const saved = p.shopStock[offerId];
  if (typeof saved !== 'number' || !Number.isInteger(saved) || saved < 0) return offer.initialStock;
  return Math.min(offer.initialStock, saved);
}

/** Total hired troops bought from the Shop or summoned. */
export function totalHiredTroops(p: Progression): number {
  let sum = 0;
  for (const [id, count] of Object.entries(p.hiredTroops)) {
    if (!SHOP_OFFER_BY_ID[id] && !LEGACY_CLONE_INFO[id]) continue;
    if (typeof count === 'number' && Number.isInteger(count) && count > 0) sum += count;
  }
  return sum;
}

/** Maximum number of troops the player can hold in their total roster. */
export function troopLimit(_p: Progression): number {
  return BASE_TROOP_LIMIT;
}

/**
 * Maximum number of troops allowed in the active party at once.
 * For onboarded / v2 players, scales with Adventurer Rank:
 * Rank 1 → 1, Rank 5 → 2, Rank 10 → 3, Rank 15 → 4, Rank 20 → 5.
 * Bypassed when Dev Control Panel disables feature gating or enables bypassRankHeroGates.
 */
export function activePartyLimit(
  p?: Progression,
  devConfig: DevConfig = getDevConfig(),
): number {
  if (!p) return MAX_ACTIVE_PARTY;
  if (!devConfig.featureGatingEnabled || devConfig.bypassRankHeroGates) return MAX_ACTIVE_PARTY;
  if (!p.onboarded && !p.rosterOwnershipV2) return MAX_ACTIVE_PARTY;
  return Math.min(MAX_ACTIVE_PARTY, partySlotsForRank(p.adventurerRank));
}

/** Total current troops across base/starter ownership, Emberstead building recruits, and Shop/Summon hires. */
export function currentTroopCount(p: Progression): number {
  if (p.rosterOwnershipV2) {
    const starter = p.starterHeroId ? 1 : 0;
    return starter + homeRecruits(p.home) + totalHiredTroops(p);
  }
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
  const entries: CurrentTroopEntry[] = p.rosterOwnershipV2
    ? (p.starterHeroId && ALL_TROOP_INFO[p.starterHeroId]
        ? [{
            id: p.starterHeroId,
            name: ALL_TROOP_INFO[p.starterHeroId].name,
            role: ALL_TROOP_INFO[p.starterHeroId].role,
            count: 1,
            source: 'party',
          }]
        : [])
    : PARTY.map((t) => ({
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
  for (const legacy of Object.values(LEGACY_CLONE_INFO)) {
    const count = p.hiredTroops[legacy.id] ?? 0;
    if (count > 0) {
      entries.push({
        id: legacy.id,
        name: legacy.name,
        role: legacy.role,
        count,
        source: 'shop',
      });
    }
  }
  return entries;
}

export function isShopClassListed(id: string, config = getDevConfig()): boolean {
  return config.exclusiveClassShopOpen || !isExclusiveClass(id);
}

/** Purchase one troop from the Shop, respecting Rank gate, stock, troop limit, and Grave Marks. */
export function buyShopTroop(
  p: Progression,
  offerId: string,
  autoAddToParty = true,
  devConfig: DevConfig = getDevConfig(),
): Applied<{ offerId: string; stockLeft: number; troopCount: number }> | Rejection {
  const offer = SHOP_OFFER_BY_ID[offerId];
  if (!offer || !isShopClassListed(offerId, devConfig)) return { ok: false, reason: 'unknown-offer' };

  if (!isShopHeroUnlocked(p, offerId, devConfig)) {
    return { ok: false, reason: 'rank-locked' };
  }

  const stock = offerStock(p, offerId);
  if (stock < 1) return { ok: false, reason: 'out-of-stock' };

  const count = currentTroopCount(p);
  const limit = troopLimit(p);
  if (count >= limit) return { ok: false, reason: 'troop-limit-reached' };

  if (p.marks < offer.price) return { ok: false, reason: 'insufficient-marks' };

  const nextStock = stock - 1;
  const nextCount = count + 1;
  const partyCap = activePartyLimit(p, devConfig);
  const nextActive = autoAddToParty && p.activeParty.length < partyCap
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

/** Grant every unowned hero class from SHOP_TROOPS into the player's roster (local dev Admin Mode). */
export function unlockAllCharacters(
  p: Progression,
): Applied<{ unlockedIds: string[]; troopCount: number }> | Rejection {
  const owned = ownedTroopCounts(p);
  const hiredTroops = { ...p.hiredTroops };
  const shopStock = { ...p.shopStock };
  const unlockedIds: string[] = [];

  for (const offer of SHOP_TROOPS) {
    if ((owned[offer.id] ?? 0) > 0) continue;
    hiredTroops[offer.id] = 1;
    shopStock[offer.id] = 0;
    unlockedIds.push(offer.id);
  }

  if (unlockedIds.length === 0) {
    return { ok: false, reason: 'All characters are already unlocked.' };
  }

  const nextState: Progression = {
    ...p,
    hiredTroops,
    shopStock,
  };
  return {
    ok: true,
    unlockedIds,
    troopCount: currentTroopCount(nextState),
    state: nextState,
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
  ...LEGACY_CLONE_INFO,
  ...Object.fromEntries(
    SHOP_TROOPS.map((o) => [
      o.id,
      {
        id: o.id,
        name: o.name,
        role: o.role,
        iconId: o.iconId,
        statsSummary: o.statsSummary,
        source: LEGACY_BASE_TROOP_IDS.includes(o.id) ? ('base' as const) : ('shop' as const),
      },
    ]),
  ),
};

export function ownedTroopCounts(p: Progression): Record<string, number> {
  const counts: Record<string, number> = {};
  if (p.rosterOwnershipV2) {
    if (p.starterHeroId) counts[p.starterHeroId] = 1;
  } else {
    for (const id of LEGACY_BASE_TROOP_IDS) counts[id] = 1;
  }
  for (const [id, hired] of Object.entries(p.hiredTroops)) {
    if (!ALL_TROOP_INFO[id]) continue;
    if (typeof hired === 'number' && Number.isInteger(hired) && hired > 0) {
      counts[id] = (counts[id] ?? 0) + hired;
    }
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
  devConfig: DevConfig = getDevConfig(),
): Applied<{ troopId: string; activeCount: number }> | Rejection {
  if (!ALL_TROOP_INFO[troopId]) return { ok: false, reason: 'unknown-troop' };
  const owned = ownedTroopCounts(p)[troopId] ?? 0;
  const active = activePartyCounts(p)[troopId] ?? 0;
  if (active >= owned) return { ok: false, reason: 'none-in-reserve' };
  if (p.activeParty.length >= activePartyLimit(p, devConfig)) return { ok: false, reason: 'party-full' };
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
