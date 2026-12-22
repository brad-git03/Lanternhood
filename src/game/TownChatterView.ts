// Draws town chatter (src/sim/townChatter.ts): pixel speech bubbles above speakers and the
// skill showcase. A showcase runs the menu's isolated skill demo (createSkillDemo) laid onto
// the town grid: a throwaway encounter with an invisible target, so it never changes HP,
// cooldowns, mana or progression. It draws no damage numbers and plays no sound.
import Phaser from 'phaser';
import type { GripTable } from '../sim/animation';
import { CASTER_KITS, PROJECTILE } from '../sim/class';
import { createSkillDemo, STEP_MS, stepEncounter, type Combatant, type Encounter, type Projectile } from '../sim/encounter';
import { facingFromGridDelta, project, type GridPoint, type IsoProjection, type ScreenPoint } from '../sim/iso';
import type { OverworldMap } from '../sim/overworld';
import { CRYPT_ROOM, type RoomDef } from '../sim/room';
import { activeBubbles, asLiveClass, CHATTER, type ChatterState, type Conversation } from '../sim/townChatter';
import { ActorView } from './ActorView';
import { casterSheetId, fireballKey, HERO_SKINS, WANDS } from './assets';
import { resolveSkillProjectile, SkillFxView } from './SkillFxView';
import { skillFxScale } from './skillFxScales';

const BUBBLE_DEPTH = 96_000;
const FILL = 0x14100c;
const BORDER = 0xffd78f;
const MAX_TEXT_WIDTH = 120;
/** Chest height of a 1× troop, for projectile aim. */
const CHEST = 22;

export interface ChatSpeaker {
  /** Screen position of the speaker's feet and the top of their head. */
  x: number;
  y: number;
  headY: number;
  /** Grid position of the walker. */
  pos: GridPoint;
  view: Phaser.GameObjects.Container;
  classId: string;
  weaponId?: string;
  /** Crimson Knight skin for the Warden. */
  crimson?: boolean;
}

interface Bubble {
  container: Phaser.GameObjects.Container;
  key: string;
  bornAt: number;
}

interface Show {
  conversation: number;
  encounter: Encounter;
  hero: Combatant;
  view: ActorView;
  fx: SkillFxView;
  play: () => void;
  started: boolean;
  bankedMs: number;
  hidden: Phaser.GameObjects.Container;
  shots: Map<number, { sprite: Phaser.GameObjects.Sprite; from: ScreenPoint; frameMs: number; frameCount: number }>;
}

/** Rotate a demo offset (laid out along +gx) onto a grid axis. */
function rotate(p: GridPoint, aim: { gx: number; gy: number }): GridPoint {
  if (aim.gx === 1) return p;
  if (aim.gx === -1) return { gx: -p.gx, gy: -p.gy };
  if (aim.gy === 1) return { gx: -p.gy, gy: p.gx };
  return { gx: p.gy, gy: -p.gx };
}

export class TownChatterView {
  private bubbles = new Map<string, Bubble>();
  private show?: Show;

  constructor(private readonly scene: Phaser.Scene) {}

  /** Remove every bubble and any running showcase (map change, raid, party change). */
  clear(): void {
    for (const b of this.bubbles.values()) b.container.destroy();
    this.bubbles.clear();
    this.endShow();
  }

  destroy(): void {
    this.clear();
  }

  sync(
    state: ChatterState, speakers: ReadonlyMap<string, ChatSpeaker>, map: OverworldMap, projection: IsoProjection,
    dt: number, visible: boolean,
  ): void {
    this.syncShow(state, speakers, map, projection, dt);
    const now = this.scene.time.now;
    const wanted = new Set<string>();
    const view = this.scene.cameras.main.worldView;
    for (const b of activeBubbles(state)) {
      const speaker = speakers.get(b.speakerId);
      if (!speaker) continue;
      const key = `${b.conversation}:${b.speakerId}:${b.kind}:${b.text}`;
      wanted.add(key);
      let bubble = this.bubbles.get(key);
      if (!bubble) {
        bubble = { container: this.makeBubble(b.text, b.kind), key, bornAt: now };
        this.bubbles.set(key, bubble);
      }
      const x = Math.round(speaker.x);
      const y = Math.round(speaker.headY - 4);
      const onScreen = view.contains(x, y) || view.contains(x, y - 30);
      const pop = Math.min(1, (now - bubble.bornAt) / 120);
      bubble.container.setPosition(x, y - Math.round((1 - pop) * 4)).setAlpha(pop)
        .setDepth(BUBBLE_DEPTH + speaker.y).setVisible(visible && onScreen);
    }
    for (const [key, b] of this.bubbles) {
      if (wanted.has(key)) continue;
      b.container.destroy();
      this.bubbles.delete(key);
    }
  }

