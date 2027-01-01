// Pure simulation/data layer for the beginner-friendly Adventure Guide mini-wiki.
// Aggregates live data from characters, troops, skills, monsters, maps, dungeons,
// equipment, forging, shop, and quests so the wiki stays in sync with gameplay.
// No Phaser or DOM dependencies.

import { FORGE_RECIPES } from './blacksmith';
import { CHARACTERS, type CharacterId, type Role } from './characters';
import { DUNGEON_NAME, LEVELS } from './dungeon';
import {
  ELEMENT_LABELS,
  ELEMENT_TABLE,
  ELEMENTS,
  type Element,
} from './elements';
import {
  canTroopEquip,
  EQUIP_RARITY_LABELS,
  EQUIP_SLOT_LABELS,
  EQUIPMENT,
  EQUIPMENT_BY_ID,
  formatEquipClassRestriction,
  formatEquipStats,
  isAmmoSlotSupported,
  type EquipKind,
  type EquipRarity,
  type EquipSlot,
  type EquipmentDef,
} from './equipment';
import { FIELD_LEGENDARY_MIN_STAGE } from './equipmentDrops';
import { FEATURE_GATES, type MapFeatureId } from './featureGates';
import { LANTERN_QUEST_NPCS, LANTERN_QUESTS, type LanternQuestNpc } from './lanternQuests';
import { MAPS } from './maps';
import { MONSTERS, type MonsterDef, type MonsterKind } from './monsters';
import { isWildMap, MAP_NAMES, type MapId } from './overworld';
import { ATTRIBUTES, type Attribute } from './progression';
import { SHOP_CATALOG, SHOP_CURRENCY_LABELS } from './shopCatalog';
import { formatSkillCooldown, skillsForTroop, type SkillDef } from './skills';
import { ATTRIBUTE_INFO, attributeMilestone } from './troops';

export type GuideTabId = 'basics' | 'npcs' | 'monsters' | 'equipment' | 'maps' | 'classes';

export interface GuideTabDef {
  id: GuideTabId;
  label: string;
  shortLabel: string;
}

export const GUIDE_TABS: readonly GuideTabDef[] = [
  { id: 'basics', label: 'Basics', shortLabel: 'Basics' },
  { id: 'npcs', label: 'NPCs', shortLabel: 'NPCs' },
  { id: 'monsters', label: 'Monsters', shortLabel: 'Monsters' },
  { id: 'equipment', label: 'Equipment', shortLabel: 'Gear' },
  { id: 'maps', label: 'Maps', shortLabel: 'Maps' },
  { id: 'classes', label: 'Classes', shortLabel: 'Classes' },
];

// ---------------------------------------------------------------------------
// 1. BASICS
// ---------------------------------------------------------------------------

export interface GuideBasicTopic {
  id: string;
  title: string;
  subtitle: string;
  summary: string;
  bullets: readonly string[];
  kind: 'overview' | 'attributes' | 'elements' | 'roles' | 'progression';
}

export const GUIDE_BASICS: readonly GuideBasicTopic[] = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    subtitle: 'Your first steps in The Last Lantern',
    kind: 'overview',
    summary:
      'Build a party of up to 6 adventurers, battle monsters across wild regions and The Crypt, gather materials with town workers, and upgrade your gear and skills.',
    bullets: [
      'Follow the Adventurer’s Journal (📜) to unlock new regions, party slots, crafting stations, and features.',
      'Your party fights automatically in combat — focus on building strong formations, upgrading skills, and equipping elemental gear.',
      'Visit Lanternhold Town to talk to quest NPCs, forge weapons at the Blacksmith, brew potions at the Alchemy House, and assign workers.',
      'Earn Grave Marks from quests and Crypt clears, and Gold from battles and selling loot at the Tool Shop.',
    ],
  },
  {
    id: 'party-roles',
    title: 'Party Roles & Formation',
    subtitle: 'Melee, Ranged, and Mage fundamentals',
    kind: 'roles',
    summary:
      'Every playable class belongs to one of three roles. Mixing frontline tanks with backline damage and healing makes tough fights much easier.',
    bullets: [
      'Melee (Frontline): High HP and close-range strikes. Place them in front of your formation to absorb hits. Scale best with STR & VIT.',
      'Ranged (Backline): Fast physical attacks from afar. Archer and Gunner can also equip Ammunition for elemental damage. Scale best with DEX & AGI.',
      'Mage (Backline): Powerful spells, area damage, healing, and shields. Scale best with INT & DEX (for faster Cast Speed).',
      'Open My Party anytime in Home or Town to rearrange your formation or swap reserve classes.',
    ],
  },
  {
    id: 'attributes-guide',
    title: 'Attributes & Milestones',
    subtitle: 'What STR, AGI, VIT, DEX, INT, and LUK do',
    kind: 'attributes',
    summary:
      'Leveling up grants attribute points. Investing in the right stats for your class also unlocks bonus milestone power every 5 or 10 points.',
    bullets: [
      'Every 5 points in STR (melee ATK), INT (MATK), or DEX (ranged ATK / mage Cast Speed) grants a big milestone spike.',
      'Every 10 points in VIT (+2% Max HP), AGI (+1.5% Attack Speed), or LUK (+3% Crit Chance) grants a milestone bonus.',
      'Check the Classes tab to see the recommended attributes for each individual class.',
    ],
  },
  {
    id: 'elements-guide',
    title: 'Elemental Matchups',
    subtitle: 'Deal up to 175% damage by matching elements',
    kind: 'elements',
    summary:
      'Monsters and armor have defensive elements, while weapons, ammo, and skills carry attacking elements. Hitting a weakness dramatically speeds up hunts!',
    bullets: [
      'Core quartet: Wind beats Water (175%), Water beats Fire (150%), Fire beats Earth (150%), Earth beats Wind (150%).',
      'Holy & Shadow: Holy deals 150% to Undead and 125% to Shadow. Shadow deals 125% to Holy.',
      'Neutral weapons take on their endowed element; armor determines which element your troop resists.',
      'Check any Monster in the Monsters tab to see its exact Weaknesses and Resistances.',
    ],
  },
  {
    id: 'gear-and-upgrades',
    title: 'Gear, Forging & Growth',
    subtitle: 'How to get stronger between regions',
    kind: 'progression',
    summary:
      'When monsters start hitting too hard or fights take too long, use these reliable upgrade paths before pushing deeper.',
    bullets: [
      'Equipment Drops: Hunt Wild Field stages 01–03 for Common/Rare gear, and stages 04–05 (plus Field Bosses) for Legendary gear.',
      'Blacksmith Forgery: Craft guaranteed class gear with materials from monsters and workers, and temper gear up to +5 safely.',
      'Skills: Level up skills in My Party using Crystals from The Crypt and Mining Site — each level adds +15% skill power.',
      'Workers & Alchemy: Hire workers to gather herbs, wood, and ore passively, then brew potions at the Alchemy House.',
    ],
  },
];

