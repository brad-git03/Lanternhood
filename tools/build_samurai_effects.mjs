import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const library = resolve(process.argv[2] ?? '../PIXELFX');
const load = (path) => import(pathToFileURL(resolve(library, path)).href);
const { createFx, createFrame, composite, Rng, ease, hex, TAU } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const kit = fileURLToPath(new URL('../assets/characters/samurai/modular/', import.meta.url));
const out = resolve(kit, 'skills');
const source = resolve(kit, '..', 'source');
mkdirSync(out, {recursive:true});
copyFileSync(resolve(library,'LICENSE'),resolve(out,'PIXELFX-LICENSE.txt'));
const glyph = JSON.parse(readFileSync(resolve(source,'kanji-mask.json'),'utf8'));
const dashBody = JSON.parse(readFileSync(resolve(source,'dash-silhouette.json'),'utf8'));
const facings = ['se','sw','nw','ne'];
const [ink, oxblood, red, rose, silver, white, gold, violet] =
  ['#1c1520','#531e35','#bc3151','#f47085','#b8c1d3','#fff5f2','#ffe0a0','#6f466a'].map(hex);
const clamp = n => Math.min(1, Math.max(0,n));
const rng = new Rng(219);
const pixels = Array.from({length:28},()=>({
  angle:rng.range(0,TAU),speed:rng.range(11,54),sway:rng.range(-1,1),phase:rng.range(0,1),
}));

function ellipse(p, x, y, radius, ratio, alpha, color, from=0, to=TAU, tilt=0, thick=1) {
  for (let a=from;a<to;a+=0.035) {
    const u=Math.cos(a)*radius;
    const v=Math.sin(a)*radius;
    p.dot(x+u,y+v*ratio+u*tilt,color,alpha);
    if(thick>1) p.dot(x+u,y+v*ratio+u*tilt+1,color,alpha*0.62);
  }
}

function spark(p, x, y, length, color, alpha, angle=0) {
  const vx=Math.cos(angle),vy=Math.sin(angle);
  p.line(x-vx*length,y-vy*length,x+vx*length,y+vy*length,color,alpha);
  p.line(x+vy*length*0.55,y-vx*length*0.55,x-vy*length*0.55,y+vx*length*0.55,white,alpha);
  p.dot(x,y,white,alpha);
}

function bladeArc(p, age, side) {
  const amount=ease.outCubic(clamp((age+24)/99));
  const fade=(1-clamp((age-57)/240))**1.75;
  const begin=-1.28;
  const end=begin+2.95*amount;
  for(let a=begin;a<end;a+=0.035){
    const point=clamp((end-a)/1.2);
    const width=Math.max(1,6*point*(1-clamp((age-90)/220)));
    for(let b=0;b<width;b++) {
      const r=30-b;
      const x=Math.cos(a)*r-11;
      const y=(Math.sin(a)*r*.69)*side+x*.24;
      p.dot(x,y,b===0?white:b<2?silver:b<4?rose:red,fade*(0.61+0.39*point));
    }
  }
  for(const s of pixels.slice(0,4)) {
    const u=clamp((age-22)/260);
    if(u<=0) continue;
    const x=15+Math.cos(s.angle)*s.speed*.55*u;
    const y=-3+Math.sin(s.angle)*s.speed*.46*u;
    spark(p,x,y,Math.max(1,4*(1-u)),gold,(1-u)**1.2,s.angle);
  }
}

const tripleTimes=[0,100,200];
function tripleSweep(p,t,options) {
  for(const [i,start] of tripleTimes.entries()){
    const age=t-start;
    if(age<0 || age>=320) continue;
    const k=age/320;
    const fade=(1-k)**1.45;
    const shift=[-.073,.04,-.018][i];
    const dir=options.facing==='sw'||options.facing==='nw'?-1:1;
    const phase=dir*(i*.9+age*.015);
    const ratio=.45-i*.027;
    const r=47+i*3+12*ease.outCubic(k);
    for(let a=0;a<TAU;a+=.024){
      const tear=Math.sin(a*7+phase)*Math.sin(a*2-phase);
      if(k>.28 && tear<-.68+k*.26) continue;
      const y=Math.sin(a)*r*ratio+Math.cos(a)*r*shift-3;
      const x=Math.cos(a)*r;
      p.dot(x,y,age<80&&tear>-.15?white:rose,fade);
      p.dot(x*.964,y*.965+1,red,fade);
      if(tear>.16){
        p.dot(x*.927,y*.937+1,oxblood,fade);
        p.dot(x*.89,y*.9+2,oxblood,fade*.6);
      }
    }
    for(const s of pixels.slice(i*7,i*7+7)){
      const a=s.angle+phase*.12;
      const x=Math.cos(a)*(r+k*s.speed*.26);
      const y=Math.sin(a)*r*.46-k*14-4;
      p.dot(x,y,rose,fade);
      p.dot(x+1,y+1,red,fade*.72);
    }
  }
}

