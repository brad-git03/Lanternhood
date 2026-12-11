import { describe, expect, it } from 'vitest';
import { FIELDS_SIZE } from './fields';
import { createFieldsEncounter, stepFieldsEncounter } from './fieldsEncounter';
import { getMapConfig } from './maps';
import { generateMirewood, MIREWOOD_ENTRANCE, MIREWOOD_SIZE } from './mirewood';
import { generateMap, isWildMap, MAP_NAMES } from './overworld';
import { findPath } from './pathing';
import { createProgression } from './progression';
import { cellKey } from './room';

describe('Mirewood Fen', () => {
  it('is a named wild map the same size as Emberstead Fields', () => {
    expect(MAP_NAMES.mirewood).toBe('Mirewood Fen');
    expect(isWildMap('mirewood')).toBe(true);
    expect(MIREWOOD_SIZE).toBe(FIELDS_SIZE);
    expect(generateMap('mirewood', 7).tiles).toHaveLength(MIREWOOD_SIZE * MIREWOOD_SIZE);
  });

  it('looks like a swamp forest: bog, dense trees, reeds, boardwalks and ruins', () => {
    for (const seed of [0, 7, 42]) {
      const map = generateMirewood(seed);
      const count = (art: string) => map.structures!.filter((s) => s.art === art).length;
      const bog = map.tiles.filter((t) => t.ground === 'moss').length;
      expect(bog).toBeGreaterThan(MIREWOOD_SIZE * MIREWOOD_SIZE * 0.12);
      expect(bog).toBeLessThan(MIREWOOD_SIZE * MIREWOOD_SIZE * 0.45);
      expect(count('gnarled-swamp-tree') + count('mangrove-thicket')).toBeGreaterThan(180);
      expect(count('cattail-reed-clump')).toBeGreaterThan(40);
      expect(count('glowing-toadstools')).toBeGreaterThan(20);
      expect(count('swamp-lantern-post')).toBeGreaterThan(5);
      expect(count('wooden-swamp-boardwalk')).toBeGreaterThan(0);
      expect(count('sunken-stone-idol') + count('overgrown-stone-archway')).toBeGreaterThan(0);
      expect(map.structures!.every((s) => s.kind === 'scenery')).toBe(true);
    }
  });

  it('never stacks two pieces of scenery on the same cell', () => {
    const map = generateMirewood(7);
    const seen = new Set<string>();
    for (const s of map.structures!) {
      // Willows only claim their root cell; their canopies may overlap.
      const willow = s.art === 'gnarled-swamp-tree';
      const [x0, y0, w, h] = willow ? [s.at.gx + 1, s.at.gy + 1, 1, 1] : [s.at.gx, s.at.gy, s.w, s.h];
      for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) {
        const k = cellKey({ gx: x, gy: y });
        expect(seen.has(k)).toBe(false);
        seen.add(k);
      }
    }
  });

  it('is stable for a seed, crosses the bog on boardwalks, and spawns only on reachable moss', () => {
    expect(generateMirewood(7)).toEqual(generateMirewood(7));
    expect(generateMirewood(7).props).not.toEqual(generateMirewood(8).props);
    for (const seed of [0, 7, 99, 0xffffffff]) {
      const map = generateMirewood(seed);
      const blocked = (c: { gx: number; gy: number }) => map.props.has(cellKey(c));
      const east = map.tiles.filter((t) => t.gx === MIREWOOD_SIZE - 1 && !blocked(t));
      expect(east.some((t) => findPath(map.grid, MIREWOOD_ENTRANCE, t, blocked))).toBe(true);
      const south = map.tiles.filter((t) => t.gy === MIREWOOD_SIZE - 1 && !blocked(t));
      expect(south.some((t) => findPath(map.grid, MIREWOOD_ENTRANCE, t, blocked))).toBe(true);
      expect(map.spawnCells.length).toBeGreaterThan(100);
      for (const c of map.spawnCells.slice(0, 40)) expect(findPath(map.grid, MIREWOOD_ENTRANCE, c, blocked)).not.toBeNull();
    }
  });

  it('deploys the party against its own monster roster', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard', 'priest'];
    const fe = createFieldsEncounter(p, generateMirewood(42), 42);
    const cfg = getMapConfig('mirewood');
    expect(fe.mapId).toBe('mirewood');
    const kinds = new Set(cfg.monsters.map((m) => m.kind));
    const regular = fe.encounter.actors.filter((a) => a.team === 'crypt' && !fe.bossConfigs.has(a.id));
    expect(regular.length).toBe(cfg.maxMonsters);
    for (const m of regular) expect(kinds.has(m.monster!)).toBe(true);
    for (let i = 0; i < 300; i++) stepFieldsEncounter(fe);
  });
});
