// Map database loader: reads per-map monster roster, spawn counts, and respawn times
// from `maps.config.json` so encounter systems can adjust spawns in one place.
import mapConfigJson from './maps.config.json';
import type { MonsterKind } from './monsters';
import type { MapId } from './overworld';

export interface MapMonsterSpawn {
  kind: MonsterKind;
  /** Base monster level for this map, before any field stage bonus. */
  level: number;
  /** Relative spawn weight (higher = more common). Defaults to 1. */
  weight: number;
  /** Optional minimum Field Stage (1–5) required for this monster to spawn. */
  minStage?: number;
}

export interface MapBossSpawn {
  kind: MonsterKind;
  level: number;
  /** Number of this boss active on the map. */
  count: number;
  /** Minimum boss respawn delay in ms. */
  respawnMinMs: number;
  /** Maximum boss respawn delay in ms. */
  respawnMaxMs: number;
}

export interface MapConfig {
  id: MapId;
  name: string;
  /** Target number of active monsters maintained on the map. */
  maxMonsters: number;
  /** Minimum monster respawn delay in ms. */
  respawnMinMs: number;
  /** Maximum monster respawn delay in ms. */
  respawnMaxMs: number;
  /** Respawn delay for fallen party heroes in ms. */
  heroRespawnMs: number;
  /** Hero aggro detection range in tiles. */
  heroAggroRange: number;
  /** Monsters allowed to spawn on this map and their relative weights. */
  monsters: readonly MapMonsterSpawn[];
  /** Dedicated boss spawns on this map, each with its own count and respawn time. */
  bosses: readonly MapBossSpawn[];
}

type RawMapConfigEntry = Omit<MapConfig, 'bosses'> & { bosses?: MapBossSpawn[] };
const RAW_MAP_CONFIG = mapConfigJson as unknown as Record<MapId, RawMapConfigEntry>;

function buildMapConfig(id: MapId): MapConfig {
  const entry = RAW_MAP_CONFIG[id];
  if (!entry) {
    throw new Error(`Missing map config entry for "${id}" in maps.config.json`);
  }
  return {
    ...entry,
    monsters: entry.monsters.map((m) => ({
      kind: m.kind,
      level: m.level,
      weight: Math.max(0, m.weight ?? 1),
      ...(m.minStage !== undefined ? { minStage: m.minStage } : {}),
    })),
    bosses: (entry.bosses ?? []).map((b) => ({
      kind: b.kind,
      level: b.level,
      count: Math.max(0, Math.floor(b.count ?? 1)),
      respawnMinMs: Math.max(0, Math.floor(b.respawnMinMs ?? 30000)),
      respawnMaxMs: Math.max(Math.max(0, Math.floor(b.respawnMinMs ?? 30000)), Math.floor(b.respawnMaxMs ?? b.respawnMinMs ?? 30000)),
    })),
  };
}

export const MAPS: Record<MapId, MapConfig> = {
  tutorial: buildMapConfig('tutorial'),
  fields: buildMapConfig('fields'),
  steppe: buildMapConfig('steppe'),
  steppetown: buildMapConfig('steppetown'),
  mirewood: buildMapConfig('mirewood'),
  frostveil: buildMapConfig('frostveil'),
  frostveiltown: buildMapConfig('frostveiltown'),
  forest: buildMapConfig('forest'),
  town: buildMapConfig('town'),
  miningsite: buildMapConfig('miningsite'),
};

/** Look up a map's spawn and respawn configuration by map ID. */
export function getMapConfig(id: MapId): MapConfig {
  return MAPS[id];
}

/** Pick a monster kind from a map's weighted monster list using a [0, 1) random value. */
export function pickMapMonsterKind(config: MapConfig, randValue: number): MonsterKind | null {
  const positive = config.monsters.filter((m) => m.weight > 0);
  if (positive.length === 0) return null;

  const totalWeight = positive.reduce((sum, m) => sum + m.weight, 0);
  let target = Math.max(0, Math.min(0.999999999, randValue)) * totalWeight;
  for (const entry of positive) {
    target -= entry.weight;
    if (target < 0) return entry.kind;
  }
  return positive[positive.length - 1].kind;
}

/** Roll a monster respawn delay in ms between respawnMinMs and respawnMaxMs. */
export function rollMapRespawnMs(config: MapConfig, randValue: number): number {
  const min = Math.max(0, Math.floor(config.respawnMinMs));
  const max = Math.max(min, Math.floor(config.respawnMaxMs));
  if (max === min) return min;
  const r = Math.max(0, Math.min(0.999999999, randValue));
  return min + Math.floor(r * (max - min + 1));
}

/** Roll a boss respawn delay in ms using the boss entry's respawnMinMs..respawnMaxMs. */
export function rollBossRespawnMs(boss: MapBossSpawn, randValue: number): number {
  const min = Math.max(0, Math.floor(boss.respawnMinMs));
  const max = Math.max(min, Math.floor(boss.respawnMaxMs));
  if (max === min) return min;
  const r = Math.max(0, Math.min(0.999999999, randValue));
  return min + Math.floor(r * (max - min + 1));
}
