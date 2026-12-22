import type { Difficulty } from './dungeon';
import config from './dungeonRewards.config.json';
import { nextRandom, seedFromString } from './rng';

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
    const roll = nextRandom(seedFromString(`${runId}:crypt-loot:${difficulty}:${floor}:${drop.id}`)).value;
    if (roll * 100 < drop.percent) items[drop.id] = drop.quantity;
  }
  return { marks, items };
}
