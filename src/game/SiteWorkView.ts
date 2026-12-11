// Draws rented workers at the time-based town sites (Steppe Town, Frostveil Town): farmers
// planting, tending and harvesting along a furrow or chopping a frostwood tree, fishermen
// casting and reeling at the shore, miners swinging at the quarry rocks. Each carries a load of
// three to the town's storage house and hands it in at the door. Poses come from `sitePose` on
// real time, so a stored load appears exactly when the save credits it.
import Phaser from 'phaser';
import farmerKit from '../../assets/characters/farmer/farmer-animation.json';
import fishermanKit from '../../assets/characters/fisherman/fisherman-animation.json';
import { frameAt, type ClipDef, type Direction } from '../sim/clips';
import { project, type IsoProjection } from '../sim/iso';
import { CRYSTAL_COLORS, MINER_ANIM, type MinerAction } from '../sim/mining';
import type { OverworldMap } from '../sim/overworld';
import { beforeStorageFront, siteCrew, sitePose, STORAGE_HOUSES, UNLOAD_MS, type SitePose } from '../sim/siteWork';
import { CARRY_LIMIT, SITE_BY_ID, siteItem, type RentedWorker, type WorkMaterial } from '../sim/workers';
import {
  CRYSTAL_FRAGMENT_URLS, crystalIconKey, MINER_SHEETS, minerSheetKey, PICKAXE,
} from './assets';
import { sound } from './audio';

const ROWS: Record<Direction, number> = { se: 0, sw: 1, nw: 2, ne: 3 };
const FARMER_CLIPS = farmerKit.clips as Record<string, ClipDef>;
const FISHER_CLIPS = fishermanKit.clips as Record<string, ClipDef>;
const POP_MS = 1300;

interface WorkerSprite {
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Sprite;
  tool?: Phaser.GameObjects.Sprite;
  line?: Phaser.GameObjects.Graphics;
  hook?: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  /** Carried-load bubble: the last item picked up and `n / 3`. */
  pack: Phaser.GameObjects.Container;
  packIcon: Phaser.GameObjects.Image;
  packText: Phaser.GameObjects.Text;
  /** Hand-in progress at the storage door. */
  bar: Phaser.GameObjects.Graphics;
  /** Identity of the current assignment; a reassignment rebuilds the counters. */
  key: string;
  gathered: number;
  delivered: number;
  action: string;
}

const itemKey = (m: WorkMaterial) => (m === 'cyanCrystal' ? crystalIconKey('cyan') : m === 'purpleCrystal' ? crystalIconKey('purple') : `item-${m}`);

export class SiteWorkView {
  private sprites = new Map<string, WorkerSprite>();
  private pops: { img: Phaser.GameObjects.Image | Phaser.GameObjects.Text; t0: number; y0: number }[] = [];

  /** Miner sheets, the pickaxe and crystal icons (the crypt scene may not have loaded them yet). */
  static preload(scene: Phaser.Scene): void {
    const load = scene.load;
    const has = (k: string) => scene.textures.exists(k);
    if (!has(PICKAXE.textureKey)) load.image(PICKAXE.textureKey, PICKAXE.url);
    for (const [action, url] of Object.entries(MINER_SHEETS)) {
      const k = minerSheetKey(action as MinerAction);
      if (!has(k)) load.spritesheet(k, url, { frameWidth: 48, frameHeight: 48 });
    }
    for (const c of CRYSTAL_COLORS) if (!has(crystalIconKey(c))) load.image(crystalIconKey(c), CRYSTAL_FRAGMENT_URLS[c]);
  }

  constructor(private readonly scene: Phaser.Scene) {}

  sync(map: OverworldMap, proj: IsoProjection, workers: readonly RentedWorker[], nowMs: number): void {
    const crew = siteCrew(workers, map.id, nowMs);
    const live = new Set(crew.map((c) => c.worker.id));
    for (const [id, s] of this.sprites) {
      if (!live.has(id)) { s.root.destroy(); this.sprites.delete(id); }
    }
    for (const { worker, slot } of crew) {
      const pose = sitePose(worker, map, slot, nowMs);
      if (!pose) continue;
      this.drawWorker(worker, pose, proj, map.id);
    }
    this.updatePops();
  }

