import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const library = resolve(process.argv[2] ?? '../PIXELFX');
const load = (path) => import(pathToFileURL(resolve(library, path)).href);
const { createFx, createFrame, clearFrame, composite, hex, ease, TAU } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const thrust = await load('src/fx/melee/thrust.js');
const hitSpark = await load('src/fx/impacts/hit-spark.js');
const landing = await load('src/fx/impacts/heavy-landing.js');

const out = fileURLToPath(new URL('../assets/characters/dragoon/modular/skills/', import.meta.url));
mkdirSync(out, { recursive: true });
copyFileSync(resolve(library, 'LICENSE'), resolve(out, 'PIXELFX-LICENSE.txt'));

const steel = ['#172440', '#25385c', '#2c54a0', '#4984ce', '#96caef', '#cfedff', '#f7fcff'];
const sparks = ['#ecfbff', '#9edcff', '#5f93ef', '#314db4'];
const [, , cobalt, blue, cyan, pale, white] = steel.map(hex);
const dust = hex('#817f8f');
const gold = hex('#ffe4a0');
const warm = hex('#fff7d7');
const axis = Math.atan(0.5);
const directions = { se: axis, sw: Math.PI - axis, nw: -Math.PI + axis, ne: -axis };
const opacity = (x) => Math.max(0, Math.min(1, x));

function diamond(p, x, y, rx, ry, color, brightness = 1) {
  for (let dy = -ry; dy <= ry; dy++) {
    const half = rx * (1 - Math.abs(dy) / ry);
    p.line(x - half, y + dy, x + half, y + dy, color, brightness);
  }
}

function takeoff(p, t, options) {
  const side = Math.cos(options.startAngle) < 0 ? -1 : 1;
  const k = t / 320;
  const height = 49 * ease.outCubic(k);
  const fade = opacity(Math.min(k * 9, (1 - k) * 2.6));
  for (const [i, offset] of [-15, -9, -5, 6, 12, 16].entries()) {
    const y = -height + (i % 3) * 6;
    const x = offset * (1 - k * 0.65) + side * height * 0.19;
    p.line(x, y, x - side * (5 + i % 3), y + 13 + i % 4 * 5, cobalt, fade * 0.9);
    p.line(x, y - 1, x - side * 3, y + 11, i % 2 ? pale : cyan, fade);
    p.dot(x - side * 8, y + 23, blue, fade * 0.8);
  }
  const rim = Math.min(1, t / 60);
  for (const side of [-1, 1]) {
    p.line(side * (5 + rim * 12), 0, side * (11 + rim * 15), 3, blue, fade * (1 - k));
    p.line(side * (8 + rim * 12), 1, side * (12 + rim * 15), 3, pale, fade * (1 - k));
  }
}

function dive(p, t) {
  const k = t / 320;
  const length = (23 + 30 * ease.outCubic(k)) * Math.min(1, (1 - k) * 8);
  const power = opacity(Math.min(0.6 + 4 * k, (1 - k) * 5));
  // Local +x is the motion vector. The point stays on the spear-tip socket.
  for (let d = 0; d < length; d += 0.7) {
    const u = d / length;
    const width = (2.5 + 7 * u) * Math.sin(Math.PI * (u * 0.7 + 0.11));
    for (let dy = -width; dy <= width; dy++) {
      const edge = Math.abs(dy) / width;
      const color = edge > 0.72 ? cobalt : edge > 0.4 ? blue : u < 0.32 ? white : pale;
      p.dot(-d, dy, color, power * (1 - u * 0.85));
    }
  }
  for (const [i, dy] of [-8, 7, -13, 12].entries()) {
    const tail = length * (0.7 + i * 0.07);
    p.line(-tail, dy, -tail + 11 + i * 3, dy * 0.45, i % 2 ? cyan : blue, power * 0.72);
    p.dot(-tail - 4, dy + (i % 2 ? 1 : -1), pale, power * 0.66);
  }
  p.glow(-7, 0, 10, cyan, power * 0.24);
}

