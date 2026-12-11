// =============================================================================================
// The Lantern Rite · class gacha config
//
// This is the one file to edit when you change what the Lantern Rite can summon.
//
// ADD A CLASS TO THE POOL
//   1. The class must already be recruitable: its id has to be in SHOP_TROOPS (src/sim/shop.ts).
//   2. Add an entry to GACHA_POOL below with its id, tier, quote and idle art.
//      - art.layers: the class's idle sheets, relative to assets/, drawn bottom to top
//        (e.g. body first, then the hand-and-weapon layer). Only row 0 (the SE facing) is used.
//      - art.frame: one cell's [width, height] in pixels.
//      - art.anchor: the ground point [x, y] inside a cell (from the kit's animation JSON).
//      - art.idleMs: the duration of each idle frame in milliseconds, in playback order.
//   3. Run `npm test`. gacha.test.ts checks that every entry is recruitable and its art exists.
//
// ADD OR CHANGE A BANNER
//   Add an entry to GACHA_BANNERS. A `kind: 'class'` banner features a class from GACHA_POOL. A
//   `kind: 'skin'` banner features a skin from GACHA_SKINS (its Lantern-Born prize) and a rare weapon;
//   its lower tiers give wild materials, enchant stones and common gear (SKIN_BANNER_REWARDS).
//   `background` is an image path relative to assets/ (the loading paintings in ui/loading/maps/,
//   or your own art in ui/gacha/). `focus` is a CSS background-position that keeps the interesting
//   part of the painting in view. Banners show in the order listed; delete an entry to remove one.
//
// All rates, costs and shard amounts are provisional balance values.
// =============================================================================================

export type GachaTierId = 'common' | 'uncommon' | 'rare' | 'mythic';

export interface GachaTierDef {
  /** Name shown on the nameplate and in the rates list. */
  label: string;
  /** Percent chance per summon. The four rates must add up to 100. */
  rate: number;
  /** Soul Shards given instead when the class is already recruited or the roster is full. */
  shards: number;
  /** Bright colour for borders, beacons and light. */
  ui: string;
  /** Dark colour for text on parchment. */
  ink: string;
}

export const GACHA_TIERS: Readonly<Record<GachaTierId, GachaTierDef>> = {
  common: { label: 'Wandering Soul', rate: 60, shards: 5, ui: '#7cd0f8', ink: '#1e5f86' },
  uncommon: { label: 'Bound Spirit', rate: 28, shards: 10, ui: '#b884ff', ink: '#5b2a9a' },
  rare: { label: 'Sworn Hero', rate: 10, shards: 25, ui: '#ffd25e', ink: '#8a5a00' },
  mythic: { label: 'Lantern-Born', rate: 2, shards: 60, ui: '#ff5a50', ink: '#8c1c16' },
};

export const GACHA_TIER_ORDER: readonly GachaTierId[] = ['common', 'uncommon', 'rare', 'mythic'];

export interface GachaClassArt {
  layers: string[];
  frame: [number, number];
  anchor: [number, number];
  idleMs: [number, number, number, number];
}

export interface GachaClassEntry {
  /** Troop id, as in SHOP_TROOPS. */
  id: string;
  tier: GachaTierId;
  /** Spoken when the class appears at the altar. */
  quote: string;
  art: GachaClassArt;
}

const kit = (
  layers: string[], frame: [number, number], anchor: [number, number], idleMs: [number, number, number, number],
): GachaClassArt => ({ layers, frame, anchor, idleMs });

