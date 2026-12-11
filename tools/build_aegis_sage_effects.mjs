import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const library = resolve(process.argv[2] ?? '../PIXELFX');
const load = (path) => import(pathToFileURL(resolve(library, path)).href);
const { createFx, createFrame, composite, hex, TAU } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const out = fileURLToPath(new URL('../assets/characters/aegis-sage/modular/effects/', import.meta.url));
mkdirSync(out, { recursive: true });
copyFileSync(resolve(library, 'LICENSE'), resolve(out, 'PIXELFX-LICENSE.txt'));

const [shade, bronze, gold, pearl, white] =
  ['#5e5837', '#bc9552', '#f2d990', '#ffefbf', '#f1faff'].map(hex);
const manifest = { character: 'aegis-sage', source: 'PIXELFX', effects: {} };
const limit = (v) => Math.min(1, Math.max(0, v));

function outline(p, points, tone, alpha = 1) {
  points.forEach(([x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    p.line(x, y, nx, ny, tone, alpha);
  });
}

function shieldShape(rx, ry) {
  return [[0,-ry], [rx,-ry*0.66], [rx*0.87,ry*0.35], [0,ry],
    [-rx*0.87,ry*0.35], [-rx,-ry*0.66]];
}

function ring(p, rx, ry, tone, alpha = 1, offset = 0) {
  for (let i = 0; i < 44; i++) {
    const a = i * TAU / 44;
    p.dot(Math.cos(a) * rx + offset, Math.sin(a) * ry, tone, alpha);
  }
}

function dart(power) {
  return (p, t) => {
    const pulse = 0.76 + Math.cos(t * TAU / 4) * 0.2;
    p.line(-14 * power, 0, 6, 0, bronze, pulse * 0.75);
    outline(p, [[-7*power,0],[-2,-power],[4,-power],[8,0],[4,power],[-2,power]], gold);
    p.line(-6, 0, 7, 0, white);
    if (power > 1) outline(p, [[-6,-4],[-3,-6],[2,-4],[-1,0],[2,4],[-3,6],[-6,4]], pearl, pulse);
    p.dot(-10 * power, -2 + t % 3, pearl, pulse);
  };
}

function fracture(strength) {
  return (p, i) => {
    const k = limit(i / (strength > 1 ? 7 : 4));
    const bright = (1 - k) ** 1.4;
    const total = strength > 1 ? 8 : 5;
    for (let j = 0; j < total; j++) {
      const a = j * TAU / total + 0.21;
      const r = (6 + 13 * k) * strength;
      const x = r * Math.cos(a);
      const y = r * Math.sin(a) * 0.67;
      p.line(x, y, x + 5 * bright * Math.cos(a), y + 3 * bright * Math.sin(a), gold, bright);
      p.dot(x, y, white, bright);
    }
    p.line(-10 * strength * bright, 1, 10 * strength * bright, -1, pearl, bright);
    p.line(0, -9 * strength * bright, 0, 9 * strength * bright, white, bright);
  };
}

function channel(p, i) {
  const a = i * TAU / 8;
  ring(p, 8 + Math.sin(a), 7, bronze, 0.72);
  outline(p, shieldShape(4, 5), i < 4 ? gold : pearl);
  p.dot(0, -1, white);
  for (let n = 0; n < 3; n++) {
    const spin = a + n * TAU / 3;
    p.dot(9 * Math.cos(spin), 8 * Math.sin(spin), white);
  }
}

function releaseFlash(p, i) {
  const fade = limit(1 - i / 5);
  outline(p, shieldShape(5 + 1.7*i, 6 + 1.7*i), gold, fade);
  p.line(-11 * fade, 0, 11 * fade, 0, pearl, fade);
  p.line(0, -8 * fade, 0, 8 * fade, white, fade);
}

function wardRing(p, i) {
  const breath = Math.cos(i * TAU / 6);
  ring(p, 4 + breath * 1.5, 8, gold);
  ring(p, 2 + breath * 0.5, 6, pearl, 0.9, -3);
  p.line(-11, 0, -6, 0, bronze, 0.75);
  p.dot(1, 0, white);
}

function wardShield(p, i) {
  const k = 1 - (1 - limit(i / 6)) ** 2;
  const rx = 4 + 13*k;
  const ry = 6 + 15*k;
  const points = shieldShape(rx, ry);
  // The dark translucent field makes the shield visible without obscuring the ally.
  for (let y = -Math.round(ry); y <= ry; y++) {
    const v = y / ry;
    const x = rx * (v < -0.66 ? (v + 1) / 0.34 : v > 0.35 ? 0.87 * (1-v) / 0.65 : 1 - (v+0.66)*0.13);
    p.line(-x, y, x, y, shade, 0.22);
  }
  outline(p, points, bronze);
  outline(p, shieldShape(rx-2, ry-2), i < 4 ? white : gold, 0.95);
  outline(p, shieldShape(2 + 3*k, 4 + 4*k), pearl, 0.75);
  if (i < 7) ring(p, rx * 1.32, ry * 0.62, gold, (1 - i / 7) * 0.7);
}

function exportEffect(id, draw, size, origin, frameMs, frames, playback, attachTo, aim = false) {
  const [width, height] = size;
  const columns = Math.min(8, frames);
  const atlasWidth = width * columns;
  const atlasHeight = height * Math.ceil(frames / columns);
  const atlas = new Uint8Array(atlasWidth * atlasHeight * 4);
  const fx = createFx({
    meta: { duration: frames * frameMs / 1000, loop: playback === 'loop' },
    draw: (painter, time) => draw(painter, Math.round(time * 1000 / frameMs)),
  }, { x: origin[0], y: origin[1] });
  for (let i = 0; i < frames; i++) {
    if (i > 0) fx.update(frameMs / 1000);
    const frame = createFrame(width, height);
    if (playback !== 'once' || i < frames - 1) fx.draw(frame);
    const rgba = composite(frame, new Uint8ClampedArray(width * height * 4));
    for (let y = 0; y < height; y++) {
      const at = ((Math.floor(i / columns) * height + y) * atlasWidth + i % columns * width) * 4;
      atlas.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), at);
    }
  }
  const file = id + '.png';
  writeFileSync(resolve(out, file), encodePNG(atlasWidth, atlasHeight, atlas));
  manifest.effects[id] = { file, frameSize: { width, height }, frames, columns, playback, attachTo,
    origin: { x: origin[0], y: origin[1] }, durationMs: Array(frames).fill(frameMs),
    ...(aim ? { facing: 'right', rotateToVelocity: true } : {}),
  };
}

exportEffect('gold-dart', dart(1), [36,16], [24,8], 44, 4, 'loop', 'projectile', true);
exportEffect('gold-dart-impact', fracture(1), [48,38], [24,19], 44, 6, 'once', 'enemy-chest');
exportEffect('cast-channel-seal', channel, [28,26], [14,13], 50, 8, 'loop', 'channel-seal');
exportEffect('cast-release-flash', releaseFlash, [40,36], [20,18], 34, 6, 'once', 'right-palm');
exportEffect('ward-ring', wardRing, [32,24], [19,12], 55, 6, 'loop', 'projectile', true);
exportEffect('ward-shield', wardShield, [58,54], [29,27], 48, 8, 'hold-last', 'ally-chest');
exportEffect('burst-bolt', dart(1.65), [52,22], [35,11], 40, 4, 'loop', 'projectile', true);
exportEffect('burst-fracture', fracture(1.6), [80,55], [40,27], 42, 9, 'once', 'enemy-chest');
writeFileSync(resolve(out, 'effects.json'), JSON.stringify(manifest, null, 2) + '\n');
