import { describe, expect, it } from 'vitest';
import {
  buildReaperPhaseDefinitions,
  DEFAULT_REAPER_CONFIG,
} from './reaperConfig';
import { buildSlashCurve, evalSlashPoint } from './crescentSlash';
import { DimensionalRuptureField } from './dimensionalRupture';
import { ReaperTransition } from './reaperTransition';
import {
  createExclusiveTransition,
  hasExclusiveTransition,
} from '../shared/transitionRenderer';
import { TransitionTimeline } from '../shared/transitionTimeline';

describe('Reaper exclusive gacha transition ("Eclipse of Oblivion")', () => {
  it('registers itself in the shared exclusive transition registry', () => {
    expect(hasExclusiveTransition('reaper')).toBe(true);
    const inst = createExclusiveTransition('reaper', 320, 180);
    expect(inst).not.toBeNull();
    expect(inst?.duration).toBeCloseTo(6.0, 5);
    inst?.dispose();
  });

  it('builds the exact 7-phase 6.00s timeline', () => {
    const tl = new TransitionTimeline(
      buildReaperPhaseDefinitions(DEFAULT_REAPER_CONFIG.phaseDurations),
      6.0,
    );
    expect(tl.duration).toBeCloseTo(6.0, 5);
    expect(tl.phases.map((p) => p.id)).toEqual([
      'extinction',
      'eclipse',
      'scythe',
      'last-moment',
      'severance',
      'rupture',
      'manifestation',
    ]);
    expect(tl.getPhase('extinction').end).toBeCloseTo(0.8, 5);
    expect(tl.getPhase('eclipse').end).toBeCloseTo(1.8, 5);
    expect(tl.getPhase('scythe').end).toBeCloseTo(2.8, 5);
    expect(tl.getPhase('last-moment').end).toBeCloseTo(3.3, 5);
    expect(tl.getPhase('severance').end).toBeCloseTo(3.8, 5);
    expect(tl.getPhase('rupture').end).toBeCloseTo(4.8, 5);
    expect(tl.getPhase('manifestation').end).toBeCloseTo(6.0, 5);
  });

  it('sweeps the crescent slash from upper-right past viewport bounds through center to lower-left', () => {
    const w = 640;
    const h = 360;
    const curve = buildSlashCurve(w, h, 1.0, 0);
    const start = evalSlashPoint(curve, 0);
    const mid = evalSlashPoint(curve, 0.5);
    const end = evalSlashPoint(curve, 1);

    // Starts beyond upper-right, exits beyond lower-left
    expect(start.x).toBeGreaterThan(w * 0.85);
    expect(start.y).toBeLessThan(h * 0.25);
    expect(end.x).toBeLessThan(w * 0.15);
    expect(end.y).toBeGreaterThan(h * 0.75);
    // Midpoint stays near the central viewport region
    expect(mid.x).toBeGreaterThan(w * 0.2);
    expect(mid.x).toBeLessThan(w * 0.8);
  });

  it('splits the viewport deterministically along the exact slash curve into two non-empty halves', () => {
    const w = 320;
    const h = 180;
    const curve = buildSlashCurve(w, h, 1.0, 0);
    const r1 = new DimensionalRuptureField(w, h, curve, 1.0, 66613);
    const r2 = new DimensionalRuptureField(w, h, curve, 1.0, 66613);

    expect(r1.signedDist[2048]).toBe(r2.signedDist[2048]);

    let upperCount = 0;
    let lowerCount = 0;
    for (let i = 0; i < r1.signedDist.length; i++) {
      if (r1.signedDist[i] > 0) upperCount++;
      else lowerCount++;
    }
    expect(upperCount).toBeGreaterThan(w * h * 0.25);
    expect(lowerCount).toBeGreaterThan(w * h * 0.25);
  });

  it('switches the underlying scene only during full obscuration in Phase 4 (The Last Moment)', () => {
    const tr = new ReaperTransition(320, 180, { seed: 66613 });
    expect(tr.inspectAt(1.5).sceneSwitched).toBe(false);
    expect(tr.inspectAt(2.79).sceneSwitched).toBe(false);
    expect(tr.inspectAt(3.15).sceneSwitched).toBe(true);
    expect(tr.inspectAt(3.15).darknessLevel).toBe(1);
    tr.dispose();
  });
});