export const GACHA_POOL: readonly GachaClassEntry[] = [
  // ---- Wandering Soul (common)
  {
    id: 'archer', tier: 'common',
    quote: 'Name the target. The arrow is already on its way.',
    art: kit(['characters/archer/archer-cuff-idle-4dir.png', 'characters/archer/archer-hand-bow-idle-4dir.png'],
      [48, 48], [24, 45], [240, 140, 220, 140]),
  },
  {
    id: 'rogue', tier: 'common',
    quote: 'Your coin purse was heavier a moment ago.',
    art: kit(['characters/rogue/modular/rogue-cuff-idle-4dir.png', 'characters/rogue/modular/rogue-hand-gear-idle-4dir.png'],
      [48, 48], [24, 45], [285, 130, 210, 130]),
  },
  {
    id: 'bard', tier: 'common',
    quote: 'Every crypt has an echo. I brought the chorus.',
    art: kit(['generated/character-outlines/bard/modular/bard-cuff-idle-4dir.png', 'generated/character-outlines/bard/modular/bard-hand-gear-idle-4dir.png'],
      [48, 48], [24, 45], [230, 125, 190, 125]),
  },
  {
    id: 'brawler', tier: 'common',
    quote: 'Point me at the biggest one.',
    art: kit(['generated/character-outlines/brawler/modular/brawler-body-idle-4dir.png', 'generated/character-outlines/brawler/modular/brawler-bracers-idle-4dir.png'],
      [48, 48], [24, 45], [135, 110, 100, 130]),
  },

  // ---- Bound Spirit (uncommon)
  {
    id: 'ninja', tier: 'uncommon',
    quote: 'You never heard me arrive. Good.',
    art: kit(['characters/ninja/modular/ninja-cuff-idle-4dir.png', 'characters/ninja/modular/ninja-hand-shuriken-idle-4dir.png'],
      [48, 48], [24, 45], [210, 135, 210, 135]),
  },
  {
    id: 'gunner', tier: 'uncommon',
    quote: 'Powder is dry. Let us make some noise.',
    art: kit(['generated/character-outlines/gunner/modular/gunner-body-idle-4dir.png', 'generated/character-outlines/gunner/modular/gunner-hand-carbine-idle-4dir.png'],
      [64, 56], [32, 49], [170, 140, 180, 140]),
  },
  {
    id: 'crusader', tier: 'uncommon',
    quote: 'Stand behind the shield. I will stand in front of you.',
    art: kit([
      'generated/character-outlines/crusader/modular/crusader-hand-shield-idle-4dir.png',
      'generated/character-outlines/crusader/modular/crusader-body-idle-4dir.png',
      'generated/character-outlines/crusader/modular/crusader-hand-mace-idle-4dir.png',
    ], [64, 56], [32, 49], [200, 120, 180, 120]),
  },
  {
    id: 'merchant', tier: 'uncommon',
    quote: 'Gold first. Glory comes free with it.',
    art: kit(['generated/character-outlines/merchant/modular/merchant-cuff-idle-4dir.png', 'generated/character-outlines/merchant/modular/merchant-hand-axe-idle-4dir.png'],
      [64, 64], [32, 54], [280, 150, 225, 150]),
  },

  // ---- Sworn Hero (rare)
  {
    id: 'alchemist', tier: 'rare',
    quote: 'Do not shake that flask. Actually, go on.',
    art: kit(['characters/alchemist/modular/alchemist-body-idle-4dir.png', 'characters/alchemist/modular/alchemist-hand-flask-idle-4dir.png'],
      [64, 64], [32, 51], [225, 180, 195, 215]),
  },
  {
    id: 'aegis-sage', tier: 'rare',
    quote: 'The ward is written. None of you fall today.',
    art: kit(['characters/aegis-sage/modular/aegis-sage-body-idle-4dir.png', 'characters/aegis-sage/modular/aegis-sage-grimoire-idle-4dir.png'],
      [64, 64], [32, 51], [235, 205, 210, 230]),
  },
  {
    id: 'fencer', tier: 'rare',
    quote: 'En garde. I will be brief, and so will you.',
    art: kit(['characters/fencer/modular/fencer-cuff-idle-4dir.png', 'characters/fencer/modular/fencer-hand-gear-idle-4dir.png'],
      [96, 96], [48, 70], [220, 180, 200, 210]),
  },
  {
    id: 'dragoon', tier: 'rare',
    quote: 'Down from the dark, straight through the line.',
    art: kit(['characters/dragoon/modular/dragoon-body-idle-4dir.png', 'characters/dragoon/modular/dragoon-hand-halberd-idle-4dir.png'],
      [112, 96], [56, 72], [210, 190, 180, 220]),
  },

  // ---- Lantern-Born (mythic)
  {
    id: 'reaper', tier: 'mythic',
    quote: 'I came for the dead. I will stay for the living.',
    art: kit(['characters/reaper/modular/reaper-cuff-idle-4dir.png', 'characters/reaper/modular/reaper-hand-scythe-idle-4dir.png'],
      [88, 88], [44, 66], [240, 140, 210, 150]),
  },
  {
    id: 'samurai', tier: 'mythic',
    quote: 'One draw. One cut. One oath to the lantern.',
    art: kit([
      'characters/samurai/modular/samurai-off-hand-katana-idle-4dir.png',
      'characters/samurai/modular/samurai-body-idle-4dir.png',
      'characters/samurai/modular/samurai-main-hand-katana-idle-4dir.png',
    ], [128, 96], [64, 66], [220, 200, 200, 220]),
  },
];

