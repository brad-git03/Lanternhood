import Phaser from 'phaser';
import { frameAt, type Direction } from '../sim/clips';
import { project, type IsoProjection } from '../sim/iso';
import {
  crystalState, MINER_ANIM, MINING_RULES, minerClipTime, type CrystalNode, type MiningRun, type Worker,
} from '../sim/mining';
import { ACTOR_SCALE } from './ActorView';
import { sound } from './audio';
import {
  CRYSTAL_META, crystalIconKey, crystalSheetKey, LOOT_BEACONS, lootBeaconKey, minerSheetKey, PICKAXE,
} from './assets';

const DIR_ROW: Record<Direction, number> = { se: 0, sw: 1, nw: 2, ne: 3 };
const FLOOR_WAIT_MS = 1500;
const PICKUP_FLIGHT_MS = 450;
const SPARK_MS = 160;
const HP_BAR_W = 24;

interface Pickup {
  img: Phaser.GameObjects.Image;
  beacon: Phaser.GameObjects.Sprite | null;
  t0: number;
  from: { x: number; y: number };
  workerId: string;
}
interface Spark { g: Phaser.GameObjects.Graphics; t0: number }

/** Ground point in world pixels for a grid position. */
const ground = (proj: IsoProjection, gx: number, gy: number) => project(proj, { gx, gy });

/**
 * Renders a mining run from simulation state: crystal nodes (shimmer within the HP state's
 * row), the miner with its attached pickaxe, pickup icons and impact sparks. Each mining
 * event is consumed once, however many fixed steps ran in one update.
 */
export class MiningView {
  private crystals = new Map<string, { sprite: Phaser.GameObjects.Sprite; bar: Phaser.GameObjects.Graphics }>();
  private miners = new Map<string, {
    container: Phaser.GameObjects.Container; body: Phaser.GameObjects.Sprite;
    tool: Phaser.GameObjects.Sprite; bar: Phaser.GameObjects.Graphics;
  }>();
  private pickups: Pickup[] = [];
  private sparks: Spark[] = [];
  private consumed = 0;
  /** Last strike-tip world positions, for impact sparks. */
  private tips = new Map<string, { x: number; y: number }>();

  constructor(private readonly scene: Phaser.Scene, private readonly run: MiningRun) {}

  sync(): void {
    const run = this.run;
    const proj = run.room.projection;
    this.syncCrystals(proj);
    for (const w of run.workers) this.syncMiner(w, proj);
    this.consumeEvents(proj);
    this.updateEffects(proj);
  }

  private syncCrystals(proj: IsoProjection): void {
    const run = this.run;
    const live = new Set(run.nodes.map((n) => n.id));
    for (const [id, v] of this.crystals) {
      if (!live.has(id)) { v.sprite.destroy(); v.bar.destroy(); this.crystals.delete(id); }
    }
    const workedIds = new Set(run.workers.flatMap((w) => (w.action === 'mine' && w.goal?.kind === 'node' ? [w.goal.nodeId] : [])));
    for (const node of run.nodes) {
      let v = this.crystals.get(node.id);
      const p = ground(proj, node.cell.gx + 0.5, node.cell.gy + 0.5);
      if (!v) {
        const { x: ax, y: ay } = CRYSTAL_META.groundAnchor;
        const sprite = this.scene.add.sprite(Math.round(p.x), Math.round(p.y), crystalSheetKey(node.color), 0)
          .setOrigin(ax / 48, ay / 48).setScale(ACTOR_SCALE).setDepth(p.y);
        const bar = this.scene.add.graphics().setDepth(p.y + 0.5);
        v = { sprite, bar };
        this.crystals.set(node.id, v);
      }
      v.sprite.setFrame(this.crystalFrame(node));
      v.bar.clear();
      if (workedIds.has(node.id) || node.hp < node.maxHp) {
        const x = Math.round(p.x) - HP_BAR_W / 2;
        const y = Math.round(p.y) - 84;
        v.bar.fillStyle(0x07080c, 0.85).fillRect(x - 1, y - 1, HP_BAR_W + 2, 5);
        v.bar.fillStyle(node.color === 'cyan' ? 0x58d8f0 : 0xb07cff, 1)
          .fillRect(x, y, Math.round((HP_BAR_W * node.hp) / node.maxHp), 3);
      }
    }
  }

