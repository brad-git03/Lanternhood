import Phaser from 'phaser';
import terrain from '../../assets/maps/emberstead/tileset-detail.png';
import {
  canBuyLot, footprint, HOME_CATALOG, HOME_LOTS, HOME_RALLY, HOME_SIZE, HOME_TILE_ROWS, homeLotAt, homeObstacles, isTile,
  LOT_SIZE, ownsLot, pieceAt, type Facing, type Home, type HomePiece, type PieceKind,
} from '../sim/home';
import { project, type DepthEntry, type GridPoint, type IsoBox } from '../sim/iso';
import type { OverworldMap } from '../sim/overworld';
import { seedFromString } from '../sim/rng';
import { cellCenter, cellKey, type Cell } from '../sim/room';
import { createBuildingSprite } from './buildingArt';

const textures = import.meta.glob<string>('../../assets/maps/emberstead/pieces-detail/*.png', { eager: true, import: 'default', query: '?url' });
export const HOME_PIECE_ART: Record<string, string> = Object.fromEntries(Object.entries(textures)
  .map(([path, url]) => [path.split('/').pop()!.slice(0, -4), url]));
export const HOME_TERRAIN_ART = terrain;
export const HOME_PROJECTION = { originX: HOME_SIZE * 32, originY: 0, halfW: 32, halfH: 16 };

export interface HomePreview {
  grid: boolean;
  expand: boolean;
  valid: boolean;
  remove?: boolean;
  lot?: string;
  cell?: Cell;
  source?: HomePiece;
  piece?: { kind: PieceKind; at: Cell; facing: Facing };
}

export function homeWalkMap(home: Home): OverworldMap {
  const props = homeObstacles(home);
  const tiles: OverworldMap['tiles'] = [];
  const walls: Cell[] = [];
  for (let gy = 0; gy < HOME_SIZE; gy++) for (let gx = 0; gx < HOME_SIZE; gx++) {
    const cell = { gx, gy };
    if (props.has(cellKey(cell))) walls.push(cell);
    else tiles.push({ ...cell, ground: 'road', variant: 0, flipped: false });
  }
  return { id: 'home', size: HOME_SIZE, tiles, props, grid: { bounds: { minGx: 0, minGy: 0, maxGx: HOME_SIZE - 1, maxGy: HOME_SIZE - 1 }, walls } };
}

export class HomeView {
  private terrain: Phaser.GameObjects.GameObject[] = [];
  private overlay: Phaser.GameObjects.GameObject[] = [];
  private home?: Home;
  private expansionLabels = new Map<string, Phaser.GameObjects.Text>();
  private placed: { image: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite; id: number; box: IsoBox }[] = [];

  constructor(private scene: Phaser.Scene) {}

  static preload(loader: Phaser.Loader.LoaderPlugin): void {
    loader.spritesheet('home-tiles', terrain, { frameWidth: 64, frameHeight: 32 });
    for (const [key, url] of Object.entries(HOME_PIECE_ART)) loader.image(`home-${key}`, url);
  }

