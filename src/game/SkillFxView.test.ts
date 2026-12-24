import type Phaser from 'phaser';
import { expect, it, vi } from 'vitest';
import { createDummyArena, createDummyTest } from '../sim/dummyTest';
import { createProgression } from '../sim/progression';
import { createSkillDemo } from '../sim/encounter';
import { CRYPT_ROOM } from '../sim/room';
import { SkillFxView } from './SkillFxView';
import * as scales from './skillFxScales';

vi.mock('phaser', () => ({ default: {} }));

function fakeSkillView() {
  const makeSprite = () => ({
    active: true,
    scaleX: 1,
    scaleY: 1,
    setOrigin: vi.fn().mockReturnThis(),
    setFrame: vi.fn().mockReturnThis(),
    setPosition: vi.fn().mockReturnThis(),
    setRotation: vi.fn<(angle: number) => void>().mockReturnThis(),
    setScale: vi.fn(function (this: { scaleX: number; scaleY: number }, x: number, y = x) {
      this.scaleX = x;
      this.scaleY = y;
      return this;
    }),
    setDepth: vi.fn().mockReturnThis(),
    setVisible: vi.fn().mockReturnThis(),
    setTexture: vi.fn().mockReturnThis(),
    setAlpha: vi.fn().mockReturnThis(),
    setTint: vi.fn().mockReturnThis(),
    clearTint: vi.fn().mockReturnThis(),
    destroy: vi.fn(),
  });
  const addSprite = vi.fn(makeSprite);
  const scene = { add: { sprite: addSprite }, textures: { exists: () => true } } as unknown as Phaser.Scene;
  const view = new SkillFxView(scene, () => null, () => {}, 1, { showWarningTiles: false });
  return { view, addSprite };
}

it('uses the resolved Rogue hand, facing and speed for the impact trail', () => {
  const { encounter } = createDummyTest(createProgression(), createDummyArena(42), ['rogue:1'], null)!;
  const [rogue, target] = encounter.actors;
  const { view, addSprite } = fakeSkillView();
  encounter.events.push({
    type: 'hit', t: 0, attackId: 1, attacker: rogue.id, target: target.id,
    damage: 1, hpLost: 1, hpAfter: target.hp, critical: false,
    rogueThrust: { clip: 'attack-off', facing: 'nw', origin: { ...rogue.pos }, timeScale: 2 },
  });
  view.sync(encounter, true);
  expect(addSprite).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 'fx-rogue-thrust', 12);
  const sprite = addSprite.mock.results[0].value;
  expect(sprite.setFrame).toHaveBeenLastCalledWith(12);
  encounter.timeMs = 23;
  view.sync(encounter, true);
  expect(sprite.setFrame).toHaveBeenLastCalledWith(13);
  encounter.timeMs = 50;
  view.sync(encounter, true);
  expect(sprite.destroy).toHaveBeenCalledTimes(1);
});

it.each([
  ['se', 0], ['sw', 6], ['nw', 12], ['ne', 18],
] as const)('plays every %s Dragon Dash frame after Dummy Test drains the cast event', (facing, offset) => {
  const { encounter } = createDummyTest(createProgression(), createDummyArena(42), ['dragoon:1'], null)!;
  const [dragoon] = encounter.actors;
  const { view, addSprite } = fakeSkillView();

  encounter.events.push({
    t: 0, type: 'ultimate-fx', castId: 1, skillId: 'dragoon-dragon-dash',
    effect: 'spectral-dragon', source: dragoon.id, at: dragoon.pos, follow: dragoon.id, facing,
    mode: 'aim', to: { gx: dragoon.pos.gx + 1, gy: dragoon.pos.gy },
  });
  view.sync(encounter, true);
  const sprite = addSprite.mock.results[0].value;
  encounter.events.length = 0;

  for (const time of [40, 80, 120, 160, 200]) {
    encounter.timeMs = time;
    view.sync(encounter, true);
  }
  expect(addSprite).toHaveBeenCalledTimes(1);
  expect(sprite.setFrame.mock.calls).toEqual([0, 1, 2, 3, 4, 5].map((frame) => [offset + frame]));
  expect(sprite.setRotation.mock.calls).toEqual([[0], [0], [0], [0], [0], [0]]);
  expect(sprite.destroy).not.toHaveBeenCalled();

  encounter.timeMs = 250;
  view.sync(encounter, true);
  expect(sprite.destroy).toHaveBeenCalledTimes(1);
});

