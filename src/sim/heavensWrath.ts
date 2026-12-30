export const HEAVENS_WRATH = 'wizard-heavens-wrath';
export const LEGACY_THUNDERSTORM = 'wizard-thunderstorm';
export const WIZARD_MYTHIC_WEAPON = 'astral-sovereign-scepter';

export const WRATH = {
  range: 8,
  radius: 4.5,
  /** 0-1200 ms: cast windup; Wizard resumes normal combat after 1200 ms! */
  castMs: 1200,
  /** 1200-1800 ms: dark thunderclouds gather overhead. */
  cloudsStartMs: 1200,
  /** 1800-4800 ms: 8 consecutive lightning waves (8 x 80% MATK = 640% MATK). */
  waveTimes: [1800, 2225, 2650, 3075, 3500, 3925, 4350, 4775] as const,
  waveMatkMul: 0.8,
  /** 4800-5400 ms: electrical energy converges into a single point overhead. */
  convergeStartMs: 4800,
  /** 5400 ms: enormous central divine lightning strike (400% MATK, ignores 25% MDEF, 1.0 s Stun). */
  finalStrikeMs: 5400,
  finalMatkMul: 4.0,
  /** Base total damage: 8 x 80% + 400% = 1040% MATK. */
  baseTotalMatkMul: 10.4,
  /** Final strike ignores 25% of enemy MDEF. */
  finalMdefIgnorePct: 25,
  /** Final strike stuns eligible enemies for 1.0 s. */
  finalStunMs: 1000,
  /** Electrocution: reduces enemy ASPD by 25% for 5 s. */
  electrocuteAspdPct: 25,
  electrocuteMs: 5000,
  /** Mythic enhancement (Astral Sovereign Scepter or Lv.10): 6 branching bolts dealing 180% MATK combined (30% MATK per bolt; max 1 activation). */
  retributionMs: 5460,
  retributionRadius: 5.5,
  retributionMatkMul: 1.8,
  retributionBoltCount: 6,
  /** 5800-6300 ms: clouds fade. */
  totalMs: 6300,
} as const;
