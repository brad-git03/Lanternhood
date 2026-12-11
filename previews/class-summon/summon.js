// The Lantern Rite: a class summon preview. Visual only; nothing here touches the game or its save.
// Pixel effects come from a vendored copy of pixelfx (MIT, see ./pixelfx/LICENSE.txt).
import { createFrame, clearFrame, createFx, composite } from './pixelfx/core/index.js';
import * as spiritFlame from './pixelfx/fx/fire/spirit-flame.js';
import * as candle from './pixelfx/fx/fire/candle.js';
import * as runeCircle from './pixelfx/fx/arcane/rune-circle.js';
import * as circleCast from './pixelfx/fx/arcane/magic-circle-cast.js';
import * as holyPillar from './pixelfx/fx/holy/holy-pillar.js';
import * as darkBurst from './pixelfx/fx/shadow/dark-explosion.js';
import * as impactFrame from './pixelfx/fx/impacts/impact-frame.js';

// ---------------------------------------------------------------------------------------------
// World layout. The room is drawn at world resolution (640 × 360). Actors, props and effects are
// drawn at half that and doubled, exactly like the game draws 48 px troops at 2× over the room.
const AW = 320, AH = 180;            // actor-pixel canvas
const WW = AW * 2, WH = AH * 2;      // world canvas
const ROOM_OFFSET = { x: -123, y: -46 };
const PED = { x: 160, y: 98, w: 56, h: 89 };     // pedestal ground point (bottom centre) and size
const FLAME_BASE = { x: 160, y: 98 - 89 + 42 };  // where the soul flame sits in the lantern
const CIRCLE = { x: 160, y: 138 };               // summoning circle centre = hero ground point

// The four soul tiers reuse the loot beacon colours (sky blue, dark purple, gold, red).
const TIERS = {
  common: {
    label: 'Wandering Soul', ui: '#7cd0f8', ink: '#1e5f86', light: [0.45, 0.78, 1.0],
    ramp: ['#06122a', '#0c2850', '#134a80', '#1f74b4', '#3aa2e0', '#7cd0f8', '#c8f0ff', '#ffffff'],
    beacon: 'loot-beacon-common.png', rate: 60,
  },
  uncommon: {
    label: 'Bound Spirit', ui: '#b884ff', ink: '#5b2a9a', light: [0.66, 0.42, 1.0],
    ramp: ['#140a26', '#2b1252', '#481c88', '#6b2cc0', '#9a48ec', '#c684ff', '#ecc8ff', '#ffffff'],
    beacon: 'loot-beacon-uncommon.png', rate: 28,
  },
  rare: {
    label: 'Sworn Hero', ui: '#ffd25e', ink: '#8a5a00', light: [1.0, 0.78, 0.36],
    ramp: ['#1e1206', '#4a2c08', '#86520c', '#c48412', '#f0b424', '#ffe066', '#fff6c4', '#ffffff'],
    beacon: 'loot-beacon-rare.png', rate: 10,
  },
  mythic: {
    label: 'Lantern-Born', ui: '#ff5a50', ink: '#8c1c16', light: [1.0, 0.32, 0.26],
    ramp: ['#14040a', '#3a0a14', '#6a101c', '#a01824', '#d42a30', '#ff5a50', '#ffb4a4', '#fff0ea'],
    beacon: 'loot-beacon-mythic.png', rate: 2,
  },
};
const ORDER = ['common', 'uncommon', 'rare', 'mythic'];
const rank = (t) => ORDER.indexOf(t);
const flameRamp = (t) => ['#040308', ...TIERS[t].ramp];
const PITY_AT = 40;
const PRICE_1 = 30, PRICE_10 = 270;