function tripleContact(p,t){
  const k=t/175;
  spark(p,0,-3,13*(1-k),rose,(1-k)**2,.74);
  spark(p,0,-3,11*(1-k),silver,(1-k)**2,-.74);
  for(const s of pixels.slice(0,5)) p.dot(Math.cos(s.angle)*k*s.speed*.5,-3+Math.sin(s.angle)*k*19,white,(1-k)*.9);
}

function markGround(p,t){
  const phase=t/1000*TAU;
  const breath=.48+.19*Math.sin(phase);
  ellipse(p,0,0,24,.5,breath,red,0,TAU,0,2);
  ellipse(p,0,0,20,.5,breath*.8,violet);
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    const x=Math.cos(a)*21,y=Math.sin(a)*10;
    p.line(x,y,x*.81,y*.81,rose,breath*(.75+.2*Math.sin(phase+i)));
  }
  p.line(-13,0,0,-6,oxblood,breath);
  p.line(0,-6,13,0,rose,breath);
  p.line(13,0,0,6,oxblood,breath);
  p.line(0,6,-13,0,oxblood,breath);
}

function markSkull(p,t){
  const breath=.73+.18*Math.sin(t*TAU/1000);
  const skull=['..####..','.######.','########','##.##.##','###..###','.######.','..####..','..#.#...'];
  for (const [y,row] of skull.entries()) for (const [x,value] of [...row].entries()) {
    if(value==='#'){
      for(let v=0;v<2;v++)for(let u=0;u<2;u++){
        p.dot((x-4)*2+u,(y-4)*2+v,y<2?rose:y<5?red:oxblood,breath);
      }
    }
  }
  ellipse(p,0,0,13,1,breath*.65,violet);
  for (const x of [-10,10]) p.line(x,-11,x*.64,-7,red,breath);
  p.glow(0,0,13,red,breath*.18);
}

function charge(p,t,options){
  const phase=t*TAU/1000;
  for(let i=0;i<3;i++){
    const radius=23-i*4;
    const arc=phase*(i===1?-1:1)+i*TAU/3;
    ellipse(p,0,-2-i*5,radius,.42,.52-i*.12,i===0?red:oxblood,arc,arc+2.35,-.08,2);
    ellipse(p,0,-2-i*5,radius-2,.42,.6,rose,arc+1.61,arc+2.31,-.08);
  }
  for(const s of pixels.slice(0,8)){
    const u=(t/1000+s.phase)%1;
    const x=Math.cos(s.angle+phase)*25,z=Math.sin(s.angle+phase)*10-u*19;
    p.dot(x,z,u<.4?rose:oxblood,Math.sin(u*Math.PI)*.88);
  }
}

function bladeGlint(p,t){
  const brightness=(.5+.5*Math.sin(t*TAU/1000))**7;
  spark(p,0,0,6+7*brightness,gold,.45+brightness*.55,.37);
  p.glow(0,0,11,gold,brightness*.29);
}

function targetLine(p,t){
  for(let x=-22;x<22;x++){
    const phase=(x+t*.033+100)%11;
    p.dot(x,0,phase<3?red:oxblood,phase<3?.78:.58);
    if(phase<2) p.dot(x,1,rose,.42);
  }
}

