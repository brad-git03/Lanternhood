import { describe, expect, it } from 'vitest';
import { FIELDS_ENTRANCE, FIELDS_SIZE, generateFields } from './fields';
import { findPath } from './pathing';
import { cellKey } from './room';
import { GLOAMROOT_SIZE } from './gloamroot';
import { generateMap, MAP_NAMES } from './overworld';

describe('Emberstead Fields', () => {
  it('is a named map the same size as Gloamroot Forest', () => {
    expect(MAP_NAMES.fields).toBe('Emberstead Fields');
    expect(FIELDS_SIZE).toBe(GLOAMROOT_SIZE);
    const map = generateMap('fields', 7);
    expect(map.tiles).toHaveLength(FIELDS_SIZE * FIELDS_SIZE);
  });

  it('has only trees, ponds and open ground: no buildings or fences', () => {
    const map = generateFields(7);
    const props = new Set(map.tiles.flatMap((t) => (t.prop ? [t.prop] : [])));
    for (const p of props) expect(['pine', 'grove', 'oak']).toContain(p);
    expect(map.features!.every((f) => f.kind === 'pond')).toBe(true);
    expect(map.features!.length).toBeGreaterThanOrEqual(1);
    expect(map.features!.length).toBeLessThanOrEqual(3);
  });

  it('mixes woods and open meadow', () => {
    const map = generateFields(7);
    const trees = map.tiles.filter((t) => t.prop).length;
    const meadow = map.tiles.filter((t) => t.ground === 'grass' && !t.prop).length;
    expect(trees).toBeGreaterThan(75);
    expect(meadow).toBeGreaterThan(FIELDS_SIZE * FIELDS_SIZE * 0.3);
  });

  it('is stable for a world seed and different for another', () => {
    expect(generateFields(7)).toEqual(generateFields(7));
    expect(generateFields(7).props).not.toEqual(generateFields(8).props);
  });

  it('its trails connect the entrance to the far side, and spawn spots are open meadow', () => {
    for (const seed of [0, 7, 99, 0xffffffff]) {
      const map = generateFields(seed);
      const blocked = (c: { gx: number; gy: number }) => map.props.has(cellKey(c));
      const east = map.tiles.find((t) => t.gx === FIELDS_SIZE - 1 && t.ground === 'earth')!;
      expect(findPath(map.grid, FIELDS_ENTRANCE, east, blocked)).not.toBeNull();
      expect(map.spawnCells.length).toBeGreaterThan(100);
      for (const c of map.spawnCells.slice(0, 50)) {
        expect(map.props.has(cellKey(c))).toBe(false);
        expect(Math.abs(c.gx - FIELDS_ENTRANCE.gx) + Math.abs(c.gy - FIELDS_ENTRANCE.gy)).toBeGreaterThanOrEqual(8);
      }
    }
  });
});