export interface GuideAttributeRow {
  key: Attribute;
  short: string;
  name: string;
  effect: string;
  milestoneSummary: string;
}

export function getGuideAttributes(): readonly GuideAttributeRow[] {
  return ATTRIBUTES.map((key) => {
    const info = ATTRIBUTE_INFO[key];
    let milestoneSummary = '';
    if (key === 'str') {
      milestoneSummary = 'Every 5 pts: +10 ATK (Melee) / +5 ATK (Other)';
    } else if (key === 'dex') {
      milestoneSummary = 'Every 5 pts: +10 ATK (Ranged) / +10% Cast Speed (Mage)';
    } else {
      const m = attributeMilestone(key, 'melee');
      milestoneSummary = m ? `Every ${m.every} pts: +${m.gain}${m.unit.startsWith('%') ? '' : ' '}${m.unit}` : '—';
    }
    return {
      key,
      short: info.short,
      name: info.name,
      effect: info.effect,
      milestoneSummary,
    };
  });
}

export interface GuideElementMatchup {
  element: Element;
  label: string;
  weakTo: readonly { element: Element; pct: number }[];
  resists: readonly { element: Element; pct: number }[];
}

export function getElementMatchups(target: Element): GuideElementMatchup {
  const row = ELEMENT_TABLE[target];
  const weakTo: { element: Element; pct: number }[] = [];
  const resists: { element: Element; pct: number }[] = [];
  for (const atk of ELEMENTS) {
    const pct = row[atk];
    if (pct > 100) weakTo.push({ element: atk, pct });
    else if (pct < 100) resists.push({ element: atk, pct });
  }
  weakTo.sort((a, b) => b.pct - a.pct);
  resists.sort((a, b) => a.pct - b.pct);
  return {
    element: target,
    label: ELEMENT_LABELS[target],
    weakTo,
    resists,
  };
}

export function getAllElementMatchups(): readonly GuideElementMatchup[] {
  return ELEMENTS.map(getElementMatchups);
}

// ---------------------------------------------------------------------------
// 2. NPCS & TOWN SERVICES
// ---------------------------------------------------------------------------

export type GuideNpcCategory = 'quest' | 'service';

export interface GuideNpcQuestSummary {
  id: string;
  title: string;
  description: string;
  objectiveLabel: string;
  rewardLabel: string;
  isHard: boolean;
}

export interface GuideNpcEntry {
  id: string;
  name: string;
  category: GuideNpcCategory;
  roleLabel: string;
  locationMapId: MapId | 'crypt';
  locationName: string;
  landmark: string;
  summary: string;
  tips: readonly string[];
  services: readonly string[];
  quests: readonly GuideNpcQuestSummary[];
  artKey: 'apothecary' | 'keeper' | 'blacksmith' | 'scout' | 'tool-shop' | 'alchemy' | 'enchant' | 'shop' | 'summon';
}

function formatQuestRewards(q: (typeof LANTERN_QUESTS)[number]): string {
  const parts: string[] = [];
  if (q.reward.marks) parts.push(`${q.reward.marks} Grave Marks`);
  if (q.reward.cyan) parts.push(`${q.reward.cyan} Cyan Crystal${q.reward.cyan > 1 ? 's' : ''}`);
  if (q.reward.equipment) {
    const eq = EQUIPMENT_BY_ID[q.reward.equipment];
    parts.push(eq ? eq.name : q.reward.equipment);
  }
  if (q.reward.item) parts.push(q.reward.item.replace(/-/g, ' '));
  if (q.reward.choice) {
    const eq = EQUIPMENT_BY_ID[q.reward.choice.equipment];
    parts.push(`Choice: ${eq ? eq.name : q.reward.choice.equipment} or ${q.reward.choice.purple} Purple Crystals`);
  }
  return parts.join(' · ');
}

function questsForNpc(npcId: LanternQuestNpc): GuideNpcQuestSummary[] {
  return LANTERN_QUESTS.filter((q) => q.npc === npcId).map((q) => ({
    id: q.id,
    title: q.title,
    description: q.description,
    objectiveLabel:
      q.objective.kind === 'hunt'
        ? `Defeat ${q.objective.target} ${q.objective.label}`
        : `Deliver ${q.objective.goods.map((g) => `${g.target} ${g.label}`).join(' & ')}${q.objective.cryptLevel ? ` + Clear Crypt 1-${q.objective.cryptLevel}` : ''}`,
    rewardLabel: formatQuestRewards(q),
    isHard: q.category === 'Hard',
  }));
}

