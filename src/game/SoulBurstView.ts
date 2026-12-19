import type Phaser from 'phaser';
import type { Combatant, Encounter } from '../sim/encounter';
import { project } from '../sim/iso';
import { SOUL_BURSTS, SOUL_BURST_DURATION, SOUL_BURST_HITS, type SoulBurstCast } from '../sim/soulburst/catalog';

export class SoulBurstView {
  private encounter?: Encounter;
  private readonly shown = new Map<Combatant, SoulBurstCast>();
  private terrain?: Phaser.GameObjects.Graphics;
  private air?: Phaser.GameObjects.Graphics;
  private readonly motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;

  constructor(private readonly scene: Phaser.Scene, private readonly depth: number) {}

  sync(enc: Encounter): void {
    this.terrain?.clear();
    this.air?.clear();
    if (this.encounter !== enc) {
      this.encounter = enc;
      this.shown.clear();
    }
    for (const actor of enc.soulBurstCasters ?? []) {
      if (actor.soulBurst?.cast) this.shown.set(actor, actor.soulBurst.cast);
    }
    for (const [actor, cast] of this.shown) {
      const finished = cast.nextHit === SOUL_BURST_HITS.length;
      if (actor.hp <= 0 || !enc.actors.includes(actor) || (!actor.soulBurst?.cast && !finished)
        || enc.timeMs >= cast.startedAt + SOUL_BURST_DURATION) this.shown.delete(actor);
    }
    if (this.shown.size === 0) return;
    const terrain = this.terrain ??= this.scene.add.graphics().setDepth(this.depth - 1);
    const air = this.air ??= this.scene.add.graphics().setDepth(9000);
    const projection = enc.room.projection;
    const { halfW, halfH } = projection;
    const subtle = this.motion?.matches;
    for (const cast of this.shown.values()) {
      const age = enc.timeMs - cast.startedAt;
      const color = SOUL_BURSTS[cast.classId].color;
      const fade = age < 7000 ? 1 : Math.max(0, 1 - (age - 7000) / 500);
      const strike = cast.nextHit > 0 ? age - SOUL_BURST_HITS[cast.nextHit - 1] : Infinity;
      const surge = strike >= 0 && strike < 350 ? 1 - strike / 350 : 0;
      const finisher = cast.nextHit === SOUL_BURST_HITS.length;
      const edge = (age >= 6000 && age < 7000 ? 0.37 : 0.20) * fade;
      terrain.lineStyle(1, color, edge).fillStyle(color, (0.035 + (subtle ? 0 : surge * 0.07)) * fade);
      for (const cell of cast.cells) {
        const { x, y } = project(projection, { gx: cell.gx + 0.5, gy: cell.gy + 0.5 });
        terrain.beginPath().moveTo(x, y - halfH).lineTo(x + halfW, y)
          .lineTo(x, y + halfH).lineTo(x - halfW, y).closePath().fillPath().strokePath();
      }
      const pivot = project(projection, cast.origin);
      terrain.lineStyle(2, color, 0.5 * fade).strokeEllipse(pivot.x, pivot.y, halfW * 1.65, halfH * 1.65);
      if (subtle) continue;
      air.lineStyle(1, color, (0.40 + surge * 0.25) * fade)
        .strokeEllipse(pivot.x, pivot.y - halfH * (1.3 + Math.sin(age / 160) * 0.15), halfW * 1.6, halfH * 1.3);
      if (surge === 0) continue;
      // The same two graphics objects render all casts. Sample a bounded number of
      // cells, with a deterministic pattern that follows the simulation clock.
      const count = Math.min(cast.cells.length, finisher ? 9 : 5);
      air.lineStyle(finisher ? 3 : 2, color, surge * 0.68 * fade);
      for (let i = 0; i < count; i++) {
        const cell = cast.cells[(cast.nextHit * 7 + i * 11) % cast.cells.length];
        const { x, y } = project(projection, { gx: cell.gx + 0.5, gy: cell.gy + 0.5 });
        const travel = halfH * surge * (finisher ? 3 : 1.7);
        const sweep = SOUL_BURSTS[cast.classId].attackWeight > 0 ? halfW * surge * (i % 2 ? 1 : -1) : 0;
        air.lineBetween(x + sweep, y - travel, x, y);
        air.strokeEllipse(x, y, halfW * (1.05 - surge), halfH * (1.05 - surge));
      }
    }
  }

  destroy(): void {
    this.shown.clear();
    this.encounter = undefined;
    this.terrain?.destroy();
    this.air?.destroy();
    this.terrain = this.air = undefined;
  }
}