  draw(home: Home, seed: number): void {
    this.clearTerrain();
    this.home = home;
    const banks = this.scene.add.graphics().setDepth(-105);
    const boundaries = this.scene.add.graphics().setDepth(-95);
    this.terrain.push(banks, boundaries);
    for (const lot of HOME_LOTS) {
      const gx = lot.x * LOT_SIZE;
      const gy = lot.y * LOT_SIZE;
      const open = ownsLot(lot, home);
      const corners = this.area(gx, gy, LOT_SIZE, LOT_SIZE);
      if (open) {
        const lower = corners.map((v) => new Phaser.Math.Vector2(v.x, v.y + 9));
        banks.fillStyle(0x2a2c27, 1).fillPoints(lower, true);
      }
      boundaries.lineStyle(1, open ? 0x82876a : 0x2f3237, open ? 0.8 : 0.7).strokePoints(corners, true);
      if (!open) {
        banks.fillStyle(0x182015, 0.38).fillPoints(corners, true);
        const { x, y } = project(HOME_PROJECTION, { gx: gx + LOT_SIZE / 2, gy: gy + LOT_SIZE / 2 });
        const label = this.scene.add.text(x, y, `${lot.name}\n${canBuyLot(lot, home) ? `${lot.price} Marks` : 'Locked'}`, {
          fontFamily: 'Georgia, serif', fontSize: '18px', color: canBuyLot(lot, home) ? '#ddbc8b' : '#7c7c85',
          align: 'center', lineSpacing: 3, padding: { x: 3, y: 3 },
        }).setOrigin(0.5).setDepth(-94).setVisible(false);
        this.terrain.push(label);
        this.expansionLabels.set(lot.id, label);
        continue;
      }
      for (let y = gy; y < gy + LOT_SIZE; y++) for (let x = gx; x < gx + LOT_SIZE; x++) {
        const c = { gx: x, gy: y };
        const kind = pieceAt(home, c, true)?.kind;
        const row = kind ? HOME_TILE_ROWS[kind]! : 0;
        const v = seedFromString(`${seed}:${x},${y}`) % 4;
        const pt = project(HOME_PROJECTION, cellCenter(x, y));
        this.terrain.push(this.scene.add.image(pt.x, pt.y, 'home-tiles', row * 4 + v).setDepth(-100));
      }
    }
    for (const p of home.pieces) if (!isTile(p.kind)) {
      const image = this.makeSprite(p.kind, p, p.facing, false);
      const { w, h } = HOME_CATALOG[p.kind];
      this.terrain.push(image);
      this.placed.push({
        image,
        id: p.id,
        box: { minGx: p.gx, maxGx: p.gx + w, minGy: p.gy, maxGy: p.gy + h, tieY: image.depth },
      });
    }
    this.placed.sort((a, b) => b.image.depth - a.image.depth || b.id - a.id);
  }

  getDepthEntries(): DepthEntry[] {
    return this.placed.map((p) => ({ obj: p.image, box: p.box }));
  }

  pickPiece(x: number, y: number): number | undefined {
    const ordered = [...this.placed].sort((a, b) => b.image.depth - a.image.depth || b.id - a.id);
    for (const { image, id } of ordered) {
      const sx = Math.floor((x - image.x) / image.scaleX + image.displayOriginX);
      const sy = Math.floor((y - image.y) / image.scaleY + image.displayOriginY);
      if (sx < 0 || sy < 0 || sx >= image.width || sy >= image.height) continue;
      if ((this.scene.textures.getPixelAlpha(sx, sy, image.texture.key, image.frame.name) ?? 0) >= 128) return id;
    }
  }