  private makeBubble(text: string, kind: 'speech' | 'emote' | 'sparkle'): Phaser.GameObjects.Container {
    const g = this.scene.add.graphics();
    const parts: Phaser.GameObjects.GameObject[] = [g];
    let w: number;
    let h: number;
    if (kind === 'sparkle') {
      w = 22;
      h = 16;
    } else {
      const label = this.scene.add.text(0, 0, text, {
        fontFamily: 'monospace', fontSize: kind === 'emote' ? '11px' : '9px', fontStyle: kind === 'emote' ? 'bold' : 'normal',
        color: kind === 'emote' ? '#ffd78f' : '#f4ead6', align: 'center', lineSpacing: 2,
        wordWrap: { width: MAX_TEXT_WIDTH, useAdvancedWrap: true }, resolution: 2,
      }).setOrigin(0.5, 1);
      w = Math.max(kind === 'emote' ? 16 : 24, Math.ceil(label.width) + 10);
      h = Math.ceil(label.height) + 8;
      label.setPosition(0, -9 - 4 + 1);
      parts.push(label);
    }
    const left = -Math.floor(w / 2);
    const top = -8 - h;
    g.fillStyle(FILL, 0.88).fillRoundedRect(left, top, w, h, 4)
      .lineStyle(1, BORDER, 0.8).strokeRoundedRect(left + 0.5, top + 0.5, w - 1, h - 1, 4);
    // Tail pointing at the speaker.
    g.fillStyle(FILL, 0.88).fillTriangle(-3, -8, 3, -8, 0, -3);
    g.lineStyle(1, BORDER, 0.8).lineBetween(-3, -8, 0, -3).lineBetween(3, -8, 0, -3);
    if (kind === 'sparkle') {
      const cy = top + h / 2;
      g.fillStyle(0xffe9a8, 1);
      for (const [sx, sy, r] of [[-5, cy, 3], [5, cy - 2, 2], [4, cy + 3, 1]] as const) {
        g.fillRect(sx - r, sy, r * 2 + 1, 1).fillRect(sx, sy - r, 1, r * 2 + 1);
      }
    }
    return this.scene.add.container(0, 0, parts).setDepth(BUBBLE_DEPTH);
  }

  // ------------------------------------------------------------- showcase

  private syncShow(
    state: ChatterState, speakers: ReadonlyMap<string, ChatSpeaker>, map: OverworldMap, projection: IsoProjection, dt: number,
  ): void {
    const conv = state.conversations.find((c) => c.phase === 'showcase' && c.showcase);
    if (this.show && this.show.conversation !== conv?.id) this.endShow();
    if (!conv) return;
    if (!this.show) {
      // One showcase at a time keeps town calm; the other waits its turn by simply chatting.
      this.startShow(conv, speakers, map, projection);
      if (!this.show) return;
    }
    const show = this.show;
    show.bankedMs += Math.min(dt, 100);
    while (show.bankedMs >= STEP_MS) {
      show.bankedMs -= STEP_MS;
      if (!show.started && conv.phaseMs >= CHATTER.showcaseLeadMs) {
        show.started = true;
        show.play();
      }
      stepEncounter(show.encounter);
      this.drawShow(show, projection);
    }
    // Keep the performer in the walker's depth slot.
    show.view.container.setDepth(show.hidden.depth);
  }

  private startShow(conv: Conversation, speakers: ReadonlyMap<string, ChatSpeaker>, map: OverworldMap, projection: IsoProjection): void {
    const sc = conv.showcase!;
    const performerId = conv.ids[sc.performer];
    const watcherId = conv.ids[sc.performer === 0 ? 1 : 0];
    const performer = speakers.get(performerId);
    const watcher = speakers.get(watcherId);
    const classId = performer && asLiveClass(performer.classId);
    if (!performer || !watcher || !classId) return;
    const room: RoomDef = {
      ...CRYPT_ROOM, id: 'town-showcase', projection, walls: [],
      bounds: { minGx: -4, maxGx: map.size + 4, minGy: -4, maxGy: map.size + 4 },
    };
    const demo = createSkillDemo(classId, sc.skillId, room);
    const enc = demo.encounter;
    const hero = enc.actors[0];
    hero.equippedWeaponId = performer.weaponId;
    const performerPos = performer.pos;
    const watcherPos = watcher.pos;
    const origin = { ...hero.pos };
    for (const actor of enc.actors) {
      const off = rotate({ gx: actor.pos.gx - origin.gx, gy: actor.pos.gy - origin.gy }, sc.aim);
      actor.pos = { gx: performerPos.gx + off.gx, gy: performerPos.gy + off.gy };
      if (actor.team === 'hero' && actor !== hero) actor.pos = { ...watcherPos };
    }
    hero.facing = facingFromGridDelta(sc.aim.gx, sc.aim.gy, hero.facing);
    const view = this.buildView(hero, performer.crimson);
    const fx = new SkillFxView(this.scene, (id) => (id === hero.id ? view.spellOrigin : null), () => {}, 0.5,
      { showWarningTiles: false, stormCircleDepth: -89, wizardImpactScale: 1 });
    performer.view.setVisible(false);
    this.show = {
      conversation: conv.id, encounter: enc, hero, view, fx, play: demo.play, started: false, bankedMs: 0,
      hidden: performer.view, shots: new Map(),
    };
    this.drawShow(this.show, projection);
  }

