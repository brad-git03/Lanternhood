/** Build the Reaper's active skill VFX and 24px icons with PixelFX. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const lib = resolve(process.argv[2] ?? resolve(root, '../PIXELFX'));
const load = (path) => import(pathToFileURL(resolve(lib, path)).href);
const { createFrame, painterFor, composite, rand, hex } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const out = resolve(root, 'assets/characters/reaper/modular/skills');
mkdirSync(out, { recursive: true });

const red = ['#1d1525','#311932','#51223b','#802444','#b7354f','#f54b61','#ff8790','#ffe0ce'].map(hex);
const tau = Math.PI*2;
const axes = [[1,1],[-1,1],[-1,-1],[1,-1]];
const round = (x) => Math.round(x);
const mix = (a,b,t) => a+(b-a)*t;
const pt = (a,r,z = 0) => [Math.cos(a)*r,Math.sin(a)*r*.5-z];
const set = {};

function star(p,x,y,r,tone) {
  p.poly([[x,y-r],[x+1,y-1],[x+r-1,y],[x+1,y+1],[x,y+r],[x-1,y+1],[x-r+1,y],[x-1,y-1]],red[tone]);
}

function arc(p,r,a,span,tone,z=0) {
  const n=Math.max(5,Math.ceil(r*span/2));
  p.polyline(Array.from({length:n+1},(_,i)=>pt(a+span*i/n,r,z)),red[tone]);
}

function smoke(p,x,y,s,tone,flip=1) {
  const print = (points,c) => p.poly(points.map(([a,b])=>[x+a*s*flip,y+b*s]),red[c]);
  print([[-9,3],[-7,-1],[-4,-1],[-3,-5],[0,-7],[4,-6],[6,-3],[10,-1],[12,2],[7,4],[2,4],[-2,6],[-8,5]],tone);
  print([[-6,2],[-4,1],[-2,-3],[1,-5],[4,-4],[5,-1],[1,0],[-1,3]],tone+1);
  print([[0,-4],[2,-4],[4,-2],[1,-1],[-2,1],[-3,0]],tone+2);
}

function dissolve(p,i,count) {
  const t=i/(count-1);
  for(let j=0;j<11;j++){
    const a=j*tau/11+t*2.2;
    const r=9+t*(12+rand(j,23)*12);
    const [x,y]=pt(a,r,5+rand(j,17)*(15+t*30));
    if(t<.85 || j%3===0)smoke(p,x,y,(.45+rand(j,7)*.65)*(1-.54*t),t<.5?1:0,j%2?1:-1);
    if((i+j)%4===0)star(p,x+2,y-4,t<.55?3:2,t<.55?6:4);
  }
  if(i<5)arc(p,13+i*4,.3,5.2,Math.max(2,5-i));
}

function dash(p,i,count,row) {
  const [sx,sy]=axes[row];
  const t=i/(count-1);
  const at=(f,s,z)=>[sx*f-sy*s,(sy*f+sx*s)*.5-z];
  for(let j=12;j>=0;j--){
    const d=-j*(4+2*Math.sin(t*Math.PI))-rand(j,15)*8;
    const s=(rand(j,35)-.5)*30;
    const [x,y]=at(d,s,4+rand(j,6)*12);
    const b=j<4 ? 2 : j<9 ? 1 : 0;
    smoke(p,x,y,(j<5?.93:.65)*(1+.17*Math.sin(i*.62+j)),b,sx);
    if(j%2===0){
      const trail=at(d-12,s+3,3);
      p.polyline([trail,[x,y+2],at(d+4,s-2,6)],red[j<5?5:3]);
    }
  }
  const [x,y]=at(4,0,12);
  smoke(p,x,y,1.12,2,sx);
  star(p,x+sx*7,y,3+(i%3),6);
  for(let j=0;j<15;j++){
    const [px,py]=at(-rand(j,i+21)*69,(rand(j,16)-.5)*39,rand(j,56)*25);
    p.dot(px,py,red[j%4===0?6:4]);
  }
}

function blade(p,i,count) {
  const radii=[36,60,89,106,114,117,118,120,121,123];
  const r=radii[i];
  const a=-2.4+i*1.02;
  const span=[1.98,2.52,3.86,5.02,5.92,4.95,3.53,2.3,1.37,.82][i];
  const bands=[3,9,16,20,19,13,9,6,4,2];
  const n=Math.ceil(r*span/2);
  const ribbon=(thick,offset,color) => {
    const outer=[], inner=[];
    for(let j=0;j<=n;j++){
      const q=j/n;
      const angle=a+q*span;
      const width=Math.sin(Math.PI*q)**.67 * thick;
      const curl=r*(.85+.15*q)+Math.sin(3*angle)*1.7-offset;
      outer.push(pt(angle,curl,9+6*q));
      inner.push(pt(angle,curl-width,9+6*q));
    }
    p.poly(outer.concat(inner.reverse()),red[color]);
  };
  arc(p,r-3,.21,tau-.35,i<5?3:2);
  if(i>1)arc(p,r-10,.2+i*.15,4.3,i<7?4:2);
  ribbon(bands[i],0,i<5?2:1);
  ribbon(bands[i]*.71,2,i<6?4:3);
  ribbon(bands[i]*.49,3,i<5?5:i<8?4:2);
  ribbon(bands[i]*.17,5,i<4?7:i<7?6:4);
  if(i<4) {
    const [x,y]=pt(a+span*.81,r-7,14);
    star(p,x,y,7-i,7);
  }
  for(let j=0;j<45;j++){
    if(i>5 && rand(j,65)<(i-5)*.18)continue;
    const angle=a+rand(j,9)*span;
    const range=r*(.55+rand(j,75)*.49)+i*.48;
    const [x,y]=pt(angle,range,rand(j,41)*23);
    if(j%8===0 && i<6)star(p,x,y,3,6);
    else p.dot(x,y,red[i<4?5+j%2:i<7?4:3]);
  }
}

function skull(p,x,y,s,hot) {
  const shape=(points,c)=>p.poly(points.map(([a,b])=>[x+a*s,y+b*s]),red[c]);
  shape([[-8,-3],[-7,-7],[-4,-9],[4,-9],[8,-6],[9,-2],[8,2],[5,4],[5,7],[2,9],[-3,9],[-5,7],[-5,4],[-8,2]],1);
  shape([[-7,-3],[-6,-7],[-3,-8],[4,-8],[7,-5],[8,-1],[6,2],[4,3],[4,6],[1,8],[-2,8],[-4,6],[-4,3],[-7,1]],hot);
  shape([[-6,-4],[-4,-7],[1,-7],[4,-6],[4,-4],[0,-5],[-4,-4],[-6,-1]],Math.min(7,hot+2));
  shape([[-5,-2],[-2,-3],[-1,-2],[-2,1],[-5,1],[-6,0]],1);
  shape([[2,-2],[5,-3],[7,-2],[6,0],[3,1],[2,0]],1);
  shape([[0,1],[2,4],[-1,4]],2);
  shape([[-3,5],[3,5],[3,6],[-3,6]],2);
  p.dot(x-4*s,y-1*s,red[7]);
  p.dot(x+4*s,y-1*s,red[7]);
}

function rise(p,i,count) {
  const t=i/(count-1);
  for(let k=0;k<24;k++){
    const a=rand(k,31)*tau+t*.95;
    const [x,y]=pt(a,20+rand(k,73)*21,t*(12+rand(k,9)*47));
    if(k%6===0)smoke(p,x,y,.45+t*.44,1,k%2?1:-1);
    else if(k%7===0)star(p,x,y,t<.65?3:2,6);
    else p.dot(x,y,red[4+k%2]);
  }
  arc(p,22+i*2,t,.88*tau,5);
}

function aura(p,i,count) {
  const a=i*tau/count;
  for(let k=0;k<6;k++){
    arc(p,37+2*Math.sin(a+k),a+k*tau/6,.71,k%2?3:4);
    arc(p,32,a-k*tau/6,.5,2,-2);
  }
  for(let k=0;k<24;k++){
    const theta=k*tau/24;
    const z=(i+k*2)%count /count*(23+rand(k,7)*22);
    const [x,y]=pt(theta,31+rand(k,22)*11,z);
    if((k+i)%8===0)star(p,x,y,2,6);
    else p.dot(x,y,red[k%3?4:5]);
  }
  const orbit=[0,1,2].map(k=>a+k*tau/3).sort((x,y)=>Math.sin(x)-Math.sin(y));
  for(const theta of orbit){
    const front=(Math.sin(theta)+1)*.5;
    const [x,y]=pt(theta,35,29+Math.cos(theta*2)*3);
    arc(p,36,theta-.48,.4,3,29);
    skull(p,x,y,mix(.73,1,front),front>.52?5:4);
  }
}

function strip(name,w,h,x,y,count,ms,draw,rows=1) {
  const sheet = new Uint8Array(w*h*count*rows*4);
  const stride = w*count*4;
  for(let row=0;row<rows;row++){
    for(let i=0;i<count;i++){
      const frame=createFrame(w,h);
      draw(painterFor(frame).place(x,y),i,count,row);
      const data=composite(frame,new Uint8ClampedArray(w*h*4));
      for(let j=0;j<h;j++)sheet.set(data.subarray(j*w*4,(j+1)*w*4),(row*h+j)*stride+i*w*4);
    }
  }
  writeFileSync(resolve(out,name+'.png'),encodePNG(w*count,h*rows,sheet));
  set[name]={file:name+'.png',frameSize:{width:w,height:h},origin:{x,y},frames:count,frameMs:ms,rows};
}

strip('mist-dissolve',100,100,50,81,8,38,dissolve);
strip('mist-dash',224,142,112,73,10,38,dash,4);
strip('deaths-arrival',272,164,136,91,10,55,blade);
strip('blood-pact-rise',116,120,58,91,8,45,rise);
strip('blood-pact',116,108,58,80,12,83,aura);
writeFileSync(resolve(out,'reaper-active-effects.json'),JSON.stringify(set,null,2)+'\n');

const icons=resolve(root,'assets/ui/skills/reaper');
mkdirSync(icons,{recursive:true});
for(const name of ['deaths-arrival','blood-pact']){
  const frame=createFrame(24,24);
  const p=painterFor(frame).place(12,12);
  p.poly([[-10,-6],[-6,-10],[6,-10],[10,-6],[10,6],[6,10],[-6,10],[-10,6]],red[0]);
  if(name==='blood-pact'){
    arc(p,9,.12,3.04,5,-4);
    skull(p,0,-1,.85,5);
    star(p,7,-6,3,7);
  } else {
    p.poly([[-8,7],[-9,1],[-6,-5],[1,-8],[8,-5],[5,-6],[-1,-4],[-4,0],[-4,5],[2,5],[8,1],[7,5],[3,8],[-3,9]],red[4]);
    p.polyline([[-7,6],[-8,1],[-5,-5],[1,-7],[7,-5]],red[7]);
    star(p,4,3,4,6);
  }
  writeFileSync(resolve(icons,name+'.png'),encodePNG(24,24,composite(frame,new Uint8ClampedArray(24*24*4))));
}
