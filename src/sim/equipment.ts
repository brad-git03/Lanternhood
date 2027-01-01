// Equipment catalog, slot validation, and custom stat helpers.
// Pure simulation module (no Phaser).
import equipmentConfigJson from './equipment.config.json';
import { CHARACTERS, type CharacterId, type Role } from './characters';
import { ELEMENT_LABELS, ELEMENTS, EQUIPMENT_ELEMENT_RESISTANCE_CAP_PCT, isElement, type Element, type ElementResistancePct } from './elements';
import { SKILL_BY_ID } from './skills';

export const EQUIP_SLOTS = [
  'helm',
  'armor',
  'weapon',
  'ammo',
  'boots',
  'accessory1',
  'accessory2',
] as const;

export type EquipSlot = (typeof EQUIP_SLOTS)[number];
export type EquipKind = 'helm' | 'armor' | 'weapon' | 'ammo' | 'boots' | 'accessory';

export const EQUIP_RARITIES = ['common', 'rare', 'legendary', 'mythic'] as const;
export type EquipRarity = (typeof EQUIP_RARITIES)[number];

export const EQUIP_RARITY_LABELS: Record<EquipRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  legendary: 'Legendary',
  mythic: 'Mythic',
};

export const EQUIP_SLOT_LABELS: Record<EquipSlot, string> = {
  helm: 'Helm',
  armor: 'Armor',
  weapon: 'Weapon',
  ammo: 'Ammo',
  boots: 'Boots',
  accessory1: 'Accessory 1',
  accessory2: 'Accessory 2',
};

export const EQUIP_STAT_KEYS = [
  'maxHp',
  'maxHpPct',
  'damage',
  'magicAttack',
  'magicAttackPct',
  'armorFlat',
  'attackSpeedPct',
  'castSpeedPct',
  'critChancePct',
  'critDamagePct',
  'critDefensePct',
  'healingPowerPct',
  'damageVsBossPct',
  'rangedDamagePct',
  'defensePenetrationPct',
  'moveSpeed',
  'range',
  'recoveryMs',
  'afterSkillDelayReductionPct',
  'str',
  'agi',
  'vit',
  'dex',
  'int',
  'luk',
] as const;

export type EquipStatKey = (typeof EQUIP_STAT_KEYS)[number];

export const EQUIP_STAT_LABELS: Record<EquipStatKey, { short: string; name: string; suffix?: string }> = {
  maxHp: { short: 'HP', name: 'Max HP' },
  maxHpPct: { short: 'Max HP', name: 'Max HP Bonus', suffix: '%' },
  damage: { short: 'DMG', name: 'Damage' },
  magicAttack: { short: 'MATK', name: 'Magic Attack' },
  magicAttackPct: { short: 'MATK', name: 'Magic Attack Bonus', suffix: '%' },
  armorFlat: { short: 'DEF', name: 'Defense' },
  attackSpeedPct: { short: 'ASPD', name: 'Attack Speed', suffix: '%' },
  castSpeedPct: { short: 'CSPD', name: 'Cast Speed', suffix: '%' },
  critChancePct: { short: 'CRIT', name: 'Crit Chance', suffix: '%' },
  critDamagePct: { short: 'CDMG', name: 'Crit Damage', suffix: '%' },
  critDefensePct: { short: 'Crit Defense', name: 'Critical Defense', suffix: '%' },
  healingPowerPct: { short: 'Healing Power', name: 'Healing Power', suffix: '%' },
  damageVsBossPct: { short: 'Damage vs. Bosses', name: 'Damage vs. Bosses', suffix: '%' },
  rangedDamagePct: { short: 'Ranged Damage', name: 'Ranged Damage', suffix: '%' },
  defensePenetrationPct: { short: 'DEF Penetration', name: 'Defense Penetration', suffix: '%' },
  moveSpeed: { short: 'SPD', name: 'Move Speed' },
  range: { short: 'RNG', name: 'Range' },
  recoveryMs: { short: 'REC', name: 'Recovery (ms)', suffix: 'ms' },
  afterSkillDelayReductionPct: { short: 'Skill Delay Reduction', name: 'After-Skill Delay Reduction', suffix: '%' },
  str: { short: 'STR', name: 'Strength' },
  agi: { short: 'AGI', name: 'Agility' },
  vit: { short: 'VIT', name: 'Vitality' },
  dex: { short: 'DEX', name: 'Dexterity' },
  int: { short: 'INT', name: 'Intelligence' },
  luk: { short: 'LUK', name: 'Luck' },
};

