// Export the Ultimate effects with PIXELFX's pixel painter and PNG encoder.
// Usage: node tools/build_ultimate_effects.mjs [path-to-PIXELFX]
import { authorFinalFist } from './final_fist_art.mjs';
import { authorSharpshoot } from './sharpshoot_art.mjs';
import { authorRenovatio } from './renovatio_art.mjs';
import { authorThunderstorm } from './thunderstorm_art.mjs';
import { authorSonicSlash } from './sonic_slash_art.mjs';
import { authorPowerSwing } from './power_swing_art.mjs';
import { authorDragonDash } from './dragon_dash_art.mjs';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const library = resolve(process.argv[2] ?? resolve(root, '../PIXELFX'));
const load = (file) => import(pathToFileURL(resolve(library, file)).href);
const { composite, createFrame, createFx, hex, painterFor, Rng, rand, lerp } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const hitSpark = await load('src/fx/impacts/hit-spark.js');
const out = resolve(root, 'assets/fx/ultimates');

const TAU = Math.PI * 2;
const clamp = (x) => Math.max(0, Math.min(1, x));
const ramp = (values) => values.map(hex);
const tealHex = ['#152d41', '#245768', '#42a7b5', '#82ecee', '#d4ffff'];
const amberHex = ['#442635', '#874039', '#cd6f43', '#f5b45f', '#fff0b6'];
const goldHex = ['#382b40', '#81734d', '#c99955', '#f4cb78', '#fff4cb'];
const iceHex = ['#292b54', '#41477d', '#647cc3', '#9ddfff', '#effaff'];
const greenHex = ['#182f31', '#2c6044', '#58a75c', '#99e37b', '#e8ffbc'];
const redHex = ['#351b2e', '#642943', '#a44253', '#e97268', '#ffd0a0'];
const steelHex = ['#172239', '#354860', '#678096', '#aac4d7', '#f1f9ff'];
const [teal, amber, gold, ice, green, red, steel] = [tealHex, amberHex, goldHex, iceHex, greenHex, redHex, steelHex].map(ramp);
const white = hex('#fffafa');

const swordBytes = execFileSync(process.env.PIXELFX_PYTHON || 'python', ['-B', '-c',
  'import sys; from PIL import Image; im = Image.open(sys.argv[1]).convert("RGBA"); assert im.size == (24, 16); sys.stdout.buffer.write(im.tobytes())',
  resolve(root, 'assets/characters/lantern-warden/modular/copper-short-sword.png')]);

function glint(p, x, y, size, color, alpha = 1) {
  if (size < 0.5 || alpha <= 0) return;
  p.poly([[x, y - size], [x + size * 0.24, y - 1], [x + size * 0.7, y],
    [x + size * 0.24, y + 1], [x, y + size], [x - size * 0.24, y + 1],
    [x - size * 0.7, y], [x - size * 0.24, y - 1]], color, alpha);
  p.dot(x, y, white, alpha);
}

function ellipseRim(p, rx, ry, color, alpha = 1, cx = 0, cy = 0, start = 0, span = TAU) {
  const steps = Math.max(8, Math.ceil(span * Math.max(rx, ry) / 4));
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const a = start + (i / steps) * span;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
  p.polyline(points, color, alpha);
}

function translucentPoly(p, points, color, alpha) {
  const x = points.map((point) => point[0]), y = points.map((point) => point[1]);
  p.each(Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y), (lx, ly, sx, sy) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      if ((y[i] > ly) !== (y[j] > ly) && lx < (x[j] - x[i]) * (ly - y[i]) / (y[j] - y[i]) + x[i]) {
        inside = !inside;
      }
    }
    if (inside) p.blendPx(sx, sy, color, alpha);
  });
}

