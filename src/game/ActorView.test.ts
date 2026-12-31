import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';
import { createDummyArena, createDummyTest } from '../sim/dummyTest';
import { RETREAT_BY_CLASS } from '../sim/emergencyRetreats';
import { createProgression } from '../sim/progression';
import { ActorView } from './ActorView';
import { BASIC_SLASH_OVERLAYS } from './SkillFxView';
import { createClassCombatant, createEncounter } from '../sim/encounter';
import { levelSetup } from '../sim/dungeon';
import { CRYPT_ROOM } from '../sim/room';
import { renderedSkillIndex } from '../sim/animation';
import { DIRECTIONS, clipLengthMs, impactTimeMs } from '../sim/clips';
import { REAPER_ANIM, REAPER_SKILL_CLIPS } from '../sim/class/reaper';
import { EQUIPMENT } from '../sim/equipment';
import { casterSheetId, wandSheet } from './assets';
import { getWeaponVisual, resolveWeaponOverlayKey } from './weaponAssets';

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
  setY: (y: number) => MockSprite;
  setDisplaySize: (width: number, height: number) => MockSprite;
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
    setY(y) { this.y = y; return this; },
    setDisplaySize(width, height) { return this.setScale(width / 32, height / 32); },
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
  const label = {
    width: 100, height: 14,
    setX: vi.fn().mockReturnThis(),
    setOrigin: vi.fn().mockReturnThis(), setResolution: vi.fn().mockReturnThis(),
    setVisible: vi.fn().mockReturnThis(), setY: vi.fn().mockReturnThis(),
  };
  const addText = vi.fn(() => label);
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
      sprite: vi.fn((_x: number, _y: number, key: string, frame = 0) => {
        const s = makeMockSprite(key).setFrame(frame);
        sprites.push(s);
        return s;
      }),
      image: vi.fn((_x: number, _y: number, key: string) => {
        const s = makeMockSprite(key).setPosition(_x, _y);
        sprites.push(s);
        return s;
      }),
      ellipse: vi.fn(() => ({ setDepth: vi.fn().mockReturnThis(), setAlpha: vi.fn().mockReturnThis(), destroy: vi.fn() })),
      graphics: vi.fn(makeGraphics),
      container: vi.fn(makeContainer),
      text: addText,
    },
    textures: { exists: () => false },
  } as unknown as Phaser.Scene;
  return { scene, sprites, addText, label };
}

it('centers the element icon and monster level label above the health bar until death', () => {
  const enc = createEncounter(levelSetup(2));
  const monster = enc.actors.find((actor) => actor.team === 'crypt')!;
  const { scene, sprites, addText, label } = makeFakeScene();
  monster.stats.element = 'fire';
  const view = new ActorView(scene, monster, null, null);
  expect(addText).toHaveBeenCalledWith(0, 0, 'Lv. 4 Crypt Skeleton', expect.any(Object));
  const icon = sprites.find(({ texture }) => texture.key === 'element-icon-fire')!;
  expect(label.setX).toHaveBeenCalledWith(-41);
  expect(icon.x).toBe(-43);
  expect(icon.originX).toBe(1);
  view.sync(monster, CRYPT_ROOM.projection, false, 0, true);
  expect(label.setVisible).toHaveBeenLastCalledWith(true);
  expect(icon.visible).toBe(true);
  expect(icon.y).toBe(label.setY.mock.lastCall![0] - label.height / 2);
  monster.state = 'dead';
  monster.hp = 0;
  view.sync(monster, CRYPT_ROOM.projection, false, 0, true);
  expect(label.setVisible).toHaveBeenLastCalledWith(false);
  expect(icon.visible).toBe(false);
});