export type EquipStats = Partial<Record<EquipStatKey, number>>;

export const CRIT_DEFENSE_CAP_PCT = 50;
export const HEALING_POWER_CAP_PCT = 25;
export const DEFENSE_PENETRATION_CAP_PCT = 30;
export const MATCHUP_DAMAGE_CAP_PCT = 30;

export type EquipmentAutoCast = readonly [
  triggerSkillId: string, outputSkillId: string, level: number, chancePct: number,
];

export interface EquipmentDef {
  id: string;
  name: string;
  kind: EquipKind;
  rarity: EquipRarity;
  description: string;
  allowedRoles?: Role[];
  allowedTroops?: CharacterId[];
  /** Weapon/ammo: endows Neutral attacks. Armor: the wearer's defensive element. */
  element?: Element;
  stats: EquipStats;
  elementResistancePct?: ElementResistancePct;
  damageBySkillPct?: Partial<Record<string, number>>;
  damageVsElementPct?: Partial<Record<Element, number>>;
  damageOfElementPct?: Partial<Record<Element, number>>;
  /** Reserved item data. Combat does not execute these entries. */
  autoCastOnSkill?: EquipmentAutoCast[];
}

type ConditionalEquipBonuses = Pick<EquipmentDef, 'elementResistancePct' | 'damageBySkillPct' | 'damageVsElementPct' | 'damageOfElementPct'>;
type ParsedEquipBonuses = Pick<EquipmentDef, 'stats' | 'autoCastOnSkill'> & ConditionalEquipBonuses;

const NONNEGATIVE_STAT_KEYS = new Set<EquipStatKey>([
  'maxHpPct', 'magicAttackPct', 'critDefensePct', 'healingPowerPct', 'damageVsBossPct', 'rangedDamagePct', 'defensePenetrationPct',
]);

