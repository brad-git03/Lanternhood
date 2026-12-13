import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';
import { createDummyArena, createDummyTest } from '../sim/dummyTest';
import { RETREAT_BY_CLASS } from '../sim/emergencyRetreats';
import { createProgression } from '../sim/progression';
import { ActorView } from './ActorView';

vi.mock('phaser', () => ({
  default: {
    Math: {
      Clamp: (v: number, min: number, max: number) => Math.max(min, Math.min(max, v)),
      DegToRad: (deg: number) => (deg * Math.PI) / 180,
    },
    Display: {
      Color: {
        GetColor: (r: number, g: number, b: number) => (r << 16) | (g << 8) | b,
      },
    },
  },
}));

interface MockSprite {
  active: boolean;
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
  visible: boolean;
  flipX: boolean;
  flipY: boolean;
  originX: number;
  originY: number;
  isTinted: boolean;
  tintTopLeft: number;
  tintFill: boolean;
  texture: { key: string };
  frame: { name: number };
  setOrigin: (x: number, y?: number) => MockSprite;
  setScale: (x: number, y?: number) => MockSprite;
  setPosition: (x: number, y: number) => MockSprite;
  setRotation: (r: number) => MockSprite;
  setAngle: (deg: number) => MockSprite;
  setAlpha: (a: number) => MockSprite;
  setVisible: (v: boolean) => MockSprite;
  setFlipX: (v: boolean) => MockSprite;
  setFlip: (x: boolean, y: boolean) => MockSprite;
  setTexture: (key: string, frame?: number) => MockSprite;
  setFrame: (frame: number) => MockSprite;
  setTint: (c: number) => MockSprite;
  setTintFill: (c: number) => MockSprite;
  clearTint: () => MockSprite;
  destroy: () => void;
}

function makeMockSprite(key: string): MockSprite {
  const s: MockSprite = {
    active: true,
    x: 0,
    y: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    alpha: 1,
    visible: true,
    flipX: false,
    flipY: false,
    originX: 0.5,
    originY: 0.5,
    isTinted: false,
    tintTopLeft: 0xffffff,
    tintFill: false,
    texture: { key },
    frame: { name: 0 },
    setOrigin(x, y = x) { this.originX = x; this.originY = y; return this; },
    setScale(x, y = x) { this.scaleX = x; this.scaleY = y; return this; },
    setPosition(x, y) { this.x = x; this.y = y; return this; },
    setRotation(r) { this.rotation = r; return this; },
    setAngle(deg) { this.rotation = (deg * Math.PI) / 180; return this; },
    setAlpha(a) { this.alpha = a; return this; },
    setVisible(v) { this.visible = v; return this; },
    setFlipX(v) { this.flipX = v; return this; },
    setFlip(x, y) { this.flipX = x; this.flipY = y; return this; },
    setTexture(k, f = 0) { this.texture.key = k; this.frame.name = f; return this; },
    setFrame(f) { this.frame.name = f; return this; },
    setTint(c) { this.isTinted = true; this.tintTopLeft = c; this.tintFill = false; return this; },
    setTintFill(c) { this.isTinted = true; this.tintTopLeft = c; this.tintFill = true; return this; },
    clearTint() { this.isTinted = false; this.tintFill = false; return this; },
    destroy() { this.active = false; },
  };
  return s;
}

