import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const library = resolve(process.argv[2] ?? '../PIXELFX');
const load = (path) => import(pathToFileURL(resolve(library, path)).href);
const { createFx, createFrame, composite, hex, ease, TAU, Rng } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const out = fileURLToPath(new URL('../assets/characters/alchemist/modular/skills/', import.meta.url));
mkdirSync(out, { recursive: true });
copyFileSync(resolve(library, 'LICENSE'), resolve(out, 'PIXELFX-LICENSE.txt'));

const colors = (...ramp) => ramp.map(hex);
const poison = colors('#29243b', '#563e83', '#8766bd', '#64a839', '#a4d957', '#e8fda9');
const tonic = colors('#214249', '#376f54', '#66ac77', '#e4a33e', '#f6d56f', '#fff2c1');
const ember = colors('#382537', '#833344', '#c34d36', '#ec7f35', '#ffc354', '#fff2bd');
const aqua = colors('#143649', '#21576f', '#2d8197', '#59bac4', '#a4ede6', '#ecfff6');
const cork = hex('#b9804f');
const ink = hex('#211c25');
const white = hex('#f7fff0');
const unit = (n) => Math.max(0, Math.min(n, 1));
const seed = new Rng(78);

function isoRing(p, r, tone, alpha, y = 0, skip = () => false) {
  for (let a = 0; a < TAU; a += 0.045) {
    if (!skip(a)) p.dot(Math.cos(a) * r, y + Math.sin(a) * r / 2, tone, alpha);
  }
}

function vial(p, t, ramp, flares) {
  const phase = t * TAU / 320;
  const lip = Math.sin(phase);
  const rim = ramp[1];
  p.line(-1, -10, 1, -10, ink);
  p.line(-1, -9, 1, -9, cork);
  p.line(-2, -8, 2, -8, rim);
  for (let y = -7; y <= 5; y++) {
    const radius = y < -4 ? 2 : y === -4 || y === 5 ? 4 : 5;
    p.line(-radius, y, radius, y, ink);
    if (y < 5) p.line(1-radius, y, radius-1, y, y < -2 ? rim : ramp[3]);
  }
  p.line(-3, -2, -3, 3, ramp[4]);
  p.line(-2, -1, -1, -1, ramp[5]);
  p.dot(2, 2 + lip, ramp[5]);
  p.dot(-1, 3 - lip, ramp[5], 0.8);
  p.glow(0, 1, 9, ramp[4], 0.13);
  if (flares === 'smoke') {
    for (let i = 0; i < 3; i++) {
      const k = (t / 320 + i / 3) % 1;
      p.disc(-5 - k * 14, -4 + k * 4, 1.4 + k * 1.8, ember[2], Math.sin(k * Math.PI) * 0.55);
      p.dot(-7 - k * 18, 1 + i, ember[4], Math.sin(k * Math.PI) * 0.9);
    }
  }
}

const debris = Array.from({ length: 13 }, () => ({
  angle: seed.range(0, TAU), speed: seed.range(14, 49), height: seed.range(7, 24), lag: seed.range(0, 57),
}));

function shatter(ramp, count, total, mist) {
  return (p, t) => {
    const phase = t / total;
    const flash = (1 - unit(t / 103)) ** 2;
    isoRing(p, 5 + 22 * ease.outCubic(phase), ramp[3], (1 - phase) ** 2);
    p.glow(0, -5, 15, ramp[4], flash * 0.45);
    if (flash > 0) {
      p.line(-7 * flash, -4, 7 * flash, -4, ramp[5], flash);
      p.line(0, -5 - 10 * flash, 0, -5 + 4 * flash, white, flash);
    }
    for (const [i, s] of debris.slice(0, count).entries()) {
      if (t < s.lag) continue;
      const u = unit((t - s.lag) / (total - s.lag));
      const r = s.speed * ease.outCubic(u);
      const x = Math.cos(s.angle) * r;
      const y = Math.sin(s.angle) * r / 2 - s.height * 4 * u * (1-u);
      if (mist) p.disc(x * 0.62, y * 0.42, 3 + 4 * u, ramp[i % 2 ? 2 : 3], (1-u)*u*0.8);
      p.line(x, y, x - Math.cos(s.angle) * 3, y + 2, i % 2 ? ramp[4] : ramp[2], (1 - u) ** 1.2);
      p.dot(x, y-1, ramp[5], 1-u);
    }
  };
}

