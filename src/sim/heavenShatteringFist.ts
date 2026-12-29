export const HEAVEN_SHATTERING_FIST = 'brawler-heaven-shattering-fist';
export const LEGACY_FINAL_FIST = 'brawler-final-fist';

export const HEAVEN_FIST = {
  castMs: 1000,
  lockMs: 2900,
  totalMs: 2900,
  waves: [
    { atMs: 1300, radius: 1.5, atk: 3.5, effect: 'fist-wave-1' },
    { atMs: 1700, radius: 2.5, atk: 2.5, effect: 'fist-wave-2' },
    { atMs: 2100, radius: 4.0, atk: 2.0, effect: 'fist-wave-3' },
  ] as const,
  totalAtk: 8.0,
  empoweredFinalBonusAtk: 1.0,
  stunMs: 2000,
  slowFactor: 0.65,
  slowMs: 4000,
  defReduction: 0.20,
  defMs: 5000,
} as const;

export function fracturedArmorDefMultiplier(untilMs: number | undefined, now: number): number {
  return (untilMs ?? 0) > now ? 1 - HEAVEN_FIST.defReduction : 1;
}

export function heavenFistSlowFactor(untilMs: number | undefined, now: number): number {
  return (untilMs ?? 0) > now ? HEAVEN_FIST.slowFactor : 1;
}