it('scales regular skills, ultimates, and Arcane Barrier while keeping tile markers aligned', () => {
  const { encounter } = createDummyTest(createProgression(), createDummyArena(42), ['dragoon:1'], null)!;
  const [dragoon] = encounter.actors;
  const { view, addSprite } = fakeSkillView();
  const multiplier = vi.spyOn(scales, 'skillFxScale').mockImplementation((skillId) => {
    if (skillId === 'dragoon-dragonrend-sweep') return 1.5;
    if (skillId === 'wizard-thunderstorm') return 2;
    if (skillId === 'aegis-sage-arcane-barrier') return 0.75;
    return skillId === 'wizard-storm-rain' ? 3 : 1;
  });
  try {
    encounter.events.push(
      { t: 0, type: 'dragonrend-sweep', source: dragoon.id, facing: 'se' },
      { t: 0, type: 'ultimate-fx', castId: 1, skillId: 'wizard-thunderstorm',
        effect: 'lightning-bolt', source: dragoon.id, at: dragoon.pos },
      { t: 0, type: 'storm-mark', stormId: 1, source: dragoon.id, skillId: 'wizard-storm-rain',
        center: dragoon.pos, cells: [] },
    );
    encounter.arcaneBarriers = { hero: {
      source: dragoon.id, center: dragoon.pos, facing: 'se',
      startedAt: 0, protectsAt: 400, endsAt: 5000, bossReduction: 0.6,
    } };
    view.sync(encounter);
    expect(addSprite.mock.results.map(({ value }) => value.scaleX)).toEqual([3.75, 3.75, 1, 0.75, 0.75, 2]);
  } finally {
    multiplier.mockRestore();
  }
});

it('keeps Grand Symphony waves and spiral anchored on the moving Bard until it ends', () => {
  const { encounter } = createDummyTest(createProgression(), createDummyArena(42), ['bard:1'], null)!;
  const [bard] = encounter.actors;
  const { view, addSprite } = fakeSkillView();
  bard.grandSymphony = {
    castId: 1, untilMs: 8000, nextTickMs: 1000, tickMs: 1000,
    damagePct: 20, reductionPct: 15, manaPerTick: 2,
  };
  const start = { ...bard.pos };
  encounter.events.push(
    {
      t: 0, type: 'ultimate-fx', castId: 1, skillId: 'bard-grand-symphony',
      effect: 'golden-spiral', source: bard.id, at: start, follow: bard.id, offsetY: -18,
    },
    {
      t: 0, type: 'ultimate-fx', castId: 1, skillId: 'bard-grand-symphony',
      effect: 'prismatic-waves', source: bard.id, at: start, follow: bard.id, untilMs: 8000,
    },
  );
  view.sync(encounter, true);
  encounter.events.length = 0;

  const spiral = addSprite.mock.results[0].value;
  const waves = addSprite.mock.results[1].value;
  const initialSpiralPos = spiral.setPosition.mock.calls.at(-1);
  const initialWavesPos = waves.setPosition.mock.calls.at(-1);

  bard.pos = { gx: start.gx + 2, gy: start.gy + 1 };
  encounter.timeMs = 500;
  view.sync(encounter, true);
  expect(spiral.setPosition.mock.calls.at(-1)).not.toEqual(initialSpiralPos);
  expect(waves.setPosition.mock.calls.at(-1)).not.toEqual(initialWavesPos);
  expect(waves.destroy).not.toHaveBeenCalled();

  encounter.timeMs = 8000;
  view.sync(encounter, true);
  expect(waves.destroy).toHaveBeenCalledTimes(1);
});

it('shows a contact spark for both Greed hits and ends the coin at the confirmed stun expiry', () => {
  const { encounter } = createDummyTest(createProgression(), createDummyArena(42), ['merchant:1'], null)!;
  const [merchant, target] = encounter.actors;
  const { view, addSprite } = fakeSkillView();
  const impact = { type: 'greed-combat-hit' as const, t: 0, source: merchant.id, target: target.id, at: target.pos };
  encounter.events.push(impact);
  view.sync(encounter);
  expect(addSprite).toHaveBeenCalledTimes(1);
  expect(addSprite).toHaveBeenLastCalledWith(expect.any(Number), expect.any(Number), 'fx-merchant-greed-fire-contact', 0);

  encounter.timeMs = 100;
  target.stunUntilMs = 850;
  encounter.events.push({ ...impact, t: 100, stunUntilMs: 850 });
  view.sync(encounter);
  expect(addSprite).toHaveBeenCalledTimes(3);
  expect(addSprite).toHaveBeenLastCalledWith(expect.any(Number), expect.any(Number), 'fx-merchant-greed-coin-stun', 0);
  const coin = addSprite.mock.results[2].value;
  expect(coin.setFrame).toHaveBeenLastCalledWith(0);
  encounter.timeMs = 400;
  view.sync(encounter);
  expect(coin.setFrame).toHaveBeenLastCalledWith(5);
  encounter.timeMs = 849;
  view.sync(encounter);
  expect(coin.setFrame).toHaveBeenLastCalledWith(7);
  encounter.timeMs = 850;
  view.sync(encounter);
  expect(coin.destroy).toHaveBeenCalledTimes(1);
});

