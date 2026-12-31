import { ENCHANT_STATUS } from './statusEffects';
import type { CombatStats } from './characters';
import { getEquipmentDef } from './equipment';
import type { Applied, Progression, Rejection } from './progression';
import type { EquipInstance } from './randomOptions';
import { nextRandom } from './rng';

export const ENCHANT_RARITIES = [
  { id: 'common', name: 'Common', weight: 60 },
  { id: 'uncommon', name: 'Uncommon', weight: 25 },
  { id: 'rare', name: 'Rare', weight: 10 },
  { id: 'epic', name: 'Epic', weight: 4 },
  { id: 'mythic', name: 'Mythic', weight: 1 },
] as const;

export type EnchantRarity = (typeof ENCHANT_RARITIES)[number]['id'];
type TierValues = readonly [number, number, number, number, number];
type ProcValues = readonly [number, number, number];

const BLAZING_DAMAGE: TierValues = [3, 5, 8, 11, 15];
const FROSTBITE_DAMAGE: TierValues = [2, 4, 6, 9, 12];
const DAMAGE_PCT: TierValues = [2, 3, 5, 7, 10];
const SPEED_PCT: TierValues = [4, 7, 10, 14, 19];
const CRIT_CHANCE: TierValues = [2, 3, 5, 7, 10];
const CRIT_DAMAGE: TierValues = [5, 8, 12, 17, 24];
const ARMOR_PCT: TierValues = [1, 2, 3, 4, 5];
const HP_PCT: TierValues = [2, 4, 6, 8, 10];
const RADIANCE_PCT: TierValues = [3, 5, 8, 12, 16];
const MOMENTUM_PCT: TierValues = [4, 6, 9, 13, 18];

export const ENCHANT_PROCS = {
  blazing: { name: 'Burn', chance: [18, 23, 30], ...ENCHANT_STATUS.blazing, cooldownMs: 4000 },
  frostbite: { name: 'Frost Slow', chance: [20, 26, 33], ...ENCHANT_STATUS.frostbite, cooldownMs: 4000 },
  vampiric: { name: 'Lifesteal', chance: [100, 100, 100], power: [4, 6, 9], cooldownMs: 0 },
  tempest: { name: 'Chain Lightning', chance: [14, 20, 27], power: [30, 42, 55], range: 2.5, cooldownMs: 3000 },
  executioner: { name: 'Execute', chance: [100, 100, 100], power: [12, 20, 30], thresholdPct: 30, cooldownMs: 0 },
  aegis: { name: 'Protective Shield', chance: [15, 21, 28], ...ENCHANT_STATUS.aegis, cooldownMs: 5000 },
  arcane: { name: 'Arcane Flow', chance: [10, 15, 20], power: [1000, 1000, 1000], cooldownMs: 6000 },
  radiance: { name: 'Divine Protection', chance: [100, 100, 100], ...ENCHANT_STATUS.radiance, cooldownMs: 8000 },
  rupture: { name: 'Fractured Defense', chance: [15, 20, 25], ...ENCHANT_STATUS.rupture, cooldownMs: 5000 },
  momentum: { name: 'Battle Momentum', chance: [100, 100, 100], ...ENCHANT_STATUS.momentum, stacks: 5, cooldownMs: 8000 },
} satisfies Record<AffixId, { name: string; chance: ProcValues; power: ProcValues; cooldownMs: number } & Record<string, unknown>>;

export const AFFIX_NAMES = {
  blazing: 'Blazing', frostbite: 'Frostbite', vampiric: 'Vampiric',
  tempest: 'Tempest', executioner: 'Executioner', aegis: 'Aegis',
  arcane: 'Arcane', radiance: 'Radiance', rupture: 'Rupture', momentum: 'Momentum',
} as const;

export type AffixId = keyof typeof AFFIX_NAMES;
export interface Affix { id: AffixId; rarity: EnchantRarity }
export type AffixSlot = 0 | 1;
export type AffixPair = readonly [Affix | null, Affix | null];
export const EMPTY_AFFIXES: AffixPair = [null, null];
const AFFIX_IDS = Object.keys(AFFIX_NAMES) as AffixId[];

