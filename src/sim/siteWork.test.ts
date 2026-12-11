import { describe, expect, it } from 'vitest';
import { buildFrostveilTown } from './frostveilTown';
import { cellKey } from './room';
import { FIELD_STAGE_MS, herbPlots, siteCrew, siteIntervalMs, siteLanes, sitePose, STORAGE_DOORS, storageTrip } from './siteWork';
import { buildSteppeTown } from './steppeTown';
import { CARRY_LIMIT, createWorker, itemsDue, SITE_BY_ID, WORK_SITES, type RentedWorker } from './workers';

const MAPS = { steppetown: buildSteppeTown(), frostveiltown: buildFrostveilTown() };
const T0 = 5_000_000;
const at = (kind: RentedWorker['kind'], siteId: string, seq = 1): RentedWorker => ({
  ...createWorker(kind, seq, T0, 3_600_000, null, 'Test'),
  mapId: SITE_BY_ID[siteId].mapId, siteId, siteSinceMs: T0,
});

describe('town site work', () => {
  it('every Steppe Town and Frostveil Town site has walkable spots facing what it works', () => {
    for (const site of WORK_SITES.filter((s) => s.mapId === 'steppetown' || s.mapId === 'frostveiltown')) {
      const map = MAPS[site.mapId as keyof typeof MAPS];
      const lanes = siteLanes(map, site.id);
      expect(lanes.length, site.id).toBeGreaterThan(0);
      for (const spot of lanes.flat()) {
        const cell = { gx: Math.floor(spot.pos.gx), gy: Math.floor(spot.pos.gy) };
        expect(map.props.has(cellKey(cell)), `${site.id} stands on ${cell.gx},${cell.gy}`).toBe(false);
        if (site.kind === 'fish' || site.kind === 'ore' || site.kind === 'wood') {
          expect(map.props.has(cellKey(spot.target)), `${site.id} works ${spot.target.gx},${spot.target.gy}`).toBe(true);
        }
      }
    }
  });

  it('every town site has a walkable route to and from its storage house door', () => {
    for (const site of WORK_SITES.filter((s) => s.mapId === 'steppetown' || s.mapId === 'frostveiltown')) {
      const map = MAPS[site.mapId as keyof typeof MAPS];
      const door = STORAGE_DOORS[map.id];
      expect(map.props.has(cellKey(door)), `${map.id} door`).toBe(false);
      for (const lane of siteLanes(map, site.id)) {
        const trip = storageTrip(map, site.id, lane);
        expect(trip, site.id).not.toBeNull();
        for (const p of [...trip!.out.points, ...trip!.back.points]) {
          expect(map.props.has(cellKey({ gx: Math.floor(p.gx), gy: Math.floor(p.gy) })), `${site.id} route`).toBe(false);
        }
      }
    }
  });

  it('a load is gathered, carried to storage and counts as it is handed in', () => {
    for (const [kind, siteId] of [['farmer', 'steppe-sunroot'], ['farmer', 'frost-grove'], ['fisherman', 'frost-pond'], ['miner', 'steppe-quarry']] as const) {
      const w = at(kind, siteId);
      const map = MAPS[SITE_BY_ID[siteId].mapId as keyof typeof MAPS];
      const T = siteIntervalMs(w) * CARRY_LIMIT;
      const door = STORAGE_DOORS[map.id];
      const start = sitePose(w, map, 0, T0)!;
      expect(start.phase).toBe('to-site');
      expect(start.pos.gx).toBeCloseTo(door.gx + 0.2);
      expect(start.pos.gy).toBeCloseTo(door.gy + 0.5);
      const working = sitePose(w, map, 0, T0 + T / 2)!;
      expect(working.phase).toBe('work');
      expect(working.carrying).toBeGreaterThan(0);
      const handing = sitePose(w, map, 0, T0 + T - 1)!;
      expect(handing.phase, siteId).toBe('unloading');
      expect([handing.carrying, handing.delivered, itemsDue(w, T0 + T - 1)]).toEqual([3, 0, 0]);
      const stored = sitePose(w, map, 0, T0 + T)!;
      expect([stored.delivered, stored.carrying, itemsDue(w, T0 + T)]).toEqual([3, 0, 3]);
    }
  });

  it('when a contract ends mid-load, the items being carried still count', () => {
    const w = { ...at('miner', 'frost-quarry'), expiresAtMs: T0 + siteIntervalMs(at('miner', 'frost-quarry')) * 2.5 };
    expect(itemsDue(w, w.expiresAtMs - 1)).toBe(0);
    expect(itemsDue(w, w.expiresAtMs)).toBe(2);
  });

  it('farmers walk the furrow between items of a load', () => {
    const w = at('farmer', 'frost-herb');
    const map = MAPS.frostveiltown;
    const lane = siteLanes(map, 'frost-herb')[0];
    const T = siteIntervalMs(w) * CARRY_LIMIT;
    const poses = Array.from({ length: 300 }, (_, i) => sitePose(w, map, 0, T0 + (T * i) / 300)!).filter((p) => p.phase === 'work');
    const furrowWalk = poses.find((p) => p.action === 'walk');
    expect(furrowWalk?.pos.gy).toBeCloseTo(lane[0].pos.gy);
    expect(new Set(poses.filter((p) => p.action !== 'walk').map((p) => p.pos.gx)).size).toBe(3);
  });

  it('crews take separate lanes and skip Lanternhold, departed and expired workers', () => {
    const a = at('fisherman', 'frost-pond', 1);
    const b = at('fisherman', 'frost-pond', 2);
    const gone = { ...at('miner', 'frost-quarry', 3), departed: true };
    const lantern = { ...at('farmer', 'frost-herb', 4), mapId: 'town' as const, siteId: 'herb-field' };
    const crew = siteCrew([b, a, gone, lantern], 'frostveiltown', T0);
    expect(crew.map((c) => [c.worker.id, c.slot])).toEqual([['fisherman-1', 0], ['fisherman-2', 1]]);
    expect(siteCrew([a], 'frostveiltown', a.expiresAtMs)).toEqual([]);
  });
});

