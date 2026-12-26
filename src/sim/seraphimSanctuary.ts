export const SERAPHIM_SANCTUARY = 'priest-seraphim-sanctuary';
export const LEGACY_RENOVATIO = 'priest-renovatio';

export const SERAPHIM = {
  range: 6,
  radius: 4.5,
  castMs: 800,
  pulseStartMs: 800,
  pulseIntervalMs: 800,
  pulseCount: 5,
  totalMs: 4400,
  /** Total ally heal across all 5 pulses: 12% Max HP + 80% MATK. */
  totalMaxHpHealPct: 12,
  totalMatkHealMul: 0.8,
  /** Ally DR while inside the sanctuary (refreshed per pulse). */
  allyDrPct: 15,
  allyDrWindowMs: 950,
  /** Enemy Holy damage: 5 x 140% MATK = 700% MATK (+50% vs Undead/Dark). */
  pulseMatkMul: 1.4,
  totalMatkMul: 7.0,
  undeadDarkMul: 1.5,
} as const;
