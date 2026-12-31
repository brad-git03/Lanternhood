import { describe, expect, it } from 'vitest';
import {
  advanceWalker, createWalker, ensureWalkerWalkable, FOREST_ENTRANCE, FOREST_SIZE, generateMap, roamTown, routeWalker, routeWalkerManual, TOWN_CENTER, TOWN_SIZE,
} from './overworld';
import { generateGloamroot } from './gloamroot';
import { findPath8, walkSegmentClear } from './pathing';
import { placeAmongRanked, sortIsoDepths } from './iso';
import { buyTownDistrict, createProgression, normalizeProgression } from './progression';
import { cellKey, cellOf } from './room';

describe('procedural maps', () => {
  it('Lanternhold is one authored layout, the same for every world seed', () => {
    const a = generateMap('town', 209);
    expect(a.tiles).toHaveLength(TOWN_SIZE * TOWN_SIZE);
    expect(a.tiles).toEqual(generateMap('town', 413).tiles);
  });

  it('keeps a layout stable for its seed and changes terrain and props for another seed', () => {
    for (const [kind, size] of [['forest', FOREST_SIZE]] as const) {
      const first = generateMap(kind, 209);
      const second = generateMap(kind, 413);
      expect(first.tiles).toHaveLength(size * size);
      expect(first).toEqual(generateMap(kind, 209));
      expect(first.tiles.map((tile) => tile.ground)).not.toEqual(second.tiles.map((tile) => tile.ground));
      expect(first.props).not.toEqual(second.props);
    }
  });

  it('generates a continuous walkable trail from the forest entrance to its far end', () => {
    for (const seed of [0, 1, 209, 0xffffffff]) {
      const map = generateMap('forest', seed);
      const exit = map.tiles.find((tile) => tile.gy === FOREST_SIZE - 1 && tile.ground === 'earth')!;
      const hero = createWalker(FOREST_ENTRANCE, 3);
      expect(routeWalker(hero, map, exit, [])).toBe(true);
      expect(hero.route.every((point) => !map.props.has(cellKey(cellOf(point))))).toBe(true);
      advanceWalker(hero, 60_000);
      expect(cellOf(hero.pos)).toEqual({ gx: exit.gx, gy: exit.gy });
    }
  });

  it('preserves both sanctuary paths, the shoreline, and the story glade across Gloamroot seeds and sizes', () => {
    for (const size of [24, 40]) {
      for (const seed of [0, 1, 42, 209, 413, 0xffffffff]) {
        const map = generateGloamroot(seed, size);
        expect(map.tiles).toHaveLength(size * size);
        expect(map.entrance).toEqual({ gx: size / 2, gy: 2 });
        const tree = map.structures?.find((structure) => structure.art === 'gloamroot-forest/giant-gloamwood-tree');
        const pool = map.features?.find((feature) => feature.kind === 'gloam-pool');
        const story = map.storyField;
        if (!tree || !pool || !story) throw new Error('Missing Gloamroot story landmark');
        const forkNorth = tree.at.gy - 3;
        const forkSouth = tree.at.gy + tree.h + 2;
        const ground = new Map(map.tiles.map((tile) => [cellKey(tile), tile.ground]));
        for (const gx of [tree.at.gx - 2, tree.at.gx + tree.w + 1]) {
          for (let gy = forkNorth; gy <= forkSouth; gy++) {
            const key = cellKey({ gx, gy });
            expect(ground.get(key)).toBe('earth');
            expect(map.props.has(key)).toBe(false);
          }
        }
        expect(map.props.has(cellKey({ gx: pool.at.gx + 1, gy: pool.at.gy + 3 }))).toBe(true);
        const shore = createWalker(map.entrance, 3);
        expect(routeWalker(shore, map, pool.at, [])).toBe(true);
        expect(story.earlySpawns.length).toBeGreaterThan(4);
        expect(story.lairSpawns).toContainEqual(story.bossSpawn);
        const approach = createWalker(map.entrance, 3);
        expect(routeWalker(approach, map, story.bossApproach, [])).toBe(true);
        expect(routeWalker(approach, map, story.bossSpawn, [])).toBe(true);
      }
    }
  });

  it('every street in Lanternhold is open without buying districts', () => {
    const map = generateMap('town', 209);
    const troop = createWalker(TOWN_CENTER, 2);
    const goal = { gx: 7, gy: 3 }; // the far end of the west lane
    expect(routeWalker(troop, map, goal, [])).toBe(true);
    advanceWalker(troop, 30_000);
    expect(cellOf(troop.pos)).toEqual(goal);
    expect(routeWalker(troop, map, { gx: 7, gy: 2 }, [])).toBe(false); // a cottage
  });

  it('places the 4x4 Giant Gloamwood Tree centerpiece, flora, landmarks, and Shadow-Mirror Pool in Gloamroot Forest', () => {
    const map = generateMap('forest', 209);
    const giant = map.structures?.find((s) => s.art === 'gloamroot-forest/giant-gloamwood-tree');
    expect(giant).toMatchObject({ kind: 'scenery', w: 4, h: 4 });
    expect(map.structures?.some((s) => s.art === 'gloamroot-forest/dusk-pine')).toBe(true);
    expect(map.structures?.some((s) => s.art === 'gloamroot-forest/twisted-deadwood-tree')).toBe(true);
    expect(map.structures?.some((s) => s.art === 'gloamroot-forest/briar-scrub')).toBe(true);

    const arch = map.structures?.find((s) => s.art === 'gloamroot-forest/stag-rune-archway');
    expect(arch).toMatchObject({ kind: 'scenery', w: 4, h: 2 });
    if (arch) {
      expect(map.props.has(`${arch.at.gx},${arch.at.gy}`)).toBe(true);
      expect(map.props.has(`${arch.at.gx + 1},${arch.at.gy}`)).toBe(false);
      expect(map.props.has(`${arch.at.gx + 2},${arch.at.gy}`)).toBe(false);
      expect(map.props.has(`${arch.at.gx + 3},${arch.at.gy}`)).toBe(true);
    }

    expect(map.structures?.some((s) => s.art === 'gloamroot-forest/bone-totem-shrine')).toBe(true);
    expect(map.structures?.some((s) => s.art === 'gloamroot-forest/crumbling-moss-ruin')).toBe(true);
    expect(map.structures?.some((s) => s.art === 'gloamroot-forest/gloam-boulder-a')).toBe(true);
    expect(map.structures?.some((s) => s.art === 'gloamroot-forest/gloam-boulder-b')).toBe(true);
    expect(map.structures?.some((s) => s.art === 'gloamroot-forest/amber-lantern-post')).toBe(true);
    expect(map.features?.some((f) => f.kind === 'gloam-pool' && f.w === 6 && f.h === 6)).toBe(true);
  });
});

