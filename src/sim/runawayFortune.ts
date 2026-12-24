export const RUNAWAY_FORTUNE = 'merchant-runaway-fortune';
export const LEGACY_POWER_SWING = 'merchant-power-swing';

export const FORTUNE = {
  range: 7,
  cartHalfWidth: 1.25,
  explosionRadius: 3.0,
  castMs: 700,
  launchMs: 1000,
  travelMs: 800,
  explosionMs: 1800,
  dissolveMs: 2200,
  totalMs: 2700,
  cartAtk: 3.5,
  explosionAtk: 4.5,
  totalAtk: 8.0,
  pushTiles: 1.0,
  stunMs: 1500,
  defReduction: 0.20,
  defMs: 6000,
} as const;

export function brokenEquipmentDefMultiplier(untilMs: number | undefined, now: number): number {
  return (untilMs ?? 0) > now ? 1 - FORTUNE.defReduction : 1;
}
