import { DIRECTIONS, type Direction } from './clips';

export const DEATH_CAROUSEL = 'gunner-death-carousel';
export const LEGACY_LEAD_HAIL = 'gunner-lead-hail';
export const CAROUSEL = {
  radius: 4, intervalMs: 300, bursts: 10, durationMs: 3000, recoveryMs: 700,
  burstAtk: .55, finaleAtk: 3.0, totalAtk: 8.5, move: .8, reduction: .25,
  accuracyFactor: .7, accuracyMs: 4000, knockback: 1.5,
} as const;

export function carouselFacingAt(initial: Direction, elapsed: number): Direction {
  const firstTurn = Math.min(4, Math.floor(Math.max(0, elapsed) / 250));
  const fasterTurns = Math.floor(Math.max(0, elapsed - 1000) / 150);
  return DIRECTIONS[(DIRECTIONS.indexOf(initial) + firstTurn + fasterTurns) % DIRECTIONS.length];
}

export function carouselAccuracyChance(chance: number, untilMs: number | undefined, now: number) {
  return Math.max(5, chance * ((untilMs ?? 0) > now ? CAROUSEL.accuracyFactor : 1));
}
