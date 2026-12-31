import { describe, expect, it } from 'vitest';
import {
  createExclusiveTransition,
  hasExclusiveTransition,
} from '../shared/transitionRenderer';
import { CRUSADER_PHASES, createCrusaderConfig } from './crusaderConfig';
import { evaluateShieldDefense, getDarkWaveSpecs } from './shieldDefense';
import { evaluateGateOpening } from './gateOpening';
import { CrusaderTransition } from './crusaderTransition';

describe('Crusader exclusive gacha transition ("Oath of the Dawn")', () => {
  it('registers crusader in the shared exclusive transition registry', () => {
    expect(hasExclusiveTransition('crusader')).toBe(true);
    const inst = createExclusiveTransition('crusader', 640, 360);
    expect(inst).not.toBeNull();
    expect(inst?.id).toBe('crusader');
    expect(inst?.duration).toBeCloseTo(5.0, 2);
    inst?.dispose();
  });

  it('escalates defensive wave impacts and accumulates shield charge across blocks', () => {
    const cfg = createCrusaderConfig({ seed: 31804 });
    const waves = getDarkWaveSpecs(cfg);
    expect(waves.length).toBe(3);
    expect(waves[1].strength).toBeGreaterThan(waves[0].strength);
    expect(waves[2].strength).toBeGreaterThan(waves[1].strength);

    const shield = { cx: 320, cy: 180, halfW: 92, halfH: 124 };
    const before = evaluateShieldDefense(1.5, shield, cfg);
    const after1 = evaluateShieldDefense(1.85, shield, cfg);
    const after3 = evaluateShieldDefense(2.46, shield, cfg);

    expect(before.chargeLevel).toBe(0);
    expect(after1.chargeLevel).toBeGreaterThan(0.2);
    expect(after3.chargeLevel).toBeGreaterThan(after1.chargeLevel);
    expect(after3.chargeLevel).toBeGreaterThanOrEqual(0.95);
  });

  it('seals the Sacred Gate to 100% coverage during scene switch and opens cleanly for reveal', () => {
    const t = new CrusaderTransition(640, 360, { seed: 31804 });
    let switched = false;
    const hooks = {
      onSceneSwitch: () => {
        switched = true;
      },
    };

    // Phases 1..4 must not expose the Crusader sanctuary early
    t.renderAt(null as unknown as CanvasRenderingContext2D, 0.50, hooks);
    expect(switched).toBe(false);
    t.renderAt(null as unknown as CanvasRenderingContext2D, 3.05, hooks);
    expect(switched).toBe(false);

    // Phase 5 closed gate (~3.62s) seals 100% coverage & switches scene
    const gateClosed = evaluateGateOpening(3.62, 3.3, 4.3, t.getConfig());
    expect(gateClosed.readyForSceneSwitch).toBe(true);
    expect(gateClosed.coverage).toBeGreaterThanOrEqual(0.99);

    t.renderAt(null as unknown as CanvasRenderingContext2D, 3.62, hooks);
    expect(switched).toBe(true);
    expect(t.lastGateCoverage).toBeGreaterThanOrEqual(0.99);

    // Phase 6 end (~4.85s) doors have fully swung open
    t.renderAt(null as unknown as CanvasRenderingContext2D, 4.85, hooks);
    expect(t.lastGateCoverage).toBeLessThan(0.05);
    expect(t.lastSceneSwitched).toBe(true);
    t.dispose();
  });

  it('supports portrait 9:16 resizing and spans all 6 phases cleanly', () => {
    const t = new CrusaderTransition(360, 640, { seed: 91204 });
    for (const ph of CRUSADER_PHASES) {
      const mid = (ph.start + ph.end) * 0.5;
      t.renderAt(null as unknown as CanvasRenderingContext2D, mid);
      expect(t.lastPhaseLabel).toContain(ph.label);
    }
    t.resize(640, 360);
    t.renderAt(null as unknown as CanvasRenderingContext2D, 3.62);
    expect(t.lastGateCoverage).toBeGreaterThanOrEqual(0.99);
    t.dispose();
  });
});
