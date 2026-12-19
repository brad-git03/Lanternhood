import Phaser from 'phaser';
import { project, screenDeltaToGrid, type IsoProjection } from '../sim/iso';
import type { MapTile, OverworldMap } from '../sim/overworld';
import { cellKey } from '../sim/room';
import { riverContinuation, RIVER_PIECE } from '../sim/town';
import { setOverworldMagFilter } from './overworldTextures';

const PATCH_WIDTH = 1024;
const PATCH_HEIGHT = 512;
const CAMERA_MARGIN = 4;

type PropArt = (id: string) => { key: string; origin?: { x: number; y: number } };
type SceneryChunk = { texture: string; ground: Phaser.GameObjects.Image; props: Phaser.GameObjects.Image[] };
type TerrainRows = Partial<Record<MapTile['ground'], number>>;

interface Biome {
  baseRow: number;
  accentRow: number;
  accentAt: number;
  clusterAt: number;
  trees: readonly string[];
  brush: readonly string[];
  brushChance: number;
}

const woodlandBrush = ['mangrove-thicket'];
const bogPlants = ['cattail-reed-clump', 'cattail-reed-clump', 'mangrove-thicket'];
const savanna: Biome = {
  baseRow: 0, accentRow: 2, accentAt: 0.64, clusterAt: 0.61, brushChance: 0.10,
  trees: ['acacia-tree', 'acacia-tree', 'sandstone-boulders-a', 'sandstone-boulders-b'],
  brush: ['dry-thornbush', 'desert-agave', 'tall-savanna-grass', 'deadwood-stump'],
};
const tundra: Biome = {
  baseRow: 0, accentRow: 2, accentAt: 0.56, clusterAt: 0.46, brushChance: 0.055,
  trees: ['frostveil-tundra/snow-laden-pine', 'frostveil-tundra/snow-laden-pine', 'frostveil-tundra/frost-bitten-dead-tree'],
  brush: ['frostveil-tundra/snow-capped-scrub', 'frostveil-tundra/frost-rimed-fallen-log'],
};
const biomes: Record<OverworldMap['id'], Biome> = {
  home: { baseRow: 0, accentRow: 0, accentAt: 1, clusterAt: 0.56, trees: ['oak', 'pine'], brush: woodlandBrush, brushChance: 0.055 },
  town: { baseRow: 1, accentRow: 2, accentAt: 0.73, clusterAt: 0.47, trees: ['pine', 'oak', 'grove'], brush: woodlandBrush, brushChance: 0.035 },
  forest: {
    baseRow: 0, accentRow: 2, accentAt: 0.56, clusterAt: 0.36, brushChance: 0.08,
    trees: ['gloamroot-forest/dusk-pine', 'gloamroot-forest/twisted-deadwood-tree'],
    brush: ['gloamroot-forest/briar-scrub', 'gloamroot-forest/mossy-hollow-log'],
  },
  tutorial: { baseRow: 0, accentRow: 2, accentAt: 0.59, clusterAt: 0.50, trees: ['pine', 'oak', 'grove'], brush: woodlandBrush, brushChance: 0.045 },
  fields: { baseRow: 0, accentRow: 2, accentAt: 0.59, clusterAt: 0.50, trees: ['pine', 'oak', 'grove'], brush: woodlandBrush, brushChance: 0.045 },
  steppe: savanna,
  steppetown: { ...savanna, clusterAt: 0.65 },
  mirewood: {
    baseRow: 0, accentRow: 2, accentAt: 0.56, clusterAt: 0.41, brushChance: 0.09,
    trees: ['gnarled-swamp-tree', 'mangrove-thicket'],
    brush: ['glowing-toadstools', 'mossy-rotting-log', 'mangrove-thicket'],
  },
  frostveil: tundra,
  frostveiltown: { ...tundra, accentAt: 0.63, clusterAt: 0.54 },
  miningsite: {
    baseRow: 2, accentRow: 0, accentAt: 0.72, clusterAt: 0.52, brushChance: 0.02,
    trees: ['mining-site/cavern-stalagmite'],
    brush: [],
  },
};

type EdgeGround = { row: number; trail: boolean };
type SceneryMap = { id: OverworldMap['id']; size: number; seed: number; propArt: PropArt; edgeRows: Map<string, EdgeGround> };

