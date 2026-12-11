import { describe, expect, it } from 'vitest';
import { gridToMinimap, minimapCell, minimapProjection, minimapToGrid } from './minimapProjection';

const bounds = { minGx: 0, maxGx: 63, minGy: 0, maxGy: 63 };

describe('minimap projection', () => {
  it('centers radar on a fractional party position and maps both axes at tile scale', () => {
    const focus = { gx: 25.25, gy: 32.75 };
    const radar = minimapProjection('radar', 132, 64, focus);
    expect(gridToMinimap(radar, focus)).toEqual({ x: 66, y: 66 });
    const point = { gx: 28.25, gy: 29.75 };
    expect(gridToMinimap(radar, point)).toEqual({ x: 84, y: 48 });
    expect(minimapToGrid(radar, { x: 84, y: 48 })).toEqual(point);
    expect(minimapCell(radar, { x: 84, y: 48 }, bounds)).toEqual({ gx: 28, gy: 29 });
  });

  it('keeps all four grid corners inside the fit circle and ignores the radar focus', () => {
    const fit = minimapProjection('fit', 96, 64, { gx: 2.5, gy: 32.5 });
    expect(gridToMinimap(fit, { gx: 32, gy: 32 })).toEqual({ x: 48, y: 48 });
    for (const gx of [0, 64]) {
      for (const gy of [0, 64]) {
        const corner = gridToMinimap(fit, { gx, gy });
        expect(Math.hypot(corner.x - 48, corner.y - 48)).toBeLessThan(48);
      }
    }
    const point = { gx: 63.5, gy: 0.5 };
    const pixel = gridToMinimap(fit, point);
    expect(minimapToGrid(fit, pixel).gx).toBeCloseTo(point.gx);
    expect(minimapToGrid(fit, pixel).gy).toBeCloseTo(point.gy);
    expect(minimapCell(fit, pixel, bounds)).toEqual({ gx: 63, gy: 0 });
  });

  it('ignores clipped corners, unpainted fit margins, and cells outside a rectangular arena', () => {
    const guildBounds = { minGx: 0, maxGx: 39, minGy: 0, maxGy: 27 };
    const fit = minimapProjection('fit', 100, 40, { gx: 5.5, gy: 13.5 });
    expect(minimapCell(fit, { x: 0, y: 0 }, guildBounds)).toBeUndefined();
    expect(minimapCell(fit, { x: 3, y: 50 }, guildBounds)).toBeUndefined();
    expect(minimapCell(fit, gridToMinimap(fit, { gx: 20.5, gy: 28.5 }), guildBounds)).toBeUndefined();
    const radar = minimapProjection('radar', 100, 64, { gx: 2.5, gy: 32.5 });
    expect(minimapCell(radar, { x: 20, y: 50 }, bounds)).toBeUndefined();
    expect(minimapCell(radar, { x: 3, y: 3 }, bounds)).toBeUndefined();
  });
});
