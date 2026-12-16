import { skillStatusEffect } from './statusEffects';

export const BLESSING_ID = 'priest-blessing';
export const LEGACY_RADIANT_BOLT = 'priest-radiant-bolt';
export const BLESSING_DURATION_MS = skillStatusEffect(BLESSING_ID).durationMs;

const ranks = [
  { damagePct: 8, movePct: 10 },
  { damagePct: 10, movePct: 12 },
  { damagePct: 12, movePct: 14 },
  { damagePct: 14, movePct: 16 },
  { damagePct: 16, movePct: 18 },
];

export function blessingAtRank(rank: number) {
  return ranks[Math.max(1, Math.min(ranks.length, Math.floor(rank))) - 1];
}