  private drawWorker(w: RentedWorker, pose: SitePose, proj: IsoProjection, mapId: string): void {
    const key = `${w.siteId}:${w.siteSinceMs}`;
    let s = this.sprites.get(w.id);
    if (s && s.key !== key) { s.root.destroy(); this.sprites.delete(w.id); s = undefined; }
    if (!s) s = this.create(w, pose, key);
    const g = project(proj, pose.pos);
    // Buildings sort by their front corner, so a worker at the storage house door would fall
    // behind it; lift them over the house while they stand at its front faces.
    const house = STORAGE_HOUSES[mapId];
    const front = house && beforeStorageFront(mapId, pose.pos)
      ? project(proj, { gx: house.at.gx + house.w, gy: house.at.gy + house.h }).y + 2
      : -Infinity;
    s.root.setPosition(Math.round(g.x), Math.round(g.y)).setDepth(Math.max(g.y + 1, front));

    if (pose.actor === 'farmer') {
      const clip = FARMER_CLIPS[pose.action];
      s.body.setTexture(`farmer-${pose.action}`, ROWS[pose.facing] * clip.framesPerDirection + frameAt(clip, pose.actionMs));
    } else if (pose.actor === 'fisherman') {
      const clip = FISHER_CLIPS[pose.action];
      const index = frameAt(clip, pose.actionMs);
      s.body.setTexture(`fisherman-${pose.action}`, ROWS[pose.facing] * clip.framesPerDirection + index);
      this.drawLine(s, w, pose, index, g, proj);
    } else {
      this.drawMiner(s, pose);
    }

    // Sounds on the beats that read best: a cast, a bite, a harvest swing, a pick strike.
    if (s.action !== pose.action) {
      if (pose.action === 'cast') sound.play('worker_fisher_cast');
      else if (pose.action === 'caught') sound.play('worker_fisher_bite');
      else if (pose.action === 'reel') sound.play('worker_fisher_reel');
      else if (pose.action === 'plant') sound.play('worker_farmer_plant');
      else if (pose.action === 'chop') sound.play(SITE_BY_ID[w.siteId!].kind === 'crop' ? 'worker_farmer_harvest' : 'worker_farmer_chop');
      s.action = pose.action;
    }
    const site = SITE_BY_ID[w.siteId!];
    // A finished item pops above the worker on its way into the pack (the basket for a catch).
    if (pose.gathered > s.gathered) {
      this.pop(itemKey(siteItem(site, pose.gathered - 1)), g.x, g.y - (pose.actor === 'fisherman' ? 40 : 44));
      sound.play('worker_item-collect');
    }
    // A stored load: its items rise into the storage house door with a `+N stored` tag.
    if (pose.delivered > s.delivered && pose.door) {
      const d = project(proj, pose.door);
      const n = pose.delivered - s.delivered;
      for (let i = 0; i < Math.min(n, 3); i++) {
        this.pop(itemKey(siteItem(site, pose.delivered - n + i)), d.x - 14 + i * 14, d.y - 26, i * 120);
      }
      this.popText(`+${n} stored`, d.x, d.y - 46);
      sound.play('worker_farmer_plant');
    }
    s.gathered = pose.gathered;
    s.delivered = pose.delivered;

    // The load bubble while carrying, and the hand-in bar at the door.
    if (pose.carrying > 0) {
      s.packIcon.setTexture(itemKey(siteItem(site, pose.gathered - 1))).setDisplaySize(14, 14);
      s.packText.setText(`${pose.carrying}/${CARRY_LIMIT}`);
      s.pack.setVisible(true);
    } else {
      s.pack.setVisible(false);
    }
    s.bar.clear();
    if (pose.phase === 'unloading') {
      const k = Math.min(1, pose.actionMs / UNLOAD_MS);
      s.bar.fillStyle(0x07080c, 0.85).fillRect(-13, 3, 26, 5);
      s.bar.fillStyle(0xffc56a, 1).fillRect(-12, 4, Math.round(24 * k), 3);
    }
  }

