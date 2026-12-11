/** Build Guardian Angel and Killing Intent's skill sheets and icons with PixelFX. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const library = resolve(process.argv[2] ?? resolve(root, '../PIXELFX'));
const load = (file) => import(pathToFileURL(resolve(library, file)).href);
const { composite, createFrame, painterFor, rand, hex } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const gold=['#473645','#8c6552','#ca9759','#f3c879','#ffe9af','#fff9e4'].map(hex);
const green=['#18232e','#273a42','#325b48','#409861','#66f498','#b9ffc1','#f3fff0'].map(hex);
const steel=['#2c2941','#636988','#a18791','#e0eff1'].map(hex);
const smoke=['#1c192a','#29243a','#3a314b','#50465e'].map(hex);
const tau=Math.PI*2;

function star(p,x,y,n,c) {
  p.poly([[x,y-n],[x+1,y-1],[x+n-1,y],[x+1,y+1],[x,y+n],[x-1,y+1],[x-n+1,y],[x-1,y-1]],c);
}

function wings(p,i,row) {
  const sign=row===0||row===3?1:-1, rear=row>=2;
  const f=[.20,.42,.66,.85,.97][i]??1;
  const breath=i<5?0:Math.sin((i-5)*tau/9);
  for(const s of [-sign,sign]){
    const far=s!==sign, k=f*(far?.80:1);
    const pt=([x,y])=>[x*s*k,y*(.56+.44*f)+(far?-1:2)-breath*x*.04+(rear?1:-1)*sign*s*x*.09];
    const fill=(pts,c)=>p.poly(pts.map(pt),gold[c]);
    const line=(pts,c)=>p.polyline(pts.map(pt),gold[c]);
    fill([[0,3],[9,-9],[20,-19],[33,-24],[48,-30],[59,-38],[58,-28],[55,-19],[59,-24],
      [56,-13],[49,-6],[54,-10],[50,-1],[42,5],[38,10],[31,14],[26,16],[17,15],[10,13],[4,11]],0);
    fill([[3,3],[11,-7],[21,-17],[33,-22],[48,-28],[57,-35],[55,-25],[47,-15],[55,-21],[51,-12],
      [42,-4],[50,-8],[45,0],[36,7],[29,12],[23,14],[17,14],[12,12],[5,9]],far?2:3);
    fill([[8,2],[15,-9],[27,-17],[43,-23],[54,-31],[50,-23],[40,-15],[33,-13],
      [37,-18],[24,-13],[16,-8],[12,2]],far?3:4);
    const feathers=[
      [[25,-14],[38,-19],[54,-29],[49,-20],[41,-13],[33,-9]],
      [[22,-11],[35,-15],[51,-19],[46,-11],[37,-5],[29,-3]],
      [[19,-7],[31,-9],[47,-12],[42,-5],[33,1],[23,3]],
      [[15,-3],[27,-4],[42,-6],[36,2],[29,6],[18,7]],
      [[11,2],[22,1],[36,1],[29,7],[22,10],[13,11]],
    ];
    for(let j=0;j<feathers.length;j++){
      fill(feathers[j], far?3:(j%2?4:5));
      line([feathers[j][0],feathers[j][1],feathers[j][2]], far?4:5);
    }
    line([[2,3],[8,-6],[20,-17],[33,-22],[47,-27],[55,-33]],far?4:5);
    if(i===3||i===5||i===10){
      const [x,y]=pt([43,-22]);
      star(p,x,y,3,gold[5]);
    }
  }
}

function feathers(p,i) {
  for(let n=0;n<22;n++){
    const t=(i*3+n*7)%60/60;
    const x=(rand(n,73)-.5)*93+Math.sin(t*7+n)*7;
    const y=-71+t*(76+rand(n,31)*10);
    if(n%4===0){
      const s=Math.sin(t*7+n)>.1?1:-1;
      p.poly([[x-3*s,y-5],[x+2*s,y-3],[x+3*s,y],[x+1*s,y+4],[x-2*s,y+2]],gold[n%3?5:4]);
      p.polyline([[x-3*s,y-3],[x,y],[x+2*s,y+5]],gold[2]);
    }else if(n%5===0)star(p,x,y,2+(i+n)%2,gold[5]);
    else p.dot(x,y,gold[3+n%2]);
  }
}

function daggers(p,_,row) {
  const sx=row===0||row===3?1:-1;
  const rear=row>=2;
  const place=(hand, tip, bright)=>{
    const lo=Math.atan2(tip[1]-hand[1],tip[0]-hand[0]), d=Math.hypot(tip[0]-hand[0],tip[1]-hand[1]);
    const pt=([f,s])=>[hand[0]+f*Math.cos(lo)-s*Math.sin(lo),hand[1]+f*Math.sin(lo)+s*Math.cos(lo)];
    const fill=(shape,c)=>p.poly(shape.map(pt),c);
    fill([[-6,-2],[0,-2],[0,-5],[2,-5],[3,-3],[d-5,-3],[d,0],[d-4,2],[3,3],[2,5],[0,5],[0,2],[-6,2]],steel[0]);
    fill([[3,-2],[d-5,-2],[d,0],[d-5,1],[3,2]],green[bright?4:3]);
    fill([[3,-1],[d-6,-2],[d,0],[d-6,0],[3,1]],green[bright?6:5]);
    fill([[-5,-1],[-1,-1],[-1,1],[-5,1]],steel[2]);
    fill([[0,-4],[2,-4],[2,4],[0,4]],steel[3]);
  };
  place([5*sx,4],[-10*sx,-12+(rear?3:0)],false);
  place([-5*sx,4],[10*sx,-12+(rear?2:0)],true);
  star(p,0,-3,2,green[5]);
}

function smokePuff(p,x,y,s,i) {
  const pt=([a,b])=>[x+a*s,y+b*s];
  const fill=(ps,c)=>p.poly(ps.map(pt),smoke[c]);
  fill([[-10,3],[-8,-1],[-5,-1],[-5,-4],[0,-7],[4,-6],[5,-3],[9,-2],[11,1],[8,5],[4,6],[-3,5],[-8,6]],i>5?0:1);
  fill([[-6,2],[-3,-2],[-2,-4],[1,-5],[3,-4],[6,-3],[8,0],[3,0],[0,3],[-4,4]],i>5?1:2);
  fill([[-3,0],[-1,-4],[2,-4],[4,-3],[1,-1],[-1,1]],i>5?2:3);
}

function stance(p,i) {
  for(let j=0;j<16;j++){
    if(i>5 && rand(j,3)<(i-5)*.21)continue;
    const a=j*tau/16+i*.08,r=(11+i*3.4)*(.62+rand(j,46)*.42);
    const x=Math.cos(a)*r,y=Math.sin(a)*r*.49-rand(j,17)*i*3;
    smokePuff(p,x,y,(.8+rand(j,13)*.35)*(1-i*.049),i);
    if(j%4===0)star(p,x,y-5,3,green[i<5?4:3]);
    else p.dot(x,y-7,green[i<5?4:2]);
  }
  if(i<4){
    for(let j=0;j<27;j++){
      const a=j*tau/27,r=12+6*i;
      p.dot(Math.cos(a)*r,Math.sin(a)*r*.49,green[j%3===0?5:3]);
    }
  }
}

function hitSlash(p, i, row) {
  const east = row === 0 || row === 3 ? 1 : -1;
  const depth = row < 2 ? 1 : -1;
  const radius = [13, 23, 32, 40, 44, 47, 49][i];
  const width = [4, 9, 9, 7, 4, 2, 1][i];
  const turn = -.98 + i * .17;
  const pt = (angle, r) => {
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    return [east * x, y * .73 + depth * x * .28];
  };
  const band = (size, inset, color) => {
    const outer = [], inner = [];
    for (let j = 0; j <= 24; j++) {
      const t = j / 24;
      const a = turn + t * 2.24;
      const r = radius * (.87 + .13 * t) - inset;
      outer.push(pt(a, r));
      inner.push(pt(a, r - size * Math.sin(t * Math.PI)**.72));
    }
    p.poly(outer.concat(inner.reverse()), color);
  };
  band(width + 2, -1, green[i < 4 ? 2 : 1]);
  band(width, 0, green[i < 5 ? 3 : 2]);
  band(Math.max(1, width * .42), .6, green[i < 3 ? 5 : i < 5 ? 4 : 3]);
  if (i < 2) star(p, east * 4, -2, 3 + i, green[5]);
  for (let j = 0; j < 15; j++) {
    if (i > 3 && rand(j, 8) < (i - 3) * .21) continue;
    const [x, y] = pt(turn + rand(j, 15) * 2.45, radius * (.68 + rand(j, 16) * .41));
    if (i < 3 && j % 5 === 0) star(p, x, y, 2, green[4]);
    else p.dot(x, y, green[i < 4 ? 4 : 2]);
  }
}

function critical(p,i) {
  const r=[13,23,34,42,46,49,52,55][i];
  for(let j=0;j<25;j++){
    if(i>4&&rand(j,56)<(i-4)*.2)continue;
    const a=rand(j,31)*tau,l=r*(.35+rand(j,42)*.67);
    const x=Math.cos(a)*l,y=Math.sin(a)*l*.64;
    if(i<5)p.poly([[x*.28,y*.28],[x*.76-2,y*.75+1],[x,y],[x*.76+2,y*.75-2]],green[i<3?5:3]);
    else p.dot(x,y,green[3]);
  }
  if(i<6){
    const a=[-15,-21,-24,-28,-32,-35][i];
    p.poly([[a,13],[a*.34,1],[-a,-16],[-a*.4,-2],[4,1],[a*.33,9]],green[i<3?5:3]);
    p.poly([[a,-15],[a*.33,-9],[-a,17],[-a*.4,11],[-2,2],[a*.52,-5]],green[i<3?4:2]);
  }
  if(i<4)star(p,0,0,[10,16,12,5][i],green[6]);
}

const definitions={
  priest:[
    ['guardian-wings',136,90,14,4,[68,57],72,wings],
    ['guardian-feathers',122,114,15,1,[61,90],80,feathers],
  ],
  rogue:[
    ['intent-daggers',40,38,1,4,[20,21],75,daggers],
    ['intent-smoke',112,88,10,1,[56,63],56,stance],
    ['intent-hit-slash',112,106,7,4,[56,53],35,hitSlash],
    ['intent-critical',124,86,8,1,[62,43],38,critical],
  ],
};

function save(path,w,h,count,rows,pivot,draw) {
  const stride=w*count*4, rgba=new Uint8Array(stride*h*rows);
  for(let row=0;row<rows;row++){
    for(let i=0;i<count;i++){
      const f=createFrame(w,h);
      draw(painterFor(f).place(...pivot),i,row);
      const pixels=composite(f,new Uint8ClampedArray(w*h*4));
      for(let j=0;j<h;j++)rgba.set(pixels.subarray(j*w*4,(j+1)*w*4),(row*h+j)*stride+i*w*4);
    }
  }
  writeFileSync(path,encodePNG(w*count,h*rows,rgba));
}
for(const [troop,entries] of Object.entries(definitions)){
  const skill=troop==='priest'?'guardian-angel':'killing-intent';
  const relative=troop+'/modular/skills';
  const folder=resolve(root,'assets/characters',relative), icons=resolve(root,'assets/ui/skills',troop);
  mkdirSync(folder,{recursive:true});
  mkdirSync(icons,{recursive:true});
  const meta={};
  for(const [name,w,h,frames,rows,pivot,frameMs,draw] of entries){
    save(resolve(folder,name+'.png'),w,h,frames,rows,pivot,draw);
    const [x,y]=pivot;
    meta[name]={file:relative+'/'+name+'.png',frameSize:{width:w,height:h},origin:{x,y},frames,rows,frameMs};
  }
  writeFileSync(resolve(folder,skill+'.json'),JSON.stringify(meta,null,2)+'\n');
  save(resolve(icons,skill+'.png'),24,24,1,1,[12,12],p=>{
    const priest=troop==='priest', pal=priest?gold:green;
    p.poly([[-10,-6],[-6,-10],[6,-10],[10,-6],[10,6],[6,10],[-6,10],[-10,6]],pal[0]);
    for(const s of [-1,1]){
      if(priest){
        p.poly([[0,4],[s*2,-1],[s*9,-7],[s*9,-2],[s*7,1],[s*8,0],[s*6,4],[s*2,6]],pal[2]);
        p.polyline([[0,4],[s*4,-2],[s*9,-7]],pal[5]);
        p.polyline([[s*2,4],[s*6,0],[s*8,-2]],pal[4]);
      } else {
        p.poly([[s*6,7],[s*5,3],[-s*8,-7],[-s*7,-2],[s*3,4],[s*3,7]],pal[3]);
        p.polyline([[-s*8,-7],[-s*4,-2],[s*4,5]],pal[6]);
      }
    }
    star(p,0,priest?-3:0,3,pal[5]);
  });
}

