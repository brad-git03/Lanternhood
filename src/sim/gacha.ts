// The Lantern Rite: seeded summons for class and skin banners. Pure; the config lives in gacha.config.ts.

import {
  GACHA_BANNERS, GACHA_POOL, GACHA_RULES, GACHA_SKINS, GACHA_TIER_ORDER, GACHA_TIERS, SKIN_BANNER_REWARDS,
  SKIN_BANNER_TIERS, type ClassBanner, type GachaBanner, type GachaClassEntry, type GachaSkinEntry,
  type GachaTierId, type SkinBanner,
} from './gacha.config';
import { classBoxItemName } from './classBoxCatalog';
import { ENCHANT_STONES } from './enchanting';
import { EQUIPMENT, getEquipmentDef } from './equipment';
import { fitFormationPattern } from './formationPattern';
import monstersConfig from './monsters.config.json';
import type { Applied, Progression, Rejection } from './progression';
import { nextRandom } from './rng';
import { activePartyLimit, currentTroopCount, SHOP_OFFER_BY_ID, troopLimit } from './shop';

export * from './gacha.config';

export const tierRank = (t: GachaTierId) => GACHA_TIER_ORDER.indexOf(t);

export const GACHA_BANNER_BY_ID: Readonly<Record<string, GachaBanner>> = Object.fromEntries(
  GACHA_BANNERS.map((b) => [b.id, b]),
);
export const GACHA_CLASS_BY_ID: Readonly<Record<string, GachaClassEntry>> = Object.fromEntries(
  GACHA_POOL.map((c) => [c.id, c]),
);
export const GACHA_SKIN_BY_ID: Readonly<Record<string, GachaSkinEntry>> = Object.fromEntries(
  GACHA_SKINS.map((s) => [s.id, s]),
);

/** Skins a class can wear. */
export function skinsForClass(classId: string): GachaSkinEntry[] {
  return GACHA_SKINS.filter((s) => s.classId === classId);
}

export function gachaClassName(id: string): string {
  return SHOP_OFFER_BY_ID[id]?.name ?? id;
}

/** Monster drop names by item id. */
export const DROP_NAME: Record<string, string> = {};
const DROP_NAMES = DROP_NAME;
for (const m of Object.values(monstersConfig as Record<string, { drops?: { itemId: string; name: string }[] }>)) {
  for (const d of m.drops ?? []) DROP_NAMES[d.itemId] ??= d.name;
}
const STONE_NAMES: Record<string, string> = Object.fromEntries(ENCHANT_STONES.map((s) => [s.id, s.name]));

/** Display name of any reward. */
export function rewardName(kind: RewardKind, id: string): string {
  if (kind === 'class') return gachaClassName(id);
  if (kind === 'skin') return GACHA_SKIN_BY_ID[id]?.name ?? id;
  return classBoxItemName(id) ?? getEquipmentDef(id)?.name ?? STONE_NAMES[id] ?? DROP_NAMES[id] ?? id;
}

/** Tier label for a banner kind (class banners name souls, skin banners name rewards). */
export function tierLabel(kind: GachaBanner['kind'], tier: GachaTierId): string {
  return kind === 'skin' ? SKIN_BANNER_TIERS[tier].label : GACHA_TIERS[tier].label;
}
export function tierRate(kind: GachaBanner['kind'], tier: GachaTierId): number {
  return kind === 'skin' ? SKIN_BANNER_TIERS[tier].rate : GACHA_TIERS[tier].rate;
}

export function poolOfTier(tier: GachaTierId): GachaClassEntry[] {
  return GACHA_POOL.filter((c) => c.tier === tier);
}

export const COMMON_EQUIPMENT: readonly string[] = EQUIPMENT.filter((e) => e.rarity === 'common').map((e) => e.id);

export type RewardKind = 'class' | 'skin' | 'item';

