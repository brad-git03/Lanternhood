import { describe, expect, it } from 'vitest';
import {
  buildDragoonPhaseDefinitions,
  DEFAULT_DRAGOON_CONFIG,
} from './dragoonConfig';
import { computeSpearTipY } from './spearDescent';
import { DragoonTransition } from './dragoonTransition';
import {
  createExclusiveTransition,
  hasExclusiveTransition,
} from '../shared/transitionRenderer';
import { TransitionTimeline } from '../shared/transitionTimeline';

describe('Dragoon exclusive gacha transition ("Wrath of the Dragon")', () => {
  it('registers itself in the shared exclusive transition registry', () => {
    expect(hasExclusiveTransition('dragoon')).toBe(true);
    const inst = createExclusiveTransition('dragoon', 320, 180);
    expect(inst).not.toBeNull();
    expect(inst?.duration).toBeCloseTo(6.0, 5);
    inst?.dispose();
  });

  it('builds the exact 7-phase 6.00s timeline', () => {
    const tl = new TransitionTimeline(
      buildDragoonPhaseDefinitions(DEFAULT_DRAGOON_CONFIG.phaseDurations),
      6.0,
    );
    expect(tl.duration).toBeCloseTo(6.0, 5);
    expect(tl.phases.map((p) => p.id)).toEqual([
      'sleeping-dragon',
      'ancient-eyes',
      'dragon-manifest',
      'convergence',
      'descent',
      'cataclysm',
      'manifestation',
    ]);
    expect(tl.getPhase('sleeping-dragon').end).toBeCloseTo(0.7, 5);
    expect(tl.getPhase('ancient-eyes').end).toBeCloseTo(1.6, 5);
    expect(tl.getPhase('dragon-manifest').end).toBeCloseTo(2.7, 5);
    expect(tl.getPhase('convergence').end).toBeCloseTo(3.5, 5);
    expect(tl.getPhase('descent').end).toBeCloseTo(4.1, 5);
    expect(tl.getPhase('cataclysm').end).toBeCloseTo(5.0, 5);
    expect(tl.getPhase('manifestation').end).toBeCloseTo(6.0, 5);
  });

  it('suspends the spear briefly then accelerates nonlinearly into the exact impactY', () => {
    const h = 360;
    const impactY = 259;
    const early = computeSpearTipY(h, impactY, 0.15, 1, 1);
    const mid = computeSpearTipY(h, impactY, 0.65, 1, 1);
    const end = computeSpearTipY(h, impactY, 1.0, 1, 1);

    expect(early.suspended).toBe(true);
    expect(mid.suspended).toBe(false);
    expect(mid.velocityNorm).toBeGreaterThan(0);
    expect(end.tipY).toBeCloseTo(impactY, 3);
    expect(end.velocityNorm).toBeCloseTo(1, 3);
  });

  it('reaches 100% fullscreen combustion coverage before switching to the Dragoon arena', () => {
    const tr = new DragoonTransition(320, 180, { seed: 91307 });
    expect(tr.inspectAt(3.9).sceneSwitched).toBe(false);
    expect(tr.inspectAt(4.4).sceneSwitched).toBe(false);

    const peak = tr.inspectAt(4.92);
    expect(peak.sceneSwitched).toBe(true);
    expect(peak.combustionCoverage).toBe(1);
    tr.dispose();
  });
});