const bubbling = Array.from({ length: 38 }, () => {
  const u = seed.range(-0.94,0.94);
  const v = seed.range(-0.94,0.94);
  return { x: (u-v)*48, y: (u+v)*24, phase: seed.range(0,1), radius: seed.range(2,5) };
});

function miasma(p, t) {
  const phase = t / 1000;
  // The puddle is a true 192 x 96 diamond. Mist is allowed to rise above that plane.
  for (let y = -48; y <= 48; y++) {
    const edge = 96 - 2 * Math.abs(y);
    for (let x = -edge; x <= edge; x++) {
      const boundary = Math.abs(x)+2*Math.abs(y);
      const drift = Math.sin(x/9 + y/4 + phase * TAU) * Math.cos(y/12 - x/15);
      if (boundary > 86 && (x + y) % 2 === 0) p.dot(x,y,poison[2],0.59 + drift*0.16);
      else if (boundary < 92) p.dot(x,y,drift > 0.5 ? poison[3] : drift < -0.22 ? poison[1] : poison[0],0.4 + drift*0.17);
    }
  }
  for (const b of bubbling) {
    const k = (phase + b.phase) % 1;
    const fade = Math.sin(k*Math.PI);
    const y = b.y - 15*k;
    p.disc(b.x,y,b.radius + 4*k,k < .45 ? poison[3] : poison[2],fade*.38);
    p.line(b.x-1,y+2,b.x+1,y+2,poison[4],fade*.7);
    p.dot(b.x,y-2,poison[5],fade*.9);
    if (k > .65) p.dot(b.x+4,y-3,poison[4],fade);
  }
}

function tonicBurst(p, t) {
  const k = t / 660;
  isoRing(p, 7 + 26 * ease.outCubic(k), tonic[4], (1-k)**1.45);
  isoRing(p, 5 + 21 * ease.outCubic(k), tonic[2], (1-k)**1.25, -2);
  for (const [i,s] of debris.entries()) {
    const u = unit((t - s.lag) / (660 - s.lag));
    if (t < s.lag) continue;
    const x = Math.cos(s.angle) * (6 + s.speed * 0.54 * u);
    const y = Math.sin(s.angle) * 7 - u * (22 + s.height);
    const color = i % 2 ? tonic[4] : aqua[4];
    p.line(x, y, x, y-3, color, 1-u);
    p.dot(x-1, y-2, color, 1-u);
    p.dot(x+1, y-2, color, 1-u);
    p.dot(x,y-2,tonic[5],1-u);
  }
  p.glow(0,-11,20,tonic[3],(1-k)*0.25);
}

const hitFrames = [1, 5, 9, 13, 17];
function volatileImpact(p, t) {
  for (const [hit, frame] of hitFrames.entries()) {
    const u = (t - frame*25) / 135;
    if (u < 0 || u >= 1) continue;
    const r = 8 + (20 + hit*2) * ease.outCubic(u);
    isoRing(p, r, u < 0.35 ? ember[4] : ember[3], (1-u)*0.94, -8);
    isoRing(p, r-3, ember[3],(1-u)*0.72,-9);
    p.glow(0,-10,22,ember[3],(1-u)*0.37);
    p.line(-12*(1-u),-10,12*(1-u),-10,ember[5],1-u);
    p.line(0,-10-9*(1-u),0,-10+8*(1-u),ember[5],1-u);
    for (let s = 0; s < 7; s++) {
      const a = TAU*s/7 + hit*0.65;
      const x = Math.cos(a)*r;
      const y = Math.sin(a)*r/2-8-(1-u)*4;
      p.line(x,y,x+Math.cos(a)*5*(1-u),y+Math.sin(a)*3,ember[4],1-u);
    }
  }
}

