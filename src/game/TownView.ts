// Draws Lanternhold's authored layout and its working farmers. Buildings and fences use
// the Emberstead pieces (one 64 × 32 cell per fence segment, so fences read as fences,
// not buildings), cottages, stalls and wells the Lanternhold props, and water the river
// and pond features. Farmers, crops and oaks follow the work simulation each frame.
import { sound } from './audio';
import Phaser from 'phaser';
import farmerKit from '../../assets/characters/farmer/farmer-animation.json';
import farmerIdle from '../../assets/characters/farmer/farmer-idle-4dir.png';
import farmerWalk from '../../assets/characters/farmer/farmer-walk-4dir.png';
import farmerPlant from '../../assets/characters/farmer/farmer-plant-4dir.png';
import farmerChop from '../../assets/characters/farmer/farmer-chop-4dir.png';
import seedScatter from '../../assets/characters/farmer/farmer-seed-scatter.png';
import fishermanKit from '../../assets/characters/fisherman/fisherman-animation.json';
import fishermanIdle from '../../assets/characters/fisherman/fisherman-idle-4dir.png';
import fishermanWalk from '../../assets/characters/fisherman/fisherman-walk-4dir.png';
import fishermanCast from '../../assets/characters/fisherman/fisherman-cast-4dir.png';
import fishermanFish from '../../assets/characters/fisherman/fisherman-fish-4dir.png';
import fishermanCaught from '../../assets/characters/fisherman/fisherman-caught-4dir.png';
import fishermanReel from '../../assets/characters/fisherman/fisherman-reel-4dir.png';
import fishingHook from '../../assets/characters/fisherman/fishing-hook.png';
import salmon from '../../assets/ui/items/salmon.png';
import goldSalmon from '../../assets/ui/items/gold-salmon.png';
import resourceKit from '../../assets/gathering/resource-animation.json';
import oakSheet from '../../assets/gathering/oak-tree/idle-sheet.png';
import herbSheet from '../../assets/gathering/herb-crop/idle-sheet.png';
import storageIdle from '../../assets/buildings/storage-house/storage-house-idle.png';
import storageKit from '../../assets/buildings/storage-house/storage-house-animation.json';
import riverBridge from '../../assets/generated/town/river-bridge.png';
import pondUrl from '../../assets/maps/water-features/woodland-pond.png';
import riverStraight from '../../assets/generated/town/river-straight.png';
import redHerb from '../../assets/ui/items/red-herb.png';
import blueHerb from '../../assets/ui/items/blue-herb.png';
import woodLog from '../../assets/ui/items/wood-log.png';
import oakLog from '../../assets/ui/items/oak-log.png';
import { project, type DepthEntry, type IsoBox, type IsoProjection } from '../sim/iso';
import { cellCenter, type Cell } from '../sim/room';
import { riverContinuation, townWalkerGround, type TownFeature, type TownFeatureKind, type TownGround, type TownLayout, type WorkLot } from '../sim/town';
import { townCellChecks, townFootprint } from '../sim/townBuilder';
import { farmerFrame, fishermanFrame, type GoodsId, type TownWork, type WorkerRest } from '../sim/townWork';
import { createBuildingSprite } from './buildingArt';

export interface TownPreview {
  grid: boolean;
  valid: boolean;
  remove?: boolean;
  cell?: Cell;
  source?: TownFeature;
  feature?: {
    kind: TownFeatureKind;
    at: Cell;
    w: number;
    h: number;
    scale?: number;
    facing?: 0 | 1;
    flipped?: boolean;
  };
  ground?: TownGround;
  brushSize?: number;
}

export const ITEM_ICONS: Record<GoodsId, string> = { redHerb, blueHerb, woodLog, oakLog, salmon, goldSalmon };
export const ITEM_NAMES: Record<GoodsId, string> = {
  redHerb: 'Red herb', blueHerb: 'Blue herb', woodLog: 'Wood log', oakLog: 'Oak log',
  salmon: 'Salmon', goldSalmon: 'Gold salmon',
};
const ROWS: Record<string, number> = { se: 0, sw: 1, nw: 2, ne: 3 };
const HERB_ROW = Object.fromEntries((resourceKit['herb-crop'].rowOrder as string[]).map((s, i) => [s, i]));
const OAK_ROW = Object.fromEntries((resourceKit['oak-tree'].rowOrder as string[]).map((s, i) => [s, i]));