// Recruitable classes by tier (provisional). Starter troops (Warden, Wizard, Priest) aren't in the pool.
const C = '/assets/characters/', G = '/assets/generated/character-outlines/';
const CLASSES = [
  { id: 'archer', name: 'Archer', tier: 'common', fw: 48, fh: 48, ax: 24, ay: 45, ms: [240, 140, 220, 140],
    layers: [C + 'archer/archer-cuff-idle-4dir.png', C + 'archer/archer-hand-bow-idle-4dir.png'],
    quote: 'Name the target. The arrow is already on its way.' },
  { id: 'rogue', name: 'Rogue', tier: 'common', fw: 48, fh: 48, ax: 24, ay: 45, ms: [285, 130, 210, 130],
    layers: [C + 'rogue/modular/rogue-cuff-idle-4dir.png', C + 'rogue/modular/rogue-hand-gear-idle-4dir.png'],
    quote: 'Your coin purse was heavier a moment ago.' },
  { id: 'bard', name: 'Bard', tier: 'common', fw: 48, fh: 48, ax: 24, ay: 45, ms: [230, 125, 190, 125],
    layers: [G + 'bard/modular/bard-cuff-idle-4dir.png', G + 'bard/modular/bard-hand-gear-idle-4dir.png'],
    quote: 'Every crypt has an echo. I brought the chorus.' },
  { id: 'brawler', name: 'Brawler', tier: 'common', fw: 48, fh: 48, ax: 24, ay: 45, ms: [135, 110, 100, 130],
    layers: [G + 'brawler/modular/brawler-body-idle-4dir.png', G + 'brawler/modular/brawler-bracers-idle-4dir.png'],
    quote: 'Point me at the biggest one.' },
  { id: 'ninja', name: 'Ninja', tier: 'uncommon', fw: 48, fh: 48, ax: 24, ay: 45, ms: [210, 135, 210, 135],
    layers: [C + 'ninja/modular/ninja-cuff-idle-4dir.png', C + 'ninja/modular/ninja-hand-shuriken-idle-4dir.png'],
    quote: 'You never heard me arrive. Good.' },
  { id: 'gunner', name: 'Gunner', tier: 'uncommon', fw: 64, fh: 56, ax: 32, ay: 49, ms: [170, 140, 180, 140],
    layers: [G + 'gunner/modular/gunner-body-idle-4dir.png', G + 'gunner/modular/gunner-hand-carbine-idle-4dir.png'],
    quote: 'Powder is dry. Let us make some noise.' },
  { id: 'crusader', name: 'Crusader', tier: 'uncommon', fw: 64, fh: 56, ax: 32, ay: 49, ms: [200, 120, 180, 120],
    layers: [G + 'crusader/modular/crusader-hand-shield-idle-4dir.png', G + 'crusader/modular/crusader-body-idle-4dir.png', G + 'crusader/modular/crusader-hand-mace-idle-4dir.png'],
    quote: 'Stand behind the shield. I will stand in front of you.' },
  { id: 'merchant', name: 'Merchant', tier: 'uncommon', fw: 64, fh: 64, ax: 32, ay: 54, ms: [280, 150, 225, 150],
    layers: [G + 'merchant/modular/merchant-cuff-idle-4dir.png', G + 'merchant/modular/merchant-hand-axe-idle-4dir.png'],
    quote: 'Gold first. Glory comes free with it.' },
  { id: 'alchemist', name: 'Alchemist', tier: 'rare', fw: 64, fh: 64, ax: 32, ay: 51, ms: [225, 180, 195, 215],
    layers: [C + 'alchemist/modular/alchemist-body-idle-4dir.png', C + 'alchemist/modular/alchemist-hand-flask-idle-4dir.png'],
    quote: 'Do not shake that flask. Actually, go on.' },
  { id: 'aegis-sage', name: 'Aegis Sage', tier: 'rare', fw: 64, fh: 64, ax: 32, ay: 51, ms: [235, 205, 210, 230],
    layers: [C + 'aegis-sage/modular/aegis-sage-body-idle-4dir.png', C + 'aegis-sage/modular/aegis-sage-grimoire-idle-4dir.png'],
    quote: 'The ward is written. None of you fall today.' },
  { id: 'dragoon', name: 'Dragoon', tier: 'rare', fw: 112, fh: 96, ax: 56, ay: 72, ms: [210, 190, 180, 220],
    layers: [C + 'dragoon/modular/dragoon-body-idle-4dir.png', C + 'dragoon/modular/dragoon-hand-halberd-idle-4dir.png'],
    quote: 'Down from the dark, straight through the line.' },
  { id: 'fencer', name: 'Fencer', tier: 'rare', fw: 96, fh: 96, ax: 48, ay: 70, ms: [220, 180, 200, 210],
    layers: [C + 'fencer/modular/fencer-cuff-idle-4dir.png', C + 'fencer/modular/fencer-hand-gear-idle-4dir.png'],
    quote: 'En garde. I will be brief, and so will you.' },
  { id: 'reaper', name: 'Reaper', tier: 'mythic', fw: 88, fh: 88, ax: 44, ay: 66, ms: [240, 140, 210, 150],
    layers: [C + 'reaper/modular/reaper-cuff-idle-4dir.png', C + 'reaper/modular/reaper-hand-scythe-idle-4dir.png'],
    quote: 'I came for the dead. I will stay for the living.' },
  { id: 'samurai', name: 'Samurai', tier: 'mythic', fw: 128, fh: 96, ax: 64, ay: 66, ms: [220, 200, 200, 220],
    layers: [C + 'samurai/modular/samurai-off-hand-katana-idle-4dir.png', C + 'samurai/modular/samurai-body-idle-4dir.png', C + 'samurai/modular/samurai-main-hand-katana-idle-4dir.png'],
    quote: 'One draw. One cut. One oath to the lantern.' },
];

// Game sounds reused as cues. Missing files fail quietly.
const SFX = {
  offer: '/assets/sounds/ui/ui_marks-gain_01.mp3',
  runes: '/assets/sounds/heroes/hero_wizard_channel_01.mp3',
  ignite: '/assets/sounds/heroes/hero_priest_spark-cast_01.mp3',
  candle: '/assets/sounds/workers/worker_item-collect_01.mp3',
  uncommon: '/assets/sounds/combat/combat_buff-apply_01.mp3',
  stutter: '/assets/sounds/heroes/hero_priest_radiant-windup_01.mp3',
  rare: '/assets/sounds/combat/combat_crit_01.wav',
  dark: '/assets/sounds/monsters/monster_hollow-regent_void-windup_01.wav',
  mythic: '/assets/sounds/battle/battle_boss-wave_01.mp3',
  burstLow: '/assets/sounds/ui/ui_level-unlock_01.mp3',
  burstRare: '/assets/sounds/heroes/hero_priest_radiant-impact_01.mp3',
  burstMythic: '/assets/sounds/monsters/monster_hollow-regent_void-collapse_01.wav',
  revealLow: '/assets/sounds/ui/ui_level-up_01.mp3',
  revealHigh: '/assets/sounds/battle/battle_victory_01.mp3',
};

// ---------------------------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const view = $('view');
const vctx = view.getContext('2d');
vctx.imageSmoothingEnabled = false;

const world = makeCanvas(WW, WH);
const actor = makeCanvas(AW, AH);
const fxUnderCanvas = makeCanvas(AW, AH);
const fxOverCanvas = makeCanvas(AW, AH);
const fxTopCanvas = makeCanvas(AW, AH);
const roomLit = world.ctx.createImageData(WW, WH);
const roomLit32 = new Uint32Array(roomLit.data.buffer);
let roomBase32 = null;

const fUnder = createFrame(AW, AH), fOver = createFrame(AW, AH), fTop = createFrame(AW, AH);
const imgUnder = new ImageData(AW, AH), imgOver = new ImageData(AW, AH), imgTop = new ImageData(AW, AH);

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}
const loadImage = (src) => new Promise((ok, fail) => {
  const im = new Image();
  im.onload = () => ok(im);
  im.onerror = () => fail(new Error('Could not load ' + src));
  im.src = src;
});
const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const ease = {
  inQuad: (x) => x * x,
  outCubic: (x) => 1 - (1 - x) ** 3,
  inOut: (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2),
  linear: (x) => x,
};

// ---------------------------------------------------------------------------------------------
// Assets
const ART = { classes: new Map(), beacons: {}, ped: null };

