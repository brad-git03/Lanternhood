import { describe, expect, it } from 'vitest';
import { FIELDS_SIZE } from './fields';
import { createFieldsEncounter, stepFieldsEncounter } from './fieldsEncounter';
import { getMapConfig } from './maps';
import { generateMap, isWildMap, MAP_NAMES } from './overworld';
import { findPath } from './pathing';
import { createProgression } from './progression';
import { cellKey } from './room';
import { generateSteppe, STEPPE_BLOCKING_PROPS, STEPPE_ENTRANCE, STEPPE_SIZE } from './steppe';

const STEPPE_PROPS = [...STEPPE_BLOCKING_PROPS, 'tall-savanna-grass'];

describe('Sunscar Steppe', () => {
  it('is a named wild map the same size as Emberstead Fields', () => {
    expect(MAP_NAMES.steppe).toBe('Sunscar Steppe');
    expect(isWildMap('steppe')).toBe(true);
    expect(STEPPE_SIZE).toBe(FIELDS_SIZE);
    const map = generateMap('steppe', 7);
    expect(map.id).toBe('steppe');
    expect(map.tiles).toHaveLength(STEPPE_SIZE * STEPPE_SIZE);
  });

  it('uses only steppe flora, landmarks and oases', () => {
    const map = generateSteppe(7);
    for (const t of map.tiles) if (t.prop) expect(STEPPE_PROPS).toContain(t.prop);
    expect(map.features!.every((f) => f.kind === 'oasis')).toBe(true);
    expect(map.features!.length).toBeGreaterThanOrEqual(1);
    expect(map.features!.length).toBeLessThanOrEqual(2);
    const kinds = new Set(map.tiles.flatMap((t) => (t.prop ? [t.prop] : [])));
    expect(kinds.has('ancient-sandstone-archway')).toBe(true);
    expect(kinds.size).toBeGreaterThanOrEqual(8);
  });

  it('mixes open savanna, scrub, rocks and cracked earth', () => {
    const map = generateSteppe(7);
    const blocking = map.tiles.filter((t) => t.prop && STEPPE_BLOCKING_PROPS.has(t.prop)).length;
    const open = map.tiles.filter((t) => !map.props.has(cellKey(t))).length;
    expect(blocking).toBeGreaterThan(60);
    expect(open).toBeGreaterThan(STEPPE_SIZE * STEPPE_SIZE * 0.6);
    expect(map.tiles.some((t) => t.ground === 'moss')).toBe(true);
    // Tall grass is decoration: never a wall.
    for (const t of map.tiles) if (t.prop === 'tall-savanna-grass') expect(map.props.has(cellKey(t))).toBe(false);
  });

  it('is stable for a world seed and different from the Fields and another seed', () => {
    expect(generateSteppe(7)).toEqual(generateSteppe(7));
    expect(generateSteppe(7).props).not.toEqual(generateSteppe(8).props);
    expect(generateSteppe(7).props).not.toEqual(generateMap('fields', 7).props);
  });

  it('connects the entrance to the far side and lists open spawn spots', () => {
    for (const seed of [0, 7, 99, 0xffffffff]) {
      const map = generateSteppe(seed);
      const blocked = (c: { gx: number; gy: number }) => map.props.has(cellKey(c));
      const east = map.tiles.find((t) => t.gx === STEPPE_SIZE - 1 && t.ground === 'earth')!;
      expect(findPath(map.grid, STEPPE_ENTRANCE, east, blocked)).not.toBeNull();
      expect(map.spawnCells.length).toBeGreaterThan(100);
      for (const c of map.spawnCells) expect(map.props.has(cellKey(c))).toBe(false);
    }
  });

  it('deploys the party against its own monster roster', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard', 'priest'];
    const fe = createFieldsEncounter(p, generateSteppe(42), 42);
    const cfg = getMapConfig('steppe');
    expect(fe.mapId).toBe('steppe');
    const kinds = new Set(cfg.monsters.map((m) => m.kind));
    const regular = fe.encounter.actors.filter((a) => a.team === 'crypt' && !fe.bossConfigs.has(a.id));
    expect(regular.length).toBe(cfg.maxMonsters);
    for (const m of regular) expect(kinds.has(m.monster!)).toBe(true);
    for (let i = 0; i < 300; i++) stepFieldsEncounter(fe);
    expect(fe.encounter.actors.some((a) => a.team === 'hero')).toBe(true);
  });
});
