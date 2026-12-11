/** Export the Alchemist's catalytic flask, reaction, elixir aura and skills icons. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const lib = resolve(process.argv[2] ?? resolve(root, '../PIXELFX'));
const load = (path) => import(pathToFileURL(resolve(lib, path)).href);
const { composite, createFrame, painterFor, rand, hex } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const skills = resolve(root, 'assets/characters/alchemist/modular/skills');
const icons = resolve(root, 'assets/ui/skills/alchemist');
mkdirSync(skills, { recursive: true });
mkdirSync(icons, { recursive: true });

const vio=['#251937','#4d2d68','#7842a7','#b477e0','#e6bbfa','#fff3ff'].map(hex);
const leaf=['#263c32','#46653c','#74a444','#b1d851','#e5f781'].map(hex);
const sun=['#583d38','#967044','#ce983c','#f7c843','#ffee84','#fffbd3'].map(hex);
const pond=['#304857','#487782','#70bab1','#b9efcf'].map(hex);
const tau=Math.PI*2;
const meta={};

function star(p,x,y,n,c) {
  p.poly([[x,y-n],[x+1,y-1],[x+n-1,y],[x+1,y+1],[x,y+n],[x-1,y+1],[x-n+1,y],[x-1,y-1]],c);
}

function bottle(p,x,y,angle,scale,chemical) {
  const rot=([u,v])=>[x+(u*Math.cos(angle)-v*Math.sin(angle))*scale,y+(u*Math.sin(angle)+v*Math.cos(angle))*scale];
  const mark=(v,c)=>p.poly(v.map(rot),c);
  mark([[-4,-10],[3,-10],[3,-6],[2,-5],[2,-2],[6,2],[7,7],[5,10],[-5,10],[-7,8],[-7,4],[-5,1],[-2,-2],[-2,-6],[-4,-6]],vio[0]);
  mark([[-2,-9],[2,-9],[2,-6],[-2,-6]],sun[2]);
  mark([[-1,-5],[1,-5],[1,0],[4,2],[6,6],[4,9],[-4,9],[-6,7],[-5,4],[-1,0]],vio[3]);
  mark([[-5,5],[-2,3],[1,4],[4,3],[5,6],[3,8],[-4,8],[-5,7]],chemical[2]);
  mark([[-5,5],[-2,3],[1,4],[3,3],[4,4],[1,6],[-1,5],[-5,7]],chemical[3]);
  mark([[-3,1],[-1,0],[-2,3],[-4,5],[-5,5]],vio[5]);
}

function flask(p,i) {
  bottle(p,0,0,.15+i*tau/8,.80, [vio[1],vio[2],vio[2],vio[4]]);
  for(let n=0;n<5;n++)p.dot(-11-rand(n,i)*7, (rand(n,19)-.5)*12,vio[2+n%2]);
}

function shatter(p,i,count) {
  const q=i/(count-1);
  if(i<3)star(p,0,0,[11,16,8][i],i===1?sun[5]:vio[5]);
  for(let j=0;j<20;j++){
    const a=rand(j,8)*tau, r=(9+q*34)*(.5+rand(j,13)*.55);
    const x=Math.cos(a)*r,y=Math.sin(a)*r*.75+q*q*12;
    if(i>4&&j%3)continue;
    p.poly([[x-3,y+2],[x-1,y-2],[x+3,y-4],[x+2,y+2]],vio[Math.max(1,4-Math.floor(i*.46))]);
    p.dot(x+2,y-2,vio[i<4?5:3]);
  }
}

function changed(p,i,count) {
  const t=i/(count-1), color=i<2?leaf:sun;
  for(let j=0;j<22;j++){
    const a=j*tau/22+t*1.4, r=10+rand(j,18)*16+9*t;
    const x=Math.cos(a)*r, y=Math.sin(a)*r*.5 - 6 - (6+rand(j,38)*24)*t;
    if(i>4 && j%2)continue;
    if(j%5===0)star(p,x,y,3,color[4]);
    else p.poly([[x-2,y],[x,y-2],[x+2,y-1],[x+1,y+1],[x-1,y+2]],color[(i+j)%2+2]);
  }
}

function cloud(p,x,y,s,shade) {
  const draw=(points,c)=>p.poly(points.map(([a,b])=>[x+a*s,y+b*s]),sun[Math.min(5,c+shade)]);
  draw([[-11,3],[-9,-1],[-6,-2],[-5,-6],[-1,-9],[3,-8],[6,-6],[6,-3],[10,-2],[12,2],[10,6],[4,8],[-3,7],[-9,7]],0);
  draw([[-9,2],[-6,-1],[-4,-5],[0,-8],[4,-6],[5,-2],[9,-1],[10,3],[5,5],[1,5],[-3,3],[-7,5]],1);
  draw([[-6,1],[-3,-4],[1,-6],[4,-4],[3,-1],[6,1],[4,3],[0,0],[-2,3]],2);
}

function explode(p,i,count) {
  const q=i/(count-1);
  const r=[14,27,49,70,87,94,99,101,101,103][i];
  for(let j=0;j<23;j++){
    const a=j*tau/23+i*.043, spread=r*(.52+rand(j,38)*.48);
    const x=Math.cos(a)*spread,y=Math.sin(a)*spread*.5;
    if(i>=7&&rand(j,16)<(i-6)*.24)continue;
    if(i<6&&j%3===0){
      const mid=[x*.52,y*.4-9];
      p.poly([[mid[0]-3,mid[1]+6],mid,[x,y-8],[x+2,y-2],[x*.72,y*.87+2]],sun[i<4?4:2]);
    }
    if(j%3!==1)cloud(p,x,y-rand(j,77)*(8+i*1.6),1.20+rand(j,22)*.62-i*.075,i<3?2:i<6?1:0);
    if(i<7 && j%3===1)star(p,x,y-rand(j,9)*27,4-i%3,sun[4]);
    else p.dot(x,y-8,sun[i<6?3:1]);
  }
  for(let n=0;n<11;n++){
    const a=n*tau/11+.13;
    const points=Array.from({length:16},(_,k)=>{
      const b=a+k*.036;
      return [Math.cos(b)*r,Math.sin(b)*r*.5];
    });
    if(i<9)p.polyline(points,sun[i<4?3:i<7?2:1]);
  }
  if(i<4)star(p,0,-16,[16,26,19,9][i],sun[5]);
  for(let j=0;j<20;j++){
    const a=rand(j,47)*tau;
    const x=Math.cos(a)*r*rand(j,98), y=Math.sin(a)*r*.5-rand(j,13)*(15+i*1.9);
    p.poly([[x-2,y],[x+2,y-3],[x+2,y+1],[x,y+3]],j%2===0?vio[i<5?4:2]:sun[i<5?4:2]);
  }
}

function bubbles(p,i,count) {
  for(let n=0;n<26;n++){
    const t=(i+n*3)%count/count;
    const a=rand(n,12)*tau+t*1.65;
    const r=12+rand(n,7)*22;
    const x=Math.cos(a)*r, y=Math.sin(a)*r*.45-t*(45+rand(n,13)*32);
    const pal=[sun,leaf,vio,pond][n%4], b=2+Math.floor(rand(n,14)*4);
    if(n%8===0)star(p,x,y,b,pal[pal.length-1]);
    else {
      p.circle(x,y,b,pal[1]);
      p.dot(x-1,y-1,pal[pal.length-1]);
      if(b>3)p.dot(x+b-1,y,pal[2]);
    }
  }
}

function save(path,w,h,n,x,y,draw){
  const stride=w*n*4, bytes=new Uint8Array(stride*h);
  for(let i=0;i<n;i++){
    const f=createFrame(w,h);
    draw(painterFor(f).place(x,y),i,n);
    const pixels=composite(f,new Uint8ClampedArray(w*h*4));
    for(let j=0;j<h;j++)bytes.set(pixels.subarray(j*w*4,(j+1)*w*4),j*stride+i*w*4);
  }
  writeFileSync(path,encodePNG(w*n,h,bytes));
}

function strip(name,w,h,n,x,y,ms,draw){
  const file=name+'.png';
  save(resolve(skills,file),w,h,n,x,y,draw);
  meta[name]={file,frameSize:{width:w,height:h},origin:{x,y},frames:n,frameMs:ms};
}
strip('catalytic-flask',48,34,8,26,17,55,flask);
strip('catalytic-shatter',118,90,8,59,43,38,shatter);
strip('poison-catalysis',82,76,8,41,55,34,changed);
strip('catalytic-explosion',226,150,10,113,85,60,explode);
strip('elixir-bubbles',92,120,14,46,96,92,bubbles);
writeFileSync(resolve(skills,'alchemist-active-effects.json'),JSON.stringify(meta,null,2)+'\n');
for(const name of ['catalytic-reaction','experimental-elixir']){
  save(resolve(icons,name+'.png'),24,24,1,12,12,p=>{
    p.poly([[-10,-6],[-6,-10],[6,-10],[10,-6],[10,6],[6,10],[-6,10],[-10,6]],vio[0]);
    const elixir=name==='experimental-elixir';
    bottle(p,-2,0,elixir?.18:-.46,.83,elixir?leaf:vio);
    star(p,6,-5,4,elixir?sun[4]:vio[5]);
    star(p,7,4,2,sun[4]);
  });
}
