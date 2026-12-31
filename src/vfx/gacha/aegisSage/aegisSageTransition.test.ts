import { describe, expect, it } from 'vitest';
import {
  createExclusiveTransition,
  hasExclusiveTransition,
} from '../shared/transitionRenderer';
import { AEGIS_PHASES, createAegisSageConfig } from './aegisSageConfig';
import { buildBarrierAssembly } from './barrierAssembly';
import { evaluateBarrierEnergyNetwork } from './barrierEnergyNetwork';
import { AegisSageTransition } from './aegisSageTransition';

describe('Aegis Sage exclusive gacha transition ("Celestial Sanctuary")', () => {
  it('registers aegis-sage in the shared exclusive transition registry', () => {
    expect(hasExclusiveTransition('aegis-sage')).toBe(true);
    expect(hasExclusiveTransition('aegisSage')).toBe(true);
    const inst = createExclusiveTransition('aegis-sage', 640, 360);
    expect(inst).not.toBeNull();
    expect(inst?.id).toBe('aegis-sage');
    expect(inst?.duration).toBeCloseTo(5.0, 2);
    inst?.dispose();
  });

  it('propagates energy hop-by-hop across connected neighbor panels rather than instantaneously', () => {
    const cfg = createAegisSageConfig({ seed: 60419 });
    const assembly = buildBarrierAssembly(cfg);
    expect(assembly.panels.length).toBe(19);
    expect(assembly.hopDistance(0, 1)).toBe(1);
    expect(assembly.hopDistance(0, 7)).toBe(2);

    // Right after Disturbance 1 contacts panel 4 (2.42s), panel 4 lights up before distant panels!
    const early = evaluateBarrierEnergyNetwork(assembly, 2.44, cfg);
    expect(early.panelEnergies[4]).toBeGreaterThan(0.15);
    // A panel 2+ hops away (e.g. opposite side panel 1) has NOT received the wave yet
    expect(early.panelEnergies[1]).toBe(0);
    expect(early.edgePulses.length).toBeGreaterThan(0);

    // Slightly later (2.56s), energy has propagated across to panel 1
    const later = evaluateBarrierEnergyNetwork(assembly, 2.56, cfg);
    expect(later.panelEnergies[1]).toBeGreaterThan(0.05);
  });

  it('achieves 100% fullscreen sapphire concealment during scene switch and unfolds cleanly', () => {
    const t = new AegisSageTransition(640, 360, { seed: 60419 });
    let switched = false;
    const hooks = {
      onSceneSwitch: () => {
        switched = true;
      },
    };

    // Phases 1..4 must not reveal Aegis Sage early
    t.renderAt(null as unknown as CanvasRenderingContext2D, 0.45, hooks);
    expect(switched).toBe(false);
    t.renderAt(null as unknown as CanvasRenderingContext2D, 2.70, hooks);
    expect(switched).toBe(false);

    // Phase 5 peak concealment (~3.65s) reaches 100% coverage & switches scene cleanly
    t.renderAt(null as unknown as CanvasRenderingContext2D, 3.65, hooks);
    expect(switched).toBe(true);
    expect(t.lastMaskCoverage).toBeGreaterThanOrEqual(0.99);

    // Phase 7 reveal (~4.85s) clears mask so Aegis Sage is unobstructed
    t.renderAt(null as unknown as CanvasRenderingContext2D, 4.85, hooks);
    expect(t.lastMaskCoverage).toBeLessThan(0.05);
    expect(t.lastSceneSwitched).toBe(true);
    t.dispose();
  });

  it('supports portrait 9:16 resizing and spans all 7 phases cleanly', () => {
    const t = new AegisSageTransition(360, 640, { seed: 44123 });
    for (const ph of AEGIS_PHASES) {
      const mid = (ph.start + ph.end) * 0.5;
      t.renderAt(null as unknown as CanvasRenderingContext2D, mid);
      expect(t.lastPhaseLabel).toContain(ph.label);
    }
    t.resize(640, 360);
    t.renderAt(null as unknown as CanvasRenderingContext2D, 3.65);
    expect(t.lastMaskCoverage).toBeGreaterThanOrEqual(0.99);
    t.dispose();
  });
});
