import { HOME_CATALOG, type Home } from '../sim/home';
import { GUILD_WAR_ZONES } from '../sim/guildWarMap';
import { FROSTVEIL_LOTS } from '../sim/frostveilTown';
import { STEPPE_TOWN_FARMS } from '../sim/steppeTown';
import { BRIDGE_GX, BRIDGE_LANE_GX } from '../sim/town';
import { cellKey } from '../sim/room';
import type { OverworldMap } from '../sim/overworld';
import type { GridPoint } from '../sim/iso';

const meadow = {
  grass: '#58764a', earth: '#ab875b', moss: '#3d5942', road: '#948e7a', plaza: '#ac9c82',
  water: '#427e9b', ice: '#9ecada', wall: '#5f5653', tree: '#263c30', prop: '#76644d',
  building: '#b58358', wood: '#9b7045', crop: '#91a458',
};
const palettes: Partial<Record<OverworldMap['id'], Partial<typeof meadow>>> = {
  home: { road: '#7b8266', wall: '#30392f', building: '#bf8c61' },
  forest: { grass: '#486949', moss: '#304e3b', earth: '#987753', tree: '#1f352b' },
  steppe: { grass: '#b89a51', earth: '#d0b480', moss: '#a77852', tree: '#687044', prop: '#836746' },
  steppetown: {
    grass: '#ac8e4e', earth: '#c6a875', moss: '#936647', road: '#d5bd8c', plaza: '#d6b37d',
    wall: '#796045', tree: '#60764e', building: '#aa744b',
  },
  mirewood: {
    grass: '#4e6750', earth: '#8b7559', moss: '#315b54', tree: '#233b33', water: '#315b54', wood: '#b88558',
  },
  frostveil: {
    grass: '#a8bfcd', earth: '#839eac', moss: '#738d9c', tree: '#465b68',
    prop: '#657381', water: '#3a6f94', ice: '#c2e7ef',
  },
  frostveiltown: {
    grass: '#a8bfcd', earth: '#839eac', moss: '#738d9c', road: '#788994', plaza: '#c4c5bb',
    wall: '#505e70', tree: '#465b68', building: '#986f61', water: '#3a6f94', ice: '#c2e7ef',
  },
};

interface Footprint {
  at: GridPoint;
  w: number;
  h: number;
}

export interface MinimapPoi {
  at: GridPoint;
  name: string;
  icon: 'hammer' | 'flask' | 'tools' | 'leaf' | 'fort' | 'door';
  color: string;
}

const shops: Partial<Record<string, Omit<MinimapPoi, 'at'>>> = {
  'blacksmith-forgery': { name: 'Blacksmith', icon: 'hammer', color: '#ffa05c' },
  'alchemy-house': { name: 'Alchemy', icon: 'flask', color: '#d5a6ff' },
  'tool-shop': { name: 'Tool Shop', icon: 'tools', color: '#ffdb77' },
};

export function createMinimapTerrain(map: OverworldMap, home: Home | undefined, guildWar: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = map.size;
  const ctx = canvas.getContext('2d')!;
  const colors = { ...meadow, ...palettes[map.id] };
  const pois: MinimapPoi[] = [];
  const blocked = new Set(map.grid.walls.map(cellKey));
  const fill = ({ gx, gy }: GridPoint, color: string, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(gx, gy, w, h);
  };
  const water = ({ at, w, h }: Footprint, ice = false) => {
    if (ice) fill(at, colors.ice, w, h);
    for (let gy = at.gy; gy < at.gy + h; gy++) {
      for (let gx = at.gx; gx < at.gx + w; gx++) {
        const cell = { gx, gy };
        if (blocked.has(cellKey(cell))) fill(cell, colors.water);
      }
    }
  };
  const structure = ({ at, w, h, kind, art }: Footprint & { kind: string; art?: string }) => {
    const townArt = art?.split('/').pop()?.replace(/^frostveil-/, '');
    const shop = shops[kind] ?? (townArt ? shops[townArt] : undefined);
    if (townArt === 'town-gate' || townArt === 'frost-carved-archway' || art === 'overgrown-stone-archway') {
      // Gate and arch pillars are already represented by the blocked cells.
      return;
    }
    let color = colors.building;
    if (kind === 'wood-fence') color = colors.wood;
    else if (kind === 'stone-fence' || townArt === 'snow-capped-stone-wall') color = colors.wall;
    else if (kind === 'crop') color = colors.crop;
    else if (kind === 'oak' || kind === 'pine' || kind === 'grove') color = colors.tree;
    else if (kind === 'well' || kind === 'stall') color = colors.prop;
    else if (kind === 'scenery' && !shop && !/hall|tower|workshop|training-yard|storage-house|cottage/.test(townArt ?? '')) {
      if (art === 'wooden-swamp-boardwalk') color = colors.wood;
      else if (/pine|willow|mangrove|tree|grove/.test(art ?? '')) color = colors.tree;
      else color = colors.prop;
    }
    fill(at, color, w, h);
    if (shop) pois.push({ ...shop, at: { gx: at.gx + w / 2, gy: at.gy + h / 2 } });
  };

  for (const tile of map.tiles) fill(tile, colors[tile.ground]);
  for (const cell of map.grid.walls) {
    fill(cell, colors.wall);
  }
  for (const tile of map.tiles) {
    if (map.id === 'mirewood' && tile.ground === 'moss' && blocked.has(cellKey(tile))) fill(tile, colors.water);
    const prop = tile.prop;
    if (!prop) continue;
    fill(tile, prop === 'wall' ? colors.wall :
      /pine|grove|oak|tree|thornbush|agave/.test(prop) ? colors.tree :
        prop === 'cottage' ? colors.building : colors.prop);
  }
  for (const feature of map.features ?? []) water(feature, feature.kind === 'ice-lake');
  for (const piece of map.structures ?? []) structure(piece);
  for (const feature of map.town?.features ?? []) {
    if (feature.kind === 'pond') water(feature);
    else if (feature.kind === 'river' || feature.kind === 'river-bridge') {
      fill(feature.at, colors.water, feature.w, feature.h);
      if (feature.kind === 'river-bridge') {
        const lane = BRIDGE_LANE_GX - BRIDGE_GX;
        if (lane < feature.w) fill({ gx: feature.at.gx + lane, gy: feature.at.gy }, colors.road, 1, feature.h);
      }
    } else structure(feature);
  }
  for (const piece of home?.pieces ?? []) {
    const { w, h, group } = HOME_CATALOG[piece.kind];
    if (group === 'tile') {
      fill(piece, piece.kind === 'planks' ? colors.wood : piece.kind === 'flagstone' ? colors.plaza : colors.earth);
    } else structure({ at: piece, w, h, kind: piece.kind });
  }

  const lots = map.town?.lots ?? (map.id === 'steppetown' ? STEPPE_TOWN_FARMS :
    map.id === 'frostveiltown' ? FROSTVEIL_LOTS : []);
  for (const { name, min, max } of lots) {
    pois.push({
      name, icon: 'leaf', color: '#b9e084',
      at: { gx: (min.gx + max.gx + 1) / 2, gy: (min.gy + max.gy + 1) / 2 },
    });
  }
  if (guildWar) {
    pois.push(
      { at: GUILD_WAR_ZONES.playerBaseCenter, name: 'Player Guild Base', icon: 'fort', color: '#7dd8ff' },
      { at: GUILD_WAR_ZONES.enemyBaseCenter, name: 'Enemy Guild Base', icon: 'fort', color: '#ff9086' },
    );
  }
  return { canvas, pois };
}