  private buildView(actor: Combatant, crimson?: boolean): ActorView {
    if (actor.id === 'warden') {
      const skin = HERO_SKINS[crimson ? 1 : 0];
      return new ActorView(this.scene, actor, skin.grips as GripTable, skin.weapon, skin.sheetId, 1, false);
    }
    if (actor.caster) {
      return new ActorView(this.scene, actor, CASTER_KITS[actor.caster].grips as GripTable, WANDS[actor.caster], casterSheetId(actor.caster), 1, false);
    }
    const sheet = actor.bard ? 'bard-cuff' : actor.merchant ? 'merchant-cuff' : actor.rogue ? 'rogue-cuff' : actor.anim.id;
    return new ActorView(this.scene, actor, null, null, sheet, 1, false);
  }

  private drawShow(show: Show, projection: IsoProjection): void {
    const enc = show.encounter;
    show.view.sync(show.hero, projection, false, enc.timeMs, false);
    show.fx.sync(enc);
    const live = new Set(enc.projectiles.map((p) => p.id));
    for (const [id, shot] of show.shots) {
      if (live.has(id)) continue;
      shot.sprite.destroy();
      show.shots.delete(id);
    }
    for (const p of enc.projectiles) {
      const target = enc.actors.find((a) => a.id === p.target);
      if (!target) continue;
      let shot = show.shots.get(p.id);
      if (!shot) {
        const ground = project(projection, show.hero.pos);
        const from = show.view.spellOrigin ?? { x: ground.x, y: ground.y - CHEST };
        shot = this.makeShot(p, from, skillFxScale(p.skillId ?? show.hero.basicSkillId));
        if (!shot) continue;
        show.shots.set(p.id, shot);
      }
      const end = p.pierce?.end ?? target.pos;
      const ground = project(projection, end);
      const dx = ground.x - shot.from.x;
      const dy = ground.y - CHEST - shot.from.y;
      const remaining = Math.max(0, Math.hypot(end.gx - p.pos.gx, end.gy - p.pos.gy) - PROJECTILE.hitRadius);
      const progress = remaining > 0 ? p.travelled / (p.travelled + remaining) : 1;
      shot.sprite.setPosition(Math.round(shot.from.x + dx * progress), Math.round(shot.from.y + dy * progress))
        .setRotation(Math.atan2(dy, dx)).setFrame(Math.floor(enc.timeMs / shot.frameMs) % shot.frameCount);
    }
  }

  private makeShot(p: Projectile, from: ScreenPoint, multiplier: number) {
    if (p.visual === 'wizard' || p.visual === 'priest') {
      const art = CASTER_KITS[p.visual].projectile;
      const sprite = this.scene.add.sprite(from.x, from.y, fireballKey(p.visual), 0)
        .setOrigin(art.origin.x / art.frameWidth, art.origin.y / art.frameHeight).setScale(multiplier).setDepth(BUBBLE_DEPTH - 1);
      return { sprite, from, frameMs: art.frameMs, frameCount: art.frameCount };
    }
    const custom = resolveSkillProjectile(p.visual, p.weaponId, this.scene.textures);
    if (custom) {
      const { fx, scale } = custom;
      const archer = p.visual.startsWith('archer');
      const sprite = this.scene.add.sprite(from.x, from.y, fx.key, 0)
        .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height)
        .setScale((archer ? 1 : scale) * multiplier).setDepth(BUBBLE_DEPTH - 1);
      return { sprite, from, frameMs: fx.frameMs, frameCount: fx.frameCount };
    }
    return undefined;
  }

  private endShow(): void {
    const show = this.show;
    if (!show) return;
    for (const shot of show.shots.values()) shot.sprite.destroy();
    show.view.destroy();
    show.fx.destroy();
    if (show.hidden.active) show.hidden.setVisible(true);
    this.show = undefined;
  }
}
