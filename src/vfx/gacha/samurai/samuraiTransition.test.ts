import { describe, expect, it } from 'vitest';
import {
  buildSamuraiPhaseDefinitions,
  DEFAULT_SAMURAI_CONFIG,
} from './samuraiConfig';
import { buildSamuraiStrikes } from './multiStrikeTimeline';
import { sliceScreenByLines } from './screenPolygonSlice';
import { SamuraiTransition } from './samuraiTransition';
import {
  createExclusiveTransition,
  hasExclusiveTransition,
} from '../shared/transitionRenderer';
import { TransitionTimeline } from '../shared/transitionTimeline';

describe('Samurai exclusive gacha transition ("Severed Moon")', () => {
  it('registers itself in the shared exclusive transition registry', () => {
    expect(hasExclusiveTransition('samurai')).toBe(true);
    const inst = createExclusiveTransition('samurai', 320, 180);
    expect(inst).not.toBeNull();
    expect(inst?.duration).toBeCloseTo(5.5, 5);
    inst?.dispose();
  });

  it('builds the exact 7-phase 5.50s timeline', () => {
    const tl = new TransitionTimeline(
      buildSamuraiPhaseDefinitions(DEFAULT_SAMURAI_CONFIG.phaseDurations),
      5.5,
    );
    expect(tl.duration).toBeCloseTo(5.5, 5);
    expect(tl.phases.map((p) => p.id)).toEqual([
      'silent-wind',
      'crimson-moon',
      'unsheathe',
      'swordsmanship',
      'delayed-severance',
      'severed-world',
      'manifestation',
    ]);
    expect(tl.getPhase('silent-wind').end).toBeCloseTo(0.7, 5);
    expect(tl.getPhase('crimson-moon').end).toBeCloseTo(1.6, 5);
    expect(tl.getPhase('unsheathe').end).toBeCloseTo(2.4, 5);
    expect(tl.getPhase('swordsmanship').end).toBeCloseTo(3.2, 5);
    expect(tl.getPhase('delayed-severance').end).toBeCloseTo(3.7, 5);
    expect(tl.getPhase('severed-world').end).toBeCloseTo(4.5, 5);
    expect(tl.getPhase('manifestation').end).toBeCloseTo(5.5, 5);
  });

  it('slices the viewport into exact watertight polygons from the three intersecting katana lines', () => {
    const w = 640;
    const h = 360;
    const strikes = buildSamuraiStrikes(w, h, 0.8, DEFAULT_SAMURAI_CONFIG);
    expect(strikes).toHaveLength(3);

    const sliced = sliceScreenByLines(w, h, strikes);
    // 3 mutually intersecting straight lines divide a convex rectangle into 7 regions
    expect(sliced.sections).toHaveLength(7);
    expect(sliced.intersections).toHaveLength(3);

    // Exact area conservation: union of sliced polygons equals full viewport area
    const totalArea = sliced.sections.reduce((acc, s) => acc + s.area, 0);
    expect(totalArea).toBeCloseTo(w * h, 0);
  });

  it('holds the screen completely intact through Delayed Severance and separates only at Phase 6', () => {
    const tr = new SamuraiTransition(320, 180, { seed: 88217 });
    // After all 3 strikes (3.15s) and mid-delay (3.45s): intact, not separated
    expect(tr.inspectAt(3.15).activeStrikes).toBe(3);
    expect(tr.inspectAt(3.15).separated).toBe(false);
    expect(tr.inspectAt(3.45).separated).toBe(false);
    expect(tr.inspectAt(3.45).sceneSwitched).toBe(true);

    // At Phase 6 (3.85s): separated cleanly
    expect(tr.inspectAt(3.85).separated).toBe(true);
    tr.dispose();
  });
});
