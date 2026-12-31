// The Lantern Rite: the summon altar scene (classes, skins and items). Draws into one canvas on its own fixed 60 Hz clock,
// independent of Phaser. Visual only: results are rolled and saved by src/sim/gacha.ts before the rite plays.
// Pixel effects come from the vendored pixelfx (MIT, src/vendor/pixelfx/LICENSE.txt).

import {
  clearFrame, composite, createFrame, createFx, type Fx, type FxFrame, type FxModule,
} from '../vendor/pixelfx/core/index.js';
import * as spiritFlame from '../vendor/pixelfx/fx/fire/spirit-flame.js';
import * as candle from '../vendor/pixelfx/fx/fire/candle.js';
import * as runeCircle from '../vendor/pixelfx/fx/arcane/rune-circle.js';
import * as circleCast from '../vendor/pixelfx/fx/arcane/magic-circle-cast.js';
import * as holyPillar from '../vendor/pixelfx/fx/holy/holy-pillar.js';
import * as darkBurst from '../vendor/pixelfx/fx/shadow/dark-explosion.js';
import * as impactFrame from '../vendor/pixelfx/fx/impacts/impact-frame.js';
import roomUrl from '../../assets/generated/crypt-room-empty-world.png';
import pedestalUrl from '../../assets/crypt/props/lantern-pedestal.png';
import beaconCommonUrl from '../../assets/ui/loot-beacons/loot-beacon-common.png';
import beaconUncommonUrl from '../../assets/ui/loot-beacons/loot-beacon-uncommon.png';
import beaconRareUrl from '../../assets/ui/loot-beacons/loot-beacon-rare.png';
import beaconMythicUrl from '../../assets/ui/loot-beacons/loot-beacon-mythic.png';
import {
  GACHA_CLASS_BY_ID, GACHA_SKIN_BY_ID, GACHA_TIER_ORDER, GACHA_TIERS, tierRank, type GachaClassArt, type GachaTierId, type RewardKind,
} from '../sim/gacha';
import { sound } from './audio';

const characterSheets = import.meta.glob<string>(
  [
    '../../assets/characters/**/*-idle-4dir.png',
    '!../../assets/characters/**/blender-hd/**',
    '../../assets/generated/character-outlines/**/*-idle-4dir.png',
  ],
  { eager: true, query: '?url', import: 'default' },
);
/** URL of an idle sheet named relative to assets/, or undefined if the file is missing. */
export function gachaArtUrl(path: string): string | undefined {
  return characterSheets[`../../assets/${path}`];
}

// ---------------------------------------------------------------------------------------------
// Layout. The room is drawn at world resolution (640 × 360). Actors, props and effects are drawn
// at half that and doubled, like the game draws its troops at 2× over the room.
const AW = 320, AH = 180;
const WW = AW * 2, WH = AH * 2;
const ROOM_OFFSET = { x: -123, y: -46 };
const PED = { x: 160, y: 98, w: 56, h: 89 };
const FLAME_BASE = { x: 160, y: 98 - 89 + 42 };
const CIRCLE = { x: 160, y: 138 };
const DT = 1 / 60;

/** Colour ramps, light colours and beacons per tier (UI colours and labels come from gacha.config.ts). */
const LOOK: Record<GachaTierId, { light: [number, number, number]; ramp: string[]; beacon: string }> = {
  common: {
    light: [0.45, 0.78, 1.0], beacon: beaconCommonUrl,
    ramp: ['#06122a', '#0c2850', '#134a80', '#1f74b4', '#3aa2e0', '#7cd0f8', '#c8f0ff', '#ffffff'],
  },
  uncommon: {
    light: [0.66, 0.42, 1.0], beacon: beaconUncommonUrl,
    ramp: ['#140a26', '#2b1252', '#481c88', '#6b2cc0', '#9a48ec', '#c684ff', '#ecc8ff', '#ffffff'],
  },
  rare: {
    light: [1.0, 0.78, 0.36], beacon: beaconRareUrl,
    ramp: ['#1e1206', '#4a2c08', '#86520c', '#c48412', '#f0b424', '#ffe066', '#fff6c4', '#ffffff'],
  },
  mythic: {
    light: [1.0, 0.32, 0.26], beacon: beaconMythicUrl,
    ramp: ['#14040a', '#3a0a14', '#6a101c', '#a01824', '#d42a30', '#ff5a50', '#ffb4a4', '#fff0ea'],
  },
};
const flameRamp = (t: GachaTierId) => ['#040308', ...LOOK[t].ramp];

/** Game sound cues used by the rite (file names in assets/sounds without the _01 suffix). */
const CUES = {
  offer: 'ui_marks-gain',
  runes: 'hero_wizard_channel',
  ignite: 'hero_priest_spark-cast',
  candle: 'worker_item-collect',
  uncommon: 'combat_buff-apply',
  stutter: 'hero_priest_radiant-windup',
  rare: 'combat_crit',
  dark: 'monster_hollow-regent_void-windup',
  mythic: 'battle_boss-wave',
  burstLow: 'ui_level-unlock',
  burstRare: 'hero_priest_radiant-impact',
  burstMythic: 'monster_hollow-regent_void-collapse',
  revealLow: 'ui_level-up',
  revealHigh: 'battle_victory',
} as const;

/** What appears at the altar: a class, a skin, or an item (shown by its icon). */
export interface AltarRef {
  kind: RewardKind;
  id: string;
  /** Items only: the icon to float over the circle. */
  iconUrl?: string;
}
export interface RiteResult extends AltarRef {
  tier: GachaTierId;
}