describe('herb plots at the town crop fields', () => {
  const cropCells = (map: (typeof MAPS)[keyof typeof MAPS]) => (map.structures ?? []).filter((s) => s.kind === 'crop').map((s) => cellKey(s.at));

  it('stay bare with no farmer, or with only wood, fishing and quarry workers', () => {
    for (const map of Object.values(MAPS)) {
      expect(herbPlots([], map, T0 + 600_000).size).toBe(0);
    }
    const others = [at('farmer', 'frost-grove', 1), at('fisherman', 'frost-pond', 2), at('miner', 'frost-quarry', 3)];
    expect(herbPlots(others, MAPS.frostveiltown, T0 + 600_000).size).toBe(0);
  });

  it('are sown only once the farmer starts, and only on that farmer’s field', () => {
    const map = MAPS.steppetown;
    const w = at('farmer', 'steppe-sunroot');
    const fresh = herbPlots([w], map, T0);
    expect([...fresh.values()].every((s) => s === null || s === 'seeds')).toBe(true);
    const later = herbPlots([w], map, T0 + 3 * FIELD_STAGE_MS);
    const grown = [...later.entries()].filter(([, s]) => s === 'large-sprout');
    expect(grown.length).toBeGreaterThan(10);
    // Saffron Field and East Terraces have no farmer, so their plots stay bare.
    const sunroot = new Set(later.keys());
    const saffron = cropCells(map).filter((k) => { const [gx] = k.split(',').map(Number); return gx >= 26 && gx <= 37; });
    expect(saffron.length).toBeGreaterThan(0);
    expect(saffron.some((k) => sunroot.has(k))).toBe(false);
  });

  it('the plots a farmer tends follow its plant, grow and harvest cycle', () => {
    const map = MAPS.frostveiltown;
    const w = at('farmer', 'frost-herb');
    const lane = siteLanes(map, 'frost-herb')[0];
    const target = cellKey(lane[0].target);
    const seen = new Set<string>();
    for (let t = 0; t < siteIntervalMs(w) * CARRY_LIMIT; t += 250) {
      seen.add(String(herbPlots([w], map, T0 + t).get(target) ?? 'bare'));
    }
    expect([...seen]).toEqual(expect.arrayContaining(['bare', 'seeds', 'small-sprout', 'large-sprout', 'cut-sprout']));
  });

  it('go bare again when the contract ends', () => {
    const map = MAPS.frostveiltown;
    const w = at('farmer', 'frost-herb');
    expect(herbPlots([w], map, w.expiresAtMs - 1).size).toBeGreaterThan(0);
    expect(herbPlots([w], map, w.expiresAtMs).size).toBe(0);
  });
});
