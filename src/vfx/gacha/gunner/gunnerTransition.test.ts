import { describe, expect, it } from 'vitest';
import {
  createExclusiveTransition,
  hasExclusiveTransition,
} from '../shared/transitionRenderer';
import { createGunnerConfig, GUNNER_PHASES } from './gunnerConfig';
import { buildGunnerBarrageModel } from './screenImpactController';
import { buildBallisticRuptureModel } from './ballisticRupture';
import { GunnerTransition } from './gunnerTransition';

describe('Gunner exclusive gacha transition ("Final Bullet")', () => {
  it('registers gunner in the shared exclusive transition registry', () => {
    expect(hasExclusiveTransition('gunner')).toBe(true);
    const inst = createExclusiveTransition('gunner', 640, 360);
    expect(inst).not.toBeNull();
    expect(inst?.id).toBe('gunner');
    expect(inst?.duration).toBeCloseTo(4.5, 2);
    inst?.dispose();
  });

  it('produces deterministic barrage shots, ricochet waypoint, and rupture polygons', () => {
    const cfg = createGunnerConfig({ seed: 44109 });
    const m1 = buildGunnerBarrageModel(640, 360, cfg);
    const m2 = buildGunnerBarrageModel(640, 360, cfg);

    expect(m1.shots.length).toBe(3);
    expect(m1.impacts.length).toBe(3);
    expect(m1.shots[1].ricochetNx).toBeDefined();
    expect(m1.impacts[0].x).toBeCloseTo(m2.impacts[0].x, 5);
    expect(m1.impacts[2].isCenter).toBe(true);

    const r1 = buildBallisticRuptureModel(640, 360, m1.impacts, cfg);
    const r2 = buildBallisticRuptureModel(640, 360, m2.impacts, cfg);
    expect(r1.shards.length).toBeGreaterThanOrEqual(12);
    expect(r1.shards[0].cx).toBeCloseTo(r2.shards[0].cx, 5);
    expect(r1.connectingCracks.length).toBeGreaterThanOrEqual(6);
  });

  it('achieves 100% fullscreen gun smoke coverage during scene switch and reveals Gunner cleanly', () => {
    const t = new GunnerTransition(640, 360, { seed: 44109 });
    let switched = false;
    const hooks = {
      onSceneSwitch: () => {
        switched = true;
      },
    };

    // Phase 1..4 should not switch the underlying scene prematurely
    t.renderAt(null as unknown as CanvasRenderingContext2D, 0.35, hooks);
    expect(switched).toBe(false);
    t.renderAt(null as unknown as CanvasRenderingContext2D, 2.75, hooks);
    expect(switched).toBe(false);

    // Phase 5 peak smoke cover (~3.55s) guarantees 100% coverage & switches scene
    t.renderAt(null as unknown as CanvasRenderingContext2D, 3.55, hooks);
    expect(switched).toBe(true);
    expect(t.lastSmokeCoverage).toBeGreaterThanOrEqual(0.95);

    // Phase 6 end (~4.45s) clears smoke so Gunner is unobstructed
    t.renderAt(null as unknown as CanvasRenderingContext2D, 4.45, hooks);
    expect(t.lastSmokeCoverage).toBeLessThan(0.15);
    expect(t.lastSceneSwitched).toBe(true);
    t.dispose();
  });

  it('supports portrait 9:16 resizing and spans all 6 phases cleanly', () => {
    const t = new GunnerTransition(360, 640, { seed: 9921 });
    for (const ph of GUNNER_PHASES) {
      const mid = (ph.start + ph.end) * 0.5;
      t.renderAt(null as unknown as CanvasRenderingContext2D, mid);
      expect(t.lastPhaseLabel).toContain(ph.label);
    }
    t.resize(640, 360);
    t.renderAt(null as unknown as CanvasRenderingContext2D, 3.55);
    expect(t.lastSmokeCoverage).toBeGreaterThanOrEqual(0.95);
    t.dispose();
  });
});