function shockwave(p, t) {
  const k = t / 520;
  const r = 9 + 49 * ease.outCubic(k);
  for (let a = 0; a < TAU; a += 0.022) {
    const x = r * Math.cos(a);
    const y = r * Math.sin(a) * 0.5;
    const fade = (1 - k) ** 1.15;
    const front = Math.sin(a) > 0;
    const gap = Math.sin(a * 11 + k * 4);
    if (gap > -0.7 - (1 - k) * 0.3) {
      p.dot(x, y, front && k < 0.3 ? white : cyan, fade);
      p.line(x * 0.88, y * 0.88, x * 0.97, y * 0.97, front ? blue : cobalt, fade);
      if (k < 0.34) p.dot(x * 0.94, y * 0.94, pale, fade * 0.92);
      if (gap > 0.22) p.dot(x * 0.72, y * 0.72, cobalt, fade * 0.8);
    }
    if (gap > 0.75) p.dot(x * 1.08, y * 1.08, dust, fade * 0.6);
  }
  if (k < 0.23) {
    diamond(p, 0, -1, 18 * (1 - k * 4), 5, pale, 1 - k * 4);
    diamond(p, 0, -2, 9 * (1 - k * 4), 3, white, 1 - k * 4);
  }
}

function sweep(near) {
  return (p, t, options) => {
    const phase = ease.outCubic(opacity((t + 24) / 258));
    const head = TAU * phase;
    const fade = (1 - opacity((t - 160) / 400)) ** 1.4;
    const initialAngle = options.startAngle;
    for (let turn = 0; turn <= head; turn += 0.024) {
      const a = initialAngle + turn;
      const sin = Math.sin(a);
      if ((sin >= 0) !== near) continue;
      const age = (head - turn) / TAU;
      const brightness = fade * (near ? 1 : 0.76) * (1 - age * 0.7);
      const width = Math.max(1, 15 * (1 - age * 0.84) * Math.min(1, (head - turn) * 8) * fade);
      for (let band = 0; band <= width; band++) {
        const r = 43 - band;
        const color = band === 0 && age < 0.25 ? pale : band < 3 ? cyan : band < 7 ? blue : cobalt;
        p.dot(r * Math.cos(a), r * sin * 0.5 - 3, color, brightness);
      }
      if (Math.floor(turn * 1000) % 101 < 20) {
        const r = 44 + 9 * age;
        p.line(r * Math.cos(a), r * sin * 0.5 - 4, (r - 3) * Math.cos(a), (r - 3) * sin * 0.5 - 2, age < 0.2 ? cyan : blue, brightness);
      }
    }
  };
}

function tailwind(p, t) {
  // Four ribbons renew at different phases. Each has zero visibility on wrap.
  for (const [i, height] of [0, 5, -6, 8].entries()) {
    const phase = (t / 500 + i * 0.25) % 1;
    const fade = Math.sin(Math.PI * phase) * (i % 2 ? 0.52 : 0.94);
    const start = 5 + 30 * phase;
    const length = 6 + 16 * Math.sin(Math.PI * phase);
    for (let d = 0; d < length; d++) {
      const y = height + Math.sin(d * 0.25 + phase * TAU + i) * (1 + i / 2);
      const brightness = fade * (1 - d / (length * 1.28));
      p.dot(-start - d, y, i % 2 ? cyan : pale, brightness);
      p.dot(-start - d, y + 1, blue, brightness);
      if (d < length * 0.58) p.dot(-start - d, y - 1, cyan, brightness * 0.8);
    }
    p.dot(-start - length - 3, height - 2, cyan, fade * 0.64);
  }
}

