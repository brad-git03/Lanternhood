/** Export Dragon Fang and Dragon's Spirit effects with the PixelFX painter. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const lib = resolve(process.argv[2] ?? resolve(root, '../PIXELFX'));
const load = (file) => import(pathToFileURL(resolve(lib, file)).href);
const { createFrame, painterFor, composite, rand, hex } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const output = resolve(root, 'assets/characters/dragoon/modular/skills');
mkdirSync(output, { recursive: true });
const slate=['#181b3d','#29366a','#3d5293','#477cbb','#5ebce6','#a5eeff','#eeffff'].map(hex);
const shade=['#303564','#53519a','#756fc1','#a1b0f1'].map(hex);
const axes=[[1,1],[-1,1],[-1,-1],[1,-1]];
const tau=Math.PI*2;
const meta={};

function star(p,x,y,r,c=6) {
  p.poly([[x,y-r],[x+1,y-1],[x+r-1,y],[x+1,y+1],[x,y+r],[x-1,y+1],[x-r+1,y],[x-1,y-1]],slate[c]);
}

function spiral(p,i,count,r,spin) {
  const a=i*tau/count;
  for(let k=0;k<3;k++){
    const points=[];
    for(let j=0;j<30;j++){
      const t=j/29, b=a+k*tau/3+t*3.15;
      points.push([Math.cos(b)*r*(1-.43*t), Math.sin(b)*r*.35*(1-.43*t)-t*spin]);
    }
    p.polyline(points,slate[3+k%2]);
    p.polyline(points.slice(12).map(([x,y])=>[x,y-1]),slate[5]);
    for(let j=0;j<4;j++){
      const [x,y]=points[(j*7+i+k)%points.length];
      p.dot(x+(j-1)*2,y-3,slate[(j+k+i)%3===0?6:4]);
    }
  }
}

function charge(p,i,count) {
  const r=15-i*.91;
  spiral(p,i,count,r,14);
  star(p,0,-1,4+(i%3)+Math.floor(i*.33),6);
  if(i>4)star(p,-7,-9,3,5);
}

function ribbons(p,i,count) {
  spiral(p,i,count,18,22);
  star(p,0,-2,3+i%3,5);
}

function dragon(p,i,count,row) {
  const [sx,sy]=axes[row];
  const t=i/(count-1);
  const shapeScale=[.73,1,1.13,1.15,1.09,.96,.82,.65][i];
  const pt=(x,y) => [sx*(x*shapeScale),sy*x*.37+y*shapeScale];
  const poly=(points,c) => p.poly(points.map(([x,y])=>pt(x,y)),slate[Math.max(0,c-Math.max(0,i-4))]);
  const line=(points,c) => p.polyline(points.map(([x,y])=>pt(x,y)),slate[Math.max(0,c-Math.max(0,i-4))]);
  for(let j=0;j<11;j++){
    const y=(j-5)*4;
    const x=-22-rand(j,20)*37;
    poly([[x-15,y+(rand(j,15)-.5)*12],[x+18,y-2],[-13,y*.43],[-19,y*.45+4],[x+6,y+3]],j%3===0?3:2);
    if(j%2===0)line([[x-9,y],[x+12,y+1],[-19,y*.42+1]],5);
  }
  if(i<7){
    poly([[-28,8],[-20,-3],[-38,-14],[-27,-14],[-41,-27],[-18,-17],[-26,-28],
      [-9,-20],[-17,-35],[-2,-28],[7,-20],[18,-18],[24,-13],[37,-11],[43,-5],
      [44,0],[37,4],[26,3],[15,6],[29,12],[37,10],[36,17],[23,20],[14,18],
      [6,22],[-5,17],[-17,20],[-27,14]],1);
    poly([[-18,-12],[-30,-23],[-13,-17],[-6,-17],[-13,-30],[-5,-26],[4,-15],
      [15,-17],[23,-11],[37,-9],[41,-5],[34,-4],[25,-6],[18,-4],[12,2],[1,3],[-13,1]],4);
    poly([[-22,9],[-14,1],[-4,2],[4,-3],[13,-2],[12,7],[19,13],[31,15],[34,12],
      [34,16],[23,18],[14,15],[7,19],[-4,14],[-14,16]],3);
    poly([[1,-13],[12,-14],[20,-10],[13,-10],[9,-7],[3,-8],[-2,-9]],2);
    poly([[5,-11],[14,-12],[11,-8],[6,-8],[3,-9]],6);
    poly([[25,-7],[37,-7],[42,-4],[39,0],[32,0],[29,2],[27,-1],[23,1],[24,-3],[19,-2]],5);
    poly([[20,10],[25,13],[30,13],[28,9],[34,12],[32,15],[21,15],[16,11]],5);
    line([[-17,-29],[-2,-27],[5,-19],[16,-17],[23,-12],[35,-10],[40,-7]],6);
    line([[16,-7],[22,-8],[26,-7]],6);
    line([[-7,0],[-1,2],[-5,6],[-10,6]],5);
    line([[-17,6],[-11,9],[-15,12],[-20,11]],4);
  }
  for(let j=0;j<28;j++){
    if(i>5 && rand(j,16)<t*.6)continue;
    const [x,y]=pt(rand(j,56)*79-65,(rand(j,16)-.5)*(48+i*4));
    if(j%7===0 && i<6)star(p,x,y,3,5);
    else p.dot(x,y,slate[i<5?4+j%2:3]);
  }
}

function impact(p,i,count) {
  const t=i/(count-1);
  for(let j=0;j<24;j++){
    const a=j*tau/24+rand(j,18)*.18;
    const r=(12+t*31)*(.58+rand(j,7)*.5);
    const x=Math.cos(a)*r, y=Math.sin(a)*r*.68;
    if(i<6){
      p.poly([[x*.5,y*.5],[x*.79-2,y*.79+1],[x,y],[x*.83+1,y*.83-2]],slate[i<3?5:3]);
      if(j%3===0)star(p,x,y,3,i<4?6:5);
    } else if(j%3===0)p.dot(x,y,slate[3]);
  }
  if(i<4)star(p,0,0,[11,15,9,4][i]);
}

function wings(p,i,count,row) {
  const [sx,sy]=axes[row];
  const deploy=[.25,.49,.76,.94][i]??1;
  const pulse=Math.sin((i-4)*tau/(count-4));
  for(const side of [-sx,sx]){
    const far=side===-sx;
    const wide=deploy*(far?.77:1);
    const map=([x,y])=>[side*x*wide+sx*4, -35+y*(.52+deploy*.48)+(far?-5:4)+sy*x*.107+pulse*x*.045];
    const draw=(points,c)=>p.poly(points.map(map),slate[c]);
    const vein=(points,c)=>p.polyline(points.map(map),slate[c]);
    draw([[0,4],[10,-10],[21,-25],[37,-32],[61,-42],[77,-51],[70,-37],[68,-23],[61,-5],[57,-19],
      [48,-11],[40,4],[39,-9],[31,-5],[22,12],[20,2],[13,13],[5,17]],far?1:2);
    draw([[11,-10],[23,-23],[36,-29],[60,-39],[73,-47],[61,-28],[57,-20],[48,-12],
      [49,-23],[34,-18],[29,-9],[20,-3],[22,-12],[12,-4]],far?2:3);
    draw([[26,-17],[43,-24],[53,-30],[48,-19],[42,-16],[38,-7],[34,-13],[28,-7]],far?1:2);
    draw([[57,-21],[68,-36],[74,-47],[68,-32],[63,-21],[62,-11]],far?2:3);
    vein([[0,5],[12,-12],[23,-26],[44,-34],[61,-43],[76,-50]],far?4:5);
    vein([[15,-11],[27,-16],[43,-25],[60,-40]],4);
    vein([[25,-17],[42,-18],[55,-27],[65,-35]],far?3:4);
    vein([[36,-24],[42,-16],[40,-3]],far?3:4);
    vein([[48,-30],[57,-21],[61,-8]],4);
    vein([[6,8],[16,0],[24,-10],[33,-13]],far?3:4);
    const [x,y]=map([67,-41]);
    if(i%3===1)star(p,x,y,4,5);
  }
  for(let j=0;j<23;j++){
    const q=(i+j*3)%count/count;
    const x=(rand(j,17)-.5)*(46+48*q)*deploy, y=-5-q*(36+rand(j,54)*51);
    if(j%3===0){
      p.poly([[x-3,y],[x,y-3],[x+4,y-1],[x+1,y+3]],shade[j%4]);
      p.dot(x,y-1,slate[5]);
    } else p.dot(x,y,slate[3+j%2]);
  }
}

function strip(name,w,h,x,y,count,ms,draw,rows=1) {
  const stride=w*count*4, sheet=new Uint8Array(stride*h*rows);
  for(let row=0;row<rows;row++){
    for(let i=0;i<count;i++){
      const frame=createFrame(w,h);
      draw(painterFor(frame).place(x,y),i,count,row);
      const pixels=composite(frame,new Uint8ClampedArray(w*h*4));
      for(let j=0;j<h;j++)sheet.set(pixels.subarray(j*w*4,(j+1)*w*4),(row*h+j)*stride+i*w*4);
    }
  }
  writeFileSync(resolve(output,name+'.png'),encodePNG(w*count,h*rows,sheet));
  meta[name]={file:name+'.png',frameSize:{width:w,height:h},origin:{x,y},frames:count,frameMs:ms,rows};
}

strip('fang-charge',58,62,29,40,8,40,charge);
strip('fang-thrust',228,144,114,72,8,35,dragon,4);
strip('fang-impact',110,90,55,45,8,35,impact);
strip('spirit-wings',188,134,94,108,14,75,wings,4);
strip('spirit-ribbons',66,74,33,49,12,83,ribbons);
writeFileSync(resolve(output,'dragoon-active-effects.json'),JSON.stringify(meta,null,2)+'\n');

const icons=resolve(root,'assets/ui/skills/dragoon');
mkdirSync(icons,{recursive:true});
for(const name of ['dragon-fang','dragons-spirit']){
  const frame=createFrame(24,24);
  const p=painterFor(frame).place(12,12);
  p.poly([[-10,-6],[-6,-10],[6,-10],[10,-6],[10,6],[6,10],[-6,10],[-10,6]],slate[0]);
  if(name==='dragon-fang'){
    p.poly([[-8,4],[-5,0],[-7,-5],[-3,-3],[-4,-8],[2,-5],[4,-3],[8,-2],[9,1],[5,2],
      [3,1],[1,3],[6,4],[8,3],[6,6],[2,6],[-1,4],[-3,7],[-7,8]],slate[4]);
    p.polyline([[-4,-8],[2,-5],[4,-3],[8,-2],[9,1]],slate[6]);
    p.poly([[0,-2],[3,-3],[2,0],[0,0]],slate[0]);
    p.dot(2,-2,slate[6]);
  } else {
    for(const s of [-1,1]){
      p.poly([[0,4],[s*2,-4],[s*7,-6],[s*10,-8],[s*7,1],[s*6,-1],[s*3,4],[s*3,2],[s,7]],slate[4]);
      p.polyline([[0,3],[s*2,-4],[s*7,-6],[s*10,-8]],slate[6]);
    }
    star(p,0,5,3,6);
  }
  writeFileSync(resolve(icons,name+'.png'),encodePNG(24,24,composite(frame,new Uint8ClampedArray(24*24*4))));
}
