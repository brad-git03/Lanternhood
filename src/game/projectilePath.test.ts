import { describe, expect, it } from 'vitest';
import { projectileArcPx, projectilePath } from './projectilePath';

describe('rear Gunner projectile visual', () => {
  for (const direction of [-1, 1]) {
    it(`uses the barrel angle on rear facing ${direction} and still lands on the target`, () => {
      const muzzle = { x: 32, y: 48 };
      const target = { x: 32 + direction * 70, y: 33 };
      const angle = Math.atan2(-1, direction * 2);
      const lead = { angle, length: 20 };

      expect(projectilePath(muzzle, target, 0, lead)).toEqual({ ...muzzle, angle });
      expect(projectilePath(muzzle, target, 0.05, lead).y).toBeLessThan(
        projectilePath(muzzle, target, 0.05).y,
      );
      expect(projectilePath(muzzle, target, 0.5, lead)).toEqual(projectilePath(muzzle, target, 0.5));
      expect(projectilePath(muzzle, target, 1, lead)).toMatchObject(target);
    });
  }

  it('lobs alchemist flasks along a parabola that still starts and lands on the line', () => {
    const from = { x: 0, y: 100 };
    const to = { x: 200, y: 100 };
    const arc = projectileArcPx('basic-flask', 32);
    expect(arc).toBeGreaterThan(0);
    expect(projectileArcPx('bullet', 32)).toBe(0);
    expect(projectilePath(from, to, 0, undefined, arc)).toMatchObject(from);
    expect(projectilePath(from, to, 1, undefined, arc)).toMatchObject(to);
    expect(projectilePath(from, to, 0.5, undefined, arc).y).toBeCloseTo(100 - arc);
    expect(projectilePath(from, to, 0.25, undefined, arc).angle).toBeLessThan(0);
    expect(projectilePath(from, to, 0.75, undefined, arc).angle).toBeGreaterThan(0);
  });
});
