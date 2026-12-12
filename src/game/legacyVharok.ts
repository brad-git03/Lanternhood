import type { Action, Direction } from '../sim/clips';

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_PIXELS = 4 * 1024 * 1024;
export const REFERENCE_FRAME_SIZE = { width: 200, height: 186 };
export const REFERENCE_GROUND = { x: 100, y: 156 };
const ACT_GROUND_Y = 16;
// The source has eight slots per action. The game uses the four diagonal slots.
const directionalSlot: Record<Direction, number> = { sw: 1, nw: 3, ne: 5, se: 7 };
const actionGroup: Record<Action, number> = { idle: 0, walk: 1, attack: 2, death: 4 };

class Binary {
  readonly data: DataView;
  offset = 0;

  constructor(buffer: ArrayBuffer, signature: string, version: readonly number[]) {
    this.data = new DataView(buffer);
    if (buffer.byteLength < 8 || buffer.byteLength > MAX_FILE_BYTES
        || this.u8() !== signature.charCodeAt(0) || this.u8() !== signature.charCodeAt(1)
        || this.u8() !== version[0] || this.u8() !== version[1]) {
      throw new Error('Expected an indexed SPR 2.1 and its matching ACT 2.5.');
    }
  }

  skip(bytes: number): void {
    this.offset += bytes;
    if (this.offset > this.data.byteLength) throw new Error('The sprite file is truncated.');
  }

  u8(): number { return this.data.getUint8(this.offset++); }
  u16(): number { const pos = this.offset; this.skip(2); return this.data.getUint16(pos, true); }
  i32(): number { const pos = this.offset; this.skip(4); return this.data.getInt32(pos, true); }
  f32(): number { const pos = this.offset; this.skip(4); return this.data.getFloat32(pos, true); }

  count(limit: number): number {
    const value = this.i32();
    if (value < 0 || value > limit) throw new Error('The sprite file contains an invalid count.');
    return value;
  }
}

function decodeSprites(buffer: ArrayBuffer): HTMLCanvasElement[] {
  const file = new Binary(buffer, 'SP', [1, 2]);
  const count = file.u16();
  if (count === 0 || count > 512 || file.u16() !== 0) throw new Error('Expected an indexed SPR 2.1.');
  const palette = buffer.byteLength - 1024;
  let totalPixels = 0;
  const sprites: HTMLCanvasElement[] = [];
  for (let index = 0; index < count; index++) {
    const width = file.u16();
    const height = file.u16();
    const length = file.u16();
    const end = file.offset + length;
    totalPixels += width * height;
    if (!width || !height || totalPixels > MAX_PIXELS || end > palette) throw new Error('Invalid SPR image size.');
    const sprite = document.createElement('canvas');
    sprite.width = width;
    sprite.height = height;
    const ctx = sprite.getContext('2d')!;
    const image = ctx.createImageData(width, height);
    let pixel = 0;
    while (file.offset < end) {
      const color = file.u8();
      if (color === 0) {
        if (file.offset === end) throw new Error('Incomplete transparent SPR run.');
        pixel += file.u8();
      } else {
        if (pixel >= width * height) throw new Error('SPR run exceeds the image.');
        const start = palette + color * 4;
        const at = pixel++ * 4;
        image.data[at] = file.data.getUint8(start);
        image.data[at + 1] = file.data.getUint8(start + 1);
        image.data[at + 2] = file.data.getUint8(start + 2);
        image.data[at + 3] = 255;
      }
    }
    if (pixel !== width * height) throw new Error('SPR run length does not match its dimensions.');
    ctx.putImageData(image, 0, 0);
    sprites.push(sprite);
  }
  if (file.offset !== palette) throw new Error('SPR does not end at the indexed palette.');
  return sprites;
}

