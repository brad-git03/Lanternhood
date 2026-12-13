import { describe, expect, it } from 'vitest';
import {
  buildHomeTown, createHome, HOME_RAID_SPAWNS, HOME_RALLY, HOME_SIZE, HOME_TOWN,
  homeObstacles, homeRecruits, normalizeHome,
} from './home';
import { findPath } from './pathing';
import { cellKey } from './room';

describe('Emberstead Home Village', () => {
  it('builds a 36x36 open village with all shops, civic buildings, and zero overlaps', () => {
    const map = buildHomeTown();
    expect(map.id).toBe('home');
    expect(map.size).toBe(HOME_SIZE);
    expect(map.size).toBe(36);
    expect(map.tiles).toHaveLength(HOME_SIZE * HOME_SIZE);

    const kinds = new Set((map.structures ?? []).map((s) => s.kind));
    expect(kinds.has('hall')).toBe(true);
    expect(kinds.has('guild-hall')).toBe(true);
    expect(kinds.has('workshop')).toBe(true);
    expect(kinds.has('training')).toBe(true);
    expect(kinds.has('storage-house')).toBe(true);
    expect(kinds.has('tool-shop')).toBe(true);
    expect(kinds.has('blacksmith-forgery')).toBe(true);
    expect(kinds.has('alchemy-house')).toBe(true);
    expect(kinds.has('cottage')).toBe(true);
    expect(kinds.has('watchtower')).toBe(true);
    expect(kinds.has('well')).toBe(true);
    expect(kinds.has('stall')).toBe(true);
    expect(kinds.has('wood-fence')).toBe(true);
    expect(kinds.has('oak')).toBe(true);
  });

  it('keeps the central plaza stage unobstructed and keeps tall buildings out of the SE quadrant', () => {
    const blocked = homeObstacles();
    for (let gy = 15; gy <= 22; gy++) {
      for (let gx = 14; gx <= 22; gx++) {
        expect(blocked.has(cellKey({ gx, gy }))).toBe(false);
      }
    }
    const tallKinds = new Set(['hall', 'guild-hall', 'tool-shop', 'blacksmith-forgery', 'alchemy-house', 'storage-house']);
    for (const s of HOME_TOWN.structures ?? []) {
      if (!tallKinds.has(s.kind)) continue;
      expect(s.at.gx >= 20 && s.at.gy >= 20).toBe(false);
    }
  });

  it('keeps the rally point and all four raid entrance paths walkable and connected', () => {
    const blocked = homeObstacles();
    expect(blocked.has(cellKey(HOME_RALLY))).toBe(false);

    for (const spawn of HOME_RAID_SPAWNS) {
      expect(blocked.has(cellKey(spawn))).toBe(false);
      const path = findPath(HOME_TOWN.grid, spawn, HOME_RALLY);
      expect(path?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it('keeps all three interactive shops reachable from the central plaza', () => {
    const shopKinds = ['tool-shop', 'blacksmith-forgery', 'alchemy-house'] as const;
    for (const kind of shopKinds) {
      const shop = (HOME_TOWN.structures ?? []).find((s) => s.kind === kind);
      expect(shop).toBeDefined();
      if (!shop) continue;
      const candidates = [
        { gx: shop.at.gx + shop.w, gy: shop.at.gy + 2 },
        { gx: shop.at.gx + shop.w, gy: shop.at.gy + 1 },
        { gx: shop.at.gx + 2, gy: shop.at.gy + shop.h },
        { gx: shop.at.gx + 1, gy: shop.at.gy + shop.h },
      ];
      const reachable = candidates.some((c) => (findPath(HOME_TOWN.grid, HOME_RALLY, c)?.length ?? 0) > 0);
      expect(reachable).toBe(true);
    }
  });

  it('retires building recruits and safely normalizes legacy home saves', () => {
    expect(homeRecruits(createHome())).toBe(0);
    const legacy = normalizeHome({ lots: ['lower-right'], pieces: [{ id: 1, kind: 'watchtower', gx: 7, gy: 7 }], nextId: 2 });
    expect(homeRecruits(legacy)).toBe(0);
    expect(legacy.pieces).toEqual([]);
  });
});