export const ENCHANT_STONES = [
  { id: 'verdant-rune-stone', name: 'Verdant Rune Stone', zone: 'Emberstead Fields', focus: ['tempest', 'aegis', 'executioner', 'momentum'] },
  { id: 'sunscar-ember-stone', name: 'Sunscar Ember Stone', zone: 'Sunscar Steppe', focus: ['blazing', 'executioner', 'tempest', 'arcane'] },
  { id: 'mirewood-bog-stone', name: 'Mirewood Bog Stone', zone: 'Mirewood Fen', focus: ['vampiric', 'aegis', 'blazing', 'rupture'] },
  { id: 'frostveil-glacial-stone', name: 'Frostveil Glacial Stone', zone: 'Frostveil Field', focus: ['frostbite', 'aegis', 'tempest', 'radiance'] },
] as const satisfies readonly { id: string; name: string; zone: string; focus: readonly AffixId[] }[];

export const ENCHANT_CYAN_COST = 3;
export const ENCHANT_LOCK_COST = 2;

export interface EnchantDraft {
  token: string;
  weaponId: string;
  next: AffixPair;
  lock: AffixSlot | null;
}

export function enchantRarityIndex(rarity: EnchantRarity): number {
  return ENCHANT_RARITIES.findIndex((tier) => tier.id === rarity);
}

export function rollEnchantRarity(value: number): EnchantRarity {
  let cumulative = 0;
  for (const tier of ENCHANT_RARITIES) {
    cumulative += tier.weight;
    if (value < cumulative / 100) return tier.id;
  }
  return 'mythic';
}

export function affixBonuses(affix: Affix) {
  const tier = enchantRarityIndex(affix.rarity);
  switch (affix.id) {
    case 'blazing': return { damagePct: BLAZING_DAMAGE[tier] };
    case 'frostbite': return { damagePct: FROSTBITE_DAMAGE[tier] };
    case 'rupture':
    case 'vampiric': return { damagePct: DAMAGE_PCT[tier] };
    case 'tempest': return { speedPct: SPEED_PCT[tier] };
    case 'executioner': return { critChancePct: CRIT_CHANCE[tier], critDamagePct: CRIT_DAMAGE[tier] };
    case 'aegis': return { armorPct: ARMOR_PCT[tier], maxHpPct: HP_PCT[tier] };
    case 'arcane': return { activeDamagePct: BLAZING_DAMAGE[tier] };
    case 'radiance': return { supportPct: RADIANCE_PCT[tier] };
    case 'momentum': return { basicDamagePct: MOMENTUM_PCT[tier] };
  }
}

export function affixProc(affix: Affix) {
  const tier = enchantRarityIndex(affix.rarity) - 2;
  if (tier < 0) return null;
  const definition = ENCHANT_PROCS[affix.id];
  return { name: definition.name, chance: definition.chance[tier], power: definition.power[tier], cooldownMs: definition.cooldownMs };
}

export function applyEnchantStats(stats: CombatStats, slots: AffixPair): CombatStats {
  const next = { ...stats, weaponAffixes: slots };
  for (const affix of slots) {
    if (!affix) continue;
    const b = affixBonuses(affix);
    next.attackSpeedPct += b.speedPct ?? 0;
    next.castSpeedPct += b.speedPct ?? 0;
    next.critChancePct += b.critChancePct ?? 0;
    next.critDamagePct += b.critDamagePct ?? 0;
    if (b.maxHpPct) next.maxHp *= 1 + b.maxHpPct / 100;
    if (b.armorPct) next.def = (next.def ?? 0) * (1 + b.armorPct / 100);
  }
  return next;
}

function ownsWeapon(
  items: Readonly<Record<string, number>>,
  weaponId: string,
  equipInstances?: Readonly<Record<string, EquipInstance>>,
): boolean {
  if ((items[weaponId] ?? 0) > 0) return true;
  if (!equipInstances) return false;
  return Object.values(equipInstances).some((inst) => inst.itemId === weaponId);
}

export function canEnchant(
  p: Progression, weaponId: string, stoneId: string, lock: AffixSlot | null,
): string | null {
  if (p.enchantDraft) return 'pending-roll';
  if (getEquipmentDef(weaponId)?.kind !== 'weapon' || !ownsWeapon(p.items, weaponId, p.equipInstances)) return 'weapon-required';
  if (lock !== null && ((lock !== 0 && lock !== 1) || !p.weaponEnchants[weaponId]?.[lock])) return 'invalid-lock';
  if (p.materials.cyanCrystal < ENCHANT_CYAN_COST) return 'missing-cyan';
  if (lock !== null && p.materials.purpleCrystal < ENCHANT_LOCK_COST) return 'missing-purple';
  if (!ENCHANT_STONES.some((stone) => stone.id === stoneId) || !(p.items[stoneId] > 0)) return 'missing-stone';
  return null;
}

