import { CASTER_KITS } from '../sim/class';
import { blenderRows, hasBlenderKit } from '../sim/class/blender';
import { lanternKey } from './assets';
import { isLanternClass, LANTERN_KITS } from '../sim/class/lanternhood';
import { retreatProgress } from '../sim/emergencyRetreats';
import { dragoonHalberdTip } from '../sim/class/dragoon';
import { brawlerPunchSocket } from '../sim/class/brawler';
import { AEGIS_SAGE_ANIM, AEGIS_SAGE_SOCKETS } from '../sim/class/aegisSage';
import { aegisSageBodyKey, aegisSageGrimoireKey } from './assets';
import { ARCHER_PROJECTILE, ARCHER_FX } from '../sim/class/archer';
import dragoonWingSockets from '../../assets/characters/dragoon/modular/spirit-wing-sockets.json';
import { skillStatusEffect } from '../sim/statusEffects';
import { GUARDIAN_ANGEL_WINGS, KILLING_INTENT_DAGGERS, DRAGOON_SPIRIT_WINGS, SAMURAI_REVERSAL_GUARD, SKILL_PROJECTILES, FX, MERCHANT_GREED_WRAP, WARDEN_SWORD_SHEEN } from './SkillFxView';
import { skillFxScale } from './skillFxScales';
import Phaser from 'phaser';
import { resolveGrip, resolvePose, type Grip, type GripTable, type PoseFrame } from '../sim/animation';
import { clipLengthMs, frameAt, type ClipDef } from '../sim/clips';
import { defenseElement, type Combatant } from '../sim/encounter';
import { elementIconKey } from './elementIcons';
import { monsterCombatName } from '../sim/levelDifference';
import { project, type IsoProjection } from '../sim/iso';
import {
  ATTACK_ICONS, bardHandGearKey, bardSkillCuffKey,
  MERCHANT_APPRAISAL_TAG_KEY, MERCHANT_AXE_GOLD_GLOW_KEY, merchantCuffKey, merchantHandGearKey,
  rogueHandGearKey, rogueSkillCuffKey,
  ninjaCuffKey, ninjaHandGearKey,
  brawlerBodyKey, brawlerBracerKey,
  crusaderBodyKey, crusaderMaceKey, crusaderShieldKey,
  gunnerBodyKey, gunnerCarbineKey,
  reaperBodyFrame, reaperCuffKey, reaperScytheKey,
  dragoonBodyKey, dragoonHalberdKey, fencerCuffKey, fencerHandGearKey, alchemistBodyKey, alchemistFlaskKey, samuraiBodyKey, samuraiMainKatanaKey, samuraiOffKatanaKey,
  sheetKey, skillIconKey, type WeaponDef,
} from './assets';
import { ALCHEMIST_CLIP_META, FENCER_FRAMES, SAMURAI_CLIP_META, type FencerAction } from '../sim/class';
import { BARD_FRAMES } from '../sim/class';
import { GUNNER_GRIPS } from '../sim/class/gunner';
import { MERCHANT_FRAMES } from '../sim/class';
import { ROGUE_FRAMES, ROGUE_OFFHAND_FRAMES, ROGUE_SKILL_CLIPS } from '../sim/class/rogue';
import { SWORD_SLASH_COMBAT } from '../sim/swordSlash';
import { SKILL_TUNING } from '../sim/combatSkills';
import { WARDEN_SKILL_CLIPS, WARDEN_SKILL_GRIPS, WARDEN_SKILL_META } from '../sim/class';
import { BASIC_SLASH_OVERLAYS, WARDEN_SHIELD_KEY, wardenSkillBodyKey, wardenSkillFxKey } from './SkillFxView';
import { LevelUpEffect } from './levelUpFx';
import { SKILL_ICON_SIZE, SkillIconView } from './SkillIconView';
import { getWeaponEffect, getWeaponVisual, resolveWeaponOverlayKey } from './weaponAssets';
import type { LegacyVharok } from './legacyVharok';
import { ActorCastShadow, CRYPT_SHADOW_STYLE } from './castSilhouette';

/** Integer scale from native sheet pixels to world pixels. */
export const ACTOR_SCALE = 2;
const CORPSE_DEPTH_OFFSET = 1000;
const HEAD_TOP_Y = 4; // frame-local y of the tallest pixel row used for the HP bar
const MONSTER_ICON_SIZE = 16;
const MONSTER_ICON_GAP = 2;
const SKILL_ICON_GAP = 4;
export const SKILL_ICON_POPUP_OFFSET = SKILL_ICON_SIZE + SKILL_ICON_GAP;

/**
 * Renders one combatant from simulation state. Body and weapon share the container
 * transform, which sits on the ground anchor, so the sword follows the grip exactly.
 */
export class ActorView {
  readonly container: Phaser.GameObjects.Container;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly castShadow: ActorCastShadow;
  private shadowCulled = false;
  private readonly body: Phaser.GameObjects.Sprite;
  private weapon: Phaser.GameObjects.Sprite | null = null;
  private weaponDef: WeaponDef | null = null;
  /** Prealigned hand-gear overlay (e.g. Bard's lute + moving strum hand). */
  private nockedArrow: Phaser.GameObjects.Sprite | null = null;
  private handGear: Phaser.GameObjects.Sprite | null = null;
  private offHandGear: Phaser.GameObjects.Sprite | null = null;
  private merchantAccent: Phaser.GameObjects.Sprite | null = null;
  private swordSlashSheen?: Phaser.GameObjects.Sprite;
  private greedCoating?: Phaser.GameObjects.Sprite;
  private readonly hpBar: Phaser.GameObjects.Graphics;
  private readonly debug: Phaser.GameObjects.Graphics;
  private skillIcon: SkillIconView | null;
  lastPose: PoseFrame | null = null;
  private readonly scale: number;
  /** World position of the wand's transformed spell origin this frame (casters only). */
  spellOrigin: { x: number; y: number } | null = null;
  /** Warden skill effect overlay (drawn above body and sword) and Lantern Guard shield. */
  private skillFx: Phaser.GameObjects.Sprite | null = null;
  private guardShield: Phaser.GameObjects.Image | null = null;
  private previewWeapon: Phaser.GameObjects.Image | null = null;
  private samuraiGuard?: Phaser.GameObjects.Sprite;
  private samuraiOutline: Phaser.GameObjects.Sprite[] = [];
  private raijinOutline: Phaser.GameObjects.Sprite[] = [];
  private raijinSparks?: Phaser.GameObjects.Graphics;
  private retreatPoseRestores: (() => void)[] = [];
  private guardianWings?: Phaser.GameObjects.Sprite;
  private intentDaggers?: Phaser.GameObjects.Sprite;
  private dragoonSpiritWings?: Phaser.GameObjects.Sprite;
  private grimTint = false;
  private hitReaction: { atMs: number; dirX: number; dirY: number; critical: boolean } | null = null;
  private skarrOverlay?: Phaser.GameObjects.Sprite;
  private legacyVharok?: LegacyVharok;
  private readonly levelUp = new LevelUpEffect();
  private readonly monsterLabel?: Phaser.GameObjects.Text;
  private readonly monsterElementIcon?: Phaser.GameObjects.Image;
  private grimBadge?: Phaser.GameObjects.Container;
  private grimSkull?: Phaser.GameObjects.Graphics;
  private grimCountText?: Phaser.GameObjects.Text;
  private grimLastStacks = 0;
  private crimsonEclipseBadge?: Phaser.GameObjects.Container;
  private crimsonEclipseIcon?: Phaser.GameObjects.Graphics;
  private crimsonEclipseText?: Phaser.GameObjects.Text;
  private crimsonEclipseKey = '';

