import { brawlerPunchSocket } from '../sim/class/brawler';
import Phaser from 'phaser';
import { archerShotSockets } from '../sim/class/archer';
import { gunnerShotSockets } from '../sim/class/gunner';
import type { Encounter } from '../sim/encounter';
import { project } from '../sim/iso';
import type { UltimateFxCue } from '../sim/ultimateCombat';
import { skillFxScale } from './skillFxScales';
import { WEAPON_ULTIMATE_STRIPS, ULTIMATE_FX_SKILLS, type UltimateStrip } from './ultimateFxManifest';

const COVERAGE_EFFECTS = new Set(['ground-runes', 'field-pulse', 'ground-halo', 'cone-tint', 'acid-stain']);

type Strip = UltimateStrip;

const skills = ULTIMATE_FX_SKILLS;
const urls: Record<string, string> = {
  ...import.meta.glob<string>('../../assets/fx/ultimates/*/*.png', { eager: true, import: 'default', query: '?url' }),
  ...import.meta.glob<string>('../../assets/characters/fencer/modular/skills/*.png', { eager: true, import: 'default', query: '?url' }),
};
const key = (strip: Strip) => `ultimate-fx-${strip.file}`;
/** Resolve a strip file (relative to assets/fx/ultimates/, possibly climbing out) to its glob key. */
function stripUrl(file: string): string | undefined {
  const parts: string[] = [];
  for (const part of `assets/fx/ultimates/${file}`.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return urls[`../../${parts.join('/')}`];
}

export function preloadUltimateFx(scene: Phaser.Scene): void {
  for (const { effects } of [...Object.values(skills), ...Object.values(WEAPON_ULTIMATE_STRIPS)]) {
    for (const strip of Object.values(effects)) {
      const url = stripUrl(strip.file);
      if (!url || scene.textures.exists(key(strip))) continue;
      scene.load.spritesheet(key(strip), url, { frameWidth: strip.frameSize.width, frameHeight: strip.frameSize.height, endFrame: strip.frames * (strip.directionOrder?.length ?? 1) - 1 });
    }
  }
}

interface Playing {
  cue: UltimateFxCue;
  strip: Strip;
  sprites: Phaser.GameObjects.Sprite[];
}

function frameAt(strip: Strip, ms: number, offset = 0, count = strip.frames, loop = false): number {
  const time = strip.durationMs.slice(offset, offset + count);
  const total = time.reduce((sum, n) => sum + n, 0);
  let age = loop ? ms % total : ms;
  for (let i = 0; i < time.length; i++) {
    if (age < time[i]) return offset + i;
    age -= time[i];
  }
  return offset + count - 1;
}

export class UltimateFxView {
  private playing: Playing[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly actorScale: number,
    private readonly weaponOrigin: (id: string) => { x: number; y: number } | null) { }

  play(cue: UltimateFxCue, weaponId?: string | null): void {
    const weaponArt = weaponId ? WEAPON_ULTIMATE_STRIPS[weaponId] : undefined;
    const variant = weaponArt?.skillId === cue.skillId ? weaponArt.effects[cue.effect] : undefined;
    const strip = variant && this.scene.textures.exists(key(variant)) ? variant : skills[cue.skillId]?.effects[cue.effect];
    if (strip && this.scene.textures.exists(key(strip))) this.playing.push({ cue, strip, sprites: [] });
  }

  end(castId: number, time: number, cancelled: boolean): void {
    for (const entry of this.playing) {
      const { cue } = entry;
      if (cue.castId !== castId || cue.effect === 'ally-emblem') continue;
      const pendingField = cue.skillId === 'priest-renovatio' && cue.effect === 'tree-sway';
      if (cancelled && pendingField && cue.t >= time) {
        entry.cue = { ...cue, t: time, untilMs: time };
        continue;
      }
      if (cue.t > time) continue;
      const dashDragon = cue.skillId === 'dragoon-dragon-dash' && cue.effect === 'spectral-dragon';
      if (dashDragon || (cancelled && cue.t < time && (cue.untilMs !== undefined || cue.travelMs))) {
        entry.cue = { ...cue, untilMs: time };
      }
    }
  }

  private resize(entry: Playing, count: number): void {
    while (entry.sprites.length > count) entry.sprites.pop()!.destroy();
    while (entry.sprites.length < count) {
      const { strip } = entry;
      entry.sprites.push(this.scene.add.sprite(0, 0, key(strip))
        .setOrigin(strip.pivot.x / strip.frameSize.width, strip.pivot.y / strip.frameSize.height));
    }
  }

  update(enc: Encounter, belowDepth: number): void {
    const projection = enc.room.projection;
    const scale = 2 * projection.halfW / 64;
    const find = (id?: string) => enc.actors.find((actor) => actor.id === id);
    this.playing = this.playing.filter((entry) => {
      const { cue, strip } = entry;
      const age = enc.timeMs - cue.t;
      if (age < 0) return true;
      const offset = cue.frameOffset ?? 0, count = cue.frames ?? strip.frames;
      const duration = strip.durationMs.slice(offset, offset + count).reduce((sum, n) => sum + n, 0);
      const lifetime = cue.untilMs === undefined ? cue.travelMs ?? duration : cue.untilMs - cue.t;
      const follower = cue.follow ? find(cue.follow) : undefined;
      const direction = cue.facing ?? follower?.facing ?? 'se';
      const row = Math.max(0, strip.directionOrder?.indexOf(direction) ?? 0);
      const target = find(cue.target);
      const source = find(cue.source);
      const devotion = cue.skillId === 'crusader-devotion' && (cue.effect === 'gold-chain' || cue.effect === 'holy-sigil');
      const linked = !devotion || enc.ultimates?.some((cast) => cast.id === cue.castId && cue.target && cast.links.has(cue.target));
      const symphonyAura = cue.skillId === 'bard-grand-symphony' && (cue.effect === 'ally-emblem' || cue.effect === 'prismatic-waves');
      const activeSymphony = !symphonyAura || !!(follower && follower.hp > 0 && follower.state !== 'leaving'
        && follower.grandSymphony?.castId === cue.castId && !enc.winner);
      if (age >= lifetime || !linked || !activeSymphony || (cue.follow && (!follower || follower.state === 'gone'))) {
        this.resize(entry, 0);
        return false;
      }

      const anchor = follower?.pos ?? cue.at;
      const position = project(projection, anchor);
      position.y += (cue.offsetY ?? 0) * scale;
      const destination = cue.to && project(projection, cue.travelMs && target ? target.pos : cue.to);
      let rotation = cue.rotation ?? 0;
      const forwardFist = cue.skillId === 'brawler-final-fist' && strip.anchor === 'brawler-launch-fist';
      if (strip.anchor === 'brawler-fist') {
        const liveSocket = this.weaponOrigin(cue.source);
        const socket = brawlerPunchSocket(direction, 2);
        Object.assign(position, liveSocket ?? {
          x: position.x + (socket.x - 24) * this.actorScale,
          y: position.y + (socket.y - 45) * this.actorScale,
        });
      }
      let punchScale = 1;
      if (forwardFist) {
        const socket = brawlerPunchSocket(direction, 3);
        position.x += (socket.x - 24) * this.actorScale;
        position.y += (socket.y - 45) * this.actorScale;
        if (destination) {
          const x = destination.x - position.x, y = destination.y - 17 * this.actorScale - position.y;
          const [sx, sy] = { se: [1, 1], sw: [-1, 1], nw: [-1, -1], ne: [1, -1] }[direction];
          if (Math.hypot(x, y) > 1) rotation = Math.atan2(y, x) - Math.atan2(sy * .5, sx);
          punchScale = Math.max(.55, Math.min(1.55, Math.hypot(x, y) / (67 * Math.hypot(1, .5) * scale)));
        }
      }
      const aimedArrow = cue.skillId === 'archer-sharpshoot' && cue.effect === 'aimed-arrow';
      if (cue.skillId === 'archer-sharpshoot' && (aimedArrow || strip.anchor === 'bow-socket')) {
        Object.assign(position, archerShotSockets({ position: cue.at, facing: direction }, projection, this.actorScale).muzzle);
        if (aimedArrow && destination) {
          destination.y -= 23 * scale;
          const axis = { se: [1, 1], sw: [-1, 1], nw: [-1, -1], ne: [1, -1] }[direction];
          rotation = Math.atan2(destination.y - position.y, destination.x - position.x)
            - Math.atan2(axis[1] * .5, axis[0]);
        }
      }
      if (cue.travelMs && destination) {
        if (cue.fromSocket && this.weaponOrigin(cue.source)) Object.assign(position, this.weaponOrigin(cue.source));
        const fraction = Math.min(1, age / cue.travelMs);
        position.x += (destination.x - position.x) * fraction;
        position.y += (destination.y - position.y + (cue.offsetY ?? 0) * scale) * fraction - 4 * fraction * (1 - fraction) * (cue.arcPx ?? 0) * scale;
      }

      const muzzle = source && cue.skillId === 'gunner-lead-hail' && ['muzzle-socket', 'ejector-socket', 'cone-ray-segment'].includes(strip.anchor)
        ? gunnerShotSockets({ position: source.pos, facing: source.facing, clip: 'attack', weaponId: source.equippedWeaponId }, projection, this.actorScale)
        : undefined;
      if (muzzle) {
        const socket = strip.anchor === 'ejector-socket' ? muzzle.lock : this.weaponOrigin(cue.source) ?? muzzle.muzzle;
        position.x = socket.x;
        position.y = socket.y;
        rotation = muzzle.angle;
      }

      const artScale = COVERAGE_EFFECTS.has(cue.effect) ? scale : scale * skillFxScale(cue.skillId);
      const paint = (sprite: Phaser.GameObjects.Sprite, x: number, y: number, phase = 0, angle = rotation, stretch = 1) => {
        const frame = row * strip.frames + frameAt(strip, age + phase, offset, count, strip.playback === 'loop');
        const widthScale = cue.mode === 'link' || cue.effect === 'tracer' ? scale : artScale;
        sprite.setFrame(frame).setPosition(Math.round(x), Math.round(y))
          .setRotation(strip.directionOrder && !aimedArrow && !forwardFist ? 0 : angle)
          .setScale(widthScale * stretch * punchScale, artScale * punchScale)
          .setDepth(strip.layer === 'below' ? belowDepth : strip.layer === 'groundY' ? y : 50000);
        if (cue.effect === 'foot-smoke' && source) sprite.setTint(source.hp / source.stats.maxHp <= .21 ? 0x9a9ba3 : 0xffffff);
        if (cue.effect === 'steel-shuriken' && cue.travelMs && destination) {
          const p = Math.min(1, age / cue.travelMs);
          sprite.setScale(artScale * (cue.untilMs ? 1 : .4 + .6 * p));
          if (cue.offsetY && source && cue.to && Math.hypot(cue.to.gx - source.pos.gx, cue.to.gy - source.pos.gy) < .3) sprite.setAlpha(1 - p);
        }
      };
      if (cue.mode === 'link' && source && target) {
        const a = project(projection, source.pos), b = project(projection, target.pos);
        const dx = b.x - a.x, dy = b.y - a.y;
        const segments = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (29 * scale)));
        this.resize(entry, segments);
        for (let i = 0; i < segments; i++) {
          const q = (i + .5) / segments;
          paint(entry.sprites[i], a.x + dx * q, a.y + dy * q + (cue.offsetY ?? 0) * scale, i * 35, Math.atan2(dy, dx), Math.hypot(dx, dy) / segments / (29 * scale));
        }
      } else if (cue.mode === 'orbit') {
        this.resize(entry, 4);
        for (let i = 0; i < 4; i++) {
          const phase = i * 200, a = (age + phase) / 800 * Math.PI * 2;
          const isBlade = ['copper-sword', 'orbit-fade'].includes(cue.effect);
          const point = isBlade ? project(projection, { gx: anchor.gx + 1.25 * Math.cos(a), gy: anchor.gy + 1.25 * Math.sin(a) }) : position;
          paint(entry.sprites[i], point.x, point.y, strip.playback === 'loop' ? phase : 0);
        }
      } else {
        this.resize(entry, 1);
        let stretch = 1;
        if (cue.mode === 'aim' && destination) {
          const start = project(projection, anchor);
          const angle = Math.atan2(destination.y - start.y, destination.x - start.x);
          if (cue.effect === 'cone-tint') rotation = angle - Math.atan2(projection.halfH, projection.halfW);
          else if (cue.effect === 'tracer') {
            rotation = Math.atan2(destination.y - position.y, destination.x - position.x);
            stretch = Math.max(.1, Math.hypot(destination.x - position.x, destination.y - position.y) / (53 * scale));
          } else if (!muzzle) rotation = angle;
        }
        paint(entry.sprites[0], position.x, position.y, 0, rotation, stretch);
      }
      return true;
    });
  }

  clear(): void {
    for (const entry of this.playing) this.resize(entry, 0);
    this.playing = [];
  }
}