export class TownView {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private overlay: Phaser.GameObjects.GameObject[] = [];
  private placed: { image: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite; id: number; feature: TownFeature; tieY: number }[] = [];
  private town?: TownLayout;
  private proj?: IsoProjection;
  private crops = new Map<string, Phaser.GameObjects.Sprite>();
  private cropBoxes = new Map<string, IsoBox>();
  private oaks = new Map<string, Phaser.GameObjects.Sprite>();
  private oakBoxes = new Map<string, IsoBox>();
  private farmers = new Map<string, Phaser.GameObjects.Container>();
  private farmerBoxes = new Map<string, IsoBox>();
  private restViews = new Map<string, { root: Phaser.GameObjects.Container; text: Phaser.GameObjects.Text; fill: Phaser.GameObjects.Rectangle }>();
  private fishermen = new Map<string, { container: Phaser.GameObjects.Container; line: Phaser.GameObjects.Graphics; hook: Phaser.GameObjects.Image }>();
  private storage: Phaser.GameObjects.Sprite[] = [];
  private fx: { obj: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Alpha & Phaser.GameObjects.Components.Transform; t0: number; kind: 'item' | 'seed'; y0: number }[] = [];
  private lotOutline: Phaser.GameObjects.Graphics | null = null;
  private consumed = 0;
  /** Last seen action per fisherman, so each cast, bite and catch sounds once. */
  private fisherActions = new Map<string, string>();

  static preload(load: Phaser.Loader.LoaderPlugin): void {
    for (const [action, url] of Object.entries({ idle: farmerIdle, walk: farmerWalk, plant: farmerPlant, chop: farmerChop })) {
      load.spritesheet(`farmer-${action}`, url, { frameWidth: 48, frameHeight: 48 });
    }
    for (const [action, url] of Object.entries({
      idle: fishermanIdle, walk: fishermanWalk, cast: fishermanCast,
      fish: fishermanFish, caught: fishermanCaught, reel: fishermanReel,
    })) {
      load.spritesheet(`fisherman-${action}`, url, { frameWidth: 80, frameHeight: 64 });
    }
    load.image('fishing-hook', fishingHook);
    load.spritesheet('farmer-seeds', seedScatter, { frameWidth: farmerKit.seedScatter.frameSize.width, frameHeight: farmerKit.seedScatter.frameSize.height });
    load.spritesheet('town-oak', oakSheet, { frameWidth: 96, frameHeight: 96 });
    load.spritesheet('town-herb', herbSheet, { frameWidth: 24, frameHeight: 24 });
    load.spritesheet('town-storage', storageIdle, { frameWidth: 224, frameHeight: 232 });
    load.image('town-river', riverStraight);
    load.image('town-river-bridge', riverBridge);
    load.image('town-pond', pondUrl);
    for (const [id, url] of Object.entries(ITEM_ICONS)) load.image(`item-${id}`, url);
  }

  constructor(private readonly scene: Phaser.Scene) {}