function spray(p, u, palette, { count = 18, radius = 25, rise = 13, seed = 8, x = 0, y = 0 } = {}) {
  const rng = new Rng(seed);
  for (let i = 0; i < count; i++) {
    const angle = rng.range(0, TAU);
    const reach = rng.range(radius * 0.35, radius);
    const lift = rng.range(rise * 0.35, rise);
    const delay = rng.range(0, 0.23);
    const age = (u - delay) / (1 - delay);
    if (age < 0 || age >= 1) continue;
    const distance = 2 + reach * (1 - (1 - age) ** 2);
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance * 0.38 - lift * Math.sin(Math.PI * age);
    const alpha = (1 - age) ** 0.9;
    const length = (1 - age) * 4;
    p.line(x + dx, y + dy, x + dx - Math.cos(angle) * length, y + dy + 2, palette[i % 2 + 2], alpha);
    if (i % 4 === 0) p.dot(x + dx, y + dy - 1, palette[4], alpha);
  }
}

function rising(p, phase, palette, { count = 10, radius = 20, height = 34, seed = 3, floor = 0 } = {}) {
  const rng = new Rng(seed);
  for (let i = 0; i < count; i++) {
    const age = (phase + rng.range(0, 1)) % 1;
    const x = rng.range(-radius, radius) + Math.sin(age * TAU + i) * 3;
    const y = floor - rng.range(height * 0.55, height) * age;
    const alpha = Math.sin(age * Math.PI);
    p.dot(x, y, palette[2 + i % 3], alpha);
    if (i % 4 === 0) glint(p, x, y, 2 + 2 * alpha, palette[3], alpha);
  }
}

function crescent(p, frame, palette, { radius = 22, angle = -0.9, strength = 1, frames = 3 } = {}) {
  const stage = frame / (frames - 1);
  const opacity = [0.56, 1, 0.52, 0.23][frame] ?? 0.23;
  const a = angle - 0.95 + stage * 0.56;
  const span = 1.48 + 1.18 * Math.sin((0.24 + stage * 0.69) * Math.PI);
  const band = (q) => 1 + (5.2 + strength * 2) * Math.sin(q * Math.PI) ** 0.9;
  p.arc(-4, 4, radius + 3, (q) => band(q) + 3, a - 0.17, a + span, palette[1], opacity * 0.52);
  p.arc(-4, 4, radius, band, a, a + span, (u, v) => {
    if (v > 0.80 && frame === 1) return palette[4];
    return v > 0.52 ? palette[3] : v > 0.26 ? palette[2] : palette[1];
  }, opacity);
  p.arc(-4, 4, radius - 6, 1, a + 0.15, a + span - 0.32, palette[2], opacity * 0.65);
  if (frame === 1) {
    glint(p, 12, -11, 8 * strength, palette[4]);
    p.glow(11, -10, 17, palette[3], 0.18);
  }
  spray(p, stage, palette, { count: 12, radius: 17, rise: 12, seed: 28, x: 6, y: 0 });
}

function flask(p, frame) {
  const angle = -0.75 + frame * Math.PI / 2;
  p.place(p.tx, p.ty, false, angle);
  p.poly([[-3,-8],[3,-8],[3,-3],[7,1],[6,7],[3,10],[-3,10],[-7,7],[-7,1],[-3,-3]], green[0]);
  p.poly([[-2,-7],[2,-7],[2,-2],[6,2],[5,7],[2,9],[-2,9],[-6,6],[-6,1],[-2,-2]], green[2]);
  p.poly([[-5,2],[-2,2],[1,4],[5,3],[4,7],[-3,8],[-5,5]], green[3]);
  p.poly([[-6,4],[-3,6],[3,5],[5,5],[3,8],[-3,8]], green[1]);
  p.line(-4, 1, -4, 5, green[4]);
  p.line(-3, -7, 3, -7, amber[3]);
  p.line(-3, -9, 3, -9, amber[1]);
  p.dot(2, 6, green[4]);
  p.dot(1, 2, green[4]);
}

