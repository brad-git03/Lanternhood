import Phaser from 'phaser';
import terrain from '../../assets/maps/emberstead/tileset-detail.png';
import { HOME_SIZE, HOME_TOWN } from '../sim/home';
import { project, type DepthEntry, type IsoBox } from '../sim/iso';
import type { OverworldMap } from '../sim/overworld';
import { cellCenter, type Cell } from '../sim/room';
import { createBuildingSprite } from './buildingArt';
import { bakeGround, type GroundPiece } from './groundBaker';

const textures = import.meta.glob<string>('../../assets/maps/emberstead/pieces-detail/*.png', { eager: true, import: 'default', query: '?url' });
export const HOME_PIECE_ART: Record<string, string> = Object.fromEntries(Object.entries(textures)
  .map(([path, url]) => [path.split('/').pop()!.slice(0, -4), url]));
export const HOME_TERRAIN_ART = terrain;
export const HOME_PROJECTION = { originX: HOME_SIZE * 32, originY: 0, halfW: 32, halfH: 16 };

const HOME_GROUND_ROWS: Record<string, number> = {
  grass: 0,
  road: 1,
  plaza: 1,
  moss: 2,
  earth: 3,
};

export interface HomeInteractiveShop {
  kind: 'tool-shop' | 'blacksmith-forgery' | 'alchemy-house';
  at: Cell;
  w: number;
  h: number;
  sprite: Phaser.GameObjects.Sprite;
}

export function homeWalkMap(): OverworldMap {
  return HOME_TOWN;
}

export class HomeView {
  private terrain: Phaser.GameObjects.GameObject[] = [];
  private placed: { image: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite; box: IsoBox }[] = [];
  private shops: HomeInteractiveShop[] = [];

  constructor(private scene: Phaser.Scene) {}

  static preload(loader: Phaser.Loader.LoaderPlugin): void {
    loader.spritesheet('home-tiles', terrain, { frameWidth: 64, frameHeight: 32 });
    for (const [key, url] of Object.entries(HOME_PIECE_ART)) loader.image(`home-${key}`, url);
  }

  draw(magnifiedFilters = false): void {
    this.clear();
    const tiles: GroundPiece[] = [];
    const shadows: GroundPiece[] = [];

    for (const tile of HOME_TOWN.tiles) {
      const row = HOME_GROUND_ROWS[tile.ground] ?? 0;
      const pt = project(HOME_PROJECTION, cellCenter(tile.gx, tile.gy));
      tiles.push({
        kind: 'frame',
        key: 'home-tiles',
        frame: row * 4 + tile.variant,
        x: pt.x - 32,
        y: pt.y - 16,
        width: 64,
        height: 32,
      });
    }

    for (const s of HOME_TOWN.structures ?? []) {
      const scale = s.scale ?? 1;
      const center = project(HOME_PROJECTION, { gx: s.at.gx + s.w / 2, gy: s.at.gy + s.h / 2 });
      const cx = Math.round(center.x);
      const cy = Math.round(center.y);
      const building = createBuildingSprite(this.scene, s.kind, cx, cy, scale, false);
      if (building) {
        const tieY = center.y + ((s.w + s.h) * HOME_PROJECTION.halfH) / 2;
        building.setFlipX(!!s.flipped).setDepth(tieY);
        this.terrain.push(building);
        this.placed.push({
          image: building,
          box: { minGx: s.at.gx, maxGx: s.at.gx + s.w, minGy: s.at.gy, maxGy: s.at.gy + s.h, tieY },
        });
        if (s.kind === 'tool-shop' || s.kind === 'blacksmith-forgery' || s.kind === 'alchemy-house') {
          this.shops.push({ kind: s.kind, at: s.at, w: s.w, h: s.h, sprite: building });
        }
        continue;
      }

      if (s.kind === 'wood-fence' || s.kind === 'stone-fence') {
        const key = `home-${s.kind}${s.facing === 1 ? '-turn' : ''}`;
        const img = this.scene.add.image(cx, cy + 9, key).setOrigin(0.5, 1).setScale(scale).setDepth(center.y + 9);
        this.terrain.push(img);
        this.placed.push({
          image: img,
          box: { minGx: s.at.gx, maxGx: s.at.gx + s.w, minGy: s.at.gy, maxGy: s.at.gy + s.h, tieY: center.y + 9 },
        });
      } else if (s.kind === 'well' || s.kind === 'stall') {
        shadows.push({ kind: 'ellipse', x: cx, y: cy + 1, width: 42 * scale, height: 17 * scale, color: 0x090b12, alpha: 0.25 });
        const img = this.scene.add.image(cx, cy + 7, `map-prop-${s.kind}`)
          .setOrigin(0.5, 1).setFlipX(!!s.flipped).setScale(scale).setDepth(center.y + 7);
        this.terrain.push(img);
        this.placed.push({
          image: img,
          box: { minGx: s.at.gx, maxGx: s.at.gx + s.w, minGy: s.at.gy, maxGy: s.at.gy + s.h, tieY: center.y + 7 },
        });
      } else if (s.kind === 'oak') {
        shadows.push({ kind: 'ellipse', x: cx, y: cy + 1, width: 42, height: 17, color: 0x090b12, alpha: 0.25 });
        const img = this.scene.add.image(cx, cy + 15, 'map-prop-oak')
          .setOrigin(0.5, 1).setFlipX(!!s.flipped).setDepth(center.y);
        this.terrain.push(img);
        this.placed.push({
          image: img,
          box: { minGx: s.at.gx, maxGx: s.at.gx + 1, minGy: s.at.gy, maxGy: s.at.gy + 1, tieY: center.y },
        });
      } else if (s.kind === 'scenery' && s.art === 'pine') {
        shadows.push({ kind: 'ellipse', x: cx, y: cy + 1, width: 42, height: 17, color: 0x090b12, alpha: 0.25 });
        const img = this.scene.add.image(cx, cy + 7, 'map-prop-pine')
          .setOrigin(0.5, 1).setFlipX(!!s.flipped).setDepth(center.y);
        this.terrain.push(img);
        this.placed.push({
          image: img,
          box: { minGx: s.at.gx, maxGx: s.at.gx + 1, minGy: s.at.gy, maxGy: s.at.gy + 1, tieY: center.y },
        });
      }
    }

    const baked = bakeGround(this.scene, [...tiles, ...shadows], -100, magnifiedFilters);
    this.terrain.push(...baked);
  }

  getDepthEntries(): DepthEntry[] {
    return this.placed.map((p) => ({ obj: p.image, box: p.box }));
  }

  getInteractiveStructures(): readonly HomeInteractiveShop[] {
    return this.shops;
  }

  clear(): void {
    for (const obj of this.terrain) obj.destroy();
    this.terrain = [];
    this.placed = [];
    this.shops = [];
  }
}