async function loadAll() {
  const [room, ped] = await Promise.all([
    loadImage('/assets/generated/crypt-room-empty-world.png'),
    loadImage('/assets/crypt/props/lantern-pedestal.png'),
  ]);
  const rc = makeCanvas(WW, WH);
  rc.ctx.fillStyle = '#07080d';
  rc.ctx.fillRect(0, 0, WW, WH);
  rc.ctx.drawImage(room, ROOM_OFFSET.x, ROOM_OFFSET.y);
  roomBase32 = new Uint32Array(rc.ctx.getImageData(0, 0, WW, WH).data.buffer.slice(0));

  ART.ped = buildPedestal(ped);

  await Promise.all(ORDER.map(async (t) => {
    ART.beacons[t] = await loadImage('/assets/ui/loot-beacons/' + TIERS[t].beacon);
  }));

  await Promise.all(CLASSES.map(async (cls) => {
    const layers = await Promise.all(cls.layers.map(loadImage));
    const frames = [];
    for (let i = 0; i < 4; i++) {
      const f = makeCanvas(cls.fw, cls.fh);
      for (const im of layers) f.ctx.drawImage(im, i * cls.fw, 0, cls.fw, cls.fh, 0, 0, cls.fw, cls.fh); // row 0 = SE
      frames.push(f.c);
    }
    ART.classes.set(cls.id, { frames, white: frames.map((fr) => tintCopy(fr, '#ffffff')), sil: {} });
  }));
}

// The prop is painted at roughly 10 source pixels per art pixel. Bring it to troop scale, harden the alpha,
// and find the lantern glass so it can go cold or burn in a tier's colour.
function buildPedestal(img) {
  const src = { x: 600, y: 0, w: 560, h: 887 };
  const base = makeCanvas(PED.w, PED.h);
  base.ctx.imageSmoothingEnabled = true;
  base.ctx.imageSmoothingQuality = 'high';
  base.ctx.drawImage(img, src.x, src.y, src.w, src.h, 0, 0, PED.w, PED.h);
  const id = base.ctx.getImageData(0, 0, PED.w, PED.h);
  const d = id.data;
  const glass = new Uint8Array(PED.w * PED.h);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const a = d[i + 3];
    if (a < 110) { d[i + 3] = 0; continue; }
    d[i + 3] = 255;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    // warm, bright and saturated = lit glass or flame
    if (r > 150 && r - b > 80 && g > 70 && (r + g) / 2 > 125) glass[p] = 1;
  }
  const lum = (i) => (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255;
  // cold lantern: glass becomes dark smoked panes
  const dead = new ImageData(new Uint8ClampedArray(d), PED.w, PED.h);
  const cold = [hexRgb('#14121b'), hexRgb('#211d2a'), hexRgb('#2e2939'), hexRgb('#3b3547')];
  for (let p = 0; p < glass.length; p++) {
    if (!glass[p]) continue;
    const i = p * 4, c = cold[Math.min(3, Math.floor(lum(i) * 3.2))];
    dead.data[i] = c[0]; dead.data[i + 1] = c[1]; dead.data[i + 2] = c[2];
  }
  const deadC = makeCanvas(PED.w, PED.h);
  deadC.ctx.putImageData(dead, 0, 0);
  // lit glass per tier, drawn after lighting so it glows
  const lit = {};
  for (const t of ORDER) {
    const g = new ImageData(PED.w, PED.h), ramp = TIERS[t].ramp.map(hexRgb);
    for (let p = 0; p < glass.length; p++) {
      if (!glass[p]) continue;
      const i = p * 4, c = ramp[Math.min(7, 3 + Math.floor(lum(i) * 4.6))];
      g.data[i] = c[0]; g.data[i + 1] = c[1]; g.data[i + 2] = c[2]; g.data[i + 3] = 255;
    }
    const gc = makeCanvas(PED.w, PED.h);
    gc.ctx.putImageData(g, 0, 0);
    lit[t] = gc.c;
  }
  return { dead: deadC.c, lit };
}

function tintCopy(src, color) {
  const c = makeCanvas(src.width, src.height);
  c.ctx.drawImage(src, 0, 0);
  c.ctx.globalCompositeOperation = 'source-in';
  c.ctx.fillStyle = color;
  c.ctx.fillRect(0, 0, src.width, src.height);
  return c.c;
}

// A dark cut-out with a one-pixel rim of the tier's colour: you know who it is before you see them.
function silhouette(cls, tier, i) {
  const art = ART.classes.get(cls.id);
  const key = tier + i;
  if (art.sil[key]) return art.sil[key];
  const fr = art.frames[i];
  const rim = tintCopy(fr, TIERS[tier].ui);
  const c = makeCanvas(cls.fw, cls.fh);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) c.ctx.drawImage(rim, dx, dy);
  c.ctx.globalCompositeOperation = 'destination-out';
  c.ctx.drawImage(fr, 0, 0);
  c.ctx.globalCompositeOperation = 'source-over';
  c.ctx.drawImage(tintCopy(fr, '#0b0910'), 0, 0);
  art.sil[key] = c.c;
  return c.c;
}

function idleIndex(cls, ms) {
  const total = cls.ms.reduce((a, b) => a + b, 0);
  let t = ms % total;
  for (let i = 0; i < 4; i++) { if (t < cls.ms[i]) return i; t -= cls.ms[i]; }
  return 0;
}

// ---------------------------------------------------------------------------------------------
// Sound
const sfxCache = {};
let lastSfx = [];
function sfx(name, vol = 0.7) {
  if (!$('sound').checked || !SFX[name]) return;
  try {
    const base = sfxCache[name] ??= new Audio(SFX[name]);
    const a = base.cloneNode();
    a.volume = vol;
    a.play().catch(() => {});
    lastSfx.push(a);
    if (lastSfx.length > 12) lastSfx.shift();
  } catch { /* preview: sound is optional */ }
}
function hush() { for (const a of lastSfx) { try { a.pause(); } catch { /* ignore */ } } lastSfx = []; }

// ---------------------------------------------------------------------------------------------
// State
const S = {
  t: 0, real: 0, freeze: 0,
  mode: 'idle',               // idle | rite | done
  cues: [], tweens: [],
  v: { amb: 0.62 },
  shake: { a: 0, until: 0 },
  flash: null, impact: null,
  flame: null,                // { fx, tier, x, y, hidden, stutterUntil }
  runes: null,                // { fx, tier }
  bursts: [],                 // { fx, layer }
  candles: [],                // { fx, tier, x, y, hidden, pop }
  extraLights: [],            // { x, y, r, tier, k }
  pedTier: null,
  hero: null,                 // { cls, tier, mode: 'sil' | 'wipe' | 'full', t0 }
  beacon: null,
  zoom: 1,
  pending: null,              // the result being revealed
};
const wallet = { marks: 1200, pity: 0, owned: new Set(), shards: 0 };