  constructor(
    private readonly scene: Phaser.Scene,
    actor: Combatant,
    private readonly grips: GripTable | null,
    weapon: WeaponDef | null,
    /** Sheet prefix for the body textures; defaults to the clip set's id (hero skins override it). */
    private readonly sheetId: string = actor.anim.id,
    /** Optional scale override (e.g. 1× for overworld raids vs ACTOR_SCALE 2× in the crypt). */
    scale?: number,
    showCombatUi = true,
  ) {
    // The MVP draws at 3×; everything else at the standard integer scale unless overridden.
    this.scale = scale ?? (actor.boss === 'mvp' ? 3 : ACTOR_SCALE);

    const { anim } = actor;
    const { width, height } = anim.frameSize;
    this.shadow = scene.add.ellipse(0, 0, 13 * this.scale, 5 * this.scale, 0x000000, 0.24);
    this.castShadow = new ActorCastShadow(scene, CRYPT_SHADOW_STYLE);
    const initKey = isLanternClass(anim.id) ? lanternKey(anim.id, 'body', 'idle') : anim === AEGIS_SAGE_ANIM ? aegisSageBodyKey('idle') : actor.archer ? sheetKey('archer-cuff', 'idle') : actor.merchant ? merchantCuffKey('idle')
      : actor.ninja ? ninjaCuffKey('idle')
        : actor.brawler ? brawlerBodyKey('idle')
          : actor.crusader ? crusaderBodyKey('idle')
            : actor.gunner ? gunnerBodyKey('idle')
              : actor.reaper ? reaperCuffKey('idle')
                : actor.dragoon ? dragoonBodyKey('idle')
                : actor.fencer ? fencerCuffKey('idle')
                  : actor.samurai ? samuraiBodyKey('idle')
                    : actor.alchemist ? alchemistBodyKey('idle') : sheetKey(this.sheetId, 'idle');
    this.body = scene.add
      .sprite(0, 0, initKey, 0)
      .setOrigin(anim.groundAnchor.x / width, anim.groundAnchor.y / height)
      .setScale(this.scale);
    this.hpBar = scene.add.graphics();
    this.hpBar.setVisible(showCombatUi);
    this.debug = scene.add.graphics();
    this.container = scene.add.container(0, 0, [this.shadow, this.body, this.hpBar, this.debug]);
    if (showCombatUi && actor.monster) {
      this.monsterLabel = scene.add.text(0, 0, monsterCombatName(actor), {
        fontFamily: 'system-ui, sans-serif', fontSize: '10px', fontStyle: 'bold',
        color: '#fff1d1', stroke: '#141019', strokeThickness: 3,
      }).setOrigin(0, 1);
      const labelX = Math.round((MONSTER_ICON_SIZE + MONSTER_ICON_GAP - this.monsterLabel.width) / 2);
      this.monsterLabel.setX(labelX);
      this.monsterElementIcon = scene.add.image(labelX - MONSTER_ICON_GAP, 0, elementIconKey(defenseElement(actor)))
        .setOrigin(1, 0.5).setDisplaySize(MONSTER_ICON_SIZE, MONSTER_ICON_SIZE);
      this.container.add([this.monsterElementIcon, this.monsterLabel]);
    }
    if (import.meta.env.DEV && actor.monster === 'abyssal-reaper'
        && new URLSearchParams(location.search).get('vharokReference') === '1') {
      void import('./legacyVharok').then(({ loadLocalLegacyVharok }) => loadLocalLegacyVharok()).then((reference) => {
        if (this.body.active) this.legacyVharok = reference;
      }).catch((error: unknown) => console.warn('Unable to load the local Vharok reference.', error));
    }
    const skill = showCombatUi && actor.team === 'hero' ? ATTACK_ICONS[actor.id] ?? ATTACK_ICONS[anim.id] : undefined;
    const iconScale = Math.min(1, this.scale / ACTOR_SCALE);
    this.skillIcon = skill ? new SkillIconView(scene, skill.key, actor, iconScale) : null;
    if (isLanternClass(anim.id)) {
      this.handGear = scene.add.sprite(0, 0, lanternKey(anim.id, 'equipment', 'idle'), 0)
        .setOrigin(anim.groundAnchor.x / width, anim.groundAnchor.y / height).setScale(this.scale);
      this.container.addAt(this.handGear, this.container.getIndex(this.body) + 1);
    } else if (actor.bard) {
      this.handGear = scene.add
        .sprite(0, 0, bardHandGearKey('idle'), 0)
        .setOrigin(anim.groundAnchor.x / width, anim.groundAnchor.y / height)
        .setScale(this.scale);
      this.container.addAt(this.handGear, this.container.getIndex(this.body) + 1);
    } else if (actor.merchant) {
      this.handGear = scene.add
        .sprite(0, 0, merchantHandGearKey('idle'), 0)
        .setOrigin(anim.groundAnchor.x / width, anim.groundAnchor.y / height)
        .setScale(this.scale);
      this.container.addAt(this.handGear, this.container.getIndex(this.body) + 1);
      this.merchantAccent = scene.add.sprite(0, 0, MERCHANT_APPRAISAL_TAG_KEY, 0)
        .setOrigin(anim.groundAnchor.x / width, anim.groundAnchor.y / height)
        .setScale(this.scale).setVisible(false);
      this.container.addAt(this.merchantAccent, this.container.getIndex(this.handGear) + 1);
    } else if (actor.rogue) {
      this.handGear = scene.add
        .sprite(0, 0, rogueHandGearKey('idle'), 0)
        .setOrigin(anim.groundAnchor.x / width, anim.groundAnchor.y / height)
        .setScale(this.scale);
      this.container.addAt(this.handGear, this.container.getIndex(this.body) + 1);
    } else if (actor.archer) {
      this.handGear = scene.add.sprite(0, 0, sheetKey('archer-bow', 'idle'))
        .setOrigin(anim.groundAnchor.x / width, anim.groundAnchor.y / height).setScale(this.scale);
      this.container.addAt(this.handGear, this.container.getIndex(this.body) + 1);
      this.nockedArrow = scene.add.sprite(0, 0, SKILL_PROJECTILES['archer-arrow'].fx.key)
        .setScale(this.scale).setVisible(false);
      this.container.addAt(this.nockedArrow, this.container.getIndex(this.handGear) + 1);
    } else if (anim === AEGIS_SAGE_ANIM) {
      this.handGear = scene.add.sprite(0, 0, aegisSageGrimoireKey('idle'), 0)
        .setOrigin(anim.groundAnchor.x / width, anim.groundAnchor.y / height).setScale(this.scale);
      this.container.addAt(this.handGear, this.container.getIndex(this.body) + 1);
    } else if (actor.ninja || actor.brawler || actor.crusader || actor.gunner || actor.reaper || actor.dragoon || actor.fencer || actor.samurai || actor.alchemist) {
      const gearKey = actor.fencer ? fencerHandGearKey('idle') : actor.ninja ? ninjaHandGearKey('idle')
        : actor.brawler ? brawlerBracerKey('idle')
          : actor.crusader ? crusaderMaceKey('idle')
            : actor.gunner ? gunnerCarbineKey('idle')
              : actor.reaper ? reaperScytheKey('idle')
                : actor.samurai ? samuraiMainKatanaKey('idle')
                  : actor.alchemist ? alchemistFlaskKey('idle') : dragoonHalberdKey('idle');
      this.handGear = scene.add
        .sprite(0, 0, gearKey, 0)
        .setOrigin(anim.groundAnchor.x / width, anim.groundAnchor.y / height)
        .setScale(this.scale);
      this.container.addAt(this.handGear, this.container.getIndex(this.body) + 1);
      if (actor.crusader || actor.samurai) {
        this.offHandGear = scene.add
          .sprite(0, 0, actor.samurai ? samuraiOffKatanaKey('idle') : crusaderShieldKey('idle'), 0)
          .setOrigin(anim.groundAnchor.x / width, anim.groundAnchor.y / height)
          .setScale(this.scale);
        this.container.addAt(this.offHandGear, this.container.getIndex(this.body) + 2);
      }
    }
    this.setWeapon(weapon);
    const initWeaponOv = resolveWeaponOverlayKey(
      actor.equippedWeaponId,
      actor.id.replace(/-\d+$/, ''),
      'idle',
    );
    if (initWeaponOv && !this.handGear && this.scene.textures.exists(initWeaponOv)) {
      this.handGear = scene.add
        .sprite(0, 0, initWeaponOv, 0)
        .setOrigin(anim.groundAnchor.x / width, anim.groundAnchor.y / height)
        .setScale(this.scale);
      this.container.addAt(this.handGear, this.container.getIndex(this.body) + 1);
      this.weapon?.setVisible(false);
    }
  }

  setWeapon(def: WeaponDef | null): void {
    this.weapon?.destroy();
    this.weapon = null;
    this.weaponDef = def;
    if (!def || !this.grips) return;
    this.weapon = this.scene.add
      .sprite(0, 0, def.textureKey)
      .setOrigin(def.pivot.x / def.width, def.pivot.y / def.height)
      .setScale(this.scale);
    // Drawn over the body, under the HP bar and debug marks.
    this.container.addAt(this.weapon, this.container.getIndex(this.body) + 1);
  }

  showActiveHotkeys(actor: Combatant, skills: readonly string[]): void {
    this.skillIcon?.destroy();
    this.skillIcon = new SkillIconView(this.scene, skillIconKey(actor.basicSkillId ?? ''), actor, Math.min(1, this.scale / ACTOR_SCALE), skills);
  }

  /** Swap a single prealigned frame for an editor draft after the normal pose is drawn. */
  showPreviewWeapon(actor: Combatant, texture: string | undefined, offhand = false): void {
    this.previewWeapon?.setVisible(false);
    const original = offhand ? this.offHandGear : this.handGear?.visible ? this.handGear : this.weapon;
    if (!texture || original?.visible === false || (this.handGear && !this.handGear.visible && !original)) return;
    if (!this.previewWeapon) {
      const { groundAnchor, frameSize } = actor.anim;
      this.previewWeapon = this.scene.add.image(0, 0, texture)
        .setOrigin(groundAnchor.x / frameSize.width, groundAnchor.y / frameSize.height).setScale(this.scale);
      this.container.add(this.previewWeapon);
    }
    this.previewWeapon.setTexture(texture).setVisible(true);
    this.container.moveAbove(this.previewWeapon, original ?? this.body);
    original?.setVisible(false);
  }

  /** Trigger a short blinding-white flash, squash/stretch, and visual-only micro-knockback. */
  triggerHitReaction(atMs: number, dirX: number, dirY: number, critical = false): void {
    const len = Math.hypot(dirX, dirY);
    this.hitReaction = {
      atMs,
      dirX: len > 1e-6 ? dirX / len : 0,
      dirY: len > 1e-6 ? dirY / len : 0,
      critical,
    };
  }

  /** Clear any active hit reaction (e.g. on Replay/reset). */
  clearHitReaction(): void {
    this.hitReaction = null;
  }

