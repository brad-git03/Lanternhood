import type Phaser from 'phaser';
import { project, screenDeltaToGrid, type GridPoint, type ScreenPoint } from '../sim/iso';
import { canAimFieldAlly, canBasicHitTarget, cancelFieldCast, canAimFieldSkill, needsFieldEnemy, fieldAimPreview, fieldAimReach,
  fieldTargetsForLeader, queueManualSkill, requestFieldBasic, requestFieldMove, supportAllies, type Combatant, type Encounter } from '../sim/encounter';
import { clearFieldInput, FIELD_BASIC_AIM, type FieldControlPreferences, type FieldSkillAim } from '../sim/fieldControls';
import { configureFieldControls, selectFieldLeader, updateFieldLeader, type PartySession } from '../sim/partySession';

/** Magnetic snap radius in grid tiles around a unit's footprint. */
export const TARGET_SNAP_RADIUS_TILES = 1.15;
const CAST_CONFIRM_MS = 320;

/** Scene-specific projection and actor picking, shared combat commands and aim guides. */
export class PartyInput {
  session?: PartySession;
  private inspectedMonster?: Combatant;
  private fieldControlGraphics?: Phaser.GameObjects.Graphics;
  private leaderOverlayGraphics?: Phaser.GameObjects.Graphics;
  private lastLeaderId: string | null = null;
  private leaderSwitchAt = 0;
  private aimPointer?: ScreenPoint;
  private controllerAim?: ScreenPoint;
  private quickCastRequest?: Encounter['queuedSkills'][number];
  private groundCast?: {
    request: Encounter['queuedSkills'][number];
    point: GridPoint;
    walk: boolean;
    confirmedAt: number;
    submittedAt: number;
    firstAttackId: number;
  };

  constructor(private scene: Phaser.Scene, private hitTest: (id: string, x: number, y: number) => boolean | undefined,
    private onSwitch?: () => void) {}

  private get projection() { return this.session!.encounter.room.projection; }

  get selectedMonster(): Combatant | undefined {
    const monster = this.inspectedMonster;
    const enc = this.session?.encounter;
    if (monster && enc?.fieldControl?.leaderId && enc.winner === null && enc.waveClearedAt === null
      && monster.hp > 0 && monster.state !== 'dead' && monster.state !== 'gone' && enc.actors.includes(monster)) {
      return monster;
    }
  }

  bind(session: PartySession, preferences: FieldControlPreferences): void {
    if (this.session !== session) {
      this.unbind();
      this.session = session;
      session.encounter.skillMode = 'auto';
    }
    if (!session.encounter.fieldControl || session.controlPreferences !== preferences) configureFieldControls(session, preferences);
  }

  unbind(): void {
    this.clearFieldControls();
    this.inspectedMonster = undefined;
    if (this.session) this.session.encounter.fieldControl = undefined;
    this.session = undefined;
    this.lastLeaderId = null;
    this.leaderSwitchAt = 0;
    this.fieldControlGraphics?.destroy();
    this.fieldControlGraphics = undefined;
    this.leaderOverlayGraphics?.destroy();
    this.leaderOverlayGraphics = undefined;
  }

  afterStep(): void {
    if (!this.session) return;
    const enc = this.session.encounter;
    if (enc.winner !== null) { this.unbind(); return; }
    if (enc.waveClearedAt !== null) {
      this.clearFieldControls();
      this.clearFieldTarget();
    }
    const leaderId = enc.fieldControl?.leaderId;
    updateFieldLeader(this.session);
    if (leaderId !== enc.fieldControl?.leaderId || !this.selectedMonster) this.inspectedMonster = undefined;
  }

  switchFieldLeader(id: string): boolean {
    if (!this.session || !selectFieldLeader(this.session, id)) return false;
    this.inspectedMonster = undefined;
    this.onSwitch?.();
    return true;
  }