  setPreview(preview?: HomePreview): void {
    this.clearOverlay();
    if (!this.home) return;
    for (const label of this.expansionLabels.values()) label.setVisible(!!preview?.expand);
    if (!preview?.grid) return;
    const grid = this.scene.add.graphics().setDepth(-93);
    grid.lineStyle(1, 0xd0c9a3, 0.22);
    for (const lot of HOME_LOTS) {
      if (!ownsLot(lot, this.home)) continue;
      for (let i = 1; i < LOT_SIZE; i++) {
        this.line(grid, { gx: lot.x * LOT_SIZE + i, gy: lot.y * LOT_SIZE }, { gx: lot.x * LOT_SIZE + i, gy: (lot.y + 1) * LOT_SIZE });
        this.line(grid, { gx: lot.x * LOT_SIZE, gy: lot.y * LOT_SIZE + i }, { gx: (lot.x + 1) * LOT_SIZE, gy: lot.y * LOT_SIZE + i });
      }
    }
    this.overlay.push(grid);
    const tint = preview.valid ? 0xf2c279 : 0xe07168;
    const highlight = this.scene.add.graphics().setDepth(-92);
    this.overlay.push(highlight);
    if (preview.source) {
      const def = HOME_CATALOG[preview.source.kind];
      const area = this.area(preview.source.gx, preview.source.gy, def.w, def.h);
      if (preview.remove) this.highlight(highlight, 0xe07168, area);
      else highlight.lineStyle(2, 0x8fcaab, 0.92).strokePoints(area, true);
    }
    const lot = HOME_LOTS.find((l) => l.id === preview.lot);
    if (lot) {
      this.highlight(highlight, tint, this.area(lot.x * LOT_SIZE, lot.y * LOT_SIZE, LOT_SIZE, LOT_SIZE));
    } else if (preview.piece) {
      const { kind, at, facing } = preview.piece;
      const floor = isTile(kind);
      const ignoreId = preview.source?.id;
      for (const c of footprint(kind, at)) {
        const lot = homeLotAt(c);
        const owned = !!lot && ownsLot(lot, this.home);
        const rally = !floor && c.gx === HOME_RALLY.gx && c.gy === HOME_RALLY.gy;
        const occupant = pieceAt(this.home, c, floor);
        const cellValid = owned && !rally && (!occupant || occupant.id === ignoreId);
        this.highlight(highlight, cellValid ? 0x7ce39c : 0xe07168, this.area(c.gx, c.gy, 1, 1));
      }
      const tile = HOME_TILE_ROWS[kind];
      if (tile === undefined) this.overlay.push(this.makeSprite(kind, at, facing, true).setTint(preview.valid ? 0xffffff : tint));
      else {
        const p = project(HOME_PROJECTION, cellCenter(at.gx, at.gy));
        this.overlay.push(this.scene.add.image(p.x, p.y, 'home-tiles', tile * 4).setDepth(-93).setAlpha(0.85).setTint(preview.valid ? 0xffffff : tint));
      }
    } else if (preview.cell && homeLotAt(preview.cell)) {
      this.highlight(highlight, tint, this.area(preview.cell.gx, preview.cell.gy, 1, 1));
    }
  }

  clear(): void {
    this.clearTerrain();
    this.clearOverlay();
    this.home = undefined;
  }

  private clearTerrain(): void {
    for (const obj of this.terrain) obj.destroy();
    this.terrain = [];
    this.expansionLabels.clear();
    this.placed = [];
  }

  private clearOverlay(): void {
    for (const obj of this.overlay) obj.destroy();
    this.overlay = [];
  }

  private area(gx: number, gy: number, w: number, h: number): Phaser.Math.Vector2[] {
    return [{ gx, gy }, { gx: gx + w, gy }, { gx: gx + w, gy: gy + h }, { gx, gy: gy + h }]
      .map((point) => new Phaser.Math.Vector2(project(HOME_PROJECTION, point)));
  }

  private highlight(graphics: Phaser.GameObjects.Graphics, tint: number, area: Phaser.Math.Vector2[]): void {
    graphics.fillStyle(tint, 0.2).fillPoints(area, true).lineStyle(2, tint, 1).strokePoints(area, true);
  }

  private line(g: Phaser.GameObjects.Graphics, a: GridPoint, b: GridPoint): void {
    const start = project(HOME_PROJECTION, a);
    const end = project(HOME_PROJECTION, b);
    g.lineBetween(start.x, start.y, end.x, end.y);
  }

  private makeSprite(kind: PieceKind, at: Cell, facing: Facing, ghost: boolean): Phaser.GameObjects.Image | Phaser.GameObjects.Sprite {
    const { w, h, group } = HOME_CATALOG[kind];
    const { x, y } = project(HOME_PROJECTION, { gx: at.gx + w / 2, gy: at.gy + h / 2 });
    const building = createBuildingSprite(this.scene, kind, x, y, 1, ghost);
    if (building) {
      return building.setDepth(ghost ? 10_000 : y + (w + h) * HOME_PROJECTION.halfH / 2).setAlpha(ghost ? 0.8 : 1);
    }
    const front = 9;
    const key = group === 'fence' && facing === 1 ? `${kind}-turn` : kind;
    return this.scene.add.image(x, y + front, `home-${key}`).setOrigin(0.5, 1)
      .setDepth(ghost ? 10_000 : y + front).setAlpha(ghost ? 0.8 : 1);
  }
}
