import { describe, expect, it } from 'vitest';
import buildings from '../../assets/maps/frostveil-town/buildings/buildings.json';
import { getMapConfig } from './maps';
import { generateMap, isWildMap, MAP_NAMES } from './overworld';
import { findPath } from './pathing';
import { cellKey, type Cell } from './room';
import {
  buildFrostveilTown, FROSTVEIL_LOTS, FROSTVEIL_TOWN_PLAZA, FROSTVEIL_TOWN_SIZE, WALL_MAX, WALL_MIN,
} from './frostveilTown';

describe('Frostveil Town', () => {
  const town = buildFrostveilTown();
  const blocked = (c: Cell) => town.props.has(cellKey(c));
  const pieces = (id: string) => town.structures!.filter((s) => s.art === `frostveil-town/${id}`);

  it('is a named, monster-free 48 × 48 town', () => {
    expect(MAP_NAMES.frostveiltown).toBe('Frostveil Town');
    expect(isWildMap('frostveiltown')).toBe(false);
    expect(getMapConfig('frostveiltown').maxMonsters).toBe(0);
    expect(getMapConfig('frostveiltown').monsters).toHaveLength(0);
    expect(generateMap('frostveiltown', 7).tiles).toHaveLength(FROSTVEIL_TOWN_SIZE * FROSTVEIL_TOWN_SIZE);
    expect([WALL_MIN, WALL_MAX]).toEqual([6, 41]);
  });

  it('uses every building at its manifest footprint, inside the map', () => {
    for (const [id, d] of Object.entries(buildings)) {
      const placed = pieces(id);
      expect(placed.length, id).toBeGreaterThan(0);
      for (const s of placed) expect([s.w, s.h]).toEqual(d.footprint);
    }
    expect(pieces('frostveil-watchtower')).toHaveLength(4);
    expect(pieces('frostveil-town-gate')).toHaveLength(4);
    expect(pieces('frostveil-cottage').length).toBeGreaterThanOrEqual(12);
    for (const s of town.structures!) {
      expect(s.at.gx >= 0 && s.at.gy >= 0 && s.at.gx + s.w <= FROSTVEIL_TOWN_SIZE && s.at.gy + s.h <= FROSTVEIL_TOWN_SIZE).toBe(true);
    }
  });

  it('never overlaps structures (crops sit on walkable furrowed soil)', () => {
    const seen = new Set<string>();
    for (const s of town.structures!) {
      for (let x = s.at.gx; x < s.at.gx + s.w; x++) for (let y = s.at.gy; y < s.at.gy + s.h; y++) {
        const k = cellKey({ gx: x, gy: y });
        expect(seen.has(k), `${s.art ?? s.kind} at ${x},${y}`).toBe(false);
        seen.add(k);
      }
    }
  });

  it('has cobble streets, a flagstone plaza, a wall with gates, two work lots and a frozen pond', () => {
    const ground = (g: string) => town.tiles.filter((t) => t.ground === g).length;
    expect(ground('road')).toBeGreaterThan(100);
    expect(ground('plaza')).toBeGreaterThan(60);
    expect(pieces('frostveil-snow-capped-stone-wall')).toHaveLength(56);
    expect(FROSTVEIL_LOTS.map((l) => l.name)).toEqual(['Frostherb Field', 'Frostwood Grove']);
    expect(town.structures!.filter((s) => s.kind === 'crop').length).toBeGreaterThan(10);
    expect(town.structures!.filter((s) => s.kind === 'oak').length).toBe(3);
    expect(town.features!.some((f) => f.kind === 'ice-lake')).toBe(true);
    expect(town.structures!.filter((s) => s.art === 'frostveil-tundra/snow-laden-pine').length).toBeGreaterThan(15);
  });

  it('keeps every gate passage open and connects the plaza to each gate, lot and building door side', () => {
    for (const g of pieces('frostveil-town-gate')) {
      const alongY = g.h > g.w;
      for (const i of [1, 2]) for (const j of [0, 1]) {
        const c = alongY ? { gx: g.at.gx + j, gy: g.at.gy + i } : { gx: g.at.gx + i, gy: g.at.gy + j };
        expect(blocked(c)).toBe(false);
      }
    }
    expect(blocked(FROSTVEIL_TOWN_PLAZA)).toBe(false);
    const goals: Cell[] = [
      { gx: 23, gy: 0 }, { gx: 23, gy: FROSTVEIL_TOWN_SIZE - 1 }, { gx: 0, gy: 23 }, { gx: FROSTVEIL_TOWN_SIZE - 1, gy: 24 },
      ...FROSTVEIL_LOTS.map((l) => l.gate),
    ];
    for (const goal of goals) expect(findPath(town.grid, FROSTVEIL_TOWN_PLAZA, goal, blocked), JSON.stringify(goal)).not.toBeNull();
    // Each building can be walked up to: some cell beside its footprint is reachable.
    for (const s of town.structures!.filter((x) => x.art?.startsWith('frostveil-town/frostveil-') && !x.art.includes('wall') && !x.art.includes('gate'))) {
      const ring: Cell[] = [];
      for (let x = s.at.gx - 1; x <= s.at.gx + s.w; x++) ring.push({ gx: x, gy: s.at.gy - 1 }, { gx: x, gy: s.at.gy + s.h });
      for (let y = s.at.gy; y < s.at.gy + s.h; y++) ring.push({ gx: s.at.gx - 1, gy: y }, { gx: s.at.gx + s.w, gy: y });
      const open = ring.filter((c) => c.gx >= 0 && c.gy >= 0 && c.gx < FROSTVEIL_TOWN_SIZE && c.gy < FROSTVEIL_TOWN_SIZE && !blocked(c));
      expect(open.some((c) => findPath(town.grid, FROSTVEIL_TOWN_PLAZA, c, blocked)), s.art).toBe(true);
    }
  });
});
