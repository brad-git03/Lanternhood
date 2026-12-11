import type { Direction } from './clips';
import type { GridPoint } from './iso';

export interface FormationCell { side: number; row: number }
export const FORMATION_HALF_WIDTH = 2;
export const FORMATION_DEPTH = 13;
export const FORMATION_TEMPLATES = ['Single File', 'Two Columns', 'Wedge'] as const;
export type FormationTemplate = typeof FORMATION_TEMPLATES[number];

export function formationTemplate(template: FormationTemplate, count: number): FormationCell[] {
  return Array.from({ length: count }, (_, i) => {
    if (template === 'Two Columns') return { side: i % 2 === 0 ? -1 : 1, row: Math.floor(i / 2) + 1 };
    if (template === 'Wedge') {
      const row = Math.floor(i / 2) + 1;
      return { side: Math.min(row, FORMATION_HALF_WIDTH) * (i % 2 === 0 ? -1 : 1), row };
    }
    return { side: 0, row: i + 1 };
  });
}

export const sameFormationCell = (a: FormationCell, b: FormationCell): boolean => a.side === b.side && a.row === b.row;

export function isFormationCell(cell: unknown): cell is FormationCell {
  if (!cell || typeof cell !== 'object') return false;
  const { side, row } = cell as Partial<FormationCell>;
  return Number.isInteger(side) && Math.abs(side!) <= FORMATION_HALF_WIDTH &&
    Number.isInteger(row) && row! >= 1 && row! <= FORMATION_DEPTH;
}

export function isSingleFile(pattern: readonly FormationCell[]): boolean {
  return pattern.every((cell, i) => cell.side === 0 && cell.row === i + 1);
}

/** Preserve valid positions and fill missing slots from the rear, including old saves. */
export function fitFormationPattern(raw: unknown, count: number): FormationCell[] {
  if (!Array.isArray(raw)) return formationTemplate('Single File', count);
  const taken: FormationCell[] = [];
  const cells = Array.from({ length: count }, (_, i) => {
    const cell: unknown = raw[i];
    if (!isFormationCell(cell) || taken.some((other) => sameFormationCell(other, cell))) return null;
    const copy = { side: cell.side, row: cell.row };
    taken.push(copy);
    return copy;
  });
  return cells.map((cell) => {
    if (cell) return cell;
    const rear = taken.reduce((row, other) => Math.max(row, other.row), 0);
    const rows = Array.from({ length: FORMATION_DEPTH }, (_, i) => i + 1);
    const candidates = [...rows.slice(rear), ...rows.slice(0, rear).reverse()].flatMap((row) =>
      [0, -1, 1, -2, 2].map((side) => ({ side, row })));
    const open = candidates.find((candidate) => !taken.some((other) => sameFormationCell(other, candidate)))!;
    taken.push(open);
    return open;
  });
}

/** Positive side is the leader's right, and positive row is behind them. */
export function formationPoint(origin: GridPoint, facing: Direction, { side, row }: FormationCell): GridPoint {
  switch (facing) {
    case 'se': return { gx: origin.gx - row, gy: origin.gy + side };
    case 'sw': return { gx: origin.gx - side, gy: origin.gy - row };
    case 'nw': return { gx: origin.gx + row, gy: origin.gy - side };
    case 'ne': return { gx: origin.gx + side, gy: origin.gy + row };
  }
}
