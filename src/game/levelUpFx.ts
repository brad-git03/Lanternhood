import type Phaser from 'phaser';
import levelUpMeta from '../../assets/fx/level-up/effects.json';
import levelUpBackUrl from '../../assets/fx/level-up/level-up-back.png';
import levelUpFrontUrl from '../../assets/fx/level-up/level-up-front.png';

export const LEVEL_UP_BACK_KEY = 'fx-level-up-back';
export const LEVEL_UP_FRONT_KEY = 'fx-level-up-front';
export const LEVEL_UP_DURATION_MS = levelUpMeta.totalDurationMs;

/** Preload the two-layer character level-up spritesheets (back behind body, front over body). */
export function preloadLevelUpFx(scene: Phaser.Scene): void {
  const { back, front } = levelUpMeta.layers;
  if (!scene.textures.exists(LEVEL_UP_BACK_KEY)) {
    scene.load.spritesheet(LEVEL_UP_BACK_KEY, levelUpBackUrl, {
      frameWidth: back.frameSize.width,
      frameHeight: back.frameSize.height,
    });
  }
  if (!scene.textures.exists(LEVEL_UP_FRONT_KEY)) {
    scene.load.spritesheet(LEVEL_UP_FRONT_KEY, levelUpFrontUrl, {
      frameWidth: front.frameSize.width,
      frameHeight: front.frameSize.height,
    });
  }
}

/** Frame index for the level-up animation at `elapsedMs`, or `null` once playback completes. */
export function levelUpFrameAt(elapsedMs: number): number | null {
  if (elapsedMs < 0) return 0;
  const durations = levelUpMeta.layers.back.durationMs;
  let remaining = elapsedMs;
  for (let i = 0; i < durations.length; i++) {
    if (remaining < durations[i]) return i;
    remaining -= durations[i];
  }
  return null;
}

/**
 * Two-layer level-up effect attached inside a character's container so it follows the character
 * and wraps around them (`back` behind the body sprite, `front` in front of body & weapons).
 */
export class LevelUpEffect {
  private back: Phaser.GameObjects.Sprite | null = null;
  private front: Phaser.GameObjects.Sprite | null = null;
  private elapsedMs = -1;

  get active(): boolean {
    return this.elapsedMs >= 0;
  }

  /** Start (or restart) the one-shot level-up animation inside `container`. */
  trigger(
    scene: Phaser.Scene,
    container: Phaser.GameObjects.Container,
    body: Phaser.GameObjects.GameObject,
    frontBefore: Phaser.GameObjects.GameObject | null,
    scale: number,
  ): boolean {
    if (!scene.textures.exists(LEVEL_UP_BACK_KEY) || !scene.textures.exists(LEVEL_UP_FRONT_KEY)) {
      return false;
    }
    const { back, front } = levelUpMeta.layers;
    if (!this.back || !this.back.active) {
      this.back = scene.add.sprite(0, 0, LEVEL_UP_BACK_KEY, 0)
        .setOrigin(back.origin.x / back.frameSize.width, back.origin.y / back.frameSize.height)
        .setScale(scale);
      const bodyIdx = container.getIndex(body);
      container.addAt(this.back, Math.max(0, bodyIdx));
    } else {
      this.back.setScale(scale).setVisible(true).setFrame(0);
    }
    if (!this.front || !this.front.active) {
      this.front = scene.add.sprite(0, 0, LEVEL_UP_FRONT_KEY, 0)
        .setOrigin(front.origin.x / front.frameSize.width, front.origin.y / front.frameSize.height)
        .setScale(scale);
      const frontIdx = frontBefore ? container.getIndex(frontBefore) : -1;
      if (frontIdx >= 0) container.addAt(this.front, frontIdx);
      else container.add(this.front);
    } else {
      this.front.setScale(scale).setVisible(true).setFrame(0);
    }
    this.elapsedMs = 0;
    return true;
  }

  /** Advance playback by `deltaMs`; hides sprites automatically when the clip ends. */
  step(deltaMs: number): void {
    if (this.elapsedMs < 0) return;
    this.elapsedMs += Math.max(0, deltaMs);
    const frame = levelUpFrameAt(this.elapsedMs);
    if (frame === null) {
      this.stop();
      return;
    }
    this.back?.setFrame(frame);
    this.front?.setFrame(frame);
  }

  stop(): void {
    this.elapsedMs = -1;
    this.back?.setVisible(false);
    this.front?.setVisible(false);
  }

  destroy(): void {
    this.elapsedMs = -1;
    this.back?.destroy();
    this.front?.destroy();
    this.back = null;
    this.front = null;
  }
}
