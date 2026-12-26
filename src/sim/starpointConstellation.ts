export const STARPOINT_CONSTELLATION = 'fencer-starpoint-constellation';
export const LEGACY_THOUSANDFOLD = 'fencer-thousandfold-thrust';

export const STARPOINT = {
  range: 5,
  radius: 3.5,
  castMs: 500,
  lungeStartMs: 600,
  lungeIntervalMs: 220,
  lungeCount: 5,
  detonationMs: 1850,
  returnMs: 2150,
  totalMs: 2600,
  lungeAtk: 1.1,
  detonationAtk: 2.5,
  totalAtk: 8.0,
  exposedBonusPct: 15,
  exposedMs: 5000,
  exposedFinisherMul: 1.25,
  dr: 0.25,
} as const;

/** Compute the 5 pentagram star vertices around `center` at radius `r`. */
export function starVertices(center: { gx: number; gy: number }, r = STARPOINT.radius * 0.88): { gx: number; gy: number }[] {
  // Pentagram tracing order: 0 -> 2 -> 4 -> 1 -> 3 -> 0
  const order = [0, 2, 4, 1, 3];
  return order.map((k) => {
    const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
    return { gx: center.gx + Math.cos(a) * r, gy: center.gy + Math.sin(a) * r };
  });
}