  private resolveUnitTarget(candidates: Combatant[], world: ScreenPoint, grid: GridPoint, allowSnap: boolean): Combatant | undefined {
    const direct = candidates.find(actor => this.hitTest(actor.id, world.x, world.y));
    if (direct || !allowSnap) return direct;
    let best: Combatant | undefined;
    let bestDist = Infinity;
    for (const actor of candidates) {
      const limit = TARGET_SNAP_RADIUS_TILES + (actor.anim.footprintTiles ?? 0) * 0.5;
      const d = Math.hypot(actor.pos.gx - grid.gx, actor.pos.gy - grid.gy);
      if (d <= limit && d < bestDist) {
        best = actor;
        bestDist = d;
      }
    }
    return best;
  }

  private unitCandidates(skill: string | null): Combatant[] {
    const enc = this.session?.encounter;
    const control = enc?.fieldControl;
    const leader = enc?.actors.find((actor) => actor.id === control?.leaderId);
    if (!enc || !leader) return [];
    if (skill && canAimFieldAlly(skill)) {
      return supportAllies(enc, leader).filter(a => a.hp > 0);
    }
    return fieldTargetsForLeader(enc, leader, skill ?? undefined);
  }

  private isUnitAim(skill: string | null): boolean {
    return skill === FIELD_BASIC_AIM || Boolean(skill && (needsFieldEnemy(skill) || canAimFieldAlly(skill)));
  }

  private snapEnabledFor(skill: string | null): boolean {
    return this.isUnitAim(skill)
      && this.session?.controlPreferences?.inputMode === 'desktop'
      && this.session.controlPreferences.targetSnap !== false;
  }

  pick(p: ScreenPoint): void {
    if (!this.session || this.session.encounter.waveClearedAt !== null) return;
    const rawGrid = screenDeltaToGrid(this.projection, p.x - this.projection.originX, p.y - this.projection.originY);
    const enc = this.session?.encounter;
    const control = enc?.fieldControl;
    if (enc && control) {
      if (control.reservedSkill && canAimFieldSkill(control.reservedSkill)) {
        this.castFieldSkill(control.reservedSkill, { point: rawGrid });
        return;
      }
      const skill = control.reservedSkill;
      const basicAim = skill === FIELD_BASIC_AIM;
      const ally = Boolean(skill && canAimFieldAlly(skill));
      const candidates = this.unitCandidates(skill);
      const target = this.resolveUnitTarget(candidates, p, rawGrid, this.snapEnabledFor(skill));
      if (!skill && !target) {
        // Clicking a visible monster can inspect it even outside the combat lock range.
        const monster = this.unitCandidates(FIELD_BASIC_AIM).find(actor =>
          actor.monster && this.hitTest(actor.id, p.x, p.y));
        this.inspectedMonster = monster;
        if (monster) {
          control.targetId = null;
          control.feedback = '';
          return;
        }
      }
      if (!target && this.session?.controlPreferences?.inputMode === 'desktop') {
        if (requestFieldMove(enc, rawGrid)) {
          this.groundCast = undefined;
        }
        return;
      }
      if (basicAim) {
        const persist = this.session?.controlPreferences?.continuousAttack !== false;
        if (target && requestFieldBasic(enc, target.id, { persist })) {
          this.inspectedMonster = target.monster ? target : undefined;
          this.aimFieldSkill(null);
        }
        return;
      }
      if (target) control.moveRoute = undefined;
      if (skill && (ally || needsFieldEnemy(skill))) {
        if (target && this.castFieldSkill(skill, ally ? { allyId: target.id } : { enemyId: target.id })) {
          control.targetId = null;
          this.aimFieldSkill(null);
        }
        return;
      }
      this.inspectedMonster = target?.monster ? target : undefined;
      control.targetId = target?.id ?? null;
      control.feedback = '';
      return;
    }
  }

  moveFieldLeader(x: number, y: number): void {
    const control = this.session?.encounter.fieldControl;
    if (control) {
      if (x || y) this.cancelFieldSkill();
      control.movement = { x, y };
    }
  }

  cancelFieldSkill(): void {
    const enc = this.session?.encounter;
    if (!enc?.fieldControl) return;
    this.aimFieldSkill(null);
    if (enc.queuedSkills.length) cancelFieldCast(enc);
    this.groundCast = undefined;
  }

