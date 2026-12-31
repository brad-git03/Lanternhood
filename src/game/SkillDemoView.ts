import Phaser from 'phaser';
import type { GripTable, PoseFrame } from '../sim/animation';
import { CASTER_KITS, PROJECTILE } from '../sim/class';
import { archerShotSockets } from '../sim/class/archer';
import { gunnerShotSockets } from '../sim/class/gunner';
import { createSkillDemo, STEP_MS, stepEncounter, type Combatant, type LiveClassId, type Projectile } from '../sim/encounter';
import { project, type ScreenPoint } from '../sim/iso';
import { CRYPT_ROOM } from '../sim/room';
import { SKILL_BY_ID } from '../sim/skills';
import { isUltimate, ultimateDurationMs } from '../sim/ultimateCombat';
import { ActorView, ACTOR_SCALE } from './ActorView';
import { casterSheetId, fireballKey, HERO_SKINS, WANDS } from './assets';
import { resolveSkillProjectile, SkillFxView } from './SkillFxView';
import { skillFxScale } from './skillFxScales';
import { preloadCombatActors } from './preloadCombatActors';
import { attachPiercingTrail, drawPiercingTrail, projectileArcPx, projectilePath, sageShotOrigin, type BarrelLead } from './projectilePath';

const WIDTH = 480;
const HEIGHT = 264;
const DEMO_ROOM = {
  ...CRYPT_ROOM,
  id: 'skill-demo',
  world: { width: WIDTH, height: HEIGHT },
  projection: { originX: WIDTH / 2, originY: 170, halfW: 44, halfH: 22 },
  walls: [],
};
const INTRO_MS = 280;
const LOOP_MS = 2700;
const DEMO_SCALE = 3;
const DEMO_TEXTURE = /^(?:crypt-skeleton|lantern-warden|crimson-knight|warden|wizard|priest|bard|merchant|rogue|ninja|brawler|crusader|gunner|reaper|dragoon|fencer|samurai|alchemist|aegis-sage|druid|necromancer|cryomancer|skeleton-warrior|archer|weapon|fireball|fx|ultimate-fx)-/;

export type DraftWeaponFrame = {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  offhand?: boolean;
};
type Selection = {
  classId: LiveClassId;
  skillId: string | null;
  skillLevel?: number;
  guardSkin: boolean;
  weaponId?: string;
  weaponFrame?: (pose: PoseFrame, actor: Combatant) => DraftWeaponFrame | undefined;
};
type Shot = { sprite: Phaser.GameObjects.Sprite; from: ScreenPoint; frameMs: number; frameCount: number; barrel?: BarrelLead };

/** A separate, soundless canvas for the dialog, sharing the game's loaded sprite images. */
export class SkillDemoView extends Phaser.Scene {
  private demo?: ReturnType<typeof createSkillDemo>;
  private fx?: SkillFxView;
  private views = new Map<string, ActorView>();
  private shots = new Map<number, Shot>();
  private selection?: Selection;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private playRequested = false;
  private ready = false;
  private started = false;
  private bankedMs = 0;
  private paused = false;
  private readonly draftKey = 'skill-demo-draft-weapon';
  private draftTexture?: Phaser.Textures.CanvasTexture;

  constructor(host: HTMLElement, private readonly gameTextures?: Phaser.Textures.TextureManager,
    private readonly onReady?: () => void, private readonly campSkills?: readonly string[]) {
    super('skill-demo');
    new Phaser.Game({
      type: Phaser.CANVAS, width: WIDTH, height: HEIGHT, parent: host, scene: this,
      transparent: true, pixelArt: true, input: { keyboard: false, mouse: false, touch: false, gamepad: false },
      audio: { noAudio: true }, banner: false,
    });
  }

  preload(): void {
    if (!this.gameTextures) preloadCombatActors(this, this.campSkills);
  }

  create(): void {
    // The source images are immutable and already loaded by the game. Keep the
    // Canvas renderer's texture frames separate from the world's WebGL textures.
    const sourceTextures = this.gameTextures;
    if (sourceTextures) {
      for (const key of sourceTextures.getTextureKeys()) {
        if (!DEMO_TEXTURE.test(key)) continue;
        const source = sourceTextures.get(key);
        const image = source.getSourceImage();
        if (!(image instanceof HTMLImageElement) || source.source.length !== 1) continue;
        const texture = this.textures.addImage(key, image);
        for (const name of source.getFrameNames()) {
          const frame = source.get(name);
          texture?.add(name, 0, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight);
        }
      }
    }
    this.ready = true;
    this.applySelection();
    this.onReady?.();
  }