it('moves Divine Retribution with its Crusader and removes glints when allies leave', () => {
  const { encounter } = createDummyTest(createProgression(), createDummyArena(42), ['crusader:1', 'warden:1'], null)!;
  const [crusader, ally] = encounter.actors;
  const { view, addSprite } = fakeSkillView();
  crusader.pos = { gx: 0, gy: 0 };
  ally.pos = { gx: 1.4, gy: 1.4 };
  crusader.divineWard = { startedAt: 0, endsAt: 6000, reductionPct: 25 };
  view.sync(encounter);
  expect(addSprite).toHaveBeenCalledTimes(3);
  const ward = addSprite.mock.results[0].value;
  const glint = addSprite.mock.results[2].value;
  const start = ward.setPosition.mock.calls.at(-1);
  crusader.pos = { gx: 3, gy: 0 };
  encounter.timeMs = 500;
  view.sync(encounter);
  expect(ward.setPosition.mock.calls.at(-1)).not.toEqual(start);
  expect(glint.destroy).toHaveBeenCalledTimes(1);
  expect(addSprite).toHaveBeenCalledTimes(3);

  encounter.events.push({ type: 'divine-ward-block', t: 500, target: crusader.id, at: crusader.pos,
    from: { gx: 2, gy: 0 }, prevented: 25 });
  view.sync(encounter);
  expect(addSprite).toHaveBeenLastCalledWith(expect.any(Number), expect.any(Number), 'fx-divine-retribution-block', 0);
  encounter.timeMs = 6000;
  view.sync(encounter);
  expect(ward.setFrame).toHaveBeenLastCalledWith(10);
  encounter.timeMs = 6180;
  view.sync(encounter);
  expect(ward.destroy).toHaveBeenCalledTimes(1);
});

it.each([false, true])('aligns Youmuu’s spin to the impact and gates white FX (confirmed=%s)', (confirmed) => {
  const { encounter } = createDummyTest(createProgression(), createDummyArena(42), ['samurai:1'], null)!;
  const [, target] = encounter.actors;
  const { view, addSprite } = fakeSkillView();
  const t = 140;
  encounter.timeMs = t;
  encounter.events.push({ type: 'youmuu-impact', t, at: { ...target.pos }, confirmed });
  if (confirmed) encounter.events.push({ type: 'youmuu-contact', t, target: target.id, at: { ...target.pos } });

  view.sync(encounter, true);

  const spin = addSprite.mock.results[0].value;
  expect(spin.setFrame).toHaveBeenLastCalledWith(1);
  expect(spin.setTint).toHaveBeenCalledTimes(confirmed ? 0 : 1);
  expect(addSprite.mock.calls.filter((call) => (call as unknown[])[2] === 'fx-samurai-youmuu-contact'))
    .toHaveLength(confirmed ? 1 : 0);
});

it.each([
  ['se', 0, 1, 0], ['sw', 8, 0, 1], ['nw', 16, -1, 0], ['ne', 24, 0, -1],
] as const)('animates Dread Skull and moves its 3 × 3 outline together toward %s', (facing, offset, dx, dy) => {
  const { encounter } = createSkillDemo('necromancer', 'necromancer-army-of-the-dead', CRYPT_ROOM);
  const [caster] = encounter.actors;
  const { view, addSprite } = fakeSkillView();
  const at = { ...caster.pos };
  const destination = { gx: at.gx + dx * 4, gy: at.gy + dy * 4 };
  for (const effect of ['dread-skull-flight', 'dread-skull-field']) {
    encounter.events.push({ type: 'lantern-fx', t: 0, classId: 'necromancer',
      effect, at, destination, facing, travelMs: 1000 });
  }
  view.sync(encounter, true);
  expect(addSprite).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 'fx-necromancer-dread-skull-flight', offset);
  const flying = addSprite.mock.results[0].value;
  const field = addSprite.mock.results[1].value;
  encounter.timeMs = 500;
  view.sync(encounter, true);
  expect(flying.setFrame).toHaveBeenLastCalledWith(offset + 7);
  expect(field.setFrame).toHaveBeenLastCalledWith(6);
  const { halfW, halfH, originX, originY } = encounter.room.projection;
  const x = originX + (at.gx - at.gy + 2 * (dx - dy)) * halfW;
  const y = originY + (at.gx + at.gy + 2 * (dx + dy)) * halfH;
  expect(field.setPosition).toHaveBeenLastCalledWith(x, y);
  expect(flying.setPosition.mock.lastCall?.[0]).toBe(x);
  expect(flying.setPosition.mock.lastCall?.[1]).toBeLessThan(y);
  expect(field.setScale).toHaveBeenLastCalledWith(halfW / 32, halfH / 16);
  encounter.timeMs = 1000;
  view.sync(encounter, true);
  expect(flying.destroy).toHaveBeenCalled();
  expect(field.destroy).toHaveBeenCalled();
});