function acidSplash(p, frame) {
  const life = frame / 5;
  const hitAge = Math.max(0, (frame - 1) / 4);
  const spread = 5 + 19 * hitAge;
  const lift = [3, 17, 13, 8, 4, 2][frame];
  p.ellipse(0, -1, spread + 2, 2 + spread * 0.24, green[1], (1 - life) * 0.78);
  const hills = [-1, -0.78, -0.58, -0.34, -0.15, 0.08, 0.31, 0.54, 0.78, 1];
  const crest = hills.map((x, i) => [x * (spread + 7), -3 - ((i % 2 ? 0.48 : 0.95) - Math.abs(x) * 0.2) * lift]);
  p.poly([...crest, [spread, 0], [-spread, 1]], green[2], 1 - life * 0.72);
  p.polyline(crest, green[4], 1 - life * 0.85);
  for (let i = 0; i < 4; i++) {
    const x = -15 + i * 10 + Math.sin(i + frame) * 2;
    p.disc(x, -8 - i % 2 * 4 - frame * 2, 3 + frame * 0.66, green[3], (1 - life) * 0.22);
    p.ring(x, -4 - frame * 1.1, 1.8 + (i % 2), 1, green[3], 1 - life);
  }
  spray(p, hitAge, green, { radius: 24, rise: 15, seed: 19 });
  if (frame === 1) glint(p, 0, -8, 9, green[4]);
}

const fistShape = [[-26,-11],[-22,-19],[-15,-22],[-8,-20],[-3,-23],[5,-21],[11,-23],[19,-19],
  [25,-14],[26,-4],[21,8],[14,17],[-1,19],[-14,17],[-24,10],[-29,0]];

function shuriken(p, frame) {
  const angle = frame * TAU / 8;
  for (let blade = 0; blade < 4; blade++) {
    p.place(p.tx,p.ty,false,angle+blade*Math.PI/2);
    p.poly([[3,2],[17,-7],[43,-11],[30,3],[27,12],[11,15],[6,9]], steel[0]);
    p.poly([[7,1],[19,-5],[39,-10],[28,2],[25,10],[11,13]], steel[2]);
    p.poly([[11,1],[25,-4],[39,-10],[29,1],[25,5],[14,5]], steel[3]);
    p.line(18,-5,39,-10,steel[4]);
    p.line(14,9,25,8,steel[1]);
  }
  p.circle(0,0,9,steel[0]);
  p.ring(0,0,7,2,steel[3]);
  p.ring(0,0,4,1,teal[2]);
  glint(p,1,-1,3,ice[4]);
}

function flames(p, phase, opacity = 1, spread = 36, height = 38) {
  const rng = new Rng(142);
  for (let i = 0; i < 13; i++) {
    const angle = i * TAU / 13;
    const age = (phase + rng.range(0,1)) % 1;
    const x = Math.cos(angle) * spread, y = Math.sin(angle) * spread * .36;
    const tip = 5 + Math.sin(age*Math.PI)*rng.range(height*.55,height);
    const width = rng.range(3,8) * (.6 + .4 * Math.sin(age*Math.PI));
    const drift = Math.sin(age*TAU+i)*5;
    p.poly([[x-width,y],[x-width*.6,y-tip*.34],[x+drift,y-tip],[x+width*.45,y-tip*.55],
      [x+width,y-1]], red[1], opacity*.72);
    p.poly([[x-width*.7,y],[x-width*.45,y-tip*.34],[x+drift*.64,y-tip*.75],
      [x+width*.66,y-tip*.17],[x+width*.5,y+1]], red[2], opacity*.82);
    p.line(x-1,y,x+drift*.38,y-tip*.43,red[3],opacity*.86);
  }
  ellipseRim(p,spread,spread*.39,red[3],opacity*.75);
  rising(p,phase,red,{count:14,radius:spread,height:height+7,seed:11});
}

function copperSword(p, frame, alpha = 1) {
  const angle = frame * TAU / 8;
  const c = Math.cos(angle), s = Math.sin(angle);
  for (let y = -7; y <= 7; y++) {
    for (let x = -11; x <= 11; x++) {
      const py = y / .61, sx = Math.round(x*c + py*s + 11.5), sy = Math.round(py*c - x*s + 7.5);
      if (sx < 0 || sx >= 24 || sy < 0 || sy >= 16) continue;
      const i = (sy*24 + sx)*4;
      const a = swordBytes[i+3] / 255 * alpha;
      if (a <= 0) continue;
      const r = Math.min(255,swordBytes[i]+66), g = Math.min(255,swordBytes[i+1]+40), b = Math.min(255,swordBytes[i+2]+17);
      p.blend(x,y,((255<<24)|(b<<16)|(g<<8)|r)>>>0,a);
    }
  }
  p.glow(6*c,4*s,4,amber[3],.23*alpha);
}