interface Layer {
  sprite: HTMLCanvasElement;
  x: number;
  y: number;
  mirror: boolean;
  alpha: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

interface Clip { frames: Layer[][]; intervalMs: number }

function decodeActions(buffer: ArrayBuffer, sprites: HTMLCanvasElement[]): Clip[] {
  const file = new Binary(buffer, 'AC', [5, 2]);
  const actionCount = file.u16();
  if (actionCount !== 40) throw new Error('This preview expects the 40-action Baphomet ACT.');
  file.skip(10);
  const actions: Layer[][][] = [];
  for (let action = 0; action < actionCount; action++) {
    const frameCount = file.count(256);
    if (!frameCount) throw new Error('The ACT contains an empty animation.');
    const frames: Layer[][] = [];
    for (let frame = 0; frame < frameCount; frame++) {
      file.skip(32); // Bounds reserved by ACT.
      const layerCount = file.count(16);
      const layers: Layer[] = [];
      for (let layer = 0; layer < layerCount; layer++) {
        const x = file.i32();
        const y = file.i32();
        const spriteIndex = file.i32();
        const mirror = file.i32() === 1;
        const color = file.i32();
        const scaleX = file.f32();
        const scaleY = file.f32();
        const rotation = file.i32();
        const type = file.i32();
        const width = file.i32();
        const height = file.i32();
        if (spriteIndex < 0) continue;
        const sprite = sprites[spriteIndex];
        if (type !== 0 || !sprite || sprite.width !== width || sprite.height !== height
            || !(scaleX > 0 && scaleX <= 8 && scaleY > 0 && scaleY <= 8) || (color & 0xffffff) !== 0xffffff) {
          throw new Error('The ACT layer does not match the supplied indexed SPR.');
        }
        layers.push({ sprite, x, y, mirror, alpha: (color >>> 24) / 255, scaleX, scaleY, rotation });
      }
      frames.push(layers);
      file.skip(4); // Sound cue index. The local preview is silent.
      file.skip(file.count(16) * 16); // Attachment points.
    }
    actions.push(frames);
  }
  file.skip(file.count(256) * 40);
  return actions.map((frames) => {
    const intervalMs = file.f32() * 25;
    if (!(intervalMs >= 10 && intervalMs <= 5000)) throw new Error('Invalid ACT frame duration.');
    return { frames, intervalMs };
  });
}

export class LegacyVharok {
  private constructor(private readonly clips: Clip[]) {}

  static decode(spr: ArrayBuffer, act: ArrayBuffer): LegacyVharok {
    return new LegacyVharok(decodeActions(act, decodeSprites(spr)));
  }

  clip(action: Action, direction: Direction): Clip {
    return this.clips[actionGroup[action] * 8 + directionalSlot[direction]];
  }

  frameAt(action: Action, direction: Direction, elapsedMs: number): number {
    const { frames, intervalMs } = this.clip(action, direction);
    const index = Math.floor(Math.max(0, elapsedMs) / intervalMs);
    return action === 'idle' || action === 'walk' ? index % frames.length : Math.min(index, frames.length - 1);
  }

  draw(ctx: CanvasRenderingContext2D, action: Action, direction: Direction, index: number, x: number, y: number, zoom = 1): void {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(x, y);
    ctx.scale(zoom, zoom);
    for (const layer of this.clip(action, direction).frames[index]) {
      ctx.save();
      ctx.translate(layer.x, layer.y - ACT_GROUND_Y);
      ctx.rotate(layer.rotation * Math.PI / 180);
      ctx.scale(layer.scaleX * (layer.mirror ? -1 : 1), layer.scaleY);
      ctx.globalAlpha *= layer.alpha;
      ctx.drawImage(layer.sprite, -Math.floor(layer.sprite.width / 2), -Math.floor(layer.sprite.height / 2));
      ctx.restore();
    }
    ctx.restore();
  }
}

export async function loadLocalLegacyVharok(): Promise<LegacyVharok> {
  const load = async (ext: 'act' | 'spr') => {
    const response = await fetch('/__tools/vharok-reference/baphomet.' + ext);
    if (!response.ok || response.headers.get('content-type') !== 'application/octet-stream') {
      throw new Error('Choose both local Baphomet files to load the reference.');
    }
    return response.arrayBuffer();
  };
  const [spr, act] = await Promise.all([load('spr'), load('act')]);
  return LegacyVharok.decode(spr, act);
}
