import { describe, expect, it } from 'vitest';
import { createExclusiveTransition, hasExclusiveTransition } from '../shared/transitionRenderer';
import { DRUID_PHASES, createDruidConfig } from './druidConfig';
import { buildAncientWorldtree } from './ancientTreeGrowth';
import { getBranchEnergyAt } from './natureEnergyCirculation';
import { getFoliageMaskState } from './foliageConcealment';
import { DruidTransition } from './druidTransition';

function makeMockCtx() {
  return {
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    drawImage() {},
    imageSmoothingEnabled: false,
    fillStyle: '',
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
}

describe('Druid exclusive gacha transition ("Heart of the Wilds")', () => {
  it('registers "druid" in the shared gacha transition registry with 7 phases over 5.00s', () => {
    expect(hasExclusiveTransition('druid')).toBe(true);
    const inst = createExclusiveTransition('druid', 640, 360);
    expect(inst).not.toBeNull();
    expect(inst?.id).toBe('druid');
    expect(inst?.duration).toBeCloseTo(5.0, 4);
    expect(DRUID_PHASES).toHaveLength(7);
  });

  it('builds a hierarchical Worldtree and propagates nature energy progressively from trunk to tips', () => {
    const cfg = createDruidConfig();
    const tree = buildAncientWorldtree(640, 360, cfg);
    expect(tree.branches.length).toBeGreaterThan(15);

    const trunk = tree.branches.find((b) => b.depth === 0);
    expect(trunk).toBeDefined();
    expect(trunk?.parentId).toBe(-1);

    const validIds = new Set(tree.branches.map((b) => b.id));
    for (const b of tree.branches) {
      if (b.depth > 0) expect(validIds.has(b.parentId)).toBe(true);
    }

    // At 2.75s (early Phase 4), trunk energy is ahead of terminal branch energy
    const trunkE = getBranchEnergyAt(0, 2.75, 2.5, cfg);
    const termE = getBranchEnergyAt(3, 2.75, 2.5, cfg);
    expect(trunkE).toBeGreaterThan(termE);
    expect(getBranchEnergyAt(3, 3.45, 2.5, cfg)).toBeGreaterThan(0.8);
  });

  it('reaches 100% foliage concealment before switching scenes and opens cleanly for Phase 7 reveal', () => {
    const cfg = createDruidConfig();
    const p5 = cfg.phases[4];
    const p6 = cfg.phases[5];

    const atSwitch = getFoliageMaskState(3.88, p5.start, p5.end, p6.end, cfg);
    expect(atSwitch.cover).toBeGreaterThanOrEqual(0.99);
    expect(atSwitch.fullyOpaque).toBe(true);

    const atReveal = getFoliageMaskState(4.85, p5.start, p5.end, p6.end, cfg);
    expect(atReveal.open).toBeGreaterThanOrEqual(0.99);

    const tr = new DruidTransition(640, 360);
    const ctx = makeMockCtx();
    let charCalls = 0;
    const hooks = {
      drawCharacter: () => {
        charCalls++;
      },
    };

    tr.renderAt(ctx, 2.15, hooks);
    expect(tr.lastSceneSwitched).toBe(false);
    expect(charCalls).toBe(0);

    tr.renderAt(ctx, 4.85, hooks);
    expect(tr.lastSceneSwitched).toBe(true);
    expect(charCalls).toBe(1);
  });

  it('renders cleanly across all 7 phases in both landscape (16:9) and portrait (9:16)', () => {
    const tr = new DruidTransition(640, 360);
    const ctx = makeMockCtx();
    const times = [0.35, 1.05, 2.05, 2.95, 3.85, 4.30, 4.85];

    for (const t of times) {
      expect(() => tr.renderAt(ctx, t)).not.toThrow();
    }

    tr.resize(360, 640);
    for (const t of times) {
      expect(() => tr.renderAt(ctx, t)).not.toThrow();
    }
    expect(tr.getWorldtree().baseX).toBeCloseTo(180, 1);
  });
});