function orbitTrail(p, phase, opacity = 1) {
  const a = phase*TAU;
  ellipseRim(p,43,19,amber[1],.61*opacity,0,0,a-1.45,1.4);
  ellipseRim(p,42,18,amber[2],.81*opacity,0,0,a-1.18,1.18);
  ellipseRim(p,41,16,amber[3],.9*opacity,0,0,a-.69,.66);
  glint(p,Math.cos(a)*41,Math.sin(a)*16,4,amber[4],opacity);
}

const manifest = {
  source: 'PIXELFX painter with authored Ultimate effects',
  referenceTile: { width: 64, height: 32 },
  frameIndex: 'zero-based', clock: 'simulation', filtering: 'nearest', cuesAreVisualOnly: true,
  layout: 'row-major sprite-sheet cells',
  layers: { above: 'above-actors', below: 'below-actors', groundY: 'sort by instance ground Y' },
  skills: {},
};

function drawLibrarySpark(target, pivot, size, index, palette, seed = 12) {
  const temp = createFrame(hitSpark.meta.size[0], hitSpark.meta.size[1]);
  const spark = createFx(hitSpark, { x: 52, y: 52, height: 18, aim: -.42, palette, seed, light: .42 });
  spark.update([.021, .066, .151, .237, .334, .447][index]);
  spark.draw(temp);
  const scale = Math.min(size[0] / 111, size[1] / 86);
  for (const buffer of ['color','light']) {
    for (let y = 0; y < size[1]; y++) {
      const sourceY = Math.round((y - pivot[1]) / scale + 34);
      if (sourceY < 0 || sourceY >= temp.h) continue;
      for (let x = 0; x < size[0]; x++) {
        const sourceX = Math.round((x - pivot[0]) / scale + 55);
        if (sourceX < 0 || sourceX >= temp.w) continue;
        const c = temp[buffer][sourceY*temp.w+sourceX];
        if (c) target[buffer][y*size[0]+x] = c;
      }
    }
  }
}

function strip(skill, id, size, pivot, frames, ms, layer, anchor, draw, details = {}) {
  const [width, height] = size;
  const durationMs = typeof ms === 'number' ? Array(frames).fill(ms) : ms;
  if (durationMs.length !== frames || durationMs.some((time) => time <= 0)) throw new Error(`Invalid durations: ${skill}/${id}`);
  if (pivot[0] < 0 || pivot[1] < 0 || pivot[0] >= width || pivot[1] >= height) throw new Error(`Invalid pivot: ${skill}/${id}`);
  const columns = details.directionOrder ? frames : Math.min(8, frames);
  const rows = details.directionOrder?.length ?? Math.ceil(frames / columns);
  const sheet = new Uint8Array(width * columns * height * rows * 4);
  const duration = durationMs.reduce((sum, time) => sum + time, 0);
  const { librarySpark, ...metadata } = details;
  for (let row = 0; row < (details.directionOrder?.length ?? 1); row++) {
    let time = 0;
    for (let frameIndex = 0; frameIndex < frames; frameIndex++) {
      const frame = createFrame(width,height);
      if (librarySpark) {
        drawLibrarySpark(frame, pivot, size, frameIndex, librarySpark.palette, librarySpark.seed);
      } else {
        const painter = painterFor(frame).place(...pivot);
        draw(painter, frameIndex, frameIndex / frames, time / duration, row);
      }
      const rgba = composite(frame, new Uint8ClampedArray(width * height * 4));
      for (let y = 0; y < height; y++) {
        const sheetRow = ((row + Math.floor(frameIndex / columns)) * height + y) * columns * width;
        const sheetCol = frameIndex % columns * width;
        sheet.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), (sheetRow + sheetCol) * 4);
      }
      time += durationMs[frameIndex];
    }
  }
  const file = `${skill}/${id}.png`;
  mkdirSync(resolve(out, skill), { recursive: true });
  writeFileSync(resolve(out, file), encodePNG(width * columns, height * rows, sheet));
  manifest.skills[skill] ??= { effects: {} };
  manifest.skills[skill].effects[id] = {
    file, frameSize: { width, height }, frames, columns, durationMs, playback: 'once',
    layer, anchor, pivot: { x: pivot[0], y: pivot[1] },
    ...(librarySpark ? { sourceEffect: 'PIXELFX impacts/hit-spark' } : {}), ...metadata,
  };
}

