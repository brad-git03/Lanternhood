import { rng } from './fields';
import type { MapTile, OverworldMap } from './overworld';
import { seedFromString } from './rng';
import { cellKey, type Cell } from './room';

export const BATTLE_ARENA_SIZE = 24;
export const BATTLE_ARENA_CENTER = { gx: 12, gy: 12 };

/** Generate mirrored terrain around an open central field and two staging areas. */
export function generateBattleArenaMap(seed: number): OverworldMap {
  const size = BATTLE_ARENA_SIZE;
  const random = rng(seedFromString(`${seed}:battle-arena-map`));
  const tiles: MapTile[] = [];
  const walls: Cell[] = [];
  const props = new Set<string>();
  for (let gy = 0; gy < size; gy++) for (let gx = 0; gx < size / 2; gx++) {
    const edge = gx === 0 || gy === 0 || gy === size - 1;
    const flank = gy <= 6 || gy >= size - 7;
    const roll = random();
    const prop = edge || (flank && roll < .18) ? (roll < .14 ? 'oak' : 'pine')
      : flank && roll < .22 ? 'ruin' : undefined;
    const staging = gx >= 5 && gx <= 9 && gy >= 8 && gy <= 15;
    const path = gx >= 5 && gy >= 10 && gy <= 13;
    const ground: MapTile['ground'] = staging || path ? 'earth' : flank && roll < .7 ? 'moss' : 'grass';
    const variant = Math.floor(random() * 4);
    const flipped = random() < .5;
    const mirror = size - 1 - gx;
    tiles.push({ gx, gy, variant, flipped, ground, prop }, { gx: mirror, gy, variant, flipped: !flipped, ground, prop });
    if (prop) for (const x of [gx, mirror]) {
      const cell = { gx: x, gy };
      walls.push(cell);
      props.add(cellKey(cell));
    }
  }
  return {
    id: 'fields', size, props, tiles,
    grid: { bounds: { minGx: 0, maxGx: size - 1, minGy: 0, maxGy: size - 1 }, walls },
    labels: [
      { text: 'West Staging Area', at: { gx: 7.5, gy: 8.5 } },
      { text: 'East Staging Area', at: { gx: 16.5, gy: 8.5 } },
    ],
  };
}
