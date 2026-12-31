import type Phaser from 'phaser';
import { project, screenDeltaToGrid, type GridPoint, type ScreenPoint } from '../sim/iso';
import { canAimFieldAlly, canBasicHitTarget, cancelFieldCast, canAimFieldSkill, needsFieldEnemy, fieldAimPreview,
  fieldTargetsForLeader, queueManualSkill, requestFieldBasic, requestFieldMove, type Combatant } from '../sim/encounter';
import { clearFieldInput, FIELD_BASIC_AIM, type FieldControlPreferences, type FieldSkillAim } from '../sim/fieldControls';
import { configureFieldControls, selectFieldLeader, updateFieldLeader, type PartySession } from '../sim/partySession';

/** Magnetic cursor snap radius (in grid tiles) around unit footprints in Desktop mode. */
export const TARGET_SNAP_RADIUS_TILES = 1.15;

/** Scene-specific projection and actor picking, shared combat commands and aim guides. */
export class PartyInput {
  session?: PartySession;
  private inspectedMonster?: Combatant;
  private fieldControlGraphics?: Phaser.GameObjects.Graphics;
  private leaderOverlayGraphics?: Phaser.GameObjects.Graphics;
  private lastLeaderId: string | null = null;
  private leaderSwitchAt = 0;
  private fieldAimPoint?: GridPoint;
  private fieldAimWorld?: ScreenPoint;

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
      return enc.actors.filter(a => a.team === 'hero' && !a.summon && a.sealOwner === undefined && a.hp > 0);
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
        if (this.castFieldSkill(control.reservedSkill, { point: rawGrid })) this.aimFieldSkill(null);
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
          this.fieldAimPoint = undefined;
          this.fieldAimWorld = undefined;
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
  }

  clearFieldControls(): void {
    const enc = this.session?.encounter;
    if (!enc?.fieldControl) return;
    clearFieldInput(enc.fieldControl);
    enc.queuedSkills = enc.queuedSkills.filter((request) => request.actorId !== enc.fieldControl?.leaderId);
    this.fieldAimPoint = undefined;
    this.fieldAimWorld = undefined;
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

  updateAimPointer(clientX: number, clientY: number): GridPoint | undefined {
    const hit = this.fieldPointerAt(clientX, clientY);
    this.fieldAimWorld = hit?.world;
    if (this.session?.encounter.fieldControl?.reservedSkill) {
      this.fieldAimPoint = hit?.grid;
    }
    return hit?.grid;
  }

  aimFieldSkill(skillId: string | null, point?: GridPoint): void {
    const control = this.session?.encounter.fieldControl;
    if (!control) return;
    if (skillId && control.reservedSkill !== skillId) cancelFieldCast(this.session!.encounter);
    if (skillId && skillId !== FIELD_BASIC_AIM) control.moveRoute = undefined;
    control.reservedSkill = skillId;
    if (point !== undefined || skillId === null) this.fieldAimPoint = point;
  }

  castFieldSkill(skillId: string, aim?: FieldSkillAim): boolean {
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
    if (queued && aim?.enemyId) {
      this.inspectedMonster = enc.actors.find(actor => actor.id === aim.enemyId && actor.monster);
    }
    control.feedback = queued ? '' : 'Skill unavailable';
    return queued;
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
    const queued = enc.queuedSkills.find(q => q.actorId === leader.id && (q.aim?.point || q.aim?.enemyId || q.aim?.allyId));
    const id = control.reservedSkill ?? queued?.skillId;
    const recipient = queued?.aim?.enemyId ?? queued?.aim?.allyId;
    const pursued = recipient ? enc.actors.find(a => a.id === recipient) : undefined;
    const point = pursued?.pos ?? this.fieldAimPoint ?? queued?.aim?.point ?? leader.pos;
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
    if (!id) return;
    const preview = fieldAimPreview(enc, leader, id, point);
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
    if (control.reservedSkill === id && this.isUnitAim(id) && this.fieldAimWorld && this.fieldAimPoint) {
      const hovered = this.resolveUnitTarget(this.unitCandidates(id), this.fieldAimWorld, this.fieldAimPoint, this.snapEnabledFor(id));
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
    if (preview.cells && preview.center) {
      const center = preview.center;
      const radius = Math.sqrt(preview.cells.length) / 2;
      draw(Array.from({ length: 48 }, (_, i) => ({
        gx: center.gx + radius * Math.cos(i * Math.PI / 24),
        gy: center.gy + radius * Math.sin(i * Math.PI / 24),
      })), color, 0.05);
    }
    if (preview.arrow) {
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
    ], color);
  }

}