export interface RiteOptions {
  /** Fewer and softer flashes, no impact frames. */
  calm: () => boolean;
  /** Called once when the revealed class has fully appeared (or on skip). */
  onFinish: (bestIndex: number) => void;
}

// ---------------------------------------------------------------------------------------------
type Canvas2D = { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D };
function makeCanvas(w: number, h: number): Canvas2D {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}
const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const im = new Image();
  im.onload = () => ok(im);
  im.onerror = () => fail(new Error(`Could not load ${src}`));
  im.src = src;
});
const hexRgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const easeInQuad = (x: number) => x * x;

function tintCopy(src: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height);
  c.ctx.drawImage(src, 0, 0);
  c.ctx.globalCompositeOperation = 'source-in';
  c.ctx.fillStyle = color;
  c.ctx.fillRect(0, 0, src.width, src.height);
  return c.c;
}

interface ClassArt { frames: HTMLCanvasElement[]; white: HTMLCanvasElement[]; sil: Map<string, HTMLCanvasElement> }

/** Frame size, ground anchor and idle timing of an altar figure. */
type AltarLayout = Pick<GachaClassArt, 'frame' | 'anchor' | 'idleMs'>;
interface AltarEntry { key: string; layout: AltarLayout; load(): Promise<ClassArt> }

// Items float over the circle at icon size (the reveal's 2× zoom doubles them), bobbing a pixel at a time.
const ITEM_SCALE = 1;
const ITEM_BOB = [0, 1, 2, 1];
const ITEM_LAYOUT: AltarLayout = { frame: [32 * ITEM_SCALE, 40 * ITEM_SCALE], anchor: [16 * ITEM_SCALE, 38 * ITEM_SCALE], idleMs: [200, 200, 200, 200] };

const STARTER_CLASS_ART: Readonly<Record<string, GachaClassArt>> = {
  warden: {
    layers: ['characters/lantern-warden/source/blender/out/lantern-warden-preview-idle-4dir.png'],
    frame: [48, 48], anchor: [24, 45], idleMs: [180, 180, 180, 180, 180, 180],
  },
  wizard: {
    layers: ['characters/wizard/source/blender/out/wizard-preview-idle-4dir.png'],
    frame: [48, 48], anchor: [24, 45], idleMs: [180, 180, 180, 180, 180, 180],
  },
  priest: {
    layers: ['characters/priest/source/blender/out/priest-preview-idle-4dir.png'],
    frame: [48, 48], anchor: [24, 45], idleMs: [180, 180, 180, 180, 180, 180],
  },
};

/** Resolve a class, skin or item to its altar art. */
export function altarEntry(ref: AltarRef): AltarEntry | undefined {
  if (ref.kind === 'item') {
    const url = ref.iconUrl;
    if (!url) return undefined;
    const key = `item:${ref.id}`;
    return {
      key, layout: ITEM_LAYOUT,
      load: () => cachedArt(key, async () => {
        const im = await loadImage(url);
        const [fw, fh] = ITEM_LAYOUT.frame;
        return ITEM_BOB.map((b) => {
          const f = makeCanvas(fw, fh);
          f.ctx.drawImage(im, 0, 0, im.width, im.height, 0, (4 - b) * ITEM_SCALE, 32 * ITEM_SCALE, 32 * ITEM_SCALE);
          return f.c;
        });
      }),
    };
  }
  const art = ref.kind === 'skin'
    ? GACHA_SKIN_BY_ID[ref.id]?.art
    : (GACHA_CLASS_BY_ID[ref.id]?.art ?? STARTER_CLASS_ART[ref.id]);
  if (!art) return undefined;
  const key = `${ref.kind}:${ref.id}`;
  return { key, layout: art, load: () => cachedArt(key, () => layeredFrames(art)) };
}

// Shared art, loaded once per session.
let shared: Promise<{ room: Uint32Array; ped: { dead: HTMLCanvasElement; lit: Record<GachaTierId, HTMLCanvasElement> }; beacons: Record<GachaTierId, HTMLImageElement> }> | null = null;
const classArt = new Map<string, Promise<ClassArt>>();

function loadShared() {
  shared ??= (async () => {
    const [room, ped, ...beacons] = await Promise.all([
      loadImage(roomUrl), loadImage(pedestalUrl), ...GACHA_TIER_ORDER.map((t) => loadImage(LOOK[t].beacon)),
    ]);
    const rc = makeCanvas(WW, WH);
    rc.ctx.fillStyle = '#07080d';
    rc.ctx.fillRect(0, 0, WW, WH);
    rc.ctx.drawImage(room, ROOM_OFFSET.x, ROOM_OFFSET.y);
    return {
      room: new Uint32Array(rc.ctx.getImageData(0, 0, WW, WH).data.buffer.slice(0)),
      ped: buildPedestal(ped),
      beacons: Object.fromEntries(GACHA_TIER_ORDER.map((t, i) => [t, beacons[i]])) as Record<GachaTierId, HTMLImageElement>,
    };
  })();
  return shared;
}

function cachedArt(key: string, frames: () => Promise<HTMLCanvasElement[]>): Promise<ClassArt> {
  let p = classArt.get(key);
  if (!p) {
    p = frames().then((fr) => ({ frames: fr, white: fr.map((f) => tintCopy(f, '#ffffff')), sil: new Map() }));
    classArt.set(key, p);
  }
  return p;
}

