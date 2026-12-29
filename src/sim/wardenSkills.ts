export const LANTERN_BULWARK = 'warden-lantern-bulwark';
export const OATHBLADE_FLURRY = 'warden-oathblade-flurry';

export const LEGACY_LANTERN_FLARE = 'warden-lantern-flare';
export const LEGACY_SWEEPING_CUT = 'warden-sweeping-cut';

export const WARDEN_REWORK = {
  /** Lantern Bulwark (replaces Lantern Flare): Fire AoE, 100% ATK + min(80% DEF, 60% ATK), 2t radius, 9s CD, 10 MP, 15% DR for 3s, 1.5s Taunt vs regular foes. */
  bulwarkAtkMul: 1.0,
  bulwarkDefMul: 0.8,
  bulwarkDefCapAtkMul: 0.6,
  bulwarkRadius: 2.0,
  bulwarkDr: 0.15,
  bulwarkDrMs: 3000,
  bulwarkTauntMs: 1500,
  /** Oathblade Flurry (replaces Sweeping Cut): Neutral frontal AoE, 3 x 60% ATK (180% total), 2t range, 7s CD, 12 MP; independent crits; >=1 crit trims Sword Slash CD by 2s (max 1/cast). */
  flurryStrikes: 3,
  flurryStrikeAtkMul: 0.6,
  flurryRange: 2.0,
  flurrySwordSlashRefundMs: 2000,
  /** Sword Slash enhancement: +15% ASPD & +10% crit chance while active (5s). */
  swordSlashAspdPct: 15,
  swordSlashCritPct: 10,
  /** Shielded Lunge hybrid DEF scaling: 1.5x ATK + min(1.0x DEF, 0.75x ATK) before crit, +15% DR for 3s. */
  lungeDefMul: 1.0,
  lungeDefCapAtkMul: 0.75,
  /** Moon Slice buff: 1.60x ATK, 7.5s CD, 12 MP. */
  moonSliceAtkMul: 1.6,
  /** Lantern Guard DEF-based personal shield on heavy-hit brace: min(2.0x DEF, 15% Max HP) for 4s. */
  guardShieldDefMul: 2.0,
  guardShieldMaxHpFrac: 0.15,
  guardShieldMs: 4000,
  /** Ember Resolve guard recovery: restores 2% Max HP + 3 MP upon actual damage absorption by Lantern Guard (once per activation). */
  emberGuardHpFrac: 0.02,
  emberGuardMp: 3,
  /** Trinity Severance final slash capped DEF contribution: min(1.2x DEF, 1.0x ATK) before crit. */
  trinityFinalDefMul: 1.2,
  trinityFinalDefCapAtkMul: 1.0,
} as const;
