export const THOUSAND_CUTS = 'rogue-thousand-cuts';
export const LEGACY_SONIC_SLASH = 'rogue-sonic-slash';

export const CUTS = {
  range: 5,
  radius: 3.5,
  castMs: 400,
  vanishMs: 800,
  slashCount: 8,
  slashIntervalMs: 200,
  finisherMs: 2400,
  returnMs: 2800,
  totalMs: 3100,
  slashAtk: 0.65,
  finisherAtk: 2.8,
  totalAtk: 8.0,
  dr: 0.30,
  bleedAtkPerSec: 0.30,
  bleedMs: 5000,
  bleedTickMs: 1000,
  healReduction: 0.25,
} as const;

export function deepWoundHealMultiplier(untilMs: number | undefined, now: number): number {
  return (untilMs ?? 0) > now ? 1 - CUTS.healReduction : 1;
}