function group(skill, timeline, author) {
  const add = (...args) => strip(skill, ...args);
  author(add);
  manifest.skills[skill].timeline = timeline;
}

function impact(p, index, palette, radius = 18) {
  const u = index / 4;
  ellipseRim(p, 5 + radius * u, 2 + radius * u * .25, palette[2], 1 - u);
  spray(p, u, palette, { radius, rise: 12, count: 16, seed: 37 });
  if (index <= 1) glint(p, 0,-4, index === 0 ? 10 : 6,palette[4]);
}

group('rogue-sonic-slash', { blinkMs: 150, hitOffsetsMs: Array.from({ length: 9 }, (_, i) => 190 + i*110) }, (add) => {
  authorSonicSlash(add, { hex, rand, TAU });
  add('bleed-drip',[24,32],[12,10],4,80,'above','target-torso',(p,i) => {
    for (const [x,lag] of [[-4,0],[3,1],[0,2]]) {
      const u = Math.max(0,i-lag); const y = 2 + u*u*1.15;
      p.poly([[x,y-3],[x+2,y+1],[x+1,y+3],[x-1,y+3],[x-2,y+1]],red[2],1-i*.19);
      p.dot(x-1,y+1,red[3],1-i*.19);
    }
  },{cue:'bleed-tick-visual'});
});

group('alchemist-acid-juggling', { hopMs:220, peakPx:24, maxImpacts:5 }, (add) => {
  add('flask',[32,32],[16,16],4,55,'above','flask-projectile',flask,{playback:'loop'});
  add('hop-trail',[32,12],[16,6],4,55,'above','hop-path',(p,i) => {
    for (let j=0;j<6;j++) { const x=-12+j*4+i%2; p.dot(x,Math.sin(j*.83+i)*2,green[j>3?3:2],.32+j*.1); }
  },{playback:'loop'});
  add('acid-splash',[64,48],[32,31],6,60,'above','target-ground',acidSplash,{hitFrame:1, cue:'impact-and-corrode'});
  add('acid-stain',[64,32],[32,15],3,120,'below','target-ground',(p,i,h) => {
    p.ellipse(0,0,26,8,green[0],.62); p.ellipse(0,-1,24,7,green[1],.72);
    ellipseRim(p,23,7,green[2],.72,0,-1,0,3.4);
    for(const [x,y,r] of [[-13,-2,3],[9,1,4],[-4,2,2],[3,-4,2],[17,0,2]]) {
      p.ring(x,y, r+.5*Math.sin(h*TAU+x),1,green[i%2?3:2],.86);
      p.dot(x,y-2,green[4],.78);
    }
  },{playback:'loop',keepMs:1000});
});

group('brawler-final-fist', { telegraphMs:600, fistStartMs:600, impactMs:600 }, (add) => {
  authorFinalFist(add, { hex, rand, TAU });
});

group('merchant-power-swing', { impactMs:180, spinMs:300, radiusTiles:1.25 }, (add) => {
  authorPowerSwing(add, { hex, rand, TAU });
  add('stun-stars',[32,24],[16,12],4,100,'above','target-head',(p,i,h)=>{
    ellipseRim(p,12,4,gold[2],.62);
    for(let j=0;j<3;j++){const a=(h+j/3)*TAU;glint(p,Math.cos(a)*11,Math.sin(a)*4,3.4,gold[4]);}
  },{playback:'loop',cue:'stun'});
});

group('wizard-thunderstorm', { fieldTiles:[3,3], intervalMs:500, firstTickMs:500 }, (add) => {
  authorThunderstorm(add, { hex, rand, TAU });
});