  /** Simulation picks the HP row; the view loops the shimmer within it on mining time. */
  private crystalFrame(node: CrystalNode): number {
    const row = CRYSTAL_META.rows.indexOf(crystalState(node));
    const durations = CRYSTAL_META.durationMs;
    const len = durations.reduce((a, b) => a + b, 0);
    // Offset each node so neighbours don't shimmer in lockstep.
    const offset = (Number(node.id.replace(/\D/g, '')) * 337) % len;
    let t = (this.run.timeMs + offset) % len;
    let col = 0;
    for (; col < durations.length - 1; col++) {
      if (t < durations[col]) break;
      t -= durations[col];
    }
    return row * CRYSTAL_META.framesPerState + col;
  }

  private syncMiner(w: Worker, proj: IsoProjection): void {
    let v = this.miners.get(w.id);
    if (!v) {
      const { x: ax, y: ay } = MINER_ANIM.groundAnchor;
      const shadow = this.scene.add.ellipse(0, 0, 12 * ACTOR_SCALE, 5 * ACTOR_SCALE, 0x000000, 0.35);
      const body = this.scene.add.sprite(0, 0, minerSheetKey('idle'), 0).setOrigin(ax / 48, ay / 48).setScale(ACTOR_SCALE);
      const tool = this.scene.add.sprite(0, 0, PICKAXE.textureKey).setScale(ACTOR_SCALE);
      const bar = this.scene.add.graphics();
      const container = this.scene.add.container(0, 0, [shadow, body, tool, bar]);
      v = { container, body, tool, bar };
      this.miners.set(w.id, v);
    }
    const p = ground(proj, w.pos.gx, w.pos.gy);
    v.container.setPosition(Math.round(p.x), Math.round(p.y)).setDepth(p.y);

    const { action, ms } = minerClipTime(w, this.run.timeMs);
    const clip = MINER_ANIM.clips[action];
    const index = frameAt(clip, ms);
    v.body.setTexture(minerSheetKey(action), DIR_ROW[w.facing] * clip.framesPerDirection + index);

    // Attached pickaxe: rotate about the cuff pivot, flipping first when the frame says so.
    const grip = PICKAXE.frames[w.facing][action][index];
    const { width: tw, height: th, cuffPivot, strikeTip } = PICKAXE;
    const { x: ax, y: ay } = MINER_ANIM.groundAnchor;
    const px = grip.flipX ? tw - cuffPivot.x : cuffPivot.x;
    const gx = (grip.x - ax) * ACTOR_SCALE;
    const gy = (grip.y - ay) * ACTOR_SCALE;
    v.tool.setVisible(grip.visible).setFlipX(grip.flipX).setOrigin(px / tw, cuffPivot.y / th)
      .setPosition(gx, gy).setAngle(grip.angleDegrees);
    // Transformed strike tip (local to the container), for impact effects.
    const tipX = (grip.flipX ? tw - strikeTip.x : strikeTip.x) - px;
    const tipY = strikeTip.y - cuffPivot.y;
    const a = Phaser.Math.DegToRad(grip.angleDegrees);
    const lx = gx + (tipX * Math.cos(a) - tipY * Math.sin(a)) * ACTOR_SCALE;
    const ly = gy + (tipX * Math.sin(a) + tipY * Math.cos(a)) * ACTOR_SCALE;
    this.tips.set(w.id, { x: Math.round(p.x + lx), y: Math.round(p.y + ly) });

    // Unload progress above the miner.
    v.bar.clear();
    if (w.task === 'unloading') {
      const frac = Math.min(1, w.unloadMs / MINING_RULES.unloadMs);
      const y = (4 - ay) * ACTOR_SCALE - 8;
      v.bar.fillStyle(0x07080c, 0.85).fillRect(-14, y - 1, 28, 5);
      v.bar.fillStyle(0xd7a459, 1).fillRect(-13, y, Math.round(26 * frac), 3);
    }
  }

