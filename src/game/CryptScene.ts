import { PartyInput } from './PartyInput';
import type { FieldControlPreferences } from '../sim/fieldControls';
import { isLanternClass } from '../sim/class/lanternhood';
import { equippedActiveSkillsMap, type Progression } from '../sim/progression';
import { archerShotSockets } from '../sim/class/archer';
import { CombatSfx } from './combatSfx';
import { setCanvasCursor, type GameCursorState } from './cursor';
import Phaser from 'phaser';
import type { GripTable } from '../sim/animation';
import {
  createEncounter, queueManualSkill, restoreActorsOnLevelUp, setSkillMode as setEncSkillMode, syncSkillLoadout, SETUPS, STEP_MS, stepEncounter,
  type Encounter, type EncounterOptions, type EncounterSetup,
} from '../sim/encounter';
import { project, type GridPoint } from '../sim/iso';
import { gunnerShotSockets } from '../sim/class/gunner';
import { attachPiercingTrail, drawPiercingTrail, projectileArcPx, projectilePath, sageShotOrigin, type BarrelLead } from './projectilePath';
import { CRYSTAL_COLORS, stepMining, type MiningRun } from '../sim/mining';
import { CRYPT_ROOM } from '../sim/room';
import { ACTOR_SCALE, ActorView, SKILL_ICON_POPUP_OFFSET } from './ActorView';
import { CASTER_KITS, PROJECTILE } from '../sim/class';
import { MiningView } from './MiningView';
import {
  formatComboPopup,
  formatDamagePopup,
  MultiHitComboTracker,
  sampleComboPopupFrame,
  type DamagePopupSpec,
} from './damagePopup';
import { createXpPopupContainer, formatXpPopup, sampleXpPopupFrame, type XpPopupSpec } from './xpPopup';
import { resolveSkillProjectile, SkillFxView } from './SkillFxView';
import { skillFxScale } from './skillFxScales';
import { preloadCombatActors } from './preloadCombatActors';
import {
  casterSheetId, fireballKey, WANDS,
  ATTACK_ICONS, BURST_URL, COPPER_SWORD, CRYSTAL_FRAGMENT_URLS, CRYSTAL_SHEETS, crystalIconKey, crystalSheetKey, MINER_SHEETS,
  minerSheetKey, PICKAXE, HERO_SKINS, ROOM_URL, preloadLootBeacons, SKILL_ICONS, skillIconKey, TEST_GLAIVE,
  VEIN_URL, WEAPONS, type HeroSkin, type WeaponDef,
} from './assets';

const MAX_FRAME_MS = 250;

// Floating damage numbers run on simulation time, so pause, step and speed changes keep
// them in step with the fight.
const POPUP_HOLD_MS = 200;
const POPUP_FADE_MS = 650;
const POPUP_RISE_PX = 16;
const POPUP_HEAD_OFFSET = -94; // world px above the ground point, just over the HP bar
const POPUP_DEPTH = 100_000;

// Critical hit burst: 70 x 60 source drawn at 56 x 48 game pixels, grown uniformly when
// the number needs more room. Its solid core is about 54 of the 70 source pixels wide.
const BURST_W = 56;
const BURST_ASPECT = 60 / 70;
const BURST_CORE_FRACTION = 54 / 70;
const BURST_TEXT_PAD = 8;

interface DamagePopup {
  obj: Phaser.GameObjects.Text | Phaser.GameObjects.Container;
  label: string;
  spawnMs: number;
  y: number;
  baseAlpha?: number;
  bounce?: { x0: number; vx: number; vy: number; gravity: number; punch: number };
  xpSpec?: XpPopupSpec;
}

interface ComboPopupTick {
  atMs: number;
  totalDamage: number;
  hitCount: number;
  anyCrit: boolean;
  x: number;
  y: number;
}

interface ComboPopupDisplay {
  container: Phaser.GameObjects.Container;
  totalObj: Phaser.GameObjects.Text;
  hitsObj: Phaser.GameObjects.Text;
  x: number;
  y: number;
  lastUpdateMs: number | null;
  pending: ComboPopupTick[];
}

const textStyle = (size: number, color: string): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: 'ui-monospace, Consolas, monospace',
  fontSize: `${size}px`,
  fontStyle: 'bold',
  color,
  stroke: '#07080c',
  strokeThickness: size >= 14 ? 4 : 3,
});

