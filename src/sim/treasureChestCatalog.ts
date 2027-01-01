import { EQUIP_RARITIES, EQUIPMENT_BY_ID, type EquipKind, type EquipmentDef, type EquipRarity } from './equipment';
import config from './treasureChests.config.json';

export const MAX_CHESTS_PER_OPENING = 10;

interface ChestDefinition {
  name: string;
  description: string;
  icon: string;
  levelBracket: readonly number[];
  rarityWeights: Partial<Record<EquipRarity, number>>;
  categoryWeights: Partial<Record<EquipKind, number>>;
  itemIds: readonly string[];
  itemLevels?: Record<string, number>;
  itemWeights?: Record<string, number>;
}

interface Weighted {
  weight: number;
}

export interface ChestEquipment extends Weighted {
  item: EquipmentDef;
  level: number;
}

interface ChestCategory extends Weighted {
  kind: EquipKind;
  items: ChestEquipment[];
}

interface ChestRarity extends Weighted {
  rarity: EquipRarity;
  categories: ChestCategory[];
}

export interface TreasureChest {
  name: string;
  description: string;
  icon: string;
  tiers: ChestRarity[];
}

function positiveWeight(weight: number): boolean {
  return Number.isFinite(weight) && weight > 0;
}

function buildChest(def: ChestDefinition): TreasureChest {
  const [min, max] = def.levelBracket;
  const eligible = [...new Set(def.itemIds)].flatMap((id): ChestEquipment[] => {
    const item = Object.hasOwn(EQUIPMENT_BY_ID, id) ? EQUIPMENT_BY_ID[id] : undefined;
    const level = def.itemLevels?.[id] ?? 1;
    const weight = def.itemWeights?.[id] ?? 1;
    return item && Number.isSafeInteger(level) && level >= 1 && level >= min && level <= max && positiveWeight(weight)
      ? [{ item, level, weight }]
      : [];
  });
  const tiers = EQUIP_RARITIES.flatMap((rarity): ChestRarity[] => {
    const weight = def.rarityWeights[rarity] ?? 0;
    const categories = (Object.entries(def.categoryWeights) as [EquipKind, number][]).flatMap(
      ([kind, categoryWeight]): ChestCategory[] => {
        const items = eligible.filter((entry) => entry.item.rarity === rarity && entry.item.kind === kind);
        return items.length && positiveWeight(categoryWeight) ? [{ kind, weight: categoryWeight, items }] : [];
      },
    );
    return categories.length && positiveWeight(weight) ? [{ rarity, weight, categories }] : [];
  });
  return { name: def.name, description: def.description, icon: def.icon, tiers };
}

const CHESTS = new Map(
  Object.entries<ChestDefinition>(config).map(([id, def]) => [id, buildChest(def)]),
);

export function getTreasureChest(id: string): TreasureChest | undefined {
  return CHESTS.get(id);
}

export function totalWeight(entries: readonly Weighted[]): number {
  return entries.reduce((total, entry) => total + entry.weight, 0);
}