it.each([
  ['se', 0], ['sw', 7], ['nw', 14], ['ne', 21],
] as const)('keeps Golden Verdict’s %s hilt fixed through its impact frame', (facing, offset) => {
  const id = 'warden-sword-spin';
  const { encounter } = createSkillDemo('warden', id, CRYPT_ROOM);
  const [warden] = encounter.actors;
  const { view, addSprite } = fakeSkillView();
  encounter.events.push({ type: 'ultimate-fx', skillId: id, t: 0, source: warden.id, castId: 1,
    effect: 'verdict-blade', at: { ...warden.pos }, facing, untilMs: 2600, reachScale: 1 });
  view.sync(encounter, true);
  expect(addSprite).toHaveBeenCalledWith(0, 0, 'ultimate-fx-warden-golden-verdict/verdict-blade.png');
  const sword = addSprite.mock.results[0].value;
  const pivot = sword.setPosition.mock.lastCall;
  expect(sword.setFrame).toHaveBeenLastCalledWith(offset);
  encounter.timeMs = 2360;
  view.sync(encounter, true);
  expect(sword.setFrame).toHaveBeenLastCalledWith(offset+4);
  encounter.timeMs = 2500;
  view.sync(encounter, true);
  expect(sword.setFrame).toHaveBeenLastCalledWith(offset+6);
  expect(sword.setPosition).toHaveBeenLastCalledWith(...pivot!);
  expect(sword.setScale).toHaveBeenLastCalledWith(CRYPT_ROOM.projection.halfW/32, CRYPT_ROOM.projection.halfH/16);
});

it('tracks the moving Death Carousel ring, rotates the four-way barrage, and clears on cancel', () => {
  const id = 'gunner-death-carousel';
  const { encounter } = createSkillDemo('gunner', id, CRYPT_ROOM);
  const [gunner] = encounter.actors;
  const { view, addSprite } = fakeSkillView();
  gunner.pos = { gx: 1, gy: 1 };
  gunner.attack = {
    id: 1, targetId: 'skeleton', elapsedMs: 400, castMs: 400, impactMs: 400, lengthMs: 3700,
    timeScale: 1, windupScale: 1, impactClipMs: 400, hitApplied: true, skillId: id, skillClip: null,
    carouselFacing: 'se',
  };
  encounter.timeMs = 400;
  encounter.events.push(
    { type: 'ultimate-fx', skillId: id, t: 400, source: gunner.id, castId: 1, effect: 'carousel-overdrive', at: { ...gunner.pos }, follow: gunner.id, untilMs: 3400 },
    { type: 'ultimate-fx', skillId: id, t: 400, source: gunner.id, castId: 1, effect: 'carousel-burst', at: { ...gunner.pos }, follow: gunner.id, facing: 'se' },
  );
  view.sync(encounter, true);
  expect(addSprite).toHaveBeenCalledWith(0, 0, 'ultimate-fx-gunner-death-carousel/carousel-overdrive.png');
  expect(addSprite).toHaveBeenCalledWith(0, 0, 'ultimate-fx-gunner-death-carousel/carousel-burst.png');
  const ring = addSprite.mock.results[0].value;
  const burst = addSprite.mock.results[1].value;
  expect(ring.setDepth).toHaveBeenLastCalledWith(-4000);
  expect(burst.setDepth).toHaveBeenLastCalledWith(50000);
  expect(burst.setFrame).toHaveBeenLastCalledWith(0);

  // Move the Gunner and advance 250 ms into the channel so the barrage rotates from se (row 0) to sw (row 1, frame 6 + 5).
  gunner.pos = { gx: 2, gy: 1 };
  gunner.attack.elapsedMs = 650;
  encounter.timeMs = 650;
  view.sync(encounter, true);
  const { halfW, halfH, originX, originY } = encounter.room.projection;
  expect(ring.setPosition).toHaveBeenLastCalledWith(Math.round(originX + halfW), Math.round(originY + 3 * halfH));
  expect(ring.setScale).toHaveBeenLastCalledWith(halfW / 32, halfH / 16);
  expect(burst.setFrame).toHaveBeenLastCalledWith(11);

  // Cancelling the ultimate immediately tears down the active ring and burst sprites.
  encounter.events.push({ type: 'ultimate-end', t: 650, castId: 1, skillId: id, cancelled: true });
  view.sync(encounter, true);
  expect(ring.destroy).toHaveBeenCalled();
  expect(burst.destroy).toHaveBeenCalled();
});
