// Renders the interactive Raid Mining Site world elements on top of OverworldScene:
// - The central 2.5 × 2.5 isometric Storage Cart (empty -> low -> mid -> full, clickable -> modal)
// - The 12 multi-stage shimmering crystal clusters (full -> chipped -> root -> respawning)
// - Deployed Miners swinging pickaxes, carrying 3-crystal loads, and showing a deposit progress bar.
import Phaser from 'phaser';
import cartSheetUrl from '../../assets/maps/mining-site/storage-cart/storage-cart-sheet.png';
import cartManifest from '../../assets/maps/mining-site/storage-cart/storage-cart.json';
import cyanShimmerUrl from '../../assets/maps/mining-site/crystals/cyan-crystal-shimmer.png';
import purpleShimmerUrl from '../../assets/maps/mining-site/crystals/purple-crystal-shimmer.png';
import crystalManifest from '../../assets/maps/mining-site/crystals/crystals.json';
import { frameAt, type Direction } from '../sim/clips';
import { project, type IsoProjection } from '../sim/iso';
import { MINER_ANIM, type MinerAction } from '../sim/mining';
import {
  computeMiningSiteVisuals,
  MINING_SITE_CART,
  type CartFillState,
  type CrystalVisualStage,
  type MiningSiteMap,
  type MiningSiteMinerPose,
} from '../sim/miningSite';
import { CARRY_LIMIT, type MiningSiteState, type RentedWorker, type WorkMaterial } from '../sim/workers';
import { crystalIconKey, minerSheetKey, PICKAXE } from './assets';
import { sound } from './audio';

const ROWS: Record<Direction, number> = { se: 0, sw: 1, nw: 2, ne: 3 };
const CART_KEY = 'mining-site-storage-cart';
const CYAN_KEY = 'mining-site-crystal-cyan';
const PURPLE_KEY = 'mining-site-crystal-purple';
const CART_STATES: readonly CartFillState[] = ['empty', 'low', 'mid', 'full'];
const STAGE_ROW: Record<Exclude<CrystalVisualStage, 'respawning'>, number> = { full: 0, chipped: 1, root: 2 };
const POP_MS = 1300;
const BAR_W = 34;

interface MinerVisual {
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Sprite;
  tool: Phaser.GameObjects.Sprite;
  name: Phaser.GameObjects.Text;
  pack: Phaser.GameObjects.Container;
  packText: Phaser.GameObjects.Text;
  bar: Phaser.GameObjects.Graphics;
  gathered: number;
  delivered: number;
}

export class MiningSiteView {
  private cartSprite: Phaser.GameObjects.Sprite | null = null;
  private cartBadge: Phaser.GameObjects.Container | null = null;
  private cartBadgeText: Phaser.GameObjects.Text | null = null;
  private crystals = new Map<string, Phaser.GameObjects.Sprite>();
  private miners = new Map<string, MinerVisual>();
  private pops: { obj: Phaser.GameObjects.Text; t0: number; y0: number }[] = [];
  private onCartClick: (() => void) | null = null;

  static preload(scene: Phaser.Scene): void {
    const load = scene.load;
    const has = (k: string) => scene.textures.exists(k);
    if (!has(CART_KEY)) {
      load.spritesheet(CART_KEY, cartSheetUrl, {
        frameWidth: cartManifest.frameSize.width,
        frameHeight: cartManifest.frameSize.height,
      });
    }
    if (!has(CYAN_KEY)) {
      load.spritesheet(CYAN_KEY, cyanShimmerUrl, {
        frameWidth: crystalManifest.frameSize.width,
        frameHeight: crystalManifest.frameSize.height,
      });
    }
    if (!has(PURPLE_KEY)) {
      load.spritesheet(PURPLE_KEY, purpleShimmerUrl, {
        frameWidth: crystalManifest.frameSize.width,
        frameHeight: crystalManifest.frameSize.height,
      });
    }
  }

  constructor(private readonly scene: Phaser.Scene) {}

  setCartClickHandler(cb: (() => void) | null): void {
    this.onCartClick = cb;
  }

  clear(): void {
    this.cartSprite?.destroy();
    this.cartSprite = null;
    this.cartBadge?.destroy();
    this.cartBadge = null;
    this.cartBadgeText = null;
    for (const c of this.crystals.values()) c.destroy();
    this.crystals.clear();
    for (const m of this.miners.values()) m.root.destroy();
    this.miners.clear();
    for (const p of this.pops) p.obj.destroy();
    this.pops = [];
  }

