// Effect E: Multi-Strike Timeline (Phase 4 — Unseen Swordsmanship).
// Orchestrates the three rapid, straight, intersecting katana strikes:
//   1. Ascending Cut (~2.45s): lower-left -> upper-right
//   2. Descending Cut (~2.72s): upper-left -> lower-right (forms clean X)
//   3. Horizon Severance (~3.00s): right -> left slightly below center (sharpest decisive cut)

import { buildCutLine, type CutLine } from './precisionSlash';
import type { SamuraiTransitionConfig } from './samuraiConfig';

const DEG = Math.PI / 180;

export function buildSamuraiStrikes(
  width: number,
  height: number,
  phase4Duration: number,
  config: Pick<
    SamuraiTransitionConfig,
    'strike1AngleDeg' | 'strike2AngleDeg' | 'strike3AngleDeg' | 'strike3OffsetY'
  >,
): CutLine[] {
  const cx = width * 0.5;
  const cy = height * 0.5;

  // Strike 1 — Ascending Cut: lower-left -> upper-right (negative angle in screen Y-down coords)
  const s1 = buildCutLine(
    0,
    'Ascending Cut',
    width,
    height,
    cx,
    cy - height * 0.02,
    config.strike1AngleDeg * DEG,
    phase4Duration * 0.06,
    1.0,
  );

  // Strike 2 — Descending Cut: upper-left -> lower-right (positive angle -> clean X with Strike 1)
  const s2 = buildCutLine(
    1,
    'Descending Cut',
    width,
    height,
    cx,
    cy - height * 0.02,
    config.strike2AngleDeg * DEG,
    phase4Duration * 0.40,
    1.05,
  );

  // Strike 3 — Horizon Severance: right -> left (180 deg + offset), passing slightly below center
  const s3 = buildCutLine(
    2,
    'Horizon Severance',
    width,
    height,
    cx,
    cy + height * config.strike3OffsetY,
    (180 + config.strike3AngleDeg) * DEG,
    phase4Duration * 0.74,
    1.28,
  );

  return [s1, s2, s3];
}