export class CryptScene extends Phaser.Scene {
  encounter!: Encounter;
  setupId = SETUPS[0].id;
  private lastStart: { setup: EncounterSetup; opts: EncounterOptions } = { setup: SETUPS[0], opts: {} };
  speed = 1;
  paused = false;
  showDebug = false;
  skin: HeroSkin = HERO_SKINS[0];
  weapon: WeaponDef = COPPER_SWORD;
  private views = new Map<string, ActorView>();
  readonly partyInput = new PartyInput(this, (id, x, y) => this.views.get(id)?.containsWorldPoint(x, y));
  /** Post-victory mining run in this room, stepped on the same fixed clock as the fight. */
  mining: MiningRun | null = null;
  private miningView: MiningView | null = null;
  private accumulator = 0;
  focusedHeroId: string | null = null;
  private focusRing!: Phaser.GameObjects.Graphics;
  private gridOverlay!: Phaser.GameObjects.Graphics;
  private listeners: (() => void)[] = [];
  private popups: DamagePopup[] = [];
  private popupBounceSeq = 0;
  private comboTracker = new MultiHitComboTracker();
  private comboPopups = new Map<number, ComboPopupDisplay>();
  /** Number of encounter events already turned into feedback. */
  private consumedEvents = 0;
  /** Fight sounds; each event plays once, like the damage numbers. */
  private readonly combatSfx = new CombatSfx(() => !this.sys.isSleeping());
  /** Fireball sprites by projectile id, with the launch point taken from the wand. */
  private fireballs = new Map<number, {
    sprite: Phaser.GameObjects.Sprite; from: { x: number; y: number }; frameMs: number; frameCount: number; barrel?: BarrelLead;
  }>();
  /** Class skill effects (heals, shields, storms, impacts). */
  private skillFx: SkillFxView | null = null;
  /** Fires when a player hero lands a hit with elemental multiplier > 100%. */
  onElementalAdvantageHit?: () => void;

  constructor() {
    super('crypt');
  }

  preload(): void {
    this.load.image('room', ROOM_URL);
    this.load.image('vein', VEIN_URL);
    preloadCombatActors(this);
    this.load.image('crit-burst', BURST_URL);
    for (const icon of Object.values(ATTACK_ICONS)) {
      if (icon) this.load.image(icon.key, icon.url);
    }
    for (const [id, url] of Object.entries(SKILL_ICONS)) {
      this.load.image(skillIconKey(id), url);
    }
    this.load.image(PICKAXE.textureKey, PICKAXE.url);
    for (const [action, url] of Object.entries(MINER_SHEETS)) {
      this.load.spritesheet(minerSheetKey(action as keyof typeof MINER_SHEETS), url, { frameWidth: 48, frameHeight: 48 });
    }
    for (const c of CRYSTAL_COLORS) {
      this.load.spritesheet(crystalSheetKey(c), CRYSTAL_SHEETS[c], { frameWidth: 48, frameHeight: 48 });
      this.load.image(crystalIconKey(c), CRYSTAL_FRAGMENT_URLS[c]);
    }
    preloadLootBeacons(this);
  }