group('ninja-shuriken-overthrow', { travelMs:250, intervalMs:500, fieldTiles:[3,3], endReturnMs:250 }, (add) => {
  add('steel-shuriken',[96,96],[48,48],8,40,'above','shuriken-projectile',shuriken,{playback:'loop',launchScale:.4});
  add('blade-shadow',[96,48],[48,24],4,80,'below','projectile-ground',(p,i,h)=>{
    p.ellipse(0,0,40+Math.cos(h*TAU)*3,14,steel[0],.54);
    ellipseRim(p,38,12,steel[1],.58);
    ellipseRim(p,33,9,steel[2],.48,0,0,h*TAU,2.4);
  },{playback:'loop'});
  add('grinding-sparks',[48,48],[23,25],4,50,'above','damaged-target',null,
    { librarySpark:{palette:amberHex,seed:47},hitFrame:0 });
});

group('priest-renovatio', { growthMs:600, fieldMs:10000, intervalMs:1000, witherMs:670 }, (add) => {
  authorRenovatio(add, { hex, rand, TAU });
});

group('samurai-samurai-will', { durationMs:8000, applyMs:0 }, (add) => {
  add('crimson-activation',[96,96],[48,67],6,60,'below','caster-feet',(p,i,h)=>flames(p,h,[.75,.94,1,1,.77,.59][i]),
    {cueFrame:0,cue:'apply-buff'});
  add('eyes-and-katana',[64,64],[32,51],6,60,'above','caster-pose',(p,i)=>{
    const x=-10+i*5,y=-24+i*2;
    if(i<=2){p.line(-10,-33,10,-33,red[2],.63);glint(p,-4,-32,i===1?6:3,red[4]);glint(p,4,-32,i===1?6:3,red[4]);}
    if(i>=2&&i<=4){p.beam(x-8,y+6,x+11,y-8,2,red[3],.9);glint(p,x,y,7,white);}
  },{eyeGlintFrame:1,weaponSheenFrames:[2,3,4]});
  add('aura-loop',[96,96],[48,66],4,120,'below','caster-feet',(p,i,h)=>flames(p,h,.67,32,33),
    {playback:'loop',bodyOutlinePx:1,bodyOutlineColor:'#b3475d'});
  add('cracked-shield',[24,24],[12,12],1,8000,'above','skill-icon-tray',(p)=>{
    p.poly([[-9,-8],[0,-11],[9,-8],[8,3],[0,10],[-8,3]],red[0]);
    p.polyline([[-9,-8],[0,-11],[9,-8],[8,3],[0,10],[-8,3],[-9,-8]],red[3]);
    p.polyline([[0,-8],[-2,-2],[3,0],[-1,7]],gold[3]);p.line(-7,-6,-6,2,red[2]);
  });
});

group('crusader-devotion', { durationMs:20000, transferPulseMs:150 }, (add) => {
  add('gold-chain',[32,16],[16,8],3,90,'below','link-segment',(p,i)=>{
    p.line(-15,0,15,0,gold[2],.69);
    for(let j=0;j<4;j++){const x=-12+j*8;
      ellipseRim(p,5.1,j%2?2:3.2,gold[(j+i)%3===0?4:3],.98,x,0);
      p.dot(x-2,-2,gold[4],.81);p.dot(x+2,2,gold[2]);}
  },{playback:'loop',repeatAlongLink:true,segmentSpacingPx:29,allowHorizontalEdges:true});
  add('holy-sigil',[24,24],[12,13],4,100,'above','linked-ally-head',(p,i,h)=>{
    const y=Math.sin(h*TAU)*2;
    p.poly([[-7,y-7],[0,y-10],[7,y-7],[6,y+2],[0,y+7],[-6,y+2]],gold[1],.79);
    p.polyline([[-7,y-7],[0,y-10],[7,y-7],[6,y+2],[0,y+7],[-6,y+2],[-7,y-7]],gold[3]);
    p.line(0,y-6,0,y+2,gold[4]);p.line(-3,y-2,3,y-2,gold[4]);p.glow(0,y,9,gold[3],.19);
  },{playback:'loop'});
  add('transfer-pulse',[24,24],[12,12],3,50,'below','chain-travel',(p,i)=>{
    p.glow(0,0,10,gold[3],.51);glint(p,0,0,8-i*.6,gold[4]);p.line(-10,0,-4,0,gold[3]);
  },{cueFrame:0,cue:'damage-redirect'});
  add('chain-break',[48,48],[24,24],5,50,'below','link-midpoint',(p,i)=>impact(p,i,gold,17),{cue:'link-broken'});
});

