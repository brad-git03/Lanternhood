// Symmetrical 40 × 28 Guild War battleground map generator.
// West = Player Guild Base, Center = Crystal Citadel, East = Enemy Guild Base,
// connected by North, Center, and South lanes with cross-lane choke points.
import { rng } from './fields';
import type { GridPoint } from './iso';
import type { MapTile, OverworldMap } from './overworld';
import { seedFromString } from './rng';
import { cellKey, type Cell } from './room';

export const GUILD_WAR_WIDTH = 40;
export const GUILD_WAR_HEIGHT = 28;

export const GUILD_WAR_ZONES = {
  playerBaseCenter: { gx: 4.5, gy: 13.5 } as GridPoint,
  enemyBaseCenter: { gx: 35.5, gy: 13.5 } as GridPoint,
  crystalCenter: { gx: 19.5, gy: 13.5 } as GridPoint,
  playerSpawns: [
    { gx: 5, gy: 13 },
    { gx: 5, gy: 14 },
    { gx: 4, gy: 12 },
    { gx: 4, gy: 14 },
    { gx: 4, gy: 15 },
    { gx: 3, gy: 13 },
  ] as readonly Cell[],
  enemySpawns: [
    { gx: 34, gy: 13 },
    { gx: 34, gy: 14 },
    { gx: 35, gy: 12 },
    { gx: 35, gy: 14 },
    { gx: 35, gy: 15 },
    { gx: 36, gy: 13 },
  ] as readonly Cell[],
};

export type GuildWarMap = OverworldMap;

function isBastionWall(gx: number, gy: number): boolean {
  // Outer border walls
  if (gx === 0 || gx === GUILD_WAR_WIDTH - 1 || gy === 0 || gy === GUILD_WAR_HEIGHT - 1) {
    return true;
  }
  // Symmetrical lane-divider bastions separating North, Center, and South lanes
  const inLeftBastion = gx >= 10 && gx <= 14;
  const inRightBastion = gx >= 25 && gx <= 29;
  const inNorthDivider = gy >= 8 && gy <= 10;
  const inSouthDivider = gy >= 17 && gy <= 19;
  if ((inLeftBastion || inRightBastion) && (inNorthDivider || inSouthDivider)) {
    return true;
  }
  // Small tactical pillars flanking the central citadel
  if ((gx === 17 || gx === 22) && (gy === 10 || gy === 17)) {
    return true;
  }
  return false;
}

function groundAt(gx: number, gy: number): MapTile['ground'] {
  // Player & Enemy Guild Bases
  if ((gx >= 2 && gx <= 6 && gy >= 11 && gy <= 16) || (gx >= 33 && gx <= 37 && gy >= 11 && gy <= 16)) {
    return 'road';
  }
  // Central Crystal Citadel
  if (gx >= 17 && gx <= 22 && gy >= 11 && gy <= 16) {
    return 'road';
  }
  // Three lanes + vertical connectors
  const inNorthLane = gy >= 3 && gy <= 5 && gx >= 4 && gx <= 35;
  const inCenterLane = gy >= 12 && gy <= 15 && gx >= 4 && gx <= 35;
  const inSouthLane = gy >= 22 && gy <= 24 && gx >= 4 && gx <= 35;
  const inConnector = (gx >= 7 && gx <= 8 || gx >= 31 && gx <= 32) && gy >= 3 && gy <= 24;
  if (inNorthLane || inCenterLane || inSouthLane || inConnector) {
    return 'earth';
  }
  // Outer flank woods/moss
  if (gy <= 2 || gy >= GUILD_WAR_HEIGHT - 3) {
    return 'moss';
  }
  return 'grass';
}

export function generateGuildWarMap(worldSeed: number, tier = 1): GuildWarMap {
  const random = rng(seedFromString(`${worldSeed}:guild-war:${tier}`));
  const tiles: MapTile[] = [];
  const walls: Cell[] = [];
  const wallKeys = new Set<string>();
  const props = new Set<string>();

  for (let gy = 0; gy < GUILD_WAR_HEIGHT; gy++) {
    for (let gx = 0; gx < GUILD_WAR_WIDTH; gx++) {
      const wall = isBastionWall(gx, gy);
      const ground = groundAt(gx, gy);
      const tile: MapTile = {
        gx,
        gy,
        ground,
        variant: Math.floor(random() * 4),
        flipped: random() < 0.5,
      };
      if (wall) {
        const k = cellKey({ gx, gy });
        if (!wallKeys.has(k)) {
          wallKeys.add(k);
          walls.push({ gx, gy });
        }
        // Visual wall/pine markers on bastion and border cells
        if (gx === 0 || gx === GUILD_WAR_WIDTH - 1 || gy === 0 || gy === GUILD_WAR_HEIGHT - 1) {
          tile.prop = 'pine';
        } else {
          tile.prop = 'wall';
        }
        props.add(k);
      }
      tiles.push(tile);
    }
  }

  return {
    id: 'fields',
    size: GUILD_WAR_WIDTH,
    tiles,
    grid: {
      bounds: { minGx: 0, maxGx: GUILD_WAR_WIDTH - 1, minGy: 0, maxGy: GUILD_WAR_HEIGHT - 1 },
      walls,
    },
    props,
    labels: [
      { text: 'Player Guild Base', at: GUILD_WAR_ZONES.playerBaseCenter },
      { text: 'Crystal Citadel', at: { gx: 19.5, gy: 10.6 } },
      { text: 'Enemy Guild Base', at: GUILD_WAR_ZONES.enemyBaseCenter },
    ],
  };
}