  create(): void {
    this.makeTestGlaive();
    this.add.image(0, 0, 'room').setOrigin(0, 0).setDepth(-10_000);

    const proj = CRYPT_ROOM.projection;
    for (const node of CRYPT_ROOM.resourceNodes) {
      const p = project(proj, { gx: node.at.gx + 0.5, gy: node.at.gy + 0.5 });
      this.add.image(Math.round(p.x), Math.round(p.y), 'vein').setOrigin(0.5, 0.82).setDepth(p.y);
    }

    this.gridOverlay = this.add.graphics().setDepth(-5_000);
    this.drawGrid();
    this.focusRing = this.add.graphics().setVisible(false);
    this.focusRing.lineStyle(3, 0x201811, 0.95).strokeEllipse(0, 0, 36, 18);
    this.focusRing.lineStyle(1.5, 0xffdb86, 1).strokeEllipse(0, 0, 36, 18);
    this.cameras.main.setRoundPixels(true);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!p.primaryDown && !p.wasTouch) return;
      setCanvasCursor(this.game.canvas, 'pressed');
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) setCanvasCursor(this.game.canvas, this.resolveCursorAt(p.x, p.y));
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!this.paused && (p.wasTouch || p.button === 0) && p.getDistance() < 8) {
        this.partyInput.pick(this.cameras.main.getWorldPoint(p.x, p.y));
      }
      setCanvasCursor(this.game.canvas, this.resolveCursorAt(p.x, p.y));
    });
    this.input.on('pointerupoutside', () => setCanvasCursor(this.game.canvas, 'default'));
    this.input.on('gameout', () => setCanvasCursor(this.game.canvas, 'default'));
    this.events.on(Phaser.Scenes.Events.SLEEP, () => {
      this.partyInput.clearFieldControls();
      setCanvasCursor(this.game.canvas, 'default');
    });
    this.start(SETUPS[0]);
  }

  private resolveCursorAt(x: number, y: number): GameCursorState {
    if (!this.encounter) return 'default';
    const wp = this.cameras.main.getWorldPoint(x, y);
    for (const actor of this.encounter.actors) {
      if (actor.team === 'crypt' && actor.hp > 0 && this.views.get(actor.id)?.containsWorldPoint(wp.x, wp.y)) {
        return 'attack';
      }
    }
    return 'default';
  }

  /** Persisted across restarts so Manual / Automode stays as toggled. */
  skillMode: 'auto' | 'manual' = 'auto';

  /** Reset encounter state and feedback, then start a fresh fight. */
  start(setup: EncounterSetup, opts: EncounterOptions & { fieldControls?: FieldControlPreferences } = {}): void {
    this.partyInput.unbind();
    this.focusedHeroId = null;
    this.lastStart = { setup, opts };
    this.setupId = setup.id;
    this.encounter = createEncounter(setup, { skillMode: this.skillMode, ...opts });
    if (opts.fieldControls) this.partyInput.bind({ encounter: this.encounter }, opts.fieldControls);
    this.setMining(null);
    this.accumulator = 0;
    for (const p of this.popups) p.obj.destroy();
    for (const c of this.comboPopups.values()) c.container.destroy();
    this.comboPopups.clear();
    this.comboTracker.clear();
    for (const f of this.fireballs.values()) f.sprite.destroy();
    this.fireballs.clear();
    this.skillFx?.destroy();
    this.skillFx = new SkillFxView(this,
      (id) => this.views.get(id)?.spellOrigin ?? null,
      (x, y, text, color, t) => this.textPopup(x, y, text, color, t));
    this.popups = [];
    this.consumedEvents = 0;
    this.combatSfx.reset();
    for (const v of this.views.values()) v.destroy();
    this.views.clear();
    for (const actor of this.encounter.actors) this.buildView(actor.id);
    this.syncViews();
    this.notify();
  }

  private buildView(actorId: string): void {
    const actor = this.encounter.actors.find((a) => a.id === actorId);
    if (!actor) return;
    this.views.get(actorId)?.destroy();
    const guard = HERO_SKINS[1];
    const view = actor.id === 'warden'
      ? new ActorView(this, actor, this.skin.grips as GripTable, this.weapon, this.skin.sheetId)
      : actor.bard
        ? new ActorView(this, actor, null, null, 'bard-cuff')
        : actor.merchant
          ? new ActorView(this, actor, null, null, 'merchant-cuff')
          : actor.rogue
            ? new ActorView(this, actor, null, null, 'rogue-cuff')
            : (actor.ninja || actor.brawler || actor.crusader || actor.gunner || actor.reaper || actor.dragoon || actor.fencer || actor.samurai || actor.alchemist || actor.anim.id === 'aegis-sage' || isLanternClass(actor.anim.id) || actor.summon || actor.archer)
              ? new ActorView(this, actor, null, null)
              : actor.caster
          ? new ActorView(this, actor, CASTER_KITS[actor.caster].grips as GripTable, WANDS[actor.caster], casterSheetId(actor.caster))
          : actor.team === 'hero'
            ? new ActorView(this, actor, guard.grips as GripTable, guard.weapon, guard.sheetId)
            : new ActorView(this, actor, null, null);
    this.views.set(actorId, view);
  }

  /** Swap the hero's look (body sheets and its signature weapon). Visual only: the fight continues. */
  setSkin(id: string): void {
    this.skin = HERO_SKINS.find((s) => s.id === id) ?? HERO_SKINS[0];
    this.weapon = this.skin.weapon;
    this.buildView('warden');
    this.syncViews();
    this.notify();
  }

  setWeapon(id: string): void {
    this.weapon = WEAPONS.find((w) => w.id === id) ?? COPPER_SWORD;
    this.views.get('warden')?.setWeapon(this.weapon);
    this.syncViews();
    this.notify();
  }

  /** Update equipped weapon visuals on active Crypt hero actors. */
  syncEquippedWeapons(p: { equipped: Record<string, { weapon?: string }>; equipInstances?: Record<string, { itemId: string }> }): void {
    for (const actor of this.encounter.actors) {
      if (actor.team !== 'hero') continue;
      const baseId = actor.id.replace(/-\d+$/, '');
      const ref = p.equipped[actor.id]?.weapon ?? p.equipped[baseId]?.weapon ?? null;
      actor.equippedWeaponId = ref ? (p.equipInstances?.[ref]?.itemId ?? ref) : null;
    }
    this.syncViews();
  }

  setDebug(on: boolean): void {
    this.showDebug = on;
    this.drawGrid();
    this.syncViews();
  }

  /** Advance exactly one simulation step (for frame-by-frame inspection). */
  stepOnce(): void {
    this.fixedStep();
    this.syncViews();
    this.notify();
  }

  onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  viewPose(actorId: string) {
    return this.views.get(actorId)?.lastPose ?? null;
  }

  /** Attach (or clear) the mining run for the current room. */
  setMining(run: MiningRun | null): void {
    this.miningView?.destroy();
    this.miningView = null;
    this.mining = run;
    if (run) this.miningView = new MiningView(this, run);
    if (this.encounter) { this.syncViews(); this.notify(); }
  }

  /** World ground point of a miner, for the HTML bubble. */
  workerWorldPos(id: string): { x: number; y: number } | null {
    return this.miningView?.workerWorldPos(id) ?? null;
  }

  /** Restart the last fight with the same setup, seed and stat snapshot. */
  replay(): void {
    this.start(this.lastStart.setup, this.lastStart.opts);
  }

  /** Toggle between automatic and manual skill casting for the whole party. */
  setSkillMode(mode: 'auto' | 'manual'): void {
    this.skillMode = mode;
    if (this.encounter) setEncSkillMode(this.encounter, mode);
    this.notify();
  }

  /** Apply saved skill levels and Active Skill Hotkeys to the running gameplay fight. */
  syncSkillLoadout(p: Progression): void {
    if (!this.encounter) return;
    if (syncSkillLoadout(this.encounter, p.skillLevels, equippedActiveSkillsMap(p))) this.notify();
  }

  /** Queue an active skill for manual casting. */
  queueSkill(actorId: string, skillId: string): boolean {
    if (!this.encounter) return false;
    const ok = queueManualSkill(this.encounter, actorId, skillId);
    if (ok) this.notify();
    return ok;
  }

  /** Damage numbers currently on screen (for browser checks). */
  activePopups(): string[] {
    return this.popups.map((p) => p.label);
  }

  /** Restore full HP/SP and trigger the level-up FX on matching hero views in the crypt. */
  playLevelUp(troopIds: readonly string[]): void {
    if (this.encounter && restoreActorsOnLevelUp(this.encounter, troopIds).length > 0) {
      this.syncViews();
      this.notify();
    }
    for (const id of troopIds) {
      this.views.get(id)?.playLevelUp();
    }
  }

  update(_time: number, delta: number): void {
    const clampedDelta = Math.min(delta, MAX_FRAME_MS);
    for (const view of this.views.values()) view.stepLevelUp(clampedDelta);
    if (this.paused) return;
    this.accumulator += clampedDelta * this.speed;
    let stepped = false;
    while (this.accumulator >= STEP_MS) {
      this.accumulator -= STEP_MS;
      this.fixedStep();
      stepped = true;
    }
    if (stepped) {
      this.syncViews();
      this.notify();
    }
  }

  /** One fixed step for everything in the room: the fight and, once deployed, mining. */
  private fixedStep(): void {
    stepEncounter(this.encounter);
    this.partyInput.afterStep();
    if (this.mining) stepMining(this.mining, STEP_MS);
  }

  /** Highlight the selected troop while keeping the room camera fixed. */
  focusHero(id: string): void {
    this.focusedHeroId = id;
    this.syncFocusRing();
    this.notify();
  }

  private syncFocusRing(): void {
    if (!this.focusedHeroId) {
      this.focusRing.setVisible(false);
      return;
    }
    const { actors, room } = this.encounter;
    const actor = actors.find((a) => a.id === this.focusedHeroId && a.team === 'hero' && a.state !== 'gone');
    if (!actor) {
      this.focusedHeroId = null;
      this.focusRing.setVisible(false);
      return;
    }
    const ground = project(room.projection, actor.pos);
    this.focusRing.setPosition(ground.x, ground.y).setDepth(ground.y - 0.5).setVisible(true);
  }

  private syncViews(): void {
    this.partyInput.draw();
    this.miningView?.sync();
    const { actors, room, timeMs, waves, winner } = this.encounter;
    const fighting = waves.length > 0 && winner === null;
    for (const actor of actors) {
      // Later waves add enemies mid-encounter: give each newcomer a view the first time.
      if (!this.views.has(actor.id)) this.buildView(actor.id);
      this.views.get(actor.id)?.sync(actor, room.projection, this.showDebug, timeMs, fighting);
    }
    for (const [id, view] of this.views) {
      if (id.startsWith('skeleton-warrior-') && !actors.some(actor => actor.id === id)) {
        view.destroy();
        this.views.delete(id);
      }
    }
    this.syncFocusRing();
    this.combatSfx.sync(this.encounter);
    this.consumeEvents();
    this.skillFx?.sync(this.encounter);
    this.updateFireballs();
    this.updatePopups();
  }

  /** Turn each new hit event into exactly one floating number, however many steps ran. */
  private consumeEvents(): void {
    const { events } = this.encounter;
    for (; this.consumedEvents < events.length; this.consumedEvents++) {
      const e = events[this.consumedEvents];
      if (e.type === 'cast-release') {
        // Firearms use the shot's captured release frame. Wands use the current grip.
        const caster = this.encounter.actors.find((x) => x.id === e.caster);
        const shot = e.archerShot ? archerShotSockets(e.archerShot, this.encounter.room.projection, ACTOR_SCALE)
          : e.gunnerShot && gunnerShotSockets(e.gunnerShot, this.encounter.room.projection, ACTOR_SCALE);
        const scarletGround = e.skillId === 'samurai-scarlet-crescent' && caster
          ? project(this.encounter.room.projection, caster.pos) : undefined;
        const from = (scarletGround && { x: scarletGround.x, y: scarletGround.y - 40 })
          ?? shot?.muzzle ?? sageShotOrigin(e.sageShot, this.encounter.room.projection, ACTOR_SCALE) ?? this.views.get(e.caster)?.spellOrigin
            ?? (caster ? project(this.encounter.room.projection, caster.pos) : { x: 0, y: 0 });
        const kind = caster?.caster ?? 'wizard';
        const projectile = this.encounter.projectiles.find((p) => p.id === e.projectileId);
        const visual = projectile?.visual ?? e.sageShot?.visual
          ?? (scarletGround ? 'scarlet-main' : undefined)
          ?? (e.archerShot ? 'archer-arrow' : e.gunnerShot ? (e.gunnerShot.clip === 'armor-piercing' ? 'armor-piercing-bullet' : 'bullet') : kind);
        let sprite: Phaser.GameObjects.Sprite;
        let frameMs: number;
        let frameCount: number;
        const multiplier = skillFxScale(e.skillId ?? projectile?.skillId ?? caster?.basicSkillId);
        const custom = resolveSkillProjectile(visual, projectile?.weaponId ?? e.gunnerShot?.weaponId, this.textures);
        if (custom) {
          const { fx, scale } = custom;
          sprite = this.add.sprite(Math.round(from.x), Math.round(from.y), fx.key, 0)
            .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height)
            .setScale(scale * multiplier).setDepth(POPUP_DEPTH - 1);
          ({ frameMs, frameCount } = fx);
        } else {
          const meta = CASTER_KITS[kind].projectile;
          sprite = this.add.sprite(Math.round(from.x), Math.round(from.y), fireballKey(kind), 0)
            .setOrigin(meta.origin.x / meta.frameWidth, meta.origin.y / meta.frameHeight)
            .setScale(ACTOR_SCALE * multiplier).setDepth(POPUP_DEPTH - 1);
          ({ frameMs, frameCount } = meta);
        }
        const barrel = shot && (e.archerShot || e.gunnerShot?.facing === 'nw' || e.gunnerShot?.facing === 'ne')
          ? { angle: shot.angle, length: 10 * ACTOR_SCALE } : undefined;
        if (visual === 'archer-piercing-arrow') attachPiercingTrail(sprite);
        this.fireballs.set(e.projectileId, { sprite, from: { ...from }, frameMs, frameCount, barrel });
        continue;
      }
      if (e.type === 'projectile-expire') {
        this.fireballs.get(e.projectileId)?.sprite.destroy();
        this.fireballs.delete(e.projectileId);
        continue;
      }
      if (e.type === 'hit' && e.projectileId !== undefined
        && !this.encounter.projectiles.some((p) => p.id === e.projectileId && p.pierce)) {
        this.fireballs.get(e.projectileId)?.sprite.destroy();
        this.fireballs.delete(e.projectileId);
      }
      if (e.type !== 'hit') continue;
      const target = this.encounter.actors.find((a) => a.id === e.target);
      if (!target) continue;
      // A hit fully absorbed by a guard or shield shows only its "blocked" note.
      if (e.hpLost === 0 && e.blocked) continue;
      const ground = project(this.encounter.room.projection, target.pos);
      if (e.hpLost > 0) {
        const attacker = this.encounter.actors.find((a) => a.id === e.attacker);
        const attGround = attacker ? project(this.encounter.room.projection, attacker.pos) : null;
        const kx = attGround ? ground.x - attGround.x : 0;
        const ky = attGround ? ground.y - attGround.y : 0;
        this.views.get(target.id)?.triggerHitReaction(e.t, kx, ky, Boolean(e.critical));
      }
      const x = Math.round(ground.x);
      const iconOffset = target.team === 'hero' && ATTACK_ICONS[target.id] ? SKILL_ICON_POPUP_OFFSET : 0;
      const y = Math.round(ground.y) + POPUP_HEAD_OFFSET - iconOffset;
      if (target.team !== 'hero' && (e.elementPct ?? 100) > 100) {
        this.onElementalAdvantageHit?.();
      }
      const spec = formatDamagePopup({
        hpLost: e.hpLost,
        targetTeam: target.team,
        critical: e.critical,
        element: e.element,
        elementPct: e.elementPct,
        baseFontSize: 16,
      });
      const comboStep = this.comboTracker.record({
        t: e.t,
        attacker: e.attacker,
        target: e.target,
        targetTeam: target.team,
        skillId: e.skillId,
        hpLost: e.hpLost,
        critical: e.critical,
        elementPct: e.elementPct,
      });
      const spawnMs = comboStep.displayAtMs;
      const deferred = spawnMs > this.encounter.timeMs;
      const seq = this.popupBounceSeq++;
      const dir = seq % 2 === 0 ? 1 : -1;
      const spread = 24 + ((seq * 13) % 18);
      const bounce = spec.kind === 'immune'
        ? undefined
        : {
            x0: x,
            vx: dir * (spec.kind === 'crit' ? spread * 1.15 : spread),
            vy: spec.kind === 'crit' ? -115 : -92,
            gravity: 255,
            punch: spec.kind === 'crit' ? 1.42 : 1.24,
          };
      if (spec.kind === 'crit') {
        const obj = this.makeCritPopup(x, y, spec).setVisible(!deferred);
        this.popups.push({
          obj,
          label: spec.label,
          spawnMs,
          y,
          baseAlpha: spec.alpha,
          bounce,
        });
      } else {
        const text = this.add.text(x, y, spec.text, textStyle(spec.fontSize, spec.color))
          .setOrigin(0.5, 1)
          .setDepth(POPUP_DEPTH)
          .setAlpha(spec.alpha)
          .setVisible(!deferred);
        this.popups.push({ obj: text, label: spec.label, spawnMs, y, baseAlpha: spec.alpha, bounce });
      }
      if (comboStep.combo) {
        this.queueComboTick(comboStep.combo.comboId, {
          atMs: spawnMs,
          totalDamage: comboStep.combo.totalDamage,
          hitCount: comboStep.combo.hitCount,
          anyCrit: comboStep.combo.anyCrit,
          x,
          y: y - 26,
        });
      }
    }
  }

  private queueComboTick(comboId: number, tick: ComboPopupTick): void {
    let display = this.comboPopups.get(comboId);
    if (!display) {
      const init = formatComboPopup(tick.totalDamage, tick.hitCount, tick.anyCrit, 16);
      const totalObj = this.add.text(0, 0, init.totalText, textStyle(init.totalFontSize, init.totalColor))
        .setOrigin(0.5, 1);
      const hitsObj = this.add.text(0, -init.totalFontSize - 2, init.hitsText, textStyle(init.labelFontSize, init.labelColor))
        .setOrigin(0.5, 1);
      const container = this.add.container(tick.x, tick.y, [totalObj, hitsObj])
        .setDepth(POPUP_DEPTH + 2)
        .setVisible(false);
      display = { container, totalObj, hitsObj, x: tick.x, y: tick.y, lastUpdateMs: null, pending: [] };
      this.comboPopups.set(comboId, display);
    }
    display.pending.push(tick);
  }

  /**
   * One popup for a critical hit: the burst centred behind the number with a small CRIT
   * label above, all in one container so they rise and fade together. The container's
   * origin is the bottom-centre of the group, like a normal number.
   */
  private makeCritPopup(x: number, y: number, spec: DamagePopupSpec): Phaser.GameObjects.Container {
    const num = this.add.text(0, 0, spec.text, textStyle(spec.fontSize, spec.color)).setOrigin(0.5, 0.5);
    const crit = this.add.text(0, 0, 'CRIT', textStyle(9, '#fff4dc')).setOrigin(0.5, 1);
    const groupW = Math.max(num.width, crit.width);
    const burstW = Math.max(BURST_W, Math.ceil((groupW + BURST_TEXT_PAD) / BURST_CORE_FRACTION));
    const burstH = Math.round(burstW * BURST_ASPECT);
    const cy = -Math.round(burstH / 2);
    const burst = this.add.image(0, cy, 'crit-burst').setDisplaySize(burstW, burstH).setOrigin(0.5, 0.5);
    num.setPosition(0, cy + 4);
    crit.setPosition(0, Math.round(cy + 4 - num.height / 2 + 4));
    return this.add.container(x, y, [burst, num, crit]).setDepth(POPUP_DEPTH).setAlpha(spec.alpha);
  }

  /**
   * Fireballs follow the simulation's flight: the share of the logical path already
   * travelled places the sprite between the wand and the target's chest, so it reaches
   * the target on the impact tick.
   */
  private updateFireballs(): void {
    const proj = this.encounter.room.projection;
    for (const p of this.encounter.projectiles) {
      const f = this.fireballs.get(p.id);
      const target = this.encounter.actors.find((a) => a.id === p.target);
      const endpoint = p.pierce?.end ?? p.groundAim ?? target?.pos;
      if (!f || !endpoint) continue;
      const remaining = Math.max(0, Math.hypot(endpoint.gx - p.pos.gx, endpoint.gy - p.pos.gy) - (p.pierce ? 0 : PROJECTILE.hitRadius));
      const k = p.travelled + remaining > 0 ? p.travelled / (p.travelled + remaining) : 1;
      const tg = project(proj, endpoint);
      const to = { x: tg.x, y: tg.y - (p.groundAim ? 0 : 40) };
      const { x, y, angle } = projectilePath(f.from, to, k, f.barrel, projectileArcPx(p.visual, this.encounter.room.projection.halfW));
      if (p.pierce) drawPiercingTrail(f.sprite, f.from, to, k, f.barrel);
      f.sprite.setPosition(Math.round(x), Math.round(y))
        .setRotation(angle)
        .setFrame(Math.floor(this.encounter.timeMs / f.frameMs) % f.frameCount);
    }
  }

  /** Spawn a floating `+N Exp` pill badge above a slain monster, timed on simulation time. */
  spawnXpPopup(pos: GridPoint, amount: number, isBoss = false): void {
    if (amount <= 0 || !this.encounter) return;
    const ground = project(this.encounter.room.projection, pos);
    const x = Math.round(ground.x);
    const y = Math.round(ground.y) + POPUP_HEAD_OFFSET - 8;
    const spec = formatXpPopup(amount, isBoss, 13);
    const obj = createXpPopupContainer(this, x, y, spec, POPUP_DEPTH + 1);
    this.popups.push({ obj, label: spec.label, spawnMs: this.encounter.timeMs, y, xpSpec: spec });
  }

  /** A plain floating label (heals, blocks) that rises and fades like damage numbers. */
  private textPopup(x: number, y: number, text: string, color: string, t: number): void {
    const obj = this.add.text(Math.round(x), Math.round(y), text, textStyle(text.length > 4 ? 11 : 16, color))
      .setOrigin(0.5, 1).setDepth(POPUP_DEPTH);
    this.popups.push({ obj, label: text, spawnMs: t, y: Math.round(y) });
  }

  private updatePopups(): void {
    const now = this.encounter.timeMs;
    this.popups = this.popups.filter((p) => {
      if (now < p.spawnMs) {
        p.obj.setVisible(false);
        return true;
      }
      if (!p.obj.visible) p.obj.setVisible(true);
      const ageMs = Math.max(0, now - p.spawnMs);
      if (p.xpSpec) {
        const frame = sampleXpPopupFrame(ageMs, p.xpSpec);
        if (frame.done) {
          p.obj.destroy();
          return false;
        }
        p.obj.setVisible(frame.visible)
          .setY(Math.round(p.y + frame.offsetY))
          .setScale(frame.scale)
          .setAlpha(frame.alpha);
        return true;
      }
      const fade = Math.max(0, ageMs - POPUP_HOLD_MS) / POPUP_FADE_MS;
      if (fade >= 1) {
        p.obj.destroy();
        return false;
      }
      const alpha = (p.baseAlpha ?? 1) * (1 - fade);
      if (p.bounce) {
        const sec = ageMs / 1000;
        const bx = p.bounce.x0 + p.bounce.vx * sec;
        const by = p.y + p.bounce.vy * sec + 0.5 * p.bounce.gravity * sec * sec;
        const popT = Math.min(1, ageMs / 140);
        const scale = popT < 0.45
          ? 0.78 + (p.bounce.punch - 0.78) * (popT / 0.45)
          : p.bounce.punch - (p.bounce.punch - 1) * ((popT - 0.45) / 0.55);
        p.obj.setPosition(Math.round(bx), Math.round(by)).setScale(scale).setAlpha(alpha);
      } else {
        p.obj.setY(Math.round(p.y - POPUP_RISE_PX * fade)).setAlpha(alpha);
      }
      return true;
    });

    for (const [comboId, combo] of this.comboPopups) {
      while (combo.pending.length > 0 && combo.pending[0].atMs <= now) {
        const tick = combo.pending.shift()!;
        const spec = formatComboPopup(tick.totalDamage, tick.hitCount, tick.anyCrit, 16);
        combo.totalObj.setText(spec.totalText).setColor(spec.totalColor);
        combo.hitsObj.setText(spec.hitsText);
        combo.x = tick.x;
        combo.y = tick.y;
        combo.lastUpdateMs = tick.atMs;
        combo.container.setVisible(true);
      }
      if (combo.lastUpdateMs === null) continue;
      const frame = sampleComboPopupFrame(now - combo.lastUpdateMs);
      if (frame.done && combo.pending.length === 0) {
        combo.container.destroy();
        this.comboPopups.delete(comboId);
        continue;
      }
      combo.container
        .setPosition(Math.round(combo.x), Math.round(combo.y + frame.offsetY))
        .setScale(frame.scale)
        .setAlpha(frame.alpha);
    }
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  private drawGrid(): void {
    const g = this.gridOverlay;
    g.clear();
    if (!this.showDebug) return;
    const { projection: proj, bounds, walls } = CRYPT_ROOM;
    g.lineStyle(1, 0x60d0ff, 0.35);
    for (let gx = bounds.minGx; gx <= bounds.maxGx; gx++) {
      for (let gy = bounds.minGy; gy <= bounds.maxGy; gy++) {
        const pts = [project(proj, { gx, gy }), project(proj, { gx: gx + 1, gy }),
          project(proj, { gx: gx + 1, gy: gy + 1 }), project(proj, { gx, gy: gy + 1 })];
        // Wall cells (not floor) show red so the walkable mask can be checked against the art.
        const wall = walls.some((w) => w.gx === gx && w.gy === gy);
        g.lineStyle(1, wall ? 0xff5060 : 0x60d0ff, wall ? 0.6 : 0.35);
        g.strokePoints(pts, true);
      }
    }
  }

  private makeTestGlaive(): void {
    const { width: w, height: h, textureKey } = TEST_GLAIVE;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x4a2f1c).fillRect(0, 4, 24, 2); // shaft
    g.fillStyle(0x2b1a10).fillRect(0, 3, 3, 4); // butt cap
    g.fillStyle(0x7a4a2a).fillRect(10, 3, 4, 4); // wrapped grip around the pivot
    g.fillStyle(0xbcc6d8).fillTriangle(22, 0, 34, 5, 22, 9); // blade
    g.fillStyle(0x5d6b85).fillTriangle(22, 5, 34, 5, 22, 9);
    g.fillStyle(0xd89a3a).fillRect(21, 2, 2, 6); // amber collar
    g.generateTexture(textureKey, w, h);
    g.destroy();
  }
}