function at(dt, fn) { S.cues.push({ at: S.t + dt, fn }); }
function tween(key, to, dur, fn = ease.inOut) { S.tweens.push({ key, from: S.v[key] ?? 0, to, t0: S.t, dur, fn }); }

function fx(mod, opts, preAdvance = 0) {
  const f = createFx(mod, opts);
  if (preAdvance) f.update(preAdvance);
  return f;
}
function recolor(old, mod, palette, extra = {}) {
  const f = createFx(mod, { ...old.options, ...extra, palette });
  f.update(old.t);
  return f;
}

function shake(a, dur) {
  const k = $('calm').checked ? 0.5 : 1;
  S.shake = { a: Math.round(a * k), until: S.real + dur };
}
function flash(tier, strength) {
  const k = $('calm').checked ? Math.min(0.22, strength) : strength;
  S.flash = { color: tier ? TIERS[tier].ui : '#ffffff', a: k, t0: S.real };
}
function impact(tier) {
  if ($('calm').checked) return;
  const ink = tier === 'mythic' ? ['#14040a', '#ffe0d8'] : ['#1e1206', '#fff3c8'];
  S.impact = fx(impactFrame, { x: AW / 2, y: AH / 2, palette: ink, seed: (Math.random() * 999) | 0 });
}

// ---------------------------------------------------------------------------------------------
// Rolling
function rollTier(pity, useForce = true) {
  const forced = useForce ? $('force').value : '';
  if (forced) return forced;
  if (pity) return Math.random() < 0.15 ? 'mythic' : 'rare';
  let r = Math.random() * 100;
  for (const t of ['mythic', 'rare', 'uncommon', 'common']) {
    r -= TIERS[t].rate;
    if (r < 0) return t;
  }
  return 'common';
}
function rollOne(tierOverride) {
  wallet.pity++;
  const tier = tierOverride ?? rollTier(wallet.pity >= PITY_AT);
  if (rank(tier) >= rank('rare')) wallet.pity = 0;
  const pool = CLASSES.filter((c) => c.tier === tier);
  const cls = pool[(Math.random() * pool.length) | 0];
  const dupe = wallet.owned.has(cls.id);
  wallet.owned.add(cls.id);
  if (dupe) wallet.shards += 10;
  return { cls, tier, dupe };
}

// The path the flame climbs before it settles: blue first, always.
function tellPath(tier) {
  const r = rank(tier);
  const path = ['common'];
  if (r >= 1 && (r === 1 || Math.random() < 0.6)) path.push('uncommon');
  if (r >= 2) path.push('rare');
  if (r >= 3) path.push('mythic');
  return path;
}

// ---------------------------------------------------------------------------------------------
// Rite building blocks
function resetStage() {
  hush();
  Object.assign(S, {
    cues: [], tweens: [], bursts: [], candles: [], extraLights: [],
    flame: null, runes: null, hero: null, beacon: null, impact: null, flash: null,
    pedTier: null, zoom: 1, freeze: 0, t: 0,
  });
  S.v = { amb: S.v.amb ?? 0.62 };
  hideCard();
}

function igniteFlame(tier, x = FLAME_BASE.x, y = FLAME_BASE.y) {
  S.flame = { fx: fx(spiritFlame, { x, y, palette: flameRamp(tier), seed: 11 }), tier, x, y, hidden: false, stutterUntil: 0 };
  S.pedTier = tier;
  flash(tier, 0.25);
  sfx('ignite', 0.6);
}

function setRunes(tier) {
  const pal = TIERS[tier].ramp;
  S.runes = S.runes
    ? { fx: recolor(S.runes.fx, runeCircle, pal), tier }
    : { fx: fx(runeCircle, { x: CIRCLE.x, y: CIRCLE.y + 2, palette: pal, seed: 8, light: 0.8 }), tier };
}

function stutter(dur) {
  if (S.flame) S.flame.stutterUntil = S.t + dur;
  sfx('stutter', 0.45);
}

const UPGRADE = {
  uncommon: { freeze: 0.06, shake: 2, flash: 0.35, sound: 'uncommon' },
  rare: { freeze: 0.13, shake: 4, flash: 0.7, sound: 'rare' },
  mythic: { freeze: 0.22, shake: 6, flash: 1, sound: 'mythic' },
};
function upgradeFlame(tier) {
  const u = UPGRADE[tier];
  const f = S.flame;
  f.fx = recolor(f.fx, spiritFlame, flameRamp(tier));
  f.tier = tier;
  f.hidden = false;
  f.stutterUntil = 0;
  S.pedTier = tier;
  setRunes(tier);
  S.freeze = u.freeze;
  shake(u.shake, 0.35 + u.freeze);
  flash(tier, u.flash);
  if (tier === 'mythic' || tier === 'rare') impact(tier);
  sfx(u.sound, 0.8);
}

function release(tier, from) {
  // the flame dives from the lantern into the circle
  const f = S.flame;
  f.fx = recolor(f.fx, spiritFlame, flameRamp(tier), { x: from.x, y: from.y });
  S.flame.dive = { t0: S.t, dur: 0.24, x0: from.x, y0: from.y };
  at(0.24, () => burst(tier));
}

function burst(tier) {
  S.flame = null;
  if (S.runes) S.runes.fx.stop();
  const pal = TIERS[tier].ramp;
  const P = { x: CIRCLE.x, y: CIRCLE.y };
  if (tier === 'common' || tier === 'uncommon') {
    S.bursts.push({ fx: fx(circleCast, { ...P, palette: pal, seed: 6 }, 1.48), layer: 'under' });
    sfx('burstLow', 0.7);
    shake(2, 0.25);
    flash(tier, 0.45);
  } else if (tier === 'rare') {
    S.bursts.push({ fx: fx(holyPillar, { ...P, palette: pal, seed: 3, shafts: 7 }, 0.62), layer: 'under' });
    S.bursts.push({ fx: fx(circleCast, { ...P, palette: pal, seed: 6 }, 1.48), layer: 'under' });
    sfx('burstRare', 0.85);
    shake(4, 0.4);
    flash(tier, 0.8);
  } else {
    S.bursts.push({ fx: fx(darkBurst, { ...P, palette: pal, seed: 6 }, 0.55), layer: 'under' });
    S.bursts.push({ fx: fx(holyPillar, { ...P, palette: pal, seed: 5, shafts: 9 }, 0.62), layer: 'under' });
    sfx('burstMythic', 0.9);
    shake(7, 0.6);
    flash(tier, 1);
  }
  S.extraLights.push({ x: P.x, y: P.y - 20, r: 150, tier, k: 1.6, decay: 0.9 });
  S.pedTier = tier;
}