  clearFieldControls(): void {
    const enc = this.session?.encounter;
    if (!enc?.fieldControl) return;
    if (this.groundCast || (enc.fieldControl.reservedSkill && canAimFieldSkill(enc.fieldControl.reservedSkill))) {
      enc.fieldControl.feedback = '';
    }
    clearFieldInput(enc.fieldControl);
    enc.queuedSkills = enc.queuedSkills.filter((request) => request.actorId !== enc.fieldControl?.leaderId);
    this.aimPointer = undefined;
    this.controllerAim = undefined;
    this.quickCastRequest = undefined;
    this.groundCast = undefined;
  }

  fieldBasicAttack(): boolean {
    if (!this.session) return false;
    if (this.session.controlPreferences?.inputMode === 'desktop') {
      this.aimFieldBasic();
      return true;
    }
    return requestFieldBasic(this.session.encounter);
  }

  aimFieldBasic(): void {
    const control = this.session?.encounter.fieldControl;
    if (!control) return;
    this.aimFieldSkill(FIELD_BASIC_AIM);
    control.feedback = '';
  }

  cycleFieldTarget(): void {
    const enc = this.session?.encounter;
    const control = enc?.fieldControl;
    const leader = enc?.actors.find((actor) => actor.id === control?.leaderId);
    if (!enc || !control || !leader) return;
    const targets = fieldTargetsForLeader(enc, leader);
    const index = targets.findIndex((actor) => actor.id === control.targetId);
    const target = targets[(index + 1) % targets.length];
    this.inspectedMonster = target?.monster ? target : undefined;
    control.targetId = target?.id ?? null;
    control.feedback = control.targetId ? '' : 'No target in reach';
  }

  clearFieldTarget(): void {
    this.inspectedMonster = undefined;
    const control = this.session?.encounter.fieldControl;
    if (control) control.targetId = null;
  }

  private fieldPointerAt(clientX: number, clientY: number): { world: ScreenPoint; grid: GridPoint } | undefined {
    if (!this.session) return;
    const rect = this.scene.game.canvas.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return;
    const world = this.scene.cameras.main.getWorldPoint(
      (clientX - rect.left) * this.scene.scale.gameSize.width / rect.width,
      (clientY - rect.top) * this.scene.scale.gameSize.height / rect.height,
    );
    return {
      world: { x: world.x, y: world.y },
      grid: screenDeltaToGrid(this.projection, world.x - this.projection.originX, world.y - this.projection.originY),
    };
  }

  fieldAimAt(clientX: number, clientY: number): GridPoint | undefined {
    return this.fieldPointerAt(clientX, clientY)?.grid;
  }

  updateAimPointer(clientX: number, clientY: number): void {
    this.aimPointer = { x: clientX, y: clientY };
  }

  clearAimPointer(): void {
    this.aimPointer = undefined;
  }

  /** Thumb offset as a fraction of the skill button's aiming ring. */
  updateControllerAim(offset?: ScreenPoint): void {
    this.controllerAim = offset;
  }

  private controllerGuide(leader: Combatant, skill: string, offset: ScreenPoint):
    { point: GridPoint; target?: Combatant } {
    const delta = screenDeltaToGrid(this.projection, offset.x, offset.y);
    const length = Math.hypot(delta.gx, delta.gy);
    if (length === 0) return { point: leader.pos };
    const strength = Math.min(1, Math.hypot(offset.x, offset.y));
    const origin = leader.pos;
    const range = fieldAimReach(leader, skill);
    const ux = delta.gx / length;
    const uy = delta.gy / length;
    const reach = range * strength;
    const point = { gx: origin.gx + ux * reach, gy: origin.gy + uy * reach };
    if (!this.isUnitAim(skill)) return { point };
    let target: Combatant | undefined;
    let best = Infinity;
    for (const candidate of this.unitCandidates(skill)) {
      const x = candidate.pos.gx - origin.gx;
      const y = candidate.pos.gy - origin.gy;
      const along = x * ux + y * uy;
      const across = Math.abs(x * uy - y * ux);
      const distance = Math.hypot(along - reach, across);
      const snap = TARGET_SNAP_RADIUS_TILES + (candidate.anim.footprintTiles ?? 0) * 0.5;
      if (along > 0 && across <= along * 0.55 && Math.hypot(Math.max(0, along - reach), across) <= snap && distance < best) {
        best = distance;
        target = candidate;
      }
    }
    return { point: target?.pos ?? point, target };
  }

