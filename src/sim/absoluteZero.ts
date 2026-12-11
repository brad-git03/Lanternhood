import tuning from '../../assets/monsters/skarr/absolute-zero/combat.json';
import { isFloor, type Cell, type RoomDef } from './room';

export const ABSOLUTE_ZERO = tuning;

/** Reference rows follow increasing gy, columns follow increasing gx. */
export function absoluteZeroFootprint(room: RoomDef, center: Cell): Cell[] {
  const cells: Cell[] = [];
  const half = Math.floor(tuning.mask.length / 2);
  for (const [y, row] of tuning.mask.entries()) {
    for (let x = 0; x < row.length; x++) {
      const cell = { gx: center.gx + x - half, gy: center.gy + y - half };
      if (row[x] === '#' && isFloor(room, cell)) cells.push(cell);
    }
  }
  return cells;
}