  sync(
    map: MiningSiteMap,
    proj: IsoProjection,
    site: MiningSiteState | null | undefined,
    workers: readonly RentedWorker[],
    pendingGoods: Record<string, Partial<Record<WorkMaterial, number>>>,
    nowMs: number,
  ): void {
    const snap = computeMiningSiteVisuals(map, site, workers, pendingGoods, nowMs);
    this.syncCart(proj, snap.cartFill, snap.storedCrystals.total, site?.status ?? 'closed');
    this.syncCrystals(map, proj, snap.crystalStages, nowMs);
    this.syncMiners(proj, snap.miners);
    this.updatePops(nowMs);
  }

  private syncCart(proj: IsoProjection, fill: CartFillState, totalStored: number, status: string): void {
    const p = project(proj, MINING_SITE_CART.center);
    const frameIdx = Math.max(0, CART_STATES.indexOf(fill));
    if (!this.cartSprite) {
      const { x: ax, y: ay } = cartManifest.groundAnchor;
      const { width: fw, height: fh } = cartManifest.frameSize;
      const sp = this.scene.add.sprite(Math.round(p.x), Math.round(p.y), CART_KEY, frameIdx)
        .setOrigin(ax / fw, ay / fh)
        .setDepth(p.y + 4)
        .setInteractive({ useHandCursor: true });
      sp.on('pointerover', () => sp.setTint(0xfff4d6));
      sp.on('pointerout', () => sp.clearTint());
      sp.on('pointerdown', (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
        if (pointer.button === 0) this.onCartClick?.();
      });
      this.cartSprite = sp;

      const bg = this.scene.add.graphics();
      bg.fillStyle(0x0c0f16, 0.86);
      bg.fillRoundedRect(-44, -10, 88, 20, 6);
      bg.lineStyle(1, 0xd8a84a, 0.85);
      bg.strokeRoundedRect(-44, -10, 88, 20, 6);
      const txt = this.scene.add.text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#f5e4b8',
      }).setOrigin(0.5);
      this.cartBadgeText = txt;
      this.cartBadge = this.scene.add.container(Math.round(p.x), Math.round(p.y) - 96, [bg, txt]).setDepth(p.y + 200);
    }
    this.cartSprite.setFrame(frameIdx);
    if (this.cartBadgeText) {
      const label = totalStored > 0 ? `Cart: ${totalStored} ★` : status === 'ready' ? 'Deploy Miners' : 'Storage Cart';
      this.cartBadgeText.setText(label);
    }
  }

  private syncCrystals(
    map: MiningSiteMap,
    proj: IsoProjection,
    stages: Map<string, CrystalVisualStage>,
    nowMs: number,
  ): void {
    const durations = crystalManifest.shimmer.durationMs;
    const loopLen = durations.reduce((a, b) => a + b, 0);
    const framesPerState = crystalManifest.shimmer.framesPerState;
    const { x: ax, y: ay } = crystalManifest.groundAnchor;
    const { width: fw, height: fh } = crystalManifest.frameSize;

    map.crystals.forEach((node, idx) => {
      let sp = this.crystals.get(node.id);
      const p = project(proj, { gx: node.cell.gx + 0.5, gy: node.cell.gy + 0.5 });
      if (!sp) {
        const tex = node.color === 'cyan' ? CYAN_KEY : PURPLE_KEY;
        sp = this.scene.add.sprite(Math.round(p.x), Math.round(p.y), tex, 0)
          .setOrigin(ax / fw, ay / fh)
          .setDepth(p.y + 1);
        this.crystals.set(node.id, sp);
      }
      const stage = stages.get(node.id) ?? 'full';
      if (stage === 'respawning') {
        sp.setVisible(false);
        return;
      }
      sp.setVisible(true);
      const row = STAGE_ROW[stage];
      let t = (nowMs + idx * 337) % loopLen;
      let col = 0;
      for (; col < durations.length - 1; col++) {
        if (t < durations[col]) break;
        t -= durations[col];
      }
      sp.setFrame(row * framesPerState + col);
    });
  }

  private syncMiners(proj: IsoProjection, poses: readonly MiningSiteMinerPose[]): void {
    const live = new Set(poses.map((m) => m.workerId));
    for (const [id, v] of this.miners) {
      if (!live.has(id)) {
        v.root.destroy();
        this.miners.delete(id);
      }
    }
    const cartFrontY = project(proj, { gx: MINING_SITE_CART.max.gx + 1, gy: MINING_SITE_CART.max.gy + 1 }).y;

    for (const pose of poses) {
      let v = this.miners.get(pose.workerId);
      if (!v) {
        v = this.createMinerVisual(pose);
        this.miners.set(pose.workerId, v);
      }
      const g = project(proj, pose.pos);
      const depth = pose.phase === 'depositing' ? Math.max(g.y + 2, cartFrontY + 8) : g.y + 2;
      v.root.setPosition(Math.round(g.x), Math.round(g.y)).setDepth(depth);

      const action: MinerAction = pose.action;
      const clip = MINER_ANIM.clips[action];
      const frame = frameAt(clip, pose.actionMs);
      v.body.setTexture(minerSheetKey(action), ROWS[pose.facing] * clip.framesPerDirection + frame);

      // Attach pickaxe using the Miner kit grip table.
      const grip = PICKAXE.frames[pose.facing][action][frame];
      const { width: tw, height: th, cuffPivot } = PICKAXE;
      const { x: ax, y: ay } = MINER_ANIM.groundAnchor;
      const px = grip.flipX ? tw - cuffPivot.x : cuffPivot.x;
      v.tool.setVisible(grip.visible).setFlipX(grip.flipX).setOrigin(px / tw, cuffPivot.y / th)
        .setPosition(grip.x - ax, grip.y - ay).setAngle(grip.angleDegrees);

      // Carry bubble
      v.pack.setVisible(pose.carrying > 0);
      if (pose.carrying > 0) v.packText.setText(`${pose.carrying}/${CARRY_LIMIT}`);

      // Deposit progress bar at the Storage Cart
      v.bar.clear();
      if (pose.phase === 'depositing') {
        const bx = -BAR_W / 2;
        const by = -46;
        v.bar.fillStyle(0x07090f, 0.9).fillRoundedRect(bx - 1, by - 1, BAR_W + 2, 7, 2);
        v.bar.fillStyle(0x58d8f0, 1).fillRect(bx, by, Math.round(BAR_W * pose.depositProgress), 5);
      }

      // Floating +3 stored popup on load delivery
      if (pose.delivered > v.delivered) {
        const delta = pose.delivered - v.delivered;
        this.spawnPop(g.x, g.y - 52, `+${delta} stored`, '#8cf0ff');
        sound.play('ui_coin');
      }
      v.gathered = pose.gathered;
      v.delivered = pose.delivered;
    }
  }

  private createMinerVisual(pose: MiningSiteMinerPose): MinerVisual {
    const { x: ax, y: ay } = MINER_ANIM.groundAnchor;
    const shadow = this.scene.add.ellipse(0, 0, 14, 6, 0x000000, 0.4);
    const body = this.scene.add.sprite(0, 0, minerSheetKey('idle'), 0).setOrigin(ax / 48, ay / 48);
    const tool = this.scene.add.sprite(0, 0, PICKAXE.textureKey);
    const name = this.scene.add.text(0, 6, pose.name, {
      fontFamily: 'monospace',
      fontSize: '9px',
      color: '#d8e4f2',
      stroke: '#07090f',
      strokeThickness: 2,
    }).setOrigin(0.5, 0);

    const packBg = this.scene.add.graphics();
    packBg.fillStyle(0x0b0e16, 0.85).fillRoundedRect(-18, -8, 36, 16, 4);
    const packIcon = this.scene.add.image(-9, 0, crystalIconKey('cyan')).setDisplaySize(11, 11);
    const packText = this.scene.add.text(6, 0, '0/3', {
      fontFamily: 'monospace',
      fontSize: '9px',
      color: '#a8f0ff',
    }).setOrigin(0.5);
    const pack = this.scene.add.container(0, -38, [packBg, packIcon, packText]).setVisible(false);

    const bar = this.scene.add.graphics();
    const root = this.scene.add.container(0, 0, [shadow, body, tool, name, pack, bar]);
    return { root, body, tool, name, pack, packText, bar, gathered: pose.gathered, delivered: pose.delivered };
  }

  private spawnPop(x: number, y: number, text: string, color: string): void {
    const obj = this.scene.add.text(Math.round(x), Math.round(y), text, {
      fontFamily: 'monospace',
      fontSize: '11px',
      fontStyle: 'bold',
      color,
      stroke: '#07090f',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(y + 400);
    this.pops.push({ obj, t0: Date.now(), y0: y });
  }

  private updatePops(nowMs: number): void {
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      const dt = nowMs - p.t0;
      if (dt >= POP_MS) {
        p.obj.destroy();
        this.pops.splice(i, 1);
        continue;
      }
      const f = dt / POP_MS;
      p.obj.setY(Math.round(p.y0 - f * 22)).setAlpha(1 - f);
    }
  }
}
