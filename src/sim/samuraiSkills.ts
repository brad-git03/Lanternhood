export const STILLWATER_DRAW = 'samurai-stillwater-draw';
export const LEGACY_YOUMUUS_STRIKE = 'samurai-youmuus-strike';

export const SAMURAI_REWORK = {
  /** Stillwater Draw (replaces Youmuu's Strike): Active / Self-Buff, 16s CD, 8 MP, 5s duration. */
  stillwaterDurationMs: 5000,
  /** Normal Crimson Iaido: 2.0s charge, 220% ATK total across 5 strikes (44% ATK each). */
  iaidoBaseChargeMs: 2000,
  iaidoBaseAtkMul: 2.2,
  /** Stillwater-enhanced Crimson Iaido: 0.8s charge, fixed +40% ATK (260% ATK total) distributed across all 5 strikes; consumed once; no guaranteed crit. */
  stillwaterIaidoChargeMs: 800,
  stillwaterBonusAtkMul: 0.4,
  /** Blade Reversal: 0.6s counter trigger window. */
  bladeReversalWindowMs: 600,
  /** Death Mark: +20% from owning Samurai, +10% from other allies (mutually exclusive, non-stacking, fixed across levels). */
  deathMarkOwnerPct: 20,
  deathMarkAllyPct: 10,
  deathMarkDurationMs: 5000,
  /** Blade Rhythm: +20% ASPD for 3s on active skill use (refreshes without stacking). */
  bladeRhythmAspdPct: 20,
  bladeRhythmDurationMs: 3000,
} as const;
