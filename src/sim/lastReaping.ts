export const LAST_REAPING = 'reaper-last-reaping';
export const LEGACY_GRIMS_REAPER = 'reaper-grims-reaper';

export const REAPING = {
  range: 5,
  radius: 4,
  castMs: 1200,
  emergeMs: 1800,
  soulStrikeMs: 1800,
  executeMs: 2200,
  shockwaveMs: 2800,
  dissolveMs: 3300,
  totalMs: 3800,
  lockMs: 2800,
  initialAtkMul: 2.5,
  initialMaxHpFrac: 0.02,
  initialAtkCapMul: 0.5,
  finalAtkMul: 4.5,
  executeAtkMul: 6.75,
  finalMaxHpFrac: 0.05,
  finalAtkCapMul: 1.0,
  baseTotalAtkMul: 7.0,
  executeThreshold: 0.25,
  executeBonusMul: 1.5,
  drPct: 25,
  healPerKillPct: 0.02,
  healCapPct: 0.08,
  cdRefundPerKillMs: 2000,
  cdRefundCapMs: 8000,
  curseHealReduction: 0.40,
  curseMs: 5000,
} as const;

export function deathsCurseHealMultiplier(untilMs: number | undefined, now: number): number {
  return (untilMs ?? 0) > now ? 1 - REAPING.curseHealReduction : 1;
}