  select(selection: Selection | undefined, playRequested = false): void {
    if (!playRequested && this.selection?.classId === selection?.classId && this.selection?.skillId === selection?.skillId
      && this.selection?.skillLevel === selection?.skillLevel
      && this.selection?.guardSkin === selection?.guardSkin && this.selection?.weaponId === selection?.weaponId
      && this.selection?.weaponFrame === selection?.weaponFrame) return;
    this.selection = selection;
    this.playRequested = playRequested;
    this.paused = false;
    if (this.ready) this.applySelection();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  dispose(): void {
    this.clearDemo();
    this.selection = undefined;
    this.game.destroy(true);
  }

  private applySelection(): void {
    if (this.selection) {
      this.scene.wake();
      this.reset(this.selection);
    } else {
      this.clearDemo();
      this.scene.sleep();
    }
  }

  private clearDemo(): void {
    for (const shot of this.shots.values()) shot.sprite.destroy();
    for (const view of this.views.values()) view.destroy();
    this.shots.clear();
    this.views.clear();
    this.fx?.destroy();
    this.demo = undefined;
    this.fx = undefined;
  }

  private reset(selection: Selection): void {
    this.clearDemo();
    this.demo = createSkillDemo(selection.classId, selection.skillId, DEMO_ROOM);
    if (isUltimate(selection.skillId)) this.demo.encounter.skillLevels[selection.skillId] = selection.skillLevel ?? 1;
    this.demo.encounter.actors[0].equippedWeaponId = selection.weaponId;
    this.started = false;
    this.bankedMs = 0;
    const isAoe = Boolean(selection.skillId && SKILL_BY_ID[selection.skillId]?.category === 'aoe');
    this.cameras.main.setZoom(isAoe ? 0.65 : 1);
    for (const actor of this.demo.encounter.actors) this.views.set(actor.id, this.buildActor(actor, selection.guardSkin));
    this.fx = new SkillFxView(this, (id) => this.views.get(id)?.spellOrigin ?? null, () => {}, DEMO_SCALE / ACTOR_SCALE,
      { showWarningTiles: false });
    this.sync();
  }

  private buildActor(actor: Combatant, guardSkin: boolean): ActorView {
    if (actor.id === 'warden') {
      const skin = HERO_SKINS[guardSkin ? 1 : 0];
      return new ActorView(this, actor, skin.grips as GripTable, skin.weapon, skin.sheetId, DEMO_SCALE, false);
    }
    if (actor.caster) {
      const caster = actor.caster;
      return new ActorView(this, actor, CASTER_KITS[caster].grips as GripTable, WANDS[caster], casterSheetId(caster), DEMO_SCALE, false);
    }
    const sheet = actor.bard ? 'bard-cuff' : actor.rogue ? 'rogue-cuff' : actor.anim.id;
    return new ActorView(this, actor, null, null, sheet, DEMO_SCALE, false);
  }

  update(_now: number, delta: number): void {
    // Reduced motion holds the automatic preview until the player selects a skill.
    if (!this.demo || !this.selection || this.paused || (this.reducedMotion.matches && !this.playRequested)) return;
    const { encounter, canPlay, play } = this.demo;
    this.bankedMs += Math.min(delta, 100);
    while (this.bankedMs >= STEP_MS) {
      this.bankedMs -= STEP_MS;
      if (canPlay && !this.started && encounter.timeMs >= INTRO_MS) {
        this.started = true;
        play();
      }
      stepEncounter(encounter);
      // Sync once per step so cast origins and short-lived effects match their cue frame.
      this.sync();
      const longCast = ['wizard-storm-rain', 'wizard-meteor-storm', 'samurai-crimson-iaido'].includes(this.selection.skillId ?? '');
      const id = this.selection.skillId;
      const lanternDuration = id === 'necromancer-raise-skeleton' ? 14_000
        : id === 'druid-rejuvenation' || id === 'cryomancer-frozen-ground' ? 7800 : 0;
      const newField = id === 'aegis-sage-volcano' || id === 'aegis-sage-deluge' || id === 'aegis-sage-gale';
      const newSkillDuration = id === 'alchemist-catastrophic-reaction' ? 6800 : newField ? 5200 : id === 'gunner-gunners-determination' ? 7900
        : id === 'druid-guardian-of-thorns' || id === 'fencer-disarming-thrust' || id === 'brawler-grand-slam' ? 6500
          : id === 'bard-tempo-break' || id === 'priest-silenctum' || id === 'reaper-deaths-arrival' ? 4200
            : id === 'cryomancer-frostbite-chain' ? 4100 : 0;
      const loopMs = newSkillDuration || lanternDuration || (id === 'rogue-killing-intent' ? 7400 : id === 'priest-guardian-angel' ? 6500
        : id === 'dragoon-dragons-spirit' || id === 'alchemist-experimental-elixir' ? 9500
        : id === 'reaper-blood-pact' ? 7600
        : id === 'aegis-sage-arcane-barrier' ? 6500 : isUltimate(id) ? Math.max(4200, ultimateDurationMs(id,this.selection.skillLevel ?? 1) + 2100) : longCast ? 4200 : LOOP_MS);
      if (canPlay && encounter.timeMs >= loopMs) {
        this.reset(this.selection);
        break;
      }
    }
  }

  private sync(): void {
    if (!this.demo) return;
    const enc = this.demo.encounter;
    const { projection } = enc.room;
    for (const [id, view] of this.views) {
      if (!enc.actors.some(actor => actor.id === id)) {
        view.destroy();
        this.views.delete(id);
      }
    }
    for (const actor of enc.actors) {
      if (!this.views.has(actor.id)) this.views.set(actor.id, this.buildActor(actor, false));
      this.views.get(actor.id)?.sync(actor, projection, false, enc.timeMs, false);
    }
    const hero = enc.actors[0];
    const view = this.views.get(hero.id);
    const pose = view?.lastPose;
    if (view && pose && this.selection?.weaponFrame) {
      const frame = this.selection.weaponFrame(pose, hero);
      if (frame) {
        const { width, height } = hero.anim.frameSize;
        const texture = this.draftTexture ??= this.textures.createCanvas(this.draftKey, width, height) ?? undefined;
        if (texture) {
          if (texture.width !== width || texture.height !== height) texture.setSize(width, height);
          texture.context.clearRect(0, 0, width, height);
          texture.context.drawImage(frame.canvas, frame.x, frame.y, width, height, 0, 0, width, height);
          texture.refresh();
        }
      }
      view.showPreviewWeapon(hero, frame && this.draftTexture ? this.draftKey : undefined, frame?.offhand);
    }
    this.fx?.sync(enc);
    const live = new Set(enc.projectiles.map((shot) => shot.id));
    for (const [id, shot] of this.shots) {
      if (live.has(id)) continue;
      shot.sprite.destroy();
      this.shots.delete(id);
    }
    for (const p of enc.projectiles) {
      const source = enc.actors.find((actor) => actor.id === p.source);
      const target = enc.actors.find((actor) => actor.id === p.target);
      if (!source || !target) continue;
      let shot = this.shots.get(p.id);
      if (!shot) {
        const release = enc.events.find((event) => event.type === 'cast-release' && event.projectileId === p.id);
        const sockets = release?.type !== 'cast-release' ? undefined
          : release.archerShot ? archerShotSockets(release.archerShot, projection, DEMO_SCALE)
            : release.gunnerShot && gunnerShotSockets(release.gunnerShot, projection, DEMO_SCALE);
        const ground = project(projection, source.pos);
        const from = sockets?.muzzle ?? sageShotOrigin(release?.type === 'cast-release' ? release.sageShot : undefined, projection, DEMO_SCALE) ?? this.views.get(source.id)?.spellOrigin ?? { x: ground.x, y: ground.y - 53 };
        shot = this.makeShot(p, from, skillFxScale(p.skillId ?? source.basicSkillId));
        if (!shot) continue;
        if (sockets && release?.type === 'cast-release'
          && (release.archerShot || release.gunnerShot?.facing === 'nw' || release.gunnerShot?.facing === 'ne')) {
          shot.barrel = { angle: sockets.angle, length: 10 * DEMO_SCALE };
        }
        if (p.visual === 'archer-piercing-arrow') attachPiercingTrail(shot.sprite);
        this.shots.set(p.id, shot);
      }
      const ground = project(projection, target.pos);
      const to = { x: ground.x, y: ground.y - 54 };
      const remaining = Math.max(0, Math.hypot(target.pos.gx - p.pos.gx, target.pos.gy - p.pos.gy) - PROJECTILE.hitRadius);
      const progress = remaining > 0 ? p.travelled / (p.travelled + remaining) : 1;
      const { x, y, angle } = projectilePath(shot.from, to, progress, shot.barrel, projectileArcPx(p.visual, projection.halfW));
      shot.sprite.setPosition(Math.round(x), Math.round(y))
        .setRotation(angle).setFrame(Math.floor(enc.timeMs / shot.frameMs) % shot.frameCount);
      drawPiercingTrail(shot.sprite, shot.from, to, progress, shot.barrel);
    }
  }

  private makeShot(p: Projectile, from: ScreenPoint, multiplier: number): Shot | undefined {
    if (p.visual === 'wizard' || p.visual === 'priest') {
      const art = CASTER_KITS[p.visual].projectile;
      const sprite = this.add.sprite(from.x, from.y, fireballKey(p.visual), 0)
        .setOrigin(art.origin.x / art.frameWidth, art.origin.y / art.frameHeight).setScale(2.5 * multiplier).setDepth(90_000);
      return { sprite, from, frameMs: art.frameMs, frameCount: art.frameCount };
    }
    const custom = resolveSkillProjectile(p.visual, p.weaponId, this.textures);
    if (custom) {
      const { fx, scale } = custom;
      const sprite = this.add.sprite(from.x, from.y, fx.key, 0)
        .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height).setScale(scale * multiplier).setDepth(90_000);
      return { sprite, from, frameMs: fx.frameMs, frameCount: fx.frameCount };
    }
  }
}
