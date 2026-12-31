import {read} from './donor.mjs'
import {renderPart as draw,palette} from './art.mjs'
import fs from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const {acts,ms,images}=read(process.argv[2]||'../2DGAME-SPRITEFACTORY/CH1_RG')
const out='assets/monsters/seraph-lancer/ch1-prototype/'
fs.mkdirSync(out,{recursive:true})
const N=320,X=160,Y=164, size=N
// Material ramps by SPR palette slot
const map=Array(256).fill(1)
for(const [start,ramp] of Object.entries({1:[18],8:[17,16,14,14,13,13,12,12],19:[9,8,3,2,1],24:[11,7,7,6,5,4,3,2],36:[5,4,3,2],40:[18,11,11,10,10,9,9,8],52:[5,4,3,2],56:[11,7,6,5,4,3,2,1],72:[11,7,6,5,4,3,2,1]}))map.splice(+start,ramp.length,...ramp)
function pose(a,rear,i){
 const pixels=Buffer.alloc(N*N),layers=a.layers.filter(l=>!l.type),b=layers[0]
 if(!b)return {pixels,alpha:0}
 const angle=b.rot>180?b.rot-360:b.rot,rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad)
 const at=(x,y)=>[X+b.x+x*c-y*s,Y+b.y+x*s+y*c]
 function sprite(l,fx=false){
  const {w,h,data}=images[l.id]
  const r=l.rot*Math.PI/180,C=Math.cos(r),S=Math.sin(r)
  for(let y=-80;y<=80;y++)for(let x=-80;x<=80;x++){
   let u=Math.round((x*C+y*S)*(l.flip?-1:1)/l.sx+(w-1)/2),v=Math.round((y*C-x*S)/l.sy+(h-1)/2)
   if(u<0||u>=w||v<0||v>=h)continue
   let k=data[v*w+u]
   if(k)pixels[(Y+l.y+y)*N+X+l.x+x]=fx? k<10?18:16:map[k]
  }
 }
 const id=b.id,fallen=id===66||id===69
 const neck={14:3,15:4,16:2,17:4,18:4,19:1,20:1,21:1,27:-2,28:-3,29:-1,31:-4,33:12,34:14,35:13,36:10,47:-1,48:-3,49:-4,50:4,51:6,52:6,53:-2,64:-7,65:-10,67:-11,68:-14}[id]??1
 const head=fallen?(rear?at(-30,15):at(-19,-25)):at(neck, -images[id].h/2-5)
 const tilt=fallen?(rear?-112:-55):angle+(id>=64?-10:id>=33&&id<=36?13:0)
 const wing=(far=false)=>{
 let chest=fallen?at(-6,rear?2:-9):at(neck+(far?3:-5),-images[id].h/2+13)
 let bend=fallen?(rear?-135:12):angle+(far?-1:1)*((id>=33&&id<=36||id>=50&&id<=53)?42:id>=64?23:6+3*Math.sin(i*2*Math.PI/(id<12?6:8)))
 draw({chest,rear},{pixels,size,part:'wing',angle:bend,scale:1.55,far})
 }
 if(!rear||fallen)wing()
 sprite(b)
 if(rear&&!fallen){wing(true);wing()}
 draw({head,rear:rear&&!fallen,lag:tilt+(id>=33&&id<=36?6:0)},{pixels,size,part:'helm',scale:1.75,angle:tilt})
 for(const l of layers.slice(1)){
   if(l.id===id)continue
   if([44,45,46,61,62,63].includes(l.id)){sprite(l,true);continue}
   const {w,h}=images[l.id]
   const sign=[12,41,42,43].includes(l.id)?1:-1
   const dx=(w-3)/2,dy=l.id===40?-1:sign*(h-3)/2
   let tip=[X+l.x+dx,Y+l.y+dy],butt=[X+l.x-dx,Y+l.y-dy]
   draw({tip,butt,pitch:Math.atan2(dy,dx)*180/Math.PI},{pixels,size,part:'weapon',scale:1.35})
   // Weapon holes in the source encode the exact hand sockets along the shaft.
   const sockets={12:[36],13:[38],37:[17,30],38:[18,29],39:[18,29],40:[28,48],41:[13],42:[13],43:[15],54:[41],55:[38,53],56:[36,51],57:[28,54],58:[11,31],59:[10,31],60:[27,54]}
   for(const k of sockets[l.id].slice().reverse()){
    const t=(k-1)/(Math.max(w,h)-3)
    const lead=[butt[0]+2*dx*t,butt[1]+2*dy*t]
    const chest=rear&&l.id>=57?at(neck+(k>20?7:-7),-13):null
    draw({lead,chest},{pixels,size,part:'glove',scale:1.28})
   }
 }
 return {pixels,alpha:Math.min(255,Math.round((b.color>>>24)*255/150))}
}
const clips={}
for(const [name,group] of Object.entries({idle:0,walk:1,attack:2,death:4,hit:3})){
 const rows=[7,5].map((d,j)=>acts[group*8+d].map((a,i)=>pose(a,!!j,i)))
 clips[name]={rows,delay:ms[group*8+7]}
}
function render(frames,cols,w,h,ax,ay,bg=false){
 const width=w*cols,height=h*Math.ceil(frames.length/cols),buf=Buffer.alloc(width*height*4)
 frames.forEach(({pixels,alpha},j)=>{
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const idx=pixels[(Y+y-ay)*N+X+x-ax],offset=((Math.floor(j/cols)*h+y)*width+j%cols*w+x)*4
 if(idx&&alpha){buf.set(palette[idx],offset);buf[offset+3]=alpha}
 }})
 const img=sharp(buf,{raw:{width,height,channels:4}})
 return bg?img.flatten({background:'#232437'}):img
}
for(let r=0;r<2;r++){
 let frames=Object.values(clips).flatMap(({rows},i)=>rows[r].slice(0,[0,8,8,16][i]))
 await render(frames,8,224,184,84,132,true).png().toFile(out+'poses'+r+'.png')
}
const W=240,H=192,ax=90,ay=136
const manifest={cell:[W,H],anchor:[ax,ay],rows:['SE','NE'],clips:{}}
for(let [name,{rows,delay}] of Object.entries(clips)){
 const n=rows[0].length
 manifest.clips[name]={frames:n,frameMs:delay,loop:['idle','walk'].includes(name)}
 for(const {pixels} of rows.flat())for(let k=0;k<pixels.length;k++)if(pixels[k]){
  const x=k%N-X+ax,y=Math.floor(k/N)-Y+ay
  assert(x>0&&y>0&&x<W-1&&y<H-1,[name,x,y].join('/'))
 }
 await render(rows.flat(),n,W,H,ax,ay).png({palette:true,dither:0}).toFile(out+name+'.png')
}
fs.writeFileSync(out+'clips.json',JSON.stringify(manifest,null,2))
await render(clips.death.rows.map(row=>row[18]),1,W,H,ax,ay).png().toFile(out+'fallen.png')
const pages=[],delay=[]
for(const name of ['idle','walk','attack','death']){
 const clip=clips[name]
 for(let j=0;j<(name==='idle'?6:clip.rows[0].length);j++){
  pages.push(await render(clip.rows.map(row=>row[j]),2,W,H,ax,ay,true).resize(W*4,H*2,{kernel:'nearest'}).raw().toBuffer())
  delay.push(clip.delay*2)
 }
}
await sharp(Buffer.concat(pages),{raw:{width:W*4,height:H*2*pages.length,channels:3,pageHeight:H*2}}).gif({delay,loop:0,dither:0,keepDuplicateFrames:true}).toFile(out+'lancer.gif')
console.log('frames',pages.length)
import {packTracks} from './pack.mjs'
packTracks(out+'seraph-lancer',clips,acts,ms,palette,N,X,Y)
