import { AEGIS_SAGE_ANIM } from '../sim/class/aegisSage';
import { project, type IsoProjection } from '../sim/iso';
import type { SageShotCue } from '../sim/encounter';
import type Phaser from 'phaser';
import { ARCHER_FX } from '../sim/class/archer';
import alchemistKit from '../../assets/characters/alchemist/modular/animation-and-equipment.json';
import type { ScreenPoint } from '../sim/iso';

export interface BarrelLead {
  angle: number;
  length: number;
}

/** Alchemist flasks are lobbed; everything else flies straight. */
const ARC_PEAK_PX: Record<string, number> = {
  'basic-flask': alchemistKit.projectileArc.peakPx,
  'miasma-flask': alchemistKit.projectileArc.peakPx,
  'tonic-flask': alchemistKit.projectileArc.peakPx,
  'catalytic-flask': alchemistKit.projectileArc.peakPx,
  'volatile-flask': alchemistKit.projectileArc.peakPx,
};

/** Peak height of a visual's throw in world pixels, scaled from the kit's 64 px reference tile. */
export function projectileArcPx(visual: string | undefined, halfW: number): number {
  const peak = visual ? ARC_PEAK_PX[visual] : undefined;
  return peak ? peak * (2 * halfW) / 64 : 0;
}

/**
 * Draw the first few pixels along the muzzle axis, then join the normal target line.
 * A positive `arcPx` lifts the path into a parabola peaking at that height mid-flight.
 */
export function projectilePath(from: ScreenPoint, to: ScreenPoint, progress: number, barrel?: BarrelLead, arcPx = 0) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const x = from.x + dx * progress;
  const y = from.y + dy * progress;
  if (arcPx > 0) {
    return {
      x,
      y: y - 4 * arcPx * progress * (1 - progress),
      angle: Math.atan2(dy - 4 * arcPx * (1 - 2 * progress), dx),
    };
  }
  const line = { x, y, angle: Math.atan2(dy, dx) };
  if (!barrel) return line;
  const distance = Math.hypot(dx, dy);
  const lead = Math.min(barrel.length, distance * 0.4);
  if (lead === 0 || progress * distance >= lead) return line;
  const t = progress * distance / lead;
  const tx = dx / distance;
  const ty = dy / distance;
  const bx = Math.cos(barrel.angle) - tx;
  const by = Math.sin(barrel.angle) - ty;
  const offset = lead * t * (1 - t) ** 2;
  const tangent = (1 - t) * (1 - 3 * t);
  return {
    x: x + bx * offset,
    y: y + by * offset,
    angle: Math.atan2(ty + by * tangent, tx + bx * tangent),
  };
}

const TRAIL = ARCHER_FX['piercing-shot'].trail;
const TRAIL_COLORS = [TRAIL.edgeColor, TRAIL.bodyColor, TRAIL.coreColor].map((color) => Number.parseInt(color.slice(1), 16));
const FROST_TRAIL_COLORS = [0x225081, 0x67d2ff, 0xedffff];

export function attachPiercingTrail(sprite: Phaser.GameObjects.Sprite): void {
  const trail = sprite.scene.add.graphics().setDepth(sprite.depth - 1);
  sprite.setData('piercingTrail', trail);
  sprite.once('destroy', () => trail.destroy());
}

export function drawPiercingTrail(
  sprite: Phaser.GameObjects.Sprite, from: ScreenPoint, to: ScreenPoint, progress: number, barrel?: BarrelLead,
): void {
  const trail = sprite.getData('piercingTrail') as Phaser.GameObjects.Graphics | undefined;
  if (!trail) return;
  trail.clear();
  if (progress <= 0) return;
  const points = Array.from({ length: 9 }, (_, i) => projectilePath(from, to, progress * i / 8, barrel));
  const colors = sprite.texture.key === 'weapon-fx-frostveil-sinew-recurve-piercing-arrow' ? FROST_TRAIL_COLORS : TRAIL_COLORS;
  for (const [index, color] of colors.entries()) {
    trail.lineStyle(TRAIL.widthPx * sprite.scaleX * (3 - index) / 6, color, 0.5 + index * 0.15);
    trail.strokePoints(points);
  }
}

export function sageShotOrigin(cue: SageShotCue | undefined, projection: IsoProjection, scale: number): ScreenPoint | undefined {
  if (!cue) return;
  const ground = project(projection, cue.pos);
  const anchor = AEGIS_SAGE_ANIM.groundAnchor;
  return { x: ground.x + (cue.socket.x - anchor.x) * scale, y: ground.y + (cue.socket.y - anchor.y) * scale };
}
