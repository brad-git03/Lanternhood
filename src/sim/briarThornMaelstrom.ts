export const BRIAR_THORN_MAELSTROM = 'druid-briar-thorn-maelstrom';
export const LEGACY_GARDEN_OF_EDEN = 'druid-garden-of-eden';

export const BRIAR_MAELSTROM = {
  range: 6,
  radius: 4.0,
  castMs: 700,
  pulseStartMs: 700,
  pulseIntervalMs: 450,
  pulseCount: 6,
  shatterMs: 3450,
  totalMs: 3900,
  pulseMatkMul: 1.0,
  shatterMatkMul: 2.0,
  totalMatkMul: 8.0,
  /** Venomous Thorns: 30% MATK/s Earth DoT for 5 s. */
  dotMatkPerSec: 0.3,
  dotDurationMs: 5000,
  dotTickMs: 1000,
  /** Tangled Vines: -25% enemy attack speed for 5 s. */
  aspdSlowPct: 25,
  aspdSlowMs: 5000,
} as const;