export interface SummonResult {
  kind: RewardKind;
  /** Class id, skin id or item id. */
  id: string;
  /** How many (items only; 1 otherwise). */
  qty: number;
  tier: GachaTierId;
  /** The banner's featured class or skin. */
  featured: boolean;
  /** recruited: a new troop. unlocked: a new skin. item: added to the bag. shards: a repeat, as Soul Shards. */
  outcome: 'recruited' | 'unlocked' | 'item' | 'shards';
  shards: number;
  /** This summon was the lantern-full guarantee. */
  pity: boolean;
}

const pityKey = (b: GachaBanner) => (b.kind === 'skin' ? 'skinPity' : 'pity');

/** Summons left until the lantern guarantee on this banner's kind, counting the guaranteed one. */
export function pityRemaining(p: Progression, banner: GachaBanner = GACHA_BANNERS[0]): number {
  return Math.max(1, GACHA_RULES.pityAt - p.gacha[pityKey(banner)]);
}
export function pityCount(p: Progression, banner: GachaBanner): number {
  return p.gacha[pityKey(banner)];
}

/**
 * Whether the class can still join the roster: its one extra copy isn't hired yet and there is room.
 * Otherwise a summon of it gives Soul Shards.
 */
export function canRecruit(p: Progression, classId: string): boolean {
  if (!SHOP_OFFER_BY_ID[classId]) return false;
  if (p.rosterOwnershipV2 && p.starterHeroId === classId) return false;
  if ((p.hiredTroops[classId] ?? 0) > 0) return false;
  return currentTroopCount(p) < troopLimit(p);
}

function pickTier(roll: number, rates: Partial<Record<GachaTierId, number>>, floor: GachaTierId): GachaTierId {
  let r = roll * 100;
  for (const t of [...GACHA_TIER_ORDER].reverse()) {
    if (tierRank(t) < tierRank(floor)) continue;
    r -= rates[t] ?? 0;
    if (r < 0) return t;
  }
  // Rounding and floors: fall back to the lowest allowed tier.
  return GACHA_TIER_ORDER.find((t) => tierRank(t) >= tierRank(floor) && (rates[t] ?? 0) > 0) ?? floor;
}

/** A banner kind's odds after a floor: lower tiers' share moves to the floor tier. */
function flooredRates(kind: GachaBanner['kind'], floor: GachaTierId): Record<GachaTierId, number> {
  const out = {} as Record<GachaTierId, number>;
  let moved = 0;
  for (const t of GACHA_TIER_ORDER) {
    const rate = tierRate(kind, t);
    if (tierRank(t) < tierRank(floor)) { moved += rate; out[t] = 0; } else out[t] = rate;
  }
  out[floor] += moved;
  return out;
}

type Grant = { state: Progression; outcome: SummonResult['outcome']; shards: number };

function shardGrant(p: Progression, tier: GachaTierId): Grant {
  const shards = GACHA_TIERS[tier].shards;
  return { outcome: 'shards', shards, state: { ...p, gacha: { ...p.gacha, shards: p.gacha.shards + shards } } };
}

export function grantClass(p: Progression, classId: string, tier: GachaTierId, autoAddToParty = true): Grant {
  if (!canRecruit(p, classId)) return shardGrant(p, tier);
  const nextActive = autoAddToParty && p.activeParty.length < activePartyLimit(p)
    ? [...p.activeParty, classId]
    : p.activeParty;
  return {
    outcome: 'recruited',
    shards: 0,
    state: {
      ...p,
      shopStock: { ...p.shopStock, [classId]: 0 },
      hiredTroops: { ...p.hiredTroops, [classId]: 1 },
      activeParty: nextActive,
      formationPattern: fitFormationPattern(p.formationPattern, nextActive.length - 1),
    },
  };
}

function grantSkin(p: Progression, skinId: string, tier: GachaTierId): Grant {
  if (p.skins.owned.includes(skinId)) return shardGrant(p, tier);
  return { outcome: 'unlocked', shards: 0, state: { ...p, skins: { ...p.skins, owned: [...p.skins.owned, skinId] } } };
}

function grantItem(p: Progression, itemId: string, qty: number): Grant {
  return { outcome: 'item', shards: 0, state: { ...p, items: { ...p.items, [itemId]: (p.items[itemId] ?? 0) + qty } } };
}

