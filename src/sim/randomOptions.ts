// Equipment random options: slot-specific stat pools, rarity-scaled ranges,
// tier-weighted rolling (green / blue / gold / red), and gear instance helpers.
// Pure simulation module (no Phaser).
import { EQUIPMENT_BY_ID, migrateLegacyWeaponId, type EquipRarity, type EquipmentDef } from './equipment';
import { nextRandom } from './rng';

export const EQUIP_INSTANCE_PREFIX = 'inst:';

export const RANDOM_OPTION_TIERS = ['green', 'blue', 'gold', 'red'] as const;
export type RandomOptionTier = (typeof RANDOM_OPTION_TIERS)[number];

export const RANDOM_OPTION_TIER_LABELS: Record<RandomOptionTier, string> = {
  green: 'Low',
  blue: 'Good',
  gold: 'Almost Max',
  red: 'Max',
};

export const RANDOM_OPTION_STAT_KEYS = [
  'damage',
  'magicAttack',
  'maxHp',
  'maxHpPct',
  'armorFlat',
  'mdef',
  'critChancePct',
  'critDamagePct',
  'attackSpeedPct',
  'castSpeedPct',
  'moveSpeed',
  'flee',
  'hit',
  'range',
  'maxMp',
  'rangedDamagePct',
  'skillDamagePct',
  'reflectDamagePct',
  'str',
  'agi',
  'vit',
  'dex',
  'int',
  'luk',
] as const;

export type RandomOptionStatKey = (typeof RANDOM_OPTION_STAT_KEYS)[number];

export const RANDOM_OPTION_STAT_META: Record<
  RandomOptionStatKey,
  { short: string; name: string; suffix?: string; min: number; max: number; step: number }
> = {
  damage: { short: 'ATK', name: 'Attack', min: 1, max: 6, step: 1 },
  magicAttack: { short: 'MATK', name: 'Magic Attack', min: 1, max: 6, step: 1 },
  maxHp: { short: 'HP', name: 'Max HP', min: 4, max: 20, step: 1 },
  maxHpPct: { short: 'Max HP', name: 'Max HP', suffix: '%', min: 2, max: 10, step: 1 },
  armorFlat: { short: 'DEF', name: 'Defense', min: 1, max: 5, step: 1 },
  mdef: { short: 'MDEF', name: 'Magic Defense', min: 1, max: 5, step: 1 },
  critChancePct: { short: 'Crit Rate', name: 'Crit Chance', suffix: '%', min: 1, max: 6, step: 1 },
  critDamagePct: { short: 'Crit DMG', name: 'Crit Damage', suffix: '%', min: 4, max: 20, step: 1 },
  attackSpeedPct: { short: 'ASPD', name: 'Attack Speed', suffix: '%', min: 2, max: 10, step: 1 },
  castSpeedPct: { short: 'CSPD', name: 'Cast Speed', suffix: '%', min: 2, max: 10, step: 1 },
  moveSpeed: { short: 'Move SPD', name: 'Move Speed', min: 0.05, max: 0.25, step: 0.05 },
  flee: { short: 'Flee', name: 'Flee', min: 1, max: 6, step: 1 },
  hit: { short: 'Hit', name: 'Hit', min: 1, max: 6, step: 1 },
  range: { short: 'Range', name: 'Range', min: 0.05, max: 0.25, step: 0.05 },
  maxMp: { short: 'Max MP', name: 'Max MP', min: 4, max: 16, step: 1 },
  rangedDamagePct: { short: 'Ranged DMG', name: 'Ranged Damage', suffix: '%', min: 3, max: 12, step: 1 },
  skillDamagePct: { short: 'Skill DMG', name: 'Skill Damage', suffix: '%', min: 3, max: 12, step: 1 },
  reflectDamagePct: { short: 'Reflect DMG', name: 'Reflect Damage', suffix: '%', min: 3, max: 15, step: 1 },
  str: { short: 'STR', name: 'Strength', min: 1, max: 4, step: 1 },
  agi: { short: 'AGI', name: 'Agility', min: 1, max: 4, step: 1 },
  vit: { short: 'VIT', name: 'Vitality', min: 1, max: 4, step: 1 },
  dex: { short: 'DEX', name: 'Dexterity', min: 1, max: 4, step: 1 },
  int: { short: 'INT', name: 'Intelligence', min: 1, max: 4, step: 1 },
  luk: { short: 'LUK', name: 'Luck', min: 1, max: 4, step: 1 },
};