export function parseEquipmentBonuses(itemId: string, bonuses: unknown): ParsedEquipBonuses {
  if (!Array.isArray(bonuses)) throw new Error(`Equipment ${itemId} must define a bonuses array`);
  const stats: EquipStats = {};
  const parsed: ParsedEquipBonuses = { stats };

  for (const [index, entry] of bonuses.entries()) {
    const label = `Equipment ${itemId} bonus ${index + 1}`;
    if (!Array.isArray(entry)) throw new Error(`${label} must be an array`);
    const [key, valueOrSelector, amount, level, chancePct]: readonly unknown[] = entry;
    if (key === 'damageTakenFromElementPct') {
      if (entry.length !== 3 || !isElement(valueOrSelector) || typeof amount !== 'number' || !Number.isFinite(amount)
        || amount < 0 || amount > EQUIPMENT_ELEMENT_RESISTANCE_CAP_PCT) {
        throw new Error(`${label} must use [damageTakenFromElementPct, element, 0–${EQUIPMENT_ELEMENT_RESISTANCE_CAP_PCT}]`);
      }
      const resistance = (parsed.elementResistancePct ??= {});
      if (resistance[valueOrSelector] !== undefined) throw new Error(`${label} repeats ${valueOrSelector} resistance`);
      resistance[valueOrSelector] = amount;
    } else if (key === 'damageBySkillPct') {
      if (entry.length !== 3 || typeof valueOrSelector !== 'string' || !Object.hasOwn(SKILL_BY_ID, valueOrSelector)
        || typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
        throw new Error(`${label} must use [damageBySkillPct, knownSkillId, nonnegative percentage], received ${JSON.stringify(entry)}`);
      }
      const damageBySkill = (parsed.damageBySkillPct ??= {});
      if (damageBySkill[valueOrSelector] !== undefined) throw new Error(`${label} repeats ${valueOrSelector} damage`);
      damageBySkill[valueOrSelector] = amount;
    } else if (key === 'damageVsElementPct' || key === 'damageOfElementPct') {
      if (entry.length !== 3 || !isElement(valueOrSelector) || typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
        throw new Error(`${label} must use [${key}, element, nonnegative percentage]`);
      }
      const damageByElement = (parsed[key] ??= {});
      if (damageByElement[valueOrSelector] !== undefined) throw new Error(`${label} repeats ${key} for ${valueOrSelector}`);
      damageByElement[valueOrSelector] = amount;
    } else if (key === 'AutoCastOnSkill') {
      const outputSkill = typeof amount === 'string' && Object.hasOwn(SKILL_BY_ID, amount) ? SKILL_BY_ID[amount] : undefined;
      if (entry.length !== 5 || typeof valueOrSelector !== 'string' || !Object.hasOwn(SKILL_BY_ID, valueOrSelector)
        || typeof amount !== 'string' || !outputSkill || typeof level !== 'number' || !Number.isInteger(level)
        || level < 1 || level > outputSkill.maxLevel
        || typeof chancePct !== 'number' || !Number.isFinite(chancePct) || chancePct < 0 || chancePct > 100) {
        throw new Error(`${label} must use [AutoCastOnSkill, triggerSkillId, outputSkillId, validLevel, chance0To100]`);
      }
      const rules = (parsed.autoCastOnSkill ??= []);
      if (rules.some(([trigger, output]) => trigger === valueOrSelector && output === amount)) {
        throw new Error(`${label} repeats AutoCastOnSkill for ${valueOrSelector} and ${amount}`);
      }
      rules.push([valueOrSelector, amount, level, chancePct]);
    } else {
      if (entry.length !== 2 || typeof key !== 'string' || !Object.hasOwn(EQUIP_STAT_LABELS, key)
        || typeof valueOrSelector !== 'number' || !Number.isFinite(valueOrSelector)) {
        throw new Error(`${label} must use [statKey, number], received ${JSON.stringify(entry)}`);
      }
      const stat = key as EquipStatKey;
      if (NONNEGATIVE_STAT_KEYS.has(stat) && valueOrSelector < 0) throw new Error(`${label} must give ${stat} a nonnegative value`);
      if (stats[stat] !== undefined) throw new Error(`${label} repeats ${stat}`);
      stats[stat] = valueOrSelector;
    }
  }

  return parsed;
}

const RAW_EQUIPMENT = equipmentConfigJson as Record<string,
  Omit<EquipmentDef, 'rarity' | keyof ParsedEquipBonuses> & { rarity?: EquipRarity; bonuses: unknown }
>;

export const EQUIPMENT: readonly EquipmentDef[] = Object.values(RAW_EQUIPMENT).map(({ bonuses, ...item }) => ({
  ...item,
  rarity: item.rarity ?? 'common',
  allowedRoles: item.allowedRoles ? [...item.allowedRoles] : undefined,
  allowedTroops: item.allowedTroops ? [...item.allowedTroops] : undefined,
  ...parseEquipmentBonuses(item.id, bonuses),
  element: (item.kind === 'weapon' || item.kind === 'ammo' || item.kind === 'armor') && isElement(item.element)
    ? item.element
    : undefined,
}));

export const EQUIPMENT_BY_ID: Readonly<Record<string, EquipmentDef>> = Object.fromEntries(
  EQUIPMENT.map((item) => [item.id, item]),
);

