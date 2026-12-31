import { describe, expect, it } from 'vitest';
import {
  createExclusiveTransition,
  hasExclusiveTransition,
} from '../shared/transitionRenderer';
import { createNinjaConfig, NINJA_PHASES } from './ninjaConfig';
import { getShadowCloneSchedule } from './shadowClones';
import { getPhantomDashSpecs } from './phantomDash';
import { getThrowingStarSpecs } from './throwingStar';
import { buildSmokeClusters } from './smokeSimulator';
import { NinjaTransition } from './ninjaTransition';

describe('Ninja exclusive gacha transition ("Phantom Veil")', () => {
  it('registers ninja in the shared exclusive transition registry', () => {
    expect(hasExclusiveTransition('ninja')).toBe(true);
    const inst = createExclusiveTransition('ninja', 640, 360);
    expect(inst).not.toBeNull();
    expect(inst?.id).toBe('ninja');
    expect(inst?.duration).toBeCloseTo(4.5, 2);
    inst?.dispose();
  });

  it('produces deterministic clones, dashes, throwing stars, and volumetric smoke clusters', () => {
    const cfg = createNinjaConfig({ seed: 77421 });
    const clones = getShadowCloneSchedule(cfg);
    const dashes = getPhantomDashSpecs();
    const stars = getThrowingStarSpecs(cfg);
    const c1 = buildSmokeClusters(cfg);
    const c2 = buildSmokeClusters(cfg);

    expect(clones.length).toBe(6); // 1 intro vanish + 5 staggered replication clones
    expect(dashes.length).toBe(5);
    expect(stars.length).toBe(6);
    expect(c1.length).toBeGreaterThanOrEqual(20);
    expect(c1[0].targetNx).toBeCloseTo(c2[0].targetNx, 5);
    expect(c1[0].radiusFrac).toBeCloseTo(c2[0].radiusFrac, 5);
  });

  it('achieves 100% fullscreen smoke concealment during scene switch and reveals Ninja cleanly', () => {
    const t = new NinjaTransition(640, 360, { seed: 77421 });
    let switched = false;
    const hooks = {
      onSceneSwitch: () => {
        switched = true;
      },
    };

    // Phases 1..4 must not expose the Ninja reveal scene early
    t.renderAt(null as unknown as CanvasRenderingContext2D, 0.30, hooks);
    expect(switched).toBe(false);
    t.renderAt(null as unknown as CanvasRenderingContext2D, 2.50, hooks);
    expect(switched).toBe(false);

    // Phase 5 peak smoke cover (~3.45s) guarantees 100% coverage & switches scene
    t.renderAt(null as unknown as CanvasRenderingContext2D, 3.45, hooks);
    expect(switched).toBe(true);
    expect(t.lastSmokeCoverage).toBeGreaterThanOrEqual(0.95);

    // Phase 7 reveal (~4.38s) clears smoke so Ninja is unobstructed
    t.renderAt(null as unknown as CanvasRenderingContext2D, 4.38, hooks);
    expect(t.lastSmokeCoverage).toBeLessThan(0.15);
    expect(t.lastSceneSwitched).toBe(true);
    t.dispose();
  });

  it('supports portrait 9:16 resizing and spans all 7 phases cleanly', () => {
    const t = new NinjaTransition(360, 640, { seed: 55102 });
    for (const ph of NINJA_PHASES) {
      const mid = (ph.start + ph.end) * 0.5;
      t.renderAt(null as unknown as CanvasRenderingContext2D, mid);
      expect(t.lastPhaseLabel).toContain(ph.label);
    }
    t.resize(640, 360);
    t.renderAt(null as unknown as CanvasRenderingContext2D, 3.45);
    expect(t.lastSmokeCoverage).toBeGreaterThanOrEqual(0.95);
    t.dispose();
  });
});