/** Idle frames (SE facing) of a class or skin, with all its layers flattened. */
async function layeredFrames(art: GachaClassArt): Promise<HTMLCanvasElement[]> {
  const layers = await Promise.all(art.layers.map((l) => {
    const url = gachaArtUrl(l);
    if (!url) throw new Error(`Missing gacha art ${l}`);
    return loadImage(url);
  }));
  const [fw, fh] = art.frame;
  const frames: HTMLCanvasElement[] = [];
  for (let i = 0; i < art.idleMs.length; i++) {
    const f = makeCanvas(fw, fh);
    for (const im of layers) f.ctx.drawImage(im, i * fw, 0, fw, fh, 0, 0, fw, fh);
    frames.push(f.c);
  }
  return frames;
}

// The prop is painted at about 10 source pixels per art pixel. Bring it to troop scale, harden the alpha,
// and find the lantern glass so it can go cold or burn in a tier's colour.
function buildPedestal(img: HTMLImageElement) {
  const src = { x: 600, y: 0, w: 560, h: 887 };
  const base = makeCanvas(PED.w, PED.h);
  base.ctx.imageSmoothingEnabled = true;
  base.ctx.imageSmoothingQuality = 'high';
  base.ctx.drawImage(img, src.x, src.y, src.w, src.h, 0, 0, PED.w, PED.h);
  const d = base.ctx.getImageData(0, 0, PED.w, PED.h).data;
  const glass = new Uint8Array(PED.w * PED.h);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    if (d[i + 3] < 110) { d[i + 3] = 0; continue; }
    d[i + 3] = 255;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (r > 150 && r - b > 80 && g > 70 && (r + g) / 2 > 125) glass[p] = 1;
  }
  const lum = (i: number) => (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255;
  const dead = new ImageData(new Uint8ClampedArray(d), PED.w, PED.h);
  const cold = ['#14121b', '#211d2a', '#2e2939', '#3b3547'].map(hexRgb);
  for (let p = 0; p < glass.length; p++) {
    if (!glass[p]) continue;
    const i = p * 4, c = cold[Math.min(3, Math.floor(lum(i) * 3.2))];
    dead.data[i] = c[0]; dead.data[i + 1] = c[1]; dead.data[i + 2] = c[2];
  }
  const deadC = makeCanvas(PED.w, PED.h);
  deadC.ctx.putImageData(dead, 0, 0);
  const lit = {} as Record<GachaTierId, HTMLCanvasElement>;
  for (const t of GACHA_TIER_ORDER) {
    const g = new ImageData(PED.w, PED.h), ramp = LOOK[t].ramp.map(hexRgb);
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

// ---------------------------------------------------------------------------------------------
interface Flame { fx: Fx; tier: GachaTierId; x: number; y: number; hidden: boolean; stutterUntil: number; dive?: { t0: number; dur: number; x0: number; y0: number } }
interface Candle { fx: Fx; tier: GachaTierId; x: number; y: number; hidden: boolean; pop: number; stutterUntil: number }
interface Light { x: number; y: number; r: number; tier: GachaTierId; k: number; decay: number }
interface Hero { layout: AltarLayout; art: ClassArt; tier: GachaTierId; mode: 'sil' | 'wipe' | 'full'; t0: number }

const UPGRADE: Record<Exclude<GachaTierId, 'common'>, { freeze: number; shake: number; flash: number; sound: keyof typeof CUES }> = {
  uncommon: { freeze: 0.06, shake: 2, flash: 0.35, sound: 'uncommon' },
  rare: { freeze: 0.13, shake: 4, flash: 0.7, sound: 'rare' },
  mythic: { freeze: 0.22, shake: 6, flash: 1, sound: 'mythic' },
};

export class SummonRite {
  readonly canvas: HTMLCanvasElement;
  private readonly view: CanvasRenderingContext2D;
  private readonly world = makeCanvas(WW, WH);
  private readonly actor = makeCanvas(AW, AH);
  private readonly fxCanvas = makeCanvas(AW, AH);
  private readonly fxFrame: FxFrame = createFrame(AW, AH);
  private readonly fxImage = new ImageData(AW, AH);
  private readonly roomLit = new ImageData(WW, WH);
  private readonly roomLit32 = new Uint32Array(this.roomLit.data.buffer);
  private readonly pedTmp = makeCanvas(PED.w, PED.h);
  private readonly lightR = new Float32Array(AW * AH);
  private readonly lightG = new Float32Array(AW * AH);
  private readonly lightB = new Float32Array(AW * AH);
  private art: Awaited<ReturnType<typeof loadShared>> | null = null;

  // state
  private t = 0;
  private real = 0;
  private freeze = 0;
  private cues: { at: number; fn: () => void }[] = [];
  private tweens: { key: 'amb'; from: number; to: number; t0: number; dur: number }[] = [];
  private amb = 0.62;
  private shakeA = 0;
  private shakeUntil = 0;
  private flashState: { color: string; a: number; t0: number } | null = null;
  private impact: Fx | null = null;
  private flame: Flame | null = null;
  private runes: { fx: Fx; tier: GachaTierId } | null = null;
  private bursts: Fx[] = [];
  private candles: (Candle | null)[] = [];
  private lights: Light[] = [];
  private pedTier: GachaTierId | null = null;
  private hero: Hero | null = null;
  private beacon: GachaTierId | null = null;
  private zoom = 1;
  private pending: RiteResult[] | null = null;
  private heroArt = new Map<string, ClassArt>();
  private raf = 0;
  private last = 0;
  private acc = 0;
  /** True while a summon is playing (before its reveal finishes). */
  running = false;

  constructor(canvas: HTMLCanvasElement, private readonly opts: RiteOptions) {
    this.canvas = canvas;
    canvas.width = WW;
    canvas.height = WH;
    this.view = canvas.getContext('2d')!;
    this.view.imageSmoothingEnabled = false;
  }

  /** Loads the room and the lantern. Class art loads per summon. */
  async load(): Promise<void> {
    this.art = await loadShared();
    this.render();
  }

  /** Start drawing on animation frames. */
  play(): void {
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.acc += Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      while (this.acc >= DT) { this.step(DT); this.acc -= DT; }
      this.render();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Stop drawing (the modal closed). */
  pause(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** Advance without animation frames (browser checks in a hidden pane). */
  steps(n: number): void {
    for (let i = 0; i < n; i++) this.step(DT);
    this.render();
  }

  /** Back to a cold, empty altar. */
  reset(): void {
    this.clear();
    this.amb = 0.62;
    this.running = false;
    this.pending = null;
  }

  /** Play the rite for already-rolled results. Loads the class art first. */
  async summon(results: RiteResult[]): Promise<void> {
    if (this.running || !results.length) return;
    this.running = true;
    this.pending = results;
    await Promise.all(results.map(async (r) => {
      const entry = altarEntry(r);
      if (entry && !this.heroArt.has(entry.key)) this.heroArt.set(entry.key, await entry.load());
    }));
    if (this.pending !== results) return;
    this.clear();
    if (results.length === 1) this.planSingle(results[0]);
    else this.planMulti(results);
  }

  /** Jump to the reveal. */
  skip(): void {
    if (!this.running || !this.pending) return;
    const list = this.pending;
    if (!list.every((r) => { const e = altarEntry(r); return !e || this.heroArt.has(e.key); })) return;
    const best = bestIndex(list);
    const res = list[best];
    this.clear();
    this.amb = 0.55;
    this.showAtAltar(res, false);
    this.finish(best);
  }

  /** Put a summoned reward on the altar (results grid selection). */
  showAtAltar(res: RiteResult, withFlash = true): void {
    const hero = this.heroFor(res, 'full');
    if (!hero) return;
    this.hero = hero;
    this.beacon = res.tier;
    this.pedTier = res.tier;
    this.flame = null;
    this.lights = [{ x: CIRCLE.x, y: CIRCLE.y - 18, r: 95, tier: res.tier, k: 0.75, decay: 0 }];
    this.zoom = 2;
    if (withFlash) this.flash(res.tier, 0.3);
  }

  // -------------------------------------------------------------------------------------------
  private clear(): void {
    this.cues = [];
    this.tweens = [];
    this.bursts = [];
    this.candles = [];
    this.lights = [];
    this.flame = null;
    this.runes = null;
    this.hero = null;
    this.beacon = null;
    this.impact = null;
    this.flashState = null;
    this.pedTier = null;
    this.zoom = 1;
    this.freeze = 0;
    this.t = 0;
  }

  private sfx(name: keyof typeof CUES, vol = 0.7): void {
    sound.ui(CUES[name], vol);
  }

  private at(dt: number, fn: () => void): void { this.cues.push({ at: this.t + dt, fn }); }
  private tweenAmb(to: number, dur: number): void { this.tweens.push({ key: 'amb', from: this.amb, to, t0: this.t, dur }); }

  private fx(mod: FxModule, options: Record<string, unknown>, preAdvance = 0): Fx {
    const f = createFx(mod, options);
    if (preAdvance) f.update(preAdvance);
    return f;
  }
  private recolor(old: Fx, mod: FxModule, palette: string[], extra: Record<string, unknown> = {}): Fx {
    const f = createFx(mod, { ...old.options, ...extra, palette });
    f.update(old.t);
    return f;
  }

  private shake(a: number, dur: number): void {
    this.shakeA = Math.round(a * (this.opts.calm() ? 0.5 : 1));
    this.shakeUntil = this.real + dur;
  }
  private flash(tier: GachaTierId | null, strength: number): void {
    const a = this.opts.calm() ? Math.min(0.22, strength) : strength;
    this.flashState = { color: tier ? GACHA_TIERS[tier].ui : '#ffffff', a, t0: this.real };
  }
  private impactFrame(tier: GachaTierId): void {
    if (this.opts.calm()) return;
    const ink = tier === 'mythic' ? ['#14040a', '#ffe0d8'] : ['#1e1206', '#fff3c8'];
    this.impact = this.fx(impactFrame, { x: AW / 2, y: AH / 2, palette: ink, seed: (Math.random() * 999) | 0 });
  }

  private igniteFlame(tier: GachaTierId): void {
    const { x, y } = FLAME_BASE;
    this.flame = { fx: this.fx(spiritFlame, { x, y, palette: flameRamp(tier), seed: 11 }), tier, x, y, hidden: false, stutterUntil: 0 };
    this.pedTier = tier;
    this.flash(tier, 0.25);
    this.sfx('ignite', 0.6);
  }

  private setRunes(tier: GachaTierId): void {
    const pal = LOOK[tier].ramp;
    this.runes = this.runes
      ? { fx: this.recolor(this.runes.fx, runeCircle, pal), tier }
      : { fx: this.fx(runeCircle, { x: CIRCLE.x, y: CIRCLE.y + 2, palette: pal, seed: 8, light: 0.8 }), tier };
  }

  private upgradeFlame(tier: Exclude<GachaTierId, 'common'>): void {
    const u = UPGRADE[tier];
    const f = this.flame;
    if (!f) return;
    f.fx = this.recolor(f.fx, spiritFlame, flameRamp(tier));
    f.tier = tier;
    f.hidden = false;
    f.stutterUntil = 0;
    this.pedTier = tier;
    this.setRunes(tier);
    this.freeze = u.freeze;
    this.shake(u.shake, 0.35 + u.freeze);
    this.flash(tier, u.flash);
    if (tier === 'mythic' || tier === 'rare') this.impactFrame(tier);
    this.sfx(u.sound, 0.8);
  }

  private release(tier: GachaTierId, from: { x: number; y: number }): void {
    const f = this.flame;
    if (!f) return;
    f.fx = this.recolor(f.fx, spiritFlame, flameRamp(tier), { x: from.x, y: from.y });
    f.x = from.x;
    f.y = from.y;
    f.dive = { t0: this.t, dur: 0.24, x0: from.x, y0: from.y };
    this.at(0.24, () => this.burst(tier));
  }

  private burst(tier: GachaTierId): void {
    this.flame = null;
    this.runes?.fx.stop();
    const pal = LOOK[tier].ramp;
    const P = { x: CIRCLE.x, y: CIRCLE.y };
    if (tier === 'common' || tier === 'uncommon') {
      this.bursts.push(this.fx(circleCast, { ...P, palette: pal, seed: 6 }, 1.48));
      this.sfx('burstLow', 0.7);
      this.shake(2, 0.25);
      this.flash(tier, 0.45);
    } else if (tier === 'rare') {
      this.bursts.push(this.fx(holyPillar, { ...P, palette: pal, seed: 3, shafts: 7 }, 0.62));
      this.bursts.push(this.fx(circleCast, { ...P, palette: pal, seed: 6 }, 1.48));
      this.sfx('burstRare', 0.85);
      this.shake(4, 0.4);
      this.flash(tier, 0.8);
    } else {
      this.bursts.push(this.fx(darkBurst, { ...P, palette: pal, seed: 6 }, 0.55));
      this.bursts.push(this.fx(holyPillar, { ...P, palette: pal, seed: 5, shafts: 9 }, 0.62));
      this.sfx('burstMythic', 0.9);
      this.shake(7, 0.6);
      this.flash(tier, 1);
    }
    this.lights.push({ x: P.x, y: P.y - 20, r: 150, tier, k: 1.6, decay: 0.9 });
    this.pedTier = tier;
  }

  private heroFor(res: RiteResult, mode: Hero['mode']): Hero | null {
    const entry = altarEntry(res);
    const art = entry && this.heroArt.get(entry.key);
    return entry && art ? { layout: entry.layout, art, tier: res.tier, mode, t0: this.t } : null;
  }

  private manifest(res: RiteResult): void {
    this.hero = this.heroFor(res, 'wipe');
    this.beacon = res.tier;
    for (const b of this.bursts) b.stop();
    this.zoom = 2;
    const high = tierRank(res.tier) >= tierRank('rare');
    this.flash(res.tier, high ? 0.9 : 0.5);
    this.shake(high ? 3 : 1, 0.25);
    this.sfx(high ? 'revealHigh' : 'revealLow', 0.75);
    this.tweenAmb(0.55, 1.2);
    this.lights.push({ x: CIRCLE.x, y: CIRCLE.y - 18, r: 95, tier: res.tier, k: 0.75, decay: 0 });
  }

  private finish(best: number): void {
    this.running = false;
    this.pending = null;
    this.opts.onFinish(best);
  }

  private revealTail(T: number, res: RiteResult, best: number): void {
    const sil = T + 0.24 + 0.45;
    this.at(sil, () => { this.hero = this.heroFor(res, 'sil'); });
    const show = sil + (res.tier === 'mythic' ? 1.25 : res.tier === 'rare' ? 1.0 : 0.7);
    this.at(show, () => this.manifest(res));
    this.at(show + 0.55, () => this.finish(best));
  }

  // One soul: the lantern lights blue, stutters and climbs to its tier, then dives into the circle.
  private planSingle(res: RiteResult): void {
    const path = tellPath(res.tier);
    this.sfx('offer', 0.6);
    this.tweenAmb(0.3, 0.9);
    this.at(0.35, () => { this.setRunes('common'); this.sfx('runes', 0.5); });
    this.at(0.95, () => this.igniteFlame('common'));
    let T = 2.05;
    for (const tier of path.slice(1)) {
      if (tier === 'mythic') {
        this.at(T, () => {
          if (this.flame) this.flame.hidden = true;
          this.pedTier = null;
          this.tweenAmb(0.08, 0.35);
          this.sfx('dark', 0.8);
        });
        T += 1.05;
        this.at(T, () => { this.upgradeFlame('mythic'); this.tweenAmb(0.24, 0.6); });
        T += 1.35;
      } else if (tier !== 'common') {
        const d = tier === 'rare' ? 0.6 : 0.3;
        this.at(T, () => { if (this.flame) this.flame.stutterUntil = this.t + d; this.sfx('stutter', 0.45); });
        T += d;
        this.at(T, () => this.upgradeFlame(tier));
        T += tier === 'rare' ? 1.15 : 0.9;
      }
    }
    this.at(T, () => this.release(res.tier, FLAME_BASE));
    this.revealTail(T, res, 0);
  }

  // Ten souls: a ring of candles kindles, the strong ones climb, the best one is drawn into the circle.
  private planMulti(results: RiteResult[]): void {
    const best = bestIndex(results);
    this.sfx('offer', 0.6);
    this.tweenAmb(0.3, 0.9);
    this.at(0.3, () => { this.setRunes('common'); this.sfx('runes', 0.45); });
    results.forEach((_, i) => this.at(0.6 + i * 0.15, () => {
      const p = ringPos(i, results.length);
      this.candles[i] = {
        fx: this.fx(candle, { x: p.x, y: p.y, palette: flameRamp('common'), seed: 2 + i }),
        tier: 'common', x: p.x, y: p.y, hidden: false, pop: this.t, stutterUntil: 0,
      };
      this.sfx('candle', 0.35);
    }));
    let T = 0.6 + results.length * 0.15 + 0.55;
    const upCandle = (i: number, tier: Exclude<GachaTierId, 'common'>, strong: boolean) => {
      const c = this.candles[i];
      if (!c) return;
      c.fx = this.recolor(c.fx, candle, flameRamp(tier));
      c.tier = tier;
      c.hidden = false;
      c.pop = this.t;
      if (this.runes && tierRank(tier) > tierRank(this.runes.tier)) this.setRunes(tier);
      if (strong) {
        const u = UPGRADE[tier];
        this.freeze = u.freeze;
        this.shake(u.shake - 1, 0.3);
        this.flash(tier, u.flash * 0.7);
        if (tier === 'mythic') this.impactFrame(tier);
        this.sfx(u.sound, 0.75);
      } else this.sfx('uncommon', 0.4);
    };
    const above = (min: GachaTierId) => results.map((r, i) => (tierRank(r.tier) >= tierRank(min) ? i : -1)).filter((i) => i >= 0);
    const p1 = above('uncommon');
    p1.forEach((i, n) => this.at(T + n * 0.12, () => upCandle(i, 'uncommon', false)));
    if (p1.length) T += p1.length * 0.12 + 0.55;
    for (const i of above('rare')) {
      this.at(T, () => { const c = this.candles[i]; if (c) c.stutterUntil = this.t + 0.5; this.sfx('stutter', 0.4); });
      this.at(T + 0.5, () => upCandle(i, 'rare', true));
      T += 1.05;
    }
    for (const i of above('mythic')) {
      this.at(T, () => {
        this.candles.forEach((c) => { if (c) c.hidden = true; });
        this.tweenAmb(0.08, 0.35);
        this.sfx('dark', 0.8);
      });
      this.at(T + 1.0, () => { upCandle(i, 'mythic', true); this.tweenAmb(0.24, 0.6); });
      this.at(T + 1.5, () => this.candles.forEach((c, j) => { if (c && j !== i) { c.hidden = false; c.pop = this.t + j * 0.04; } }));
      T += 2.4;
    }
    const res = results[best];
    this.at(T, () => {
      this.candles.forEach((c) => c?.fx.stop());
      const c = this.candles[best];
      const from = c ? { x: c.x, y: c.y - 10 } : FLAME_BASE;
      this.flame = { fx: this.fx(spiritFlame, { ...from, palette: flameRamp(res.tier), seed: 11 }), tier: res.tier, ...from, hidden: false, stutterUntil: 0 };
      this.pedTier = res.tier;
      this.release(res.tier, from);
    });
    this.revealTail(T, res, best);
  }

  // -------------------------------------------------------------------------------------------
  private step(dt: number): void {
    this.real += dt;
    if (this.impact) { this.impact.update(dt); if (this.impact.done()) this.impact = null; }
    if (this.freeze > 0) { this.freeze -= dt; return; }
    this.t += dt;
    this.cues.sort((a, b) => a.at - b.at);
    while (this.cues.length && this.cues[0].at <= this.t) this.cues.shift()!.fn();
    this.tweens = this.tweens.filter((w) => {
      const k = Math.min(1, (this.t - w.t0) / w.dur);
      this.amb = w.from + (w.to - w.from) * easeInOut(k);
      return k < 1;
    });
    const f = this.flame;
    if (f) {
      f.fx.update(dt);
      if (f.dive) {
        const e = easeInQuad(Math.min(1, (this.t - f.dive.t0) / f.dive.dur));
        f.x = Math.round(f.dive.x0 + (CIRCLE.x - f.dive.x0) * e);
        f.y = Math.round(f.dive.y0 + (CIRCLE.y + 4 - f.dive.y0) * e);
        f.fx.options.x = f.x;
        f.fx.options.y = f.y;
      }
    }
    if (this.runes) { this.runes.fx.update(dt); if (this.runes.fx.done()) this.runes = null; }
    for (const c of this.candles) c?.fx.update(dt);
    this.candles = this.candles.map((c) => (c && c.fx.done() ? null : c));
    for (const b of this.bursts) b.update(dt);
    this.bursts = this.bursts.filter((b) => !b.done());
    for (const l of this.lights) l.k = Math.max(l.decay ? 0.25 : l.k, l.k - l.decay * dt);
  }

  private flicker(until: number, seed = 0): { on: boolean; k: number } {
    if (!until || this.t >= until) return { on: true, k: 1 };
    const n = Math.floor(this.t * 24 + seed * 7);
    const h = ((n * 2654435761) >>> 0) % 7;
    return { on: h > 2, k: 0.25 + (h / 7) * 0.6 };
  }

  private gatherLights() {
    const L: { x: number; y: number; r: number; c: [number, number, number]; k: number }[] = [];
    const f = this.flame;
    if (f && !f.hidden) {
      const fl = this.flicker(f.stutterUntil);
      if (fl.on) L.push({ x: f.x, y: f.y - 8, r: 120, c: LOOK[f.tier].light, k: 1.05 * fl.k });
    } else if (this.pedTier && !f) {
      L.push({ x: FLAME_BASE.x, y: FLAME_BASE.y - 6, r: 70, c: LOOK[this.pedTier].light, k: 0.55 });
    }
    this.candles.forEach((c, i) => {
      if (!c || c.hidden) return;
      const fl = this.flicker(c.stutterUntil, i);
      if (!fl.on) return;
      const pop = Math.max(0, 1 - (this.t - c.pop) / 0.35);
      L.push({ x: c.x, y: c.y - 14, r: 48 + pop * 30, c: LOOK[c.tier].light, k: (0.5 + pop * 0.9) * fl.k });
    });
    for (const l of this.lights) L.push({ x: l.x, y: l.y, r: l.r, c: LOOK[l.tier].light, k: l.k });
    return L;
  }

  // Light the room per troop-sized pixel, in hard ordered-dither steps, so it reads as pixel art.
  private computeLight(L: ReturnType<SummonRite['gatherLights']>): void {
    const amb = this.amb;
    const ar = amb * 0.82, ag = amb * 0.88, ab = amb * 1.04;
    for (let y = 0; y < AH; y++) {
      for (let x = 0; x < AW; x++) {
        let r = ar, g = ag, b = ab;
        for (const l of L) {
          const dx = x - l.x, dy = (y - l.y) * 1.6;
          const d2 = dx * dx + dy * dy, R = l.r;
          if (d2 >= R * R) continue;
          const fall = 1 - Math.sqrt(d2) / R, w = fall * fall * l.k;
          r += w * l.c[0]; g += w * l.c[1]; b += w * l.c[2];
        }
        const i = y * AW + x, q = BAYER[(y & 3) * 4 + (x & 3)];
        this.lightR[i] = Math.floor(r * 7 + q) / 7;
        this.lightG[i] = Math.floor(g * 7 + q) / 7;
        this.lightB[i] = Math.floor(b * 7 + q) / 7;
      }
    }
  }

  private lightRoom(room: Uint32Array): void {
    const { lightR, lightG, lightB, roomLit32 } = this;
    for (let y = 0; y < WH; y++) {
      const ay = y >> 1;
      for (let x = 0; x < WW; x++) {
        const i = y * WW + x, li = ay * AW + (x >> 1), c = room[i];
        const r = Math.min(255, (c & 255) * lightR[li]);
        const g = Math.min(255, ((c >>> 8) & 255) * lightG[li]);
        const b = Math.min(255, ((c >>> 16) & 255) * lightB[li]);
        roomLit32[i] = 0xff000000 | (b << 16) | (g << 8) | r;
      }
    }
  }

  private drawPedestal(ctx: CanvasRenderingContext2D, ped: { dead: HTMLCanvasElement; lit: Record<GachaTierId, HTMLCanvasElement> }): void {
    const px = PED.x - PED.w / 2, py = PED.y - PED.h;
    const tmp = this.pedTmp;
    tmp.ctx.clearRect(0, 0, PED.w, PED.h);
    tmp.ctx.drawImage(ped.dead, 0, 0);
    const id = tmp.ctx.getImageData(0, 0, PED.w, PED.h), d = id.data;
    for (let y = 0; y < PED.h; y++) for (let x = 0; x < PED.w; x++) {
      const i = (y * PED.w + x) * 4;
      if (!d[i + 3]) continue;
      const ax = px + x, ay = py + y;
      if (ax < 0 || ay < 0 || ax >= AW || ay >= AH) continue;
      const li = ay * AW + ax;
      d[i] = Math.min(255, d[i] * this.lightR[li]);
      d[i + 1] = Math.min(255, d[i + 1] * this.lightG[li]);
      d[i + 2] = Math.min(255, d[i + 2] * this.lightB[li]);
    }
    tmp.ctx.putImageData(id, 0, 0);
    ctx.drawImage(tmp.c, px, py);
    if (this.pedTier) ctx.drawImage(ped.lit[this.pedTier], px, py);
  }

  private silhouette(h: Hero, i: number): HTMLCanvasElement {
    const key = `${h.tier}${i}`;
    const cached = h.art.sil.get(key);
    if (cached) return cached;
    const fr = h.art.frames[i];
    const rim = tintCopy(fr, GACHA_TIERS[h.tier].ui);
    const c = makeCanvas(fr.width, fr.height);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) c.ctx.drawImage(rim, dx, dy);
    c.ctx.globalCompositeOperation = 'destination-out';
    c.ctx.drawImage(fr, 0, 0);
    c.ctx.globalCompositeOperation = 'source-over';
    c.ctx.drawImage(tintCopy(fr, '#0b0910'), 0, 0);
    h.art.sil.set(key, c.c);
    return c.c;
  }

  private drawHero(ctx: CanvasRenderingContext2D): void {
    const h = this.hero;
    if (!h) return;
    const { frame: [fw, fh], anchor: [ax, ay], idleMs } = h.layout;
    const i = idleIndex(idleMs, this.t * 1000);
    const x = CIRCLE.x - ax, y = CIRCLE.y - ay;
    if (h.mode === 'sil') { ctx.drawImage(this.silhouette(h, i), x, y); return; }
    const k = h.mode === 'full' ? 1 : Math.min(1, (this.t - h.t0) / 0.42);
    if (k >= 1) { h.mode = 'full'; ctx.drawImage(h.art.frames[i], x, y); return; }
    // the body is drawn in from the feet up, led by a bright seam
    ctx.drawImage(this.silhouette(h, i), x, y);
    const cut = Math.round(ay - k * ay);
    ctx.drawImage(h.art.frames[i], 0, cut, fw, fh - cut, x, y + cut, fw, fh - cut);
    ctx.drawImage(h.art.white[i], 0, cut, fw, 1, x, y + cut, fw, 1);
    ctx.drawImage(tintCopy(h.art.frames[i], GACHA_TIERS[h.tier].ui), 0, cut - 1, fw, 1, x, y + cut - 1, fw, 1);
  }

  private drawFx(ctx: CanvasRenderingContext2D, list: Fx[], alpha = 1): void {
    if (!list.length) return;
    clearFrame(this.fxFrame);
    for (const f of list) f.draw(this.fxFrame);
    composite(this.fxFrame, this.fxImage.data, null);
    this.fxCanvas.ctx.putImageData(this.fxImage, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.fxCanvas.c, 0, 0);
    ctx.globalAlpha = 1;
  }

  private render(): void {
    const art = this.art;
    if (!art) return;
    this.computeLight(this.gatherLights());
    this.lightRoom(art.room);
    this.world.ctx.putImageData(this.roomLit, 0, 0);

    const ctx = this.actor.ctx;
    ctx.clearRect(0, 0, AW, AH);
    this.drawPedestal(ctx, art.ped);

    // depth: bursts, runes and candles behind the hero's ground line go under, the rest over
    const under: Fx[] = [], over: Fx[] = [];
    if (this.runes) under.push(this.runes.fx);
    under.push(...this.bursts);
    this.candles.forEach((c, i) => {
      if (!c || c.hidden || !this.flicker(c.stutterUntil, i).on) return;
      (c.y < CIRCLE.y ? under : over).push(c.fx);
    });
    this.drawFx(ctx, under);

    if (this.beacon) {
      const f = Math.floor(this.t * 1000 / 60) % 16;
      ctx.drawImage(art.beacons[this.beacon], f * 64, 0, 64, 112, CIRCLE.x - 32, CIRCLE.y - 97 + 3, 64, 112);
    }
    this.drawHero(ctx);

    const fl = this.flame;
    if (fl && !fl.hidden && this.flicker(fl.stutterUntil).on) over.push(fl.fx);
    this.drawFx(ctx, over);
    if (this.impact) this.drawFx(ctx, [this.impact], 0.85);

    if (this.flashState) {
      const n = Math.floor((this.real - this.flashState.t0) * 30);
      const steps = [1, 0.7, 0.45, 0.25, 0.1];
      if (n < steps.length) {
        ctx.globalAlpha = steps[n] * this.flashState.a;
        ctx.fillStyle = n === 0 ? '#ffffff' : this.flashState.color;
        ctx.fillRect(0, 0, AW, AH);
        ctx.globalAlpha = 1;
      } else this.flashState = null;
    }

    this.world.ctx.drawImage(this.actor.c, 0, 0, WW, WH);

    // camera: fixed, with a hard cut to a 2× close-up on the reveal
    let sx = 0, sy = 0, sw = WW, sh = WH;
    if (this.zoom === 2) {
      sw = WW / 2;
      sh = WH / 2;
      sx = CIRCLE.x * 2 - sw / 2;
      sy = Math.min(WH - sh, CIRCLE.y * 2 - 141);
    }
    if (this.shakeA && this.real < this.shakeUntil) {
      const n = Math.floor(this.real * 40);
      sx += ((n * 7) % 3 - 1) * this.shakeA;
      sy += ((n * 13) % 3 - 1) * this.shakeA;
    }
    this.view.drawImage(this.world.c, Math.round(sx), Math.round(sy), sw, sh, 0, 0, WW, WH);
  }
}

// ---------------------------------------------------------------------------------------------
function bestIndex(list: readonly RiteResult[]): number {
  let best = 0;
  list.forEach((r, i) => { if (tierRank(r.tier) > tierRank(list[best].tier)) best = i; });
  return best;
}

/** The path the flame climbs before it settles: blue first, always. */
function tellPath(tier: GachaTierId): GachaTierId[] {
  const r = tierRank(tier);
  const path: GachaTierId[] = ['common'];
  if (r >= 1 && (r === 1 || Math.random() < 0.6)) path.push('uncommon');
  if (r >= 2) path.push('rare');
  if (r >= 3) path.push('mythic');
  return path;
}

function ringPos(i: number, n: number) {
  const a = Math.PI * 0.5 + (i + 0.5) * (Math.PI * 2 / n);
  return { x: Math.round(CIRCLE.x + Math.cos(a) * 112), y: Math.round(CIRCLE.y - 6 + Math.sin(a) * 40) };
}

function idleIndex(ms: readonly number[], now: number): number {
  const total = ms.reduce((a, b) => a + b, 0);
  let t = now % total;
  for (let i = 0; i < ms.length; i++) { if (t < ms[i]) return i; t -= ms[i]; }
  return 0;
}

/** First idle frame of a class or skin, drawn onto a canvas with its feet on `groundY`. For portraits. */
export async function drawAltarPortrait(canvas: HTMLCanvasElement, ref: AltarRef, groundY: number): Promise<void> {
  const entry = altarEntry(ref);
  if (!entry) return;
  const art = await entry.load();
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(art.frames[0], Math.round(canvas.width / 2 - entry.layout.anchor[0]), Math.round(groundY - entry.layout.anchor[1]));
}

/** An idle-animated class or skin on a canvas (a banner's featured figure). Returns a stop function. */
export function animateAltarFigure(canvas: HTMLCanvasElement, ref: AltarRef, groundY: number): () => void {
  const entry = altarEntry(ref);
  let raf = 0;
  let stopped = false;
  if (!entry) return () => {};
  void entry.load().then((art) => {
    if (stopped) return;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    let lastFrame = -1;
    const t0 = performance.now();
    const tick = (now: number) => {
      const i = idleIndex(entry.layout.idleMs, now - t0);
      if (i !== lastFrame) {
        lastFrame = i;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(art.frames[i], Math.round(canvas.width / 2 - entry.layout.anchor[0]), Math.round(groundY - entry.layout.anchor[1]));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
  return () => { stopped = true; cancelAnimationFrame(raf); };
}