describe('Blender kits', () => {
  const kits = ['crusader', 'ninja', 'reaper', 'wizard', 'priest', 'fencer', 'aegis-sage', 'cryomancer', 'necromancer', 'druid'] as const;
  const counts = [5, 5, 6, 5, 5, 6, 6, 8, 8, 8];
  const poses = import.meta.glob('../../assets/characters/*/source/blender/out/*-poses.json');

  it.each(kits)('loads every %s equipment layer and swaps weapons on the same NE frame', classId => {
    const actor = createClassCombatant({ id: 'preview', classId, team: 'hero', pos: { gx: 1, gy: 1 }, facing: 'ne' });
    const { scene, sprites } = makeFakeScene();
    scene.textures.exists = () => true;
    const view = new ActorView(scene, actor, null, null, actor.caster ? casterSheetId(actor.caster) : actor.anim.id, 1, false);
    expect(actor.anim.clips.idle.framesPerDirection).toBe(6);
    expect(actor.anim.clips.walk.framesPerDirection).toBe(8);
    const weapons = EQUIPMENT.filter(item => getWeaponVisual(item.id)?.troopId === classId);
    expect(weapons.length).toBe(counts[kits.indexOf(classId)]);
    const actions = Object.keys(poses).filter(path => path.includes('/' + classId + '/'))
      .map(path => path.split('/').pop()!.replace('-poses.json', ''));
    for (const { id } of weapons) {
      const visual = getWeaponVisual(id)!;
      expect(visual.frameSize).toEqual(actor.anim.frameSize);
      for (const action of actions) {
        const overlay = visual.overlays[action];
        expect(overlay?.mainUrl, id + '/' + action).toContain('/source/blender/out/weapons/');
        if (classId === 'crusader') expect(overlay.offhandUrl).toContain('/source/blender/out/weapons/');
      }
      actor.equippedWeaponId = id;
      actor.state = 'walk';
      view.sync(actor, CRYPT_ROOM.projection, false, 0, true);
      const gear = sprites.find(sprite => sprite.texture.key === resolveWeaponOverlayKey(id, classId, 'walk'));
      expect(gear?.frame.name).toBe(sprites[0].frame.name);
      expect(gear?.frame.name).toBeGreaterThanOrEqual(24);
    }
    actor.equippedWeaponId = null;
    view.sync(actor, CRYPT_ROOM.projection, false, 0, true);
    expect(sprites.some(s => s.visible && s.texture.key.startsWith('weapon-ov-'))).toBe(false);
    if (actor.caster) {
      expect(wandSheet(actor.caster, 'attack')).toContain('-wand-cast-');
      expect(sprites.some(s => s.visible && s.texture.key === classId + '-wand-walk')).toBe(true);
    }
  });

  it('shows the contact poses at the simulation hit cues', () => {
    expect(renderedSkillIndex('judgement-smite', 3)).toBe(4);
    expect(renderedSkillIndex('piercing-lunge', 5)).toBe(3);
    expect(renderedSkillIndex('riposte', 5)).toBe(3);
  });

  it('keeps Reaper contact and recovery times while playing the Blender sweep', () => {
    const clips = [REAPER_ANIM.clips.attack, REAPER_SKILL_CLIPS['blood-harvest'], REAPER_SKILL_CLIPS['executioners-mark']];
    expect(clips.map(c => [c.impactIndex, impactTimeMs(c), clipLengthMs(c)])).toEqual([
      [3, 275, 625], [3, 300, 685], [3, 335, 715],
    ]);
  });

  it.each(DIRECTIONS)('aligns all six Reaper blades through the %s sweep', facing => {
    const actor = createClassCombatant({ id: 'preview', classId: 'reaper', team: 'hero', pos: { gx: 1, gy: 1 }, facing });
    const { scene, sprites } = makeFakeScene();
    scene.textures.exists = () => true;
    const view = new ActorView(scene, actor, null, null, 'reaper', 1, false);
    const weapons = EQUIPMENT.filter(item => getWeaponVisual(item.id)?.troopId === 'reaper');
    expect(weapons).toHaveLength(6);
    actor.state = 'attack';
    for (const { id } of weapons) {
      actor.equippedWeaponId = id;
      actor.stateMs = 0;
      for (const [i, ms] of actor.anim.clips.attack.durationMs.entries()) {
        view.sync(actor, CRYPT_ROOM.projection, false, actor.stateMs, true);
        const blade = sprites.find(s => s.texture.key === resolveWeaponOverlayKey(id, 'reaper', 'attack'));
        const frame = DIRECTIONS.indexOf(facing) * 7 + i;
        for (const layer of [sprites[0], blade]) {
          expect(layer).toMatchObject({ visible: true, frame: { name: frame }, originX: .5, originY: .75, flipX: false, flipY: false });
        }
        actor.stateMs += ms;
      }
    }
  });
});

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

  it.each([
    ['warden:1', 'warden-sword-swing', 'sw', 1, 2, undefined, undefined],
    ['crusader:1', 'crusader-mace-strike', 'nw', 2, 3, undefined, undefined],
    ['merchant:1', 'merchant-axe-swing', 'ne', 3, 2, undefined, undefined],
    ['reaper:1', 'reaper-scythe-sweep', 'se', 0, 3, undefined, undefined],
    ['rogue:1', 'rogue-dagger-slash', 'sw', 1, 2, 'attack', undefined],
    ['rogue:1', 'rogue-dagger-slash:off', 'ne', 3, 2, 'attack-off', undefined],
    ['fencer:1', 'fencer-rapier-thrust', 'se', 0, 2, undefined, undefined],
    ['brawler:1', 'brawler-jab-cross', 'nw', 2, 1, undefined, undefined],
    ['samurai:1', 'samurai-twin-katana', 'se', 0, 3, undefined, 'attack-main'],
    ['samurai:1', 'samurai-twin-katana:off', 'nw', 2, 3, undefined, 'attack-off'],
    ['dragoon:1', 'dragoon-halberd-thrust', 'ne', 3, 3, undefined, undefined],
  ] as const)('plays the 4-dir basic slash overlay locked to %s (%s) attack poses and hides when idle', (slot, overlayKey, facing, row, impactIdx, rogueBasicClip, samuraiBasicClip) => {
    const dummy = createDummyTest(createProgression(), createDummyArena(42), [slot], null);
    const hero = dummy
      ? dummy.encounter.actors[0]
      : createClassCombatant({ id: slot, classId: slot.split(':')[0] as 'fencer', team: 'hero', pos: { gx: 2, gy: 2 }, facing });
    const projection = dummy ? dummy.encounter.room.projection : CRYPT_ROOM.projection;
    const overlay = BASIC_SLASH_OVERLAYS[overlayKey];
    const { scene, sprites } = makeFakeScene();
    scene.textures.exists = (key: string) => key === overlay.key;
    const view = new ActorView(scene, hero, null, null, hero.anim.id, 2, false);
    const clip = hero.anim.clips.attack;
    const lengthMs = clipLengthMs(clip);
    const frameTime = clip.durationMs.slice(0, impactIdx).reduce((a, b) => a + b, 0);

    hero.state = 'attack';
    hero.facing = facing;
    hero.attack = {
      id: 1,
      targetId: 'dummy',
      elapsedMs: frameTime,
      impactMs: impactTimeMs(clip),
      impactClipMs: impactTimeMs(clip),
      lengthMs,
      windupScale: 1,
      timeScale: 1,
      castMs: 0,
      hitApplied: false,
      skillId: null,
      skillClip: null,
      ...(rogueBasicClip ? { rogueBasicClip } : {}),
      ...(samuraiBasicClip ? { samuraiBasicClip } : {}),
    };

    view.sync(hero, projection, false, 200, true);
    const slash = sprites.find((s) => s.texture.key === overlay.key);
    expect(slash).toBeDefined();
    expect(slash!.visible).toBe(true);
    expect(slash!.frame.name).toBe(row * clip.framesPerDirection + impactIdx);

    hero.state = 'idle';
    hero.attack = null;
    view.sync(hero, projection, false, 600, true);
    expect(slash!.visible).toBe(false);
  });
});