export function getGuideNpcs(): readonly GuideNpcEntry[] {
  return [
    {
      id: 'lantern-scout',
      name: LANTERN_QUEST_NPCS['lantern-scout'].name,
      category: 'quest',
      roleLabel: 'Story & Patrol Quest NPC',
      locationMapId: 'town',
      locationName: MAP_NAMES.town,
      landmark: LANTERN_QUEST_NPCS['lantern-scout'].landmark,
      summary:
        'Your first guide inside Lanternhold Town. Speaking with the Gate Scout unlocks Emberstead Fields, the Shop, Summoning, and the Monster Album.',
      tips: [
        'Talk to the Gate Scout as soon as you enter Lanternhold to unlock early core features.',
        'Return after clearing Emberstead stages to claim extra Grave Marks from patrol quests.',
      ],
      services: ['Main Story Progression', 'Emberstead Patrol Quests'],
      quests: questsForNpc('lantern-scout'),
      artKey: 'scout',
    },
    {
      id: 'lanternhold-apothecary',
      name: LANTERN_QUEST_NPCS['lanternhold-apothecary'].name,
      category: 'quest',
      roleLabel: 'Herbalist & Delivery Quest NPC',
      locationMapId: 'town',
      locationName: MAP_NAMES.town,
      landmark: LANTERN_QUEST_NPCS['lanternhold-apothecary'].landmark,
      summary:
        'Tends the herb fields south of the Lanternhold river. Offers beginner-friendly gathering quests that reward Grave Marks, Cyan Crystals, and healing potions.',
      tips: [
        'Assign town workers to the Herb Field and River Bank to gather Red Herbs, Blue Herbs, and Salmon effortlessly.',
      ],
      services: ['Herb & Fishing Quests', 'Potion Rewards'],
      quests: questsForNpc('lanternhold-apothecary'),
      artKey: 'apothecary',
    },
    {
      id: 'lanternhold-lantern-keeper',
      name: LANTERN_QUEST_NPCS['lanternhold-lantern-keeper'].name,
      category: 'quest',
      roleLabel: 'Bridge Watch Quest NPC',
      locationMapId: 'town',
      locationName: MAP_NAMES.town,
      landmark: LANTERN_QUEST_NPCS['lanternhold-lantern-keeper'].landmark,
      summary:
        'Keeps the bridge crossing lit south of the river. Offers both a starter wood delivery quest (rewarding an Iron Cap) and a harder Crypt Skeleton hunt.',
      tips: [
        'Complete "Crates for the Bridge" early for a free Iron Cap helm.',
        'Save "Keep the Crossing Lit" until your party comfortably clears Emberstead Fields 03–04.',
      ],
      services: ['Lumber Delivery Quest', 'Hard Hunt Bounty'],
      quests: questsForNpc('lanternhold-lantern-keeper'),
      artKey: 'keeper',
    },
    {
      id: 'lanternhold-blacksmith',
      name: LANTERN_QUEST_NPCS['lanternhold-blacksmith'].name,
      category: 'quest',
      roleLabel: 'Master Smith & Quest NPC',
      locationMapId: 'town',
      locationName: MAP_NAMES.town,
      landmark: LANTERN_QUEST_NPCS['lanternhold-blacksmith'].landmark,
      summary:
        'Stands outside the Blacksmith Forgery. Offers a Hard Crypt quest that lets you choose between Crypt Mail armor or Purple Crystals.',
      tips: [
        'Accept "Mail for the Watch" before entering The Crypt so your floor 1-2 clear counts immediately.',
      ],
      services: ['Hard Crypt Quest', 'Armor or Crystal Choice Reward'],
      quests: questsForNpc('lanternhold-blacksmith'),
      artKey: 'blacksmith',
    },
    {
      id: 'service-blacksmith',
      name: 'Blacksmith Forgery',
      category: 'service',
      roleLabel: 'Crafting, Tempering & Salvage',
      locationMapId: 'town',
      locationName: MAP_NAMES.town,
      landmark: 'South civic plaza (also in Steppe & Frostveil Towns)',
      summary:
        'Forge reliable Tier 1–3 weapons and armor using monster parts and worker lumber/ore, temper gear up to +5 with pity protection, or salvage spare items.',
      tips: [
        'Tempering never destroys your gear on failure — failed attempts build pity toward guaranteed success.',
        'Check the Equipment tab to see which gear can be forged here.',
      ],
      services: ['Tier 1–3 Gear Forging', '+1 to +5 Safe Tempering', 'Spare Gear Salvage'],
      quests: [],
      artKey: 'blacksmith',
    },
    {
      id: 'service-tool-shop',
      name: 'Tool Shop',
      category: 'service',
      roleLabel: 'Loot Merchant & Supplies',
      locationMapId: 'town',
      locationName: MAP_NAMES.town,
      landmark: 'South civic plaza (also in Steppe & Frostveil Towns)',
      summary:
        'Sell unwanted monster drops and spare equipment for Gold, or stock up on basic adventure supplies.',
      tips: [
        'Keep monster parts like Rusted Scrap, Chipped Bone, and Slime Gel if you plan to forge gear at the Blacksmith.',
      ],
      services: ['Sell Monster Drops for Gold', 'Sell Spare Equipment'],
      quests: [],
      artKey: 'tool-shop',
    },
    {
      id: 'service-alchemy',
      name: 'Alchemy House',
      category: 'service',
      roleLabel: 'Potion Brewing',
      locationMapId: 'town',
      locationName: MAP_NAMES.town,
      landmark: 'Lanternhold Town plaza',
      summary:
        'Turn gathered Red Herbs, Blue Herbs, and monster reagents into healing vials and combat elixirs.',
      tips: [
        'Keep workers farming herbs in Lanternhold so you always have potion ingredients ready for bosses.',
      ],
      services: ['Brew Healing & Mana Potions', 'Brew Combat Buff Elixirs'],
      quests: [],
      artKey: 'alchemy',
    },
    {
      id: 'service-enchant',
      name: 'Arcane Enchanting Altar',
      category: 'service',
      roleLabel: 'Weapon Affix Enchanting',
      locationMapId: 'town',
      locationName: MAP_NAMES.town,
      landmark: 'Accessible via the HUD Enchanting button',
      summary:
        'Imbue weapons with bonus affixes using Rune Stones dropped by monsters and bosses.',
      tips: [
        'Wait until you have a Rare or Legendary weapon before spending your rarer Rune Stones.',
      ],
      services: ['Roll Weapon Bonus Affixes', 'Upgrade Combat Power'],
      quests: [],
      artKey: 'enchant',
    },
    {
      id: 'service-shop',
      name: 'Lanternhold Shop',
      category: 'service',
      roleLabel: 'Classes, Workers, Gear & Manuals',
      locationMapId: 'town',
      locationName: MAP_NAMES.town,
      landmark: 'Accessible via the HUD Shop button',
      summary:
        'Recruit new classes, hire worker shift contracts, buy starter equipment, stock crafting materials, or purchase EXP & Drop Rate Manuals.',
      tips: [
        'EXP and Drop Rate Manuals only tick down while fighting in Wild Fields — great value when grinding.',
      ],
      services: ['Recruit Classes', 'Hire Workers', 'Buy Starter Gear & Materials', 'EXP & Drop Manuals'],
      quests: [],
      artKey: 'shop',
    },
    {
      id: 'service-summon',
      name: 'Lantern Rite (Summon)',
      category: 'service',
      roleLabel: 'Hero Recruitment Rite',
      locationMapId: 'town',
      locationName: MAP_NAMES.town,
      landmark: 'Accessible via the HUD Summon button',
      summary:
        'Perform the Lantern Rite to recruit additional classes into your roster and expand your party options.',
      tips: [
        'Check the Classes tab to see which classes complement your current frontline and backline.',
      ],
      services: ['Recruit New Classes', 'Expand Party Roster'],
      quests: [],
      artKey: 'summon',
    },
  ];
}

