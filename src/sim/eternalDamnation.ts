export const ETERNAL_DAMNATION = 'necromancer-eternal-damnation';
export const LEGACY_ARMY_OF_THE_DEAD = 'necromancer-army-of-the-dead';
export const LEGACY_SOVEREIGN_OSSUARY = 'necromancer-sovereign-ossuary';

export const DAMNATION = {
  range: 7,
  radius: 4,
  castMs: 1000,
  /** 1000 ms: coffin rises (150% MATK). */
  riseMs: 1000,
  /** 1500 ms: spectral chains attach, pull up to 2 tiles inward, root 1.5 s. */
  chainAttachMs: 1500,
  pullTiles: 2,
  rootMs: 1500,
  /** Periodic chain soul strikes (3 × 100% MATK). */
  chainTicks: [2000, 3000, 4000] as const,
  /** 4500 ms: coffin doors burst open (350% MATK) + Soul Corruption (6 s). */
  explosionMs: 4500,
  totalMs: 5500,
  initialMatkMul: 1.5,
  chainMatkMul: 1.0,
  explosionMatkMul: 3.5,
  totalMatkMul: 8.0,
  /** Soul Corruption: -20% MDEF, -25% incoming healing for 6 s. */
  mdefShredPct: 20,
  healReductionPct: 25,
  corruptionMs: 6000,
} as const;
