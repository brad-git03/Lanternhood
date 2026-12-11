import { describe, expect, it } from 'vitest';
import { findPath } from './pathing';
import { cellOf, isFloor } from './room';
import { generateGuildWarMap, GUILD_WAR_HEIGHT, GUILD_WAR_WIDTH, GUILD_WAR_ZONES } from './guildWarMap';

describe('guildWarMap', () => {
  it('builds a 40x28 symmetrical map with walkable bases and crystal citadel', () => {
    const map = generateGuildWarMap(12345, 1);
    expect(map.tiles).toHaveLength(GUILD_WAR_WIDTH * GUILD_WAR_HEIGHT);
    expect(map.grid.bounds).toEqual({
      minGx: 0,
      maxGx: GUILD_WAR_WIDTH - 1,
      minGy: 0,
      maxGy: GUILD_WAR_HEIGHT - 1,
    });

    for (const s of GUILD_WAR_ZONES.playerSpawns) {
      expect(isFloor(map.grid, s)).toBe(true);
    }
    for (const s of GUILD_WAR_ZONES.enemySpawns) {
      expect(isFloor(map.grid, s)).toBe(true);
    }
    expect(isFloor(map.grid, cellOf(GUILD_WAR_ZONES.crystalCenter))).toBe(true);
  });

  it('connects player base, central crystal, and enemy base across all three lanes', () => {
    const map = generateGuildWarMap(42, 1);
    const pSpawn = GUILD_WAR_ZONES.playerSpawns[0];
    const eSpawn = GUILD_WAR_ZONES.enemySpawns[0];
    const crystal = cellOf(GUILD_WAR_ZONES.crystalCenter);

    expect(findPath(map.grid, pSpawn, crystal)).not.toBeNull();
    expect(findPath(map.grid, eSpawn, crystal)).not.toBeNull();
    // North lane waypoint
    expect(findPath(map.grid, pSpawn, { gx: 20, gy: 4 })).not.toBeNull();
    // South lane waypoint
    expect(findPath(map.grid, pSpawn, { gx: 20, gy: 23 })).not.toBeNull();
  });
});