export type GachaBannerKind = 'class' | 'skin';

interface BannerBase {
  id: string;
  /** Big title on the banner. */
  title: string;
  /** One line under the title. */
  subtitle: string;
  /** Painting behind the banner, relative to assets/ (e.g. 'ui/loading/maps/bossraid.png' or 'ui/gacha/my-art.jpg'). */
  background: string;
  /** CSS background-position for the painting, e.g. '50% 30%'. */
  focus: string;
  /** Grave Marks per single summon and per multi summon. */
  cost: { single: number; multi: number };
}

/** A class banner summons from GACHA_POOL and promotes one class. */
export interface ClassBanner extends BannerBase {
  kind: 'class';
  /** The promoted class. It must be in GACHA_POOL. */
  featured: string;
  /**
   * When a summon lands on the featured class's tier, this is the chance (0–1) that it is the
   * featured class. Otherwise every class of that tier is equally likely, the featured one included.
   */
  rateUp: number;
}

/** A skin banner: its Lantern-Born prize is one skin, the rest are materials, gear and enchant stones. */
export interface SkinBanner extends BannerBase {
  kind: 'skin';
  /** The skin this banner gives at the Lantern-Born tier. It must be in GACHA_SKINS. */
  featured: string;
  /** Equipment id (equipment.config.json) given at the Sworn Hero tier. */
  rareWeapon: string;
}

export type GachaBanner = ClassBanner | SkinBanner;

export const GACHA_BANNERS: readonly GachaBanner[] = [
  {
    kind: 'skin',
    id: 'raijin-samurai-skin',
    title: 'Raijin Storm',
    subtitle: 'Thunder answers the blade. Summon the Raijin Samurai skin.',
    featured: 'raijin-samurai',
    rareWeapon: 'twin-edge-wakizashi-blade',
    background: 'ui/gacha/raijin-storm-shrine.jpg',
    focus: '62% 45%',
    cost: { single: 30, multi: 270 },
  },
  {
    kind: 'skin',
    id: 'lich-reaper-skin',
    title: 'Lich of the Hollow Moon',
    subtitle: 'The grave keeps what it reaps. Summon the Lich Reaper skin.',
    featured: 'lich-reaper',
    rareWeapon: 'bog-moss-bone-harvester',
    background: 'ui/gacha/lich-moonlit-graveyard.jpg',
    focus: '62% 50%',
    cost: { single: 30, multi: 270 },
  },
  {
    kind: 'class',
    id: 'reaper-harvest',
    title: 'Harvest of Souls',
    subtitle: 'The Reaper answers the lantern more often.',
    featured: 'reaper',
    background: 'ui/loading/maps/bossraid.png',
    focus: '50% 35%',
    rateUp: 0.5,
    cost: { single: 30, multi: 270 },
  },
  {
    kind: 'class',
    id: 'samurai-oath',
    title: 'Oath of the Frost Blade',
    subtitle: 'The Samurai answers the lantern more often.',
    featured: 'samurai',
    background: 'ui/loading/maps/frostveil.png',
    focus: '50% 40%',
    rateUp: 0.5,
    cost: { single: 30, multi: 270 },
  },
  {
    kind: 'class',
    id: 'dragoon-sky',
    title: 'Dragoon Ascendant',
    subtitle: 'The Dragoon answers the lantern more often.',
    featured: 'dragoon',
    background: 'ui/loading/maps/steppe.png',
    focus: '50% 30%',
    rateUp: 0.5,
    cost: { single: 30, multi: 270 },
  },
];