export const REFLECT_DAMAGE_CAP_PCT = 50;

export interface RandomOption {
  stat: RandomOptionStatKey;
  value: number;
  tier: RandomOptionTier;
}

export interface EquipInstance {
  id: string;
  itemId: string;
  options: readonly RandomOption[];
}

export type OptionPoolKind =
  | 'weapon-melee'
  | 'weapon-ranged'
  | 'weapon-magic'
  | 'helm'
  | 'armor'
  | 'boots'
  | 'accessory';

export const OPTION_POOLS: Record<OptionPoolKind, readonly RandomOptionStatKey[]> = {
  'weapon-melee': ['damage', 'critDamagePct', 'critChancePct', 'attackSpeedPct', 'hit'],
  'weapon-ranged': ['damage', 'rangedDamagePct', 'critDamagePct', 'attackSpeedPct', 'range'],
  'weapon-magic': ['magicAttack', 'skillDamagePct', 'castSpeedPct', 'critDamagePct', 'maxMp'],
  helm: ['armorFlat', 'mdef', 'maxHp', 'hit', 'critChancePct'],
  armor: ['armorFlat', 'mdef', 'maxHp', 'maxHpPct', 'reflectDamagePct'],
  boots: ['moveSpeed', 'flee', 'armorFlat', 'attackSpeedPct'],
  accessory: ['skillDamagePct', 'critChancePct', 'critDamagePct', 'damage', 'magicAttack', 'maxHpPct'],
};

export interface RarityRollProfile {
  /** Chance (0..1) that a dropped/crafted item rolls 1–3 random options instead of 0. */
  rollChance: number;
  /** Relative weights for rolling [1, 2, 3] options once an item qualifies. */
  lineWeights: readonly [number, number, number];
  /** Multiplier applied to base [min, max] stat ranges. */
  valueScale: number;
}

export const RARITY_ROLL_PROFILES: Record<EquipRarity, RarityRollProfile> = {
  common: { rollChance: 0.4, lineWeights: [70, 24, 6], valueScale: 1.0 },
  rare: { rollChance: 0.6, lineWeights: [45, 40, 15], valueScale: 1.25 },
  legendary: { rollChance: 0.8, lineWeights: [20, 45, 35], valueScale: 1.5 },
  mythic: { rollChance: 0.9, lineWeights: [10, 35, 55], valueScale: 1.8 },
};

/** Weighted quality curve: Green ~45%, Blue ~35%, Gold ~15%, Red ~5%. */
export const TIER_ROLL_WEIGHTS: ReadonlyArray<{ tier: RandomOptionTier; weight: number }> = [
  { tier: 'green', weight: 45 },
  { tier: 'blue', weight: 35 },
  { tier: 'gold', weight: 15 },
  { tier: 'red', weight: 5 },
];

const RANGED_TROOPS = new Set(['archer', 'gunner']);

/** Classify an equipment item into its random-option pool, or null if ineligible (Ammo). */
export function optionPoolForItem(item: EquipmentDef): OptionPoolKind | null {
  if (item.kind === 'ammo') return null;
  if (item.kind === 'weapon') {
    if (
      item.allowedRoles?.includes('mage')
      || ((item.stats.magicAttack ?? 0) > 0 && (item.stats.damage ?? 0) === 0)
    ) {
      return 'weapon-magic';
    }
    if (
      item.allowedRoles?.includes('ranged')
      || (item.allowedTroops && item.allowedTroops.length > 0 && item.allowedTroops.every((t) => RANGED_TROOPS.has(t)))
      || (item.stats.range ?? 0) > 0
    ) {
      return 'weapon-ranged';
    }
    return 'weapon-melee';
  }
  return item.kind;
}

export function isRandomOptionEligible(item: EquipmentDef): boolean {
  return optionPoolForItem(item) !== null;
}

function roundToStep(value: number, step: number): number {
  const scaled = Math.round(value / step) * step;
  return Number(scaled.toFixed(4));
}

