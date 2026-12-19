import type { EquipKind, EquipStatKey, EquipStats } from './equipment';
import type { MonsterKind } from './monsters';
import type { WildMapId } from './overworld';

export type CardRank = 1 | 2 | 3;
export type CardRarity = 'rare' | 'epic' | 'legendary';
export type CardSlotKind = Exclude<EquipKind, 'ammo'>;
export type AlbumZoneId = 'crypt' | WildMapId;
export type CodexStat = Extract<EquipStatKey,
  'maxHp' | 'damage' | 'magicAttack' | 'attackSpeedPct' | 'castSpeedPct' | 'moveSpeed' | 'recoveryMs'>;

export interface CodexBonus {
  stat: CodexStat;
  percent: number;
}

export interface AlbumZoneDef {
  id: AlbumZoneId;
  name: string;
  subtitle: string;
  masteryBonuses: readonly CodexBonus[];
}

export const ALBUM_ZONES: readonly AlbumZoneDef[] = [
  {
    id: 'crypt',
    name: 'The Crypt & Dungeons',
    subtitle: 'Undead vaults and abyssal boss sanctums',
    masteryBonuses: [
      { stat: 'maxHp', percent: 2 },
      { stat: 'damage', percent: 2 },
    ],
  },
  {
    id: 'fields',
    name: 'Emberstead Fields',
    subtitle: 'Overgrown meadows and ancient woodland ruins',
    masteryBonuses: [{ stat: 'maxHp', percent: 3 }],
  },
  {
    id: 'forest',
    name: 'Gloamroot Forest',
    subtitle: 'Cursed twilight woods, gnarled roots, and amber shrines',
    masteryBonuses: [
      { stat: 'damage', percent: 2 },
      { stat: 'magicAttack', percent: 2 },
    ],
  },
  {
    id: 'steppe',
    name: 'Sunscar Steppe',
    subtitle: 'Scorched sandstone plains and desert canyons',
    masteryBonuses: [
      { stat: 'damage', percent: 2 },
      { stat: 'moveSpeed', percent: 2 },
    ],
  },
  {
    id: 'mirewood',
    name: 'Mirewood Fen',
    subtitle: 'Spore-choked bogs and sunken boardwalks',
    masteryBonuses: [{ stat: 'magicAttack', percent: 3 }],
  },
  {
    id: 'frostveil',
    name: 'Frostveil Field',
    subtitle: 'Permafrost pines and aurora-lit tundra',
    masteryBonuses: [
      { stat: 'attackSpeedPct', percent: 2 },
      { stat: 'castSpeedPct', percent: 2 },
    ],
  },
] as const;

export const ALBUM_ZONE_BY_ID: Readonly<Record<AlbumZoneId, AlbumZoneDef>> = Object.fromEntries(
  ALBUM_ZONES.map((z) => [z.id, z]),
) as Record<AlbumZoneId, AlbumZoneDef>;

export interface MonsterCardDef {
  monsterId: MonsterKind;
  name: string;
  zone: AlbumZoneId;
  slot: CardSlotKind;
  rarity: CardRarity;
  isBoss: boolean;
  lore: string;
  stats: Readonly<Record<CardRank, Readonly<EquipStats>>>;
  passive: { name: string; description: string };
  codex: { stat: CodexStat; percent: 1 | 2 };
}

function define<const T extends MonsterKind>(
  monsterId: T,
  name: string,
  zone: AlbumZoneId,
  slot: CardSlotKind,
  rarity: CardRarity,
  stats: MonsterCardDef['stats'],
  passiveName: string,
  description: string,
  stat: CodexStat,
  lore: string,
  isBoss = rarity === 'legendary',
) {
  return {
    monsterId,
    name,
    zone,
    slot,
    rarity,
    isBoss,
    lore,
    stats,
    passive: { name: passiveName, description },
    codex: { stat, percent: rarity === 'legendary' ? 2 : 1 },
  } as const satisfies MonsterCardDef;
}