const iaidoTimes=[0,90,180];
function iaidoCuts(p,t,options){
  const sign=options.facing==='sw'||options.facing==='nw'?-1:1;
  for(const [i,start] of iaidoTimes.entries()) {
    const age=t-start;
    if(age<0 || age>=170) continue;
    const k=age/170;
    const live=(1-k)**1.8;
    const paths=[[[-29,-17],[32,-23]],[ [31,-22],[-28,21] ],[[-29,21],[30,16]]];
    const [a,b]=paths[i];
    const power=ease.outCubic(clamp((age+8)/40));
    for(let glow=-2;glow<=2;glow++){
      p.line(a[0]*sign,a[1]+glow,(a[0]+(b[0]-a[0])*power)*sign,a[1]+(b[1]-a[1])*power+glow,
        glow===0?white:Math.abs(glow)===1?rose:red,live);
    }
    const x=(a[0]+(b[0]-a[0])*power)*sign,y=a[1]+(b[1]-a[1])*power;
    p.glow(x,y,19,red,live*.39);
    spark(p,x,y,5*(1-k),gold,live,i*.7);
  }
}

function kanji(p,t) {
  const u=t/760;
  const settle=26*(1-ease.outCubic(clamp(t/90)));
  const fade=1-clamp((t-355)/355);
  const w=glyph.rows[0].length, h=glyph.rows.length;
  const breakage=clamp((t-248)/460);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    if(glyph.rows[y][x]!=='#') continue;
    const fissure=Math.abs((x+((y%9)-4)*.43)-w*.53);
    if(breakage>0 && fissure<breakage*2.3) continue;
    const drag=(x>w/2?1:-1)*breakage*5;
    const dx=x-w/2+drag,dy=y-h/2-settle+breakage*(x<w/2?4:12);
    p.dot(dx+1,dy+2,ink,fade);
    p.dot(dx,dy,t<195?white:red,fade);
    if((y+x)%6<2) p.dot(dx,dy,t<250?rose:oxblood,fade*.8);
  }
  p.glow(0,-settle,42,red,(1-u)*.42);
  for(const s of pixels){
    const k=clamp((t-210-s.phase*150)/450);
    if(k<=0||k>=1) continue;
    const x=Math.cos(s.angle)*(23+s.speed*k*.85);
    const y=Math.sin(s.angle)*(19+s.speed*k*.7)+k*8;
    p.line(x,y,x+s.sway*3,y+2,s.speed>31?red:ink,(1-k)*fade);
    p.dot(x,y-1,rose,(1-k)*fade);
  }
}

function groundFlash(p,t){
  const k=t/240;
  const opacity=(1-k)**2;
  const r=10+29*ease.outCubic(k);
  for(let y=-Math.round(r/2);y<=r/2;y++){
    const half=Math.sqrt(Math.max(0,r*r-4*y*y));
    p.line(-half,y,half,y,ink,opacity*.68);
  }
  ellipse(p,0,0,r,.5,opacity*.75,red,0,TAU,0,2);
  ellipse(p,0,0,r*.69,.5,opacity*.28,rose);
}

function rhythm(p,t){
  const phase=t*TAU/1000;
  for(let i=0;i<3;i++){
    const a=phase+i*TAU/3;
    ellipse(p,0,0,7+i*1.4,.55,.65,i===0?silver:rose,a-.63,a+.22,-.14);
    p.dot(Math.cos(a)*9,Math.sin(a)*4,white,.68);
  }
}

function heartseeker(p,t){
  const u=t/380;
  const k=(1-u)**1.7;
  const reach=28+13*ease.outCubic(u);
  for(const [offset,color] of [[-2,rose],[-1,red],[0,ink],[1,ink],[2,oxblood]]){
    p.line(-reach,offset,reach,offset,color,k);
  }
  for(const s of pixels.slice(0,8)){
    const x=Math.cos(s.angle)*(9+u*s.speed*.72);
    const y=Math.sin(s.angle)*(3+u*18);
    spark(p,x,y,3*(1-u),s.speed>31?white:gold,k,s.angle);
  }
}

function afterimage(p,t,options){
  const fade=(1-t/180)**1.4*.73;
  for(const [x,y,light] of dashBody[options.facing]){
    p.dot(x,y,light>165?rose:light>80?oxblood:ink,fade);
  }
}

