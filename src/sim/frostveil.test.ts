import { describe, expect, it } from 'vitest';
import { FIELDS_SIZE } from './fields';
import { createFieldsEncounter, stepFieldsEncounter } from './fieldsEncounter';
import { FROSTVEIL_ENTRANCE, FROSTVEIL_SIZE, generateFrostveil } from './frostveil';
import { getMapConfig } from './maps';
import { generateMap, isWildMap, MAP_NAMES } from './overworld';
import { findPath } from './pathing';
import { createProgression } from './progression';
import { cellKey, fitsFootprint, isFloor } from './room';

const SIZES: Record<string, [number, number]> = {
  'snow-laden-pine': [2, 2], 'frost-bitten-dead-tree': [2, 2], 'snow-capped-scrub': [2, 2],
  'snow-capped-boulder-a': [2, 2], 'snow-capped-boulder-b': [2, 2], 'frozen-stone-ruin': [2, 2],
  'trail-brazier': [2, 2], 'stone-cairn': [2, 2],
  'frost-rimed-fallen-log': [4, 2], 'frost-carved-archway': [4, 2], 'dense-pine-grove': [4, 4],
};
const art = (s: { art?: string }) => s.art!.replace('frostveil-tundra/', '');

describe('Frostveil Field', () => {
  it('is a named wild map the same size as Emberstead Fields', () => {
    expect(MAP_NAMES.frostveil).toBe('Frostveil Field');
    expect(isWildMap('frostveil')).toBe(true);
    expect(FROSTVEIL_SIZE).toBe(FIELDS_SIZE);
    expect(FROSTVEIL_ENTRANCE).toEqual({ gx: 2, gy: 32 });
    expect(generateMap('frostveil', 7).tiles).toHaveLength(FROSTVEIL_SIZE * FROSTVEIL_SIZE);
  });

  it('places every prop at its exact footprint, inside the map, without overlaps', () => {
    for (const seed of [0, 7, 42]) {
      const map = generateFrostveil(seed);
      const seen = new Set<string>();
      for (const s of map.structures!) {
        expect([s.w, s.h]).toEqual(SIZES[art(s)]);
        for (let x = s.at.gx; x < s.at.gx + s.w; x++) for (let y = s.at.gy; y < s.at.gy + s.h; y++) {
          expect(x >= 0 && y >= 0 && x < FROSTVEIL_SIZE && y < FROSTVEIL_SIZE).toBe(true);
          const k = cellKey({ gx: x, gy: y });
          expect(seen.has(k)).toBe(false);
          seen.add(k);
        }
      }
    }
  });

  it('has snowfield, trails, permafrost forest, groves, landmarks and frozen lakes', () => {
    for (const seed of [0, 7, 42]) {
      const map = generateFrostveil(seed);
      const count = (a: string) => map.structures!.filter((s) => art(s) === a).length;
      const ground = (g: string) => map.tiles.filter((t) => t.ground === g).length;
      expect(ground('grass')).toBeGreaterThan(FROSTVEIL_SIZE * FROSTVEIL_SIZE * 0.3);
      expect(ground('earth')).toBeGreaterThan(100);
      expect(ground('moss')).toBeGreaterThan(300);
      expect(count('snow-laden-pine')).toBeGreaterThan(60);
      expect(count('dense-pine-grove')).toBeGreaterThan(0);
      expect(count('frozen-stone-ruin')).toBeGreaterThan(0);
      expect(count('trail-brazier') + count('stone-cairn')).toBeGreaterThan(2);
      const lakes = map.features!.filter((f) => f.kind === 'ice-lake');
      expect(lakes.length).toBeGreaterThanOrEqual(1);
      expect(lakes.length).toBeLessThanOrEqual(2);
      for (const l of lakes) expect([l.w, l.h]).toEqual([12, 12]);
    }
  });

  it('keeps archway centres walkable and lake ice open except the water hole', () => {
    for (const seed of [0, 7, 42, 99]) {
      const map = generateFrostveil(seed);
      for (const a of map.structures!.filter((s) => art(s) === 'frost-carved-archway')) {
        for (const [dx, dy] of [[1, 0], [2, 0], [1, 1], [2, 1]]) expect(map.props.has(cellKey({ gx: a.at.gx + dx, gy: a.at.gy + dy }))).toBe(false);
        for (const [dx, dy] of [[0, 0], [3, 0], [0, 1], [3, 1]]) expect(map.props.has(cellKey({ gx: a.at.gx + dx, gy: a.at.gy + dy }))).toBe(true);
      }
      for (const l of map.features!) {
        expect(map.props.has(cellKey({ gx: l.at.gx + 8, gy: l.at.gy + 8 }))).toBe(false);
      }
    }
  });

  it('is stable per seed, connects the entrance across the map, and spawns on reachable open snow', () => {
    expect(generateFrostveil(7)).toEqual(generateFrostveil(7));
    expect(generateFrostveil(7).props).not.toEqual(generateFrostveil(8).props);
    for (const seed of [0, 7, 99, 0xffffffff]) {
      const map = generateFrostveil(seed);
      const blocked = (c: { gx: number; gy: number }) => map.props.has(cellKey(c));
      const east = map.tiles.find((t) => t.gx === FROSTVEIL_SIZE - 1 && t.ground === 'earth')!;
      expect(findPath(map.grid, FROSTVEIL_ENTRANCE, east, blocked)).not.toBeNull();
      expect(map.spawnCells.length).toBeGreaterThan(150);
      for (const c of map.spawnCells.slice(0, 40)) {
        expect(map.props.has(cellKey(c))).toBe(false);
        expect(map.tiles[c.gy * FROSTVEIL_SIZE + c.gx].ground).toBe('grass');
        expect(Math.abs(c.gx - FROSTVEIL_ENTRANCE.gx) + Math.abs(c.gy - FROSTVEIL_ENTRANCE.gy)).toBeGreaterThanOrEqual(10);
        expect(findPath(map.grid, FROSTVEIL_ENTRANCE, c, blocked)).not.toBeNull();
      }
    }
  });

  it('deploys the party against the Frostveil roster and Skarr', () => {
    const p = createProgression();
    p.activeParty = ['warden', 'wizard', 'priest'];
    const fe = createFieldsEncounter(p, generateFrostveil(42), 42);
    const cfg = getMapConfig('frostveil');
    expect(fe.mapId).toBe('frostveil');
    const kinds = new Set(cfg.monsters.map((m) => m.kind));
    expect([...kinds].sort()).toEqual(['cryowisp', 'frostback-brute', 'rimefang-wolf']);
    const regular = fe.encounter.actors.filter((a) => a.team === 'crypt' && !fe.bossConfigs.has(a.id));
    expect(regular.length).toBe(cfg.maxMonsters);
    for (const m of regular) expect(kinds.has(m.monster!)).toBe(true);
    expect(fe.encounter.actors.some((a) => a.monster === 'skarr')).toBe(true);
    expect(regular.find((m) => m.monster === 'rimefang-wolf')?.anim.footprintTiles).toBe(1.5);
    expect(regular.find((m) => m.monster === 'frostback-brute')?.anim.footprintTiles).toBe(2);
    const wideKinds = new Set(['rimefang-wolf', 'frostback-brute']);
    const canStand = (cell: Parameters<typeof isFloor>[1]) => isFloor(fe.encounter.room, cell);
    for (let i = 0; i <= 240; i++) {
      for (const actor of fe.encounter.actors) {
        if (actor.monster && wideKinds.has(actor.monster) && actor.hp > 0
            && !fitsFootprint(actor.pos, actor.anim.footprintTiles, canStand)) {
          throw new Error(`${actor.id} left clear terrain at step ${i}`);
        }
      }
      if (i < 240) stepFieldsEncounter(fe);
    }
  }, 20000);
});
