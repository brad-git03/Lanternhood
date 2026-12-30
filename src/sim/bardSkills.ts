export const TEMPO_BREAK = 'bard-tempo-break';
export const LEGACY_LULLABY = 'bard-lullaby';

export const BARD_REWORK = {
  /** Tempo Break (replaces Lullaby): Active / AoE Debuff, Wind, 90% MATK, 2.5t radius, -15% ASPD & Cast Speed (8% vs bosses) for 4s, 12s CD, 12 MP. */
  tempoBreakMatkMul: 0.9,
  tempoBreakRadius: 2.5,
  tempoBreakRange: 4.5,
  tempoBreakAspdCutPct: 15,
  tempoBreakCastCutPct: 15,
  tempoBreakBossAspdCutPct: 8,
  tempoBreakBossCastCutPct: 8,
  tempoBreakDurationMs: 4000,
  /** Resonant Chord: +20% additional damage against targets affected by this Bard's Discord. */
  resonantDiscordBonusFrac: 0.2,
  /** Encore: every 3 completed regular active casts -> +5 MP to Bard, -1s regular active CD to other allies, 4s ICD. */
  encoreCastsPerTrigger: 3,
  encoreMpRestore: 5,
  encoreAllyCdReductionMs: 1000,
  encoreIcdMs: 4000,
  /** Inspiring Aura: triggered by Battle Song or Hymn of Focus -> shield min(60% Bard MATK, 8% ally Max HP) for 5s, 15s ICD per recipient. */
  inspiringAuraMatkMul: 0.6,
  inspiringAuraMaxHpFrac: 0.08,
  inspiringAuraDurationMs: 5000,
  inspiringAuraRecipientIcdMs: 15000,
} as const;
