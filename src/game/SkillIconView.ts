import Phaser from 'phaser';
import { attackCycleMs, type Combatant } from '../sim/encounter';
import { skillIconKey } from './assets';

export const SKILL_ICON_SIZE = 24;
const ICON_GAP = 3;
const ICON_STEP = SKILL_ICON_SIZE + ICON_GAP;
const RADIUS = SKILL_ICON_SIZE / 2;
const FLASH_MS = 260;
const FULL_TURN = 2 * Math.PI;
const CORNERS = [
  { angle: Math.PI / 4, x: RADIUS, y: -RADIUS },
  { angle: 3 * Math.PI / 4, x: RADIUS, y: RADIUS },
  { angle: 5 * Math.PI / 4, x: -RADIUS, y: RADIUS },
  { angle: 7 * Math.PI / 4, x: -RADIUS, y: -RADIUS },
];

export interface FloatingSkillSlot {
  key: string;
  remainingMs: number;
  cycleMs: number;
  lastActivationMs: number | null;
}

interface SlotView {
  icon: Phaser.GameObjects.Image;
  overlay: Phaser.GameObjects.Graphics;
}

/**
 * Floating world-space skill indicator above a troop's HP bar.
 * When multiple skills are cast or cooling down together, their icons lay out
 * side-by-side in one centered row with independent cooldown sweeps and flashes.
 */
export class SkillIconView {
  private readonly container: Phaser.GameObjects.Container;
  private readonly tray: Phaser.GameObjects.Graphics;
  private readonly slots = new Map<string, SlotView>();
  private readonly defaultKey: string;
  private readonly cycleMs: number;

  constructor(
    private readonly scene: Phaser.Scene,
    textureKey: string,
    actor: Combatant,
    readonly scale = 1,
    private readonly hotkeys?: readonly string[],
  ) {
    this.defaultKey = textureKey;
    this.cycleMs = attackCycleMs(actor);
    this.tray = scene.add.graphics();
    this.container = scene.add.container(0, 0, [this.tray]).setDepth(90_000).setScale(scale);
    if (!hotkeys) this.ensureSlot(textureKey);
  }

  sync(actor: Combatant, x: number, y: number, now: number, fighting: boolean): void {
    const slots = this.collectVisibleSlots(actor, now, fighting);
    const visible = actor.hp > 0 && actor.state !== 'gone' && slots.length > 0;
    this.container.setVisible(visible);
    if (!visible) return;

    this.container.setPosition(x, y);
    this.tray.clear();
    if (slots.length > 1) {
      const totalW = slots.length * SKILL_ICON_SIZE + (slots.length - 1) * ICON_GAP;
      this.tray.fillStyle(0x07080c, 0.72)
        .fillRoundedRect(-totalW / 2 - 2, -RADIUS - 2, totalW + 4, SKILL_ICON_SIZE + 4, 3);
      this.tray.lineStyle(1, 0x725038, 0.85)
        .strokeRoundedRect(-totalW / 2 - 2, -RADIUS - 2, totalW + 4, SKILL_ICON_SIZE + 4, 3);
    }

    const activeKeys = new Set(slots.map((s) => s.key));
    for (const [key, view] of this.slots) {
      if (!activeKeys.has(key)) {
        view.icon.setVisible(false);
        view.overlay.setVisible(false);
      }
    }

    const startX = -((slots.length - 1) * ICON_STEP) / 2;
    slots.forEach((slot, i) => {
      const view = this.ensureSlot(slot.key);
      const sx = Math.round(startX + i * ICON_STEP);
      view.icon.setVisible(true).setPosition(sx, 0);
      view.overlay.setVisible(true).setPosition(sx, 0).clear();

      const flashAge = slot.lastActivationMs === null ? Infinity : now - slot.lastActivationMs;
      const glow = Math.max(0, 1 - flashAge / FLASH_MS);
      const remaining = slot.cycleMs > 0 ? Phaser.Math.Clamp(slot.remainingMs / slot.cycleMs, 0, 1) : 0;
      if (remaining > 0) this.drawCooldown(view.overlay, remaining, 0.64 * (1 - glow));

      if (glow > 0) {
        view.overlay.lineStyle(1, 0xf4a941, 0.45 * glow)
          .strokeRect(-RADIUS - 1.5, -RADIUS - 1.5, SKILL_ICON_SIZE + 3, SKILL_ICON_SIZE + 3);
        view.overlay.lineStyle(1, 0xffe8a3, glow)
          .strokeRect(-RADIUS + 0.5, -RADIUS + 0.5, SKILL_ICON_SIZE - 1, SKILL_ICON_SIZE - 1);
      }
    });
  }

  private collectVisibleSlots(actor: Combatant, now: number, fighting: boolean): FloatingSkillSlot[] {
    if (this.hotkeys) {
      return this.hotkeys.map((id) => {
        const state = actor.skillStates?.find(({ skillId }) => skillId === id);
        return {
          key: skillIconKey(id), remainingMs: state?.remainingMs ?? 0,
          cycleMs: state?.cooldownMs ?? 0, lastActivationMs: state?.lastActivationMs ?? null,
        };
      });
    }
    const out: FloatingSkillSlot[] = [];
    const basicFlash = actor.lastAttackActivationMs === null ? Infinity : now - actor.lastAttackActivationMs;
    if (fighting || basicFlash < FLASH_MS) {
      const { attack } = actor;
      const remainingMs = attack
        ? Math.max(0, attack.lengthMs - attack.elapsedMs) + actor.stats.recoveryMs / attack.timeScale
        : actor.cooldownMs;
      out.push({
        key: this.defaultKey,
        remainingMs,
        cycleMs: this.cycleMs,
        lastActivationMs: actor.lastAttackActivationMs,
      });
    }
    for (const s of actor.skillStates ?? []) {
      const key = skillIconKey(s.skillId);
      if (!this.scene.textures.exists(key)) continue;
      const flash = s.lastActivationMs === null ? Infinity : now - s.lastActivationMs;
      if (s.remainingMs > 0 || flash < FLASH_MS) {
        out.push({
          key,
          remainingMs: s.remainingMs,
          cycleMs: s.cooldownMs,
          lastActivationMs: s.lastActivationMs,
        });
      }
    }
    return out;
  }

  private ensureSlot(key: string): SlotView {
    const existing = this.slots.get(key);
    if (existing) return existing;
    const hasIcon = this.scene.textures.exists(key);
    const icon = this.scene.add.image(0, 0, hasIcon ? key : '__WHITE');
    if (!hasIcon) icon.setTint(0x413243).setDisplaySize(SKILL_ICON_SIZE, SKILL_ICON_SIZE);
    const overlay = this.scene.add.graphics();
    this.container.add([icon, overlay]);
    const view = { icon, overlay };
    this.slots.set(key, view);
    return view;
  }

  private drawCooldown(g: Phaser.GameObjects.Graphics, remaining: number, alpha: number): void {
    // Reveal clockwise from 12 o'clock. Project the sweep onto the square's edge
    // and include each shaded corner so the dimmer never spills outside the tile.
    const angle = FULL_TURN * (1 - remaining);
    const dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    const scale = RADIUS / Math.max(Math.abs(dx), Math.abs(dy));
    g.fillStyle(0x050811, alpha);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(dx * scale, dy * scale);
    for (const corner of CORNERS) {
      if (corner.angle > angle) g.lineTo(corner.x, corner.y);
    }
    g.lineTo(0, -RADIUS);
    g.closePath();
    g.fillPath();
  }

  destroy(): void {
    this.container.destroy();
  }
}
