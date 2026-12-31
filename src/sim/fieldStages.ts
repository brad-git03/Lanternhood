// Wild field stage definitions (Stages 01–05) for Emberstead Fields, Sunscar Steppe,
// Mirewood Fen, and Frostveil Field.
// Pure simulation module (no Phaser).

import type { DevConfig } from './devConfig';
import type { MapConfig } from './maps';
import type { WildMapId } from './overworld';

export const FIELD_STAGE_MIN = 1;
export const FIELD_STAGE_MAX = 5;
export type FieldStage = 1 | 2 | 3 | 4 | 5;
export const FIELD_STAGES: readonly FieldStage[] = [1, 2, 3, 4, 5];

export interface FieldStageDef {
  stage: FieldStage;
  code: string;
  label: string;
  subtitle: string;
  /** Maximum simultaneous roaming monsters on the map. */
  maxMonsters: number;
  /** How many monster types from the map's roster can spawn (capped to roster length). */
  monsterKindCount: number;
  /** Multiplier applied to monster max HP. */
  hpScale: number;
  /** Multiplier applied to monster damage & magic attack. */
  atkScale: number;
  /** Multiplier applied to combat XP from kills. */
  xpScale: number;
  /** Multiplier applied to monster drop chances. */
  dropRateScale: number;
  /** Whether the map's field boss spawns on this stage. */
  includeBoss: boolean;
  /** Regular kills required to clear this stage (0 for boss-only stages). */
  clearKillsRequired: number;
  /** True if clearing this stage requires defeating the field boss. */
  clearRequiresBoss: boolean;
}

export const FIELD_STAGE_DEFS: Readonly<Record<FieldStage, FieldStageDef>> = {
  1: {
    stage: 1,
    code: '01',
    label: 'Stage 01 · Outskirts',
    subtitle: 'Beginner-friendly · Fewer, gentler monsters',
    maxMonsters: 24,
    monsterKindCount: 2,
    hpScale: 0.65,
    atkScale: 0.65,
    xpScale: 1.0,
    dropRateScale: 1.0,
    includeBoss: false,
    clearKillsRequired: 5,
    clearRequiresBoss: false,
  },
  2: {
    stage: 2,
    code: '02',
    label: 'Stage 02 · Trailhead',
    subtitle: 'Moderate packs · More monster varieties',
    maxMonsters: 32,
    monsterKindCount: 3,
    hpScale: 0.85,
    atkScale: 0.85,
    xpScale: 1.2,
    dropRateScale: 1.15,
    includeBoss: false,
    clearKillsRequired: 8,
    clearRequiresBoss: false,
  },
  3: {
    stage: 3,
    code: '03',
    label: 'Stage 03 · Wilds',
    subtitle: 'Full regular roster · Standard strength',
    maxMonsters: 45,
    monsterKindCount: 99,
    hpScale: 1.0,
    atkScale: 1.0,
    xpScale: 1.45,
    dropRateScale: 1.3,
    includeBoss: false,
    clearKillsRequired: 12,
    clearRequiresBoss: false,
  },
  4: {
    stage: 4,
    code: '04',
    label: 'Stage 04 · Deep Frontier',
    subtitle: 'Dense packs · Tougher monsters & richer loot',
    maxMonsters: 50,
    monsterKindCount: 99,
    hpScale: 1.5,
    atkScale: 1.15,
    xpScale: 1.75,
    dropRateScale: 1.5,
    includeBoss: false,
    clearKillsRequired: 15,
    clearRequiresBoss: false,
  },
  5: {
    stage: 5,
    code: '05',
    label: 'Stage 05 · Boss Lair',
    subtitle: 'Full threat · Field Boss roams this zone',
    maxMonsters: 50,
    monsterKindCount: 99,
    hpScale: 2.35,
    atkScale: 2.3,
    xpScale: 2.2,
    dropRateScale: 1.85,
    includeBoss: true,
    clearKillsRequired: 0,
    clearRequiresBoss: true,
  },
};

/** Per-region kill counts required to clear Stages 01–04 (Stage 05 clears on Field Boss defeat). */
export const REGION_STAGE_CLEAR_KILLS: Readonly<Record<WildMapId, Readonly<Record<FieldStage, number>>>> = {
  tutorial:  { 1: 5,   2: 5,   3: 5,   4: 5,    5: 0 },
  fields:    { 1: 30,  2: 50,  3: 100, 4: 120,  5: 0 },
  forest:    { 1: 100, 2: 150, 3: 200, 4: 250,  5: 0 },
  steppe:    { 1: 200, 2: 300, 3: 400, 4: 450,  5: 0 },
  mirewood:  { 1: 350, 2: 500, 3: 600, 4: 700,  5: 0 },
  frostveil: { 1: 500, 2: 700, 3: 800, 4: 1000, 5: 0 },
};

export function getFieldStageClearKills(mapId: WildMapId, stage: number): number {
  const safe = clampFieldStage(stage);
  return REGION_STAGE_CLEAR_KILLS[mapId]?.[safe] ?? FIELD_STAGE_DEFS[safe].clearKillsRequired;
}

export function clampFieldStage(stage: number): FieldStage {
  const n = Math.floor(Number.isFinite(stage) ? stage : 1);
  if (n <= 1) return 1;
  if (n >= 5) return 5;
  return n as FieldStage;
}

export function getFieldStageDef(stage: number): FieldStageDef {
  return FIELD_STAGE_DEFS[clampFieldStage(stage)];
}

export function fieldStageKey(mapId: WildMapId, stage: FieldStage): string {
  return `${mapId}:${stage}`;
}

export function formatFieldStageName(mapName: string, stage: FieldStage): string {
  return `${mapName} ${FIELD_STAGE_DEFS[stage].code}`;
}

/**
 * Maximum stage selectable for a wild map given the player's Adventurer Rank and stage clears.
 * Emberstead Fields gradually expands with Rank (R1: 01, R2: up to 03, R3+: up to 05).
 * Other wild maps allow Stages 01–05 sequentially once the region itself is unlocked.
 */
export function hasFieldStages(mapId: WildMapId): boolean {
  return mapId !== 'tutorial';
}

export function maxUnlockedFieldStage(
  mapId: WildMapId,
  _adventurerRank: number,
  fieldStagesCleared: Readonly<Record<string, number>>,
  devConfig?: Pick<DevConfig, 'featureGatingEnabled' | 'unlockAllFieldStages'>,
): FieldStage {
  if (!hasFieldStages(mapId)) return 1;
  if (devConfig && (!devConfig.featureGatingEnabled || devConfig.unlockAllFieldStages)) {
    return 5;
  }
  const cleared = Math.max(0, Math.floor(fieldStagesCleared[mapId] ?? 0));
  const nextByClear = Math.min(FIELD_STAGE_MAX, cleared + 1);
  return clampFieldStage(nextByClear);
}

/**
 * Apply a FieldStageDef onto a wild map's base MapConfig:
 * caps monster count, trims early monster kinds, and toggles field bosses.
 */
export function applyStageToMapConfig(base: MapConfig, stage: FieldStage): MapConfig {
  const def = FIELD_STAGE_DEFS[stage];
  const eligible = base.monsters.filter((m) => (m.minStage ?? 1) <= stage);
  const monsters = eligible.slice(0, Math.max(1, Math.min(eligible.length, def.monsterKindCount)));
  return {
    ...base,
    maxMonsters: Math.min(base.maxMonsters, def.maxMonsters),
    monsters,
    bosses: def.includeBoss ? base.bosses : [],
  };
}