group('dragoon-dragon-dash', { dashMs:250, pathTiles:[3,1], hit:'first-swept-contact-per-enemy' },
  (add) => authorDragonDash(add, { hex, rand, lerp, TAU }));

group('reaper-grims-reaper', { durationMs:15000, windupRibbonMs:200, drainFloorHpPct:20 }, (add) => {
  add('ghost-scythe',[96,96],[48,72],6,60,'below','caster-back',(p,i)=>{
    const fade=[.35,.59,.78,.92,.57,.22][i];
    p.arc(10,-26,27,(u)=>2+9*Math.sin(Math.PI*u),-2.94,.45,(u,v)=>v>.55?red[3]:red[1],fade);
    p.poly([[-19,1],[-14,3],[19,-44],[24,-44],[20,-48]],red[1],fade);
    p.line(-17,0,20,-46,red[3],fade);
  });
  add('blood-mist',[96,96],[48,72],6,60,'above','caster-chest-to-blade',(p,i,h)=>{
    const fade=[.47,.71,.92,1,.7,.39][i];
    for(let j=0;j<7;j++){const x=-11+j*5,y=-8-j*5;
      p.disc(x+2*Math.sin(j+h*TAU),y,3+j*.7,red[2],fade*.31);}
    rising(p,h,red,{count:16,radius:27,height:49,seed:57});
  },{cueFrame:0,cue:'apply-buff',bladeGlowColor:'#ba3c53',bladeGlowModulatedBy:'current-hp-share'});
  add('foot-smoke',[96,48],[48,30],4,120,'below','caster-feet',(p,i,h)=>{
    for(let j=0;j<13;j++){const a=(h+j/13)*TAU,x=Math.cos(a)*31,y=Math.sin(a)*9;
      p.disc(x,y-4,4+(j%4),red[j%3?0:1],.55);}
    ellipseRim(p,32,11,red[2],.48);rising(p,h,red,{count:9,radius:33,height:23});
  },{playback:'loop', tintAtHpFloor:'#9a9ba3'});
  add('windup-ribbon',[64,64],[31,47],5,40,'above','chest-to-blade',(p,i,h)=>{
    for(let j=0;j<3;j++){const path=[];
      for(let x=-20;x<=22;x+=2){const y=-11-.49*(x+20)+Math.sin(x*.27+h*TAU+j)*3.2+j*2;path.push([x,y]);}
      p.polyline(path,red[j===1?4:2],.82-j*.15);}
    glint(p,20,-31,4+2*h,red[4]);
  });
  add('blood-slash',[64,64],[31,32],4,50,'above','triggering-target',(p,i)=>crescent(p,[1,2,3,3][i],red,{radius:25,frames:4}),{hitFrame:0});
  add('drain-drip',[24,32],[12,21],4,50,'above','self-drain-number',(p,i)=>{
    const y=-11+i*4; const a=1-i*.21;
    p.poly([[0,y-6],[3,y-1],[4,y+2],[2,y+5],[-2,y+5],[-4,y+2],[-3,y-1]],red[2],a);
    p.line(-2,y,-2,y+2,red[3],a);p.dot(1,y+4,red[1],a);
  },{cue:'self-drain'});
});