function showSilhouette(res) {
  S.hero = { cls: res.cls, tier: res.tier, mode: 'sil', t0: S.t };
}
function manifest(res) {
  S.hero = { cls: res.cls, tier: res.tier, mode: 'wipe', t0: S.t };
  S.beacon = res.tier;
  for (const b of S.bursts) b.fx.stop();   // let the smoke and rays fade so the hero reads clearly
  if ($('closeup').checked) S.zoom = 2;
  flash(res.tier, rank(res.tier) >= 2 ? 0.9 : 0.5);
  shake(rank(res.tier) >= 2 ? 3 : 1, 0.25);
  sfx(rank(res.tier) >= 2 ? 'revealHigh' : 'revealLow', 0.75);
  tween('amb', 0.55, 1.2);
  S.extraLights.push({ x: CIRCLE.x, y: CIRCLE.y - 18, r: 95, tier: res.tier, k: 0.75, decay: 0 });
}

// ---------------------------------------------------------------------------------------------
// One soul
function planSingle(res) {
  const path = tellPath(res.tier);
  sfx('offer', 0.6);
  tween('amb', 0.3, 0.9);
  at(0.35, () => { setRunes('common'); sfx('runes', 0.5); });
  at(0.95, () => igniteFlame('common'));
  let T = 2.05;
  for (let i = 1; i < path.length; i++) {
    const tier = path[i];
    if (tier === 'mythic') {
      // the lantern dies, the room goes black, then it comes back red
      at(T, () => { S.flame.hidden = true; S.pedTier = null; tween('amb', 0.08, 0.35); hush(); sfx('dark', 0.8); });
      T += 1.05;
      at(T, () => { upgradeFlame('mythic'); tween('amb', 0.24, 0.6); });
      T += 1.35;
    } else {
      const d = tier === 'rare' ? 0.6 : 0.3;
      at(T, () => stutter(d));
      T += d;
      at(T, () => upgradeFlame(tier));
      T += tier === 'rare' ? 1.15 : 0.9;
    }
  }
  at(T, () => release(res.tier, FLAME_BASE));
  const sil = T + 0.24 + 0.45;
  at(sil, () => showSilhouette(res));
  const show = sil + (res.tier === 'mythic' ? 1.25 : res.tier === 'rare' ? 1.0 : 0.7);
  at(show, () => manifest(res));
  at(show + 0.55, () => finish(res));
}

// ---------------------------------------------------------------------------------------------
// Ten souls: a ring of candles kindles, the strong ones climb, the best one is drawn into the circle.
function ringPos(i) {
  const a = Math.PI * 0.5 + (i + 0.5) * (Math.PI * 2 / 10);   // starts at the front, goes round clockwise
  return { x: Math.round(CIRCLE.x + Math.cos(a) * 112), y: Math.round(CIRCLE.y - 6 + Math.sin(a) * 40) };
}

function planMulti(results) {
  let best = 0;
  results.forEach((r, i) => { if (rank(r.tier) > rank(results[best].tier)) best = i; });
  sfx('offer', 0.6);
  tween('amb', 0.3, 0.9);
  at(0.3, () => { setRunes('common'); sfx('runes', 0.45); });
  // kindle in ring order (front, then round), so the eye travels
  const order = [...results.keys()];
  order.forEach((i, n) => at(0.6 + n * 0.15, () => {
    const p = ringPos(i);
    S.candles[i] = { fx: fx(candle, { x: p.x, y: p.y, palette: flameRamp('common'), seed: 2 + i }), tier: 'common', x: p.x, y: p.y, hidden: false, pop: S.t };
    sfx('candle', 0.35);
  }));
  let T = 0.6 + 10 * 0.15 + 0.55;
  const upCandle = (i, tier, strong) => {
    const c = S.candles[i];
    c.fx = recolor(c.fx, candle, flameRamp(tier));
    c.tier = tier; c.hidden = false; c.pop = S.t;
    if (S.runes && rank(tier) > rank(S.runes.tier)) setRunes(tier);
    if (strong) {
      const u = UPGRADE[tier];
      S.freeze = u.freeze; shake(u.shake - 1, 0.3); flash(tier, u.flash * 0.7);
      if (tier === 'mythic') impact(tier);
      sfx(u.sound, 0.75);
    } else sfx('uncommon', 0.4);
  };
  const above = (min) => results.map((r, i) => (rank(r.tier) >= rank(min) ? i : -1)).filter((i) => i >= 0);
  // pass 1: every Bound Spirit or better turns violet, quickly
  const p1 = above('uncommon');
  p1.forEach((i, n) => at(T + n * 0.12, () => upCandle(i, 'uncommon', false)));
  if (p1.length) T += p1.length * 0.12 + 0.55;
  // pass 2: each Sworn Hero stutters, then catches gold
  for (const i of above('rare')) {
    at(T, () => { S.candles[i].stutterUntil = S.t + 0.5; sfx('stutter', 0.4); });
    at(T + 0.5, () => upCandle(i, 'rare', true));
    T += 1.05;
  }
  // pass 3: a Lantern-Born goes dark with the whole room before it burns red
  for (const i of above('mythic')) {
    at(T, () => { S.candles.forEach((c) => { if (c) c.hidden = true; }); tween('amb', 0.08, 0.35); hush(); sfx('dark', 0.8); });
    at(T + 1.0, () => { upCandle(i, 'mythic', true); tween('amb', 0.24, 0.6); });
    at(T + 1.5, () => S.candles.forEach((c, j) => { if (c && j !== i) { c.hidden = false; c.pop = S.t + j * 0.04; } }));
    T += 2.4;
  }
  // the best candle gives up its flame to the circle
  const res = results[best];
  at(T, () => {
    S.candles.forEach((c, i) => { if (i !== best) c.fx.stop(); });
    const c = S.candles[best];
    S.flame = { fx: fx(spiritFlame, { x: c.x, y: c.y - 10, palette: flameRamp(res.tier), seed: 11 }), tier: res.tier, x: c.x, y: c.y - 10, hidden: false };
    c.fx.stop();
    S.pedTier = res.tier;
    release(res.tier, { x: c.x, y: c.y - 10 });
  });
  const sil = T + 0.24 + 0.45;
  at(sil, () => showSilhouette(res));
  const show = sil + (res.tier === 'mythic' ? 1.25 : res.tier === 'rare' ? 1.0 : 0.7);
  at(show, () => manifest(res));
  at(show + 0.55, () => { finish(res); showResults(results, best); });
}