  sync(actor: Combatant, proj: IsoProjection, showDebug: boolean, now: number, fighting: boolean, hpColor?: number): void {
    for (let i = this.retreatPoseRestores.length - 1; i >= 0; i--) this.retreatPoseRestores[i]();
    this.retreatPoseRestores.length = 0;
    this.resetPoseSprites();
    const pose = resolvePose(actor, now);
    const ground = project(proj, pose.releaseOrigin ?? actor.pos);
    const airborneRemaining = (actor.newSkillStatus?.airborneUntil ?? 0) - now;
    const lift = airborneRemaining > 0 && airborneRemaining <= 300
      ? 23 * Math.sin(Math.PI * airborneRemaining / 300) : 0;
    this.container.setPosition(Math.round(ground.x), Math.round(ground.y - lift));
    // Sort by ground-point Y. A fallen body lies on the floor, so it drops beneath
    // standing actors instead of covering the feet of whoever stands behind it.
    this.container.setDepth(actor.state === 'dead' ? ground.y - CORPSE_DEPTH_OFFSET : ground.y);

    // Troops that walked out through the entrance are no longer drawn.
    this.container.setVisible(actor.state !== 'gone');

    this.lastPose = pose;
    const rogueOffFrame = pose.action === 'attack' && actor.attack?.rogueBasicClip === 'attack-off'
      ? ROGUE_OFFHAND_FRAMES[pose.index] : undefined;
    const rogueClip = rogueOffFrame?.clip ?? pose.rogueSkillClip;
    const rogueFrame = rogueOffFrame
      ? actor.anim.rowOrder.indexOf(pose.direction) * ROGUE_SKILL_CLIPS[rogueOffFrame.clip].framesPerDirection + rogueOffFrame.index
      : pose.frame;
    const ax = actor.anim.groundAnchor.x;
    const ay = actor.anim.groundAnchor.y;
    // Warden skills play their own body clip and sword grips when this skin has the art;
    // other skins fall back to their attack frames on the same timeline.
    let skillGrip: Grip | null = null;
    if (pose.skillClip) {
      const skillKey = wardenSkillBodyKey(this.sheetId, pose.skillClip);
      if (this.scene.textures.exists(skillKey)) {
        this.body.setTexture(skillKey, pose.frame);
        skillGrip = WARDEN_SKILL_GRIPS[pose.skillClip].frames[pose.direction][pose.index]?.sword ?? null;
      } else {
        const n = WARDEN_SKILL_CLIPS[pose.skillClip].framesPerDirection;
        const idx = Math.min(4, Math.round((pose.index * 4) / (n - 1)));
        const row = actor.anim.rowOrder.indexOf(pose.direction);
        this.body.setTexture(sheetKey(this.sheetId, 'attack'), row * 5 + idx);
        if (this.grips) skillGrip = this.grips[pose.direction].attack[idx];
      }
    } else if (pose.bardSkillClip) {
      this.body.setTexture(bardSkillCuffKey(pose.bardSkillClip), pose.frame);
    } else if (actor.rogue && actor.attack?.skillId === 'rogue-killing-intent') {
      this.body.setTexture(sheetKey(this.sheetId, 'idle'),
        actor.anim.rowOrder.indexOf(pose.direction) * actor.anim.clips.idle.framesPerDirection);
    } else if (rogueClip) {
      this.body.setTexture(rogueSkillCuffKey(rogueClip), rogueFrame);
    } else if (actor.merchant) {
      const mAction = pose.merchantSkillClip === 'appraise-weakness' ? 'appraise-weakness' : pose.action;
      this.body.setTexture(merchantCuffKey(mAction), pose.frame);
    } else if (actor.ninja) {
      this.body.setTexture(ninjaCuffKey(pose.ninjaSkillClip ?? pose.action), pose.frame);
    } else if (actor.brawler) {
      this.body.setTexture(brawlerBodyKey(pose.brawlerSkillClip ?? pose.action), pose.frame);
    } else if (actor.crusader) {
      this.body.setTexture(crusaderBodyKey(pose.crusaderSkillClip ?? pose.action), pose.frame);
    } else if (actor.archer) {
      const body = actor.state === 'idle' && actor.archerRetreat ? 'archer-unarmed' : 'archer-cuff';
      this.body.setTexture(sheetKey(body, pose.action), pose.frame);
    } else if (actor.gunner) {
      this.body.setTexture(gunnerBodyKey(pose.gunnerSkillClip ?? pose.action), pose.frame);
    } else if (actor.reaper) {
      const act = pose.reaperSkillClip ?? pose.action;
      const key = reaperCuffKey(act);
      this.body.setTexture(key, reaperBodyFrame(key, act, pose.frame));
    } else if (actor.samurai) {
      const act = pose.samuraiAction ?? (pose.action === 'attack' ? 'attack-main' : pose.action);
      this.body.setTexture(samuraiBodyKey(act), pose.frame);
    } else if (actor.dragoon) {
      this.body.setTexture(dragoonBodyKey(pose.dragoonSkillClip ?? pose.action), pose.frame);
    } else if (actor.fencer) {
      this.body.setTexture(fencerCuffKey((pose.fencerSkillClip ?? pose.action) as FencerAction), pose.frame);
    } else if (isLanternClass(actor.anim.id)) {
      const id = actor.anim.id;
      const action = pose.lanternAction ?? pose.action;
      this.body.setTexture(lanternKey(id, 'body', action), pose.frame);
      const gear = resolveWeaponOverlayKey(actor.equippedWeaponId, id, action);
      this.handGear?.setTexture(gear && this.scene.textures.exists(gear) ? gear : lanternKey(id, 'equipment', action), pose.frame);
      const socket = LANTERN_KITS[id].sockets[pose.direction][action]?.[pose.index];
      const at = socket?.spellOrigin ?? socket?.equipmentTip;
      if (at) this.spellOrigin = { x: ground.x + (at.x - ax) * this.scale, y: ground.y + (at.y - ay) * this.scale };
    } else if (actor.anim === AEGIS_SAGE_ANIM) {
      const action = pose.sageAction ?? pose.action;
      this.body.setTexture(aegisSageBodyKey(action), pose.frame);
      const tome = resolveWeaponOverlayKey(actor.equippedWeaponId, 'aegis-sage', action) ?? aegisSageGrimoireKey(action);
      this.handGear?.setTexture(tome, pose.frame);
      const socket = AEGIS_SAGE_SOCKETS[action].sockets[pose.direction][pose.index];
      const at = socket.spellOrigin ?? socket.rightPalm;
      if (at) this.spellOrigin = { x: ground.x + (at.x - ax) * this.scale, y: ground.y + (at.y - ay) * this.scale };
    } else if (actor.alchemist) {
      this.body.setTexture(alchemistBodyKey(pose.alchemistSkillClip ?? pose.action), pose.frame);
    } else {
      this.body.setTexture(sheetKey(this.sheetId, pose.regentAction ?? pose.vharokAction ?? (pose.serpentCast || pose.kharokCast || pose.regentCast ? 'cast' : pose.action)), pose.frame);
    }
    if (this.legacyVharok) this.drawLegacyVharok(this.legacyVharok, actor, pose);
    if (actor.monster === 'skarr') {
      const overlayAction = pose.action === 'attack' ? (pose.kharokCast ? 'slam-trail' : 'attack-trail') : null;
      this.syncSkarrOverlay(actor, overlayAction, pose.frame);
    }
    this.syncSkillFx(actor, pose, ax, ay, now);

    const troopClass = hasBlenderKit(actor.anim.id) ? actor.anim.id : actor.id.replace(/-\d+$/, '');
    let weaponOverlayActive = false;

    if (this.handGear && actor.merchant) {
      const mAction = pose.merchantSkillClip === 'appraise-weakness' ? 'appraise-weakness' : pose.action;
      const frameMeta = MERCHANT_FRAMES[pose.direction][mAction]?.[pose.index];
      const ovKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, mAction);
      const gearKey = ovKey ?? merchantHandGearKey(mAction);
      this.handGear.setVisible(true).setTexture(gearKey, pose.frame);
      const bodyIdx = this.container.getIndex(this.body);
      const targetIdx = frameMeta?.behindBody ? bodyIdx : bodyIdx + 1;
      this.container.moveTo(this.handGear, targetIdx);
      this.syncGreedCoating(actor, pose.direction, frameMeta, ax, ay, now);
      if (this.merchantAccent) {
        const accentKey = pose.merchantSkillClip === 'appraise-weakness' ? MERCHANT_APPRAISAL_TAG_KEY
          : pose.merchantSkillClip === 'coin-burst' && !ovKey ? MERCHANT_AXE_GOLD_GLOW_KEY : null;
        this.merchantAccent.setVisible(accentKey !== null);
        if (accentKey) this.merchantAccent.setTexture(accentKey, pose.frame);
      }
    }
    if (this.handGear && this.nockedArrow && actor.archer) {
      const skill = actor.attack?.skillId;
      const layer = skill === 'archer-horizon-piercer' ? 'archer-ironwood' : 'archer-bow';
      const gear = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, pose.action)
        ?? sheetKey(layer, pose.action);
      this.handGear.setVisible(!(actor.state === 'idle' && actor.archerRetreat)).setTexture(gear, pose.frame);
      const draw = pose.action === 'attack' && pose.index === ARCHER_PROJECTILE.drawIndex;
      this.nockedArrow.setVisible(draw);
      if (draw) {
        const { nock, drawTip } = ARCHER_PROJECTILE.sockets[actor.facing];
        const effect = skill === 'archer-horizon-piercer' ? ARCHER_FX['piercing-shot']
          : skill === 'archer-predators-tether' ? ARCHER_FX['pinning-shot'] : null;
        const key = skill === 'archer-horizon-piercer' ? 'archer-piercing-arrow'
          : skill === 'archer-predators-tether' ? 'archer-pinning-arrow' : 'archer-arrow';
        const frostArrow = key === 'archer-piercing-arrow' ? getWeaponEffect(actor.equippedWeaponId, 'piercing-arrow') : undefined;
        const fx = frostArrow && this.scene.textures.exists(frostArrow.key) ? frostArrow : SKILL_PROJECTILES[key].fx;
        const pivot = effect?.nockPivot ?? ARCHER_PROJECTILE.nockPivot;
        this.nockedArrow.setTexture(fx.key, 0)
          .setOrigin(pivot.x / fx.frameSize.width, pivot.y / fx.frameSize.height)
          .setPosition((nock.x - actor.anim.groundAnchor.x) * this.scale, (nock.y - actor.anim.groundAnchor.y) * this.scale)
          .setRotation(Math.atan2(drawTip.y - nock.y, drawTip.x - nock.x));
      }
    } else if (this.handGear && actor.ninja) {
      const act = pose.ninjaSkillClip ?? pose.action;
      const gearKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, act) ?? ninjaHandGearKey(act);
      this.handGear.setVisible(true).setTexture(gearKey, pose.frame);
    } else if (this.handGear && actor.brawler) {
      const act = pose.brawlerSkillClip ?? pose.action;
      const gearKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, act) ?? brawlerBracerKey(act);
      this.handGear.setVisible(true).setTexture(gearKey, pose.frame);
      if (actor.attack?.skillId === 'brawler-heaven-shattering-fist' && pose.action === 'attack') {
        const socket = brawlerPunchSocket(pose.direction, pose.index);
        this.spellOrigin = { x: ground.x + (socket.x - ax) * this.scale, y: ground.y + (socket.y - ay) * this.scale };
      } else this.spellOrigin = null;
    } else if (this.handGear && actor.crusader) {
      const act = pose.crusaderSkillClip ?? pose.action;
      const mainKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, act, false) ?? crusaderMaceKey(act);
      const offKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, act, true) ?? crusaderShieldKey(act);
      this.handGear.setVisible(true).setTexture(mainKey, pose.frame);
      this.offHandGear?.setVisible(true).setTexture(offKey, pose.frame);
    } else if (this.handGear && actor.gunner) {
      const act = pose.gunnerSkillClip ?? pose.action;
      const gearKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, act) ?? gunnerCarbineKey(act);
      this.handGear.setVisible(true).setTexture(gearKey, pose.frame);
      const facing = pose.direction;
      if (facing === 'se' || facing === 'sw') {
        const muzzle = GUNNER_GRIPS[act].grips[facing][pose.index]?.muzzle;
        this.spellOrigin = muzzle ? {
          x: ground.x + (muzzle.x - ax) * this.scale,
          y: ground.y + (muzzle.y - ay) * this.scale,
        } : null;
      } else {
        this.spellOrigin = null;
      }
    } else if (this.handGear && actor.reaper) {
      const act = pose.reaperSkillClip ?? pose.action;
      const gearKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, act) ?? reaperScytheKey(act);
      this.handGear.setVisible(true).setTexture(gearKey, pose.frame);
    } else if (this.handGear && this.offHandGear && actor.samurai) {
      const act = pose.samuraiAction ?? (pose.action === 'attack' ? 'attack-main' : pose.action);
      const main = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, act) ?? samuraiMainKatanaKey(act);
      const off = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, act, true) ?? samuraiOffKatanaKey(act);
      const guard = actor.bladeReversal && actor.hp > 0 && this.scene.textures.exists(SAMURAI_REVERSAL_GUARD.key);
      this.handGear.setVisible(!guard).setTexture(main, pose.frame);
      this.offHandGear.setVisible(!guard).setTexture(off, pose.frame);
      if (guard && !this.samuraiGuard) {
        const fx = SAMURAI_REVERSAL_GUARD;
        this.samuraiGuard = this.scene.add.sprite(0, -17 * this.scale, fx.key)
          .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height)
          .setScale(this.scale);
        this.container.add(this.samuraiGuard);
      }
      this.samuraiGuard?.setVisible(!!guard).setFrame(actor.anim.rowOrder.indexOf(pose.direction));
      const topHand = SAMURAI_CLIP_META[act].sockets[pose.direction][pose.index].drawOrder[1];
      this.container.moveTo(topHand === 'main' ? this.handGear : this.offHandGear, this.container.getIndex(this.body) + 2);
    } else if (this.handGear && actor.dragoon) {
      const act = pose.dragoonSkillClip ?? pose.action;
      const gearKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, act) ?? dragoonHalberdKey(act);
      this.handGear.setVisible(true).setTexture(gearKey, pose.frame);
      const tip = dragoonHalberdTip(act, pose.direction, pose.index);
      this.spellOrigin = tip ? { x: ground.x + (tip.x - ax) * this.scale, y: ground.y + (tip.y - ay) * this.scale } : null;
    } else if (this.handGear && actor.fencer) {
      const act = (pose.fencerSkillClip ?? pose.action) as FencerAction;
      const gearKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, act) ?? fencerHandGearKey(act);
      this.handGear.setVisible(true).setTexture(gearKey, pose.frame);
      // Blender already masked the hidden portion of the blade.
      const socket = FENCER_FRAMES[pose.direction]?.[act]?.[pose.index];
      const tip = socket?.bladeTip ?? socket?.rightPalm;
      this.spellOrigin = tip ? { x: ground.x + (tip.x - ax) * this.scale, y: ground.y + (tip.y - ay) * this.scale } : null;
    } else if (this.handGear && actor.alchemist) {
      const act = pose.alchemistSkillClip ?? pose.action;
      const gearKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, act) ?? alchemistFlaskKey(act);
      this.handGear.setVisible(true).setTexture(gearKey, pose.frame);
      // Flasks leave from the release socket; between throws the palm stands in.
      const socket = act === 'experimental-elixir' ? undefined : ALCHEMIST_CLIP_META[act].sockets[pose.direction]?.[pose.index];
      const flash = (actor.experimentalElixirUntilMs ?? 0) - now;
      if (flash > 6900 && flash <= 8000) {
        this.handGear.setTint([0xffdc78, 0xfff1ad, 0xffffff, 0xffeb8c][Math.floor((8000 - flash) / 90) % 4]);
      } else {
        this.handGear.clearTint();
      }
      const at = socket?.spellOrigin ?? socket?.rightPalm;
      if (at) {
        this.spellOrigin = {
          x: ground.x + (at.x - ax) * this.scale,
          y: ground.y + (at.y - ay) * this.scale,
        };
      }
    }
    if (this.handGear && actor.rogue) {
      const actionKey = rogueClip ?? pose.action;
      const frameMeta = ROGUE_FRAMES[pose.direction][actionKey]?.[rogueOffFrame?.index ?? pose.index];
      const showGear = frameMeta ? frameMeta.visible : true;
      const crossed = actor.attack?.skillId === 'rogue-killing-intent' && actor.hp > 0
        && this.scene.textures.exists(KILLING_INTENT_DAGGERS.key);
      this.handGear.setVisible(showGear && !crossed);
      if (crossed && !this.intentDaggers) {
        const fx = KILLING_INTENT_DAGGERS;
        this.intentDaggers = this.scene.add.sprite(0, -18 * this.scale, fx.key)
          .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height).setScale(this.scale);
        this.container.add(this.intentDaggers);
      }
      this.intentDaggers?.setFrame(actor.anim.rowOrder.indexOf(pose.direction)).setVisible(!!crossed);
      if ((actor.killingIntentUntilMs ?? 0) > now) {
        this.handGear.setTint([0x6aff9e, 0xaaffbc, 0x83f6a7][Math.floor(now / 100) % 3]);
      } else this.handGear.clearTint();
      if (showGear) {
        const gearKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, actionKey) ?? rogueHandGearKey(actionKey);
        this.handGear.setTexture(gearKey, rogueFrame);
        // Each dagger's body occlusion is already baked into the combined sheet.
        this.container.moveAbove(this.handGear, this.body);
      }
    }
    if (this.handGear && actor.bard) {
      const actionKey = pose.bardSkillClip ?? pose.action;
      const frameMeta = BARD_FRAMES[pose.direction][actionKey]?.[pose.index];
      const showGear = frameMeta ? frameMeta.visible : true;
      this.handGear.setVisible(showGear);
      if (showGear) {
        const gearKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, actionKey) ?? bardHandGearKey(actionKey);
        this.handGear.setTexture(gearKey, pose.frame);
        const bodyIdx = this.container.getIndex(this.body);
        const targetIdx = frameMeta?.behindBody ? bodyIdx : bodyIdx + 1;
        this.container.moveTo(this.handGear, targetIdx);
      }
      if (frameMeta?.spellOrigin) {
        this.spellOrigin = {
          x: ground.x + (frameMeta.spellOrigin.x - ax) * this.scale,
          y: ground.y + (frameMeta.spellOrigin.y - ay) * this.scale,
        };
      }
    }
    if (!isLanternClass(actor.anim.id) && actor.anim !== AEGIS_SAGE_ANIM && !actor.merchant && !actor.ninja && !actor.brawler && !actor.crusader && !actor.gunner && !actor.archer && !actor.reaper && !actor.dragoon && !actor.fencer && !actor.samurai && !actor.alchemist && !actor.rogue && !actor.bard) {
      const actionKey = pose.skillClip ?? pose.action;
      const ovKey = resolveWeaponOverlayKey(actor.equippedWeaponId, troopClass, actionKey)
        ?? (actor.caster ? sheetKey(actor.caster + '-wand', pose.action) : null);
      if (ovKey && this.scene.textures.exists(ovKey)) {
        if (!this.handGear) {
          const { width, height } = actor.anim.frameSize;
          this.handGear = this.scene.add
            .sprite(0, 0, ovKey, pose.frame)
            .setOrigin(ax / width, ay / height)
            .setScale(this.scale);
          this.container.addAt(this.handGear, this.container.getIndex(this.body) + 1);
        } else {
          this.handGear.setVisible(true).setTexture(ovKey, pose.frame);
        }
        weaponOverlayActive = true;
      } else if (this.handGear) {
        this.handGear.setVisible(false);
      }
    }

    this.swordSlashSheen?.setVisible(false);
    if (actor.basicSkillId === 'warden-sword-swing') this.spellOrigin = null;
    let gripLocal: { x: number; y: number } | null = null;
    if (this.weapon && this.grips) {
      const grip = skillGrip ?? resolveGrip(this.grips, pose);
      const def = this.weaponDef!;
      gripLocal = { x: (grip.x - ax) * this.scale, y: (grip.y - ay) * this.scale };
      // Caster grips may mirror the wand: flip the art and its pivot, then rotate.
      const flip = grip.flipX === true;
      const px = flip ? def.width - def.pivot.x : def.pivot.x;
      this.weapon.setFlipX(flip).setOrigin(px / def.width, def.pivot.y / def.height)
        .setVisible(!weaponOverlayActive && grip.visible !== false)
        .setPosition(gripLocal.x, gripLocal.y)
        .setAngle(grip.angleDegrees);
      if (actor.caster) {
        if (grip.behindBody) this.container.moveBelow(this.weapon, this.body);
        else this.container.moveAbove(this.weapon, this.body);
      }
      if (actor.basicSkillId === 'warden-sword-swing' && (actor.swordSlashUntilMs ?? 0) > now
        && actor.hp > 0 && grip.visible !== false) {
        const layer = weaponOverlayActive && this.handGear ? this.handGear : this.weapon;
        const length = (weaponOverlayActive ? getWeaponVisual(actor.equippedWeaponId)?.bladeLength : undefined)
          ?? def.width - def.pivot.x - 1;
        const angle = grip.angleDegrees * Math.PI / 180;
        const tip = (flip ? -1 : 1) * length * this.scale;
        if (pose.action === 'attack' && !pose.skillClip && pose.index === WARDEN_SWORD_SHEEN.referenceSword.index) {
          this.spellOrigin = { x: ground.x + gripLocal.x + Math.cos(angle) * tip,
            y: ground.y + gripLocal.y + Math.sin(angle) * tip };
        }
        this.syncSwordSlashSheen(actor, pose.direction, gripLocal, grip.angleDegrees + (flip ? 180 : 0), length, layer, now);
      }
      if (def.spellOrigin) {
        const ox = (flip ? def.width - def.spellOrigin.x : def.spellOrigin.x) - px;
        const oy = def.spellOrigin.y - def.pivot.y;
        const a = Phaser.Math.DegToRad(grip.angleDegrees);
        this.spellOrigin = {
          x: ground.x + gripLocal.x + (ox * Math.cos(a) - oy * Math.sin(a)) * this.scale,
          y: ground.y + gripLocal.y + (ox * Math.sin(a) + oy * Math.cos(a)) * this.scale,
        };
      }
    }

    if (actor.caster) {
      const at = CASTER_KITS[actor.caster].grips[pose.direction][pose.action][pose.index].spellOrigin;
      this.spellOrigin = { x: ground.x + (at.x - ax) * this.scale, y: ground.y + (at.y - ay) * this.scale };
    } else if (actor.ninja) {
      const at = pose.action === 'attack' && !pose.ninjaSkillClip
        ? blenderRows<{ projectileOrigin?: { x: number; y: number } }>('ninja', 'attack')[pose.direction][pose.index].projectileOrigin
        : undefined;
      this.spellOrigin = at ? { x: ground.x + (at.x - ax) * this.scale, y: ground.y + (at.y - ay) * this.scale } : null;
    }
    this.syncGuardianAngel(actor, pose, now);
    this.syncEmergencyRetreat(actor);
    if (actor.dragoon) this.syncDragoonSpirit(actor, pose, now);
    this.syncBodyEffects(actor, now);
    this.syncCastShadow(actor, pose, ground, lift);
    this.syncHitReaction(actor, now);
    this.hpBar.clear();
    const uiScale = Math.min(1, this.scale / ACTOR_SCALE);
    const isBoss = Boolean(actor.boss);
    const barY = (HEAD_TOP_Y - ay) * this.scale - Math.round((isBoss ? 12 : 8) * uiScale);
    const isCasting = actor.state !== 'dead'
      && actor.state === 'attack'
      && actor.attack !== null
      && actor.attack.castMs > 0
      && actor.attack.elapsedMs < actor.attack.castMs;
    const baseH = this.scale < ACTOR_SCALE ? 2 : 3;
    const h = isBoss ? baseH * 2 : baseH;
    const castBarOffset = isCasting ? h + 3 : 0;
    if (this.monsterLabel && this.monsterElementIcon) {
      const visible = actor.state !== 'dead' && actor.state !== 'gone';
      const labelY = barY - castBarOffset - (isBoss ? 4 : 3);
      this.monsterLabel.setVisible(visible).setY(labelY);
      this.monsterElementIcon.setVisible(visible).setY(labelY - Math.round(this.monsterLabel.height / 2));
    }
    if (actor.state !== 'dead') {
      const baseW = this.scale < ACTOR_SCALE ? 18 : 26;
      const w = isBoss ? Math.round(baseW * 2.1) : baseW;
      const frac = actor.hp / actor.stats.maxHp;
      if (isBoss) {
        this.hpBar.fillStyle(0xf5c451, 0.9).fillRect(-w / 2 - 2, barY - 2, w + 4, h + 4);
      }
      this.hpBar.fillStyle(0x07080c, 0.85).fillRect(-w / 2 - 1, barY - 1, w + 2, h + 2);
      const fillCol = hpColor ?? (actor.team === 'hero' ? 0x50C878 : isBoss ? 0xe84855 : 0xFF2400);
      this.hpBar.fillStyle(fillCol, 1).fillRect(-w / 2, barY, Math.round(w * frac), h);
      const maxMp = actor.stats.maxMp ?? 0;
      if (maxMp > 0) {
        const mpH = this.scale < ACTOR_SCALE ? 1 : 2;
        const mpBarY = barY + h + 2;
        const mpFrac = Phaser.Math.Clamp(actor.mp / maxMp, 0, 1);
        this.hpBar.fillStyle(0x07080c, 0.85).fillRect(-w / 2 - 1, mpBarY - 1, w + 2, mpH + 2);
        this.hpBar.fillStyle(0x4ea3ff, 1).fillRect(-w / 2, mpBarY, Math.round(w * mpFrac), mpH);
      }
      if (isCasting && actor.attack) {
        const castFrac = Phaser.Math.Clamp(actor.attack.elapsedMs / actor.attack.castMs, 0, 1);
        const castBarY = barY - castBarOffset;
        const castColor = pose.regentCast || actor.attack.vharokCast || actor.attack.vharokPhaseTransition ? 0xb15cff
          : actor.attack.absoluteZero || actor.attack.skillId === 'wizard-storm-rain' || actor.attack.serpentCast?.element === 'ice'
            ? 0x5cc8ff : 0xf49838;
        this.hpBar.fillStyle(0x07080c, 0.85).fillRect(-w / 2 - 1, castBarY - 1, w + 2, h + 2);
        this.hpBar.fillStyle(castColor, 1).fillRect(-w / 2, castBarY, Math.round(w * castFrac), h);
      }
    }
    this.skillIcon?.sync(
      actor,
      this.container.x,
      this.container.y + barY - castBarOffset - (SKILL_ICON_GAP + SKILL_ICON_SIZE / 2) * this.skillIcon.scale,
      now,
      fighting,
    );
    const grimY = barY - castBarOffset - (this.monsterLabel?.visible ? (isBoss ? 19 : 16) : (isBoss ? 10 : 8));
    this.syncGrimBadge(actor, now, grimY, uiScale);
    this.syncCrimsonEclipseBadge(actor, now, grimY, uiScale);

    this.debug.clear();
    if (showDebug) {
      const { width, height } = actor.anim.frameSize;
      this.debug.lineStyle(1, 0x60d0ff, 0.6)
        .strokeRect(-ax * this.scale, -ay * this.scale, width * this.scale, height * this.scale);
      this.debug.lineStyle(1, 0xff4060, 1).lineBetween(-4, 0, 4, 0).lineBetween(0, -4, 0, 4);
      if (gripLocal) this.debug.fillStyle(0x40ff80, 1).fillRect(gripLocal.x - 1, gripLocal.y - 1, 2, 2);
    }
  }

  private syncSwordSlashSheen(actor: Combatant, facing: PoseFrame['direction'], grip: { x: number; y: number },
    angle: number, length: number, weapon: Phaser.GameObjects.Sprite, now: number): void {
    const fx = FX.swordSlashSheen;
    if (!this.scene.textures.exists(fx.key)) return;
    if (!this.swordSlashSheen) {
      this.swordSlashSheen = this.scene.add.sprite(0, 0, fx.key)
        .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height);
      this.container.add(this.swordSlashSheen);
    }
    const times = WARDEN_SWORD_SHEEN.durationMs;
    const { first, last } = WARDEN_SWORD_SHEEN.loop;
    const intro = first * times[0];
    const loop = (last - first + 1) * times[first];
    const elapsed = Math.max(0, now - actor.swordSlashUntilMs! + SWORD_SLASH_COMBAT.durationMs);
    const local = elapsed < intro ? elapsed : intro + (elapsed - intro) % loop;
    const frame = frameAt({ framesPerDirection: fx.frameCount, durationMs: times, playback: 'once' }, local);
    const row = WARDEN_SWORD_SHEEN.rows.indexOf(facing);
    this.swordSlashSheen.setVisible(true).setFrame(row * fx.frameCount + frame)
      .setPosition(grip.x, grip.y).setAngle(angle - WARDEN_SWORD_SHEEN.referenceSword.angles[facing])
      .setScale(this.scale * length / WARDEN_SWORD_SHEEN.referenceSword.bladeTipFromHilt.x);
    this.container.moveAbove(this.swordSlashSheen, weapon);
  }

  private syncGreedCoating(actor: Combatant, facing: PoseFrame['direction'],
    sockets: (typeof MERCHANT_FRAMES)['se']['idle'][number] | undefined, ax: number, ay: number, now: number): void {
    const expiry = actor.greedCoatUntilMs ?? 0;
    const fx = FX.greedWrap;
    if (now >= expiry || actor.hp <= 0 || !sockets?.leadGrip || !sockets.strikeTip
      || !this.handGear || !this.scene.textures.exists(fx.key)) {
      this.greedCoating?.setVisible(false);
      return;
    }
    const { leadGrip, strikeTip } = sockets;
    const reference = MERCHANT_GREED_WRAP.referencePose.sockets[facing];
    const dx = strikeTip.x - leadGrip.x, dy = strikeTip.y - leadGrip.y;
    const baseX = reference.strikeTip.x - reference.leadGrip.x;
    const baseY = reference.strikeTip.y - reference.leadGrip.y;
    if (dx === 0 && dy === 0) {
      this.greedCoating?.setVisible(false);
      return;
    }
    if (!this.greedCoating) {
      this.greedCoating = this.scene.add.sprite(0, 0, fx.key)
        .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height);
      this.container.add(this.greedCoating);
    }
    const times = MERCHANT_GREED_WRAP.durationMs;
    const { first, last } = MERCHANT_GREED_WRAP.loops.edgeSheen;
    const introMs = times.slice(0, first).reduce((sum, ms) => sum + ms, 0);
    const loopMs = times.slice(first, last + 1).reduce((sum, ms) => sum + ms, 0);
    const elapsed = Math.max(0, now - expiry + SKILL_TUNING.greedIsGood.coatDurationMs);
    const local = elapsed < introMs ? elapsed : introMs + ((elapsed - introMs) % loopMs);
    const index = frameAt({ framesPerDirection: fx.frameCount, durationMs: times, playback: 'once' }, local);
    const row = MERCHANT_GREED_WRAP.rows.indexOf(facing);
    this.greedCoating.setVisible(true).setFrame(row * fx.frameCount + index)
      .setPosition((leadGrip.x - ax) * this.scale, (leadGrip.y - ay) * this.scale)
      .setRotation(Math.atan2(dy, dx) - Math.atan2(baseY, baseX))
      .setScale(this.scale * Math.hypot(dx, dy) / Math.hypot(baseX, baseY));
    this.container.moveAbove(this.greedCoating, this.handGear);
  }

  private resetPoseSprites(): void {
    for (const sprite of [this.body, this.handGear, this.offHandGear, this.previewWeapon, this.merchantAccent]) {
      sprite?.setPosition(0, 0).setRotation(0).setScale(this.scale).setAlpha(1);
    }
    this.weapon?.setScale(this.scale).setAlpha(1);
    this.nockedArrow?.setScale(this.scale).setAlpha(1);
  }

  private syncEmergencyRetreat(actor: Combatant): void {
    const retreat = actor.emergencyRetreat;
    if (!retreat || actor.hp <= 0) return;
    const { profile } = retreat;
    const phase = retreatProgress(retreat);
    const east = retreat.facing === 'se' || retreat.facing === 'ne';
    const sideways = east ? -1 : 1;
    const lift = profile.mode === 'vault' ? Math.sin(phase * Math.PI) * 12 * this.scale : 0;
    const turn = profile.mode === 'roll' ? sideways * phase * Math.PI * 2 : 0;
    const lean = profile.mode === 'slide' || profile.mode === 'roll' ? .12 * Math.sin(phase * Math.PI) : 0;
    const opacity = profile.mode === 'teleport' ? (phase === 0 || phase === 1 ? 1 : 0)
      : profile.theme === 'wraith' || profile.theme === 'shadow' ? (phase > 0 && phase < 1 ? .48 : 1) : 1;
    const sprites = [this.body, this.weapon, this.handGear, this.offHandGear, this.previewWeapon, this.merchantAccent, this.greedCoating, this.swordSlashSheen, this.nockedArrow];
    for (const sprite of sprites) {
      if (!sprite) continue;
      const { x, y, rotation, scaleX, scaleY, alpha, visible } = sprite;
      this.retreatPoseRestores.push(() => sprite.setPosition(x, y).setRotation(rotation)
        .setScale(scaleX, scaleY).setAlpha(alpha).setVisible(visible));
      const pivot = -12 * this.scale;
      const dy = y - pivot;
      sprite.setPosition(x * Math.cos(turn) - dy * Math.sin(turn),
        pivot + x * Math.sin(turn) + dy * Math.cos(turn) - lift)
        .setRotation(rotation + turn).setScale(scaleX, scaleY * (1 - lean)).setAlpha(alpha * opacity);
      if (profile.theme === 'petals' && sprite !== this.body && phase > 0 && phase < 1) sprite.setVisible(false);
    }
  }

  private syncGuardianAngel(actor: Combatant, pose: PoseFrame, now: number): void {
    const remaining = (actor.guardianAngelUntilMs ?? 0) - now;
    const fx = GUARDIAN_ANGEL_WINGS;
    if (remaining <= 0 || actor.hp <= 0 || actor.exitPath || actor.state === 'leaving' || !this.scene.textures.exists(fx.key)) {
      this.guardianWings?.setVisible(false);
      return;
    }
    if (!this.guardianWings) {
      this.guardianWings = this.scene.add.sprite(0, 0, fx.key)
        .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height);
      this.container.addAt(this.guardianWings, this.container.getIndex(this.body));
    }
    const elapsed = skillStatusEffect('priest-guardian-angel').durationMs - remaining;
    const frame = Math.floor(Math.max(0, elapsed) / fx.frameMs);
    const poseFrame = frame < 5 ? frame : 5 + ((frame - 5) % (fx.frameCount - 5));
    const east = pose.direction === 'se' || pose.direction === 'ne';
    this.guardianWings.setVisible(true).setAlpha(Math.min(0.89, remaining / 700))
      .setPosition((east ? -2 : 2) * this.scale, -Math.min(25, actor.anim.groundAnchor.y * 0.48) * this.scale)
      .setScale(this.scale).setFrame(['se', 'sw', 'nw', 'ne'].indexOf(pose.direction) * fx.frameCount + poseFrame);
  }

  private syncDragoonSpirit(actor: Combatant, pose: PoseFrame, now: number): void {
    const untilMs = actor.dragonsSpiritUntilMs ?? 0;
    const clip = pose.dragoonSkillClip ?? pose.action;
    if (actor.hp <= 0 || actor.state === 'leaving' || untilMs <= now || clip === 'death') {
      this.dragoonSpiritWings?.setVisible(false);
      return;
    }

    const fx = DRAGOON_SPIRIT_WINGS;
    const socket = dragoonWingSockets[clip][pose.direction][pose.index];
    if (!socket || !this.scene.textures.exists(fx.key)) return;
    if (!this.dragoonSpiritWings) {
      this.dragoonSpiritWings = this.scene.add.sprite(0, 0, fx.key).setAlpha(0.76);
      this.container.addAt(this.dragoonSpiritWings, this.container.getIndex(this.body));
    }
    const row = actor.anim.rowOrder.indexOf(socket.facing as PoseFrame['direction']);
    const age = Math.max(0, now - (untilMs - skillStatusEffect('dragoon-dragons-spirit').durationMs));
    const elapsedFrames = Math.floor(age / fx.frameMs);
    const loopStart = 4;
    const index = elapsedFrames < loopStart ? elapsedFrames
      : loopStart + ((elapsedFrames - loopStart) % (fx.frameCount - loopStart));
    const wingRootX = fx.origin.x + (socket.facing.endsWith('e') ? 4 : -4);
    const wingRootY = fx.origin.y - 30;
    const anchor = actor.anim.groundAnchor;
    this.dragoonSpiritWings.setVisible(true)
      .setOrigin(wingRootX / fx.frameSize.width, wingRootY / fx.frameSize.height)
      .setPosition((socket.x - anchor.x) * this.scale, (socket.y - anchor.y) * this.scale)
      .setScale(this.scale * 0.78)
      .setFrame(row * fx.frameCount + index);
  }

  private syncBodyEffects(actor: Combatant, now: number): void {
    if (actor.reaper) {
      const atk = actor.attack;
      const phase = atk?.deathArrival && !atk.hitApplied ? atk.elapsedMs / atk.impactMs : 1;
      const opacity = phase < 0.2 ? Math.max(0, 1 - phase / 0.2)
        : phase < 0.75 ? 0 : Math.min(1, (phase - 0.75) * 4);
      this.body.setAlpha(opacity);
      this.handGear?.setAlpha(opacity);
    }
    if (actor.rogue) {
      const hidden = (actor.thousandCutsHiddenUntilMs ?? 0) > now && actor.hp > 0;
      const alpha = hidden ? 0 : 1;
      this.body.setAlpha(alpha);
      this.handGear?.setAlpha(alpha);
      this.offHandGear?.setAlpha(alpha);
      this.shadow.setAlpha(alpha);
    }
    if (actor.fencer) {
      const hidden = (actor.starpointHiddenUntilMs ?? 0) > now && actor.hp > 0;
      const alpha = hidden ? 0 : 1;
      this.body.setAlpha(alpha);
      this.handGear?.setAlpha(alpha);
      this.shadow.setAlpha(alpha);
    }
    const isRaijin = actor.samurai && this.body.texture.key.startsWith('raijin-samurai-');
    const petalActive = (actor.petalTempestUntilMs ?? 0) > now && actor.hp > 0;
    const raijinVisible = isRaijin && actor.hp > 0 && this.body.alpha > 0;
    if (raijinVisible) {
      this.updateRaijinAura(actor, actor.facing, now, petalActive);
    } else if (this.raijinOutline.length || this.raijinSparks) {
      for (const sprite of this.raijinOutline) sprite.destroy();
      this.raijinOutline = [];
      this.raijinSparks?.destroy();
      this.raijinSparks = undefined;
    }
    if (petalActive && !isRaijin) {
      if (!this.samuraiOutline.length) {
        this.samuraiOutline = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([x, y]) => {
          const sprite = this.scene.add.sprite(x, y, this.body.texture.key, this.body.frame.name)
            .setTintFill(0xb3475d).setAlpha(.7);
          this.container.addAt(sprite, this.container.getIndex(this.body));
          return sprite;
        });
      }
      for (const sprite of this.samuraiOutline) {
        sprite.setTexture(this.body.texture.key, this.body.frame.name).setScale(this.body.scaleX, this.body.scaleY)
          .setOrigin(this.body.originX, this.body.originY).setFlip(this.body.flipX, this.body.flipY);
      }
    } else if (this.samuraiOutline.length) {
      for (const sprite of this.samuraiOutline) sprite.destroy();
      this.samuraiOutline = [];
    }
    if (actor.bloodPact && actor.bloodPact.untilMs > now && actor.hp > 0) {
      const beat = Math.floor((actor.bloodPact.untilMs - now) / 125) % 4;
      const channel = [82, 112, 157, 112][beat];
      this.handGear?.setTint(Phaser.Display.Color.GetColor(255, channel, channel));
      this.grimTint = true;
    } else if (actor.grimReaper && actor.grimReaper.untilMs > now && actor.hp > 0) {
      const strength = Math.max(0, (actor.hp / actor.stats.maxHp - .2) / .8);
      const tint = Phaser.Display.Color.GetColor(255, Math.round(255 - 105 * strength), Math.round(255 - 92 * strength));
      this.handGear?.setTint(tint);
      this.grimTint = true;
    } else if (this.grimTint) {
      this.handGear?.clearTint();
      this.grimTint = false;
    }
  }

  private drawLegacyVharok(reference: LegacyVharok, actor: Combatant, pose: PoseFrame): void {
    const { action, direction } = pose;
    let elapsed = action === 'walk' ? actor.walkMs : actor.stateMs;
    if (action === 'attack' && actor.attack) {
      const clip = reference.clip(action, direction);
      elapsed = actor.attack.elapsedMs / Math.max(1, actor.attack.lengthMs) * clip.frames.length * clip.intervalMs;
    }
    const index = reference.frameAt(action, direction, elapsed);
    const key = `local-vharok-reference-${action}-${direction}-${index}`;
    if (!this.scene.textures.exists(key)) {
      const canvas = document.createElement('canvas');
      const { frameSize, groundAnchor } = actor.anim;
      canvas.width = frameSize.width;
      canvas.height = frameSize.height;
      reference.draw(canvas.getContext('2d')!, action, direction, index, groundAnchor.x, groundAnchor.y);
      this.scene.textures.addCanvas(key, canvas);
    }
    this.body.setTexture(key);
  }

  private syncSkarrOverlay(actor: Combatant, action: 'attack-trail' | 'slam-trail' | 'hit-chips' | null, frame: number): void {
    const key = action ? sheetKey(this.sheetId, action) : null;
    if (key && this.scene.textures.exists(key)) {
      if (!this.skarrOverlay) {
        const { width, height } = actor.anim.frameSize;
        this.skarrOverlay = this.scene.add.sprite(0, 0, key, 0)
          .setOrigin(actor.anim.groundAnchor.x / width, actor.anim.groundAnchor.y / height)
          .setScale(this.scale);
        this.container.addAt(this.skarrOverlay, this.container.getIndex(this.body) + 1);
      }
      this.skarrOverlay.setVisible(true).setTexture(key, frame);
    } else {
      this.skarrOverlay?.setVisible(false);
    }
  }

  /** Split-second blinding white flash + subtle squash/stretch + visual-only knockback on hit. */
  private syncHitReaction(actor: Combatant, now: number): void {
    const react = this.hitReaction;
    if (!react) return;
    const elapsed = now - react.atMs;
    const flashMs = react.critical ? 105 : 90;
    // Use the authored flinch while idle. Attacks and movement keep their own poses.
    const isVharok = actor.monster === 'abyssal-reaper';
    const isSkarr = actor.monster === 'skarr';
    const hurtClip = ((isVharok && !this.legacyVharok) || isSkarr) && this.lastPose?.action === 'idle'
      ? (actor.anim.clips as Record<string, ClipDef | undefined>).hurt
      : undefined;
    const reactMs = hurtClip ? clipLengthMs(hurtClip) : react.critical ? 175 : 140;
    if (elapsed < 0 || elapsed >= reactMs) {
      this.hitReaction = null;
      return;
    }
    if (hurtClip) {
      const row = actor.anim.rowOrder.indexOf(actor.facing);
      const frame = row * hurtClip.framesPerDirection + frameAt(hurtClip, elapsed);
      this.body.setTexture(sheetKey(this.sheetId, 'hurt'), frame);
      if (isSkarr) this.syncSkarrOverlay(actor, 'hit-chips', frame);
      return;
    }
    const t = elapsed / reactMs;
    const amp = Math.sin(t * Math.PI) * (1 - t * 0.45);
    const bossScale = actor.boss || (actor.anim.footprintTiles ?? 1) > 1 ? 0.45 : 1;
    const squash = isVharok ? 0 : (react.critical ? 0.16 : 0.12) * bossScale * amp;
    const knockPx = (react.critical ? 5 : 3.5) * bossScale * Math.min(1, this.scale / ACTOR_SCALE) * amp;
    const ox = react.dirX * knockPx;
    const oy = react.dirY * knockPx;
    const flash = elapsed < flashMs;
    const sprites = [this.body, this.weapon, this.handGear, this.offHandGear, this.previewWeapon, this.merchantAccent, this.swordSlashSheen, this.nockedArrow];
    for (const sprite of sprites) {
      if (!sprite || !sprite.visible) continue;
      const { x, y, scaleX, scaleY, isTinted, tintTopLeft, tintFill } = sprite;
      this.retreatPoseRestores.push(() => {
        sprite.setPosition(x, y).setScale(scaleX, scaleY);
        if (isTinted) {
          if (tintFill) sprite.setTintFill(tintTopLeft);
          else sprite.setTint(tintTopLeft);
        } else {
          sprite.clearTint();
        }
      });
      sprite.setPosition(x + ox, y + oy).setScale(scaleX * (1 + squash), scaleY * (1 - squash));
      if (flash) sprite.setTintFill(0xffffff);
    }
  }

  /** Skill effect overlays and the Lantern Guard shield, in the actor's container. */
  private syncSkillFx(actor: Combatant, pose: PoseFrame, ax: number, ay: number, now: number): void {
    const meta = WARDEN_SKILL_META;
    const guardScale = skillFxScale('warden-lantern-guard');
    const hasSkillClip = Boolean(
      pose.skillClip || pose.crusaderSkillClip || pose.merchantSkillClip || pose.reaperSkillClip
      || pose.rogueSkillClip || pose.brawlerSkillClip || pose.fencerSkillClip || pose.dragoonSkillClip
      || (pose.samuraiAction && pose.samuraiAction !== 'attack-main' && pose.samuraiAction !== 'attack-off')
      || (actor.attack?.skillId && actor.attack.skillId !== actor.basicSkillId),
    );
    const basicOverlayKey = actor.basicSkillId === 'rogue-dagger-slash' && actor.attack?.rogueBasicClip === 'attack-off'
      ? 'rogue-dagger-slash:off'
      : actor.basicSkillId === 'samurai-twin-katana' && pose.samuraiAction === 'attack-off'
        ? 'samurai-twin-katana:off'
        : actor.basicSkillId;
    const basicOverlay = !hasSkillClip && !actor.guard && pose.action === 'attack' && basicOverlayKey
      ? BASIC_SLASH_OVERLAYS[basicOverlayKey]
      : undefined;
    const effectScale = this.scale * (
      pose.skillClip ? skillFxScale(`warden-${pose.skillClip}`)
        : basicOverlay ? skillFxScale(actor.basicSkillId!)
        : guardScale
    );
    const effectOffset = basicOverlay ? basicOverlay.effectOffset : meta.effectOffset;
    let fxKey: string | null = null;
    let fxFrame = 0;
    if (pose.skillClip) {
      const custom = getWeaponEffect(actor.equippedWeaponId, pose.skillClip);
      fxKey = custom && this.scene.textures.exists(custom.key) ? custom.key : wardenSkillFxKey(pose.skillClip);
      fxFrame = pose.frame;
    } else if (actor.guard) {
      // Lantern Guard is an instant reaction: play its flash over the current pose.
      const clip = WARDEN_SKILL_CLIPS['lantern-guard'];
      const started = actor.guard.untilMs - SKILL_TUNING.lanternGuard.windowMs;
      let t = now - started;
      let idx = 0;
      while (idx < clip.framesPerDirection - 1 && t >= clip.durationMs[idx]) { t -= clip.durationMs[idx]; idx++; }
      const row = actor.anim.rowOrder.indexOf(actor.facing);
      fxKey = wardenSkillFxKey('lantern-guard');
      fxFrame = row * clip.framesPerDirection + idx;
    } else if (basicOverlay) {
      fxKey = basicOverlay.key;
      fxFrame = pose.frame;
    }
    if (fxKey && this.scene.textures.exists(fxKey)) {
      if (!this.skillFx) {
        this.skillFx = this.scene.add.sprite(0, 0, fxKey, 0).setOrigin(0, 0);
        this.container.addAt(this.skillFx, this.container.getIndex(this.hpBar));
      }
      this.skillFx.setVisible(true).setTexture(fxKey, fxFrame).setScale(effectScale)
        .setPosition((-ax + effectOffset.x) * effectScale, (-ay + effectOffset.y) * effectScale);
    } else {
      this.skillFx?.setVisible(false);
    }
    // The copper shield stays raised while the guard holds.
    if (actor.guard && this.scene.textures.exists(WARDEN_SHIELD_KEY)) {
      const frames = WARDEN_SKILL_GRIPS['lantern-guard'].frames[actor.facing];
      const place = frames[3]?.shield ?? frames.find((f) => f.shield)?.shield ?? null;
      if (place) {
        if (!this.guardShield) {
          this.guardShield = this.scene.add.image(0, 0, WARDEN_SHIELD_KEY)
            .setOrigin(meta.shield.pivot.x / 16, meta.shield.pivot.y / 20).setScale(this.scale * guardScale);
          this.container.add(this.guardShield);
        }
        this.guardShield.setVisible(true).setFlipX(place.flipX)
          .setPosition((place.x - ax) * this.scale, (place.y - ay) * this.scale);
        const bodyIndex = this.container.getIndex(this.body);
        this.container.moveTo(this.guardShield, place.behindBody ? bodyIndex : bodyIndex + 1);
      }
    } else {
      this.guardShield?.setVisible(false);
    }
  }

  get weaponId(): string | null {
    return this.weaponDef?.id ?? null;
  }

  /** Returns true when a world-space pointer coordinate hits this actor's body bounds. */
  containsWorldPoint(x: number, y: number): boolean {
    if (!this.container.visible) return false;
    return this.body.getBounds().contains(x, y);
  }

  /** Play the two-layer character level-up burst wrapped around this actor. */
  playLevelUp(): boolean {
    return this.levelUp.trigger(this.scene, this.container, this.body, this.hpBar, this.scale / ACTOR_SCALE);
  }

  /** Advance an active level-up burst by real frame delta. */
  stepLevelUp(deltaMs: number): void {
    this.levelUp.step(deltaMs);
  }

  /** Update the directional cast silhouette tint and effective alpha (biome + day/night). */
  setShadowStyle(color: number, alpha: number): void {
    this.castShadow.setStyle(color, alpha);
  }

  /** Hide or unhide the cast silhouette (e.g. when a scene hides or culls this actor). */
  setShadowVisible(visible: boolean): void {
    this.castShadow.setVisible(visible);
  }

  /** Mark whether this actor is culled off-screen so sync skips silhouette texture lookup. */
  setShadowCulled(culled: boolean): void {
    if (this.shadowCulled === culled) return;
    this.shadowCulled = culled;
    if (culled) this.castShadow.setVisible(false);
  }

  private syncCastShadow(actor: Combatant, pose: PoseFrame, ground: { x: number; y: number }, lift: number): void {
    let alpha = this.body.alpha;
    let visible = !this.shadowCulled && actor.state !== 'gone' && this.container.visible && this.body.visible;
    if (actor.state === 'dead') {
      const lastIdx = Math.max(1, actor.anim.clips.death.framesPerDirection - 1);
      const frac = Math.min(1, pose.index / lastIdx);
      alpha *= Math.max(0, 1 - frac);
      if (alpha <= 0.01) visible = false;
    }
    const liftScale = lift > 0 ? 1 - Math.min(0.2, lift / 120) : 1;
    if (lift > 0) alpha *= 1 - Math.min(0.35, lift / 80);
    const s = this.scale * liftScale;
    this.castShadow.sync({
      key: this.body.texture.key,
      frame: this.body.frame.name,
      x: ground.x,
      y: ground.y,
      originX: this.body.originX,
      originY: this.body.originY,
      scaleX: s,
      scaleY: s,
      flipX: this.body.flipX,
      visible,
      alpha,
    });
  }

  private syncGrimBadge(actor: Combatant, now: number, y: number, uiScale: number): void {
    let maxStacks = 0;
    if (actor.state !== 'dead' && actor.state !== 'gone' && actor.hp > 0 && actor.grimDebuffs) {
      for (const entry of actor.grimDebuffs.values()) {
        if (now < entry.untilMs && entry.stacks > maxStacks) maxStacks = entry.stacks;
      }
    }
    if (maxStacks <= 0) {
      this.grimBadge?.setVisible(false);
      this.grimLastStacks = 0;
      return;
    }
    if (!this.grimBadge) {
      this.grimSkull = this.scene.add.graphics();
      this.grimCountText = this.scene.add.text(5, 2, '', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#ffe8ec',
        stroke: '#1a0408',
        strokeThickness: 3,
      }).setOrigin(0, 0.5).setResolution(2);
      this.grimBadge = this.scene.add.container(0, y, [this.grimSkull, this.grimCountText]);
      this.container.add(this.grimBadge);
    }
    this.grimBadge.setVisible(true).setPosition(-3, Math.round(y)).setScale(Math.max(0.75, uiScale));
    if (maxStacks !== this.grimLastStacks && this.grimSkull && this.grimCountText) {
      this.grimLastStacks = maxStacks;
      const g = this.grimSkull;
      g.clear();
      const maxed = maxStacks >= 5;
      if (maxed) {
        // Subtle glowing crimson outline at max stacks (5).
        g.fillStyle(0xff2e52, 0.28).fillCircle(0, 0, 7.5);
        g.lineStyle(1.4, 0xff4d6d, 0.92).strokeCircle(0, 0, 5.8);
      } else {
        g.lineStyle(1, 0x2a050b, 0.9).strokeCircle(0, 0, 5.2);
      }
      // Dark crimson skull cranium & jaw.
      g.fillStyle(0x7c0b1e, 1).fillCircle(0, -1, 4.4);
      g.fillStyle(0x7c0b1e, 1).fillRect(-2.6, 1.5, 5.2, 2.8);
      // Subtle top highlight.
      g.fillStyle(0xc82844, 0.65).fillRect(-2, -4, 4, 1.2);
      // Eye sockets & nose cavity.
      g.fillStyle(0x160205, 1).fillRect(-2.4, -1.6, 1.7, 1.7);
      g.fillStyle(0x160205, 1).fillRect(0.7, -1.6, 1.7, 1.7);
      g.fillStyle(0x160205, 1).fillRect(-0.5, 0.6, 1, 1);
      // Jaw teeth dividers.
      g.fillStyle(0x160205, 1).fillRect(-1.2, 2.7, 0.7, 1.5);
      g.fillStyle(0x160205, 1).fillRect(0.5, 2.7, 0.7, 1.5);
      this.grimCountText.setText(String(maxStacks));
      this.grimCountText.setColor(maxed ? '#ff9eb0' : '#ffe8ec');
    }
  }

  private syncCrimsonEclipseBadge(actor: Combatant, now: number, y: number, uiScale: number): void {
    const alive = actor.reaper && actor.state !== 'dead' && actor.state !== 'gone' && actor.hp > 0;
    const awakeningRemMs = alive && actor.crimsonAwakeningUntilMs && now < actor.crimsonAwakeningUntilMs
      ? actor.crimsonAwakeningUntilMs - now : 0;
    const stacks = alive ? Math.max(0, actor.crimsonAwakeningStacks ?? 0) : 0;
    if (awakeningRemMs <= 0 && stacks <= 0) {
      this.crimsonEclipseBadge?.setVisible(false);
      this.crimsonEclipseKey = '';
      return;
    }
    if (!this.crimsonEclipseBadge) {
      this.crimsonEclipseIcon = this.scene.add.graphics();
      this.crimsonEclipseText = this.scene.add.text(6, 1, '', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#ffe8ec',
        stroke: '#1a0408',
        strokeThickness: 3,
      }).setOrigin(0, 0.5).setResolution(2);
      this.crimsonEclipseBadge = this.scene.add.container(0, y, [this.crimsonEclipseIcon, this.crimsonEclipseText]);
      this.container.add(this.crimsonEclipseBadge);
    }
    const xOffset = this.grimBadge?.visible ? 16 : -6;
    this.crimsonEclipseBadge.setVisible(true).setPosition(xOffset, Math.round(y)).setScale(Math.max(0.75, uiScale));
    const empowered = awakeningRemMs > 0;
    const label = empowered ? `${(awakeningRemMs / 1000).toFixed(1)}s` : `${stacks}/3`;
    const key = empowered ? `buff:${label}` : `stack:${stacks}`;
    if (key !== this.crimsonEclipseKey && this.crimsonEclipseIcon && this.crimsonEclipseText) {
      this.crimsonEclipseKey = key;
      const g = this.crimsonEclipseIcon;
      g.clear();
      if (empowered) {
        // Glowing crimson awakening orb.
        g.fillStyle(0xff2e52, 0.34).fillCircle(0, 0, 7.2);
        g.lineStyle(1.4, 0xff6b84, 0.95).strokeCircle(0, 0, 5.2);
        g.fillStyle(0xc41230, 1).fillCircle(0, 0, 4.2);
        g.fillStyle(0xffc2cd, 0.9).fillCircle(-1, -1, 1.6);
      } else {
        // Dark crimson eclipse crescent for cast stacks.
        g.lineStyle(1.1, 0xff4d6d, 0.85).strokeCircle(0, 0, 4.6);
        g.fillStyle(0x6e0a1a, 1).fillCircle(0, 0, 3.8);
        g.fillStyle(0x160205, 1).fillCircle(1.3, -0.4, 2.7);
      }
      this.crimsonEclipseText.setText(label);
      this.crimsonEclipseText.setColor(empowered ? '#ff9eb0' : '#ffe8ec');
    }
  }

  /** Live 60 FPS flowing neon-blue electric outline and crackling pixel sparks for Raijin Samurai. */
  private updateRaijinAura(actor: Combatant, direction: Combatant['facing'], now: number, stormOverdrive: boolean): void {
    const surge = !!actor.attack || stormOverdrive;
    const s = this.scale;
    const cardinals: readonly [number, number][] = [[-1, 0], [0, -1], [1, 0], [0, 1]];

    if (!this.raijinOutline.length) {
      const insertAt = this.container.getIndex(this.body);
      for (let i = 0; i < 6; i++) {
        const sprite = this.scene.add.sprite(0, 0, this.body.texture.key, this.body.frame.name)
          .setBlendMode(Phaser.BlendModes.ADD);
        this.container.addAt(sprite, insertAt);
        this.raijinOutline.push(sprite);
      }
    }

    const flowRate = surge ? 0.014 : 0.0055;
    const lowColor = stormOverdrive ? 0x8d6bff : 0x0080ff;
    const highColor = stormOverdrive ? 0xd8fcff : 0x5cf4ff;

    for (let i = 0; i < 4; i++) {
      const sprite = this.raijinOutline[i];
      const [ox, oy] = cardinals[i];
      const wave = 0.5 + 0.5 * Math.sin(now * flowRate - i * (Math.PI / 2));
      const tint = wave > 0.62 ? highColor : lowColor;
      const alpha = (surge ? 0.45 : 0.28) + wave * (surge ? 0.5 : 0.42);
      sprite.setTexture(this.body.texture.key, this.body.frame.name)
        .setPosition(ox * s, oy * s)
        .setScale(this.body.scaleX, this.body.scaleY)
        .setOrigin(this.body.originX, this.body.originY)
        .setFlip(this.body.flipX, this.body.flipY)
        .setTintFill(tint)
        .setAlpha(alpha);
    }

    // Two rising plasma wisps flowing upward off the silhouette.
    for (let w = 0; w < 2; w++) {
      const sprite = this.raijinOutline[4 + w];
      const period = surge ? 420 : 780;
      const frac = ((now + w * (period / 2)) % period) / period;
      const riseY = -(1 + frac * (surge ? 2.6 : 1.8)) * s;
      const driftX = Math.sin(now * 0.012 + w * 3.1) * 0.6 * s;
      const alpha = Math.sin(frac * Math.PI) * (surge ? 0.42 : 0.22);
      sprite.setTexture(this.body.texture.key, this.body.frame.name)
        .setPosition(driftX, riseY)
        .setScale(this.body.scaleX, this.body.scaleY)
        .setOrigin(this.body.originX, this.body.originY)
        .setFlip(this.body.flipX, this.body.flipY)
        .setTintFill(highColor)
        .setAlpha(alpha);
    }

    // Crisp 1px crackling pixel lightning arcs & sparks.
    if (!this.raijinSparks) {
      this.raijinSparks = this.scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
      this.container.add(this.raijinSparks);
    }
    this.container.moveAbove<Phaser.GameObjects.GameObject>(this.raijinSparks, this.offHandGear ?? this.handGear ?? this.body);
    const g = this.raijinSparks;
    g.clear();

    const tickMs = surge ? 60 : 115;
    const tick = Math.floor(now / tickMs);
    const rand = (salt: number) => {
      const n = Math.sin((tick * 127.1 + salt * 311.7) * 1.37) * 43758.5453;
      return n - Math.floor(n);
    };

    const faceX = direction === 'se' || direction === 'ne' ? 1 : -1;
    const arcCount = surge ? 3 : (rand(1) > 0.35 ? 1 : 0);
    const sparkCount = surge ? 5 : 2;
    const arcOuter = stormOverdrive ? 0x9b82ff : 0x22c8ff;
    const arcCore = 0xe6fdff;

    for (let a = 0; a < arcCount; a++) {
      // During combat surge, bias one arc forward toward the katana blades.
      const onBlade = surge && a === 0;
      let px = (onBlade ? faceX * (10 + rand(a * 13 + 2) * 12) : (rand(a * 13 + 2) - 0.5) * 20) * s;
      let py = (onBlade ? -(10 + rand(a * 13 + 3) * 16) : -(6 + rand(a * 13 + 3) * 26)) * s;
      const segs = surge ? 4 : 3;
      const pts: [number, number][] = [[Math.round(px), Math.round(py)]];
      for (let k = 0; k < segs; k++) {
        px += ((rand(a * 31 + k * 7 + 4) - 0.5) * 7 + (onBlade ? faceX * 2.5 : 0)) * s;
        py += (rand(a * 31 + k * 7 + 5) - 0.6) * 6 * s;
        pts.push([Math.round(px), Math.round(py)]);
      }
      g.lineStyle(Math.max(1, Math.round(s)), arcOuter, surge ? 0.9 : 0.72);
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
      g.strokePath();

      // White-hot inner flash on the first two segments.
      g.lineStyle(Math.max(1, Math.round(s * 0.65)), arcCore, surge ? 0.85 : 0.6);
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      g.lineTo(pts[1][0], pts[1][1]);
      g.strokePath();
    }

    const dot = Math.max(1, Math.round(s));
    for (let p = 0; p < sparkCount; p++) {
      const sx = Math.round(((rand(p * 19 + 41) - 0.5) * (surge ? 34 : 24) + (surge ? faceX * 4 : 0)) * s);
      const sy = Math.round(-(4 + rand(p * 19 + 43) * 32) * s);
      g.fillStyle(p % 2 === 0 ? arcCore : highColor, surge ? 0.92 : 0.7);
      g.fillRect(sx, sy, dot, dot);
    }
  }

  destroy(): void {
    this.castShadow.destroy();
    this.levelUp.destroy();
    this.skillIcon?.destroy();
    this.grimBadge?.destroy();
    this.crimsonEclipseBadge?.destroy();
    this.container.destroy();
  }
}