const manifest={
  character:'samurai', source:'PIXELFX', tileSize:{width:64,height:32},
  rowOrder:facings, frameIndex:'directionIndex * rowsPerDirection * columns + localFrame', effects:{},
};
function save(id,draw,w,h,origin,ms,count,attachTo,{loop=false,directional=false,...extra}={}){
  const rows=directional?facings:['all'];
  const columns=Math.min(count,8);
  const rowsPerDirection=Math.ceil(count/columns);
  const width=w*columns;
  const height=h*rowsPerDirection*rows.length;
  const image=new Uint8Array(width*height*4);
  for(const [r,facing] of rows.entries()){
    const left=facing==='nw'||facing==='sw';
    const rear=facing==='nw'||facing==='ne';
    const instance=createFx({meta:{duration:count*ms/1000,loop},draw:(p,t,o)=>draw(p,Math.round(t*1000),o)},
      {x:origin[0],y:origin[1],facing,rear,left,flip:extra.mirrorWest===true&&left});
    for(let i=0;i<count;i++){
      if(i>0) instance.update(ms/1000);
      const frame=createFrame(w,h);
      if(loop||i<count-1) instance.draw(frame);
      const rgba=composite(frame,new Uint8ClampedArray(w*h*4));
      if(!loop){
        const fade=clamp((count-1-i)/3);
        for(let a=3;a<rgba.length;a+=4) rgba[a]*=fade;
      }
      const tileY=(r*rowsPerDirection+Math.floor(i/columns))*h;
      const tileX=i%columns*w;
      for(let line=0;line<h;line++)image.set(rgba.subarray(line*w*4,(line+1)*w*4),((tileY+line)*width+tileX)*4);
    }
  }
  const file=id+'.png';
  writeFileSync(resolve(out,file),encodePNG(width,height,image));
  manifest.effects[id]={file,source:'PIXELFX painter',frameSize:{width:w,height:h},frames:count,columns,rowsPerDirection,
    rowOrder:rows,durationMs:Array(count).fill(ms),playback:loop?'loop':'once',origin:{x:origin[0],y:origin[1]},attachTo,...extra};
}

save('basic-slash-main',(p,t,o)=>bladeArc(p,t,o.rear?-1:1),92,80,[46,40],25,14,'target-hit-point',{directional:true,mirrorWest:true,steelSparkCount:4});
save('basic-slash-off',(p,t,o)=>bladeArc(p,t,o.rear?1:-1),92,80,[46,40],25,14,'target-hit-point',{directional:true,mirrorWest:true,steelSparkCount:4});
save('triple-slash-rings',tripleSweep,146,86,[73,44],25,23,'actor-ground',{directional:true,hitOffsetsMs:tripleTimes,footprintTiles:[2,2],groundFootprintPx:[128,64]});
save('triple-cross-hit',tripleContact,64,54,[32,29],25,9,'target-hit-point');
save('death-mark-seal',markGround,62,40,[31,20],40,25,'target-ground',{loop:true});
save('death-mark-skull',markSkull,46,46,[23,23],40,25,'target-chest',{loop:true});
save('iaido-charge-vortex',charge,84,74,[42,49],40,25,'actor-ground',{loop:true});
save('iaido-blade-glint',bladeGlint,40,36,[20,18],40,25,'blade-edge',{loop:true,rotateTo:'weapon direction'});
save('iaido-target-line',targetLine,52,16,[26,8],40,25,'line-between-actors',{loop:true,stretchBetween:['actor-ground','target-ground']});
save('iaido-afterimage',afterimage,120,94,[60,73],30,7,'dash-path',{directional:true,positions:[0.18,0.44,0.7]});
save('iaido-z-slashes',iaidoCuts,100,80,[50,40],30,14,'target-hit-point',{directional:true,hitOffsetsMs:iaidoTimes});
save('iaido-ground-flash',groundFlash,100,58,[50,29],25,11,'target-ground',{afterLastHit:true});
save('iaido-kanji',kanji,148,144,[74,85],25,33,'target-above-head',{text:glyph.text,afterLastHit:true});
save('rhythm-wrist-ribbons',rhythm,32,26,[16,13],40,25,'both-grips',{loop:true,maximumStacks:5,playbackRatePerStackPct:15});
save('heartseeker-cut',heartseeker,105,66,[52,33],25,17,'target-mark');

writeFileSync(resolve(out,'effects.json'),JSON.stringify(manifest,null,2)+'\n');
console.log('Exported',Object.keys(manifest.effects).length,'Samurai PIXELFX sheets.');