type Rand = () => number;
const pick = <T>(list: readonly T[], rand: Rand): T => list[Math.floor(rand() * list.length)];
const between = ([lo, hi]: [number, number], rand: Rand) => lo + Math.floor(rand() * (hi - lo + 1));

function rollClass(banner: ClassBanner, tier: GachaTierId, rand: Rand) {
  let entry = pick(poolOfTier(tier), rand);
  let featured = false;
  const fe = GACHA_CLASS_BY_ID[banner.featured];
  if (fe && fe.tier === tier && rand() < banner.rateUp) { entry = fe; featured = true; }
  return { kind: 'class' as const, id: entry.id, qty: 1, featured: featured || entry.id === banner.featured };
}

function rollSkinBanner(banner: SkinBanner, tier: GachaTierId, rand: Rand) {
  const R = SKIN_BANNER_REWARDS;
  if (tier === 'mythic') return { kind: 'skin' as const, id: banner.featured, qty: 1, featured: true };
  if (tier === 'rare') return { kind: 'item' as const, id: banner.rareWeapon, qty: 1, featured: false };
  if (tier === 'uncommon') {
    return rand() < R.stoneShare
      ? { kind: 'item' as const, id: pick(R.stones, rand), qty: between(R.stoneQty, rand), featured: false }
      : { kind: 'item' as const, id: pick(COMMON_EQUIPMENT, rand), qty: 1, featured: false };
  }
  return { kind: 'item' as const, id: pick(R.materials, rand), qty: between(R.materialQty, rand), featured: false };
}

/**
 * Summon `count` times (1 or the multi count) from a banner. Pays the banner's cost, applies pity
 * and the multi floor, then grants each result in order, so a class or skin rolled twice in one
 * multi is granted once and gives Soul Shards the second time.
 */
export function summonClasses(
  p: Progression,
  bannerId: string,
  count: number,
  seed: number,
  autoAddToParty = true,
): Applied<{ results: SummonResult[] }> | Rejection {
  const banner = GACHA_BANNER_BY_ID[bannerId];
  if (!banner) return { ok: false, reason: 'unknown-banner' };
  if (count !== 1 && count !== GACHA_RULES.multiCount) return { ok: false, reason: 'invalid-count' };
  const price = count === 1 ? banner.cost.single : banner.cost.multi;
  if (p.marks < price) return { ok: false, reason: 'insufficient-marks' };

  const key = pityKey(banner);
  let state: Progression = { ...p, marks: p.marks - price };
  let rng = seed >>> 0;
  const rand = () => {
    const r = nextRandom(rng);
    rng = r.state;
    return r.value;
  };

  const results: SummonResult[] = [];
  let bestRank = -1;
  for (let i = 0; i < count; i++) {
    const pity = state.gacha[key] + 1 >= GACHA_RULES.pityAt;
    const lastOfMulti = count > 1 && i === count - 1;
    const floor = lastOfMulti && bestRank < tierRank(GACHA_RULES.multiFloor) ? GACHA_RULES.multiFloor : 'common';
    const tier = pity
      ? pickTier(rand(), GACHA_RULES.pityRates, 'common')
      : pickTier(rand(), flooredRates(banner.kind, floor), floor);

    const roll = banner.kind === 'skin' ? rollSkinBanner(banner, tier, rand) : rollClass(banner, tier, rand);
    const g = roll.kind === 'class' ? grantClass(state, roll.id, tier, autoAddToParty)
      : roll.kind === 'skin' ? grantSkin(state, roll.id, tier)
        : grantItem(state, roll.id, roll.qty);
    state = g.state;
    const reset = tierRank(tier) >= tierRank('rare');
    state = {
      ...state,
      gacha: { ...state.gacha, [key]: reset ? 0 : state.gacha[key] + 1, summons: state.gacha.summons + 1 },
    };
    bestRank = Math.max(bestRank, tierRank(tier));
    results.push({ ...roll, tier, outcome: g.outcome, shards: g.shards, pity });
  }
  return { ok: true, state, results };
}

