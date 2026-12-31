import { describe, expect, it } from 'vitest';
import {
  buildNecroPhaseDefinitions,
  DEFAULT_NECROMANCER_CONFIG,
} from './necromancerConfig';
import { NecromancerTransition } from './necromancerTransition';
import {
  createExclusiveTransition,
  hasExclusiveTransition,
} from '../shared/transitionRenderer';
import { TransitionTimeline } from '../shared/transitionTimeline';

describe('Necromancer exclusive gacha transition ("Dominion of the Dead")', () => {
  it('registers itself in the shared exclusive transition registry', () => {
    expect(hasExclusiveTransition('necromancer')).toBe(true);
    const inst = createExclusiveTransition('necromancer', 320, 180);
    expect(inst).not.toBeNull();
    expect(inst?.duration).toBeCloseTo(6.0, 5);
    inst?.dispose();
  });

  it('builds the exact 7-phase 6.00s timeline', () => {
    const tl = new TransitionTimeline(
      buildNecroPhaseDefinitions(DEFAULT_NECROMANCER_CONFIG.phaseDurations),
      6.0,
    );
    expect(tl.duration).toBeCloseTo(6.0, 5);
    expect(tl.phases.map((p) => p.id)).toEqual([
      'whisper',
      'ritual',
      'tendrils',
      'harvest',
      'dominion',
      'ascension',
      'manifestation',
    ]);
    expect(tl.getPhase('whisper').end).toBeCloseTo(0.7, 5);
    expect(tl.getPhase('ritual').end).toBeCloseTo(1.6, 5);
    expect(tl.getPhase('tendrils').end).toBeCloseTo(2.8, 5);
    expect(tl.getPhase('harvest').end).toBeCloseTo(3.7, 5);
    expect(tl.getPhase('dominion').end).toBeCloseTo(4.3, 5);
    expect(tl.getPhase('ascension').end).toBeCloseTo(5.0, 5);
    expect(tl.getPhase('manifestation').end).toBeCloseTo(6.0, 5);
  });

  it('assigns each spectral soul exclusively to at most one tendril with staggered timings', () => {
    const tr = new NecromancerTransition(320, 180, { seed: 77419 });
    const sched = tr.getCaptureScheduler();
    expect(sched.assignments.length).toBeGreaterThanOrEqual(4);

    const seenSouls = new Set<number>();
    const seenTendrils = new Set<number>();
    for (const a of sched.assignments) {
      expect(seenSouls.has(a.soulId)).toBe(false);
      expect(seenTendrils.has(a.tendrilId)).toBe(false);
      seenSouls.add(a.soulId);
      seenTendrils.add(a.tendrilId);
      expect(a.captureAt).toBeGreaterThan(a.reachStart);
      expect(a.drainEnd).toBeGreaterThan(a.captureAt);
    }

    // Staggered timings: first capture happens earlier than last capture
    expect(sched.assignments[0].captureAt).toBeLessThan(
      sched.assignments[sched.assignments.length - 1].captureAt,
    );
    tr.dispose();
  });

  it('obscures 100% of the viewport in Phase 5 (Dominion of Darkness) before switching scenes', () => {
    const tr = new NecromancerTransition(320, 180, { seed: 77419 });
    expect(tr.inspectAt(2.5).sceneSwitched).toBe(false);
    expect(tr.inspectAt(3.6).sceneSwitched).toBe(false);

    const domEnd = tr.inspectAt(4.2);
    expect(domEnd.sceneSwitched).toBe(true);
    expect(domEnd.shadowCoverage).toBe(1);
    expect(domEnd.capturedSouls).toBeGreaterThanOrEqual(4);
    tr.dispose();
  });
});
