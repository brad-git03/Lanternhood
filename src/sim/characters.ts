// Character/troop base stats loader: reads base combat stats, roles, and skill slots
// from `char_status.config.json` (excluding monsters, which live in `monsters.config.json`).
import charStatusJson from './char_status.config.json';
import type { AffixPair } from './enchanting';
import type { MonsterCardId } from './monsterCards';
import type { Element, ElementResistancePct } from './elements';

export const BASE_CRIT_DAMAGE_PCT = 175;
export const REGEN_INTERVAL_MS = 10_000;

export function manaRegenPerTick(stats: CombatStats): number {
  return Math.max(0, stats.mpRegenPerSec ?? 0) * (REGEN_INTERVAL_MS / 1000);
}

export function hpRegenPerTick(stats: CombatStats): number {
  return Math.round(stats.maxHp * 0.05);
}

export function attackSpeedMultiplier(pct: number): number {
  return Math.max(0.05, 1 + pct / 100);
}

export type Role = 'melee' | 'ranged' | 'mage';

export type CharacterId =
  | 'warden'
  | 'wizard'
  | 'priest'
  | 'bard'
  | 'merchant'
  | 'rogue'
  | 'ninja'
  | 'brawler'
  | 'crusader'
  | 'gunner'
  | 'reaper'
  | 'dragoon'
  | 'samurai'
  | 'alchemist'
  | 'aegis-sage'
  | 'archer'
  | 'fencer' | 'druid' | 'necromancer' | 'cryomancer';

export interface CombatStats {
  troopLevel?: number;
  maxHp: number;
  damage: number;
  /** Grid distance at which an attack can start. */
  range: number;
  /** Tiles per second. */
  moveSpeed: number;
  /** Grid distance at which this actor starts approaching an enemy. */
  aggroRange: number;
  /** Milliseconds after the attack clip, before attack speed scaling. */
  recoveryMs: number;
  /** Percentage of the shared recovery after a skill's animation to remove, capped at 100. */
  afterSkillDelayReductionPct?: number;
  attackSpeedPct: number;
  critChancePct: number;
  /** Total damage multiplier on a critical hit, in percent. */
  critDamagePct: number;
  magicAttack: number;
  castSpeedPct: number;
  /** Capped contributions that count toward removing variable cast time. */
  castSpeedSources?: { dexPct: number; gearPct: number };
  /** Flat damage reduction against a physical or magical hit. */
  def?: number;
  mdef?: number;
  /** Invested attributes, snapshotted alongside derived combat stats. */
  attributes?: Readonly<Record<'str' | 'agi' | 'vit' | 'dex' | 'int' | 'luk', number>>;
  /** Enchants snapshotted from the equipped weapon. */
  weaponAffixes?: AffixPair;
  monsterCardPassives?: readonly MonsterCardId[];
  /** Maximum Mana pool for skills. */
  maxMp?: number;
  /** Mana regen rate used to calculate the amount awarded on each 10-second tick. */
  mpRegenPerSec?: number;
  /** Physical accuracy rating (contested against defender flee). */
  hit?: number;
  /** Physical dodge rating (contested against attacker hit). */
  flee?: number;
  /** Defensive element (monster property, or a troop's armor element). Neutral when absent. */
  element?: Element;
  /** Incoming damage reduction from gear, keyed by the resolved attack element. */
  elementResistancePct?: ElementResistancePct;
  /** Endow element from the equipped weapon or ammo; applies to Neutral attacks. */
  weaponElement?: Element;
  /** Monster basic-attack element when it differs from its defensive element. */
  attackElement?: Element;
  /** Bonus % damage for ranged attacks and ranged skills (from equipment random options). */
  rangedDamagePct?: number;
  /** Bonus % damage for active/triggered skills (from equipment random options). */
  skillDamagePct?: number;
  /** Extra damage percentage for individual skill IDs from equipped gear. */
  damageBySkillPct?: Partial<Record<string, number>>;
  critDefensePct?: number;
  healingPowerPct?: number;
  damageVsBossPct?: number;
  damageVsElementPct?: Partial<Record<Element, number>>;
  damageOfElementPct?: Partial<Record<Element, number>>;
  /** Percent of remaining physical DEF ignored after authored penetration. */
  defensePenetrationPct?: number;
  /** % of incoming melee hit damage reflected back to attacker (capped at 50%). */
  reflectDamagePct?: number;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  role: Role;
  base: CombatStats;
  /** References to skill definitions in `skills.config.json`. */
  skillIds: readonly string[];
}

const RAW_CHAR_STATUS = charStatusJson as Record<CharacterId, CharacterDef>;

function buildCharacter(id: CharacterId): CharacterDef {
  const entry = RAW_CHAR_STATUS[id];
  if (!entry) {
    throw new Error(`Missing character config for "${id}" in char_status.config.json`);
  }
  return {
    id: entry.id,
    name: entry.name,
    role: entry.role,
    skillIds: [...entry.skillIds],
    base: { ...entry.base },
  };
}

/** Troop/character base definitions loaded from `char_status.config.json`. */
export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  warden: buildCharacter('warden'),
  wizard: buildCharacter('wizard'),
  priest: buildCharacter('priest'),
  bard: buildCharacter('bard'),
  merchant: buildCharacter('merchant'),
  rogue: buildCharacter('rogue'),
  ninja: buildCharacter('ninja'),
  brawler: buildCharacter('brawler'),
  crusader: buildCharacter('crusader'),
  gunner: buildCharacter('gunner'),
  reaper: buildCharacter('reaper'),
  dragoon: buildCharacter('dragoon'),
  samurai: buildCharacter('samurai'),
  alchemist: buildCharacter('alchemist'),
  'aegis-sage': buildCharacter('aegis-sage'),
  archer: buildCharacter('archer'),
  fencer: buildCharacter('fencer'),
  druid: buildCharacter('druid'),
  necromancer: buildCharacter('necromancer'),
  cryomancer: buildCharacter('cryomancer'),
};

export function getCharacterStatus(id: CharacterId): CharacterDef {
  return CHARACTERS[id];
}
