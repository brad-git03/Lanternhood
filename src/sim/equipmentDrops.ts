// Stage-gated all-class & class-targeted equipment drop pools and deterministic roll helpers
// for Wild Fields, Boss Raids, and The Crypt. Pure simulation module (no Phaser).
import type { CharacterId } from './characters';
import { EQUIPMENT, type EquipmentDef, type EquipRarity } from './equipment';
import type { FieldStage } from './fieldStages';
import { effectiveDropRate } from './levelDifference';
import type { DropRarity, RolledDrop } from './monsters';
import type { WildMapId } from './overworld';
import { nextRandom } from './rng';

/** Pre-grouped all-class equipment pools by rarity. */
export const EQUIPMENT_BY_RARITY: Readonly<Record<EquipRarity, readonly EquipmentDef[]>> = {
  common: EQUIPMENT.filter((e) => e.rarity === 'common'),
  rare: EQUIPMENT.filter((e) => e.rarity === 'rare'),
  legendary: EQUIPMENT.filter((e) => e.rarity === 'legendary'),
  mythic: EQUIPMENT.filter((e) => e.rarity === 'mythic'),
};

/**
 * Base per-kill equipment drop rates on Wild Fields (RO-style grind):
 * - Stages 01–03: Common (0.08%) and Rare (0.015%)
 * - Stages 04–05: Common (0.08%), Rare (0.015%), and Legendary (0.003%)
 */
export const FIELD_EQUIP_BASE_RATES = {
  common: 0.0008,
  rare: 0.00015,
  legendary: 0.00003,
} as const;

/** Minimum field stage required for Legendary equipment drops. */
export const FIELD_LEGENDARY_MIN_STAGE: FieldStage = 4;

/** Multiplier applied to equipment drop rates for Stage 05 Field Bosses. */
export const FIELD_BOSS_EQUIP_MULT = 5;

/** Progressive region drop-rate multiplier from Emberstead Fields (1.0x) to Frostveil Field (1.4x). */
export const FIELD_REGION_DROP_SCALE: Readonly<Record<WildMapId, number>> = {
  tutorial: 0,
  fields: 1.0,
  forest: 1.1,
  steppe: 1.2,
  mirewood: 1.3,
  frostveil: 1.4,
};

export interface FieldEquipRates {
  common: number;
  rare: number;
  legendary: number;
}

export function equipRarityToDropRarity(rarity: EquipRarity): DropRarity {
  if (rarity === 'common') return 'common';
  if (rarity === 'rare') return 'rare';
  return 'epic';
}

/** Pick one random equipment item of `rarity` deterministically from `rngState`, optionally filtered to `targetClass`. */
export function pickRandomEquipmentByRarity(
  rarity: EquipRarity,
  rngState: number,
  targetClass?: CharacterId,
): { item: EquipmentDef | null; rngState: number } {
  const basePool = EQUIPMENT_BY_RARITY[rarity];
  const classPool = targetClass
    ? basePool.filter((e) => e.allowedTroops?.includes(targetClass))
    : basePool;
  const pool = classPool.length > 0 ? classPool : basePool;
  if (pool.length === 0) return { item: null, rngState };
  const r = nextRandom(rngState);
  const idx = Math.floor(r.value * pool.length) % pool.length;
  return { item: pool[idx], rngState: r.state };
}

/**
 * Compute effective per-kill equipment drop probabilities for a wild field stage.
 * `serverMult` includes stage `dropRateScale` and `devConfig.dropRate`.
 * `dropFactorPct` applies the drop level factor to regular monsters (bosses are exempt).
 * `manualMult` applies player Drop Manual bonuses after the level factor.
 */
export function fieldEquipDropRates(
  mapId: WildMapId,
  stage: FieldStage | null,
  isBoss = false,
  serverMult = 1,
  dropFactorPct = 100,
  manualMult = 1,
): FieldEquipRates {
  const regionScale = FIELD_REGION_DROP_SCALE[mapId] ?? 0;
  if (regionScale <= 0 || stage === null) {
    return { common: 0, rare: 0, legendary: 0 };
  }
  const mult = Math.max(0, serverMult) * regionScale * (isBoss ? FIELD_BOSS_EQUIP_MULT : 1);
  const factor = isBoss ? 100 : dropFactorPct;
  return {
    common: effectiveDropRate(FIELD_EQUIP_BASE_RATES.common, mult, factor, manualMult),
    rare: effectiveDropRate(FIELD_EQUIP_BASE_RATES.rare, mult, factor, manualMult),
    legendary: stage >= FIELD_LEGENDARY_MIN_STAGE
      ? effectiveDropRate(FIELD_EQUIP_BASE_RATES.legendary, mult, factor, manualMult)
      : 0,
  };
}

/**
 * Roll all-class stage-gated equipment drops for one defeated wild field monster.
 * Rolls Common, Rare, and (on Stages 04–05) Legendary independently.
 */
export function rollFieldEquipmentDrops(
  mapId: WildMapId,
  stage: FieldStage | null,
  isBoss: boolean,
  serverMult: number,
  rngState: number,
  dropFactorPct = 100,
  manualMult = 1,
  targetClass?: CharacterId,
): { drops: RolledDrop[]; rngState: number } {
  const rates = fieldEquipDropRates(mapId, stage, isBoss, serverMult, dropFactorPct, manualMult);
  let state = rngState;
  const drops: RolledDrop[] = [];

  const tiers: Array<['common' | 'rare' | 'legendary', number]> = [
    ['common', rates.common],
    ['rare', rates.rare],
    ['legendary', rates.legendary],
  ];

  for (const [rarity, rate] of tiers) {
    if (rate <= 0) continue;
    const roll = nextRandom(state);
    state = roll.state;
    if (roll.value >= rate) continue;
    const picked = pickRandomEquipmentByRarity(rarity, state, targetClass);
    state = picked.rngState;
    if (!picked.item) continue;
    drops.push({
      itemId: picked.item.id,
      name: picked.item.name,
      rarity: equipRarityToDropRarity(rarity),
      qty: 1,
    });
  }

  return { drops, rngState: state };
}

/** Format a probability in [0, 1] as a percentage string without truncating sub-0.1% rates to 0%. */
export function formatDropRatePct(rate: number): string {
  const pct = rate * 100;
  if (pct <= 0) return '0%';
  if (pct >= 1) return `${Number(pct.toFixed(1))}%`;
  if (pct >= 0.01) return `${Number(pct.toFixed(3))}%`;
  return `${Number(pct.toFixed(4))}%`;
}