/** Index of the result the rite reveals at the altar: the highest tier, first one on ties. */
export function bestResultIndex(results: readonly SummonResult[]): number {
  let best = 0;
  results.forEach((r, i) => { if (tierRank(r.tier) > tierRank(results[best].tier)) best = i; });
  return best;
}

/** Problems in gacha.config.ts, for tests. `artExists` checks a path relative to assets/. */
export function validateGachaConfig(artExists?: (path: string) => boolean): string[] {
  const problems: string[] = [];
  const sum = (rates: number[]) => rates.reduce((s, v) => s + v, 0);
  for (const kind of ['class', 'skin'] as const) {
    const total = sum(GACHA_TIER_ORDER.map((t) => tierRate(kind, t)));
    if (Math.abs(total - 100) > 1e-9) problems.push(`${kind} tier rates add up to ${total}, not 100`);
  }
  const pitySum = sum(Object.values(GACHA_RULES.pityRates).map((v) => v ?? 0));
  if (Math.abs(pitySum - 100) > 1e-9) problems.push(`pity rates add up to ${pitySum}, not 100`);
  for (const t of GACHA_TIER_ORDER) if (!poolOfTier(t).length) problems.push(`no class in tier ${t}`);
  const checkArt = (owner: string, layers: string[], idleMs: number[]) => {
    if (!layers.length) problems.push(`${owner} has no art layers`);
    if (idleMs.some((ms) => !(ms > 0))) problems.push(`${owner} has an idle frame without a duration`);
    if (artExists) for (const l of layers) if (!artExists(l)) problems.push(`${owner}: missing art ${l}`);
  };
  const seen = new Set<string>();
  for (const c of GACHA_POOL) {
    if (seen.has(c.id)) problems.push(`${c.id} is listed twice`);
    seen.add(c.id);
    if (!SHOP_OFFER_BY_ID[c.id]) problems.push(`${c.id} is not a recruitable troop (SHOP_TROOPS)`);
    checkArt(c.id, c.art.layers, c.art.idleMs);
  }
  for (const s of GACHA_SKINS) {
    if (!SHOP_OFFER_BY_ID[s.classId]) problems.push(`skin ${s.id} is for ${s.classId}, which is not a troop`);
    checkArt(`skin ${s.id}`, s.art.layers, s.art.idleMs);
  }
  const R = SKIN_BANNER_REWARDS;
  for (const id of R.materials) if (!DROP_NAMES[id]) problems.push(`material ${id} is not a monster drop`);
  for (const id of R.stones) if (!STONE_NAMES[id]) problems.push(`${id} is not an enchant stone`);
  if (!COMMON_EQUIPMENT.length) problems.push('no common equipment');
  const bannerIds = new Set<string>();
  for (const b of GACHA_BANNERS) {
    if (bannerIds.has(b.id)) problems.push(`banner ${b.id} is listed twice`);
    bannerIds.add(b.id);
    if (b.kind === 'class') {
      if (!GACHA_CLASS_BY_ID[b.featured]) problems.push(`banner ${b.id} features ${b.featured}, which is not in GACHA_POOL`);
      if (!(b.rateUp >= 0 && b.rateUp <= 1)) problems.push(`banner ${b.id} rateUp must be between 0 and 1`);
    } else {
      if (!GACHA_SKIN_BY_ID[b.featured]) problems.push(`banner ${b.id} features ${b.featured}, which is not in GACHA_SKINS`);
      if (!getEquipmentDef(b.rareWeapon)) problems.push(`banner ${b.id} rare weapon ${b.rareWeapon} is not equipment`);
    }
    if (!(b.cost.single > 0 && b.cost.multi > 0)) problems.push(`banner ${b.id} needs positive costs`);
    if (artExists && !artExists(b.background)) problems.push(`banner ${b.id}: missing background ${b.background}`);
  }
  if (!GACHA_BANNERS.length) problems.push('no banners');
  return problems;
}