  controllerSkillAim(skill: string, offset: ScreenPoint): FieldSkillAim | undefined {
    const enc = this.session?.encounter;
    const leader = enc?.actors.find(a => a.id === enc.fieldControl?.leaderId);
    if (!enc || !leader || enc.fieldControl?.reservedSkill !== skill || (!offset.x && !offset.y)) return;
    const { point, target } = this.controllerGuide(leader, skill, offset);
    if (target) return canAimFieldAlly(skill) ? { allyId: target.id } : { enemyId: target.id };
    if (canAimFieldSkill(skill)) return { point };
  }

  aimFieldSkill(skillId: string | null): void {
    const control = this.session?.encounter.fieldControl;
    if (!control) return;
    if (skillId && control.reservedSkill !== skillId) {
      cancelFieldCast(this.session!.encounter);
      this.groundCast = undefined;
    }
    if (skillId === null && control.reservedSkill && canAimFieldSkill(control.reservedSkill)) control.feedback = '';
    if (skillId && skillId !== FIELD_BASIC_AIM) control.moveRoute = undefined;
    control.reservedSkill = skillId;
  }

  castFieldHotkey(skillId: string): void {
    const enc = this.session?.encounter;
    const control = enc?.fieldControl;
    if (!enc || !control || enc.waveClearedAt !== null || enc.winner !== null) return;
    this.aimFieldSkill(null);
    const groundAim = canAimFieldSkill(skillId);
    const allyAim = canAimFieldAlly(skillId);
    const enemyAim = needsFieldEnemy(skillId);
    const preferences = this.session?.controlPreferences;
    if (preferences?.inputMode !== 'desktop' || !preferences.quickCast || !(groundAim || allyAim || enemyAim)) {
      if (groundAim) this.aimFieldSkill(skillId);
      else this.castFieldSkill(skillId);
      return;
    }

    const canvas = this.scene.game.canvas;
    const cursor = this.aimPointer;
    const pointer = cursor && canvas.ownerDocument.elementFromPoint(cursor.x, cursor.y) === canvas
      ? this.fieldPointerAt(cursor.x, cursor.y) : undefined;
    if (!pointer) {
      control.feedback = 'Move cursor over the battlefield';
      return;
    }
    if (groundAim) {
      this.castFieldSkill(skillId, { point: pointer.grid }, { quickCast: true });
      return;
    }
    const target = this.resolveUnitTarget(this.unitCandidates(skillId), pointer.world, pointer.grid, this.snapEnabledFor(skillId));
    if (!target) {
      control.feedback = allyAim ? 'No ally under cursor' : 'No enemy under cursor';
      return;
    }
    const aim = allyAim ? { allyId: target.id } : { enemyId: target.id };
    if (this.castFieldSkill(skillId, aim, { quickCast: true })) {
      control.targetId = null;
    }
  }

  castFieldSkill(skillId: string, aim?: FieldSkillAim, options?: { quickCast: boolean }): boolean {
    const enc = this.session?.encounter;
    const control = enc?.fieldControl;
    const leader = enc?.actors.find((actor) => actor.id === control?.leaderId);
    if (!enc || !control || !leader) return false;
    const preview = aim?.point && fieldAimPreview(enc, leader, skillId, aim.point);
    if (canAimFieldSkill(skillId) && !preview?.valid && !preview?.walk) {
      control.feedback = 'Invalid aim';
      return false;
    }
    if ((needsFieldEnemy(skillId) && !aim?.enemyId) || (canAimFieldAlly(skillId) && !aim?.allyId)) {
      this.aimFieldSkill(skillId);
      return false;
    }
    const queued = queueManualSkill(enc, leader.id, skillId, aim);
    if (queued) this.quickCastRequest = options?.quickCast ? enc.queuedSkills.at(-1) : undefined;
    if (queued && preview && aim?.point) {
      this.aimFieldSkill(null);
      this.groundCast = {
        request: enc.queuedSkills.at(-1)!,
        point: preview.center ?? preview.arrow ?? aim.point,
        walk: Boolean(preview.walk),
        confirmedAt: performance.now(),
        submittedAt: enc.timeMs,
        firstAttackId: enc.nextAttackId,
      };
    } else if (queued) {
      this.groundCast = undefined;
    }
    if (queued && aim?.enemyId) {
      this.inspectedMonster = enc.actors.find(actor => actor.id === aim.enemyId && actor.monster);
    }
    control.feedback = queued ? '' : 'Skill unavailable';
    return queued;
  }

