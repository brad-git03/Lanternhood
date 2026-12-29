export const PHANTOM_CLONE_AMBUSH = 'ninja-phantom-clone-ambush';
export const LEGACY_SHURIKEN_OVERTHROW = 'ninja-shuriken-overthrow';

export const PHANTOM_AMBUSH = {
  range: 6,
  radius: 4.0,
  castMs: 600,
  waveStartMs: 600,
  waveIntervalMs: 220,
  waveCount: 6,
  burstMs: 2050,
  totalMs: 2550,
  waveAtk: 0.95,
  burstAtk: 3.3,
  totalAtk: 9.0,
  accuracyPenaltyPct: 25,
  accuracyMs: 5000,
  slowPct: 30,
  slowMs: 4000,
} as const;

/** 4 cardinal clone offsets around the 4-tile ambush ring. */
export const AMBUSH_CLONE_OFFSETS: readonly { gx: number; gy: number; facing: 'se' | 'sw' | 'nw' | 'ne' }[] = [
  { gx: 2.7, gy: 0.0, facing: 'nw' },
  { gx: 0.0, gy: 2.7, facing: 'ne' },
  { gx: -2.7, gy: 0.0, facing: 'se' },
  { gx: 0.0, gy: -2.7, facing: 'sw' },
];

export function phantomAmbushAccuracyChance(chancePct: number, untilMs: number | undefined, timeMs: number): number {
  if (untilMs !== undefined && timeMs < untilMs) {
    return Math.max(5, chancePct - PHANTOM_AMBUSH.accuracyPenaltyPct);
  }
  return chancePct;
}

export function phantomAmbushSlowFactor(untilMs: number | undefined, timeMs: number): number {
  if (untilMs !== undefined && timeMs < untilMs) {
    return 1 - PHANTOM_AMBUSH.slowPct / 100;
  }
  return 1;
}
