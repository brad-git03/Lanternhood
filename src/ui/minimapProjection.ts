import type { GridPoint, ScreenPoint } from '../sim/iso';
import { cellOf, type Cell, type RoomDef } from '../sim/room';

export type MinimapMode = 'radar' | 'fit';

interface MinimapProjection {
  origin: ScreenPoint;
  pixelsPerTile: number;
  diameter: number;
}

export function minimapProjection(
  mode: MinimapMode, diameter: number, size: number, focus: GridPoint,
): MinimapProjection {
  const center = mode === 'fit' ? { gx: size / 2, gy: size / 2 } : focus;
  const pixelsPerTile = mode === 'fit'
    ? diameter * 0.92 / (Math.SQRT2 * size)
    : diameter / Math.min(22, size);
  return {
    diameter,
    pixelsPerTile,
    origin: {
      x: diameter / 2 - center.gx * pixelsPerTile,
      y: diameter / 2 - center.gy * pixelsPerTile,
    },
  };
}

export function gridToMinimap(p: MinimapProjection, point: GridPoint): ScreenPoint {
  return { x: p.origin.x + point.gx * p.pixelsPerTile, y: p.origin.y + point.gy * p.pixelsPerTile };
}

export function minimapToGrid(p: MinimapProjection, point: ScreenPoint): GridPoint {
  return { gx: (point.x - p.origin.x) / p.pixelsPerTile, gy: (point.y - p.origin.y) / p.pixelsPerTile };
}

export function minimapCell(
  p: MinimapProjection, point: ScreenPoint,
  bounds: RoomDef['bounds'],
): Cell | undefined {
  const radius = p.diameter / 2;
  if (Math.hypot(point.x - radius, point.y - radius) > radius) return;
  const cell = cellOf(minimapToGrid(p, point));
  if (cell.gx >= bounds.minGx && cell.gx <= bounds.maxGx &&
      cell.gy >= bounds.minGy && cell.gy <= bounds.maxGy) return cell;
}