function makeFakeScene() {
  const sprites: MockSprite[] = [];
  const makeGraphics = () => ({
    visible: true,
    setVisible: vi.fn().mockReturnThis(),
    clear: vi.fn().mockReturnThis(),
    fillStyle: vi.fn().mockReturnThis(),
    fillRect: vi.fn().mockReturnThis(),
    lineStyle: vi.fn().mockReturnThis(),
    strokeRect: vi.fn().mockReturnThis(),
    lineBetween: vi.fn().mockReturnThis(),
    destroy: vi.fn(),
  });
  const makeContainer = (_x: number, _y: number, children: unknown[] = []) => {
    const list = [...children];
    return {
      x: 0,
      y: 0,
      visible: true,
      depth: 0,
      setPosition(x: number, y: number) { this.x = x; this.y = y; return this; },
      setDepth(d: number) { this.depth = d; return this; },
      setVisible(v: boolean) { this.visible = v; return this; },
      getIndex(child: unknown) { return list.indexOf(child); },
      add(child: unknown) { list.push(child); return this; },
      addAt(child: unknown, idx: number) { list.splice(idx, 0, child); return this; },
      moveTo(child: unknown, idx: number) {
        const cur = list.indexOf(child);
        if (cur >= 0) list.splice(cur, 1);
        list.splice(idx, 0, child);
        return this;
      },
      moveAbove: vi.fn().mockReturnThis(),
      moveBelow: vi.fn().mockReturnThis(),
      destroy: vi.fn(),
    };
  };
  const scene = {
    add: {
      sprite: vi.fn((_x: number, _y: number, key: string) => {
        const s = makeMockSprite(key);
        sprites.push(s);
        return s;
      }),
      image: vi.fn((_x: number, _y: number, key: string) => {
        const s = makeMockSprite(key);
        sprites.push(s);
        return s;
      }),
      ellipse: vi.fn(() => ({ setDepth: vi.fn().mockReturnThis(), destroy: vi.fn() })),
      graphics: vi.fn(makeGraphics),
      container: vi.fn(makeContainer),
    },
    textures: { exists: () => false },
  } as unknown as Phaser.Scene;
  return { scene, sprites };
}

describe('ActorView scale and pose stability', () => {
  it.each([
    ['warden', 'slide'],
    ['merchant', 'roll'],
    ['dragoon', 'vault'],
  ] as const)('does not compound squash or offset when %s (%s) is hit during emergency retreat', (heroClass, _mode) => {
    const { encounter } = createDummyTest(createProgression(), createDummyArena(42), [`${heroClass}:1`], null)!;
    const hero = encounter.actors[0];
    const profile = RETREAT_BY_CLASS[heroClass]!;
    const { scene, sprites } = makeFakeScene();
    const scale = 1;
    const view = new ActorView(scene, hero, null, null, hero.anim.id, scale, false);
    const body = sprites[0];
    const proj = encounter.room.projection;

    hero.emergencyRetreat = {
      profile,
      facing: 'se',
      from: { ...hero.pos },
      to: { gx: hero.pos.gx - 1, gy: hero.pos.gy },
      elapsed: profile.windup,
      trail: 0,
      arrived: false,
    };
    view.triggerHitReaction(0, 1, 0, true);

    // Step 20 frames across overlapping retreat + critical hit reaction.
    for (let step = 0; step < 20; step++) {
      const now = step * 16;
      hero.emergencyRetreat.elapsed = profile.windup + now;
      view.sync(hero, proj, false, now, true);
      // Scale must stay within single-frame bounds (never compounding flat or stretched).
      expect(body.scaleX).toBeGreaterThanOrEqual(scale);
      expect(body.scaleX).toBeLessThanOrEqual(scale * 1.17);
      expect(body.scaleY).toBeGreaterThanOrEqual(scale * 0.72);
      expect(body.scaleY).toBeLessThanOrEqual(scale);
    }

    // Once both retreat and hit reaction end, sprites return to exact baseline.
    hero.emergencyRetreat = undefined;
    view.sync(hero, proj, false, 500, true);
    expect(body.scaleX).toBe(scale);
    expect(body.scaleY).toBe(scale);
    expect(body.x).toBe(0);
    expect(body.y).toBe(0);
    expect(body.rotation).toBe(0);
    expect(body.alpha).toBe(1);
  });

  it('recovers baseline scale on the next sync even if sprite scale was corrupted externally', () => {
    const { encounter } = createDummyTest(createProgression(), createDummyArena(42), ['dragoon:1'], null)!;
    const hero = encounter.actors[0];
    const { scene, sprites } = makeFakeScene();
    const scale = 2;
    const view = new ActorView(scene, hero, null, null, hero.anim.id, scale, false);
    const body = sprites[0];

    body.setScale(5, 0.1).setPosition(40, -30).setRotation(1.2).setAlpha(0.2);
    view.sync(hero, encounter.room.projection, false, 100, true);

    expect(body.scaleX).toBe(scale);
    expect(body.scaleY).toBe(scale);
    expect(body.x).toBe(0);
    expect(body.y).toBe(0);
    expect(body.rotation).toBe(0);
    expect(body.alpha).toBe(1);
  });
});
