/** Export the Grand Symphony sprite sheets using PixelFX. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const game = fileURLToPath(new URL('../', import.meta.url));
const library = resolve(process.argv[2] ?? resolve(game, '../PIXELFX'));
const load = (file) => import(pathToFileURL(resolve(library, file)).href);
const { createFrame, painterFor, composite, rand, hex } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const id = 'bard-grand-symphony';
const output = resolve(game, 'assets/fx/ultimates', id);
mkdirSync(output, { recursive: true });
const effects = {};
const tau = Math.PI * 2;
const gold = ['#352039', '#8e4f55', '#df8a49', '#ffcc69', '#fff5be'].map(hex);
const colors = [
  ['#482e62', '#a45cad', '#ecabea'], ['#294474', '#5680b3', '#b4ecff'],
  ['#2d5050', '#5caf9c', '#bdf6cf'], ['#633a4b', '#c77562', '#ffd492'],
].map((ramp) => ramp.map(hex));

function star(p, x, y, r, color = gold[4]) {
  p.poly([[x,y-r],[x+1,y-1],[x+r-1,y],[x+1,y+1],[x,y+r],[x-1,y+1],[x-r+1,y],[x-1,y-1]], color);
}

function note(p, x, y, s, pair, dim = 0) {
  const fill = (points, tone) => p.poly(points.map(([a,b]) => [x+a*s,y+b*s]), gold[Math.max(0,tone-dim)]);
  if (pair) {
    fill([[0,-11],[8,-15],[10,-14],[10,-2],[9,0],[6,2],[3,2],[2,0],[3,-2],[7,-3],[7,-9],[2,-7]], 0);
    fill([[1,-10],[8,-14],[9,-13],[9,-2],[7,0],[4,1],[3,0],[5,-2],[8,-2],[8,-11],[1,-8]], 2);
    fill([[3,-10],[7,-12],[8,-12],[8,-11],[3,-9]], 4);
  } else {
    fill([[0,-13],[5,-13],[9,-10],[9,-7],[7,-7],[5,-10],[2,-10]], 0);
    fill([[2,-12],[5,-12],[8,-10],[8,-8],[6,-10],[2,-11]], 3);
  }
  fill([[-5,0],[-3,-3],[0,-4],[0,-13],[3,-14],[4,-13],[4,0],[2,3],[-2,4],[-5,2]], 0);
  fill([[-4,0],[-2,-2],[1,-3],[1,-12],[3,-13],[3,-1],[1,2],[-2,3],[-4,2]], 3);
  fill([[-3,0],[-1,-2],[1,-2],[0,-1],[-2,1],[-3,1]], 4);
  fill([[-3,2],[0,1],[2,0],[1,2],[-2,3]], 2);
}

function arc(p, r, start, span, color, x = 0, y = 0) {
  const steps = Math.max(5, Math.ceil(r * span / 2));
  p.polyline(Array.from({ length: steps + 1 }, (_, i) => {
    const a = start + span * i / steps;
    return [x + Math.cos(a)*r, y + Math.sin(a)*r*.5];
  }), color);
}

function spiral(p, i, count, row) {
  const phase = [.4,2.25,3.57,5.83][row];
  const position = (n, q) => {
    const a = phase + n*tau/5 + q*3.65, r = 11 + 82*q;
    return [Math.cos(a)*r, Math.sin(a)*r*.5 - 22*q];
  };
  const t = i / (count-1);
  for (let j = 0; j < 5; j++) {
    const q = Math.max(.025, t*1.21 - (j%3)*.08);
    const tail = Array.from({length:25}, (_, k) => position(j, Math.max(.012,q-(24-k)*.014)));
    p.polyline(tail, colors[j%4][q > 1 ? 0 : 1]);
    p.polyline(tail.slice(12).map(([x,y]) => [x,y+1]), gold[q > 1 ? 1 : 3]);
    const [x,y] = position(j,q);
    if (q < 1.04) {
      note(p,x,y,.72+2.18*Math.sin(q*Math.PI*.89),j%2 === 0, q>.83 ? 1 : 0);
      if (i<8) star(p,x+11,y-15,3+(i+j)%3);
    }
  }
  for (let j=0;j<46;j++) {
    const q=t*1.12-rand(j,8)*.54;
    if (q<=0 || q>.97) continue;
    const [x,y]=position(j%5,q);
    const dx=x+(rand(j,9)-.5)*23, dy=y+(rand(j,7)-.5)*21;
    if ((j+i)%11===0) star(p,dx,dy,3,gold[3]);
    else p.dot(dx,dy,j%3===0 ? colors[j%4][2] : gold[2]);
  }
  if (i<4) star(p,0,-5,[9,14,10,5][i]);
}

function waves(p, i, count) {
  for (let ring=0;ring<3;ring++) {
    const t=(i-ring*1.48)/(count-2);
    if (t<0 || t>1.055) continue;
    const r=13+183*t;
    for (let j=0;j<16;j++) {
      const a=j*tau/16 + ring*.17-t*.08;
      const span=tau/16*(t>.84 ? .52 : .93);
      const color=colors[(Math.floor(j/2)+ring)%4];
      arc(p,r,a,span,color[0]);
      arc(p,r-3,a,span,color[t>.86 ? 0 : 2]);
      if (t<.84) {
        arc(p,r-7,a,span,color[1]);
        if ((j+ring)%3===0) star(p,Math.cos(a)*r,Math.sin(a)*r*.5,2+(j+i)%3,t<.65 ? gold[3] : color[2]);
      }
    }
  }
  if (i<3) {
    arc(p,17+i*5,0,tau,gold[2]);
    star(p,0,0,5-i);
  }
}

function emblem(p, i, count) {
  const a=i*tau/count;
  const y=7+Math.round(Math.sin(a)*2);
  const color=colors[Math.floor(i/2)%4];
  arc(p,13,a,2.3,color[1],0,y-3);
  arc(p,13,a+Math.PI,2.3,color[2],0,y-3);
  note(p,0,y,1,true);
  star(p,12*Math.cos(a),y-7+7*Math.sin(a),2+(i%3===0));
}

function strip(name, [w,h], [x,y], count, ms, draw, layer, anchor, loop = false, directionOrder) {
  const columns = directionOrder ? count : Math.min(8,count);
  const rows = directionOrder?.length ?? Math.ceil(count/columns);
  const stride = w*columns*4;
  const sheet = new Uint8Array(stride*h*rows);
  for (let d=0;d<(directionOrder?.length ?? 1);d++) {
    for (let i=0;i<count;i++) {
      const frame = createFrame(w,h);
      draw(painterFor(frame).place(x,y),i,count,d);
      const bytes = composite(frame,new Uint8ClampedArray(w*h*4));
      const left = i%columns*w*4, top = (d+Math.floor(i/columns))*h;
      for (let k=0;k<h;k++) sheet.set(bytes.subarray(k*w*4,(k+1)*w*4),(k+top)*stride+left);
    }
  }
  writeFileSync(resolve(output,name+'.png'),encodePNG(w*columns,h*rows,sheet));
  effects[name] = { file: id+'/'+name+'.png', frameSize:{width:w,height:h}, pivot:{x,y},
    frames:count, columns, durationMs:Array(count).fill(ms), layer, anchor, playback:loop?'loop':'once',
    ...(directionOrder ? {directionOrder} : {}) };
}

strip('golden-spiral',[254,176],[127,114],12,95,spiral,'above','cast-center',false,['se','sw','nw','ne']);
strip('prismatic-waves',[436,224],[218,112],16,125,waves,'below','cast-ground',true);
strip('ally-emblem',[36,38],[18,18],8,125,emblem,'above','ally-head',true);
writeFileSync(resolve(output,'effects.json'),JSON.stringify({effects},null,2)+'\n');

const icon = resolve(game,'assets/ui/skills/bard');
mkdirSync(icon,{recursive:true});
const frame = createFrame(24,24);
const p = painterFor(frame).place(12,12);
p.poly([[-10,-6],[-6,-10],[6,-10],[10,-6],[10,6],[6,10],[-6,10],[-10,6]],gold[0]);
arc(p,10,.1,2.9,colors[0][2],0,4);
arc(p,10,3.4,2.7,colors[1][1],0,1);
note(p,-2,6,.9,true);
star(p,7,-7,3);
star(p,-7,-3,2,colors[2][2]);
writeFileSync(resolve(icon,'grand-symphony.png'),encodePNG(24,24,composite(frame,new Uint8ClampedArray(24*24*4))));
