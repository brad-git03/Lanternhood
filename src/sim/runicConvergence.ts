export const RUNIC_CONVERGENCE = 'aegis-sage-runic-convergence';
export const LEGACY_ARCANE_BARRIER = 'aegis-sage-arcane-barrier';

export const CONVERGENCE = {
  range: 6,
  radius: 4.5,
  castMs: 800,
  /** 3 elemental waves (Fire -> Water -> Wind) + Golden Runic Supernova finale. */
  waveTimes: [800, 1250, 1700] as const,
  supernovaMs: 2250,
  totalMs: 2850,
  waveMatkMul: 1.8,
  supernovaMatkMul: 2.6,
  totalMatkMul: 8.0,
  /** Enemy MDEF shred: -25% for 5 s. */
  mdefShredPct: 25,
  mdefShredMs: 5000,
  /** Ally Aegis Ward inside/near astrolabe: 15% Max HP shield for 5 s. */
  allyShieldMaxHpPct: 15,
  allyShieldMs: 5000,
} as const;

export function runicMdefMultiplier(untilMs: number | undefined, timeMs: number): number {
  if (untilMs !== undefined && timeMs < untilMs) {
    return 1 - CONVERGENCE.mdefShredPct / 100;
  }
  return 1;
}
