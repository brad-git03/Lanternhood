import { describe, expect, it } from 'vitest';
import { getMapConfig } from './maps';
import { generateMap, isWildMap, MAP_NAMES } from './overworld';
import { findPath } from './pathing';
import { cellKey, type Cell } from './room';
import { buildSteppeTown, STEPPE_TOWN_FARMS, STEPPE_TOWN_PLAZA, STEPPE_TOWN_SIZE } from './steppeTown';

describe('Steppe Town', () => {
  const town = buildSteppeTown();
  const blocked = (c: Cell) => town.props.has(cellKey(c));

  it('is a named, monster-free town map', () => {
    expect(MAP_NAMES.steppetown).toBe('Steppe Town');
    expect(isWildMap('steppetown')).toBe(false);
    expect(getMapConfig('steppetown').maxMonsters).toBe(0);
    expect(getMapConfig('steppetown').monsters).toHaveLength(0);
    expect(generateMap('steppetown', 7).tiles).toHaveLength(STEPPE_TOWN_SIZE * STEPPE_TOWN_SIZE);
  });

  it('has enlarged buildings, a stone wall, oases and fenced farms', () => {
    const count = (k: string) => town.structures!.filter((s) => s.kind === k).length;
    for (const k of ['hall', 'guild-hall', 'storage-house', 'workshop', 'training']) expect(count(k)).toBeGreaterThan(0);
    expect(count('tool-shop')).toBe(1);
    expect(count('blacksmith-forgery')).toBe(1);
    expect(count('alchemy-house')).toBe(1);
    expect(count('cottage')).toBeGreaterThanOrEqual(30);
    for (const s of town.structures!.filter((x) => x.kind === 'cottage')) expect([s.w, s.h]).toEqual([2, 2]);
    expect(count('stone-fence')).toBeGreaterThan(100);
    expect(count('wood-fence')).toBeGreaterThan(40);
    expect(count('crop')).toBeGreaterThan(40);
    expect(town.features!.filter((f) => f.kind === 'oasis').length).toBeGreaterThanOrEqual(3);
    expect(town.tiles.some((t) => t.ground === 'road')).toBe(true);
  });

  it('never overlaps blocking structures', () => {
    const seen = new Set<string>();
    for (const s of town.structures!) {
      if (s.kind === 'crop') continue;
      for (let x = s.at.gx; x < s.at.gx + s.w; x++) for (let y = s.at.gy; y < s.at.gy + s.h; y++) {
        const k = cellKey({ gx: x, gy: y });
        expect(seen.has(k)).toBe(false);
        seen.add(k);
      }
    }
  });

  it('connects the plaza to every farm, the market and the map edges', () => {
    expect(blocked(STEPPE_TOWN_PLAZA)).toBe(false);
    const goals: Cell[] = [
      ...STEPPE_TOWN_FARMS.map((f) => f.gate),
      { gx: 22, gy: 0 }, { gx: 22, gy: STEPPE_TOWN_SIZE - 1 }, { gx: 0, gy: 22 }, { gx: STEPPE_TOWN_SIZE - 1, gy: 23 },
      { gx: 29, gy: 27 },
    ];
    for (const goal of goals) expect(findPath(town.grid, STEPPE_TOWN_PLAZA, goal, blocked)).not.toBeNull();
  });
});