// ---------------------------------------------------------------------------------------------
// Flow and UI
function canPull(price) { return S.mode !== 'rite' && wallet.marks >= price; }

function pull(count) {
  const price = count === 10 ? PRICE_10 : PRICE_1;
  if (!canPull(price)) return;
  wallet.marks -= price;
  resetStage();
  $('results').hidden = true;
  $('hint').hidden = true;
  S.mode = 'rite';
  if (count === 1) {
    S.pending = [rollOne()];
    planSingle(S.pending[0]);
  } else {
    const forced = $('force').value;
    // a forced tier only sets the best slot, so the other nine still roll and the preview can show any ending
    const results = Array.from({ length: 10 }, () => rollOne(forced ? rollTier(false, false) : undefined));
    if (forced) {
      for (const r of results) if (rank(r.tier) >= rank(forced)) Object.assign(r, rollWithTier(forced === 'common' ? 'common' : ORDER[rank(forced) - 1]));
      results[(Math.random() * 10) | 0] = rollWithTier(forced);
    }
    if (!results.some((r) => rank(r.tier) >= 1)) results[(Math.random() * 10) | 0] = rollWithTier('uncommon');
    S.pending = results;
    planMulti(results);
  }
  $('skip').hidden = false;
  syncUi();
}
function rollWithTier(tier) {
  const pool = CLASSES.filter((c) => c.tier === tier);
  const cls = pool[(Math.random() * pool.length) | 0];
  return { cls, tier, dupe: false };
}

function finish(res) {
  S.mode = 'done';
  $('skip').hidden = true;
  showCard(res);
  syncUi();
}

function skip() {
  if (S.mode !== 'rite') return;
  const list = S.pending;
  let best = 0;
  list.forEach((r, i) => { if (rank(r.tier) > rank(list[best].tier)) best = i; });
  const res = list[best];
  resetStage();
  S.v.amb = 0.55;
  S.pedTier = res.tier;
  S.hero = { cls: res.cls, tier: res.tier, mode: 'full', t0: S.t };
  S.beacon = res.tier;
  S.extraLights.push({ x: CIRCLE.x, y: CIRCLE.y - 18, r: 95, tier: res.tier, k: 0.75, decay: 0 });
  if ($('closeup').checked) S.zoom = 2;
  finish(res);
  if (list.length > 1) showResults(list, best);
}

function showCard(res) {
  const t = TIERS[res.tier];
  const np = $('nameplate');
  np.style.setProperty('--tier-ink', t.ink);
  $('np-tier').textContent = t.label;
  $('np-name').textContent = res.cls.name;
  np.classList.add('show');
  const q = $('quote');
  q.style.setProperty('--tier-color', t.ui);
  q.innerHTML = '';
  q.append('“' + res.cls.quote + '”');
  const s = document.createElement('small');
  s.textContent = res.dupe ? 'An echo returns · +10 Soul Shards' : 'A new troop joins your roster';
  q.append(s);
  q.classList.add('show');
}
function hideCard() {
  $('nameplate').classList.remove('show');
  $('quote').classList.remove('show');
}

function showResults(list, best) {
  const ol = $('result-list');
  ol.innerHTML = '';
  list.forEach((r, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'res';
    b.style.setProperty('--c', TIERS[r.tier].ui);
    b.setAttribute('aria-pressed', String(i === best));
    b.setAttribute('aria-label', `${r.cls.name}, ${TIERS[r.tier].label}${r.dupe ? ', duplicate' : ', new'}`);
    const cv = document.createElement('canvas');
    cv.width = 48; cv.height = 48;
    const cx = cv.getContext('2d');
    cx.imageSmoothingEnabled = false;
    const fr = ART.classes.get(r.cls.id).frames[0];
    // 1:1 pixels, every kit stood on the same ground line; big kits are cropped, never shrunk
    cx.drawImage(fr, 24 - r.cls.ax, 46 - r.cls.ay);
    const name = document.createElement('span'); name.className = 'rn'; name.textContent = r.cls.name;
    const tier = document.createElement('span'); tier.className = 'rt'; tier.textContent = TIERS[r.tier].label;
    const badge = document.createElement('span'); badge.className = 'badge' + (r.dupe ? ' dupe' : ''); badge.textContent = r.dupe ? '+10 shards' : 'New';
    b.append(cv, name, tier, badge);
    b.addEventListener('click', () => {
      ol.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      b.setAttribute('aria-pressed', 'true');
      S.hero = { cls: r.cls, tier: r.tier, mode: 'full', t0: S.t };
      S.beacon = r.tier;
      S.pedTier = r.tier;
      S.extraLights = [{ x: CIRCLE.x, y: CIRCLE.y - 18, r: 95, tier: r.tier, k: 0.75, decay: 0 }];
      flash(r.tier, 0.3);
      showCard(r);
    });
    li.append(b);
    ol.append(li);
  });
  $('results').hidden = false;
}

function syncUi() {
  $('wallet').textContent = wallet.marks.toLocaleString();
  $('pull1').disabled = !canPull(PRICE_1);
  $('pull10').disabled = !canPull(PRICE_10);
  const fill = Math.min(1, wallet.pity / PITY_AT);
  $('oil').style.setProperty('--fill', Math.round(fill * 100) + '%');
  $('oil').classList.toggle('hot', fill >= 0.8);
  const left = Math.max(1, PITY_AT - wallet.pity);
  $('pity-text').innerHTML = `<b>${wallet.pity} / ${PITY_AT}</b> · full in ${left} summon${left === 1 ? '' : 's'}`;
}