// ---------------------------------------------------------------------------
// 3. MONSTERS
// ---------------------------------------------------------------------------

export type GuideMonsterCategory = 'field' | 'boss' | 'crypt';

export interface GuideMonsterLocation {
  mapId: MapId | 'crypt';
  mapName: string;
  detail: string;
}

export interface GuideMonsterDrop {
  itemId: string;
  name: string;
  rarity: string;
  dropRatePct: string;
  qtyLabel: string;
  isEquipment: boolean;
}

export interface GuideMonsterEntry {
  id: MonsterKind;
  name: string;
  category: GuideMonsterCategory;
  isBoss: boolean;
  element: Element;
  attackElement: Element;
  weakTo: readonly { element: Element; pct: number }[];
  resists: readonly { element: Element; pct: number }[];
  exp: number;
  maxHp: number;
  damage: number;
  magicAttack: number;
  def: number;
  mdef: number;
  range: number;
  moveSpeed: number;
  locations: readonly GuideMonsterLocation[];
  drops: readonly GuideMonsterDrop[];
  hasFieldEquipPool: boolean;
}

const SKIP_MONSTERS = new Set<MonsterKind>(['tutorial-earthlime', 'tutorial-earthliar']);

function formatPct(rate: number): string {
  const pct = rate * 100;
  if (pct >= 10) return `${Math.round(pct)}%`;
  if (pct >= 1) return `${pct.toFixed(1).replace(/\.0$/, '')}%`;
  return `${pct.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}%`;
}

export function getGuideMonsters(): readonly GuideMonsterEntry[] {
  const result: GuideMonsterEntry[] = [];

  for (const [rawId, entry] of Object.entries(MONSTERS) as [MonsterKind, MonsterDef][]) {
    if (SKIP_MONSTERS.has(rawId)) continue;

    const locations: GuideMonsterLocation[] = [];
    let onWildField = false;
    let inCrypt = false;

    for (const mapCfg of Object.values(MAPS)) {
      if (mapCfg.id === 'tutorial') continue;
      const normalSpawn = mapCfg.monsters.find((m) => m.kind === rawId);
      if (normalSpawn) {
        onWildField = onWildField || isWildMap(mapCfg.id);
        locations.push({
          mapId: mapCfg.id,
          mapName: MAP_NAMES[mapCfg.id] ?? mapCfg.name,
          detail: `Base Lv. ${entry.level}`,
        });
      }
      const bossSpawn = mapCfg.bosses.find((b) => b.kind === rawId);
      if (bossSpawn) {
        onWildField = onWildField || isWildMap(mapCfg.id);
        locations.push({
          mapId: mapCfg.id,
          mapName: MAP_NAMES[mapCfg.id] ?? mapCfg.name,
          detail: `Field Boss · Lv. ${entry.level}`,
        });
      }
    }

    const cryptFloors: number[] = [];
    for (const lvl of LEVELS) {
      const inGroups = lvl.groups.some((g) => g.kinds.includes(rawId));
      const isFloorBoss = lvl.boss.kind === rawId;
      if (inGroups || isFloorBoss) {
        cryptFloors.push(lvl.level);
        inCrypt = true;
      }
    }
    if (cryptFloors.length > 0) {
      const floorText =
        cryptFloors.length === 1
          ? `Floor 1-${cryptFloors[0]}`
          : `Floors 1-${cryptFloors[0]} to 1-${cryptFloors[cryptFloors.length - 1]}`;
      locations.push({
        mapId: 'crypt',
        mapName: DUNGEON_NAME,
        detail: floorText,
      });
    }

    const element: Element = entry.base.element ?? 'neutral';
    const attackElement: Element = entry.base.attackElement ?? element;
    const matchups = getElementMatchups(element);

    const category: GuideMonsterCategory = entry.isBoss
      ? 'boss'
      : inCrypt && !onWildField
        ? 'crypt'
        : 'field';

    const drops: GuideMonsterDrop[] = entry.drops.map((d) => ({
      itemId: d.itemId,
      name: d.name,
      rarity: d.rarity,
      dropRatePct: formatPct(d.dropRate),
      qtyLabel: d.minQty === d.maxQty ? `×${d.minQty}` : `×${d.minQty}–${d.maxQty}`,
      isEquipment: Boolean(EQUIPMENT_BY_ID[d.itemId]),
    }));

    result.push({
      id: rawId,
      name: entry.name,
      category,
      isBoss: Boolean(entry.isBoss),
      element,
      attackElement,
      weakTo: matchups.weakTo,
      resists: matchups.resists,
      exp: entry.exp,
      maxHp: entry.base.maxHp,
      damage: entry.base.damage,
      magicAttack: entry.base.magicAttack,
      def: entry.base.def ?? 0,
      mdef: entry.base.mdef ?? 0,
      range: entry.base.range,
      moveSpeed: entry.base.moveSpeed,
      locations,
      drops,
      hasFieldEquipPool: onWildField,
    });
  }

  // Sort: Field monsters first, then Crypt, then Bosses; alphabetical within group
  const order: Record<GuideMonsterCategory, number> = { field: 0, crypt: 1, boss: 2 };
  result.sort((a, b) => order[a.category] - order[b.category] || a.name.localeCompare(b.name));
  return result;
}

