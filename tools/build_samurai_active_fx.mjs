/** Export Samurai active skill art using the PixelFX painter. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const library = resolve(process.argv[2] ?? resolve(root, '../PIXELFX'));
const load = (path) => import(pathToFileURL(resolve(library, path)).href);
const { composite, createFrame, painterFor, hex, rand } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const skills = resolve(root, 'assets/characters/samurai/modular/skills');
const icons = resolve(root, 'assets/ui/skills/samurai');
mkdirSync(skills, { recursive: true });
mkdirSync(icons, { recursive: true });

const red = ['#23182d','#4b2040','#872846','#bf3453','#ff5268','#ff8990','#ffe6ca'].map(hex);
const amber = ['#68333d','#b46448','#ffaf55','#ffdc87','#fff6ca'].map(hex);
const steel = ['#27223b','#596080','#a5b8cf','#e9f5f2'].map(hex);
const tau = Math.PI * 2;
const meta = {};

function star(p, x, y, size, color) {
  p.poly([[x,y-size],[x+1,y-1],[x+size-1,y],[x+1,y+1],[x,y+size],
    [x-1,y+1],[x-size+1,y],[x-1,y-1]], color);
}

function katana(p, hand, tip, bright) {
  const [x,y]=hand, [tx,ty]=tip;
  const a=Math.atan2(ty-y,tx-x), length=Math.hypot(tx-x,ty-y);
  const pt=(f,s)=>[x+f*Math.cos(a)-s*Math.sin(a),y+f*Math.sin(a)+s*Math.cos(a)];
  const draw=(points,color)=>p.poly(points.map(([f,s])=>pt(f,s)),color);
  draw([[-7,-2],[1,-2],[1,-4],[4,-4],[4,-2],[length-6,-2],[length,0],
    [length-4,2],[4,3],[4,5],[1,5],[1,2],[-7,2]],steel[0]);
  draw([[4,-1],[length-6,-1],[length,0],[length-5,1],[4,2]],steel[bright?3:2]);
  draw([[-6,-1],[0,-1],[0,1],[-6,1]],red[3]);
  draw([[1,-3],[3,-3],[3,4],[1,4]],amber[2]);
}

function guard(p, _i, _count, row) {
  const s=row===0||row===3?1:-1;
  const rear=row>=2;
  katana(p, [8*s,6],[-18*s,-17+(rear?3:0)],false);
  katana(p, [-8*s,7],[20*s,-16+(rear?3:0)],true);
  star(p,0,-2,3,amber[3]);
}

function sparks(p, i, count, gold) {
  const t=i/(count-1), palette=gold?amber:red.slice(2);
  for(let n=0;n<29;n++){
    if(i>4 && rand(n,12)<(i-4)*.16)continue;
    const a=rand(n,5)*tau, r=(11+t*35)*(.32+rand(n,13)*.68);
    const x=Math.cos(a)*r, y=Math.sin(a)*r*.65+10*t*t;
    const color=palette[Math.max(0,Math.min(4,4-Math.floor(i*.55)-n%2))];
    if(i<4)p.poly([[x*.48,y*.48],[x*.86+2,y*.86],[x,y],[x*.85,y*.85+2]],color);
    else p.dot(x,y,color);
    if(n%8===0&&i<5)star(p,x,y,3,color);
  }
  if(i<4)star(p,0,0,[9,13,8,4][i],palette[4]);
}

function crescent(p, x, y, size, tilt, width, bright) {
  const orient=([u,v])=>[x+u*Math.cos(tilt)-v*Math.sin(tilt),y+u*Math.sin(tilt)+v*Math.cos(tilt)];
  const shape=(w, dx, color)=>{
    const leading=[], trailing=[];
    for(let k=0;k<=28;k++){
      const t=k/28, v=(t-.5)*2;
      const u=size*(.48-.97*v*v) + dx;
      leading.push(orient([u,size*v]));
      trailing.push(orient([u-w*Math.sin(t*Math.PI)**.7,size*v]));
    }
    p.poly(leading.concat(trailing.reverse()),color);
  };
  shape(width+3,1,red[1]);
  shape(width,0,red[3]);
  shape(width*.64,-1,red[bright?5:4]);
  shape(Math.max(1,width*.20),0,red[bright?6:5]);
}

function reversal(p,i,count,row) {
  const side=row===0||row===3?1:-1;
  const high=row>=2?-1:1;
  for(let cut=0;cut<2;cut++){
    const f=i-cut*2;
    if(f<0||f>5)continue;
    const size=16+f*3;
    crescent(p,(cut?5:-4)*side,(cut?-3:4)*high,size,(cut?.75:-.72)*side+f*.09,
      Math.max(2,10-f*1.5),f<3);
  }
  for(let n=0;n<20;n++){
    const a=n*tau/20+rand(n,42)*.42, r=(14+i*3)*(.51+rand(n,9)*.51);
    const x=Math.cos(a)*r, y=Math.sin(a)*r*.77;
    if((n+i)%6===0&&i<4)star(p,x,y,3,red[5]);
    else p.dot(x,y,red[i<5?4:2]);
  }
}

function wave(p,i,count,side) {
  const depth=2*Math.sin(i*tau/count);
  crescent(p,5,i%2,23+depth,side*.43,8,true);
  crescent(p,-9,side*5,16+depth,side*.38,4,false);
  for(let n=0;n<21;n++){
    const x=-15-rand(n,27)*27;
    const y=(rand(n,11)-.5)*49;
    if((n+i)%7===0)star(p,x,y,2,red[5]);
    else p.dot(x,y,red[2+(n+i)%3]);
  }
}

function save(path, w, h, count, rows, pivot, draw) {
  const stride=w*count*4, data=new Uint8Array(stride*h*rows);
  for(let r=0;r<rows;r++){
    for(let i=0;i<count;i++){
      const frame=createFrame(w,h);
      draw(painterFor(frame).place(...pivot),i,count,r);
      const bytes=composite(frame,new Uint8ClampedArray(w*h*4));
      for(let y=0;y<h;y++)data.set(bytes.subarray(y*w*4,(y+1)*w*4),(r*h+y)*stride+i*w*4);
    }
  }
  writeFileSync(path,encodePNG(w*count,h*rows,data));
}

function strip(name,w,h,count,rows,pivot,ms,draw) {
  const file=name+'.png';
  save(resolve(skills,file),w,h,count,rows,pivot,draw);
  const [x,y]=pivot;
  meta[name]={ file, frameSize:{width:w,height:h}, origin:{x,y}, frames:count, rows, frameMs:ms };
}

strip('reversal-guard',56,46,1,4,[28,23],75,guard);
strip('reversal-sparks',112,82,8,1,[56,36],40,(p,i,n)=>sparks(p,i,n,true));
strip('reversal-slash',110,98,9,4,[55,49],45,reversal);
strip('scarlet-main',108,82,6,1,[63,41],48,(p,i,n)=>wave(p,i,n,1));
strip('scarlet-off',108,82,6,1,[63,41],48,(p,i,n)=>wave(p,i,n,-1));
strip('scarlet-impact',112,82,8,1,[56,36],38,(p,i,n)=>sparks(p,i,n,false));
writeFileSync(resolve(skills,'samurai-active-effects.json'),JSON.stringify(meta,null,2)+'\n');

for(const name of ['blade-reversal','scarlet-crescent']){
  save(resolve(icons,name+'.png'),24,24,1,1,[12,12],p=>{
    p.poly([[-10,-6],[-6,-10],[6,-10],[10,-6],[10,6],[6,10],[-6,10],[-10,6]],red[0]);
    if(name==='blade-reversal'){
      katana(p,[5,6],[-7,-7],false);
      katana(p,[-5,6],[7,-7],true);
      star(p,0,0,3,amber[4]);
    }else{
      crescent(p,-3,2,7,.43,4,true);
      crescent(p,3,-1,7,-.42,4,true);
      star(p,-7,4,2,red[4]);
    }
  });
}