  /** Draw the layout's water, buildings, fences, props and trees. */
  draw(town: TownLayout, proj: IsoProjection): void {
    this.clear();
    this.town = town;
    this.proj = proj;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => { this.objects.push(o); return o; };
    const edge = this.area(proj, 0, 0, town.size, town.size);
    const maskShape = add(this.scene.make.graphics({}, false).fillStyle(0xffffff).fillPoints(edge, true));
    const mapMask = maskShape.createGeometryMask();
    for (const f of town.features) {
      const sprite = this.createFeatureSprite(f, proj, false);
      if (!sprite) continue;
      if ((f.kind === 'river' || f.kind === 'river-bridge') && !riverContinuation(f, town.size)) {
        sprite.setMask(mapMask);
      }
      if (f.kind === 'pine' || f.kind === 'grove' || f.kind === 'cottage' || f.kind === 'stall' || f.kind === 'well') {
        const center = project(proj, { gx: f.at.gx + f.w / 2, gy: f.at.gy + f.h / 2 });
        const s = f.scale ?? 1;
        add(this.scene.add.ellipse(center.x, center.y + 1, 42 * s, 17 * s, 0x090b12, 0.25).setDepth(-90));
      }
      if (f.kind === 'storage') this.storage.push(sprite as Phaser.GameObjects.Sprite);
      add(sprite);
      if (f.id !== undefined) this.placed.push({ image: sprite, id: f.id, feature: f, tieY: sprite.depth });
    }
    this.placed.sort((a, b) => b.image.depth - a.image.depth || b.id - a.id);
    // Lot names, painted on the ground.
    for (const lot of town.lots) {
      const c = project(proj, { gx: (lot.min.gx + lot.max.gx + 1) / 2, gy: lot.min.gy - 0.2 });
      add(this.scene.add.text(Math.round(c.x), Math.round(c.y), lot.name, {
        fontFamily: 'Georgia, serif', fontSize: '15px', color: '#f1d9a8', stroke: '#08090d', strokeThickness: 3,
      }).setOrigin(0.5, 1).setDepth(50_000));
    }
    this.lotOutline = add(this.scene.add.graphics().setDepth(-80));
  }

  /** Outline the selected lot on the ground. */
  highlightLot(lot: WorkLot | undefined, proj: IsoProjection): void {
    const g = this.lotOutline;
    if (!g) return;
    g.clear();
    if (!lot) return;
    const pts = [[lot.min.gx, lot.min.gy], [lot.max.gx + 1, lot.min.gy], [lot.max.gx + 1, lot.max.gy + 1], [lot.min.gx, lot.max.gy + 1]]
      .map(([gx, gy]) => new Phaser.Math.Vector2(project(proj, { gx, gy })));
    g.fillStyle(0xe4ba71, 0.08).fillPoints(pts, true).lineStyle(2, 0xe4ba71, 0.9).strokePoints(pts, true);
  }