export const MONSTER_CARDS = [
  // The Crypt & Dungeons
  define('zombie', 'Zombie', 'crypt', 'armor', 'rare',
    { 1: { maxHp: 5 }, 2: { maxHp: 8 }, 3: { maxHp: 11 } },
    'Grave Resilience', 'Reduce incoming damage from poison and undead attacks by 10%.', 'maxHp',
    'A shambling grave-risen husk bound to the lanternless catacombs beneath Emberstead.'),
  define('slime', 'Slime', 'crypt', 'accessory', 'rare',
    { 1: { castSpeedPct: 2, maxHp: 2 }, 2: { castSpeedPct: 4, maxHp: 4 }, 3: { castSpeedPct: 6, maxHp: 6 } },
    'Arcane Gel', 'Absorbs stray dungeon aether, steadying spell cadence in damp stone halls.', 'castSpeedPct',
    'A translucent cyan ooze that feeds on condensed crystal dust along crypt flagstones.'),
  define('bat', 'Bat Familiar', 'crypt', 'boots', 'rare',
    { 1: { moveSpeed: 0.08, attackSpeedPct: 2 }, 2: { moveSpeed: 0.12, attackSpeedPct: 3 }, 3: { moveSpeed: 0.16, attackSpeedPct: 5 } },
    'Cavern Swoop', 'Swoops from shadowed vaults with razor fangs and relentless speed.', 'moveSpeed',
    'Once bred by crypt wardens as nocturnal scouts, now feral hunters of the dark vaults.'),
  define('hollow-regent', 'Hollow Regent', 'crypt', 'helm', 'legendary',
    { 1: { damage: 2, armorFlat: 1 }, 2: { damage: 3, armorFlat: 2 }, 3: { damage: 4, armorFlat: 3 } },
    'Sovereign Edict', 'Commands the crypt’s legions with a tarnished crown and cursed steel.', 'damage',
    'The undying ruler of the deep crypt, still holding court over an empire of bone and ash.'),
  define('abyssal-reaper', 'Abyssal Reaper', 'crypt', 'weapon', 'legendary',
    { 1: { magicAttack: 2, critChancePct: 2 }, 2: { magicAttack: 3, critChancePct: 3 }, 3: { magicAttack: 5, critChancePct: 4 } },
    'Rift Harvest', 'Tears through lantern wards with a scythe forged in abyssal fire.', 'magicAttack',
    'A dread harbinger drawn from beyond the veil whenever too many souls gather in the dark.'),

  // Emberstead Fields
  define('earthlime', 'Earthlime', 'fields', 'armor', 'rare',
    { 1: { maxHp: 4 }, 2: { maxHp: 6 }, 3: { maxHp: 8 } },
    'Gel Renewal', 'After 5 seconds without losing HP, recover 2% max HP per second while below half health.', 'maxHp',
    'A mossy earthen ooze carrying pebbles, roots, and glowing amber motes inside its core.'),
  define('earthliar', 'Earthliar', 'fields', 'helm', 'rare',
    { 1: { armorFlat: 1, maxHp: 2 }, 2: { armorFlat: 1, maxHp: 4 }, 3: { armorFlat: 2, maxHp: 5 } },
    'Stone Nerves', 'Incoming critical hits deal 12% less damage before armor.', 'maxHp',
    'Disguised as a moss-draped boulder until travelers step within reach of its jagged stone maw.'),
  define('skeleton', 'Crypt Skeleton', 'fields', 'weapon', 'rare',
    { 1: { damage: 1, critDamagePct: 4 }, 2: { damage: 2, critDamagePct: 6 }, 3: { damage: 3, critDamagePct: 8 } },
    'Grave Edge', 'Physical hits ignore up to 2 points of the target’s armor.', 'damage',
    'Weathered ivory bones animated by lingering crypt magic, patrolling old frontier roads.'),
  define('treant', 'Treant', 'fields', 'armor', 'epic',
    { 1: { maxHp: 5, armorFlat: 1 }, 2: { maxHp: 8, armorFlat: 1 }, 3: { maxHp: 10, armorFlat: 2 } },
    'Deep Roots', 'After standing still for 2 seconds, incoming melee hits deal 10% less damage before armor.', 'maxHp',
    'An ancient oak awakened by emerald sap veins, fiercely guarding the deep woodland groves.'),
  define('two-headed-serpent', 'Basilisk', 'fields', 'accessory', 'legendary',
    { 1: { critChancePct: 2, castSpeedPct: 3 }, 2: { critChancePct: 3, castSpeedPct: 5 }, 3: { critChancePct: 4, castSpeedPct: 7 } },
    'Twin Focus', 'When you switch hit targets, deal 12% more damage on that hit. 4 second cooldown.', 'attackSpeedPct',
    'A twin-headed forest viper coiled around fallen watchtowers, striking from two angles at once.'),

  // Sunscar Steppe
  define('dune-stalker', 'Dune Stalker', 'steppe', 'boots', 'rare',
    { 1: { moveSpeed: 0.1 }, 2: { moveSpeed: 0.15 }, 3: { moveSpeed: 0.2 } },
    'Sand Ambush', 'Deal 12% more damage against an enemy at full health.', 'moveSpeed',
    'A lean bronze-hided desert hound that lunges from sun-baked ridges before prey can react.'),
  define('dustwisp', 'Dustwisp', 'steppe', 'helm', 'rare',
    { 1: { castSpeedPct: 3, magicAttack: 1 }, 2: { castSpeedPct: 5, magicAttack: 1 }, 3: { castSpeedPct: 7, magicAttack: 2 } },
    'Dust Veil', 'After taking projectile damage, take 15% less projectile damage for 2 seconds. 8 second cooldown.', 'castSpeedPct',
    'A whirling desert spirit woven from golden sandstorms and rune-etched sandstone shards.'),
  define('sunscale-scorpion', 'Sunscale Scorpion', 'steppe', 'weapon', 'epic',
    { 1: { damage: 1, attackSpeedPct: 3 }, 2: { damage: 2, attackSpeedPct: 4 }, 3: { damage: 3, attackSpeedPct: 6 } },
    'Barbed Carapace', 'After losing HP to a melee hit, your next physical hit within 3 seconds deals 15% more damage. 6 second cooldown.', 'damage',
    'Armored in burnished gold-and-obsidian chitin, its raised stinger drips molten amber venom.'),
  define('kharok', 'Kharok', 'steppe', 'armor', 'legendary',
    { 1: { armorFlat: 1, maxHp: 6 }, 2: { armorFlat: 2, maxHp: 9 }, 3: { armorFlat: 2, maxHp: 12 } },
    'Dune Titan', 'A hit that would remove at least 25% of max HP instead deals 20% less damage. 8 second cooldown.', 'maxHp',
    'A colossal sun-scorched warlord of cracked obsidian and brass who rules the steppe ruins.'),

  // Mirewood Fen
  define('sporeling-dasher', 'Sporeling Dasher', 'mirewood', 'boots', 'rare',
    { 1: { moveSpeed: 0.08, recoveryMs: -15 }, 2: { moveSpeed: 0.12, recoveryMs: -25 }, 3: { moveSpeed: 0.16, recoveryMs: -35 } },
    'Spore Step', 'After landing a killing hit, shorten remaining attack recovery by 25%. 5 second cooldown.', 'moveSpeed',
    'A darting fungal sprinter that bounds across rotting boardwalks in bursts of luminous spores.'),
  define('blightcap-brute', 'Blightcap Brute', 'mirewood', 'armor', 'epic',
    { 1: { maxHp: 5, armorFlat: 1 }, 2: { maxHp: 7, armorFlat: 2 }, 3: { maxHp: 9, armorFlat: 2 } },
    'Blight Hide', 'Take 10% less magic damage before armor while above half health.', 'maxHp',
    'A towering swamp hulk plated in thick violet toadstools that drink in stray hexes.'),
  define('gloomspore-puffball', 'Gloomspore Puffball', 'mirewood', 'accessory', 'rare',
    { 1: { magicAttack: 1, maxHp: 2 }, 2: { magicAttack: 2, maxHp: 3 }, 3: { magicAttack: 3, maxHp: 4 } },
    'Spore Reserve', 'Restore 6% max MP on a magic critical hit. 6 second cooldown.', 'magicAttack',
    'A drifting bog sac brimming with pressurized toxin and faint bioluminescent pollen.'),
  define('mycelion', 'Mycelion', 'mirewood', 'helm', 'legendary',
    { 1: { magicAttack: 2, castSpeedPct: 3 }, 2: { magicAttack: 3, castSpeedPct: 5 }, 3: { magicAttack: 4, castSpeedPct: 7 } },
    'Mycelial Link', 'On a magic hit, mend the nearest other injured ally within 3 tiles for 4% of their max HP. 8 second cooldown.', 'magicAttack',
    'The ancient fungal sovereign whose glowing root network links every living spore in the fen.'),

  // Frostveil Field
  define('rimefang-wolf', 'Rimefang Wolf', 'frostveil', 'boots', 'rare',
    { 1: { moveSpeed: 0.09, critChancePct: 1 }, 2: { moveSpeed: 0.13, critChancePct: 2 }, 3: { moveSpeed: 0.18, critChancePct: 3 } },
    'Pack Hunt', 'Deal 8% more damage with another living ally within 1.5 tiles of the target.', 'moveSpeed',
    'A frost-maned tundra predator that circles prey in silence before closing with its pack.'),
  define('frostback-brute', 'Frostback Brute', 'frostveil', 'armor', 'epic',
    { 1: { armorFlat: 1, maxHp: 4 }, 2: { armorFlat: 2, maxHp: 6 }, 3: { armorFlat: 3, maxHp: 8 } },
    'Glacier Bulk', 'Take 12% less damage before armor while at least two living enemies are within 1.75 tiles.', 'maxHp',
    'A permafrost colossus clad in frozen timber and glacial slabs that shrug off steel.'),
  define('cryowisp', 'Cryowisp', 'frostveil', 'accessory', 'rare',
    { 1: { magicAttack: 1, range: 0.08 }, 2: { magicAttack: 2, range: 0.12 }, 3: { magicAttack: 3, range: 0.16 } },
    'Frost Lens', 'Magic projectile hits from at least 3 tiles deal 10% more damage.', 'castSpeedPct',
    'Orbiting ice prisms focused around a sapphire core, bending starlight into piercing lances.'),
  define('skarr', 'Skarr the Glacial Monarch', 'frostveil', 'weapon', 'legendary',
    { 1: { damage: 1, magicAttack: 2 }, 2: { damage: 2, magicAttack: 3 }, 3: { damage: 3, magicAttack: 4 } },
    'Monarch’s Challenge', 'On your first damaging hit against each boss, that boss takes 10% more damage from you for 5 seconds.', 'recoveryMs',
    'The crowned tyrant of the endless snowfield, swinging a rime-forged blade forged in aurora frost.'),

  // Gloamroot Forest
  define('briarstalker', 'Briarstalker', 'forest', 'boots', 'rare',
    { 1: { moveSpeed: 0.09, critChancePct: 1 }, 2: { moveSpeed: 0.13, critChancePct: 2 }, 3: { moveSpeed: 0.18, critChancePct: 3 } },
    'Thorn Pounce', 'Deal 10% more physical damage on your first melee hit within 2 seconds of moving at least 1.5 tiles. 6 second cooldown.', 'moveSpeed',
    'A briar-cloaked shadow hound that stalks the gloom behind a split stag-jaw mask.'),
  define('gnarlroot-sentinel', 'Gnarlroot Sentinel', 'forest', 'armor', 'epic',
    { 1: { armorFlat: 1, maxHp: 5 }, 2: { armorFlat: 2, maxHp: 7 }, 3: { armorFlat: 3, maxHp: 10 } },
    'Bark Bastion', 'Take 12% less incoming Shadow and Earth damage before armor while above 40% HP.', 'maxHp',
    'An ancient bark-and-totem colossus stitched together by pulsing golden sap.'),
  define('lanternshade', 'Lanternshade', 'forest', 'accessory', 'rare',
    { 1: { magicAttack: 1, castSpeedPct: 3 }, 2: { magicAttack: 2, castSpeedPct: 5 }, 3: { magicAttack: 3, castSpeedPct: 7 } },
    'Amber Beacon', 'Magic critical hits deal 10% bonus damage against targets below 50% HP. 5 second cooldown.', 'castSpeedPct',
    'A drifting dusk spirit whose caged skull-lantern guides curses straight to fading prey.'),
  define('vaelthorn', 'Vaelthorn, the Antlered Gloam', 'forest', 'helm', 'legendary',
    { 1: { damage: 2, magicAttack: 2, critDamagePct: 4 }, 2: { damage: 3, magicAttack: 3, critDamagePct: 6 }, 3: { damage: 4, magicAttack: 4, critDamagePct: 9 } },
    'Sovereign’s Ember', 'Every 4th damaging hit deals 15% bonus Shadow magic damage and reduces the target’s ATK by 8% for 4 seconds. 6 second cooldown per target.', 'damage',
    'The stag-crowned sovereign of Gloamroot whose burning ribcage core commands every shadow and root.'),
] as const;

