import Phaser from 'phaser';
import { getSilhouetteMeta } from './groundBaker';

/**
 * Ground-plane depth for live actor cast silhouettes.
 * Sits above baked ground tiles (-100), static cast shadows (-92), and town contact ellipses (-90),
 * and below standing actors, buildings, and props (>= 0) so cast shadows never paint over characters
 * standing behind the caster.
 */
export const ACTOR_CAST_SHADOW_DEPTH = -89;

export interface ActorShadowStyle {
  /** Packed 0xRRGGBB shadow tint color. */
  color: number;
  /** Effective cast shadow opacity (already multiplied by day/night castShadowFade outdoors). */
  alpha: number;
}

/** Subtle cool-slate shadow style for underground / indoor scenes like The Crypt. */
export const CRYPT_SHADOW_STYLE: ActorShadowStyle = {
  color: 0x0b121c,
  alpha: 0.24,
};

export interface CastShadowSyncOptions {
  key: string;
  frame?: string | number;
  x: number;
  y: number;
  originX: number;
  originY: number;
  scaleX: number;
  scaleY: number;
  flipX?: boolean;
  visible: boolean;
  /** Per-actor alpha multiplier (e.g. body fade during stealth, death, or airborne lift). */
  alpha?: number;
  /** Optional depth override; defaults to ACTOR_CAST_SHADOW_DEPTH. */
  depth?: number;
}

/**
 * Renders a live, skewed sprite-silhouette cast shadow for an animated character or monster
 * on the ground plane, reusing groundBaker's isometric skew matrix and per-frame texture cache.
 */
export class ActorCastShadow {
  private image: Phaser.GameObjects.Image | null = null;
  private style: ActorShadowStyle;
  private lastTexKey = '';
  private lastActorAlpha = 1;
  private visible = false;

  constructor(
    private readonly scene: Phaser.Scene,
    style: ActorShadowStyle = CRYPT_SHADOW_STYLE,
  ) {
    this.style = { ...style };
  }

  /** Update biome tint and effective cast alpha (e.g. from day/night cycle). */
  setStyle(color: number, alpha: number): void {
    const colorChanged = this.style.color !== color;
    const alphaChanged = Math.abs(this.style.alpha - alpha) > 0.002;
    if (!colorChanged && !alphaChanged) return;
    this.style.color = color;
    this.style.alpha = Math.max(0, alpha);
    if (this.image && this.visible) {
      const effective = this.style.alpha * this.lastActorAlpha;
      if (effective <= 0.005) {
        this.image.setVisible(false);
      } else {
        this.image.setVisible(true).setAlpha(effective);
      }
    }
  }

  /** Toggle visibility directly (e.g. when a town walker is hidden during a raid). */
  setVisible(visible: boolean): void {
    this.visible = visible;
    if (!visible) {
      this.image?.setVisible(false);
    } else if (this.image) {
      const effective = this.style.alpha * this.lastActorAlpha;
      this.image.setVisible(effective > 0.005);
    }
  }

  sync(opts: CastShadowSyncOptions): void {
    const actorAlpha = opts.alpha ?? 1;
    this.lastActorAlpha = actorAlpha;
    const effectiveAlpha = this.style.alpha * actorAlpha;
    if (!opts.visible || effectiveAlpha <= 0.005 || !opts.key) {
      this.visible = false;
      this.image?.setVisible(false);
      return;
    }

    const meta = getSilhouetteMeta(this.scene, {
      key: opts.key,
      frame: opts.frame,
      originX: opts.originX,
      originY: opts.originY,
      flipX: opts.flipX,
      color: this.style.color,
    });
    if (!meta) {
      this.visible = false;
      this.image?.setVisible(false);
      return;
    }

    if (!this.image) {
      this.image = this.scene.add.image(0, 0, meta.texKey);
      this.image.setDepth(opts.depth ?? ACTOR_CAST_SHADOW_DEPTH);
      this.lastTexKey = meta.texKey;
    } else if (this.lastTexKey !== meta.texKey) {
      this.image.setTexture(meta.texKey);
      this.lastTexKey = meta.texKey;
    }

    this.visible = true;
    this.image
      .setOrigin(meta.outAnchorX / meta.outW, meta.outAnchorY / meta.outH)
      .setPosition(Math.round(opts.x), Math.round(opts.y))
      .setScale(Math.abs(opts.scaleX), Math.abs(opts.scaleY))
      .setAlpha(effectiveAlpha)
      .setVisible(true);
    if (opts.depth !== undefined) {
      this.image.setDepth(opts.depth);
    }
  }

  destroy(): void {
    this.image?.destroy();
    this.image = null;
    this.lastTexKey = '';
    this.visible = false;
  }
}