  /** Crops, oaks, farmers and pickups from the work simulation. */
  sync(work: TownWork, town: TownLayout, proj: IsoProjection): void {
    const now = work.timeMs;
    // Storage house lantern loop.
    const sd = storageKit.idle.durationMs;
    const sLen = sd.reduce((a, b) => a + b, 0);
    let t = now % sLen; let si = 0;
    while (si < sd.length - 1 && t >= sd[si]) { t -= sd[si]; si++; }
    for (const s of this.storage) s.setFrame(si);

    const loop = (ms: number) => {
      const d = resourceKit['oak-tree'].durationMs; const len = d.reduce((a, b) => a + b, 0);
      let tt = ms % len; let i = 0;
      while (i < d.length - 1 && tt >= d[i]) { tt -= d[i]; i++; }
      return i;
    };
    for (const lot of town.lots) {
      if (lot.kind === 'crop') {
        work.plots[lot.id].forEach((p, i) => {
          const key = `${lot.id}:${i}`;
          let s = this.crops.get(key);
          const g = project(proj, cellCenter(p.cell.gx, p.cell.gy));
          if (!s) {
            const a = resourceKit['herb-crop'].groundAnchor;
            s = this.scene.add.sprite(Math.round(g.x), Math.round(g.y + 4), 'town-herb', 0).setOrigin(a.x / 24, a.y / 24).setScale(1.5).setDepth(g.y);
            this.crops.set(key, s);
            this.cropBoxes.set(key, { minGx: p.cell.gx, maxGx: p.cell.gx + 1, minGy: p.cell.gy, maxGy: p.cell.gy + 1, tieY: g.y });
          }
          s.setVisible(p.state !== 'empty');
          if (p.state !== 'empty') s.setFrame(HERB_ROW[p.state] * 4 + loop(now + i * 170));
        });
      } else if (lot.kind === 'wood') {
        work.trees[lot.id].forEach((tr, i) => {
          const key = `${lot.id}:${i}`;
          let s = this.oaks.get(key);
          const g = project(proj, cellCenter(tr.cell.gx, tr.cell.gy));
          if (!s) {
            const a = resourceKit['oak-tree'].groundAnchor;
            s = this.scene.add.sprite(Math.round(g.x), Math.round(g.y + 6), 'town-oak', 0).setOrigin(a.x / 96, a.y / 96).setDepth(g.y + 6);
            this.oaks.set(key, s);
            this.oakBoxes.set(key, { minGx: tr.cell.gx, maxGx: tr.cell.gx + 1, minGy: tr.cell.gy, maxGy: tr.cell.gy + 1, tieY: g.y + 6 });
          }
          if (tr.state === 'regrowing') {
            // A sapling fades back in as it regrows.
            s.setFrame(OAK_ROW.full * 4).setAlpha(0.15 + 0.5 * Math.min(1, tr.stateMs / 20_000)).setScale(0.6);
          } else {
            s.setAlpha(1).setScale(1).setFrame(OAK_ROW[tr.state] * 4 + loop(now + i * 230));
          }
        });
      }
    }
    for (const f of work.farmers) {
      let c = this.farmers.get(f.id);
      if (!c) {
        const shadow = this.scene.add.ellipse(0, -1, 17, 7, 0x090912, 0.4);
        const sprite = this.scene.add.sprite(0, 0, 'farmer-idle', 0).setOrigin(0.5, farmerKit.groundAnchor.y / 48);
        c = this.scene.add.container(0, 0, [shadow, sprite]);
        this.farmers.set(f.id, c);
      }
      const { action, index } = farmerFrame(f, now);
      const frames = farmerKit.clips[action].framesPerDirection;
      (c.list[1] as Phaser.GameObjects.Sprite).setTexture(`farmer-${action}`, ROWS[f.facing] * frames + index);
      const g = project(proj, townWalkerGround(f.pos));
      c.setPosition(Math.round(g.x), Math.round(g.y)); // depth: OverworldScene.sortSceneDepths
      this.syncRest(f.id, f.rest, g, work, 48);
      this.farmerBoxes.set(f.id, {
        minGx: f.pos.gx - 0.15, maxGx: f.pos.gx + 0.15,
        minGy: f.pos.gy - 0.15, maxGy: f.pos.gy + 0.15,
        tieY: g.y + 1,
      });
    }
    for (const fm of work.fishermen) {
      const before = this.fisherActions.get(fm.id);
      if (before !== undefined && before !== fm.action) playFisherCue(before, fm.action);
      this.fisherActions.set(fm.id, fm.action);
      let entry = this.fishermen.get(fm.id);
      if (!entry) {
        const shadow = this.scene.add.ellipse(0, -1, 19, 8, 0x090912, 0.4);
        const sprite = this.scene.add.sprite(0, 0, 'fisherman-idle', 0)
          .setOrigin(fishermanKit.groundAnchor.x / 80, fishermanKit.groundAnchor.y / 64);
        const line = this.scene.add.graphics();
        const hook = this.scene.add.image(0, 0, 'fishing-hook').setVisible(false);
        const container = this.scene.add.container(0, 0, [shadow, sprite, line, hook]);
        entry = { container, line, hook };
        this.fishermen.set(fm.id, entry);
      }
      const { action, index } = fishermanFrame(fm, now);
      const frames = fishermanKit.clips[action].framesPerDirection;
      (entry.container.list[1] as Phaser.GameObjects.Sprite).setTexture(`fisherman-${action}`, ROWS[fm.facing] * frames + index);
      const g = project(proj, townWalkerGround(fm.pos));
      entry.container.setPosition(Math.round(g.x), Math.round(g.y)); // depth: OverworldScene.sortSceneDepths
      this.syncRest(fm.id, fm.rest, g, work, 61);
      // Fishing line & hook/catch from rodTip.
      const tip = (fishermanKit.line.rodTip as Record<string, Record<string, { x: number; y: number }[]>>)[fm.facing]?.[action]?.[index];
      entry.line.clear();
      entry.hook.setVisible(false);
      if (tip && (action === 'cast' || action === 'fish' || action === 'caught' || action === 'reel')) {
        const tx = tip.x - fishermanKit.groundAnchor.x;
        const ty = tip.y - fishermanKit.groundAnchor.y;
        const water = project(proj, { gx: fm.pos.gx, gy: fm.pos.gy + 2 });
        const wx = water.x - g.x;
        const wy = water.y - g.y;
        const bm = fishermanKit.line.basketMouth[fm.facing];
        const bx = bm.x - fishermanKit.groundAnchor.x;
        const by = bm.y - fishermanKit.groundAnchor.y;
        let ex: number | null = null;
        let ey: number | null = null;
        if (action === 'cast') {
          const p = fishermanKit.line.castHookProgress[index];
          if (p !== null) { ex = tx + (wx - tx) * p; ey = ty + (wy - ty) * p; }
        } else if (action === 'fish') {
          ex = wx; ey = wy + (fishermanKit.line.waitBobOffsetY[index] ?? 0);
        } else if (action === 'caught') {
          const wIdx = Math.floor(fm.actionMs / fishermanKit.line.caught.frameMs) % fishermanKit.line.caught.wiggle.length;
          const wig = fishermanKit.line.caught.wiggle[wIdx];
          ex = wx + wig.x; ey = wy + wig.y;
          entry.hook.setTexture(`item-${fm.caughtItem}`).setDisplaySize(18, 18).setAngle(wig.angleDegrees);
        } else if (action === 'reel') {
          const p = fishermanKit.line.reel.waterToBasketProgress[index] ?? 1;
          ex = wx + (bx - wx) * p; ey = wy + (by - wy) * p;
          if (index < fishermanKit.line.reel.stowIndex) {
            entry.hook.setTexture(`item-${fm.caughtItem}`).setDisplaySize(18, 18).setAngle(0);
          } else { ex = null; }
        }
        if (ex !== null && ey !== null) {
          entry.line.lineStyle(1, 0xd8e4f0, 0.85).lineBetween(tx, ty, ex, ey);
          if (action === 'cast' || action === 'fish') entry.hook.setTexture('fishing-hook').setDisplaySize(8, 8).setAngle(0);
          entry.hook.setPosition(Math.round(ex), Math.round(ey)).setVisible(true);
        }
      }
      this.farmerBoxes.set(fm.id, {
        minGx: fm.pos.gx - 0.15, maxGx: fm.pos.gx + 0.15,
        minGy: fm.pos.gy - 0.15, maxGy: fm.pos.gy + 0.15,
        tieY: g.y + 1,
      });
    }
    this.dropDepartedWorkers(work);
    this.consumeEvents(work, town, proj);
    this.updateFx(now);
  }

