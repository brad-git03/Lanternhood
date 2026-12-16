// Run from the project with node previews/douglass/build.mjs [source stem]
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const stem=process.argv[2]?path.resolve(process.argv[2]):fileURLToPath(new URL('../../../2DGAME-EFFECTS/atros',import.meta.url))
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const spr=fs.readFileSync(stem+'.spr'),act=fs.readFileSync(stem+'.act')
assert.equal(spr.readUInt32LE(0),0x02015053)
assert.equal(act.readUInt32LE(0),0x02054341)
let ptr=8
const palette=spr.subarray(-1024),parts=[]
for(let id=0;id<spr.readUInt16LE(4);id++){
 const w=spr.readUInt16LE(ptr),h=spr.readUInt16LE(ptr+2),len=spr.readUInt16LE(ptr+4)
 ptr+=6
 const end=ptr+len,idx=Buffer.alloc(w*h)
 let j=0
 while(ptr<end){
  const c=spr[ptr++]
  if(!c)j+=spr[ptr++]||1
  else idx[j++]=c
 }
 assert.equal(j,w*h)
 parts.push({w,h,idx})
}
assert.equal(ptr,spr.length-1024)
ptr=16
function int(){ptr+=4;return act.readInt32LE(ptr-4)}
function float(){ptr+=4;return act.readFloatLE(ptr-4)}
const list=fn=>Array.from({length:int()},fn)
const actions=Array.from({length:act.readUInt16LE(4)},(_,id)=>({id,frames:list(()=>{
 ptr+=32
 const layers=list(()=>({x:int(),y:int(),sprite:int(),mirror:int(),rgba:int(),sx:float(),sy:float(),angle:int(),type:int(),width:int(),height:int()}))
 const sound=int(),anchors=list(()=>[int(),int(),int(),int()])
 return {layers,sound,anchors}
})}))
const sounds=list(()=>{ptr+=40;return act.subarray(ptr-40,ptr).toString().split('\0')[0]})
for(const a of actions)a.ms=float()*25
assert.equal(ptr,act.length)

const W=256,H=320,X=128,Y=256
const names=['idle','walk','attack','hit','death'],dirs=['sw','nw','ne','se']
function render(f){
 const data=Buffer.alloc(W*H*4)
 for(const l of f.layers){
  const {idx,w,h}=parts[l.sprite]
  assert.equal(l.type,0)
  assert.equal(l.rgba&0xffffff,0xffffff)
  const a=l.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),alpha=l.rgba>>>24
  const ww=Math.ceil((Math.abs(w*l.sx*c)+Math.abs(h*l.sy*s))/2)+1
  const hh=Math.ceil((Math.abs(w*l.sx*s)+Math.abs(h*l.sy*c))/2)+1
  for(let y=-hh;y<=hh;y++)for(let x=-ww;x<=ww;x++){
   let u=Math.floor(((x+.5)*c+(y+.5)*s)/l.sx+Math.floor(w/2))
   let v=Math.floor(((y+.5)*c-(x+.5)*s)/l.sy+Math.floor(h/2))
   if(u<0||u>=w||v<0||v>=h)continue
   if(l.mirror)u=w-1-u
   const col=idx[v*w+u]
   if(!col)continue
   const dx=X+l.x+x,dy=Y+l.y+y
   assert(dx>0&&dx<W-1&&dy>0&&dy<H-1,'clipped '+[dx,dy])
   const p=(dy*W+dx)*4
   const lower=data[p+3]*(1-alpha/255),sum=lower+alpha
   for(let k=0;k<3;k++)data[p+k]=Math.round((palette[4*col+k]*alpha+data[p+k]*lower)/sum)
   data[p+3]=Math.round(sum)
  }
 }
 return data
}
// Sample the same grid for every frame to keep the ground origin fixed.
// Pick a real source pixel near the block's average, retaining thin details.
function pixelate(data){
 const dst=Buffer.alloc(W*H)
 for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){
  const p=(y*W+x)*4
  const cells=[p,p+4,p+W*4,p+W*4+4].filter(t=>data[t+3])
  if(!cells.length)continue
  const mean=[0,1,2].map(k=>cells.reduce((a,b)=>a+data[b+k],0)/cells.length)
  let best=Infinity,winner=p
  for(let t of cells){
   let d=mean.reduce((a,b,k)=>a+(b-data[t+k])**2,0)
   if(d<best){best=d;winner=t}
  }
  data.copy(dst,(y/2*W/2+x/2)*4,winner,winner+4)
 }
 return dst
}
const groups={}
for(let [j,n] of names.entries()){
 let clips=actions.slice(j*8,j*8+8)
 for(let c of clips)assert.equal(c.frames.length,clips[0].frames.length)
 const all=clips.map(a=>a.frames.map(render))
 const rows=[1,3,5,7].map(k=>all[k])
 for(let r=0;r<4;r++)assert(all[2*r].every((pic,i)=>pic.equals(rows[r][i])))
 groups[n]={rows,pixels:rows.map(row=>row.map(pixelate)),count:rows[0].length,ms:clips[0].ms}
}

fs.mkdirSync('reference',{recursive:true})
const meta={name:'Douglass',frameWidth:128,frameHeight:160,groundAnchor:[64,128],sourceScale:0.5,rows:dirs,clips:{}}
const gif=[],delays=[]
let elapsed=0
for(const [j,name] of names.entries()){
 const {rows,pixels,count,ms}=groups[name]
 const action=actions[j*8+1]
 meta.clips[name]={frames:count,frameMs:ms,playback:j<2?'loop':j===4?'hold-last':'once',sourceActions:[1,3,5,7].map(k=>j*8+k),cues:action.frames.flatMap((f,i)=>f.sound<0?[]:[{index:i,sound:sounds[f.sound]}])}
 for(const [set,w,h,dir] of [[rows,W,H,'reference/'],[pixels,W/2,H/2,'']]){
  const width=w*count,height=h*4
  const sheet=Buffer.alloc(width*height*4)
  for(let r=0;r<4;r++)for(let i=0;i<count;i++)for(let y=0;y<h;y++)
   set[r][i].copy(sheet,((r*h+y)*width+i*w)*4,y*w*4,(y+1)*w*4)
  await sharp(sheet,{raw:{width,height,channels:4}}).png().toFile(dir+name+'.png')
 }
 for(let i=0;i<count;i++){
  const page=Buffer.alloc(W*4*H*4)
  for(let r=0;r<4;r++)for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   let p=((y>>1)*128+(x>>1))*4,o=(y*W*4+r*W+x)*4
   let data=pixels[r][i],a=data[p+3]/255
   const shade=((x-X)/58)**2+((y-Y)/13)**2<1?[21,20,31]:[48,49,65]
   for(let k=0;k<3;k++)page[o+k]=Math.round(data[p+k]*a+shade[k]*(1-a))
   page[o+3]=255
  }
  gif.push(page)
  delays.push(10*(Math.round((elapsed+ms)/10)-Math.round(elapsed/10)))
  elapsed+=ms
 }
}
fs.writeFileSync('manifest.json',JSON.stringify(meta,null,2))
fs.writeFileSync('reference/layers.json',JSON.stringify({width:W,height:H,anchor:[X,Y],sounds,actions}))
await sharp(Buffer.concat(gif),{raw:{width:W*4,height:H*gif.length,channels:4,pageHeight:H}}).gif({delay:delays,loop:0,dither:0,effort:3}).toFile('douglass.gif')

