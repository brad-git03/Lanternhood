import fs from 'node:fs'
import assert from 'node:assert/strict'
export function read(base){
let b=fs.readFileSync(base+'.act'),p=16
const i=()=>b.readInt32LE((p+=4)-4),f=()=>b.readFloatLE((p+=4)-4),u=()=>b.readUInt16LE((p+=2)-2),arr=(n,g)=>Array.from({length:n},g)
assert.equal(b.readUInt32LE(),0x02054341)
const acts=arr(b.readUInt16LE(4),()=>arr(i(),()=>{
 p+=32
 const layers=arr(i(),()=>({x:i(),y:i(),id:i(),flip:i(),color:i(),sx:f(),sy:f(),rot:i(),type:i(),w:i(),h:i()}))
 const sound=i(),anchors=arr(i(),()=>[i(),i(),i(),i()])
 return {layers,sound,anchors}
}))
const count=i();p+=40*count
const ms=acts.map(()=>f()*25)
assert.equal(p,b.length)
b=fs.readFileSync(base+'.spr');p=4
assert.equal(b.readUInt32LE(),0x02015053)
const n=u(),rgba=u()
const images=arr(n,()=>{
 const w=u(),h=u(),size=u(),end=p+size,data=Buffer.alloc(w*h)
 let k=0
 while(p<end){const c=b[p++];if(c)data[k++]=c;else k+=b[p++]||1}
 assert.equal(k,w*h)
 return {w,h,data}
})
for(let j=0;j<rgba;j++){const w=u(),h=u();p+=w*h*4}
assert.equal(p,b.length-1024)
return {acts,ms,images,palette:b.subarray(p)}
}
