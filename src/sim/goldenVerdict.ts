import type { Direction } from './clips';
import { SKILL_COMBAT_BY_ID } from './combatSkills';
import { facingFromGridDelta, type GridPoint } from './iso';
import { cellOf, isFloor, type RoomDef } from './room';
import { SWORD_SLASH_AXES } from './swordSlash';

/** Keep the original ultimate ID for learned levels, unlocks and loadouts. */
export const GOLDEN_VERDICT = 'warden-sword-spin';
export const VERDICT_COMBAT = SKILL_COMBAT_BY_ID[GOLDEN_VERDICT];
export const VERDICT_REACH = VERDICT_COMBAT?.spread?.length ?? 8;
export const VERDICT_CONTACT_HOLD_MS = 100;

export function goldenVerdictPattern(room: RoomDef, origin: GridPoint, aim: GridPoint, fallback: Direction) {
  const dx = aim.gx - origin.gx, dy = aim.gy - origin.gy;
  const facing = facingFromGridDelta(dx, dy, fallback);
  const forward = SWORD_SLASH_AXES[facing];
  const side = -forward.gy * dx + forward.gx * dy < 0 ? -1 : 1;
  const base = cellOf(origin);
  const cells = [];
  let bladeReach = 0;
  for (const lane of [0, side]) {
    for (let n = 1; n <= VERDICT_REACH; n++) {
      const gx = base.gx + n * forward.gx - lane * forward.gy;
      const gy = base.gy + n * forward.gy + lane * forward.gx;
      if (!isFloor(room, { gx, gy })) break;
      cells.push({ gx, gy });
      if (!lane) bladeReach = (gx + .5 - origin.gx) * forward.gx + (gy + .5 - origin.gy) * forward.gy;
    }
  }
  // Fit a shortened swing to the last valid tile in the sword's lane.
  return { facing, cells, bladeReach: Math.min(VERDICT_REACH, Math.max(.35, bladeReach)) };
}