  skipWorkEvents(count: number): void {
    this.consumed = count;
  }

  /** Remove sprites of workers who were dismissed or whose contract ended. */
  private dropDepartedWorkers(work: TownWork): void {
    const live = new Set([...work.farmers.map((f) => f.id), ...work.fishermen.map((f) => f.id)]);
    for (const [id, c] of this.farmers) if (!live.has(id)) { c.destroy(); this.farmers.delete(id); this.farmerBoxes.delete(id); }
    for (const [id, e] of this.fishermen) if (!live.has(id)) { e.container.destroy(); this.fishermen.delete(id); this.farmerBoxes.delete(id); }
    for (const [id, r] of this.restViews) if (!live.has(id)) { r.root.destroy(); this.restViews.delete(id); }
  }

  private syncRest(id: string, rest: WorkerRest | null, point: { x: number; y: number }, work: TownWork, height: number): void {
    let view = this.restViews.get(id);
    if (!rest) {
      view?.root.setVisible(false);
      return;
    }
    if (!view) {
      const text = this.scene.add.text(0, -11, 'zZzZ', {
        fontFamily: 'monospace', fontStyle: 'bold', fontSize: '12px', color: '#ffe0a5', stroke: '#211713', strokeThickness: 3,
      }).setOrigin(0.5, 1);
      const track = this.scene.add.rectangle(0, 0, 30, 5, 0x221713).setStrokeStyle(1, 0xb38956);
      const fill = this.scene.add.rectangle(-14, 0, 28, 3, 0xffc878).setOrigin(0, 0.5);
      const root = this.scene.add.container(0, 0, [track, fill, text]).setDepth(60_001);
      view = { root, text, fill };
      this.restViews.set(id, view);
    }
    const progress = Math.max(0, Math.min(1, (work.nowMs - rest.startedAtMs) / (rest.endsAtMs - rest.startedAtMs)));
    view.root.setPosition(Math.round(point.x), Math.round(point.y - height)).setVisible(true);
    view.fill.setScale(progress, 1);
    view.text.setY(-8 - Math.round(3 * (1 + Math.sin(work.timeMs / 320))));
  }

