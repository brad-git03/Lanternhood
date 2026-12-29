import type { Direction } from './clips';
import type { GridPoint } from './iso';

export const TRINITY_SEVERANCE = 'warden-trinity-severance';
export const LEGACY_SWORD_SPIN = 'warden-sword-spin';

export const TRINITY = {
  /** Cast trigger range: at least one enemy within Stage 1's 3-tile sweep or Stage 3's 5-tile reach. */
  range: 3.5,
  /** 0-500 ms: stance windup & blade charge. */
  chargeMs: 500,
  /** 500-1400 ms: Stage 1 clockwise sweep (Back -> Left -> Front -> Right, 270 deg). */
  slash1StartMs: 500,
  slash1EndMs: 1400,
  slash1Radius: 3.0,
  slash1AtkMul: 2.0,
  /** 1400-2100 ms: Stage 2 reverse sweep (Back -> Right -> Front -> Left, 270 deg, faster). */
  slash2StartMs: 1400,
  slash2EndMs: 2100,
  slash2Radius: 3.5,
  slash2AtkMul: 2.5,
  /** 2100-2500 ms: Stage 3 gather energy. */
  gatherStartMs: 2100,
  /** 2500-3100 ms: Stage 3 oversized forward crescent wave (120 deg cone, 5 tiles). */
  finalStartMs: 2500,
  finalWaveMs: 500,
  finalEndMs: 3100,
  finalRange: 5.0,
  finalHalfAngleRad: (60 * Math.PI) / 180,
  finalAtkMul: 4.0,
  /** Total combo duration: 3.4 s. */
  totalMs: 3400,
  totalAtkMul: 8.5,
  /** Stage 1: -20% movement speed for 4 s. */
  slowPct: 20,
  slowMs: 4000,
  /** Stage 2: -15% DEF for 5 s. */
  defShredPct: 15,
  defShredMs: 5000,
  /** Stage 3: 1.5 s stun on eligible enemies. */
  stunMs: 1500,
  /** During execution: 25% damage reduction. */
  drPct: 25,
} as const;

/** Unit forward vector in grid space (gx, gy) for each isometric facing direction. */
export const FACING_GRID_VEC: Readonly<Record<Direction, { gx: number; gy: number }>> = {
  ne: { gx: 0, gy: -1 },
  se: { gx: 1, gy: 0 },
  sw: { gx: 0, gy: 1 },
  nw: { gx: -1, gy: 0 },
};

/** Clockwise ring of 4 isometric facings (looking from above in screen space: ne -> se -> sw -> nw). */
const CW_RING: readonly Direction[] = ['ne', 'se', 'sw', 'nw'];

export function rotateFacing(base: Direction, quarterTurnsCw: number): Direction {
  const idx = CW_RING.indexOf(base);
  return CW_RING[((idx + quarterTurnsCw) % 4 + 4) % 4];
}

/**
 * Signed angle (radians, in [-PI, PI]) of vector (from -> to) relative to `facing`'s forward vector.
 * - 0 = Front (in front of Warden)
 * - -PI/2 = Left of Warden
 * - +PI/2 = Right of Warden
 * - ±PI = Back (behind Warden)
 */
export function relativeSweepAngle(from: GridPoint, to: GridPoint, facing: Direction): number {
  const dx = to.gx - from.gx;
  const dy = to.gy - from.gy;
  if (Math.hypot(dx, dy) < 1e-6) return 0;
  const fwd = FACING_GRID_VEC[facing];
  // Screen-space right vector for a given grid forward vector (in iso: x = gx - gy, y = gx + gy)
  // Rotating forward 90 deg CW in grid space: (gx, gy) -> (-gy, gx)
  const right = { gx: -fwd.gy, gy: fwd.gx };
  const fDot = dx * fwd.gx + dy * fwd.gy;
  const rDot = dx * right.gx + dy * right.gy;
  return Math.atan2(rDot, fDot);
}

/**
 * Stage 1 sweeps Back (-PI) -> Left (-PI/2) -> Front (0) -> Right (+PI/2): total +270 deg (+1.5*PI).
 * Returns current sweep angle in [-PI, +PI/2] for progress u in [0, 1].
 */
export function slash1AngleAt(u: number): number {
  const clamped = Math.max(0, Math.min(1, u));
  return -Math.PI + clamped * (1.5 * Math.PI);
}

/**
 * Stage 2 sweeps Back (+PI) -> Right (+PI/2) -> Front (0) -> Left (-PI/2): total -270 deg (-1.5*PI).
 * Returns current sweep angle in [-PI/2, +PI] for progress u in [0, 1].
 */
export function slash2AngleAt(u: number): number {
  const clamped = Math.max(0, Math.min(1, u));
  return Math.PI - clamped * (1.5 * Math.PI);
}

/** Warden's visual body facing at elapsed ms during the 3-stage combo (cycles Back -> Left -> Front -> Right on Stage 1, reverses on Stage 2, locks Front on Stage 3). */
export function trinityBodyFacing(locked: Direction, elapsedMs: number): Direction {
  if (elapsedMs < TRINITY.slash1StartMs) return rotateFacing(locked, 2); // Windup: sword behind back
  if (elapsedMs < TRINITY.slash1EndMs) {
    const u = (elapsedMs - TRINITY.slash1StartMs) / (TRINITY.slash1EndMs - TRINITY.slash1StartMs);
    if (u < 0.25) return rotateFacing(locked, 2); // Back
    if (u < 0.55) return rotateFacing(locked, 3); // Left
    if (u < 0.80) return locked;                  // Front
    return rotateFacing(locked, 1);               // Right
  }
  if (elapsedMs < TRINITY.slash2EndMs) {
    const u = (elapsedMs - TRINITY.slash2StartMs) / (TRINITY.slash2EndMs - TRINITY.slash2StartMs);
    if (u < 0.25) return rotateFacing(locked, 2); // Back
    if (u < 0.55) return rotateFacing(locked, 1); // Right
    if (u < 0.80) return locked;                  // Front
    return rotateFacing(locked, 3);               // Left
  }
  return locked; // Stage 3 gather + forward crescent + recovery: planted forward
}

export function trinityDefMultiplier(untilMs: number | undefined, timeMs: number): number {
  return untilMs !== undefined && timeMs < untilMs ? 1 - TRINITY.defShredPct / 100 : 1;
}

export function trinitySlowFactor(untilMs: number | undefined, timeMs: number): number {
  return untilMs !== undefined && timeMs < untilMs ? 1 - TRINITY.slowPct / 100 : 1;
}
