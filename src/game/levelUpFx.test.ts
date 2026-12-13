import { describe, expect, it } from 'vitest';
import type Phaser from 'phaser';
import {
  LEVEL_UP_BACK_KEY,
  LEVEL_UP_DURATION_MS,
  LEVEL_UP_FRONT_KEY,
  LevelUpEffect,
  levelUpFrameAt,
} from './levelUpFx';
import { addPartyCombatXp, addXp, createProgression, leveledUpTroopIds } from '../sim/progression';
import { createEncounter, restoreActorsOnLevelUp, SETUPS } from '../sim/encounter';

interface MockSprite {
  active: boolean;
  key: string;
  frame: number;
  visible: boolean;
  scale: number;
  originX: number;
  originY: number;
  setOrigin: (x: number, y: number) => MockSprite;
  setScale: (s: number) => MockSprite;
  setVisible: (v: boolean) => MockSprite;
  setFrame: (f: number) => MockSprite;
  destroy: () => void;
}

function makeMockScene(hasTextures = true) {
  const sprites: MockSprite[] = [];
  const makeSprite = (key: string, frame: number): MockSprite => {
    const s: MockSprite = {
      active: true,
      key,
      frame,
      visible: true,
      scale: 1,
      originX: 0.5,
      originY: 0.5,
      setOrigin(x, y) { this.originX = x; this.originY = y; return this; },
      setScale(sc) { this.scale = sc; return this; },
      setVisible(v) { this.visible = v; return this; },
      setFrame(f) { this.frame = f; return this; },
      destroy() { this.active = false; },
    };
    sprites.push(s);
    return s;
  };
  const scene = {
    textures: {
      exists: (key: string) => hasTextures && (key === LEVEL_UP_BACK_KEY || key === LEVEL_UP_FRONT_KEY),
    },
    add: {
      sprite: (_x: number, _y: number, key: string, frame = 0) => makeSprite(key, frame),
    },
  } as unknown as Phaser.Scene;
  return { scene, sprites };
}

function makeMockContainer(children: unknown[]) {
  return {
    list: children,
    getIndex: (obj: unknown) => children.indexOf(obj),
    addAt: (obj: unknown, index: number) => { children.splice(index, 0, obj); },
    add: (obj: unknown) => { children.push(obj); },
  } as unknown as Phaser.GameObjects.Container;
}

describe('levelUpFx', () => {
  it('resolves frame indices across the authored 1200 ms clip', () => {
    expect(levelUpFrameAt(0)).toBe(0);
    expect(levelUpFrameAt(64)).toBe(0);
    expect(levelUpFrameAt(65)).toBe(1);
    expect(levelUpFrameAt(LEVEL_UP_DURATION_MS - 1)).toBe(15);
    expect(levelUpFrameAt(LEVEL_UP_DURATION_MS)).toBeNull();
    expect(levelUpFrameAt(LEVEL_UP_DURATION_MS + 500)).toBeNull();
  });

  it('layers back behind body and front in front of body, then hides on completion', () => {
    const { scene, sprites } = makeMockScene(true);
    const shadow = { name: 'shadow' };
    const body = { name: 'body' };
    const weapon = { name: 'weapon' };
    const hpBar = { name: 'hpBar' };
    const list: unknown[] = [shadow, body, weapon, hpBar];
    const container = makeMockContainer(list);

    const fx = new LevelUpEffect();
    expect(fx.trigger(scene, container, body as never, hpBar as never, 0.5)).toBe(true);
    expect(fx.active).toBe(true);
    expect(sprites).toHaveLength(2);
    const [back, front] = sprites;
    expect(back.key).toBe(LEVEL_UP_BACK_KEY);
    expect(front.key).toBe(LEVEL_UP_FRONT_KEY);
    expect(back.scale).toBe(0.5);
    expect(front.scale).toBe(0.5);
    expect(list.indexOf(back)).toBeLessThan(list.indexOf(body));
    expect(list.indexOf(front)).toBeGreaterThan(list.indexOf(weapon));
    expect(list.indexOf(front)).toBeLessThan(list.indexOf(hpBar));

    fx.step(65);
    expect(back.frame).toBe(1);
    expect(front.frame).toBe(1);

    fx.step(LEVEL_UP_DURATION_MS);
    expect(fx.active).toBe(false);
    expect(back.visible).toBe(false);
    expect(front.visible).toBe(false);

    // Re-triggering reuses the existing sprites from frame 0.
    expect(fx.trigger(scene, container, body as never, hpBar as never, 1)).toBe(true);
    expect(sprites).toHaveLength(2);
    expect(back.visible).toBe(true);
    expect(back.frame).toBe(0);
    expect(back.scale).toBe(1);
  });

  it('detects level-ups for any troop including non-warden characters', () => {
    const p0 = createProgression();
    const noLevel = addXp(p0, 10, 'wizard').state;
    expect(leveledUpTroopIds(p0, noLevel)).toEqual([]);

    const wizardUp = addXp(p0, 500, 'wizard').state;
    expect(leveledUpTroopIds(p0, wizardUp)).toEqual(['wizard']);

    const partyUp = addPartyCombatXp(p0, ['warden', 'wizard', 'priest'], 500).state;
    expect(leveledUpTroopIds(p0, partyUp).sort()).toEqual(['priest', 'warden', 'wizard']);
  });

  it('restores full HP and SP on living leveled-up heroes without reviving dead ones', () => {
    const enc = createEncounter(SETUPS.find((s) => s.id === 'crypt-party') ?? SETUPS[0]);
    const warden = enc.actors.find((a) => a.id === 'warden')!;
    const wizard = enc.actors.find((a) => a.id === 'wizard')!;
    const priest = enc.actors.find((a) => a.id === 'priest')!;

    warden.hp = 5;
    warden.mp = 2;
    wizard.hp = 3;
    wizard.mp = 0;
    priest.hp = 0;
    priest.state = 'dead';
    priest.mp = 0;

    const restored = restoreActorsOnLevelUp(enc, ['warden', 'priest']);
    expect(restored).toEqual(['warden']);
    expect(warden.hp).toBe(warden.stats.maxHp);
    expect(warden.mp).toBe(warden.stats.maxMp);
    // Wizard did not level up, so HP/SP stay unchanged.
    expect(wizard.hp).toBe(3);
    expect(wizard.mp).toBe(0);
    // Dead Priest is not revived.
    expect(priest.hp).toBe(0);
    expect(priest.state).toBe('dead');
  });
});
