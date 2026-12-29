export const TRIGGER_RUSH = 'gunner-trigger-rush';
export const DEADEYE_CANNON = 'gunner-deadeye-cannon';

export const LEGACY_BULLET_RAIN = 'gunner-bullet-rain';
export const LEGACY_ARMOR_PIERCING_ROUND = 'gunner-armor-piercing-round';

export const GUNNER_REWORK = {
  /** Shared Cartridge System via Quick Reload. */
  maxCartridges: 6,
  startingCartridges: 2,
  basicsPerCartridge: 2,
  quickReloadBasics: 4,
  quickReloadCdMs: 1000,
  quickReloadMpRestore: 3,
  quickReloadMpIcdMs: 2000,
  /** Trigger Rush: 12s CD, 10 MP, 5s duration, +25% ASPD; Empowered (2 cartridges): 5 follow-up shots of 45% ATK (fixed, can crit, no cartridges/procs). */
  triggerRushDurationMs: 5000,
  triggerRushAspdPct: 25,
  triggerRushEmpowerCost: 2,
  triggerRushFollowUpAtkMul: 0.45,
  triggerRushMaxFollowUps: 5,
  /** Deadeye Cannon: Forced Neutral Physical, 7t range, 0.65s aim, 10s CD, 14 MP. */
  deadeyeRange: 7,
  deadeyeAimMs: 650,
  deadeyeBaseAtkMul: 2.0,
  deadeyeEmpoweredBonusAtkMul: 0.8,
  deadeyeBaseDefBypassPct: 25,
  deadeyeEmpowerCost: 3,
  deadeyeEmpoweredAtkMul: 2.8,
  deadeyeEmpoweredDefBypassPct: 35,
  deadeyeEmpoweredCritDmgBonusPct: 25,
} as const;