/** Charge once and persist the offer with the current weapon untouched. */
export function rollWeaponEnchant(
  p: Progression, weaponId: string, stoneId: string, lock: AffixSlot | null, seed: number, token: string,
): Applied<{ draft: EnchantDraft }> | Rejection {
  const reason = canEnchant(p, weaponId, stoneId, lock);
  if (reason) return { ok: false, reason };
  const stone = ENCHANT_STONES.find((entry) => entry.id === stoneId)!;
  const next: [Affix | null, Affix | null] = [null, null];
  if (lock !== null) next[lock] = p.weaponEnchants[weaponId][lock];
  let pool: readonly AffixId[] = stone.focus;
  for (const slot of [0, 1] as const) {
    if (slot === lock) continue;
    const choices = pool.filter((id) => id !== next[slot === 0 ? 1 : 0]?.id);
    const family = nextRandom(seed);
    const tier = nextRandom(family.state);
    seed = tier.state;
    next[slot] = { id: choices[Math.floor(family.value * choices.length)], rarity: rollEnchantRarity(tier.value) };
    pool = AFFIX_IDS;
  }
  const draft: EnchantDraft = { token, weaponId, next, lock };
  const items = { ...p.items, [stoneId]: p.items[stoneId] - 1 };
  if (!items[stoneId]) delete items[stoneId];
  return {
    ok: true, draft,
    state: {
      ...p, items, enchantDraft: draft,
      materials: {
        cyanCrystal: p.materials.cyanCrystal - ENCHANT_CYAN_COST,
        purpleCrystal: p.materials.purpleCrystal - (lock === null ? 0 : ENCHANT_LOCK_COST),
      },
    },
  };
}

export function resolveWeaponEnchant(
  p: Progression, token: string, choice: 'keep' | 'equip',
): Applied | Rejection {
  const draft = p.enchantDraft;
  if (!draft || draft.token !== token) return { ok: false, reason: 'stale-roll' };
  if (choice === 'keep') return { ok: true, state: { ...p, enchantDraft: null } };
  if (!(p.items[draft.weaponId] > 0)) return { ok: false, reason: 'weapon-required' };
  return {
    ok: true,
    state: {
      ...p, enchantDraft: null,
      weaponEnchants: { ...p.weaponEnchants, [draft.weaponId]: draft.next },
    },
  };
}

function readAffix(value: unknown): Affix | null {
  if (!value || typeof value !== 'object') return null;
  const { id, rarity } = value as Partial<Affix>;
  if (!id || !AFFIX_IDS.includes(id) || !rarity || enchantRarityIndex(rarity) < 0) return null;
  return { id, rarity };
}

function readPair(value: unknown): AffixPair {
  if (!Array.isArray(value)) return EMPTY_AFFIXES;
  const first = readAffix(value[0]);
  const second = readAffix(value[1]);
  return [first, first && first.id === second?.id ? null : second];
}

export function normalizeWeaponEnchants(
  raw: unknown,
  items: Record<string, number>,
  equipInstances?: Readonly<Record<string, EquipInstance>>,
): Record<string, AffixPair> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, AffixPair> = {};
  for (const [id, value] of Object.entries(raw)) {
    if (getEquipmentDef(id)?.kind !== 'weapon' || !ownsWeapon(items, id, equipInstances)) continue;
    const pair = readPair(value);
    if (pair[0] || pair[1]) result[id] = pair;
  }
  return result;
}

export function normalizeEnchantDraft(
  raw: unknown,
  items: Record<string, number>,
  equipInstances?: Readonly<Record<string, EquipInstance>>,
): EnchantDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const { token, weaponId, next: rawNext, lock } = raw as Partial<EnchantDraft>;
  if (typeof token !== 'string' || !token || typeof weaponId !== 'string' ||
      getEquipmentDef(weaponId)?.kind !== 'weapon' || !ownsWeapon(items, weaponId, equipInstances) ||
      (lock !== null && lock !== 0 && lock !== 1)) return null;
  const next = readPair(rawNext);
  return next[0] && next[1] ? { token, weaponId, next, lock } : null;
}