function haste(p, t) {
  const fade = 1 - unit((t-250)/450);
  isoRing(p, 6+15*unit(t/300), aqua[3], 0.46*fade);
  for (const [i,s] of debris.slice(0, 9).entries()) {
    const delay = i*34;
    const q = (t-delay) / 410;
    if (q < 0 || q >= 1) continue;
    const x = Math.cos(s.angle) * (8 + s.speed/5);
    const y = Math.sin(s.angle)*6 - 34*q;
    p.disc(x,y,2+q,aqua[2],(1-q)*fade*0.65);
    p.dot(x-1,y-1,aqua[4],(1-q)*fade);
    p.dot(x,y-2,aqua[5],(1-q)*fade);
  }
}

const manifest = {
  character: 'alchemist', source: 'PIXELFX', tileSize: { width: 64, height: 32 }, effects: {},
  frameIndex: 'localFrame (the sheets use one view and are anchored or rotated by the combat view)',
};
function exportEffect(id, draw, size, origin, frameMs, frames, playback, attachTo, extra = {}) {
  const [w,h] = size;
  const columns = Math.min(8,frames);
  const rows = Math.ceil(frames/columns);
  const image = new Uint8Array(w*columns*h*rows*4);
  const effect = createFx({ meta: { duration: frames*frameMs/1000, loop: playback==='loop' },
    draw: (p,t) => draw(p, Math.round(t*1000)) }, { x: origin[0], y: origin[1] });
  for (let i=0;i<frames;i++) {
    const f = createFrame(w,h);
    if (i > 0) effect.update(frameMs/1000);
    if (playback === 'loop' || i < frames-1) effect.draw(f);
    const rgba = composite(f, new Uint8ClampedArray(w*h*4));
    if (playback === 'once') {
      const fade = unit((frames-1-i)/3);
      for (let a=3;a<rgba.length;a+=4) rgba[a] *= fade;
    }
    for (let row=0;row<h;row++) {
      const dest = ((Math.floor(i/columns)*h+row)*w*columns+(i%columns)*w)*4;
      image.set(rgba.subarray(row*w*4,(row+1)*w*4),dest);
    }
  }
  const file = id+'.png';
  writeFileSync(resolve(out,file),encodePNG(w*columns,h*rows,image));
  manifest.effects[id] = { file, source: 'PIXELFX painter', frameSize: { width:w,height:h }, frames, columns,
    durationMs:Array(frames).fill(frameMs), playback, attachTo, origin: { x:origin[0],y:origin[1] }, ...extra };
}

for (const [id,ramp,smoking] of [['basic',poison,false],['miasma',[poison[0],poison[1],poison[2],poison[2],poison[4],poison[5]],false],
    ['tonic',tonic,false],['volatile',ember,true]]) {
  exportEffect(id+'-flask', (p,t)=>vial(p,t,ramp,smoking?'smoke':null), [56,42],[30,23],40,8,'loop','projectile');
}
exportEffect('basic-splash',shatter(poison,8,376,false),[126,86],[63,50],32,13,'once','target-impact');
exportEffect('miasma-shatter',shatter(poison,13,520,true),[126,96],[63,55],36,16,'once','target-ground');
exportEffect('miasma-pool',miasma,[208,128],[104,68],40,25,'loop','target-ground',{ footprintTiles:{width:3,height:3},groundFootprintPx:{width:192,height:96} });
exportEffect('tonic-burst',tonicBurst,[104,112],[52,72],40,18,'once','ally-ground');
exportEffect('volatile-impact',volatileImpact,[108,80],[54,47],25,25,'once','target-impact',{ hitFrames, hitOffsetsMs:hitFrames.map(i=>i*25) });
exportEffect('volatile-brew',shatter(poison,6,460,true),[126,96],[63,55],40,13,'once','enemy-death-ground',{ sparkCount:6 });
exportEffect('alchemical-haste',haste,[70,74],[35,52],40,19,'once','actor-ground',{ everySkillCasts:3 });
writeFileSync(resolve(out,'effects.json'),JSON.stringify(manifest,null,2)+'\n');
console.log('Exported',Object.keys(manifest.effects).length,'PIXELFX sheets.');