function glint(p, t) {
  const k = t / 300;
  const flash = (1 - k) ** 2;
  const arm = Math.max(1, 15 * flash);
  diamond(p, 0, 0, 2.2 * flash, 2.4 * flash, warm, flash);
  for (const [dx, dy, scale] of [[1, 0, 1.05], [-1, 0, 0.75], [0, 1, 0.53], [0, -1, 0.82]]) {
    p.line(0, 0, dx * arm * scale, dy * arm * scale, gold, flash);
    p.line(0, 0, dx * arm * scale * 0.45, dy * arm * scale * 0.45, white, flash);
  }
  p.glow(0, 0, 7, gold, flash * 0.34);
  for (const sign of [-1, 1]) {
    p.dot(sign * (4 + 13 * k), -sign * (4 + 7 * k), warm, Math.sin(k * Math.PI) * (1 - k));
  }
}

const custom = (draw, duration, loop = false) => ({ meta: { duration: duration / 1000, loop }, draw: (p, t, o) => draw(p, t * 1000, o) });
const manifest = {
  schemaVersion: 1,
  character: 'dragoon',
  source: 'PIXELFX',
  tileSize: { width: 64, height: 32 },
  rowOrder: Object.keys(directions),
  frameIndex: "directionIndex * rowsPerDirection * columns + localFrame (for non-directional sheets, directionIndex is 0)",
  effects: {},
  cues: {
    'basic-thrust': { thrust: 'attack contact', reachTiles: 1.8 },
    'skyward-leap': { takeoff: 'launch', descent: 'start of descent, follow the airborne spear tip', dust: 'landing contact', shockwave: 'landing contact' },
    'piercing-skewer': { streak: 'thrust contact', sparks: 'one instance at each line contact', lineReachTiles: 2.5 },
    'dragonrend-sweep': { arc: 'start the spin, complete ring on contact', layers: ['behind actor', 'in front of actor'], arcContactMs: 234 },
    'tailwind-stride': { ribbons: 'start when a movement skill triggers the buff; stop after 2000 ms', activeMs: 2000 },
    'impale': { glint: 'on a qualifying critical hit', minimumReachTiles: 1.5, maximumReachTiles: 1.8 },
  },
};

function exportEffect(id, {
  effect, source, size, pivot, socket, frameMs, frameCount, directional = false, loop = false, layer = 'front',
  rotate = true, options = {}, localOffset = [0, 0], aim,
}) {
  const [width, height] = size;
  const facings = directional ? Object.entries(directions) : [['all', 0]];
  const columns = Math.min(8, frameCount);
  const rowsPerDirection = Math.ceil(frameCount / columns);
  const atlasWidth = width * columns;
  const atlasHeight = height * rowsPerDirection * facings.length;
  const atlas = new Uint8Array(atlasWidth * atlasHeight * 4);
  const frame = createFrame(width, height);
  for (const [row, [, angle]] of facings.entries()) {
    const appliedAngle = aim ? aim(angle) : rotate ? angle : 0;
    const [dx, dy] = localOffset;
    const x = pivot[0] + dx * Math.cos(appliedAngle) - dy * Math.sin(appliedAngle);
    const y = pivot[1] + dx * Math.sin(appliedAngle) + dy * Math.cos(appliedAngle);
    const instance = createFx(effect, { ...options, x, y, angle: appliedAngle, startAngle: angle });
    for (let index = 0; index < frameCount; index++) {
      if (index > 0) instance.update(frameMs / 1000);
      clearFrame(frame);
      if (loop || index < frameCount - 1) instance.draw(frame);
      const rgba = composite(frame, new Uint8ClampedArray(width * height * 4));
      if (!loop && index >= frameCount - 5) {
        const fade = (frameCount - 1 - index) / 4;
        for (let a = 3; a < rgba.length; a += 4) rgba[a] *= fade;
      }
      const tileRow = row * rowsPerDirection + Math.floor(index / columns);
      const tileCol = index % columns;
      for (let scan = 0; scan < height; scan++) {
        atlas.set(rgba.subarray(scan * width * 4, (scan + 1) * width * 4),
          ((tileRow * height + scan) * atlasWidth + tileCol * width) * 4);
      }
    }
  }
  const file = id + '.png';
  writeFileSync(resolve(out, file), encodePNG(atlasWidth, atlasHeight, atlas));
  manifest.effects[id] = {
    source, file, frameSize: { width, height }, frames: frameCount, columns, rowsPerDirection,
    rowOrder: facings.map(([name]) => name), durationMs: Array(frameCount).fill(frameMs),
    playback: loop ? 'loop' : 'once', origin: { x: pivot[0], y: pivot[1] }, attachTo: socket, layer,
  };
}