/** Bound the camera centre in isometric space, leaving room to frame every edge tile. */
export function clampOverworldCenter(projection: IsoProjection, size: number, x: number, y: number) {
  const g = screenDeltaToGrid(projection, x - projection.originX, y - projection.originY);
  return project(projection, {
    gx: Phaser.Math.Clamp(g.gx, -CAMERA_MARGIN, size + CAMERA_MARGIN),
    gy: Phaser.Math.Clamp(g.gy, -CAMERA_MARGIN, size + CAMERA_MARGIN),
  });
}

/** Tightly bound the Emberstead camera centre inside the village footprint so panning never drifts into empty outer meadow. */
export function clampHomeCenter(
  projection: IsoProjection,
  size: number,
  x: number,
  y: number,
  halfViewW: number,
  halfViewH: number,
) {
  const g = screenDeltaToGrid(projection, x - projection.originX, y - projection.originY);
  const inset = Math.min(
    size * 0.38,
    Math.max(halfViewW / (2 * projection.halfW), halfViewH / (2 * projection.halfH)) * 0.65,
  );
  return project(projection, {
    gx: Phaser.Math.Clamp(g.gx, inset, size - inset),
    gy: Phaser.Math.Clamp(g.gy, inset, size - inset),
  });
}

function cellHash(x: number, y: number, seed: number): number {
  const hash = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed;
  return Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0;
}

/** Sample a continuous field at world coordinates, including across chunk boundaries. */
function terrainNoise(gx: number, gy: number, spacing: number, seed: number): number {
  const x = gx / spacing;
  const y = gy / spacing;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const tx = smooth(x - ix);
  const ty = smooth(y - iy);
  const { Linear } = Phaser.Math;
  return Linear(
    Linear(cellHash(ix, iy, seed), cellHash(ix + 1, iy, seed), tx),
    Linear(cellHash(ix, iy + 1, seed), cellHash(ix + 1, iy + 1, seed), tx), ty,
  ) / 0x100000000;
}

function groundRow(map: SceneryMap, gx: number, gy: number, variation: number): number {
  const { size, seed, edgeRows } = map;
  const rule = biomes[map.id];
  const x = Phaser.Math.Clamp(gx, 0, size - 1);
  const y = Phaser.Math.Clamp(gy, 0, size - 1);
  const distance = Math.max(Math.abs(gx - x), Math.abs(gy - y));
  if (distance > 0 && distance < 12) {
    const edge = edgeRows.get(cellKey({ gx: x, gy: y }));
    if (edge) {
      // Keep path ends short and let grass, bog and forest floor blend over wider, uneven distances.
      const reach = edge.trail ? 3 : 4 + 7 * terrainNoise(x, y, 7, seed ^ 7931);
      if ((variation >>> 24) / 256 < 1 - (distance - 1) / reach) return edge.row;
    }
  }
  const patch = terrainNoise(gx, gy, 12, seed ^ 793) * 0.65 + terrainNoise(gx, gy, 4, seed ^ 147) * 0.35;
  return patch > rule.accentAt ? rule.accentRow : rule.baseRow;
}

/** Paint opaque ground from the same diamonds used on the playable map. */
function groundTexture(
  scene: Phaser.Scene, map: SceneryMap, magnified: boolean, col: number, row: number,
): string {
  const key = `overworld-backdrop-${map.id}-${col},${row}`;
  const tiles = scene.textures.get(`${map.id}-tiles`);
  const image = tiles.getSourceImage() as CanvasImageSource;
  const texture = scene.textures.createCanvas(key, PATCH_WIDTH, PATCH_HEIGHT)!;
  const ctx = texture.context;
  const { baseRow } = biomes[map.id];

  const draw = (index: number, x: number, y: number) => {
    const frame = tiles.get(index);
    ctx.drawImage(image, frame.cutX, frame.cutY, 64, 32, x, y, 64, 32);
  };
  draw(baseRow * 4, 0, 0);
  const [r, g, b] = ctx.getImageData(32, 16, 1, 1).data;
  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  ctx.fillRect(0, 0, PATCH_WIDTH, PATCH_HEIGHT);
  for (let y = 0; y <= PATCH_HEIGHT; y += 16) {
    for (let x = y % 32 ? 0 : -32; x <= PATCH_WIDTH + 32; x += 64) {
      const tileX = (col * PATCH_WIDTH + x) / 32;
      const tileY = (row * PATCH_HEIGHT + y) / 16;
      const gx = Math.floor((tileX + tileY) / 2);
      const gy = Math.floor((tileY - tileX) / 2);
      const variation = cellHash(gx, gy, map.seed);
      draw(groundRow(map, gx, gy, variation) * 4 + variation % 4, x - 32, y - 16);
    }
  }
  texture.refresh();
  setOverworldMagFilter(scene.textures, key, magnified);
  return key;
}

