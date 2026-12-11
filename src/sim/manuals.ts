export const MANUAL_KINDS = ['exp', 'drop'] as const;
export type ManualKind = typeof MANUAL_KINDS[number];

export const MANUAL_TIERS = {
  25: { minutes: 15, price: 12 },
  50: { minutes: 30, price: 28 },
  100: { minutes: 30, price: 45 },
} as const;
export const MANUAL_PERCENTAGES = [25, 50, 100] as const;
export type ManualTier = typeof MANUAL_PERCENTAGES[number];
export type ActiveManuals = Partial<Record<ManualKind, { tier: ManualTier; remainingMs: number }>>;

export function normalizeManuals(raw: unknown): ActiveManuals {
  const manuals: ActiveManuals = {};
  if (!raw || typeof raw !== 'object') return manuals;

  for (const kind of MANUAL_KINDS) {
    const manual = (raw as ActiveManuals)[kind];
    if (!manual || !MANUAL_PERCENTAGES.includes(manual.tier)) continue;
    if (!Number.isSafeInteger(manual.remainingMs) || manual.remainingMs <= 0) continue;
    manuals[kind] = { tier: manual.tier, remainingMs: manual.remainingMs };
  }
  return manuals;
}

export function elapseManuals(manuals: ActiveManuals, elapsedMs: number): ActiveManuals {
  const next: ActiveManuals = {};
  for (const kind of MANUAL_KINDS) {
    const manual = manuals[kind];
    if (manual && manual.remainingMs > elapsedMs) {
      next[kind] = { ...manual, remainingMs: manual.remainingMs - elapsedMs };
    }
  }
  return next;
}

export function boostedCombatXp(xp: number, tier = 0): number {
  return Math.round(xp * (1 + tier / 100));
}
