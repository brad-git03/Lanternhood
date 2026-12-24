export const CATASTROPHIC_REACTION = 'alchemist-catastrophic-reaction';
export const LEGACY_ACID_JUGGLING = 'alchemist-acid-juggling';

export const REACTION_BLASTS = [
  { afterReleaseMs: 600, radius: 1.5, matkMul: 2, effect: 'reaction-rupture' },
  { afterReleaseMs: 1000, radius: 2.5, matkMul: 2.5, effect: 'reaction-chain' },
  { afterReleaseMs: 1500, radius: 3.5, matkMul: 3.5, effect: 'reaction-finale' },
] as const;
export const REACTION_BURST_MATK_MUL = REACTION_BLASTS.reduce((sum, blast) => sum + blast.matkMul, 0);
export const REACTION_FINALE_MS = 500;
export const REACTION_RESIDUE_MS = 600;
export const REACTION_BURN = { matkMul: .25, tickMs: 1000, ticks: 4 } as const;
export const REACTION_MDEF = { pct: 15, durationMs: 6000 } as const;
