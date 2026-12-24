import type { Direction } from './clips';
import { SKILL_COMBAT_BY_ID } from './combatSkills';
import type { GridPoint } from './iso';
import { cellOf, isFloor, type RoomDef } from './room';
import { SWORD_SLASH_AXES } from './swordSlash';

// Keep the ultimate's persisted skill ID and equipped casting clip.
export const DREAD_SKULL = 'necromancer-army-of-the-dead';
export const DREAD_SKULL_COMBAT = SKILL_COMBAT_BY_ID[DREAD_SKULL];
export const DREAD_SKULL_HALF_WIDTH = 1.5;

export function dreadSkullDestination(room: RoomDef, origin: GridPoint, facing: Direction): GridPoint {
  const axis = SWORD_SLASH_AXES[facing];
  const coordinate = axis.gx ? origin.gx : origin.gy;
  const sign = axis.gx || axis.gy;
  const firstEdge = sign > 0 ? Math.floor(coordinate) + 1 - coordinate : coordinate - Math.floor(coordinate);
  let reach = DREAD_SKULL_COMBAT.range ?? 12;
  const at = (distance: number) => ({ gx: origin.gx + axis.gx * distance, gy: origin.gy + axis.gy * distance });
  for (let edge = firstEdge; edge <= reach; edge++) {
    if (!isFloor(room, cellOf(at(edge + 1e-6)))) {
      reach = Math.max(0, edge - 1e-6);
      break;
    }
  }
  return at(reach);
}

/** Closest point on this step's swept centerline for a 3 × 3 square. */
export function dreadSkullContact(from: GridPoint, to: GridPoint, target: GridPoint): GridPoint | undefined {
  const nearest = (a: number, b: number, value: number) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), value));
  const gx = nearest(from.gx, to.gx, target.gx);
  const gy = nearest(from.gy, to.gy, target.gy);
  if (Math.abs(gx - target.gx) > DREAD_SKULL_HALF_WIDTH || Math.abs(gy - target.gy) > DREAD_SKULL_HALF_WIDTH) return;
  return { gx, gy };
}
