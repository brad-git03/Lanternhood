import { describe, expect, it } from 'vitest';
import { getMapConfig, MAPS, pickMapMonsterKind, rollMapRespawnMs, type MapConfig } from './maps';
import type { MapId } from './overworld';

const ALL_MAPS: MapId[] = ['fields', 'steppe', 'steppetown', 'mirewood', 'frostveil', 'frostveiltown', 'forest', 'town'];

describe('map DB config', () => {
  it('loads configuration for every overworld map ID', () => {
    for (const id of ALL_MAPS) {
      const cfg = getMapConfig(id);
      expect(cfg.id).toBe(id);
      expect(cfg.name.length).toBeGreaterThan(0);
      expect(cfg.maxMonsters).toBeGreaterThanOrEqual(0);
      expect(cfg.respawnMaxMs).toBeGreaterThanOrEqual(cfg.respawnMinMs);
    }
    expect(MAPS.fields.maxMonsters).toBeGreaterThan(0);
    expect(MAPS.fields.monsters.length).toBeGreaterThan(0);
  });

  it('picks weighted monster kinds and returns null when empty', () => {
    const empty: MapConfig = { ...MAPS.town, monsters: [] };
    expect(pickMapMonsterKind(empty, 0.5)).toBeNull();

    const weighted: MapConfig = {
      ...MAPS.fields,
      monsters: [
        { kind: 'earthlime', level: 2, weight: 3 },
        { kind: 'treant', level: 3, weight: 1 },
      ],
    };
    expect(pickMapMonsterKind(weighted, 0.1)).toBe('earthlime');
    expect(pickMapMonsterKind(weighted, 0.74)).toBe('earthlime');
    expect(pickMapMonsterKind(weighted, 0.75)).toBe('treant');
    expect(pickMapMonsterKind(weighted, 0.99)).toBe('treant');
  });

  it('rolls respawn times within [respawnMinMs, respawnMaxMs]', () => {
    const cfg = getMapConfig('fields');
    expect(rollMapRespawnMs(cfg, 0)).toBe(cfg.respawnMinMs);
    expect(rollMapRespawnMs(cfg, 0.999999)).toBe(cfg.respawnMaxMs);
    const mid = rollMapRespawnMs(cfg, 0.5);
    expect(mid).toBeGreaterThanOrEqual(cfg.respawnMinMs);
    expect(mid).toBeLessThanOrEqual(cfg.respawnMaxMs);
  });
});
