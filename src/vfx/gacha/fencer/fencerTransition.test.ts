import { describe, expect, it } from 'vitest';
import {
  createExclusiveTransition,
  hasExclusiveTransition,
} from '../shared/transitionRenderer';
import { FENCER_PHASES, createFencerConfig } from './fencerConfig';
import { getPrecisionThrustSpecs } from './thrustRenderer';
import { getPuncturePoints } from './punctureSystem';
import { computeCrestCentroid } from './geometricConnections';
import { buildFanRevealModel } from './fanReveal';
import { FencerTransition } from './fencerTransition';

describe('Fencer exclusive gacha transition ("Piercing Elegance")', () => {
  it('registers fencer in the shared exclusive transition registry', () => {
    expect(hasExclusiveTransition('fencer')).toBe(true);
    const inst = createExclusiveTransition('fencer', 640, 360);
    expect(inst).not.toBeNull();
    expect(inst?.id).toBe('fencer');
    expect(inst?.duration).toBeCloseTo(4.5, 2);
    inst?.dispose();
  });

  it('aligns persistent punctures with exact thrust endpoints and builds symmetric fan sections', () => {
    const cfg = createFencerConfig({ seed: 52917 });
    const thrusts = getPrecisionThrustSpecs();
    const punctures = getPuncturePoints(640, 360, cfg);
    expect(thrusts.length).toBe(3);
    expect(punctures.length).toBe(3);

    for (let i = 0; i < 3; i++) {
      expect(punctures[i].x).toBeCloseTo(thrusts[i].endNx * 640, 4);
      expect(punctures[i].y).toBeCloseTo(thrusts[i].endNy * 360, 4);
    }

    const centroid = computeCrestCentroid(punctures);
    const fan = buildFanRevealModel(640, 360, centroid.x, centroid.y, cfg);
    expect(fan.sections.length).toBe(12);
    expect(fan.centerX).toBeCloseTo(centroid.x, 4);
    expect(fan.centerY).toBeCloseTo(centroid.y, 4);

    // Balanced left/right opposing fan sides
    const leftCount = fan.sections.filter((s) => s.side === -1).length;
    const rightCount = fan.sections.filter((s) => s.side === 1).length;
    expect(leftCount).toBe(rightCount);
  });

  it('switches scene only while fan sections seal 100% and opens cleanly for Fencer reveal', () => {
    const t = new FencerTransition(640, 360, { seed: 52917 });
    let switched = false;
    const hooks = {
      onSceneSwitch: () => {
        switched = true;
      },
    };

    // Phases 1..5 must not reveal the Fencer salon early
    t.renderAt(null as unknown as CanvasRenderingContext2D, 0.45, hooks);
    expect(switched).toBe(false);
    t.renderAt(null as unknown as CanvasRenderingContext2D, 3.10, hooks);
    expect(switched).toBe(false);

    // Phase 6 start (~3.30s) seals 100% coverage & switches scene cleanly
    t.renderAt(null as unknown as CanvasRenderingContext2D, 3.30, hooks);
    expect(switched).toBe(true);
    expect(t.lastFanCoverage).toBeGreaterThanOrEqual(0.99);

    // Phase 7 reveal (~4.35s) fan sections are completely cleared
    t.renderAt(null as unknown as CanvasRenderingContext2D, 4.35, hooks);
    expect(t.lastFanCoverage).toBeLessThan(0.05);
    expect(t.lastSceneSwitched).toBe(true);
    t.dispose();
  });

  it('supports portrait 9:16 resizing and spans all 7 phases cleanly', () => {
    const t = new FencerTransition(360, 640, { seed: 88213 });
    for (const ph of FENCER_PHASES) {
      const mid = (ph.start + ph.end) * 0.5;
      t.renderAt(null as unknown as CanvasRenderingContext2D, mid);
      expect(t.lastPhaseLabel).toContain(ph.label);
    }
    t.resize(640, 360);
    t.renderAt(null as unknown as CanvasRenderingContext2D, 3.30);
    expect(t.lastFanCoverage).toBeGreaterThanOrEqual(0.99);
    t.dispose();
  });
});
