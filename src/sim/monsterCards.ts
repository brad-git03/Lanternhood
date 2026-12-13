import type { EquipKind, EquipStatKey, EquipStats } from './equipment';
import type { MonsterKind } from './monsters';
import type { WildMapId } from './overworld';

export type CardRank = 1 | 2 | 3;
export type CardRarity = 'rare' | 'epic' | 'legendary';
export type CardSlotKind = Exclude<EquipKind, 'ammo'>;
export type CodexStat = Extract<EquipStatKey,
  'maxHp' | 'damage' | 'magicAttack' | 'attackSpeedPct' | 'castSpeedPct' | 'moveSpeed' | 'recoveryMs'>;

export interface MonsterCardDef {
  monsterId: MonsterKind;
  name: string;
  zone: WildMapId;
  slot: CardSlotKind;
  rarity: CardRarity;
  stats: Readonly<Record<CardRank, Readonly<EquipStats>>>;
  passive: { name: string; description: string };
  codex: { stat: CodexStat; percent: 1 | 2 };
}

function define<const T extends MonsterKind>(
  monsterId: T, name: string, zone: WildMapId, slot: CardSlotKind, rarity: CardRarity,
  stats: MonsterCardDef['stats'], passiveName: string, description: string, stat: CodexStat,
) {
  return {
    monsterId, name, zone, slot, rarity, stats,
    passive: { name: passiveName, description },
    codex: { stat, percent: rarity === 'legendary' ? 2 : 1 },
  } as const satisfies MonsterCardDef;
}