const attack = {
  effect: thrust, source: 'PIXELFX / melee/thrust', size: [270, 168], pivot: [135, 84],
  socket: 'forward-grip', frameMs: 35, frameCount: 18, directional: true, localOffset: [-9, 20],
};
exportEffect('basic-thrust', { ...attack, options: { reach: 53, palette: steel, sparks, seed: 7, light: 0.41 } });
exportEffect('piercing-skewer', { ...attack, size: [304, 186], pivot: [152, 93], options: { reach: 81, palette: steel, sparks, seed: 17, light: 0.62 } });
exportEffect('piercing-hit-spark', {
  effect: hitSpark, source: 'PIXELFX / impacts/hit-spark', size: [178, 140], pivot: [89, 70],
  socket: 'target-hit-point', frameMs: 32, frameCount: 16, directional: true,
  options: { palette: steel, height: 0, aim: 0.05, light: 0.4 },
});
exportEffect('skyward-takeoff', {
  effect: custom(takeoff, 320), source: 'PIXELFX painter / custom takeoff streaks', size: [86, 106], pivot: [43, 74],
  socket: 'launch-ground', frameMs: 32, frameCount: 11, directional: true, rotate: false, layer: 'behind',
});
exportEffect('skyward-descent', {
  effect: custom(dive, 320), source: 'PIXELFX painter / custom comet', size: [132, 116], pivot: [66, 58],
  socket: 'airborne-spear-tip', frameMs: 32, frameCount: 11, directional: true,
  aim: (facing) => {
    const pitch = facing > 0 ? Math.PI / 3 : Math.PI * 0.41;
    return Math.cos(facing) > 0 ? pitch : Math.PI - pitch;
  },
});
exportEffect('skyward-landing-dust', {
  effect: landing, source: 'PIXELFX / impacts/heavy-landing', size: [224, 124], pivot: [112, 78],
  socket: 'landing-ground', frameMs: 50, frameCount: 33, options: { palette: steel, light: 0.3, stone: '#666479' },
});
exportEffect('skyward-landing-ring', {
  effect: custom(shockwave, 520), source: 'PIXELFX painter / custom 2:1 shockwave', size: [128, 72], pivot: [64, 36],
  socket: 'landing-ground', frameMs: 40, frameCount: 14,
});
for (const [side, near] of [['back', false], ['front', true]]) {
  exportEffect('dragonrend-sweep-' + side, {
    effect: custom(sweep(near), 560), source: 'PIXELFX painter / custom 2:1 blade sweep', size: [118, 72], pivot: [59, 37],
    socket: 'actor-ground', frameMs: 26, frameCount: 23, directional: true, rotate: false, layer: near ? 'front' : 'behind',
  });
}
exportEffect('tailwind-stride', {
  effect: custom(tailwind, 500, true), source: 'PIXELFX painter / custom looping wind ribbons', size: [118, 70], pivot: [59, 35],
  socket: 'actor-ground', frameMs: 25, frameCount: 20, directional: true, loop: true, layer: 'behind',
});
exportEffect('impale-glint', {
  effect: custom(glint, 300), source: 'PIXELFX painter / custom white-gold glint', size: [40, 34], pivot: [20, 17],
  socket: 'spear-tip', frameMs: 30, frameCount: 11,
});
writeFileSync(resolve(out, 'effects.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Exported', Object.keys(manifest.effects).length, 'Dragoon effect sheets');