  private consumeEvents(proj: IsoProjection): void {
    const { events } = this.run;
    for (; this.consumed < events.length; this.consumed++) {
      const e = events[this.consumed];
      playMiningCue(e.type);
      if (e.type === 'node-destroyed') {
        const from = ground(proj, e.cell.gx + 0.5, e.cell.gy + 0.5);
        const itemY = from.y + (LOOT_BEACONS.itemAnchor.y - LOOT_BEACONS.groundAnchor.y);
        const bKey = lootBeaconKey(e.color === 'purple' ? 'uncommon' : 'common');
        const beacon = this.scene.textures.exists(bKey)
          ? this.scene.add.sprite(Math.round(from.x), Math.round(from.y), bKey, 0)
            .setOrigin(
              LOOT_BEACONS.groundAnchor.x / LOOT_BEACONS.frameWidth,
              LOOT_BEACONS.groundAnchor.y / LOOT_BEACONS.frameHeight,
            )
            .setDepth(89_999)
          : null;
        const img = this.scene.add.image(Math.round(from.x), Math.round(itemY), crystalIconKey(e.color))
          .setOrigin(0.5, 0.5).setDepth(90_000);
        this.pickups.push({ img, beacon, t0: e.t, from: { x: from.x, y: itemY }, workerId: e.workerId });
      } else if (e.type === 'mine-hit') {
        const tip = this.tips.get(e.workerId);
        if (!tip) continue;
        const g = this.scene.add.graphics({ x: tip.x, y: tip.y }).setDepth(90_000);
        g.fillStyle(0xfff1c4, 1);
        for (const [dx, dy] of [[-4, -2], [3, -4], [5, 1], [-2, 4], [0, -6]]) g.fillRect(dx, dy, 2, 2);
        this.sparks.push({ g, t0: e.t });
      }
    }
  }

  /** Pickup flight and sparks run on mining time, so pause and step hold them too. */
  private updateEffects(proj: IsoProjection): void {
    const now = this.run.timeMs;
    const frozen = this.run.finished;
    this.pickups = this.pickups.filter((pk) => {
      const age = now - pk.t0;
      // At expiry the crystal is already counted, so a drop/flight in progress just ends.
      if (frozen) {
        pk.beacon?.destroy();
        pk.img.destroy();
        return false;
      }
      if (age < FLOOR_WAIT_MS) {
        if (pk.beacon) {
          pk.beacon.setFrame(Math.floor(age / LOOT_BEACONS.frameMs) % LOOT_BEACONS.frameCount);
        }
        return true;
      }
      if (pk.beacon) {
        pk.beacon.destroy();
        pk.beacon = null;
      }
      const k = Math.min(1, (age - FLOOR_WAIT_MS) / PICKUP_FLIGHT_MS);
      if (k >= 1) { pk.img.destroy(); sound.play('worker_miner_pickup'); return false; }
      const w = this.run.workers.find((x) => x.id === pk.workerId);
      const to = w ? ground(proj, w.pos.gx, w.pos.gy) : pk.from;
      const toY = to.y - 40;
      const x = pk.from.x + (to.x - pk.from.x) * k;
      const y = pk.from.y + (toY - pk.from.y) * k - Math.sin(Math.PI * k) * 28;
      pk.img.setPosition(Math.round(x), Math.round(y)).setScale(1 - 0.35 * k);
      return true;
    });
    this.sparks = this.sparks.filter((s) => {
      const k = (now - s.t0) / SPARK_MS;
      if (k >= 1) { s.g.destroy(); return false; }
      s.g.setAlpha(1 - k);
      return true;
    });
  }

  /** World ground point of a worker (for the HTML bubble). */
  workerWorldPos(id: string): { x: number; y: number } | null {
    const w = this.run.workers.find((x) => x.id === id);
    return w ? ground(this.run.room.projection, w.pos.gx, w.pos.gy) : null;
  }

  destroy(): void {
    for (const v of this.crystals.values()) { v.sprite.destroy(); v.bar.destroy(); }
    for (const v of this.miners.values()) v.container.destroy();
    for (const p of this.pickups) { p.beacon?.destroy(); p.img.destroy(); }
    for (const s of this.sparks) s.g.destroy();
    this.crystals.clear();
    this.miners.clear();
  }
}

/** DUNGEON_MINING.md moments → sound cues (section 5 of SOUND_EFFECTS.md). */
const MINING_CUES: Record<string, string> = {
  deploy: 'worker_miner_deploy',
  'mine-hit': 'worker_miner_pick-hit',
  'node-destroyed': 'worker_miner_crystal-break',
  'unload-start': 'worker_miner_unload',
  'unload-complete': 'worker_miner_unload-done',
  respawn: 'worker_crystal-respawn',
  expired: 'worker_mining-complete',
};

function playMiningCue(type: string): void {
  const cue = MINING_CUES[type];
  if (cue) sound.play(cue);
}
