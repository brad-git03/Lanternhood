import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CRYOMANCER_CONFIG,
  mergeCryomancerConfig,
} from './cryomancerConfig';
import { FrostGrowthField } from './frostGrowth';
import { IceFractureField } from './iceFracture';
import { IceShatterSimulator } from './iceShatter';
import { CryomancerTransition } from './cryomancerTransition';
import {
  createExclusiveTransition,
  hasExclusiveTransition,
} from '../shared/transitionRenderer';
import { TransitionTimeline } from '../shared/transitionTimeline';
import { buildCryoPhaseDefinitions } from './cryomancerConfig';

describe('Cryomancer exclusive gacha transition ("Frozen Eternity")', () => {
  it('registers itself in the exclusive transition registry', () => {
    expect(hasExclusiveTransition('cryomancer')).toBe(true);
    const inst = createExclusiveTransition('cryomancer', 320, 180);
    expect(inst).not.toBeNull();
    expect(inst?.duration).toBeCloseTo(6.0, 5);
    inst?.dispose();
  });

  it('builds the exact 7-phase 6.00s timeline and scales proportionally when totalDuration changes', () => {
    const tl = new TransitionTimeline(
      buildCryoPhaseDefinitions(DEFAULT_CRYOMANCER_CONFIG.phaseDurations),
      6.0,
    );
    expect(tl.duration).toBeCloseTo(6.0, 5);
    expect(tl.phases.map((p) => p.id)).toEqual([
      'arrival',
      'frost',
      'snowflake',
      'absolute-zero',
      'fracture',
      'shatter',
      'manifestation',
    ]);
    expect(tl.getPhase('arrival').end).toBeCloseTo(0.7, 5);
    expect(tl.getPhase('frost').end).toBeCloseTo(1.8, 5);
    expect(tl.getPhase('snowflake').end).toBeCloseTo(2.7, 5);
    expect(tl.getPhase('absolute-zero').end).toBeCloseTo(3.2, 5);
    expect(tl.getPhase('fracture').end).toBeCloseTo(4.0, 5);
    expect(tl.getPhase('shatter').end).toBeCloseTo(4.8, 5);
    expect(tl.getPhase('manifestation').end).toBeCloseTo(6.0, 5);

    const scaled = new TransitionTimeline(
      buildCryoPhaseDefinitions(DEFAULT_CRYOMANCER_CONFIG.phaseDurations),
      3.0,
    );
    expect(scaled.duration).toBeCloseTo(3.0, 5);
    expect(scaled.getPhase('arrival').end).toBeCloseTo(0.35, 5);
  });

  it('generates deterministic organic frost covering ~60-78% by Phase 2 end and 100% by Phase 3 closure', () => {
    const cfg = mergeCryomancerConfig({ seed: 42079 });
    const f1 = new FrostGrowthField(320, 180, cfg);
    const f2 = new FrostGrowthField(320, 180, cfg);

    // Deterministic for same seed
    expect(f1.arrival[1234]).toBe(f2.arrival[1234]);
    expect(f1.ridge[4321]).toBe(f2.ridge[4321]);

    // Phase 2 end: 60-78% covered, leaving a central opening
    const p2Cov = f1.coverageAt(1.0, 0.0, cfg.frostGrowthSpeed);
    expect(p2Cov).toBeGreaterThanOrEqual(0.58);
    expect(p2Cov).toBeLessThanOrEqual(0.80);

    // Phase 3 frost pulse closure: 100% frozen before scene switch
    const p3Cov = f1.coverageAt(1.0, 1.0, cfg.frostGrowthSpeed);
    expect(p3Cov).toBe(1);
  });

  it('generates watertight Voronoi fracture shards matching the shatter simulator 1:1', () => {
    const cfg = mergeCryomancerConfig({ seed: 1337, largeShardCount: 30 });
    const frac = new IceFractureField(320, 180, cfg);
    expect(frac.shards.length).toBeGreaterThanOrEqual(20);
    expect(frac.cracks.length).toBeGreaterThan(frac.shards.length);

    // Sum of shard areas should match the full viewport area (watertight tessellation)
    const totalArea = frac.shards.reduce((acc, s) => acc + s.area, 0);
    expect(totalArea).toBeCloseTo(320 * 180, -2);

    const sim = new IceShatterSimulator(frac, cfg);
    expect(sim.shardCount).toBe(frac.shards.length);
  });

  it('switches the underlying scene only during full coverage in Phase 4 (Absolute Zero)', () => {
    const tr = new CryomancerTransition(320, 180, { seed: 42079 });
    expect(tr.inspectAt(1.5).sceneSwitched).toBe(false);
    expect(tr.inspectAt(2.69).sceneSwitched).toBe(false);
    expect(tr.inspectAt(3.0).sceneSwitched).toBe(true);
    expect(tr.inspectAt(3.0).frostCoverageApprox).toBe(1);
    tr.dispose();
  });
});