/** Compute the scaled [min, max, step] range for `stat` on an item of `rarity`. */
export function optionRangeForRarity(
  stat: RandomOptionStatKey,
  rarity: EquipRarity,
): { min: number; max: number; step: number } {
  const meta = RANDOM_OPTION_STAT_META[stat];
  const scale = RARITY_ROLL_PROFILES[rarity].valueScale;
  const min = Math.max(meta.step, roundToStep(meta.min * scale, meta.step));
  const max = Math.max(min + meta.step * 3, roundToStep(meta.max * scale, meta.step));
  return { min, max, step: meta.step };
}

/** Grade a stat value within its rarity-scaled range into Green / Blue / Gold / Red. */
export function gradeOptionTier(
  stat: RandomOptionStatKey,
  value: number,
  rarity: EquipRarity,
): RandomOptionTier {
  const { min, max, step } = optionRangeForRarity(stat, rarity);
  const eps = step * 0.01;
  if (value >= max - eps) return 'red';
  const span = Math.max(step, max - min);
  const pct = Math.max(0, Math.min(1, (value - min) / span));
  if (pct >= 0.8 - 1e-6 || (value >= max - step - eps && span <= step * 4 + eps)) return 'gold';
  if (pct >= 0.45 - 1e-6) return 'blue';
  return 'green';
}

function discreteValuesForTier(
  stat: RandomOptionStatKey,
  rarity: EquipRarity,
  tier: RandomOptionTier,
): number[] {
  const { min, max, step } = optionRangeForRarity(stat, rarity);
  const count = Math.max(1, Math.round((max - min) / step)) + 1;
  const values: number[] = [];
  for (let i = 0; i < count; i++) {
    const v = roundToStep(min + i * step, step);
    if (gradeOptionTier(stat, v, rarity) === tier) values.push(v);
  }
  if (values.length > 0) return values;
  // Fallback when a tiny range has no bucket value: clamp to closest valid value.
  if (tier === 'red') return [max];
  if (tier === 'gold') return [Math.max(min, roundToStep(max - step, step))];
  if (tier === 'blue') return [roundToStep(min + Math.floor(count / 2) * step, step)];
  return [min];
}

function pickWeightedTier(roll: number): RandomOptionTier {
  let acc = 0;
  for (const entry of TIER_ROLL_WEIGHTS) {
    acc += entry.weight / 100;
    if (roll < acc) return entry.tier;
  }
  return 'red';
}

function pickLineCount(weights: readonly [number, number, number], roll: number): 1 | 2 | 3 {
  const total = weights[0] + weights[1] + weights[2];
  const r = roll * total;
  if (r < weights[0]) return 1;
  if (r < weights[0] + weights[1]) return 2;
  return 3;
}

/** Pure deterministic 32-bit FNV-1a hash to derive RNG seeds from ids/rolls. */
export function hashSeed(...parts: ReadonlyArray<string | number>): number {
  let h = 2166136261 >>> 0;
  for (const part of parts) {
    const s = String(part);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= 0xff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h >>> 0) || 1;
}

/**
 * Roll 0 or 1–3 unique random options for `item` using a seeded PRNG.
 * Returns an empty array when the item is ineligible or rolls 0 options.
 */
export function rollRandomOptionsForItem(
  item: EquipmentDef,
  seed: number,
  opts?: { forceRoll?: boolean },
): { options: RandomOption[]; rngState: number } {
  const poolKind = optionPoolForItem(item);
  if (!poolKind) return { options: [], rngState: seed >>> 0 };

  let rng = (seed >>> 0) || 1;
  const next = () => {
    const step = nextRandom(rng);
    rng = step.state;
    return step.value;
  };

  const profile = RARITY_ROLL_PROFILES[item.rarity];
  if (!opts?.forceRoll && next() >= profile.rollChance) {
    return { options: [], rngState: rng };
  }

  const lineCount = pickLineCount(profile.lineWeights, next());
  const available = [...OPTION_POOLS[poolKind]];
  const options: RandomOption[] = [];

  for (let i = 0; i < lineCount && available.length > 0; i++) {
    const idx = Math.floor(next() * available.length);
    const stat = available.splice(idx, 1)[0];
    const targetTier = pickWeightedTier(next());
    const candidates = discreteValuesForTier(stat, item.rarity, targetTier);
    const val = candidates[Math.floor(next() * candidates.length)];
    const tier = gradeOptionTier(stat, val, item.rarity);
    options.push({ stat, value: val, tier });
  }

  return { options, rngState: rng };
}