  private groundCastInWindup(enc: Encounter, leader: Combatant): boolean {
    const cast = this.groundCast;
    if (!cast || cast.request.actorId !== leader.id || enc.queuedSkills.includes(cast.request)) return false;
    const attack = leader.attack;
    return Boolean((attack?.skillId === cast.request.skillId && attack.id >= cast.firstAttackId && !attack.hitApplied)
      || enc.ultimates?.some(ultimate => ultimate.source === leader.id && ultimate.skillId === cast.request.skillId
        && ultimate.started >= cast.submittedAt && !ultimate.released));
  }

  groundCastFeedback(): string {
    const enc = this.session?.encounter;
    const cast = this.groundCast;
    const leader = enc?.actors.find(actor => actor.id === enc.fieldControl?.leaderId);
    if (!enc || !leader || !cast || cast.request.actorId !== leader.id) return '';
    if (enc.queuedSkills.includes(cast.request)) {
      return enc.fieldControl?.feedback || (cast.walk ? 'Walking to cast'
        : leader.attack || leader.cooldownMs > 0 ? 'Cast queued' : 'Cast confirmed');
    }
    if (this.groundCastInWindup(enc, leader)) return 'Casting';
    return !enc.fieldControl?.feedback && performance.now() - cast.confirmedAt < CAST_CONFIRM_MS ? 'Cast confirmed' : '';
  }