// ---------------------------------------------------------------------------------------------
// SKINS
//
// ADD A SKIN
//   1. Put its sheets in assets/characters/<class>/skins/<skin-id>/modular/, named
//      <skin-id>-<layer>-<action>-4dir.png, with the same cells and clips as the class's own sheets.
//   2. Add an entry to GACHA_SKINS. `replaces` lists the class layers the skin redraws ('body',
//      'cuff'); every other layer, such as the weapon, stays the class's own.
//   3. Add a skin banner above that features it.
//   Only the Samurai (body) and the Reaper (cuff) can wear skins in game so far; see SKINNABLE_LAYERS
//   in src/game/assets.ts to add another class.

export interface GachaSkinEntry {
  id: string;
  /** The troop that wears it. */
  classId: string;
  name: string;
  quote: string;
  /** Class layers the skin's own sheets replace. */
  replaces: ('body' | 'cuff')[];
  /** Idle art for the altar and the banner, drawn in this order (skin layers and the class's weapon). */
  art: GachaClassArt;
}

export const GACHA_SKINS: readonly GachaSkinEntry[] = [
  {
    id: 'raijin-samurai',
    classId: 'samurai',
    name: 'Raijin Samurai',
    quote: 'The storm draws first. I only finish the cut.',
    replaces: ['body'],
    art: kit([
      'characters/samurai/modular/samurai-off-hand-katana-idle-4dir.png',
      'characters/samurai/skins/raijin-samurai/modular/raijin-samurai-body-idle-4dir.png',
      'characters/samurai/modular/samurai-main-hand-katana-idle-4dir.png',
    ], [128, 96], [64, 66], [220, 200, 200, 220]),
  },
  {
    id: 'lich-reaper',
    classId: 'reaper',
    name: 'Lich Reaper',
    quote: 'Death was a door. I came back through it.',
    replaces: ['cuff', 'body'],
    art: kit([
      'characters/reaper/skins/lich-reaper/modular/lich-reaper-cuff-idle-4dir.png',
      'characters/reaper/modular/reaper-hand-scythe-idle-4dir.png',
    ], [88, 88], [44, 66], [240, 140, 210, 150]),
  },
];

/** What each tier gives on a skin banner. The rates must add up to 100. */
export const SKIN_BANNER_TIERS: Readonly<Record<GachaTierId, { label: string; rate: number }>> = {
  common: { label: 'Wild Spoils', rate: 60 },
  uncommon: { label: 'Forged Find', rate: 28 },
  rare: { label: 'Signature Weapon', rate: 10 },
  mythic: { label: 'Legend Skin', rate: 2 },
};

export const SKIN_BANNER_REWARDS = {
  /** Wandering-tier materials (wild monster drops, item ids) and how many come at once. */
  materials: [
    'rich-loam', 'earthen-gel', 'gnarled-bark', 'sprout-moss', 'tanned-wing-leather', 'tufted-bat-fur',
    'coarse-savanna-pelt', 'cracked-chitin-plate', 'sun-baked-sand-core',
    'spotted-cap', 'hardened-shelf-fungus', 'glowing-spore-sac',
    'frosted-wolf-pelt', 'glacial-ice-shard', 'chilled-essence',
  ],
  materialQty: [2, 4] as [number, number],
  /** Share (0–1) of Forged Finds that are enchant stones; the rest are a random common equipment piece. */
  stoneShare: 0.5,
  stones: ['verdant-rune-stone', 'sunscar-ember-stone', 'mirewood-bog-stone', 'frostveil-glacial-stone'],
  stoneQty: [1, 2] as [number, number],
};

export const GACHA_RULES = {
  /** The summon that fills the lantern (this many summons without a Sworn Hero or better) is one. */
  pityAt: 40,
  /** Tier odds for a pity summon, in percent. */
  pityRates: { rare: 85, mythic: 15 } as Readonly<Partial<Record<GachaTierId, number>>>,
  /** Summons in a multi summon. */
  multiCount: 10,
  /** A multi summon always includes at least one result of this tier or better. */
  multiFloor: 'uncommon' as GachaTierId,
};