export function isEquipInstanceRef(ref: string): boolean {
  return ref.startsWith(EQUIP_INSTANCE_PREFIX);
}

/** Resolve either a plain itemId or an instance ref (`inst:...`) to its base EquipmentDef id. */
export function resolveEquipItemId(
  ref: string,
  instances?: Readonly<Record<string, EquipInstance>>,
): string {
  if (instances && ref in instances) return instances[ref].itemId;
  return ref;
}

/** Resolve either a plain itemId or an instance ref to its EquipmentDef. */
export function resolveEquipDef(
  ref: string,
  instances?: Readonly<Record<string, EquipInstance>>,
): EquipmentDef | undefined {
  return EQUIPMENT_BY_ID[resolveEquipItemId(ref, instances)];
}

/** Return the rolled random options for `ref` (empty array for plain items). */
export function resolveEquipOptions(
  ref: string,
  instances?: Readonly<Record<string, EquipInstance>>,
): readonly RandomOption[] {
  return instances?.[ref]?.options ?? [];
}

/** Allocate the next unique instance ID (`inst:1`, `inst:2`, ...). */
export function nextEquipInstanceId(instances: Readonly<Record<string, EquipInstance>>): string {
  let max = 0;
  for (const id of Object.keys(instances)) {
    if (!id.startsWith(EQUIP_INSTANCE_PREFIX)) continue;
    const n = Number.parseInt(id.slice(EQUIP_INSTANCE_PREFIX.length), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${EQUIP_INSTANCE_PREFIX}${max + 1}`;
}

const VALID_STATS = new Set<string>(RANDOM_OPTION_STAT_KEYS);
const VALID_TIERS = new Set<string>(RANDOM_OPTION_TIERS);

/** Validate and normalize persisted `equipInstances` from IndexedDB/cloud saves. */
export function normalizeEquipInstances(
  raw: unknown,
  equippedOwnerByRef?: Readonly<Record<string, string>>,
): Record<string, EquipInstance> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, EquipInstance> = {};
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!id.startsWith(EQUIP_INSTANCE_PREFIX) || !entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const rawItemId = typeof rec.itemId === 'string' ? rec.itemId : '';
    const itemId = migrateLegacyWeaponId(rawItemId, equippedOwnerByRef?.[id]);
    const def = EQUIPMENT_BY_ID[itemId];
    if (!def || !isRandomOptionEligible(def)) continue;
    if (!Array.isArray(rec.options)) continue;
    const seen = new Set<RandomOptionStatKey>();
    const options: RandomOption[] = [];
    for (const rawOpt of rec.options) {
      if (!rawOpt || typeof rawOpt !== 'object') continue;
      const o = rawOpt as Record<string, unknown>;
      if (typeof o.stat !== 'string' || !VALID_STATS.has(o.stat)) continue;
      const stat = o.stat as RandomOptionStatKey;
      if (seen.has(stat)) continue;
      if (typeof o.value !== 'number' || !Number.isFinite(o.value) || o.value <= 0) continue;
      const tier = typeof o.tier === 'string' && VALID_TIERS.has(o.tier)
        ? (o.tier as RandomOptionTier)
        : gradeOptionTier(stat, o.value, def.rarity);
      seen.add(stat);
      options.push({ stat, value: o.value, tier });
      if (options.length >= 3) break;
    }
    if (options.length === 0) continue;
    out[id] = { id, itemId, options };
  }
  return out;
}

/** Format a single random option for display, e.g. "+12% Crit Damage" or "+0.15 Move Speed". */
export function formatRandomOption(opt: RandomOption): string {
  const meta = RANDOM_OPTION_STAT_META[opt.stat];
  const num = Number.isInteger(opt.value)
    ? String(opt.value)
    : opt.value.toFixed(2).replace(/\.?0+$/, '');
  return `+${num}${meta.suffix ?? ''} ${meta.name}`;
}