export const MONSTER_CARDS = [
  define('earthlime', 'Earthlime', 'fields', 'armor', 'rare',
    { 1: { maxHp: 4 }, 2: { maxHp: 6 }, 3: { maxHp: 8 } },
    'Gel Renewal', 'After 5 seconds without losing HP, recover 2% max HP per second while below half health.', 'maxHp'),
  define('earthliar', 'Earthliar', 'fields', 'helm', 'rare',
    { 1: { armorFlat: 1, maxHp: 2 }, 2: { armorFlat: 1, maxHp: 4 }, 3: { armorFlat: 2, maxHp: 5 } },
    'Stone Nerves', 'Incoming critical hits deal 12% less damage before armor.', 'maxHp'),
  define('skeleton', 'Crypt Skeleton', 'fields', 'weapon', 'rare',
    { 1: { damage: 1, critDamagePct: 4 }, 2: { damage: 2, critDamagePct: 6 }, 3: { damage: 3, critDamagePct: 8 } },
    'Grave Edge', 'Physical hits ignore up to 2 points of the target’s armor.', 'damage'),
  define('treant', 'Treant', 'fields', 'armor', 'epic',
    { 1: { maxHp: 5, armorFlat: 1 }, 2: { maxHp: 8, armorFlat: 1 }, 3: { maxHp: 10, armorFlat: 2 } },
    'Deep Roots', 'After standing still for 2 seconds, incoming melee hits deal 10% less damage before armor.', 'maxHp'),
  define('two-headed-serpent', 'Basilisk', 'fields', 'accessory', 'legendary',
    { 1: { critChancePct: 2, castSpeedPct: 3 }, 2: { critChancePct: 3, castSpeedPct: 5 }, 3: { critChancePct: 4, castSpeedPct: 7 } },
    'Twin Focus', 'When you switch hit targets, deal 12% more damage on that hit. 4 second cooldown.', 'attackSpeedPct'),
  define('dune-stalker', 'Dune Stalker', 'steppe', 'boots', 'rare',
    { 1: { moveSpeed: 0.1 }, 2: { moveSpeed: 0.15 }, 3: { moveSpeed: 0.2 } },
    'Sand Ambush', 'Deal 12% more damage against an enemy at full health.', 'moveSpeed'),
  define('dustwisp', 'Dustwisp', 'steppe', 'helm', 'rare',
    { 1: { castSpeedPct: 3, magicAttack: 1 }, 2: { castSpeedPct: 5, magicAttack: 1 }, 3: { castSpeedPct: 7, magicAttack: 2 } },
    'Dust Veil', 'After taking projectile damage, take 15% less projectile damage for 2 seconds. 8 second cooldown.', 'castSpeedPct'),
  define('sunscale-scorpion', 'Sunscale Scorpion', 'steppe', 'weapon', 'epic',
    { 1: { damage: 1, attackSpeedPct: 3 }, 2: { damage: 2, attackSpeedPct: 4 }, 3: { damage: 3, attackSpeedPct: 6 } },
    'Barbed Carapace', 'After losing HP to a melee hit, your next physical hit within 3 seconds deals 15% more damage. 6 second cooldown.', 'damage'),
  define('kharok', 'Kharok', 'steppe', 'armor', 'legendary',
    { 1: { armorFlat: 1, maxHp: 6 }, 2: { armorFlat: 2, maxHp: 9 }, 3: { armorFlat: 2, maxHp: 12 } },
    'Dune Titan', 'A hit that would remove at least 25% of max HP instead deals 20% less damage. 8 second cooldown.', 'maxHp'),
  define('sporeling-dasher', 'Sporeling Dasher', 'mirewood', 'boots', 'rare',
    { 1: { moveSpeed: 0.08, recoveryMs: -15 }, 2: { moveSpeed: 0.12, recoveryMs: -25 }, 3: { moveSpeed: 0.16, recoveryMs: -35 } },
    'Spore Step', 'After landing a killing hit, shorten remaining attack recovery by 25%. 5 second cooldown.', 'moveSpeed'),
  define('blightcap-brute', 'Blightcap Brute', 'mirewood', 'armor', 'epic',
    { 1: { maxHp: 5, armorFlat: 1 }, 2: { maxHp: 7, armorFlat: 2 }, 3: { maxHp: 9, armorFlat: 2 } },
    'Blight Hide', 'Take 10% less magic damage before armor while above half health.', 'maxHp'),
  define('gloomspore-puffball', 'Gloomspore Puffball', 'mirewood', 'accessory', 'rare',
    { 1: { magicAttack: 1, maxHp: 2 }, 2: { magicAttack: 2, maxHp: 3 }, 3: { magicAttack: 3, maxHp: 4 } },
    'Spore Reserve', 'Restore 6% max MP on a magic critical hit. 6 second cooldown.', 'magicAttack'),
  define('mycelion', 'Mycelion', 'mirewood', 'helm', 'legendary',
    { 1: { magicAttack: 2, castSpeedPct: 3 }, 2: { magicAttack: 3, castSpeedPct: 5 }, 3: { magicAttack: 4, castSpeedPct: 7 } },
    'Mycelial Link', 'On a magic hit, mend the nearest other injured ally within 3 tiles for 4% of their max HP. 8 second cooldown.', 'magicAttack'),
  define('rimefang-wolf', 'Rimefang Wolf', 'frostveil', 'boots', 'rare',
    { 1: { moveSpeed: 0.09, critChancePct: 1 }, 2: { moveSpeed: 0.13, critChancePct: 2 }, 3: { moveSpeed: 0.18, critChancePct: 3 } },
    'Pack Hunt', 'Deal 8% more damage with another living ally within 1.5 tiles of the target.', 'moveSpeed'),
  define('frostback-brute', 'Frostback Brute', 'frostveil', 'armor', 'epic',
    { 1: { armorFlat: 1, maxHp: 4 }, 2: { armorFlat: 2, maxHp: 6 }, 3: { armorFlat: 3, maxHp: 8 } },
    'Glacier Bulk', 'Take 12% less damage before armor while at least two living enemies are within 1.75 tiles.', 'maxHp'),
  define('cryowisp', 'Cryowisp', 'frostveil', 'accessory', 'rare',
    { 1: { magicAttack: 1, range: 0.08 }, 2: { magicAttack: 2, range: 0.12 }, 3: { magicAttack: 3, range: 0.16 } },
    'Frost Lens', 'Magic projectile hits from at least 3 tiles deal 10% more damage.', 'castSpeedPct'),
  define('skarr', 'Skarr the Glacial Monarch', 'frostveil', 'weapon', 'legendary',
    { 1: { damage: 1, magicAttack: 2 }, 2: { damage: 2, magicAttack: 3 }, 3: { damage: 3, magicAttack: 4 } },
    'Monarch’s Challenge', 'On your first damaging hit against each boss, that boss takes 10% more damage from you for 5 seconds.', 'recoveryMs'),
] as const;

export type MonsterCardId = (typeof MONSTER_CARDS)[number]['monsterId'];
const cardsById: ReadonlyMap<string, MonsterCardDef> = new Map(MONSTER_CARDS.map((card) => [card.monsterId, card]));
export function getMonsterCard(id: string): MonsterCardDef | undefined {
  return cardsById.get(id);
}

export const CARD_DROP_CHANCE: Readonly<Record<CardRarity, number>> = {
  rare: 0.00175, epic: 0.00075, legendary: 0.0005,
};
export const CARD_RANKS: readonly CardRank[] = [1, 2, 3];
export const CARD_FUSION_COST = 3;