  private consumeEvents(work: TownWork, town: TownLayout, proj: IsoProjection): void {
    for (; this.consumed < work.events.length; this.consumed++) {
      const e = work.events[this.consumed];
      if (e.type === 'rest' || e.type === 'goods') continue;
      if (e.type === 'plant') sound.play('worker_farmer_plant');
      else if (e.type === 'harvest-cut') sound.play('worker_farmer_harvest');
      else if (e.type === 'chop') {
        sound.play('worker_farmer_chop');
        if (e.stateAfter === 'logs') sound.play('worker_farmer_tree-fall', { delay: 0.15 });
      } else if (e.type === 'pickup') sound.play('worker_item-collect');
      const lot = town.lots.find((l) => l.id === e.lotId);
      if (!lot) continue;
      const spot: Cell = lot.spots[e.spot];
      const g = project(proj, cellCenter(spot.gx, spot.gy));
      if (e.type === 'pickup') {
        // The harvested item rises from the plot or stump and fades.
        const icon = this.scene.add.image(Math.round(g.x), Math.round(g.y - 10), `item-${e.item}`).setDepth(60_000);
        this.fx.push({ obj: icon, t0: e.t, kind: 'item', y0: g.y - 10 });
      } else if (e.type === 'plant') {
        const s = this.scene.add.sprite(Math.round(g.x - 14), Math.round(g.y - 14), 'farmer-seeds', 0).setOrigin(0, 0.25).setDepth(60_000);
        this.fx.push({ obj: s, t0: e.t, kind: 'seed', y0: g.y - 14 });
      }
    }
  }

  private updateFx(now: number): void {
    this.fx = this.fx.filter((f) => {
      const age = now - f.t0;
      const dur = f.kind === 'item' ? 1100 : 320;
      if (age >= dur) { f.obj.destroy(); return false; }
      const k = age / dur;
      if (f.kind === 'item') f.obj.setY(Math.round(f.y0 - 26 * k)).setAlpha(1 - Math.max(0, k - 0.6) / 0.4);
      else (f.obj as unknown as Phaser.GameObjects.Sprite).setFrame(Math.min(3, Math.floor(age / 80)));
      return true;
    });
  }

  getDepthEntries(): DepthEntry[] {
    const out: DepthEntry[] = [];
    for (const { image, feature: f, tieY } of this.placed) {
      if (f.kind === 'river' || f.kind === 'river-bridge' || f.kind === 'pond') continue;
      out.push({ obj: image, box: { minGx: f.at.gx, maxGx: f.at.gx + f.w, minGy: f.at.gy, maxGy: f.at.gy + f.h, tieY } });
    }
    for (const [k, s] of this.crops) {
      const box = this.cropBoxes.get(k);
      if (box) out.push({ obj: s, box });
    }
    for (const [k, s] of this.oaks) {
      const box = this.oakBoxes.get(k);
      if (box) out.push({ obj: s, box });
    }
    for (const [k, c] of this.farmers) {
      const box = this.farmerBoxes.get(k);
      if (box) out.push({ obj: c, box, dynamic: true });
    }
    for (const [k, entry] of this.fishermen) {
      const box = this.farmerBoxes.get(k);
      if (box) out.push({ obj: entry.container, box, dynamic: true });
    }
    return out;
  }