// ---------------------------------------------------------------------------
// 4. EQUIPMENT (PER CLASS)
// ---------------------------------------------------------------------------

export interface GuideEquipSource {
  kind: 'shop' | 'forge' | 'monster' | 'field-pool';
  label: string;
  detail: string;
  targetTab?: GuideTabId;
  targetId?: string;
}

export interface GuideEquipmentEntry {
  id: string;
  name: string;
  kind: EquipKind;
  kindLabel: string;
  rarity: EquipRarity;
  rarityLabel: string;
  description: string;
  element?: Element;
  statsSummary: string;
  restrictionLabel: string;
  usableByClasses: readonly CharacterId[];
  sources: readonly GuideEquipSource[];
  def: EquipmentDef;
}

const SHOP_EQUIP_OFFERS = new Map(
  SHOP_CATALOG.filter((o) => o.category === 'Equipments').map((o) => [o.id, o]),
);

const FORGE_BY_ITEM = new Map(FORGE_RECIPES.map((r) => [r.itemId, r]));

const MONSTER_DROPS_BY_ITEM = new Map<string, { monsterId: MonsterKind; monsterName: string; dropRate: number }[]>();
for (const [mId, mEntry] of Object.entries(MONSTERS) as [MonsterKind, MonsterDef][]) {
  if (SKIP_MONSTERS.has(mId)) continue;
  for (const drop of mEntry.drops) {
    if (!EQUIPMENT_BY_ID[drop.itemId]) continue;
    const list = MONSTER_DROPS_BY_ITEM.get(drop.itemId) ?? [];
    list.push({ monsterId: mId, monsterName: mEntry.name, dropRate: drop.dropRate });
    MONSTER_DROPS_BY_ITEM.set(drop.itemId, list);
  }
}

const ALL_CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[];

function equipKindToTestSlot(kind: EquipKind): EquipSlot {
  return kind === 'accessory' ? 'accessory1' : kind;
}

export function canClassUseEquipment(classId: CharacterId, item: EquipmentDef): boolean {
  const charDef = CHARACTERS[classId];
  if (!charDef) return false;
  return canTroopEquip(classId, charDef.role, equipKindToTestSlot(item.kind), item);
}

let cachedEquipment: readonly GuideEquipmentEntry[] | null = null;

export function getGuideEquipment(): readonly GuideEquipmentEntry[] {
  if (cachedEquipment) return cachedEquipment;

  const rarityOrder: Record<EquipRarity, number> = { common: 0, rare: 1, legendary: 2, mythic: 3 };
  const kindOrder: Record<EquipKind, number> = {
    weapon: 0,
    ammo: 1,
    helm: 2,
    armor: 3,
    boots: 4,
    accessory: 5,
  };

  const entries: GuideEquipmentEntry[] = EQUIPMENT.map((item) => {
    const usableByClasses = ALL_CHARACTER_IDS.filter((cid) => canClassUseEquipment(cid, item));
    const sources: GuideEquipSource[] = [];

    const shopOffer = SHOP_EQUIP_OFFERS.get(item.id);
    if (shopOffer) {
      sources.push({
        kind: 'shop',
        label: 'Lanternhold Shop',
        detail: `${shopOffer.price} ${SHOP_CURRENCY_LABELS[shopOffer.currency]}`,
        targetTab: 'npcs',
        targetId: 'service-shop',
      });
    }

    const forge = FORGE_BY_ITEM.get(item.id);
    if (forge) {
      sources.push({
        kind: 'forge',
        label: 'Blacksmith Forgery',
        detail: `Tier ${forge.tier} · ${forge.baseSuccessPct}% base (${forge.gold} Gold + materials)`,
        targetTab: 'npcs',
        targetId: 'service-blacksmith',
      });
    }

    const monsterDrops = MONSTER_DROPS_BY_ITEM.get(item.id);
    if (monsterDrops) {
      for (const md of monsterDrops) {
        sources.push({
          kind: 'monster',
          label: md.monsterName,
          detail: `${formatPct(md.dropRate)} direct drop`,
          targetTab: 'monsters',
          targetId: md.monsterId,
        });
      }
    }

    if (item.rarity === 'common' || item.rarity === 'rare') {
      sources.push({
        kind: 'field-pool',
        label: 'Wild Field Monster Pool',
        detail: `Drops from any Wild Field monster (Stages 01–05; 5× rate on Field Bosses)`,
        targetTab: 'maps',
        targetId: 'fields',
      });
    } else if (item.rarity === 'legendary') {
      sources.push({
        kind: 'field-pool',
        label: 'High-Stage Wild Fields & Bosses',
        detail: `Drops on Wild Field Stages 0${FIELD_LEGENDARY_MIN_STAGE}–05 & Field Bosses`,
        targetTab: 'maps',
        targetId: 'steppe',
      });
    } else if (item.rarity === 'mythic') {
      sources.push({
        kind: 'field-pool',
        label: 'Endgame Bosses & Raids',
        detail: 'Rare reward from high-tier Boss Raids and endgame encounters',
        targetTab: 'maps',
        targetId: 'crypt',
      });
    }

    const kindLabel = item.kind === 'accessory' ? 'Accessory' : EQUIP_SLOT_LABELS[item.kind];

    return {
      id: item.id,
      name: item.name,
      kind: item.kind,
      kindLabel,
      rarity: item.rarity,
      rarityLabel: EQUIP_RARITY_LABELS[item.rarity],
      description: item.description,
      element: item.element,
      statsSummary: formatEquipStats(item.stats),
      restrictionLabel: formatEquipClassRestriction(item) ?? (item.kind === 'ammo' ? 'Archer / Gunner only' : 'All classes'),
      usableByClasses,
      sources,
      def: item,
    };
  });

  entries.sort(
    (a, b) =>
      kindOrder[a.kind] - kindOrder[b.kind] ||
      rarityOrder[a.rarity] - rarityOrder[b.rarity] ||
      a.name.localeCompare(b.name),
  );
  cachedEquipment = entries;
  return entries;
}