function buildRates() {
  const ul = $('rates');
  for (const t of ORDER) {
    const li = document.createElement('li');
    const names = CLASSES.filter((c) => c.tier === t).map((c) => c.name).join(', ');
    li.style.setProperty('--c', TIERS[t].ui);
    li.innerHTML = `<i></i><span>${TIERS[t].label}<br><small>${names}</small></span><b>${TIERS[t].rate}%</b>`;
    ul.append(li);
  }
}

// ---------------------------------------------------------------------------------------------
// Simulation step (fixed 1/60 s, so Speed and hidden-tab stepping stay deterministic)
const DT = 1 / 60;
function step(dt) {
  S.real += dt;
  if (S.impact) { S.impact.update(dt); if (S.impact.done()) S.impact = null; }
  if (S.freeze > 0) { S.freeze -= dt; return; }
  S.t += dt;
  // cues
  S.cues.sort((a, b) => a.at - b.at);
  while (S.cues.length && S.cues[0].at <= S.t) S.cues.shift().fn();
  // tweens
  S.tweens = S.tweens.filter((w) => {
    const k = Math.min(1, (S.t - w.t0) / w.dur);
    S.v[w.key] = w.from + (w.to - w.from) * w.fn(k);
    return k < 1;
  });
  // effects
  if (S.flame) {
    S.flame.fx.update(dt);
    if (S.flame.dive) {
      const k = Math.min(1, (S.t - S.flame.dive.t0) / S.flame.dive.dur);
      const e = ease.inQuad(k);
      S.flame.x = Math.round(S.flame.dive.x0 + (CIRCLE.x - S.flame.dive.x0) * e);
      S.flame.y = Math.round(S.flame.dive.y0 + (CIRCLE.y + 4 - S.flame.dive.y0) * e);
      S.flame.fx.options.x = S.flame.x;
      S.flame.fx.options.y = S.flame.y;
    }
  }
  if (S.runes) { S.runes.fx.update(dt); if (S.runes.fx.done()) S.runes = null; }
  for (const c of S.candles) if (c) c.fx.update(dt);
  S.candles = S.candles.map((c) => (c && c.fx.done() ? null : c));
  for (const b of S.bursts) b.fx.update(dt);
  S.bursts = S.bursts.filter((b) => !b.fx.done());
  for (const l of S.extraLights) l.k = Math.max(l.decay ? 0.25 : l.k, l.k - (l.decay || 0) * dt);
}

// ---------------------------------------------------------------------------------------------
// Rendering
function flickerVisible(until, seed = 0) {
  if (!until || S.t >= until) return { on: true, k: 1 };
  const n = Math.floor(S.t * 24 + seed * 7);
  const h = ((n * 2654435761) >>> 0) % 7;
  return { on: h > 2, k: 0.25 + (h / 7) * 0.6 };
}

function gatherLights() {
  const L = [];
  if (S.flame && !S.flame.hidden) {
    const fl = flickerVisible(S.flame.stutterUntil);
    if (fl.on) L.push({ x: S.flame.x, y: S.flame.y - 8, r: 120, c: TIERS[S.flame.tier].light, k: 1.05 * fl.k });
  } else if (S.pedTier && !S.flame) {
    L.push({ x: FLAME_BASE.x, y: FLAME_BASE.y - 6, r: 70, c: TIERS[S.pedTier].light, k: 0.55 });
  }
  S.candles.forEach((c, i) => {
    if (!c || c.hidden) return;
    const fl = flickerVisible(c.stutterUntil, i);
    if (!fl.on) return;
    const pop = Math.max(0, 1 - (S.t - c.pop) / 0.35);
    L.push({ x: c.x, y: c.y - 14, r: 48 + pop * 30, c: TIERS[c.tier].light, k: (0.5 + pop * 0.9) * fl.k });
  });
  for (const l of S.extraLights) L.push({ x: l.x, y: l.y, r: l.r, c: TIERS[l.tier].light, k: l.k });
  return L;
}

// Light the room per troop-sized pixel, in hard ordered-dither steps, so it reads as pixel art.
const lightR = new Float32Array(AW * AH), lightG = new Float32Array(AW * AH), lightB = new Float32Array(AW * AH);
function computeLight(L) {
  const amb = S.v.amb;
  const ar = amb * 0.82, ag = amb * 0.88, ab = amb * 1.04;
  for (let y = 0; y < AH; y++) {
    for (let x = 0; x < AW; x++) {
      let r = ar, g = ag, b = ab;
      for (const l of L) {
        const dx = x - l.x, dy = (y - l.y) * 1.6;   // squash vertically: light pools on a 2:1 floor
        const d2 = dx * dx + dy * dy, R = l.r;
        if (d2 >= R * R) continue;
        const f = 1 - Math.sqrt(d2) / R, w = f * f * l.k;
        r += w * l.c[0]; g += w * l.c[1]; b += w * l.c[2];
      }
      const i = y * AW + x, q = BAYER[(y & 3) * 4 + (x & 3)];
      lightR[i] = Math.floor(r * 7 + q) / 7;
      lightG[i] = Math.floor(g * 7 + q) / 7;
      lightB[i] = Math.floor(b * 7 + q) / 7;
    }
  }
}

function lightRoom() {
  for (let y = 0; y < WH; y++) {
    const ay = y >> 1;
    for (let x = 0; x < WW; x++) {
      const i = y * WW + x, li = ay * AW + (x >> 1), c = roomBase32[i];
      const r = Math.min(255, (c & 255) * lightR[li]);
      const g = Math.min(255, ((c >>> 8) & 255) * lightG[li]);
      const b = Math.min(255, ((c >>> 16) & 255) * lightB[li]);
      roomLit32[i] = 0xff000000 | (b << 16) | (g << 8) | r;
    }
  }
}

function drawLitPedestal(ctx) {
  const px = PED.x - PED.w / 2, py = PED.y - PED.h;
  const tmp = drawLitPedestal.tmp ??= makeCanvas(PED.w, PED.h);
  tmp.ctx.clearRect(0, 0, PED.w, PED.h);
  tmp.ctx.drawImage(ART.ped.dead, 0, 0);
  const id = tmp.ctx.getImageData(0, 0, PED.w, PED.h), d = id.data;
  for (let y = 0; y < PED.h; y++) for (let x = 0; x < PED.w; x++) {
    const i = (y * PED.w + x) * 4;
    if (!d[i + 3]) continue;
    const ax = px + x, ay = py + y;
    if (ax < 0 || ay < 0 || ax >= AW || ay >= AH) continue;
    const li = ay * AW + ax;
    d[i] = Math.min(255, d[i] * lightR[li]);
    d[i + 1] = Math.min(255, d[i + 1] * lightG[li]);
    d[i + 2] = Math.min(255, d[i + 2] * lightB[li]);
  }
  tmp.ctx.putImageData(id, 0, 0);
  ctx.drawImage(tmp.c, px, py);
  if (S.pedTier) ctx.drawImage(ART.ped.lit[S.pedTier], px, py);
}

