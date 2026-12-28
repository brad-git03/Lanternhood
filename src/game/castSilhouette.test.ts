import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';
import { ACTOR_CAST_SHADOW_DEPTH, ActorCastShadow, CRYPT_SHADOW_STYLE } from './castSilhouette';
import * as groundBaker from './groundBaker';

vi.mock('phaser', () => ({ default: {} }));

function makeMockImage(key: string) {
  return {
    textureKey: key,
    x: 0,
    y: 0,
    originX: 0.5,
    originY: 0.5,
    scaleX: 1,
    scaleY: 1,
    alpha: 1,
    depth: 0,
    visible: true,
    destroyed: false,
    setTexture(k: string) { this.textureKey = k; return this; },
    setOrigin(x: number, y = x) { this.originX = x; this.originY = y; return this; },
    setPosition(x: number, y: number) { this.x = x; this.y = y; return this; },
    setScale(x: number, y = x) { this.scaleX = x; this.scaleY = y; return this; },
    setAlpha(a: number) { this.alpha = a; return this; },
    setDepth(d: number) { this.depth = d; return this; },
    setVisible(v: boolean) { this.visible = v; return this; },
    destroy() { this.destroyed = true; },
  };
}

describe('ActorCastShadow', () => {
  it('places a skewed silhouette on the ground-plane depth and mirrors style, visibility, and destroy', () => {
    const images: ReturnType<typeof makeMockImage>[] = [];
    const scene = {
      add: {
        image: vi.fn((_x: number, _y: number, key: string) => {
          const img = makeMockImage(key);
          images.push(img);
          return img;
        }),
      },
      textures: {},
    } as unknown as Phaser.Scene;

    const spy = vi.spyOn(groundBaker, 'getSilhouetteMeta').mockImplementation((_s, req) => ({
      texKey: `__sil:${req.key}:${req.frame ?? 0}:${req.color.toString(16)}`,
      outW: 64,
      outH: 32,
      outAnchorX: 24,
      outAnchorY: 28,
    }));

    const shadow = new ActorCastShadow(scene, CRYPT_SHADOW_STYLE);
    shadow.sync({
      key: 'warden-idle',
      frame: 2,
      x: 100.4,
      y: 200.6,
      originX: 0.5,
      originY: 0.9,
      scaleX: 2,
      scaleY: 2,
      flipX: false,
      visible: true,
    });

    expect(images).toHaveLength(1);
    const img = images[0];
    expect(img.depth).toBe(ACTOR_CAST_SHADOW_DEPTH);
    expect(img.textureKey).toBe('__sil:warden-idle:2:b121c');
    expect(img.x).toBe(100);
    expect(img.y).toBe(201);
    expect(img.originX).toBeCloseTo(24 / 64, 5);
    expect(img.originY).toBeCloseTo(28 / 32, 5);
    expect(img.scaleX).toBe(2);
    expect(img.alpha).toBeCloseTo(CRYPT_SHADOW_STYLE.alpha, 5);
    expect(img.visible).toBe(true);

    // Biome + day/night style update attenuates alpha immediately and swaps tint on next sync.
    shadow.setStyle(0x2e1608, 0.16);
    expect(img.alpha).toBeCloseTo(0.16, 5);
    shadow.sync({
      key: 'warden-walk',
      frame: 5,
      x: 120,
      y: 210,
      originX: 0.5,
      originY: 0.9,
      scaleX: 2,
      scaleY: 2,
      visible: true,
      alpha: 0.5,
    });
    expect(img.textureKey).toBe('__sil:warden-walk:5:2e1608');
    expect(img.alpha).toBeCloseTo(0.08, 5);

    // Hiding (e.g. death / gone / stealth) conceals without destroying.
    shadow.sync({
      key: 'warden-death',
      frame: 3,
      x: 120,
      y: 210,
      originX: 0.5,
      originY: 0.9,
      scaleX: 2,
      scaleY: 2,
      visible: false,
    });
    expect(img.visible).toBe(false);

    shadow.destroy();
    expect(img.destroyed).toBe(true);
    spy.mockRestore();
  });

  it('skips silhouette generation completely when hidden or zero alpha', () => {
    const scene = { add: { image: vi.fn() }, textures: {} } as unknown as Phaser.Scene;
    const spy = vi.spyOn(groundBaker, 'getSilhouetteMeta');
    const shadow = new ActorCastShadow(scene, { color: 0x0b121c, alpha: 0.3 });

    shadow.sync({
      key: 'skeleton-death',
      frame: 4,
      x: 50,
      y: 60,
      originX: 0.5,
      originY: 0.9,
      scaleX: 2,
      scaleY: 2,
      visible: false,
    });
    shadow.sync({
      key: 'rogue-idle',
      frame: 0,
      x: 50,
      y: 60,
      originX: 0.5,
      originY: 0.9,
      scaleX: 2,
      scaleY: 2,
      visible: true,
      alpha: 0,
    });

    expect(spy).not.toHaveBeenCalled();
    expect(scene.add.image).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