  draw(): void {
    const enc = this.session?.encounter;
    const control = enc?.fieldControl;
    const leader = enc?.actors.find((actor) => actor.id === control?.leaderId);
    this.fieldControlGraphics?.clear();
    this.leaderOverlayGraphics?.clear();
    if (!enc || !control || !leader) {
      this.lastLeaderId = null;
      return;
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (leader.id !== this.lastLeaderId) {
      this.lastLeaderId = leader.id;
      this.leaderSwitchAt = now;
    }
    const queued = enc.queuedSkills.find(q => q !== this.quickCastRequest && q.actorId === leader.id
      && (q.aim?.point || q.aim?.enemyId || q.aim?.allyId));
    const id = control.reservedSkill ?? queued?.skillId;
    const recipient = queued?.aim?.enemyId ?? queued?.aim?.allyId;
    const pursued = recipient ? enc.actors.find(a => a.id === recipient) : undefined;
    const pointer = control.reservedSkill && this.aimPointer
      ? this.fieldPointerAt(this.aimPointer.x, this.aimPointer.y) : undefined;
    const thumb = id && control.reservedSkill && this.controllerAim;
    const guide = id && thumb ? this.controllerGuide(leader, id, thumb) : undefined;
    const point = control.reservedSkill ? guide?.point ?? pointer?.grid : pursued?.pos ?? queued?.aim?.point;
    const showLeaderMark = leader.hp > 0 && leader.state !== 'gone' && leader.state !== 'dead';
    if (!showLeaderMark && !control.targetId && !id && !control.moveRoute) return;
    const g = this.fieldControlGraphics ??= this.scene.add.graphics().setDepth(-69);
    if (showLeaderMark) {
      const lp = project(this.projection, leader.pos);
      const breath = 0.96 + 0.04 * Math.sin(now / 360);
      const rx = this.projection.halfW * 1.38 * breath;
      const ry = this.projection.halfH * 1.38 * breath;
      g.fillStyle(0x6ff2ff, 0.1).fillEllipse(lp.x, lp.y, rx, ry);
      g.lineStyle(2, 0x6ff2ff, 0.92).strokeEllipse(lp.x, lp.y, rx, ry);
      g.lineStyle(1, 0xd8fbff, 0.65).strokeEllipse(lp.x, lp.y, rx * 0.84, ry * 0.84);
      const elapsed = now - this.leaderSwitchAt;
      if (elapsed >= 0 && elapsed < 420) {
        const t = elapsed / 420;
        const ease = 1 - (1 - t) * (1 - t);
        const mult = 1.2 + ease * 1.15;
        g.lineStyle(2.5, 0x6ff2ff, (1 - t) * 0.9)
          .strokeEllipse(lp.x, lp.y, this.projection.halfW * mult, this.projection.halfH * mult);
      }
      const og = this.leaderOverlayGraphics ??= this.scene.add.graphics().setDepth(89_500);
      const scale = this.projection.halfW >= 30 ? 2 : 1;
      const bob = Math.sin(now / 260) * (scale === 2 ? 3 : 2);
      const tipY = lp.y - (scale === 2 ? 120 : 66) + bob;
      const half = scale === 2 ? 7 : 5;
      const height = scale === 2 ? 9 : 6.5;
      const chevron = [
        { x: lp.x - half, y: tipY - height },
        { x: lp.x + half, y: tipY - height },
        { x: lp.x, y: tipY },
      ];
      og.fillStyle(0x07131a, 0.9)
        .fillTriangle(
          lp.x - half - 1.5, tipY - height - 1,
          lp.x + half + 1.5, tipY - height - 1,
          lp.x, tipY + 2,
        );
      og.fillStyle(0x6ff2ff, 0.96).fillPoints(chevron, true);
      og.lineStyle(1.2, 0xd8fbff, 0.95).lineBetween(lp.x - half + 1, tipY - height + 0.5, lp.x + half - 1, tipY - height + 0.5);
    }
    const destination = control.moveRoute?.at(-1);
    if (destination) {
      const p = project(this.projection, destination);
      g.lineStyle(2, 0x84f3bc, 0.95).strokeEllipse(p.x, p.y, 26, 13);
      g.fillStyle(0x84f3bc, 0.95).fillCircle(p.x, p.y, 3);
    }
    const draw = (polygon: GridPoint[], color: number, alpha = 0.18) => {
      const points = polygon.map((pt) => project(this.projection, pt));
      g.lineStyle(2, color, 0.9).fillStyle(color, alpha).fillPoints(points, true).strokePoints(points, true);
    };
    const target = enc.actors.find((actor) => actor.id === control.targetId && actor.hp > 0);
    if (target && !id) {
      const p = project(this.projection, target.pos);
      const pursuingBasic = (control.attackPersist || control.attackPursue) && control.attackTargetId === target.id;
      const ringColor = pursuingBasic
        ? (canBasicHitTarget(enc, leader, target) ? 0x77edac : 0xffcf62)
        : 0xfbc268;
      g.lineStyle(2, ringColor, 0.95).strokeEllipse(p.x, p.y, this.projection.halfW * 1.55, this.projection.halfH * 1.55);
    }
    const cast = this.groundCast;
    if (cast?.request.actorId === leader.id && cast.request !== this.quickCastRequest
        && now - cast.confirmedAt < CAST_CONFIRM_MS
        && (enc.queuedSkills.includes(cast.request) || !control.feedback)) {
      const center = project(this.projection, cast.point);
      const progress = (now - cast.confirmedAt) / CAST_CONFIRM_MS;
      const zoom = this.scene.cameras.main.zoom;
      const size = (10 + 12 * progress) / zoom;
      this.leaderOverlayGraphics?.lineStyle(2 / zoom, cast.walk ? 0xffcf62 : 0x77edac, 1 - progress)
        .strokeCircle(center.x, center.y, size);
    } else if (cast && now - cast.confirmedAt >= CAST_CONFIRM_MS
        && !enc.queuedSkills.includes(cast.request) && !this.groundCastInWindup(enc, leader)) {
      this.groundCast = undefined;
    }
    if (!id) return;
    const preview = fieldAimPreview(enc, leader, id, point ?? leader.pos);
    if (!preview) return;
    const color = preview.valid ? 0x77edac : preview.walk ? 0xffcf62 : 0xff746a;
    if (pursued) {
      const p = project(this.projection, pursued.pos);
      g.lineStyle(2, color, 1).strokeEllipse(p.x, p.y, this.projection.halfW * 1.6, this.projection.halfH * 1.6);
    }
    const range = preview.range;
    if (range) {
      draw(Array.from({ length: 48 }, (_, i) => {
        const angle = Math.PI * i / 24;
        return { gx: leader.pos.gx + Math.cos(angle) * range, gy: leader.pos.gy + Math.sin(angle) * range };
      }), 0x92dafa, 0.045);
    }
    if (guide) {
      const overlay = this.leaderOverlayGraphics ??= this.scene.add.graphics().setDepth(89_500);
      const zoom = this.scene.cameras.main.zoom;
      const from = project(this.projection, leader.pos);
      const to = project(this.projection, preview.arrow ?? preview.center ?? guide.point);
      const unit = this.isUnitAim(id);
      const tint = unit && !guide.target ? 0x92dafa : color;
      const width = (unit ? 2 : 5) / zoom;
      overlay.lineStyle(width + 2 / zoom, 0x07131a, 0.9).lineBetween(from.x, from.y, to.x, to.y);
      overlay.lineStyle(width, tint, 0.95).lineBetween(from.x, from.y, to.x, to.y);
      const radius = preview.areaRadius;
      if (radius || guide.target) {
        const diameter = radius ? radius * 2 * Math.SQRT2
          : 1.75 * Math.max(1, guide.target?.anim.footprintTiles ?? 1);
        const w = this.projection.halfW * diameter;
        const h = this.projection.halfH * diameter;
        overlay.fillStyle(tint, 0.12).fillEllipse(to.x, to.y, w, h);
        overlay.lineStyle(2 / zoom, tint, 0.95).strokeEllipse(to.x, to.y, w, h);
      }
      if (preview.arrow && (from.x !== to.x || from.y !== to.y)) {
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        const wing = (side: number) => ({
          x: to.x - 15 / zoom * Math.cos(angle + side),
          y: to.y - 15 / zoom * Math.sin(angle + side),
        });
        overlay.fillStyle(tint, 1).fillPoints([to, wing(-0.55), wing(0.55)], true);
      }
      if (unit) return;
    }
    if (control.reservedSkill === id && this.isUnitAim(id) && pointer) {
      const hovered = this.resolveUnitTarget(this.unitCandidates(id), pointer.world, pointer.grid, this.snapEnabledFor(id));
      if (hovered) {
        const inRange = id === FIELD_BASIC_AIM
          ? canBasicHitTarget(enc, leader, hovered)
          : Boolean(fieldAimPreview(enc, leader, id, hovered.pos)?.valid);
        const snapColor = inRange ? 0x77edac : 0xffcf62;
        const hp = project(this.projection, hovered.pos);
        g.lineStyle(2.5, snapColor, 1).strokeEllipse(hp.x, hp.y, this.projection.halfW * 1.75, this.projection.halfH * 1.75);
        g.lineStyle(1.5, snapColor, 0.55).strokeEllipse(hp.x, hp.y, this.projection.halfW * 1.35, this.projection.halfH * 1.35);
      }
    }
    if (!point) return;
    if (pointer && canAimFieldSkill(id)) {
      const { x, y } = pointer.world;
      const zoom = this.scene.cameras.main.zoom;
      const reticle = this.leaderOverlayGraphics;
      reticle?.lineStyle(3 / zoom, 0x07131a, 0.9).strokeCircle(x, y, 7 / zoom);
      reticle?.lineStyle(1.5 / zoom, color, 1).strokeCircle(x, y, 7 / zoom);
      reticle?.fillStyle(color, 1).fillCircle(x, y, 1.5 / zoom);
    }
    if (preview.arrow && !guide) {
      const a = project(this.projection, leader.pos);
      const b = project(this.projection, preview.arrow);
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      g.lineStyle(3, color, 1).lineBetween(a.x, a.y, b.x, b.y);
      for (const side of [-0.55, 0.55]) {
        g.lineBetween(b.x, b.y, b.x - 12 * Math.cos(angle + side), b.y - 12 * Math.sin(angle + side));
      }
    }
    for (const polygon of preview.polygons ?? []) draw(polygon, color);
    for (const { gx, gy } of preview.cells ?? []) draw([
      { gx, gy }, { gx: gx + 1, gy }, { gx: gx + 1, gy: gy + 1 }, { gx, gy: gy + 1 },
    ], color, 0.26);
  }

}