export function getEquipmentDef(id: string): EquipmentDef | undefined {
  return EQUIPMENT_BY_ID[id];
}

export function slotToEquipKind(slot: EquipSlot): EquipKind {
  if (slot === 'accessory1' || slot === 'accessory2') return 'accessory';
  return slot;
}

/** Only Archer and Gunner can use the Ammunition slot. */
export function isAmmoSlotSupported(troopId: string): boolean {
  return troopId === 'archer' || troopId === 'gunner';
}

export function canTroopEquip(
  troopId: string,
  role: Role,
  slot: EquipSlot,
  item: EquipmentDef,
): boolean {
  if (item.kind !== slotToEquipKind(slot)) return false;
  if (slot === 'ammo' && !isAmmoSlotSupported(troopId)) return false;
  if (item.allowedTroops && !item.allowedTroops.includes(troopId as CharacterId)) return false;
  if (item.allowedRoles && !item.allowedRoles.includes(role)) return false;
  return true;
}

/** Merge base JSON stats with any custom user-configured overrides for `item.id`. */
export function effectiveItemStats(
  item: EquipmentDef,
  customEquipStats?: Readonly<Record<string, EquipStats>>,
): EquipStats {
  const custom = customEquipStats?.[item.id];
  if (!custom) return { ...item.stats };
  const merged: EquipStats = { ...item.stats };
  for (const key of EQUIP_STAT_KEYS) {
    const val = custom[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      if (val === 0 && !(key in item.stats)) delete merged[key];
      else merged[key] = val;
    }
  }
  return merged;
}

export function formatConditionalEquipBonuses(bonuses?: ConditionalEquipBonuses): string[] {
  const resistance = ELEMENTS.flatMap((element) => {
    const amount = bonuses?.elementResistancePct?.[element];
    return amount ? [`−${amount}% ${ELEMENT_LABELS[element]} damage taken`] : [];
  });
  const skillDamage = Object.entries(bonuses?.damageBySkillPct ?? {}).flatMap(([skillId, amount]) =>
    amount ? [`+${amount}% ${SKILL_BY_ID[skillId]?.name ?? skillId} Damage`] : []);
  const elementalDamage = ELEMENTS.flatMap((element) => {
    const vs = bonuses?.damageVsElementPct?.[element];
    const of = bonuses?.damageOfElementPct?.[element];
    const lines = [];
    if (vs) lines.push(`+${vs}% Damage vs. ${ELEMENT_LABELS[element]} Targets`);
    if (of) lines.push(`+${of}% ${ELEMENT_LABELS[element]} Damage`);
    return lines;
  });
  return [...resistance, ...skillDamage, ...elementalDamage];
}

/** Format equipment stats as a concise summary string (e.g. "+4 DMG · +5% ASPD"). */
export function formatEquipStats(stats: EquipStats, bonuses?: ConditionalEquipBonuses): string {
  const parts: string[] = [];
  for (const key of EQUIP_STAT_KEYS) {
    const val = stats[key];
    if (typeof val !== 'number' || val === 0) continue;
    const meta = EQUIP_STAT_LABELS[key];
    const sign = val > 0 ? '+' : '';
    const num = Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.?0+$/, '');
    parts.push(`${sign}${num}${meta.suffix ?? ''} ${meta.short}`);
  }
  parts.push(...formatConditionalEquipBonuses(bonuses));
  return parts.length > 0 ? parts.join(' · ') : 'No stat bonuses';
}

/** Format a human-readable class/role restriction label, or null when unrestricted. */
export function formatEquipClassRestriction(item: EquipmentDef): string | null {
  if (item.allowedTroops && item.allowedTroops.length > 0) {
    const names = item.allowedTroops.map((id) => CHARACTERS[id]?.name ?? id);
    return `${names.join(' / ')} only`;
  }
  if (item.allowedRoles && item.allowedRoles.length > 0) {
    const ROLE_LABELS: Record<Role, string> = { melee: 'Melee', ranged: 'Ranged', mage: 'Mage' };
    const names = item.allowedRoles.map((r) => ROLE_LABELS[r] ?? r);
    return `${names.join(' / ')} only`;
  }
  return null;
}

