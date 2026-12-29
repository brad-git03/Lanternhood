export const SHADOW_CLONE_TECHNIQUE = 'ninja-shadow-clone-technique';
export const THUNDER_SEAL = 'ninja-thunder-seal';
export const LEGACY_KUNAI_BARRAGE = 'ninja-kunai-barrage';
export const LEGACY_SHURIKEN_SPARKS = 'ninja-shuriken-sparks';

export const NINJA_REWORK = {
  /** Shadow Clone Technique: 2 clones, 6s duration, 25% ATK (phys) or 25% MATK (magic) each, max 5 replications (fixed). */
  cloneCount: 2,
  cloneDurationMs: 6000,
  cloneStrikeMul: 0.25,
  cloneMaxReplications: 5,
  /** Ninpou: Thunder Seal: 135% MATK Wind magic, 5t range, 6s seal, 20% move slow for 3s. */
  thunderSealMatkMul: 1.35,
  thunderSealRange: 5,
  thunderSealDurationMs: 6000,
  thunderSealSlowPct: 20,
  thunderSealSlowMs: 3000,
  /** Elemental Reactions (consume Thunder Seal, fixed MATK scaling, cannot crit, no procs, no clone replication). */
  overloadMatkMul: 0.9,
  overloadRadius: 1.5,
  shadowDischargeMatkMul: 1.1,
} as const;
