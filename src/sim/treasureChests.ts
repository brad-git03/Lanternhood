import { addLootItems, type Applied, type Progression, type Rejection } from './progression';
import type { RandomOption } from './randomOptions';
import { getTreasureChest, MAX_CHESTS_PER_OPENING, totalWeight, type ChestEquipment, type TreasureChest } from './treasureChestCatalog';

export interface ChestReward extends ChestEquipment {
  options: readonly RandomOption[];
}

function pickWeighted<T extends { weight: number }>(entries: readonly T[], random: () => number): T {
  let roll = random() * totalWeight(entries);
  for (const entry of entries) {
    roll -= entry.weight;
    if (roll < 0) return entry;
  }
  return entries[entries.length - 1];
}

/** Each roll independently picks a rarity, an available category, and an item. */
export function rollTreasureReward(chest: TreasureChest, random: () => number = Math.random): ChestEquipment | undefined {
  if (!chest.tiers.length) return;
  const tier = pickWeighted(chest.tiers, random);
  const category = pickWeighted(tier.categories, random);
  return pickWeighted(category.items, random);
}

/** Apply inside ProgressionStore.commit. An opening number can only be used once per chest type. */
export function openTreasureChest(
  p: Progression, chestId: string, quantity: number, opening: number, random: () => number = Math.random,
): Applied<{ rewards: ChestReward[] }> | Rejection {
  const chest = getTreasureChest(chestId);
  if (!chest?.tiers.length) return { ok: false, reason: 'chest-unavailable' };
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_CHESTS_PER_OPENING) {
    return { ok: false, reason: 'invalid-quantity' };
  }
  if (!Number.isSafeInteger(opening) || opening !== (p.treasureChestOpenings[chestId] ?? 0) + 1) {
    return { ok: false, reason: 'chest-already-opened' };
  }
  const owned = p.items[chestId] ?? 0;
  if (!Number.isSafeInteger(owned) || owned < quantity) return { ok: false, reason: 'insufficient-chests' };

  const items = { ...p.items };
  if (owned > quantity) items[chestId] = owned - quantity;
  else delete items[chestId];
  let state = { ...p, items };
  const rewards: ChestReward[] = [];
  for (let i = 0; i < quantity; i++) {
    const reward = rollTreasureReward(chest, random)!;
    const id = reward.item.id;
    // The Bag has no slot cap. Guard the stack counter for plain equipment.
    const granted = addLootItems(state, { [id]: 1 }, {
      rollRandomOptions: true, seed: Math.floor(random() * 0x1_0000_0000),
    });
    if (!granted.ok) return granted;
    if (!Number.isSafeInteger(granted.state.items[id] ?? 0)) return { ok: false, reason: 'inventory-full' };
    const instance = granted.state.equipInstances[granted.newInstanceIds[0]];
    rewards.push({ ...reward, options: instance?.options ?? [] });
    state = granted.state;
  }

  return {
    ok: true,
    rewards,
    state: { ...state, treasureChestOpenings: { ...p.treasureChestOpenings, [chestId]: opening } },
  };
}