describe('district purchases', () => {
  it('rejects invalid, isolated, unaffordable, and repeat purchases and preserves legacy saves', () => {
    const older = normalizeProgression({ marks: 30, playerName: 'Azel' });
    expect(older).toMatchObject({ worldSeed: null, townDistricts: [], marks: 30, playerName: 'Azel' });
    expect(buyTownDistrict(older, 'unknown')).toMatchObject({ reason: 'unknown-district' });
    expect(buyTownDistrict(older, 'old-gate')).toMatchObject({ reason: 'district-not-adjacent' });
    expect(buyTownDistrict(createProgression(), 'trade-row')).toMatchObject({ reason: 'insufficient-marks' });
    const purchase = buyTownDistrict(older, 'trade-row');
    if (!purchase.ok) throw new Error(purchase.reason);
    expect(purchase.state).toMatchObject({ marks: 20, townDistricts: ['trade-row'] });
    expect(buyTownDistrict(purchase.state, 'trade-row')).toMatchObject({ reason: 'already-owned' });
    expect(buyTownDistrict(purchase.state, 'old-gate')).toMatchObject({
      ok: true, state: { marks: 0, townDistricts: ['trade-row', 'old-gate'] },
    });
  });
});

describe('isometric depth sorting & walker obstacle safety', () => {
  it('sorts characters in front of a multi-tile building above it and characters behind it below it', () => {
    // Town Hall at (7, 6) with size 3x2 -> gx: 7..10, gy: 6..8
    const hall = { minGx: 7, maxGx: 10, minGy: 6, maxGy: 8, tieY: 288 };
    // Priest standing on flagstone in front of doorway at (8.5, 8.5) -> tieY = 273 (< 288!)
    const priestInFront = { minGx: 8.35, maxGx: 8.65, minGy: 8.35, maxGy: 8.65, tieY: 273 };
    // Wizard standing behind-left at (6.5, 7.5)
    const wizardBehind = { minGx: 6.35, maxGx: 6.65, minGy: 7.35, maxGy: 7.65, tieY: 225 };
    // Warden standing front-right at (10.5, 6.5) -> tieY = 273 (< 288!)
    const wardenFrontRight = { minGx: 10.35, maxGx: 10.65, minGy: 6.35, maxGy: 6.65, tieY: 273 };

    const ranks = sortIsoDepths([hall, priestInFront, wizardBehind, wardenFrontRight]);
    expect(ranks[2]).toBeLessThan(ranks[0]); // wizardBehind < hall
    expect(ranks[1]).toBeGreaterThan(ranks[0]); // priestInFront > hall
    expect(ranks[3]).toBeGreaterThan(ranks[0]); // wardenFrontRight > hall
  });

  it('slots moving walkers among cached static ranks the same way as a full sort', () => {
    const hall = { minGx: 7, maxGx: 10, minGy: 6, maxGy: 8, tieY: 288 };
    const well = { minGx: 12, maxGx: 13, minGy: 9, maxGy: 10, tieY: 352 };
    const cottage = { minGx: 3, maxGx: 5, minGy: 3, maxGy: 5, tieY: 160 };
    const statics = [hall, well, cottage];
    const ranks = sortIsoDepths(statics);
    const walkers = [
      { minGx: 8.35, maxGx: 8.65, minGy: 8.35, maxGy: 8.65, tieY: 273 }, // in front of the hall
      { minGx: 6.35, maxGx: 6.65, minGy: 7.35, maxGy: 7.65, tieY: 225 }, // behind the hall
      { minGx: 10.35, maxGx: 10.65, minGy: 6.35, maxGy: 6.65, tieY: 273 }, // front-right of the hall
      { minGx: 11.35, maxGx: 11.65, minGy: 9.35, maxGy: 9.65, tieY: 337 }, // behind the well
      { minGx: 13.35, maxGx: 13.65, minGy: 10.35, maxGy: 10.65, tieY: 385 }, // in front of the well
    ];
    for (const walker of walkers) {
      const full = sortIsoDepths([...statics, walker]);
      const depth = placeAmongRanked(walker, statics, ranks);
      statics.forEach((_, i) => {
        expect(depth > ranks[i]).toBe(full[3] > full[i]);
      });
    }
  });

  it('relocates a walker out of a blocked cell and clears blocked routes', () => {
    const map = generateMap('town', 209);
    const walker = createWalker({ gx: 23, gy: 2 }, 2); // inside Town Hall footprint
    walker.route = [{ gx: 23.5, gy: 2.5 }, { gx: 22.5, gy: 2.5 }];
    ensureWalkerWalkable(walker, map);
    expect(walker.route).toEqual([]);
    expect(map.props.has(cellKey(cellOf(walker.pos)))).toBe(false);
  });

  it('resets walkMs to 0 immediately when a town walker finishes its route so idle plays during rest', () => {
    const map = generateMap('town', 209);
    const walker = createWalker(TOWN_CENTER, 2);
    walker.restMs = 0;
    roamTown(walker, map, [], () => 0.5, 16);
    expect(walker.route.length).toBeGreaterThan(0);
    expect(walker.restMs).toBeGreaterThanOrEqual(1000);
    // Advance until route completes.
    for (let i = 0; i < 600 && walker.route.length > 0; i++) {
      roamTown(walker, map, [], () => 0.5, 16);
    }
    expect(walker.route).toEqual([]);
    expect(walker.walkMs).toBe(0);
    // During rest, walkMs stays 0 so idle animation plays instead of a frozen walk frame.
    roamTown(walker, map, [], () => 0.5, 16);
    expect(walker.walkMs).toBe(0);
    expect(walker.route).toEqual([]);
  });
});

