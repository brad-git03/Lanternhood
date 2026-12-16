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

// Index ramps follow the materials in the supplied indexed sprites.
const frost=Buffer.from(palette)
function ramp(first,hex){
 hex.split(' ').forEach((h,j)=>frost.writeUIntBE(parseInt(h,16),4*(first+j),3))
}
ramp(7,'adffff')
ramp(8,'fffcd5 ffdf8c e5a858 b77639 985036 683546 402940 221938')
ramp(16,'060e23')
ramp(40,'f7ffff b7ffff 65edff 2bcbed 177bbd 194888 152e5a 0d1936')
ramp(48,'fff4db ffa682 fd716c c03958 93234b 5a2145 361836 180d25')
ramp(72,'fffcdf ffda83 e7ac56 c68242 a15c39 764038 502640 372036')
ramp(90,'ae89ff 8960cc 6348a1 443378 2a2252 171932')
ramp(112,'faffff d1f4ff 96d6f4 69a7cf 4972a1 354f81 1c3259 0f1b39')
ramp(120,'ffffff eeffff d5f6ff b6e3f8 99cbe9 72a2cf 5682b2 365787 fffdf2')
ramp(164,'6b9ec8 396499 243766 101832')
ramp(181,'aa783f 6d4030 2f1e29')
ramp(200,'e2ffff 9aebff 69cefe 4197dc 2866b0 20458b 183967 101d40')
ramp(220,'08162f 123867 1657a0 178ed1 29dbff 8bffff d0ffff ffffff 4678ae 9accf1 38417a ffbc53')
function costume({w,h,idx},id){
 const pad=32,W=w+pad*2,H=h+pad*2,out=Buffer.alloc(W*H)
 const put=(x,y,c)=>{x=Math.round(x)+pad;y=Math.round(y)+pad;if(x>=0&&x<W&&y>=0&&y<H)out[y*W+x]=c}
 const first=idx.indexOf(7)
 const rear=id>=12&&id<20||id>=28&&id<36||id>=45&&id<=50||id>=56
 const raised=id>=36&&id<=38||id>=45&&id<=47
 const fallen=id===54||id===55||id>=59
 const fx=id>=8&&id<12||id>=42&&id<=44
 let x=first%w,y=Math.floor(first/w)
 if(first<0)[x,y]=id<54?[22,35]:id<56?[18,69]:id<59?[6,28]:[7,26]
 const cyan=first>=0
 for(let j=0;j<idx.length;j++){
  let c=idx[j],a=j%w,b=Math.floor(j/w)
  if(!c)continue
  if(!fx&&c>=112&&c<=119){
   const ridge=b-y+(a-x)*.25
   if(ridge<5)c=[227,226,226,229,113,114,115,117][c-112]
   else if(ridge<24&&a-x<9)c=[227,227,226,121,123,124,126,118][c-112]
  }
  if(!fx&&c>=40&&c<=44&&((a+b*2)%31)<3)c=Math.max(40,c-1)
  if(fx&&id>=42)c=[227,226,225,224,223,222,221,220][c-40]||c
  put(a,b,c)
 }
 function poly(c,...v){
  let min=Infinity,max=-Infinity
  for(let j=1;j<v.length;j+=2){min=Math.min(min,v[j]);max=Math.max(max,v[j])}
  for(let b=Math.floor(min);b<=max;b++){
   const hits=[]
   for(let j=0,k=v.length-2;j<v.length;k=j,j+=2){
    if((v[j+1]>b)!=(v[k+1]>b))hits.push(v[j]+(v[k]-v[j])*(b-v[j+1])/(v[k+1]-v[j+1]))
   }
   hits.sort((a,b)=>a-b)
   for(let j=0;j<hits.length;j+=2)for(let a=Math.ceil(hits[j]);a<hits[j+1];a++)put(x+a,y+b,c)
  }
 }
 function shard(a,b,dx,dy,r){
  const u=a+dx,v=b+dy
  poly(220,a-r-2,b-4,u,v-3,a+r+2,b,a+2,b+7)
  poly(222,a-r,b-4,u,v,a+r,b,a+2,b+5)
  poly(224,a-r,b-4,u,v,a,b+2)
  poly(226,a-r,b-4,u,v,a-3,b-5)
  poly(225,u,v,a+r,b,a+r-2,b-1)
  poly(223,a,b+2,a+3,b-8,a+r,b)
 }
 if(!fx){
  // Keep the reach and blade unobstructed when the weapon passes over the head.
  if(!fallen){
   const off=rear?12:0
   if(!raised){
    shard(35+off,-4,23,-13,5)
    shard(28+off,-9,19,-23,6)
    shard(20+off,-13,10,-26,5)
    shard(42+off,3,18,-7,4)
   }else{
    shard(24,-1,13,-9,4);shard(24,6,17,-5,4)
   }
   // Upright triangular husky ears with an inner blue plane.
   const a=rear?11:7,b=raised?-4:-12,h=raised?15:23
   poly(220,a-4,b,a+9,b-h-3,a+14,b+1,a+4,b+6)
   poly(226,a-2,b,a+9,b-h,a+11,b-1,a+5,b+3)
   poly(221,a+1,b,a+8,b-h+6,a+8,b-3)
   poly(223,a+3,b,a+8,b-9,a+7,b-3)
   if(!raised&&!rear){
    poly(220,-12,-9,-15,-35,-1,-19,-1,-11)
    poly(226,-10,-12,-12,-28,-3,-17)
    poly(222,-9,-14,-10,-22,-6,-17)
    poly(226,-11,-6,1,-16,13,-13,6,-11,10,-9,-1,-5,-8,-3)
    poly(228,-5,-6,2,-12,3,-8)
   }
   if(!rear){
    poly(226,6,2,23,-6,18,1,25,0,14,8,21,8,8,16,11,8,5,9)
    poly(229,7,4,16,0,11,6,16,5,8,11)
    poly(225,7,1,19,-3,11,2)
   }
  }else{
   shard(33,-12,10,-7,4);shard(42,-13,12,-5,4)
  }
  if(cyan&&!rear&&!raised){
   // A dark husky mask, snow muzzle and two teeth.
   poly(220,-12,4,-7,-2,-2,-3,1,0,-4,7,-11,9)
   poly(223,-10,3,-6,1,-7,4)
   poly(220,-20,9,-7,3,6,4,7,9,1,11,-12,20,-19,17)
   poly(229,-17,9,-6,3,5,5,-5,11,-15,15)
   poly(227,-18,9,-7,3,-4,4,-8,8,1,7,-8,12,-15,13)
   poly(220,-22,9,-16,8,-12,11,-15,16,-21,14)
   poly(228,-21,10,-16,9,-17,11)
   poly(227,-12,14,-8,12,-12,19)
   poly(226,-4,10,0,9,-3,15)
  }
  if(cyan){
   poly(220,-6,-5,1,-3,12,-7,7,3,-2,7,-6,2)
   poly(222,-4,-1,2,-1,10,-4,5,3,-3,4)
   poly(224,-3,-1,9,-3,4,2,-2,3)
   put(x,y,227);put(x+1,y,227)
   if(!rear)poly(224,4,0,17,-4,10,0)
  }
 }
 return {idx:out,w:W,h:H}
}
const ice=parts.map(costume)

const W=256,H=320,X=128,Y=256
const names=['idle','walk','attack','hit','death'],dirs=['sw','nw','ne','se']
function render(f,variant=false){
 const data=Buffer.alloc(W*H*4)
 for(const l of f.layers){
  const {idx,w,h}=(variant?ice:parts)[l.sprite]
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
   for(let k=0;k<3;k++)data[p+k]=Math.round(((variant?frost:palette)[4*col+k]*alpha+data[p+k]*lower)/sum)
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
 const all=clips.map(a=>a.frames.map(f=>render(f)))
 const rows=[1,3,5,7].map(k=>all[k])
 for(let r=0;r<4;r++)assert(all[2*r].every((pic,i)=>pic.equals(rows[r][i])))
 groups[n]={rows,pixels:[1,3,5,7].map(k=>clips[k].frames.map(f=>pixelate(render(f,true)))),count:rows[0].length,ms:clips[0].ms}
}

fs.mkdirSync('reference',{recursive:true})
const meta={name:'Douglass · Ice Hound',frameWidth:128,frameHeight:160,groundAnchor:[64,128],sourceScale:0.5,rows:dirs,clips:{}}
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