/** Stream seeded terrain and scenery around the camera, independent of the walking grid. */
export class OverworldScenery {
  private river: Phaser.GameObjects.Image[] = [];
  private map?: SceneryMap;
  private readonly chunks = new Map<string, SceneryChunk>();
  private riverEdges: { gx: number; gy: number; direction: -1 | 1 }[] = [];
  private groundView = '';
  private riverView = '';

  constructor(private readonly scene: Phaser.Scene, private readonly camera: Phaser.Cameras.Scene2D.Camera) {}

  clear(): void {
    for (const [key, chunk] of this.chunks) this.removeChunk(key, chunk);
  }

  setMap(map: OverworldMap, seed: number, rows: TerrainRows, propArt: PropArt): void {
    const edgeRows = new Map<string, EdgeGround>();
    for (const tile of map.tiles) {
      if (tile.gx !== 0 && tile.gy !== 0 && tile.gx !== map.size - 1 && tile.gy !== map.size - 1) continue;
      if (map.town?.waterArt.has(cellKey(tile))) continue;
      const row = rows[tile.ground === 'road' || tile.ground === 'plaza' ? 'earth' : tile.ground];
      const trail = tile.ground === 'road' || tile.ground === 'plaza' || tile.ground === 'earth';
      if (row !== undefined) edgeRows.set(cellKey(tile), { row, trail });
    }
    this.map = { id: map.id, size: map.size, seed, propArt, edgeRows };
    this.clear();
    this.groundView = '';
    this.riverView = '';
    this.riverEdges = (map.town?.features ?? []).flatMap((feature) => {
      const direction = riverContinuation(feature, map.size);
      return direction ? [{ ...feature.at, direction }] : [];
    });
  }

  private placeProp(id: string, at: { x: number; y: number }, roll: number, propArt: PropArt): Phaser.GameObjects.Image {
    const { key, origin } = propArt(id);
    const { x, y } = at;
    return this.scene.add.image(x, y + (origin ? 0 : id === 'oak' ? 15 : 7), key)
      .setOrigin(origin?.x ?? 0.5, origin?.y ?? 1)
      .setFlipX(!!(roll & 256)).setDepth(-84 + y / 10_000);
  }

  private removeChunk(key: string, chunk: SceneryChunk): void {
    chunk.ground.destroy();
    for (const prop of chunk.props) prop.destroy();
    this.scene.textures.remove(chunk.texture);
    this.chunks.delete(key);
  }

