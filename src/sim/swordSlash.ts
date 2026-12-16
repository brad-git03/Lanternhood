import type { Direction } from './clips';
import type { GridPoint } from './iso';
import { SKILL_COMBAT_BY_ID } from './combatSkills';

export const SWORD_SLASH = 'warden-sword-slash';
export const SWORD_SLASH_COMBAT = SKILL_COMBAT_BY_ID[SWORD_SLASH];
export const SWORD_SLASH_AXES: Readonly<Record<Direction, GridPoint>> = {
  se: { gx: 1, gy: 0 }, sw: { gx: 0, gy: 1 }, nw: { gx: -1, gy: 0 }, ne: { gx: 0, gy: -1 },
};

export interface SwordSlashWave {
  id: number;
  source: string;
  primary: string;
  from: GridPoint;
  pos: GridPoint;
  axis: GridPoint;
  startedAt: number;
  maxDistance: number;
  distance: number;
  damage: number;
  contacts: Set<string>;
}
