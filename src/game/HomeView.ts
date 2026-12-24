import Phaser from 'phaser';
import terrain from '../../assets/maps/emberstead/tileset-detail.png';
import { HOME_SIZE, HOME_TOWN } from '../sim/home';
import { project, type DepthEntry, type IsoBox } from '../sim/iso';
import type { OverworldMap } from '../sim/overworld';
import { cellCenter, type Cell } from '../sim/room';
import { createBuildingSprite } from './buildingArt';
import { BIOME_ATMOSPHERE } from './dayNight';
import { bakeGround, type GroundPiece } from './groundBaker';
import { ensureRadialGlowTexture, RADIAL_GLOW_KEY } from './mapAtmosphere';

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
  private castShadowChunks: Phaser.GameObjects.RenderTexture[] = [];
  private lanternGlows: { obj: Phaser.GameObjects.Image; baseAlpha: number; phase: number }[] = [];

  constructor(private scene: Phaser.Scene) {}

  static preload(loader: Phaser.Loader.LoaderPlugin): void {
    loader.spritesheet('home-tiles', terrain, { frameWidth: 64, frameHeight: 32 });
    for (const [key, url] of Object.entries(HOME_PIECE_ART)) loader.image(`home-${key}`, url);
  }

  draw(magnifiedFilters = false): void {
    this.clear();
    ensureRadialGlowTexture(this.scene);
    const bio = BIOME_ATMOSPHERE.home;
    const tiles: GroundPiece[] = [];
    const shadows: GroundPiece[] = [];
    const castSilhouettes: GroundPiece[] = [];
    const addCast = (sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite) => {
      castSilhouettes.push({
        kind: 'silhouette',
        key: sprite.texture.key,
        frame: sprite.frame?.name,
        x: sprite.x,
        y: sprite.y,
        originX: sprite.originX,
        originY: sprite.originY,
        scaleX: sprite.scaleX,
        scaleY: sprite.scaleY,
        flipX: sprite.flipX,
        color: bio.shadowColor,
        alpha: bio.castAlpha,
      });
    };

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
        addCast(building);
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
        addCast(img);
        this.terrain.push(img);
        this.placed.push({
          image: img,
          box: { minGx: s.at.gx, maxGx: s.at.gx + s.w, minGy: s.at.gy, maxGy: s.at.gy + s.h, tieY: center.y + 9 },
        });
      } else if (s.kind === 'plaza-fountain') {
        shadows.push({ kind: 'ellipse', x: cx, y: cy + 1, width: 96 * scale, height: 38 * scale, color: bio.shadowColor, alpha: bio.contactAlpha });
        const img = this.scene.add.image(cx, cy + 22, 'map-prop-plaza-fountain')
          .setOrigin(0.5, 1).setFlipX(!!s.flipped).setScale(scale).setDepth(center.y + 22);
        addCast(img);
        this.terrain.push(img);
        this.placed.push({
          image: img,
          box: { minGx: s.at.gx, maxGx: s.at.gx + s.w, minGy: s.at.gy, maxGy: s.at.gy + s.h, tieY: center.y + 22 },
        });
        const finial = this.scene.add.image(cx, Math.round(cy - 96 * scale), RADIAL_GLOW_KEY)
          .setTint(0xffd27a).setScale(1.65 * scale).setAlpha(0.24)
          .setBlendMode(Phaser.BlendModes.ADD).setDepth(4600);
        this.lanternGlows.push({ obj: finial, baseAlpha: 0.46, phase: 0.4 });
        this.terrain.push(finial);
        for (const [dx, dy, delay] of [[-22, -16, 0], [20, -14, 450], [-8, -6, 900], [12, -26, 1300]] as const) {
          const sp = this.scene.add.circle(Math.round(cx + dx * scale), Math.round(cy + dy * scale), 2.5 * scale, 0xd4f6ff, 0.55)
            .setBlendMode(Phaser.BlendModes.ADD).setDepth(center.y + 24);
          this.scene.tweens.add({ targets: sp, alpha: { from: 0.1, to: 0.65 }, scale: { from: 0.6, to: 1.2 }, duration: 1100, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
          this.terrain.push(sp);
        }
      } else if (s.kind === 'flower-bed') {
        const img = this.scene.add.image(cx, cy + 14, 'map-prop-flower-bed')
          .setOrigin(0.5, 1).setFlipX(!!s.flipped).setScale(scale).setDepth(-92);
        this.terrain.push(img);
      } else if (
        s.kind === 'well' || s.kind === 'stall' || s.kind === 'lantern-post' || s.kind === 'wooden-bench'
        || s.kind === 'notice-board' || s.kind === 'crates-barrels' || s.kind === 'signpost' || s.kind === 'hay-log-pile'
      ) {
        const [sw, sh] = s.kind === 'lantern-post' || s.kind === 'signpost' ? [22, 9] : [36, 15];
        shadows.push({ kind: 'ellipse', x: cx, y: cy + 1, width: sw * scale, height: sh * scale, color: bio.shadowColor, alpha: bio.contactAlpha });
        const img = this.scene.add.image(cx, cy + 7, `map-prop-${s.kind}`)
          .setOrigin(0.5, 1).setFlipX(!!s.flipped).setScale(scale).setDepth(center.y + 7);
        addCast(img);
        this.terrain.push(img);
        this.placed.push({
          image: img,
          box: { minGx: s.at.gx, maxGx: s.at.gx + s.w, minGy: s.at.gy, maxGy: s.at.gy + s.h, tieY: center.y + 7 },
        });
        if (s.kind === 'lantern-post') {
          const phase = (s.at.gx * 1.7 + s.at.gy * 2.3) % (Math.PI * 2);
          const halo = this.scene.add.image(Math.round(cx - (s.flipped ? -5 : 5) * scale), Math.round(cy - 44 * scale), RADIAL_GLOW_KEY)
            .setTint(0xffc864).setScale(2.1 * scale).setAlpha(0.2)
            .setBlendMode(Phaser.BlendModes.ADD).setDepth(4600);
          const pool = this.scene.add.image(cx, cy + 2, RADIAL_GLOW_KEY)
            .setTint(0xffb84d).setScale(1.85 * scale, 0.85 * scale).setAlpha(0.1)
            .setBlendMode(Phaser.BlendModes.ADD).setDepth(-88);
          this.lanternGlows.push({ obj: halo, baseAlpha: 0.48, phase });
          this.lanternGlows.push({ obj: pool, baseAlpha: 0.28, phase: phase + 0.5 });
          this.terrain.push(halo, pool);
        }
      } else if (s.kind === 'oak') {
        shadows.push({ kind: 'ellipse', x: cx, y: cy + 1, width: 38, height: 15, color: bio.shadowColor, alpha: bio.contactAlpha });
        const img = this.scene.add.image(cx, cy + 15, 'map-prop-oak')
          .setOrigin(0.5, 1).setFlipX(!!s.flipped).setDepth(center.y);
        addCast(img);
        this.terrain.push(img);
        this.placed.push({
          image: img,
          box: { minGx: s.at.gx, maxGx: s.at.gx + 1, minGy: s.at.gy, maxGy: s.at.gy + 1, tieY: center.y },
        });
      } else if (s.kind === 'scenery' && s.art === 'pine') {
        shadows.push({ kind: 'ellipse', x: cx, y: cy + 1, width: 38, height: 15, color: bio.shadowColor, alpha: bio.contactAlpha });
        const img = this.scene.add.image(cx, cy + 7, 'map-prop-pine')
          .setOrigin(0.5, 1).setFlipX(!!s.flipped).setDepth(center.y);
        addCast(img);
        this.terrain.push(img);
        this.placed.push({
          image: img,
          box: { minGx: s.at.gx, maxGx: s.at.gx + 1, minGy: s.at.gy, maxGy: s.at.gy + 1, tieY: center.y },
        });
      }
    }

    const baked = bakeGround(this.scene, [...tiles, ...shadows], -100, magnifiedFilters);
    this.castShadowChunks = bakeGround(this.scene, castSilhouettes, -92, magnifiedFilters);
    this.terrain.push(...baked, ...this.castShadowChunks);
  }

  setDayNight(nightIntensity: number, castShadowFade: number, nowMs: number): void {
    for (const chunk of this.castShadowChunks) {
      if (chunk.active && Math.abs(chunk.alpha - castShadowFade) > 0.005) {
        chunk.setAlpha(castShadowFade);
      }
    }
    const t = nowMs * 0.001;
    const boost = 0.22 + nightIntensity * 1.1;
    for (const glow of this.lanternGlows) {
      const pulse = 0.86 + 0.14 * Math.sin(t * 3.1 + glow.phase) + 0.06 * Math.sin(t * 7.3 + glow.phase * 1.7);
      glow.obj.setAlpha(Math.min(1, glow.baseAlpha * boost * pulse));
    }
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
    this.castShadowChunks = [];
    this.lanternGlows = [];
  }
}