describe('manual diagonal smooth walking', () => {
  it('walks straight diagonally to the exact clicked point across open ground', () => {
    const map = generateMap('town', 209);
    const walker = createWalker(TOWN_CENTER, 3);
    const target = { gx: TOWN_CENTER.gx - 1.75, gy: TOWN_CENTER.gy + 1.25 };
    expect(routeWalkerManual(walker, map, target)).toBe(true);
    expect(walker.route).toEqual([target]);
    advanceWalker(walker, 5_000);
    expect(walker.pos.gx).toBeCloseTo(target.gx, 5);
    expect(walker.pos.gy).toBeCloseTo(target.gy, 5);
  });

  it('never cuts diagonally between two blocked tiles in findPath8 or routeWalkerManual', () => {
    // 4x4 room with two diagonal blockers at (1, 0) and (0, 1) sealing off (0, 0) from (1, 1)
    const room = {
      bounds: { minGx: 0, maxGx: 3, minGy: 0, maxGy: 3 },
      walls: [{ gx: 1, gy: 0 }, { gx: 0, gy: 1 }],
    };
    expect(findPath8(room, { gx: 0, gy: 0 }, { gx: 1, gy: 1 })).toBeNull();

    // Open corner at (1, 1) blocked: path from (0, 0) to (2, 2) must go around, never through (1, 1)
    const cornerRoom = {
      bounds: { minGx: 0, maxGx: 3, minGy: 0, maxGy: 3 },
      walls: [{ gx: 1, gy: 1 }],
    };
    const path = findPath8(cornerRoom, { gx: 0, gy: 0 }, { gx: 2, gy: 2 });
    expect(path).not.toBeNull();
    for (let i = 0; i < path!.length; i++) {
      const prev = i === 0 ? { gx: 0.5, gy: 0.5 } : path![i - 1];
      expect(walkSegmentClear(prev, path![i], (c) => !(c.gx === 1 && c.gy === 1))).toBe(true);
    }
  });

  it('smooths routes around Lanternhold buildings with every segment clear and stops at exact point', () => {
    const map = generateMap('town', 209);
    const walker = createWalker(TOWN_CENTER, 3);
    const target = { gx: 7.2, gy: 3.8 }; // far end of the west lane around buildings
    expect(routeWalkerManual(walker, map, target)).toBe(true);
    expect(walker.route.length).toBeGreaterThan(1);
    const walkable = (c: { gx: number; gy: number }) =>
      c.gx >= 0 && c.gy >= 0 && c.gx < map.size && c.gy < map.size && !map.props.has(cellKey(c));
    let prev = walker.pos;
    for (const wp of walker.route) {
      expect(walkSegmentClear(prev, wp, walkable)).toBe(true);
      prev = wp;
    }
    advanceWalker(walker, 30_000);
    expect(walker.pos.gx).toBeCloseTo(target.gx, 5);
    expect(walker.pos.gy).toBeCloseTo(target.gy, 5);
  });

  it('pivots immediately from current position on mid-walk re-click and ignores blocked clicks', () => {
    const map = generateMap('town', 209);
    const walker = createWalker(TOWN_CENTER, 3);
    const first = { gx: TOWN_CENTER.gx + 2.8, gy: TOWN_CENTER.gy + 0.3 };
    expect(routeWalkerManual(walker, map, first)).toBe(true);
    advanceWalker(walker, 300); // partway along the first segment
    const midPos = { ...walker.pos };
    expect(midPos.gx).toBeGreaterThan(TOWN_CENTER.gx + 0.5);
    expect(midPos.gx).toBeLessThan(first.gx);

    // Blocked click (a cottage) is ignored and keeps the existing route intact.
    expect(routeWalkerManual(walker, map, { gx: 7.3, gy: 2.4 })).toBe(false);
    expect(walker.route).toEqual([first]);

    // New walkable click pivots immediately instead of finishing `first`.
    const second = { gx: TOWN_CENTER.gx - 0.8, gy: TOWN_CENTER.gy + 1.2 };
    expect(routeWalkerManual(walker, map, second)).toBe(true);
    expect(walker.route[0]).not.toEqual(first);
    expect(walker.route[walker.route.length - 1]).toEqual(second);
  });

  it('snaps to tile center when snapToCenter is true (building and NPC approaches)', () => {
    const map = generateMap('town', 209);
    const walker = createWalker(TOWN_CENTER, 3);
    const approach = { gx: TOWN_CENTER.gx - 2, gy: TOWN_CENTER.gy + 1 };
    expect(routeWalkerManual(walker, map, approach, true)).toBe(true);
    expect(walker.route).toEqual([{ gx: approach.gx + 0.5, gy: approach.gy + 0.5 }]);
  });

  it('finds shortest 8-way path to a predicate goal without cutting corners', () => {
    const room = {
      bounds: { minGx: 0, maxGx: 10, minGy: 0, maxGy: 10 },
      walls: [{ gx: 2, gy: 1 }, { gx: 1, gy: 2 }],
    };
    const targets = new Set(['5,5', '0,10']);
    const path = findPath8(room, { gx: 0, gy: 0 }, (c) => targets.has(`${c.gx},${c.gy}`));
    expect(path).not.toBeNull();
    // (5,5) detour cost (~8.83) is shorter than (0,10) (10.0) and never cuts between (2,1) and (1,2).
    expect(path![path!.length - 1]).toEqual({ gx: 5.5, gy: 5.5 });
    let prev = { gx: 0.5, gy: 0.5 };
    for (const wp of path!) {
      expect(walkSegmentClear(prev, wp, (c) => !(c.gx === 2 && c.gy === 1) && !(c.gx === 1 && c.gy === 2))).toBe(true);
      prev = wp;
    }
  });
});