  /** Layout objects that never move after draw(), for view culling. */
  get staticObjects(): readonly Phaser.GameObjects.GameObject[] {
    return this.objects;
  }

  /** Pick the topmost placed feature sprite under world coordinates (x, y). */
  pickFeature(x: number, y: number): number | undefined {
    const ordered = [...this.placed].sort((a, b) => b.image.depth - a.image.depth || b.id - a.id);
    for (const { image, id } of ordered) {
      const scale = image.scaleX || 1;
      const sx = Math.floor((x - image.x) / scale + image.displayOriginX);
      const sy = Math.floor((y - image.y) / scale + image.displayOriginY);
      const texX = image.flipX ? image.width - 1 - sx : sx;
      if (texX < 0 || sy < 0 || texX >= image.width || sy >= image.height) continue;
      if ((this.scene.textures.getPixelAlpha(texX, sy, image.texture.key, image.frame.name) ?? 0) >= 128) return id;
    }
    return undefined;
  }

  /** Draw the builder grid, occupied-tile footprint highlights, and ghost sprite. */
  setPreview(preview?: TownPreview): void {
    this.clearOverlay();
    if (!preview?.grid || !this.town || !this.proj) return;
    const town = this.town;
    const proj = this.proj;
    const grid = this.scene.add.graphics().setDepth(-93);
    grid.lineStyle(1, 0xd0c9a3, 0.16);
    for (let i = 0; i <= town.size; i++) {
      const a = project(proj, { gx: i, gy: 0 });
      const b = project(proj, { gx: i, gy: town.size });
      grid.lineBetween(a.x, a.y, b.x, b.y);
      const c = project(proj, { gx: 0, gy: i });
      const d = project(proj, { gx: town.size, gy: i });
      grid.lineBetween(c.x, c.y, d.x, d.y);
    }
    this.overlay.push(grid);

    const highlight = this.scene.add.graphics().setDepth(-85);
    this.overlay.push(highlight);

    if (preview.source) {
      const s = preview.source;
      const area = this.area(proj, s.at.gx, s.at.gy, s.w, s.h);
      if (preview.remove) this.fillTile(highlight, 0xe07168, area);
      else highlight.lineStyle(2, 0x8fcaab, 0.92).strokePoints(area, true);
    }

    if (preview.feature) {
      const f = preview.feature;
      const checks = townCellChecks(town, f.at, f.w, f.h, {
        ignoreId: preview.source?.id,
        kind: f.kind,
      });
      for (const check of checks) {
        const color = check.ok ? 0x7ce39c : 0xe07168;
        this.fillTile(highlight, color, this.area(proj, check.cell.gx, check.cell.gy, 1, 1));
      }
      const ghost = this.createFeatureSprite(f, proj, true);
      if (ghost) {
        ghost.setTint(preview.valid ? 0xffffff : 0xe07168);
        this.overlay.push(ghost);
      }
    } else if (preview.ground && preview.cell) {
      const size = preview.brushSize ?? 1;
      for (const c of townFootprint(preview.cell, size, size)) {
        const ok = c.gx >= 0 && c.gy >= 0 && c.gx < town.size && c.gy < town.size;
        this.fillTile(highlight, ok ? 0xf2c279 : 0xe07168, this.area(proj, c.gx, c.gy, 1, 1));
      }
    } else if (preview.cell && preview.cell.gx >= 0 && preview.cell.gy >= 0 && preview.cell.gx < town.size && preview.cell.gy < town.size) {
      this.fillTile(highlight, preview.valid ? 0xf2c279 : 0xe07168, this.area(proj, preview.cell.gx, preview.cell.gy, 1, 1));
    }
  }

