import {read} from './donor.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
export function packTracks(base,clips,acts,ms,palette,N,X,Y){
// Bake individual poses into indexed cells. Store opacity, pivot and flips in ACT.
const bytes=(n,v)=>{const b=Buffer.alloc(n);b.writeIntLE(v,0,n);return b}
const int=v=>bytes(4,v),short=v=>bytes(2,v)
const float=v=>{const b=Buffer.alloc(4);b.writeFloatLE(v);return b}
const sprites=[],cache=new Map(),actions=[Buffer.from('41430502','hex'),short(40),Buffer.alloc(10)]
function pack(pixels){
 let x0=N,x1=0,y0=N,y1=0
 pixels.forEach((p,k)=>{if(p){let x=k%N,y=Math.floor(k/N);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}})
 const w=(x1-x0+2)&~1,h=(y1-y0+2)&~1,raw=Buffer.alloc(w*h)
 for(let y=0;y<h;y++)pixels.copy(raw,y*w,(y0+y)*N+x0,(y0+y)*N+x0+w)
 const key=w+'-'+raw.toString('base64')
 if(!cache.has(key)){
  const data=[]
  for(let i=0;i<raw.length;){
   if(raw[i])data.push(raw[i++])
   else{let start=i++;while(i<raw.length&&!raw[i]&&i-start<255)i++;data.push(0,i-start)}
  }
  cache.set(key,sprites.length)
  sprites.push(Buffer.concat([short(w),short(h),short(data.length),Buffer.from(data)]))
 }
 return {id:cache.get(key),w,h,x:x0+w/2-X,y:y0+h/2-Y}
}
for(const name of ['idle','walk','attack','hit','death'])for(let d=0;d<8;d++){
 const flip=d<4,row=clips[name].rows[d>=2&&d<=5?1:0]
 actions.push(int(row.length))
 for(const {pixels,alpha} of row){
  actions.push(Buffer.alloc(32),int(alpha?1:0))
  if(alpha){
   const {id,w,h,x,y}=pack(pixels)
   actions.push(int(flip?-x:x),int(y),int(id),int(+flip),Buffer.from([255,255,255,alpha]),float(1),float(1),int(0),int(0),int(w),int(h))
  }
  actions.push(int(-1),int(0))
 }
}
actions.push(int(0),...ms.map(t=>float(t/25)))
const pal=Buffer.alloc(1024)
palette.forEach((rgb,i)=>rgb.copy(pal,4*i))

fs.writeFileSync(base+'.spr',Buffer.concat([Buffer.from('53500102','hex'),short(sprites.length),short(0),...sprites,pal]))
fs.writeFileSync(base+'.act',Buffer.concat(actions))
const check=read(base)
assert.deepEqual(check.ms,ms)
assert.deepEqual(check.acts.map(a=>a.length),acts.map(a=>a.length))
for(let [j,action] of check.acts.entries()){
 const d=j%8,flip=d<4
 const row=clips[['idle','walk','attack','hit','death'][j>>3]].rows[d>=2&&d<=5?1:0]
 action.forEach(({layers},k)=>{
  const l=layers[0],frame=row[k]
  assert.equal(l?l.color>>>24:0,frame.alpha)
  if(!l)return
  const {w,h,data}=check.images[l.id]
  assert.equal(l.flip,+flip)
  const buf=Buffer.alloc(N*N)
  for(let y=0;y<h;y++)data.copy(buf,(Y+l.y-h/2+y)*N+X+(flip?-l.x:l.x)-w/2,y*w,y*w+w)
  assert(buf.equals(frame.pixels))
 })
}
console.log('Verified 40 ACT tracks and',sprites.length,'indexed poses')

}