/** Legacy role-wide weapon IDs removed in favor of per-class signature weapons. */
export const LEGACY_WEAPON_FALLBACK: Readonly<Record<string, string>> = {
  'copper-shortsword': 'watchmans-shortsword',
  'grave-iron-broadsword': 'frostbite-gladius',
  'ember-staff': 'glacial-spire-wand',
  // Retired Cryomancer weapons (V2 refactor: 14 -> 8)
  'frostbound-staff': 'winter-rod',
  'rimewood-rod': 'frostwood-staff',
  'hoarfrost-spire': 'snowveil',
  'glacier-lance-staff': 'glacial-scepter',
  'permafrost-scepter': 'shard-of-permafrost',
  'absolute-zero-spire': 'borealis-heart-of-eternal-winter',
  // Retired Druid weapons (V2 refactor: 14 -> 8)
  'livingwood-staff': 'herbalists-rod',
  'mossbark-crook': 'vinewood-branch',
  'briarbloom-staff': 'sylvan-whisper',
  'verdant-heartwood-staff': 'verdant-blossom',
  'eldergrove-spire': 'heart-of-yggdrasil',
  'worldseed-staff': 'everbloom-root-of-creation',
  // Retired Necromancer weapons (V2 refactor: 14 -> 8)
  'soulbound-grimoire': 'whispering-grimoire',
  'ash-parchment-codex': 'forgotten-tome',
  'crypt-vesper-tome': 'phantom-scripture',
  'ossuary-lexicon': 'soulkeepers-codex',
  'gravewarden-grimoire': 'codex-of-the-fallen',
  'sovereign-necronomicon': 'necronomicon-covenant-of-the-abyss',
};

const LEGACY_WEAPON_TARGET_RARITY: Readonly<Record<string, EquipRarity>> = {
  'copper-shortsword': 'common',
  'grave-iron-broadsword': 'rare',
  'ember-staff': 'rare',
};

/**
 * Map a removed legacy weapon ID to a valid class-specific signature weapon.
 * When `troopId` is provided (e.g. migrating an equipped slot), picks a weapon
 * usable by that troop with matching rarity when available.
 */
export function migrateLegacyWeaponId(itemId: string, troopId?: string): string {
  const fallback = LEGACY_WEAPON_FALLBACK[itemId];
  if (!fallback) return itemId;
  const wantRarity = LEGACY_WEAPON_TARGET_RARITY[itemId];
  if (!wantRarity) return fallback;
  if (troopId) {
    const troopWeapons = EQUIPMENT.filter(
      (e) => e.kind === 'weapon' && e.allowedTroops?.includes(troopId as CharacterId),
    );
    const sameRarity = troopWeapons.find((e) => e.rarity === wantRarity);
    if (sameRarity) return sameRarity.id;
    if (troopWeapons[0]) return troopWeapons[0].id;
  }
  return fallback;
}

/** Starter equipment items granted to new saves (or when bag has none) so players can test immediately. */
export const STARTER_EQUIPMENT_BAG: Readonly<Record<string, number>> = {
  'iron-cap': 2,
  'lantern-hood': 1,
  'leather-coat': 2,
  'crypt-mail': 1,
  'watchmans-shortsword': 1,
  'frostbite-gladius': 1,
  'ashwood-wand': 1,
  'birch-prayer-staff': 1,
  'iron-parrying-dagger': 1,
  'brass-carbine': 1,
  'silver-bolts': 1,
  'ember-shells': 1,
  'swift-greaves': 2,
  'ruby-ring': 2,
  'lantern-charm': 1,
};