  private createFeatureSprite(
    f: TownFeature,
    proj: IsoProjection,
    ghost: boolean,
  ): Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | undefined {
    const scale = f.scale ?? 1;
    const center = project(proj, { gx: f.at.gx + f.w / 2, gy: f.at.gy + f.h / 2 });
    const depth = (y: number) => (ghost ? 65_000 : y);
    const alpha = ghost ? 0.78 : 1;
    const building = createBuildingSprite(this.scene, f.kind, Math.round(center.x), Math.round(center.y), scale, ghost);
    if (building) {
      return building.setFlipX(!!f.flipped).setAlpha(alpha).setDepth(depth(center.y + (f.w + f.h) * proj.halfH / 2));
    }

    switch (f.kind) {
      case 'river': case 'river-bridge': {
        const top = project(proj, f.at);
        return this.scene.add.image(Math.round(top.x), Math.round(top.y), f.kind === 'river' ? 'town-river' : 'town-river-bridge')
          .setOrigin(160 / 416, 0).setScale(scale).setAlpha(alpha).setDepth(ghost ? 65_000 : -96);
      }
      case 'pond':
        return this.scene.add.image(Math.round(center.x), Math.round(center.y), 'town-pond')
          .setOrigin(0.5, 0.5).setScale(scale).setAlpha(alpha).setDepth(ghost ? 65_000 : -96);
      case 'storage': {
        const a = storageKit.groundAnchor;
        return this.scene.add.sprite(Math.round(center.x), Math.round(center.y), 'town-storage', 0)
          .setOrigin(a.x / 224, a.y / 232).setScale(scale).setAlpha(alpha).setDepth(depth(center.y));
      }
      case 'wood-fence': case 'stone-fence': {
        const key = `home-${f.kind}${f.facing === 1 ? '-turn' : ''}`;
        return this.scene.add.image(Math.round(center.x), Math.round(center.y + 9), key)
          .setOrigin(0.5, 1).setScale(scale).setAlpha(alpha).setDepth(depth(center.y + 9));
      }
      case 'pine': case 'grove': case 'stall': case 'well':
        return this.scene.add.image(Math.round(center.x), Math.round(center.y + 7), `map-prop-${f.kind}`)
          .setOrigin(0.5, 1).setFlipX(!!f.flipped).setScale(scale).setAlpha(alpha).setDepth(depth(center.y + 7));
      default: return undefined;
    }
  }

  private area(proj: IsoProjection, gx: number, gy: number, w: number, h: number): Phaser.Math.Vector2[] {
    return [{ gx, gy }, { gx: gx + w, gy }, { gx: gx + w, gy: gy + h }, { gx, gy: gy + h }]
      .map((p) => new Phaser.Math.Vector2(project(proj, p)));
  }

  private fillTile(g: Phaser.GameObjects.Graphics, tint: number, area: Phaser.Math.Vector2[]): void {
    g.fillStyle(tint, 0.24).fillPoints(area, true).lineStyle(2, tint, 0.95).strokePoints(area, true);
  }

  private clearOverlay(): void {
    for (const o of this.overlay) o.destroy();
    this.overlay = [];
  }

  clear(): void {
    this.clearOverlay();
    for (const o of this.objects) o.destroy();
    for (const s of this.crops.values()) s.destroy();
    for (const s of this.oaks.values()) s.destroy();
    for (const c of this.farmers.values()) c.destroy();
    for (const f of this.fishermen.values()) {
      f.container.destroy();
      f.line.destroy();
      f.hook.destroy();
    }
    for (const view of this.restViews.values()) view.root.destroy();
    this.restViews.clear();
    for (const f of this.fx) f.obj.destroy();
    this.objects = []; this.placed = []; this.crops.clear(); this.cropBoxes.clear(); this.oaks.clear(); this.oakBoxes.clear(); this.farmers.clear(); this.farmerBoxes.clear(); this.fishermen.clear(); this.fx = []; this.storage = [];
    this.lotOutline = null;
    this.town = undefined;
    this.proj = undefined;
    this.consumed = 0;
    this.fisherActions.clear();
  }
}

/** Fisherman action changes → SOUND_EFFECTS.md fisherman cues. */
function playFisherCue(before: string, after: string): void {
  if (after === 'cast') sound.play('worker_fisher_cast');
  else if (after === 'fish') sound.play('worker_fisher_splash');
  else if (after === 'caught') sound.play('worker_fisher_bite');
  else if (after === 'reel') sound.play('worker_fisher_reel');
  else if (before === 'reel') sound.play('worker_fisher_catch');
}
