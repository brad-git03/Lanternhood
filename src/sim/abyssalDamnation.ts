export const ABYSSAL_DAMNATION = 'necromancer-abyssal-damnation';
export const LEGACY_ETERNAL_DAMNATION = 'necromancer-eternal-damnation';
export const LEGACY_ARMY_OF_THE_DEAD = 'necromancer-army-of-the-dead';
export const LEGACY_SOVEREIGN_OSSUARY = 'necromancer-sovereign-ossuary';

export const NECROMANCER_MYTHIC_WEAPONS = [
  'sovereign-necronomicon',
  'necronomicon-covenant-of-the-abyss',
] as const;

export const ABYSSAL = {
  range: 7,
  radius: 4,
  /** 0-1000 ms: cast windup; Necromancer resumes normal combat at 1,000 ms! */
  castMs: 1000,
  /** 1000-1400 ms: shadow pool expands across the ground. */
  poolSpawnMs: 1000,
  /** 1400 ms: giant shadow tendrils erupt (150% MATK initial eruption). */
  emergeMs: 1400,
  /** 1800-4800 ms: Shadow Entanglement (3.0 s Root; rooted enemies can still attack/cast). */
  entangleMs: 1800,
  rootMs: 3000,
  /** 6 x 50% MATK = 300% MATK periodic soul extraction every 500 ms. */
  extractTicks: [2300, 2800, 3300, 3800, 4300, 4800] as const,
  /** 4800-5100 ms: violent retraction pulls movable enemies up to 1.5 tiles toward center. */
  retractMs: 4800,
  pullTiles: 1.5,
  /** 5300 ms: Singularity collapse & Abyssal Implosion (450% MATK + MDEF -20% for 5 s). */
  implosionMs: 5300,
  mdefShredPct: 20,
  mdefShredMs: 5000,
  /** Damage multipliers (base total = 150% + 300% + 450% = 900% MATK). */
  initialMatkMul: 1.5,
  extractMatkMul: 0.5,
  implosionMatkMul: 4.5,
  baseTotalMatkMul: 9.0,
  /** Mythic enhancement (Eternal Torment): +800 ms after implosion (6100 ms), 4 spectral tendrils slam for +200% MATK & -25% healing for 5 s. */
  tormentVisualMs: 5750,
  tormentImpactMs: 6100,
  tormentMatkMul: 2.0,
  tormentHealCutPct: 25,
  tormentHealCutMs: 5000,
  /** Total duration (6300 ms base, 6900 ms with Mythic Eternal Torment). */
  baseTotalMs: 6300,
  mythicTotalMs: 6900,
} as const;