export function filterGuideEquipment(opts: {
  classId?: CharacterId | 'all';
  kind?: EquipKind | 'all';
  rarity?: EquipRarity | 'all';
  query?: string;
}): readonly GuideEquipmentEntry[] {
  const all = getGuideEquipment();
  const q = (opts.query ?? '').trim().toLowerCase();
  return all.filter((item) => {
    if (opts.classId && opts.classId !== 'all' && !item.usableByClasses.includes(opts.classId)) return false;
    if (opts.kind && opts.kind !== 'all' && item.kind !== opts.kind) return false;
    if (opts.rarity && opts.rarity !== 'all' && item.rarity !== opts.rarity) return false;
    if (q) {
      const hay = `${item.name} ${item.kindLabel} ${item.rarityLabel} ${item.statsSummary} ${item.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// ---------------------------------------------------------------------------
// 5. MAPS
// ---------------------------------------------------------------------------

export type GuideMapKind = 'town' | 'wilds' | 'dungeon' | 'gathering';

export interface GuideMapEntry {
  id: MapId | 'crypt';
  name: string;
  kind: GuideMapKind;
  kindLabel: string;
  featureId: MapFeatureId;
  recommendedLevel: string;
  unlockRequirement: string;
  summary: string;
  tips: readonly string[];
  monsters: readonly { id: MonsterKind; name: string; level: number; isBoss: boolean }[];
  npcs: readonly { id: string; name: string }[];
}

const MAP_METADATA: Record<
  Exclude<MapId, 'tutorial'> | 'crypt',
  { kind: GuideMapKind; recommendedLevel: string; summary: string; tips: readonly string[] }
> = {
  town: {
    kind: 'town',
    recommendedLevel: 'Safe Zone (Lv. 1+)',
    summary:
      'Your main river town hub. Home to quest NPCs, the Blacksmith Forgery, Tool Shop, Alchemy House, and riverside herb & oak work lots.',
    tips: [
      'Talk to the Gate Scout near the north gate to begin your main questline.',
      'Assign farmers to the Herb Field and Oak Grove south of the river to gather crafting supplies.',
    ],
  },
  fields: {
    kind: 'wilds',
    recommendedLevel: 'Lv. 1–10',
    summary:
      'Open grassy meadows and woodland ponds just outside Lanternhold. The ideal starting hunting ground with 5 progressive stages and a Field Boss.',
    tips: [
      'Great for leveling new classes and farming starter Common & Rare equipment.',
      'Defeat Stage 05’s Field Boss for boosted equipment drop rates.',
    ],
  },
  forest: {
    kind: 'wilds',
    recommendedLevel: 'Lv. 6–16',
    summary:
      'A shadowed woodland filled with thorny beasts and ancient forest guardians. Rewards stronger materials and higher drop scaling than Emberstead.',
    tips: [
      'Bring Fire weapons or skills — Earth-element forest monsters take 150% damage from Fire.',
    ],
  },
  steppe: {
    kind: 'wilds',
    recommendedLevel: 'Lv. 12–24',
    summary:
      'Sun-baked savanna trails, desert oases, and sandstone ruins. Home to scorpions, dustwisps, and the mighty Kharok boss.',
    tips: [
      'Stages 04–05 have a 1.2× regional equipment drop bonus and can drop Legendary gear.',
    ],
  },
  steppetown: {
    kind: 'town',
    recommendedLevel: 'Safe Zone',
    summary:
      'A walled sandstone desert town with a bustling market plaza, oasis park, herb farms, and full crafting & merchant services.',
    tips: [
      'A convenient rest and crafting stop while grinding Sunscar Steppe.',
    ],
  },
  mirewood: {
    kind: 'wilds',
    recommendedLevel: 'Lv. 18–30',
    summary:
      'A misty swamp forest crossed by wooden boardwalks over deep bogs. Inhabited by fungal brutes, sporelings, and Mycelion.',
    tips: [
      'Bring ranged or mage support to deal with Poison-heavy swamp foes safely.',
      '1.3× regional equipment drop multiplier.',
    ],
  },
  frostveil: {
    kind: 'wilds',
    recommendedLevel: 'Lv. 24–38',
    summary:
      'Frozen tundra snowfields and permafrost woods. Features the highest wild equipment drop multiplier (1.4×) and fierce ice monsters.',
    tips: [
      'Wind attacks deal 175% damage to Water/Ice monsters here.',
      'Prepare upgraded gear and potions before challenging Frostveil’s Field Boss.',
    ],
  },
  frostveiltown: {
    kind: 'town',
    recommendedLevel: 'Safe Zone',
    summary:
      'A snowy northern outpost offering safe respite, party management, and shops near Frostveil Field.',
    tips: [
      'Use Frostveil Town to swap party formations and restock between tundra expeditions.',
    ],
  },
  miningsite: {
    kind: 'gathering',
    recommendedLevel: 'Gathering Zone',
    summary:
      'Dedicated resource site where your hired workers mine ore and crystals passively to fuel Blacksmith forging and skill upgrades.',
    tips: [
      'Hire worker contracts in the Shop and check back to collect banked ores and crystals.',
    ],
  },
  crypt: {
    kind: 'dungeon',
    recommendedLevel: 'Lv. 3+ (Normal / Hard / Nightmare)',
    summary:
      'A 10-floor wave dungeon culminating in The Crypt Sovereign MVP. Clearing floors earns Grave Marks, unlocks Crypt mining for Cyan & Purple Crystals, and opens harder difficulties.',
    tips: [
      'Holy attacks deal 150% damage to Undead skeletons and zombies inside The Crypt.',
      'After clearing a floor, deploy miners to harvest Crystals for leveling up your class skills.',
    ],
  },
};

const MAP_KIND_LABELS: Record<GuideMapKind, string> = {
  town: 'Town · Safe Zone',
  wilds: 'Wild Field',
  dungeon: 'Dungeon',
  gathering: 'Resource Site',
};

const MAP_ORDER: readonly (Exclude<MapId, 'tutorial'> | 'crypt')[] = [
  'town',
  'fields',
  'crypt',
  'forest',
  'steppe',
  'steppetown',
  'mirewood',
  'frostveil',
  'frostveiltown',
  'miningsite',
];

export function getGuideMaps(): readonly GuideMapEntry[] {
  const allNpcs = getGuideNpcs();
  const gateById = new Map(FEATURE_GATES.map((g) => [g.id, g]));

  return MAP_ORDER.map((id) => {
    const meta = MAP_METADATA[id];
    const gate = gateById.get(id);
    const unlockRequirement = gate?.unlockRequirement ?? 'Available from the start';

    let monsters: { id: MonsterKind; name: string; level: number; isBoss: boolean }[] = [];
    if (id === 'crypt') {
      const seen = new Set<MonsterKind>();
      for (const lvl of LEVELS) {
        for (const g of lvl.groups) {
          for (const k of g.kinds) {
            if (!seen.has(k)) {
              seen.add(k);
              monsters.push({ id: k, name: MONSTERS[k].name, level: lvl.level + 2, isBoss: false });
            }
          }
        }
        if (!seen.has(lvl.boss.kind)) {
          seen.add(lvl.boss.kind);
          monsters.push({ id: lvl.boss.kind, name: MONSTERS[lvl.boss.kind].name, level: lvl.level + 2, isBoss: true });
        }
      }
    } else {
      const cfg = MAPS[id];
      monsters = [
        ...cfg.monsters.map((m) => ({
          id: m.kind,
          name: MONSTERS[m.kind].name,
          level: MONSTERS[m.kind].level,
          isBoss: false,
        })),
        ...cfg.bosses.map((b) => ({
          id: b.kind,
          name: MONSTERS[b.kind].name,
          level: MONSTERS[b.kind].level,
          isBoss: true,
        })),
      ];
    }

    const npcs = allNpcs
      .filter((n) => n.locationMapId === id)
      .map((n) => ({ id: n.id, name: n.name }));

    return {
      id,
      name: id === 'crypt' ? DUNGEON_NAME : (MAP_NAMES[id] ?? MAPS[id].name),
      kind: meta.kind,
      kindLabel: MAP_KIND_LABELS[meta.kind],
      featureId: id,
      recommendedLevel: meta.recommendedLevel,
      unlockRequirement,
      summary: meta.summary,
      tips: meta.tips,
      monsters,
      npcs,
    };
  });
}

// ---------------------------------------------------------------------------
// 6. CLASSES
// ---------------------------------------------------------------------------

export interface GuideClassEntry {
  id: CharacterId;
  name: string;
  role: Role;
  roleLabel: string;
  playstyle: string;
  recommendedStats: string;
  recommendedStatsTip: string;
  usesAmmo: boolean;
  base: {
    maxHp: number;
    damage: number;
    magicAttack: number;
    range: number;
    moveSpeed: number;
    critChancePct: number;
    def: number;
    mdef: number;
  };
  skills: readonly {
    id: string;
    name: string;
    description: string;
    cooldownLabel: string;
    isPassive: boolean;
  }[];
  usableEquipCount: number;
}

const CLASS_GUIDE_COPY: Record<CharacterId, { playstyle: string; stats: string; tip: string }> = {
  warden: {
    playstyle: 'Sturdy frontline swordfighter who guards heavy hits and cleaves groups of enemies.',
    stats: 'STR & VIT',
    tip: 'STR boosts sword damage; VIT adds Max HP and DEF so the Warden holds the frontline.',
  },
  wizard: {
    playstyle: 'Elemental spellcaster with high burst magic and area-of-effect Storm Rain.',
    stats: 'INT & DEX',
    tip: 'INT raises Magic Attack and MP; DEX speeds up spell casting.',
  },
  priest: {
    playstyle: 'Support healer who keeps allies alive with Mend and shields while smiting Undead.',
    stats: 'INT & DEX',
    tip: 'INT strengthens heals and Holy damage; DEX reduces cast time on emergency heals.',
  },
  archer: {
    playstyle: 'Long-range marksman who pins and pierces enemies from safety using elemental arrows.',
    stats: 'DEX & AGI',
    tip: 'DEX boosts ranged damage and Hit; AGI increases Attack Speed and Flee. Equip Ammo for elements!',
  },
  bard: {
    playstyle: 'Supportive ranged musician who empowers allies and disrupts enemies from the backline.',
    stats: 'INT, DEX & AGI',
    tip: 'DEX and AGI keep rhythm attacks fast while INT fuels supportive songs.',
  },
  merchant: {
    playstyle: 'Resourceful melee fighter with heavy swings and utility skills.',
    stats: 'STR & VIT',
    tip: 'Build STR for melee burst and VIT to survive close-quarters trading.',
  },
  rogue: {
    playstyle: 'Agile melee striker who relies on fast attacks, high evasion, and critical hits.',
    stats: 'STR, AGI & LUK',
    tip: 'AGI raises Attack Speed and Flee; LUK and STR turn rapid strikes into big crits.',
  },
  ninja: {
    playstyle: 'Swift shadow assassin combining rapid strikes, clones, and elusive mobility.',
    stats: 'AGI, STR & LUK',
    tip: 'Stack AGI for speed and evasion, plus STR/LUK for lethal ambush damage.',
  },
  brawler: {
    playstyle: 'Relentless close-range martial artist with rapid combo punches and stun pressure.',
    stats: 'STR, VIT & AGI',
    tip: 'STR powers heavy combos while VIT and AGI keep the Brawler standing in melee.',
  },
  crusader: {
    playstyle: 'Armored holy defender who protects the party with shields and sacred strikes.',
    stats: 'VIT & STR',
    tip: 'Prioritize VIT for massive HP/DEF and STR for Holy-infused melee hits.',
  },
  gunner: {
    playstyle: 'High-impact ranged sharpshooter using firearms and elemental shells.',
    stats: 'DEX, AGI & LUK',
    tip: 'DEX scales firearm damage; AGI speeds up shots. Equip Shells in the Ammo slot!',
  },
  reaper: {
    playstyle: 'Dark scythe-wielding bruiser who harvests foes with sweeping shadow cleaves.',
    stats: 'STR & LUK',
    tip: 'STR drives scythe damage while LUK and VIT support risky frontline reaping.',
  },
  dragoon: {
    playstyle: 'Polearm lancer with extended melee reach and devastating diving strikes.',
    stats: 'STR & VIT',
    tip: 'STR maximizes lance thrust damage; VIT keeps the Dragoon sturdy on the front line.',
  },
  samurai: {
    playstyle: 'Precision blade master specializing in high-crit iaido slashes.',
    stats: 'STR, AGI & LUK',
    tip: 'Combine STR and LUK for devastating critical cuts, with AGI for faster follow-ups.',
  },
  alchemist: {
    playstyle: 'Tactical mage-crafter who hurls volatile concoctions and battlefield hazards.',
    stats: 'INT & DEX',
    tip: 'INT scales potion & elemental magic damage; DEX speeds up throws.',
  },
  'aegis-sage': {
    playstyle: 'Defensive arcane caster who reinforces the party with runic barriers and control.',
    stats: 'INT & VIT',
    tip: 'INT strengthens wards and spells; VIT adds extra durability.',
  },
  fencer: {
    playstyle: 'Swift rapier duelist who chains precise thrusts and counters.',
    stats: 'STR, AGI & DEX',
    tip: 'STR for thrust power, AGI for attack speed & dodge, and DEX for accuracy.',
  },
  druid: {
    playstyle: 'Nature mage who blends thorny area control with steady restorative magic.',
    stats: 'INT & DEX',
    tip: 'INT boosts both nature spells and healing; DEX speeds up casting.',
  },
  necromancer: {
    playstyle: 'Shadow mage who drains life and overwhelms enemies with dark curses.',
    stats: 'INT & DEX',
    tip: 'Focus on INT for maximum dark Magic Attack and MP regeneration.',
  },
  cryomancer: {
    playstyle: 'Frost mage who freezes and shatters groups of monsters with icy storms.',
    stats: 'INT & DEX',
    tip: 'INT powers glacial spells; DEX lets you chain freezes faster.',
  },
};

const ROLE_LABELS: Record<Role, string> = {
  melee: 'Melee',
  ranged: 'Ranged',
  mage: 'Mage',
};

export function getGuideClasses(): readonly GuideClassEntry[] {
  const allEquip = getGuideEquipment();

  return ALL_CHARACTER_IDS.map((id) => {
    const def = CHARACTERS[id];
    const copy = CLASS_GUIDE_COPY[id];
    const skills = skillsForTroop(id).map((s: SkillDef) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      cooldownLabel: formatSkillCooldown(s),
      isPassive: s.cooldownMs === 0,
    }));
    const usableEquipCount = allEquip.filter((e) => e.usableByClasses.includes(id)).length;

    return {
      id,
      name: def.name,
      role: def.role,
      roleLabel: ROLE_LABELS[def.role],
      playstyle: copy.playstyle,
      recommendedStats: copy.stats,
      recommendedStatsTip: copy.tip,
      usesAmmo: isAmmoSlotSupported(id),
      base: {
        maxHp: def.base.maxHp,
        damage: def.base.damage,
        magicAttack: def.base.magicAttack,
        range: def.base.range,
        moveSpeed: def.base.moveSpeed,
        critChancePct: def.base.critChancePct,
        def: def.base.def ?? 0,
        mdef: def.base.mdef ?? 0,
      },
      skills,
      usableEquipCount,
    };
  });
}
