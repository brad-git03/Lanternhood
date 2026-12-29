import { cellOf } from './room';
import type { GridPoint } from './iso';

export const GLACIAL_CATACLYSM = 'cryomancer-glacial-cataclysm';
export const LEGACY_ABSOLUTE_ZERO = 'cryomancer-absolute-zero';
export const LEGACY_ETERNAL_GLACIER = 'cryomancer-eternal-glacier-obelisk';

export const GLACIAL = {
  range: 7,
  patternRadius: 5,
  castMs: 1500,
  /** 1500 ms: simultaneous crystal eruption (450% MATK) + 2 Chill + 3 s Freeze (-15% ASPD/cast vs bosses 3s) + -20% MDEF (5 s). */
  eruptMs: 1500,
  /** 4500 ms (3 s later): simultaneous ice shatter (400% MATK). */
  shatterMs: 4500,
  totalMs: 5400,
  eruptMatkMul: 4.5,
  shatterMatkMul: 4.0,
  totalMatkMul: 8.5,
  eruptChillStacks: 2,
  freezeMs: 3000,
  bossSlowMs: 3000,
  mdefShredPct: 20,
  fractureMs: 5000,
} as const;

/**
 * Generates the Cryomancer snowflake tile formation (radius 5) centered on `center`:
 * - 3×3 crystalline hub around center
 * - 4 cardinal arms extending to ±5 tiles along gx and gy
 * - 4 diagonal crystalline branches extending to ±3 tiles (|dx| === |dy|)
 * Unmarked tiles remain completely safe.
 */
export function glacialSnowflakeCells(center: GridPoint): Array<{ gx: number; gy: number }> {
  const c = cellOf(center);
  const seen = new Set<string>();
  const cells: Array<{ gx: number; gy: number }> = [];
  const add = (dx: number, dy: number) => {
    const gx = c.gx + dx;
    const gy = c.gy + dy;
    const key = `${gx},${gy}`;
    if (seen.has(key)) return;
    seen.add(key);
    cells.push({ gx, gy });
  };
  // Center 3x3 frost hub
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) add(dx, dy);
  }
  // 4 cardinal arms up to radius 5
  for (let d = 2; d <= GLACIAL.patternRadius; d++) {
    add(d, 0);
    add(-d, 0);
    add(0, d);
    add(0, -d);
  }
  // 4 diagonal snowflake spokes up to radius 3 + crystal barbs at d=2
  for (let d = 2; d <= 3; d++) {
    add(d, d);
    add(d, -d);
    add(-d, d);
    add(-d, -d);
  }
  return cells;
}

/** Crystal pillar anchor offsets (subset of prominent snowflake hubs/tips for tall erupting spires). */
export const SNOWFLAKE_CRYSTAL_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0, -3], [0, 3], [-3, 0], [3, 0],
  [-2, -2], [2, -2], [-2, 2], [2, 2],
];