  private create(w: RentedWorker, pose: SitePose, key: string): WorkerSprite {
    const parts: Phaser.GameObjects.GameObject[] = [];
    const shadow = this.scene.add.ellipse(0, -1, 18, 7, 0x090912, 0.4);
    parts.push(shadow);
    let body: Phaser.GameObjects.Sprite;
    let tool: Phaser.GameObjects.Sprite | undefined;
    let line: Phaser.GameObjects.Graphics | undefined;
    let hook: Phaser.GameObjects.Image | undefined;
    let nameY = -50;
    if (pose.actor === 'farmer') {
      body = this.scene.add.sprite(0, 0, 'farmer-idle', 0).setOrigin(0.5, farmerKit.groundAnchor.y / 48);
      parts.push(body);
    } else if (pose.actor === 'fisherman') {
      body = this.scene.add.sprite(0, 0, 'fisherman-idle', 0)
        .setOrigin(fishermanKit.groundAnchor.x / 80, fishermanKit.groundAnchor.y / 64);
      line = this.scene.add.graphics();
      hook = this.scene.add.image(0, 0, 'fishing-hook').setVisible(false);
      parts.push(body, line, hook);
      nameY = -54;
    } else {
      // The miner kit is drawn small in the crypt at 2×; in town it matches the other workers' scale.
      const { x: ax, y: ay } = MINER_ANIM.groundAnchor;
      body = this.scene.add.sprite(0, 0, minerSheetKey('idle'), 0).setOrigin(ax / 48, ay / 48);
      tool = this.scene.add.sprite(0, 0, PICKAXE.textureKey);
      parts.push(body, tool);
    }
    const name = this.scene.add.text(0, nameY, w.name, {
      fontFamily: 'monospace', fontSize: '9px', color: '#ffe7b8', stroke: '#14100c', strokeThickness: 3,
    }).setOrigin(0.5, 1).setResolution(2);
    const bubble = this.scene.add.graphics();
    bubble.fillStyle(0x14100c, 0.82).fillRoundedRect(-17, -9, 34, 16, 4).lineStyle(1, 0xffd78f, 0.7).strokeRoundedRect(-17, -9, 34, 16, 4);
    const packIcon = this.scene.add.image(-8, -1, 'fishing-hook');
    const packText = this.scene.add.text(9, -1, '', {
      fontFamily: 'monospace', fontSize: '9px', color: '#ffe7b8',
    }).setOrigin(0.5, 0.5).setResolution(2);
    const pack = this.scene.add.container(0, nameY - 20, [bubble, packIcon, packText]).setVisible(false);
    const bar = this.scene.add.graphics();
    parts.push(name, pack, bar);
    const root = this.scene.add.container(0, 0, parts);
    const s: WorkerSprite = {
      root, body, tool, line, hook, name, pack, packIcon, packText, bar, key,
      gathered: pose.gathered, delivered: pose.delivered, action: pose.action,
    };
    this.sprites.set(w.id, s);
    return s;
  }

  private drawMiner(s: WorkerSprite, pose: SitePose): void {
    const action = (pose.action === 'mine' || pose.action === 'walk' ? pose.action : 'idle') as MinerAction;
    const clip = MINER_ANIM.clips[action];
    const index = frameAt(clip, pose.actionMs);
    s.body.setTexture(minerSheetKey(action), ROWS[pose.facing] * clip.framesPerDirection + index);
    // Attached pickaxe: rotate about the cuff pivot, flipping first when the frame says so.
    const grip = PICKAXE.frames[pose.facing][action][index];
    const { width: tw, height: th, cuffPivot } = PICKAXE;
    const { x: ax, y: ay } = MINER_ANIM.groundAnchor;
    const px = grip.flipX ? tw - cuffPivot.x : cuffPivot.x;
    s.tool?.setVisible(grip.visible).setFlipX(grip.flipX).setOrigin(px / tw, cuffPivot.y / th)
      .setPosition(grip.x - ax, grip.y - ay).setAngle(grip.angleDegrees);
  }

