/** Export per-class directional retreat effects and 24px action icons using PixelFX. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const library = resolve(process.argv[2] ?? resolve(root, '../PIXELFX'));
const load = (path) => import(pathToFileURL(resolve(library, path)).href);
const { composite, createFrame, painterFor, hex, rand } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const rules = JSON.parse(readFileSync(resolve(root, 'src/sim/emergencyRetreats.config.json'), 'utf8'));
const skills = resolve(root, 'assets/fx/retreats');
const axes = [[1,1],[-1,1],[-1,-1],[1,-1]];
const tau = Math.PI * 2;
const amber = ['#38242b','#654135','#a06b43','#d99a59','#ffe1a2'].map(hex);

function star(p,x,y,s,c) {
  p.poly([[x,y-s],[x+1,y-1],[x+s-1,y],[x+1,y+1],[x,y+s],[x-1,y+1],[x-s+1,y],[x-1,y-1]],c);
}

function ring(p,r,a,span,c,h=0) {
  const n = Math.max(5,Math.ceil(r*span/2.5));
  p.polyline(Array.from({length:n+1},(_,i)=>{
    const b=a+span*i/n;
    return [Math.cos(b)*r,Math.sin(b)*r*.5-h];
  }),c);
}

function cloud(p,x,y,s,c) {
  const draw=(pts,col)=>p.poly(pts.map(([a,b])=>[x+a*s,y+b*s]),col);
  draw([[-9,1],[-6,-1],[-5,-5],[-1,-4],[1,-8],[5,-7],[7,-4],[8,-2],[11,0],
    [9,4],[5,6],[-2,5],[-7,5]],c[0]);
  draw([[-7,0],[-4,-4],[-1,-3],[1,-7],[4,-6],[6,-3],[7,-1],[4,1],[-1,1],[-3,3],[-6,3]],c[1]);
  draw([[-3,-2],[0,-3],[2,-5],[4,-4],[5,-2],[2,-1],[-1,1]],c[2]);
}

function note(p,x,y,c) {
  p.poly([[x-3,y],[x-2,y-2],[x+1,y-2],[x+1,y-8],[x+5,y-9],[x+5,y-5],
    [x+3,y-6],[x+3,y],[x+1,y+2],[x-2,y+2]],c);
}

function feather(p,x,y,c,s=1) {
  p.poly([[x-6*s,y+2],[x-2*s,y-2],[x+4*s,y-4],[x+5*s,y],[x+2*s,y+3],[x-4*s,y+5]],c[4]);
  p.polyline([[x-7*s,y+6],[x-2*s,y+3],[x+3*s,y-1]],c[2]);
}

function token(p,x,y,theme,c,j,i) {
  const s=i%2===0?1:-1;
  switch(theme){
    case 'notes': note(p,x,y,c[2+j%3]); break;
    case 'coins':
      p.poly([[x-3,y],[x-2,y-3],[x+2,y-3],[x+4,y],[x+2,y+3],[x-2,y+3]],c[1]);
      p.poly([[x-2,y],[x-1,y-2],[x+2,y-2],[x+3,y],[x+1,y+2],[x-1,y+2]],c[3]);
      p.dot(x,y-1,c[4]); break;
    case 'holy': feather(p,x,y,c,s); break;
    case 'leaves':
    case 'petals':
      p.poly([[x-3*s,y+2],[x-s,y-1],[x+3*s,y-4],[x+4*s,y],[x+2*s,y+2]],c[2+j%2]);
      p.dot(x,y,c[4]); break;
    case 'bubbles':
      p.circle(x,y,2+j%3,c[2+j%2]);
      p.dot(x-1,y-1,c[4]); break;
    case 'runes':
      p.polyline([[x-3,y],[x,y-4],[x+3,y],[x,y+4],[x-3,y]],c[3]);
      p.dot(x,y,c[4]); break;
    case 'shadow':
    case 'rapier':
    case 'wraith':
      p.polyline([[x-3*s,y+3],[x+s,y],[x+4*s,y-3]],c[2+j%3]); break;
    default: star(p,x,y,2+j%3,c[2+j%3]);
  }
}

function cross(p,x,y,scale,c) {
  p.poly([[x-2*scale,y-11*scale],[x+2*scale,y-11*scale],[x+2*scale,y-4*scale],
    [x+9*scale,y-4*scale],[x+9*scale,y],[x+2*scale,y],[x+2*scale,y+9*scale],
    [x-2*scale,y+9*scale],[x-2*scale,y],[x-9*scale,y],[x-9*scale,y-4*scale],
    [x-2*scale,y-4*scale]],c);
}

function glyph(p,theme,i,row,c) {
  const [sx,sy]=axes[row];
  const a=i*.34 + sx*.16;
  const r=16+i*3;
  if(theme==='arcane'||theme==='holy'||theme==='runes'){
    ring(p,r,a,tau-.13,c[3]);
    ring(p,r-4,-a,tau-.24,c[1]);
    for(let j=0;j<8;j++){
      const b=a+j*tau/8, x=Math.cos(b)*r,y=Math.sin(b)*r*.5;
      token(p,x,y,theme==='holy'?'runes':theme,c,j,i);
    }
    if(theme==='runes'){
      const diamond=[[0,-r*.5],[r*.78,0],[0,r*.5],[-r*.78,0],[0,-r*.5]];
      p.polyline(diamond,c[2]);
    }
    return;
  }
  if(theme==='notes'||theme==='leaves'||theme==='stomp'){
    ring(p,r,row*.37,tau*.80,c[3]);
    ring(p,r+5,row*.32+i*.18,tau*.38,c[1]);
  }
  if(theme==='muzzle'||theme==='bubbles'){
    const x=sx*17,y=sy*6;
    if(theme==='muzzle') {
      const length=15-i*1.1;
      p.poly([[x-3,y-4],[x+8*sx,y-5],[x+length*sx,y+5],[x+2*sx,y+2],[x-5,y+5]],c[3]);
      star(p,x,y,9-i,c[4]);
    } else {
      cloud(p,x,y,1.4,c);
      token(p,x+5,y-8,'bubbles',c,2,i);
      star(p,x-4,y-3,5-i*.4,c[4]);
    }
  }
}

function log(p,x,y,s) {
  p.poly([[x-13*s,y+1],[x-10*s,y-13],[x+10*s,y-16],[x+15*s,y-10],[x+12*s,y+2],[x-7*s,y+8]],amber[0]);
  p.poly([[x-10*s,y-11],[x+10*s,y-15],[x+13*s,y-8],[x+11*s,y+1],[x-8*s,y+5]],amber[2]);
  p.poly([[x+8*s,y-12],[x+12*s,y-11],[x+13*s,y-7],[x+10*s,y-3],[x+7*s,y-6]],amber[4]);
  p.polyline([[x-8*s,y-5],[x+8*s,y-9],[x+12*s,y-9]],amber[1]);
  p.polyline([[x-7*s,y+2],[x+6*s,y-2]],amber[1]);
}

function afterimage(p,theme,i,row,c) {
  const [sx,sy]=axes[row];
  const x=-sx*i,y=-2+sy*i*.55;
  const kind=theme==='wraith'?0:theme==='shadow'?1:2;
  const ink=c[i<3?kind+1:kind];
  const map=([u,v])=>[x+u*sx,y+v];
  const body=[[-12,-9],[-8,-18],[-6,-21],[-9,-29],[-5,-39],[4,-42],[10,-35],
    [7,-28],[4,-25],[8,-20],[11,-13],[8,-9],[11,-2],[5,1],[1,-7],[-2,-1],[-9,0],[-7,-9]];
  p.poly(body.map(map),ink);
  p.polyline([[-8,-19],[-6,-24],[-8,-31],[-4,-38],[4,-40],[8,-35]].map(map),c[i<2?3:2]);
  const shape=theme==='wraith'?[[2,-8],[17,-26],[13,-37],[22,-43],[26,-36]]
    : theme==='rapier'?[[2,-19],[14,-16],[28,-24],[33,-26]]:[[3,-17],[13,-15],[19,-20]];
  p.polyline(shape.map(map),c[i<2?3:2]);
}

function part(profile,phase,p,i,row,c) {
  const [sx,sy]=axes[row];
  const magic=profile.mode==='teleport';
  const theme=profile.theme;
  const trail=phase==='trail';
  const spread=(phase==='prepare'?15:phase==='land'?22:30)+i*3.4;
  if(phase==='prepare'){
    glyph(p,theme,i,row,c);
    if(theme==='lantern')star(p,sx*13,-24,4+i*.4,c[4]);
    if(theme==='wyvern'){
      p.polyline([[-sx*10,-31],[sx*4,-19],[sx*15,0]],c[4]);
      star(p,sx*15,0,3,c[3]);
    }
    if(magic && theme!=='log')star(p,sx*4,-21,3+i*.62,c[4]);
  }
  if(trail && ['shadow','wraith','rapier'].includes(theme))afterimage(p,theme,i,row,c);
  if(phase==='depart' && theme==='log' && i>1 && i<7)log(p,0,0,sx);
  if(phase==='depart' && (theme==='muzzle'||theme==='bubbles'))glyph(p,theme,i,row,c);
  if(magic && (phase==='depart'||phase==='land')){
    glyph(p,theme,i,row,c);
    if(theme==='holy'&&i<5){
      p.poly([[-8,0],[-15,-58],[13,-58],[7,1]],c[1]);
      p.poly([[-3,1],[-5,-57],[5,-57],[3,1]],c[3]);
      cross(p,0,-21,1.15,c[4]);
    }else if(theme!=='log'&&i<4)star(p,0,-19,[10,12,7,4][i],c[4]);
  }
  if((trail||phase==='depart')&&!magic){
    for(let j=0;j<9;j++){
      const z=(rand(j,77)-.4)*(profile.mode==='vault'?48:18);
      const x=-sx*(6+rand(j,15)*34+i*2);
      const y=sy*x*.24-z;
      p.poly([[x,y],[x+sx*11,y+sy*4],[x+sx*22,y+sy*7],
        [x+sx*10,y+2+sy*4]],c[(j+i)%3+1]);
      if(j%3===0)p.polyline([[x,y],[x+sx*14,y+sy*5]],c[4]);
    }
  }
  for(let j=0;j<25;j++){
    if(i>3&&rand(j,27)<(i-3)*.16)continue;
    const a=rand(j,14)*tau+i*.19;
    const r=spread*(.26+rand(j,20)*.7);
    const x=Math.cos(a)*r;
    const y=Math.sin(a)*r*.44-(phase==='prepare'?12:18)*rand(j,60)-i*rand(j,37)*3;
    if((theme==='log'||theme==='wraith'||theme==='shadow'||theme==='muzzle'||theme==='bubbles'||theme==='coins'||theme==='stomp') && j%3===0){
      cloud(p,x,y,(.36+rand(j,71)*.5)*(1-i*.05),c);
    } else if(j%4===0) token(p,x,y,theme,c,j,i);
    else p.dot(x,y,c[i<4?3+j%2:2]);
  }
}

function accent(profile,p,i,row,c) {
  const [sx]=axes[row];
  if(profile.theme==='wyvern'){
    for(const side of [-1,1]){
      const f=[.56,.78,.98,1,.87,.71][i];
      const pts=[[0,2],[8,-14],[20,-19],[35,-29],[30,-13],[25,-4],[23,-12],[17,-6],
        [13,3],[12,-3],[7,7]].map(([x,y])=>[x*side*f,y+(side===sx?1:4)]);
      p.poly(pts,c[1]);
      p.polyline(pts.slice(0,5),c[4]);
      p.polyline([pts[1],pts[5],pts[7]],c[3]);
    }
  }else{
    const shape=[[0,-17],[12,-11],[11,3],[6,11],[0,16],[-8,9],[-12,0],[-12,-11],[0,-17]];
    p.polyline(shape,c[i%3===0?4:3]);
    p.polyline(shape.map(([x,y])=>[x*.78,y*.77]),c[1]);
    if(profile.theme==='lantern'){
      p.poly([[-5,-6],[5,-6],[5,7],[-5,7]],c[2]);
      p.polyline([[-6,-7],[0,-11],[6,-7],[5,7],[-5,7],[-6,-7]],c[4]);
      star(p,0,1,3+i%2,c[4]);
    }else{
      cross(p,0,0,.60,c[3]);
    }
  }
}

function stream(p,i,row,c) {
  for(let j=0;j<6;j++){
    const y=(j-2.5)*3;
    const a=-50+i*5+j;
    const b=51-i*7-j;
    p.poly([[a,y],[a+16,y-2],[b-10,y-1],[b,y],[a+13,y+2]],c[1+j%3]);
  }
  for(let j=0;j<27;j++){
    const x=-51+rand(j,i+3)*102,y=(rand(j,91)-.5)*25;
    if(j%8===0 && i<5)star(p,x,y,3,c[4]);
    else p.dot(x,y,c[2+j%2]);
  }
}

function sheet(path,w,h,n,rows,pivot,draw) {
  const stride=w*n*4,sheet=new Uint8Array(stride*h*rows);
  for(let r=0;r<rows;r++){
    for(let i=0;i<n;i++){
      const cell=createFrame(w,h);
      draw(painterFor(cell).place(...pivot),i,r);
      const data=composite(cell,new Uint8ClampedArray(w*h*4));
      for(let y=0;y<h;y++)sheet.set(data.subarray(y*w*4,(y+1)*w*4),(r*h+y)*stride+i*w*4);
    }
  }
  writeFileSync(path,encodePNG(w*n,h*rows,sheet));
}

const meta={};
for(const [troop,rule] of Object.entries(rules)){
  const c=rule.palette.map(hex);
  const folder=resolve(skills,rule.id);
  const icons=resolve(root,'assets/ui/skills',troop==='warden'?'lantern-warden':troop);
  mkdirSync(folder,{recursive:true});
  mkdirSync(icons,{recursive:true});
  const record={};
  const add=(name,w,h,frames,rows,origin,frameMs,draw)=>{
    sheet(resolve(folder,name+'.png'),w,h,frames,rows,origin,draw);
    const [x,y]=origin;
    record[name]={file:rule.id+'/'+name+'.png',frameSize:{width:w,height:h},origin:{x,y},frames,frameMs,rows};
  };
  for(const phase of ['prepare','depart','trail','land']){
    if(phase==='trail'&&rule.mode==='teleport')continue;
    const frames=rule.theme==='log'&&phase==='depart'?9:7;
    const frameMs=rule.theme==='log'&&phase==='depart'?95:phase==='prepare'?39:52;
    add(phase,146,124,frames,4,[73,77],frameMs,(p,i,row)=>part(rule,phase,p,i,row,c));
  }
  if(rule.mode==='teleport')add('link',128,48,7,1,[64,24],36,(p,i,row)=>stream(p,i,row,c));
  if(['lantern','shield','wyvern'].includes(rule.theme))add('accent',86,72,6,4,[43,46],65,(p,i,row)=>accent(rule,p,i,row,c));
  meta[rule.id]=record;
  sheet(resolve(icons,'escape-'+rule.id+'.png'),24,24,1,1,[12,12],p=>{
    p.poly([[-10,-6],[-6,-10],[6,-10],[10,-6],[10,6],[6,10],[-6,10],[-10,6]],c[0]);
    p.poly([[-8,0],[-1,-6],[-2,-2],[7,-4],[9,-1],[-2,2],[-1,6]],c[2]);
    p.polyline([[-8,0],[-1,-6],[-2,-2],[7,-4]],c[4]);
    token(p,4,5,rule.theme,c,2,0);
  });
}
writeFileSync(resolve(skills,'effects.json'),JSON.stringify(meta,null,2)+'\n');
console.log('Exported retreat effects for '+Object.keys(meta).length+' classes.');