group('gunner-lead-hail', { channelMs:3000, tickMs:250, coneTiles:[3.5,7], coneDotMin:.45 }, (add) => {
  add('muzzle-flash',[32,32],[10,16],2,60,'above','muzzle-socket',(p,i)=>{
    p.poly([[0,-1],[6,-5],[12,-4],[20,-9+i*3],[18,-2],[21,1],[15,4],[17,8],[10,5],[4,5],[0,2]],amber[2],i===0?1:.7);
    p.poly([[1,0],[7,-3],[16,-4],[19,0],[13,2],[11,4],[4,3]],gold[4],i===0?1:.65);
    p.glow(7,0,12,gold[3],i===0?.37:.2);
  },{playback:'loop',recoilPx:1});
  add('brass-casing',[24,24],[7,12],4,50,'above','ejector-socket',(p,i)=>{
    const x=i*3,y=-i*4+i*i*1.2; const angle=i*.63;
    p.place(p.tx+x,p.ty+y,false,angle);p.beam(-2,0,3,0,3,gold[2]);p.line(-2,-1,2,-1,gold[4]);
    p.line(2,-1,2,1,amber[1]);
  });
  add('cone-tint',[384,192],[72,14],4,120,'below','gunner-feet',(p,i,h)=>{
    const project=(x,y)=>[(x-y)*32,(x+y)*16];
    const c=[project(0,0),project(1.1,-1.56),project(6.7,-1.75),project(7,0),project(6.7,1.75),project(1.1,1.56)];
    translucentPoly(p,c,gold[2],.13);p.polyline([...c,c[0]],gold[3],.47);
    for(let n=0;n<5;n++){
      const d=(n*1.36+h*1.36)%6.8+.2; const width=Math.min(d*1.72,1.75);
      p.line(...project(d,-width),...project(d,width),gold[3],.24+n*.04);
    }
  },{playback:'loop',direction:'southeast (+gx); mirror or reproject for other facings'});
  add('tracer',[64,24],[4,12],2,60,'above','cone-ray-segment',(p,i)=>{
    const tail=i===0?0:18;
    p.line(tail,1,55,-3,gold[2],i===0?.65:.34);
    p.line(16+tail,0,57,-3,gold[3],i===0?.96:.53);
    p.line(40+tail*.55,-2,56,-3,gold[4],i===0?1:.66);
  });
  add('dirt-sparks',[48,32],[24,21],4,50,'below','tick-impact-cell',(p,i)=>impact(p,i,amber,18),{hitFrame:0});
  add('muzzle-smoke',[32,48],[12,34],4,60,'above','muzzle-socket',(p,i)=>{
    for(let j=0;j<4;j++){p.disc(j*3+i,-5-j*3-i*3,3+j*.9+i*.5,steel[j%2+1],(.53-i*.11));}
    p.dot(5,-7-i*3,amber[2],1-i*.24);
  });
});

group('warden-sword-spin', { orbitMs:800, blades:4, tickMs:500, durationMs:10000, radiusTiles:1.25 }, (add) => {
  add('copper-sword',[24,16],[12,8],8,100,'groundY','each-blade-ground-position',copperSword,
    {playback:'loop',sourceArt:'assets/characters/lantern-warden/modular/copper-short-sword.png'});
  add('amber-orbit-trail',[96,48],[48,24],8,100,'below','orbit-segment',(p,i,h)=>orbitTrail(p,h),
    {playback:'loop',segment:true});
  add('cut-spark',[32,32],[15,18],4,50,'above','damaged-target',null,
    {librarySpark:{palette:goldHex,seed:71},hitFrame:0});
  add('orbit-fade',[24,16],[12,8],5,60,'groundY','each-blade-ground-position',(p,i)=>copperSword(p,i,1-i*.22),
    { cue:'spin-end' });
  add('trail-fade',[96,48],[48,24],5,60,'below','orbit-segment',(p,i)=>orbitTrail(p,i*.11,1-i*.23),
    { cue:'spin-end' });
});

group('archer-sharpshoot', { castMs:3000, cooldownMs:20000, travelMs:180, element:'neutral', target:'single' },
  (add) => authorSharpshoot(add, { hex, rand, TAU }));

writeFileSync(resolve(out,'effects.json'),`${JSON.stringify(manifest,null,2)}\n`);
copyFileSync(resolve(library,'LICENSE'),resolve(out,'PIXELFX-LICENSE.txt'));
copyFileSync(resolve(library,'NOTICE.md'),resolve(out,'PIXELFX-NOTICE.md'));
const sheetCount = Object.values(manifest.skills).reduce((sum, skill) => sum + Object.keys(skill.effects).length,0);
console.log(`Exported ${sheetCount} transparent sheets for ${Object.keys(manifest.skills).length} Ultimates.`);
