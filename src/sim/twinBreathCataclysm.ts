export const TWIN_BREATH_CATACLYSM = 'dragoon-twin-breath-cataclysm';
export const LEGACY_DRAGON_DASH = 'dragoon-dragon-dash';

export const TWIN_BREATH = {
  range: 8,
  length: 8,
  halfWidth: 1.5,
  castMs: 800,
  pulseStartMs: 800,
  pulseIntervalMs: 280,
  pulseCount: 5,
  lockMs: 2200,
  totalMs: 2550,
  pulseAtk: 1.6,
  totalAtk: 8.0,
  finalMaxHpPct: 0.06,
  finalAtkCapMul: 1.2,
  drPct: 30,
  pushbackTiles: 1.5,
  pushbackPerPulse: 0.3,
  scorchedDefPct: 25,
  scorchedMs: 5000,
} as const;

export function scorchedArmorDefMultiplier(untilMs: number | undefined, timeMs: number): number {
  if (untilMs !== undefined && timeMs < untilMs) {
    return 1 - TWIN_BREATH.scorchedDefPct / 100;
  }
  return 1;
}
