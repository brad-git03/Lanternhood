export const HORIZON_PIERCER = 'archer-horizon-piercer';
export const SKYFALL_ARROWSTORM = 'archer-skyfall-arrowstorm';
export const PREDATORS_TETHER = 'archer-predators-tether';

export const LEGACY_PIERCING_SHOT = 'archer-piercing-shot';
export const LEGACY_VOLLEY = 'archer-volley';
export const LEGACY_PINNING_SHOT = 'archer-pinning-shot';

export const ARCHER_REWORK = {
  /** Horizon Piercer (replaces Piercing Shot): Wind, 180% ATK primary / 150% ATK additional, max 4 pierced, range 7.5t, line width 1.1t (0.55 radius), 0.6s cast, 8s CD, 12 MP. Longshot Penetration: >=5t ignores 20% DEF. */
  horizonPrimaryAtkMul: 1.8,
  horizonAdditionalAtkMul: 1.5,
  horizonMaxEnemies: 4,
  horizonRange: 7.5,
  horizonHalfWidth: 0.55,
  horizonCastMs: 600,
  horizonSpeed: 15,
  horizonLongshotDist: 5,
  horizonLongshotDefBypassPct: 20,
  /** Skyfall Arrowstorm (replaces Volley): Wind, 4 waves x 55% ATK (220% total), range 7t, radius 2.5t, 0.8s cast, 450ms wave interval, 10s CD, 16 MP. Predator's Focus targets marked enemy cluster; Eagle Eye uses cast origin. */
  arrowstormWaveAtkMul: 0.55,
  arrowstormWaves: 4,
  arrowstormRange: 7,
  arrowstormRadius: 2.5,
  arrowstormCastMs: 800,
  arrowstormWaveIntervalMs: 450,
  /** Predator's Tether (replaces Pinning Shot): Wind, 120% ATK, range 6t, 35% slow for 3s, 7s CD, 10 MP. Against Marked Prey: 1.5s root + 35% slow afterward (bosses/CC-immune: 15% slow for 3s) + refreshes Marked Prey duration. */
  tetherAtkMul: 1.2,
  tetherRange: 6,
  tetherSpeed: 12,
  tetherSlowPct: 35,
  tetherBossMarkedSlowPct: 15,
  tetherSlowDurationMs: 3000,
  tetherMarkedRootMs: 1500,
} as const;