function drawHero(ctx) {
  const h = S.hero;
  if (!h) return;
  const cls = h.cls, art = ART.classes.get(cls.id);
  const i = idleIndex(cls, S.t * 1000);
  const x = CIRCLE.x - cls.ax, y = CIRCLE.y - cls.ay;
  if (h.mode === 'sil') { ctx.drawImage(silhouette(cls, h.tier, i), x, y); return; }
  if (h.mode === 'full') { ctx.drawImage(art.frames[i], x, y); return; }
  // wipe: the body is drawn in from the feet up, led by a bright seam
  const k = Math.min(1, (S.t - h.t0) / 0.42);
  if (k >= 1) { h.mode = 'full'; ctx.drawImage(art.frames[i], x, y); return; }
  ctx.drawImage(silhouette(cls, h.tier, i), x, y);
  const cut = Math.round(cls.ay - k * cls.ay);
  ctx.drawImage(art.frames[i], 0, cut, cls.fw, cls.fh - cut, x, y + cut, cls.fw, cls.fh - cut);
  const seam = tintCopy(art.frames[i], TIERS[h.tier].ui);
  ctx.drawImage(art.white[i], 0, cut, cls.fw, 1, x, y + cut, cls.fw, 1);
  ctx.drawImage(seam, 0, cut - 1, cls.fw, 1, x, y + cut - 1, cls.fw, 1);
}

function drawBeacon(ctx) {
  if (!S.beacon) return;
  const im = ART.beacons[S.beacon];
  const f = Math.floor(S.t * 1000 / 60) % 16;
  ctx.drawImage(im, f * 64, 0, 64, 112, CIRCLE.x - 32, CIRCLE.y - 97 + 3, 64, 112);
}

function drawFxLayer(frame, img, canvas, list) {
  clearFrame(frame);
  for (const f of list) f.draw(frame);
  composite(frame, img.data, null);
  canvas.ctx.putImageData(img, 0, 0);
}

function render() {
  if (!roomBase32) return;
  const L = gatherLights();
  computeLight(L);
  lightRoom();
  world.ctx.putImageData(roomLit, 0, 0);

  const ctx = actor.ctx;
  ctx.clearRect(0, 0, AW, AH);
  drawLitPedestal(ctx);

  // depth: candles behind the hero's ground line go under, the rest over
  const under = [], over = [];
  if (S.runes) under.push(S.runes.fx);
  for (const b of S.bursts) (b.layer === 'under' ? under : over).push(b.fx);
  S.candles.forEach((c, i) => {
    if (!c || c.hidden) return;
    if (!flickerVisible(c.stutterUntil, i).on) return;
    (c.y < CIRCLE.y ? under : over).push(c.fx);
  });
  drawFxLayer(fUnder, imgUnder, fxUnderCanvas, under);
  ctx.drawImage(fxUnderCanvas.c, 0, 0);

  drawBeacon(ctx);
  drawHero(ctx);

  if (S.flame && !S.flame.hidden && flickerVisible(S.flame.stutterUntil).on) over.push(S.flame.fx);
  drawFxLayer(fOver, imgOver, fxOverCanvas, over);
  ctx.drawImage(fxOverCanvas.c, 0, 0);

  if (S.impact) {
    drawFxLayer(fTop, imgTop, fxTopCanvas, [S.impact]);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(fxTopCanvas.c, 0, 0);
    ctx.globalAlpha = 1;
  }

  if (S.flash) {
    const n = Math.floor((S.real - S.flash.t0) * 30);
    const steps = [1, 0.7, 0.45, 0.25, 0.1];
    if (n < steps.length) {
      ctx.globalAlpha = steps[n] * S.flash.a;
      ctx.fillStyle = n === 0 ? '#ffffff' : S.flash.color;
      ctx.fillRect(0, 0, AW, AH);
      ctx.globalAlpha = 1;
    } else S.flash = null;
  }

  world.ctx.drawImage(actor.c, 0, 0, WW, WH);

  // camera: fixed, with a hard cut to a 2× close-up on the reveal
  let sx = 0, sy = 0, sw = WW, sh = WH;
  if (S.zoom === 2) {
    sw = WW / 2; sh = WH / 2;
    sx = CIRCLE.x * 2 - sw / 2;
    sy = Math.min(WH - sh, CIRCLE.y * 2 - 141);   // feet sit just above the quote, head clears the ribbon
  }
  if (S.shake.a && S.real < S.shake.until) {
    const n = Math.floor(S.real * 40);
    sx += ((n * 7) % 3 - 1) * S.shake.a;
    sy += ((n * 13) % 3 - 1) * S.shake.a;
  }
  vctx.drawImage(world.c, Math.round(sx), Math.round(sy), sw, sh, 0, 0, view.width, view.height);
}

let acc = 0, last = performance.now();
function loop(now) {
  const speed = Number($('speed').value) || 1;
  acc += Math.min(0.1, (now - last) / 1000) * speed;
  last = now;
  while (acc >= DT) { step(DT); acc -= DT; }
  render();
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------------------------
$('pull1').addEventListener('click', () => pull(1));
$('pull10').addEventListener('click', () => pull(10));
$('skip').addEventListener('click', skip);
view.addEventListener('click', () => { if (S.mode === 'rite') skip(); });
$('refill').addEventListener('click', () => { wallet.marks = 1200; syncUi(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') skip(); });

buildRates();
syncUi();
loadAll().then(() => requestAnimationFrame(loop)).catch((err) => {
  $('hint').textContent = err.message;
  console.error(err);
});

// For browser checks: drive the rite without animation frames.
window.__rite = { S, wallet, step, render, pull, skip, steps: (n) => { for (let i = 0; i < n; i++) step(DT); render(); } };