  private addChunk(map: SceneryMap, projection: IsoProjection, col: number, row: number): SceneryChunk {
    const { size, seed, propArt } = map;
    const rule = biomes[map.id];
    const texture = groundTexture(this.scene, map, this.camera.zoom > 1, col, row);
    const left = col * PATCH_WIDTH;
    const top = row * PATCH_HEIGHT;
    const ground = this.scene.add.image(projection.originX + left, projection.originY + top, texture)
      .setOrigin(0).setDepth(-120);
    const props: Phaser.GameObjects.Image[] = [];
    for (let y = 0; y < PATCH_HEIGHT; y += 16) {
      for (let x = y % 32 ? 0 : 32; x < PATCH_WIDTH; x += 64) {
        const grid = screenDeltaToGrid(projection, left + x, top + y);
        const gx = Math.floor(grid.gx);
        const gy = Math.floor(grid.gy);
        const distance = Math.max(-gx, -gy, gx - size + 1, gy - size + 1);
        if (distance <= 1 || this.riverEdges.some((river) =>
          (river.direction < 0 ? gx < 0 : gx >= size) && gy >= river.gy - 1 && gy <= river.gy + 5)) continue;

        const canopy = terrainNoise(gx, gy, 13, seed ^ 472) * 0.7 + terrainNoise(gx, gy, 5, seed ^ 552) * 0.3;
        const roll = cellHash(gx, gy, seed ^ 613);
        const bog = map.id === 'mirewood' && groundRow(map, gx, gy, cellHash(gx, gy, seed)) === rule.accentRow;
        const treeChance = bog ? 0 : 0.012 + Math.max(0, canopy - rule.clusterAt) * 0.7;
        const chance = roll / 0x100000000;
        if (chance >= treeChance + rule.brushChance) continue;
        const isTree = chance < treeChance;
        const palette = isTree ? rule.trees : bog ? bogPlants : rule.brush;
        const kind = palette[(roll >>> 6) % palette.length];
        const prop = this.placeProp(kind, {
          x: projection.originX + left + x + ((roll >>> 12) % 13 - 6),
          y: projection.originY + top + y + ((roll >>> 16) % 7 - 3),
        }, roll, propArt);
        const scale = ((roll >>> 19) % 24) / 100;
        const baseScale = kind === 'mangrove-thicket' ? 0.32 : 0.71;
        prop.setScale(isTree ? 0.84 + scale : baseScale + scale * 0.65);
        props.push(prop);
      }
    }
    return { texture, ground, props };
  }

  update(projection: IsoProjection): void {
    if (!this.map) return;
    const camera = this.camera;
    const cx = camera.scrollX + camera.width / 2;
    const cy = camera.scrollY + camera.height / 2;
    const hw = camera.width / (2 * camera.zoom) + 4;
    const hh = camera.height / (2 * camera.zoom) + 4;
    // Keep offscreen tree roots whose crowns can overlap the viewport.
    const margin = 160;
    const left = Math.floor((cx - hw - margin - projection.originX) / PATCH_WIDTH);
    const right = Math.floor((cx + hw + margin - projection.originX) / PATCH_WIDTH);
    const top = Math.floor((cy - hh - margin - projection.originY) / PATCH_HEIGHT);
    const bottom = Math.floor((cy + hh + margin - projection.originY) / PATCH_HEIGHT);
    const view = `${left},${right},${top},${bottom}`;
    if (view !== this.groundView) {
      this.groundView = view;
      for (let row = top; row <= bottom; row++) {
        for (let col = left; col <= right; col++) {
          const key = `${col},${row}`;
          if (!this.chunks.has(key)) this.chunks.set(key, this.addChunk(this.map, projection, col, row));
        }
      }
      for (const [key, chunk] of this.chunks) {
        const col = (chunk.ground.x - projection.originX) / PATCH_WIDTH;
        const row = (chunk.ground.y - projection.originY) / PATCH_HEIGHT;
        if (col < left || col > right || row < top || row > bottom) this.removeChunk(key, chunk);
      }
    }
    this.updateRiver(projection, cx - hw, cx + hw);
  }

  private updateRiver(projection: IsoProjection, left: number, right: number): void {
    const span = RIVER_PIECE * projection.halfW;
    const visible = this.riverEdges.map((edge) => {
      const startX = project(projection, edge).x;
      const first = Math.floor((left - startX) / span) - 1;
      const last = Math.ceil((right - startX) / span) + 1;
      return {
        edge,
        first: edge.direction < 0 ? first : Math.max(1, first),
        last: edge.direction < 0 ? Math.min(-1, last) : last,
      };
    });
    const view = visible.map(({ first, last }) => `${first},${last}`).join('|') || 'empty';
    if (view === this.riverView) return;
    this.riverView = view;
    let count = 0;
    for (const { edge, first, last } of visible) {
      for (let segment = first; segment <= last; segment++) {
        const { x, y } = project(projection, { gx: edge.gx + segment * RIVER_PIECE, gy: edge.gy });
        const image = this.river[count] ??= this.scene.add.image(0, 0, 'town-river')
          .setOrigin(160 / 416, 0).setDepth(-96);
        image.setPosition(x, y).setVisible(true);
        count++;
      }
    }
    for (let i = count; i < this.river.length; i++) this.river[i].setVisible(false);
  }
}
