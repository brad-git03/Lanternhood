import type { Difficulty } from './dungeon';
import config from './dungeonRewards.config.json';
import type { EquipRarity } from './equipment';
import { pickRandomEquipmentByRarity } from './equipmentDrops';
import { nextRandom, seedFromString } from './rng';

export const CRYPT_EQUIP_POOL_PREFIX = 'equip-pool:';

export function parseCryptEquipPoolRarity(id: string): EquipRarity | null {
  if (!id.startsWith(CRYPT_EQUIP_POOL_PREFIX)) return null;
  const r = id.slice(CRYPT_EQUIP_POOL_PREFIX.length);
  if (r === 'common' || r === 'rare' || r === 'legendary' || r === 'mythic') return r;
  return null;
}

interface DropEntry {
  id: string;
  percent: number;
  quantity: number;
  minFloor?: number;
  maxFloor?: number;
}

interface DungeonRewardsConfig {
  marksPerClear: number;
  marksByDifficulty?: Partial<Record<Difficulty, number>>;
  marksByFloor?: Partial<Record<Difficulty, Partial<Record<number, number>>>>;
  drops: Record<Difficulty, DropEntry[]>;
}

export interface DungeonLoot {
  marks: number;
  items: Record<string, number>;
}

const crypt: DungeonRewardsConfig = config.crypt;
export const CRYPT_MARKS_PER_CLEAR = crypt.marksPerClear;

export function cryptRewardTable(difficulty: Difficulty, floor: number): { marks: number; drops: DropEntry[] } {
  const marks = crypt.marksByFloor?.[difficulty]?.[floor] ?? crypt.marksByDifficulty?.[difficulty] ?? crypt.marksPerClear;
  const drops = new Map<string, DropEntry>();
  for (const drop of crypt.drops[difficulty]) {
    if (floor >= (drop.minFloor ?? 1) && floor <= (drop.maxFloor ?? 10)) drops.set(drop.id, drop);
  }
  return { marks, drops: [...drops.values()] };
}

export function rollCryptLoot(difficulty: Difficulty, floor: number, runId: string): DungeonLoot {
  const { marks, drops } = cryptRewardTable(difficulty, floor);
  const items: Record<string, number> = {};
  for (const drop of drops) {
    const seed = seedFromString(`${runId}:crypt-loot:${difficulty}:${floor}:${drop.id}`);
    const roll = nextRandom(seed);
    if (roll.value * 100 >= drop.percent) continue;
    const poolRarity = parseCryptEquipPoolRarity(drop.id);
    if (poolRarity) {
      let state = roll.state;
      for (let i = 0; i < drop.quantity; i++) {
        const picked = pickRandomEquipmentByRarity(poolRarity, state);
        state = picked.rngState;
        if (picked.item) items[picked.item.id] = (items[picked.item.id] ?? 0) + 1;
      }
    } else {
      items[drop.id] = (items[drop.id] ?? 0) + drop.quantity;
    }
  }
  return { marks, items };
}