export type MonsterCardId = (typeof MONSTER_CARDS)[number]['monsterId'];
const cardsById: ReadonlyMap<string, MonsterCardDef> = new Map(MONSTER_CARDS.map((card) => [card.monsterId, card]));

export function getMonsterCard(id: string): MonsterCardDef | undefined {
  return cardsById.get(id);
}

export function getZoneCards(zone: AlbumZoneId): readonly MonsterCardDef[] {
  return MONSTER_CARDS.filter((c) => c.zone === zone);
}

export const CARD_DROP_CHANCE: Readonly<Record<CardRarity, number>> = {
  rare: 0.00175,
  epic: 0.00075,
  legendary: 0.0005,
};

/** Elevated drop rate for limited boss fights (Crypt MVP, Hollow Regent, Abyssal Reaper Raids). */
export const BOSS_RAID_CARD_DROP_CHANCE = 0.05;

export const CARD_RANKS: readonly CardRank[] = [1, 2, 3];
export const CARD_FUSION_COST = 3;

export const CODEX_RANK_MULTIPLIER: Readonly<Record<CardRank, number>> = {
  1: 1,
  2: 1.5,
  3: 2,
};

export interface KillMilestoneDef {
  kills: number;
  codexXp: number;
  graveMarks: number;
  cyanCrystal: number;
  purpleCrystal: number;
}

export const STANDARD_KILL_MILESTONES: readonly KillMilestoneDef[] = [
  { kills: 10, codexXp: 50, graveMarks: 15, cyanCrystal: 1, purpleCrystal: 0 },
  { kills: 50, codexXp: 150, graveMarks: 35, cyanCrystal: 2, purpleCrystal: 0 },
  { kills: 200, codexXp: 350, graveMarks: 75, cyanCrystal: 4, purpleCrystal: 1 },
];

export const BOSS_KILL_MILESTONES: readonly KillMilestoneDef[] = [
  { kills: 1, codexXp: 150, graveMarks: 25, cyanCrystal: 2, purpleCrystal: 0 },
  { kills: 5, codexXp: 350, graveMarks: 60, cyanCrystal: 4, purpleCrystal: 1 },
  { kills: 20, codexXp: 700, graveMarks: 150, cyanCrystal: 6, purpleCrystal: 3 },
];

export function getKillMilestones(card: MonsterCardDef): readonly KillMilestoneDef[] {
  return card.isBoss ? BOSS_KILL_MILESTONES : STANDARD_KILL_MILESTONES;
}