  /** Fishing line from the rod tip to the hook (or the catch) in the water, reeled to the basket. */
  private drawLine(s: WorkerSprite, w: RentedWorker, pose: SitePose, index: number, g: { x: number; y: number }, proj: IsoProjection): void {
    const { line, hook } = s;
    if (!line || !hook) return;
    line.clear();
    hook.setVisible(false);
    const action = pose.action;
    const tip = (fishermanKit.line.rodTip as Record<string, Record<string, { x: number; y: number }[]>>)[pose.facing]?.[action]?.[index];
    if (!tip || !(action === 'cast' || action === 'fish' || action === 'caught' || action === 'reel')) return;
    const anchor = fishermanKit.groundAnchor;
    const tx = tip.x - anchor.x;
    const ty = tip.y - anchor.y;
    const water = project(proj, { gx: pose.spot.target.gx + 0.5, gy: pose.spot.target.gy + 0.5 });
    const wx = water.x - g.x;
    const wy = water.y - g.y;
    const bm = fishermanKit.line.basketMouth[pose.facing as keyof typeof fishermanKit.line.basketMouth];
    const bx = bm.x - anchor.x;
    const by = bm.y - anchor.y;
    const catchKey = itemKey(siteItem(SITE_BY_ID[w.siteId!], pose.gathered));
    let ex: number | null = null;
    let ey: number | null = null;
    if (action === 'cast') {
      const p = fishermanKit.line.castHookProgress[index];
      if (p !== null) { ex = tx + (wx - tx) * p; ey = ty + (wy - ty) * p; }
    } else if (action === 'fish') {
      ex = wx; ey = wy + (fishermanKit.line.waitBobOffsetY[index] ?? 0);
    } else if (action === 'caught') {
      const c = fishermanKit.line.caught;
      const wig = c.wiggle[Math.floor(pose.actionMs / c.frameMs) % c.wiggle.length];
      ex = wx + wig.x; ey = wy + wig.y;
      hook.setTexture(catchKey).setDisplaySize(18, 18).setAngle(wig.angleDegrees);
    } else {
      const p = fishermanKit.line.reel.waterToBasketProgress[index] ?? 1;
      ex = wx + (bx - wx) * p; ey = wy + (by - wy) * p;
      if (index < fishermanKit.line.reel.stowIndex) hook.setTexture(catchKey).setDisplaySize(18, 18).setAngle(0);
      else ex = null;
    }
    if (ex === null || ey === null) return;
    line.lineStyle(1, 0xd8e4f0, 0.85).lineBetween(tx, ty, ex, ey);
    if (action === 'cast' || action === 'fish') hook.setTexture('fishing-hook').setDisplaySize(8, 8).setAngle(0);
    hook.setPosition(Math.round(ex), Math.round(ey)).setVisible(true);
  }

  private pop(texture: string, x: number, y: number, delayMs = 0): void {
    if (!this.scene.textures.exists(texture)) return;
    const img = this.scene.add.image(Math.round(x), Math.round(y), texture).setDisplaySize(20, 20).setDepth(1e6);
    if (delayMs > 0) img.setAlpha(0);
    this.pops.push({ img, t0: this.scene.time.now + delayMs, y0: Math.round(y) });
  }

  private popText(text: string, x: number, y: number): void {
    const img = this.scene.add.text(Math.round(x), Math.round(y), text, {
      fontFamily: 'monospace', fontSize: '10px', color: '#ffd78f', stroke: '#14100c', strokeThickness: 3,
    }).setOrigin(0.5, 1).setResolution(2).setDepth(1e6);
    this.pops.push({ img, t0: this.scene.time.now, y0: Math.round(y) });
  }

  private updatePops(): void {
    const now = this.scene.time.now;
    this.pops = this.pops.filter((p) => {
      const k = (now - p.t0) / POP_MS;
      if (k < 0) return true;
      if (k >= 1) { p.img.destroy(); return false; }
      p.img.setY(Math.round(p.y0 - 22 * Math.min(1, k * 1.6))).setAlpha(k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35);
      return true;
    });
  }

  clear(): void {
    for (const s of this.sprites.values()) s.root.destroy();
    this.sprites.clear();
    for (const p of this.pops) p.img.destroy();
    this.pops = [];
  }
}
