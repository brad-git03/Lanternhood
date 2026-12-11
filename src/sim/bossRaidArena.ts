// Seeded 30 × 30 biome-matched Boss Raid arena generator.
// Reuses the existing biome tilesets and scenery props (emberstead, sunscar-steppe,
// mirewood-fen, frostveil-tundra, gloamroot-forest) with an open central combat ring
// so large bosses, troop formations, and loot-shower drops have clean pathing.
import { rng, valueNoise } from './fields';
import type { MapStructure, MapTile, OverworldMap } from './overworld';
import { seedFromString } from './rng';
import { cellKey, type Cell } from './room';

export type RaidBiome = 'fields' | 'steppe' | 'mirewood' | 'frostveil' | 'forest';

export const BOSS_ARENA_SIZE = 30;

/** Six pre-assigned west-side troop spawn slots (frontline + backline). */
export const RAID_TROOP_SLOTS: readonly Cell[] = [
  { gx: 9, gy: 14 },
  { gx: 9, gy: 16 },
  { gx: 7, gy: 13 },
  { gx: 7, gy: 15 },
  { gx: 7, gy: 17 },
  { gx: 5, gy: 15 },
];

export const RAID_BOSS_SPAWN: Cell = { gx: 20, gy: 15 };

export interface BossArenaMap extends OverworldMap {
  biome: RaidBiome;
  troopSlots: readonly Cell[];
  bossSpawn: Cell;
  lootCells: readonly Cell[];
}

export function generateBossArena(biome: RaidBiome, worldSeed: number): BossArenaMap {
  const size = BOSS_ARENA_SIZE;
  const seed = seedFromString(`${worldSeed}:boss-arena:${biome}`);
  const random = rng(seed);
  const noise = valueNoise(size, 6, random);
  const center = (size - 1) / 2;

  const tiles: MapTile[] = [];
  const props = new Set<string>();
  const walls: Cell[] = [];
  const wallKeys = new Set<string>();
  const structures: MapStructure[] = [];
  const occupied = new Set<string>();

  const addWall = (c: Cell) => {
    const k = cellKey(c);
    if (!wallKeys.has(k)) {
      wallKeys.add(k);
      walls.push(c);
    }
  };

  // Reserve the central combat ring + troop slots + boss spawn so props never block them.
  const inCombatRing = (gx: number, gy: number) => {
    const dx = gx - center;
    const dy = gy - center;
    const r = Math.hypot(dx, dy);
    return r <= 10.2;
  };

  for (let gy = 0; gy < size; gy++) {
    for (let gx = 0; gx < size; gx++) {
      const dx = gx - center;
      const dy = gy - center;
      const dist = Math.hypot(dx, dy);
      const n = noise(gx, gy);
      const edge = Math.min(gx, gy, size - 1 - gx, size - 1 - gy);
      const isOuter = edge === 0 || dist + (n - 0.5) * 2.2 > 11.4;

      let ground: MapTile['ground'] = 'grass';
      if (isOuter) {
        ground = biome === 'steppe' ? 'earth' : 'moss';
      } else if (dist < 4.5 && n > 0.48) {
        ground = 'earth';
      } else if (Math.abs(gy - 15) <= 1 && gx >= 5 && gx <= 23 && n > 0.35) {
        ground = 'earth';
      }

      const tile: MapTile = {
        gx,
        gy,
        ground,
        variant: Math.floor(random() * 4),
        flipped: random() < 0.5,
      };

      if (edge === 0) {
        addWall({ gx, gy });
      } else if (isOuter && !inCombatRing(gx, gy) && edge >= 1 && edge <= size - 2) {
        const roll = random();
        if (biome === 'fields' || biome === 'forest') {
          if (roll < 0.32) {
            tile.prop = roll < 0.2 ? 'pine' : roll < 0.28 ? 'oak' : 'ruin';
            props.add(cellKey({ gx, gy }));
            addWall({ gx, gy });
          }
        } else if (biome === 'steppe') {
          if (roll < 0.28) {
            const pick = roll < 0.12 ? 'acacia-tree' : roll < 0.2 ? 'sandstone-boulders-a' : roll < 0.25 ? 'dry-thornbush' : 'stone-cairn';
            tile.prop = pick;
            props.add(cellKey({ gx, gy }));
            addWall({ gx, gy });
          } else if (roll < 0.38) {
            tile.prop = 'tall-savanna-grass';
          }
        } else if (biome === 'mirewood') {
          if (roll < 0.26 && !occupied.has(cellKey({ gx, gy }))) {
            const art = roll < 0.12 ? 'gnarled-swamp-tree' : roll < 0.2 ? 'moss-draped-boulder-a' : 'swamp-lantern-post';
            structures.push({ kind: 'scenery', at: { gx, gy }, w: 1, h: 1, art, flipped: random() < 0.5 });
            occupied.add(cellKey({ gx, gy }));
            addWall({ gx, gy });
          } else if (roll < 0.34) {
            structures.push({ kind: 'scenery', at: { gx, gy }, w: 1, h: 1, art: 'glowing-toadstools' });
          }
        } else if (biome === 'frostveil') {
          if (roll < 0.26 && !occupied.has(cellKey({ gx, gy }))) {
            const art = roll < 0.14
              ? 'frostveil-tundra/snow-laden-pine'
              : roll < 0.21
                ? 'frostveil-tundra/frostbitten-boulder'
                : 'frostveil-tundra/stone-cairn';
            structures.push({ kind: 'scenery', at: { gx, gy }, w: 1, h: 1, art, flipped: random() < 0.5 });
            occupied.add(cellKey({ gx, gy }));
            addWall({ gx, gy });
          }
        }
      }

      tiles.push(tile);
    }
  }

  // Ensure troop slots and boss spawn are guaranteed walkable.
  for (const c of [...RAID_TROOP_SLOTS, RAID_BOSS_SPAWN]) {
    if (wallKeys.has(cellKey(c))) {
      wallKeys.delete(cellKey(c));
    }
  }
  const finalWalls = walls.filter((w) => wallKeys.has(cellKey(w)));

  const lootCells: Cell[] = [];
  for (let gy = 9; gy <= 21; gy++) {
    for (let gx = 10; gx <= 24; gx++) {
      if (!wallKeys.has(cellKey({ gx, gy }))) {
        lootCells.push({ gx, gy });
      }
    }
  }

  return {
    id: biome,
    biome,
    size,
    tiles,
    grid: {
      bounds: { minGx: 0, maxGx: size - 1, minGy: 0, maxGy: size - 1 },
      walls: finalWalls,
    },
    props,
    ...(structures.length > 0 ? { structures } : {}),
    troopSlots: RAID_TROOP_SLOTS,
    bossSpawn: RAID_BOSS_SPAWN,
    lootCells,
  };
}
