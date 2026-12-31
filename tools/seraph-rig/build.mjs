// Run from the project root with node tools/seraph-rig/build.mjs
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {solve} from './rig.mjs'
import {draw,palette} from './art.mjs'
const roster=JSON.parse(readFileSync('tools/monster_expansion_roster.json','utf8'))
const monster=roster.monsters['seraph-lancer']
const dir='assets/monsters/seraph-lancer/', out=dir+'rig-prototype/'
mkdirSync(out,{recursive:true})
const data={anchor:monster.groundAnchor,clips:{}}
const N=monster.cellSize
assert.equal(N,72)
for(const action of ['idle','walk','attack']){
 const {frames:n,durationMs,impactIndex}=monster.clips[action]??roster.defaults.clips[action]
 const joints=[false,true].map(r=>Array.from({length:n},(_,i)=>solve(action,i,r)))
 const rows=joints.map(row=>row.map(draw))
 if(action==='attack'){
   assert.equal(impactIndex,4)
   for(const row of rows)assert.deepEqual(row[0],row.at(-1))
   for(const row of joints)assert.equal(row[4].tip[0],Math.max(...row.map(p=>p.tip[0])))
 }
 if(action==='walk'){
   for(const [r,row] of joints.entries())for(let t=0;t<8;t++){
     const side=t<4?r:1-r
     const a=row[t].feet[side].ankle,b=row[(t+1)%8].feet[side].ankle
     assert.equal(b[0]-a[0],-4)
     assert.equal(b[1]-a[1],r?2:-2)
   }
 }
 const raw={width:N*n,height:N*2,channels:3}
 const buf=Buffer.alloc(raw.width*raw.height*3)
 rows.forEach((row,r)=>row.forEach((sprite,j)=>sprite.forEach((v,p)=>{
   const x=j*N+p%N,y=r*N+Math.floor(p/N)
   buf.set(palette[v],(y*raw.width+x)*3)
 })))
 await sharp(buf,{raw}).png().toFile(out+action+'.png')
 assert.deepEqual(await sharp(out+action+'.png').raw().toBuffer(),buf)
 await sharp(buf,{raw}).resize(raw.width*2,raw.height*2,{kernel:'nearest'}).png().toFile(out+action+'-preview.png')
 data.clips[action]={durationMs,impactIndex,frames:joints}
 console.log(action,n,'frames per view verified')
}
writeFileSync(out+'joints.json',JSON.stringify(data,(_,v)=>typeof v==='number'?Math.round(v*100)/100:v))

const sheets={},refs={}
for(const action of Object.keys(data.clips)){
 sheets[action]=[];refs[action]=[]
 for(const folder of [dir+'source/',out]){
   const {data:buf,info}=await sharp(folder+action+'.png').ensureAlpha().raw().toBuffer({resolveWithObject:true})
   const raw={width:info.width,height:info.height,channels:4}
   for(let j=0;j<buf.length;j+=4)if(buf[j]===255&&!buf[j+1]&&buf[j+2]===255)buf[j+3]=0
   refs[action].push({buf,raw})
   sheets[action].push('data:image/png;base64,'+(await sharp(buf,{raw}).png().toBuffer()).toString('base64'))
 }
}
const html=readFileSync(new URL('compare.html', import.meta.url),'utf8')
writeFileSync(out+'compare.html',html.replace('__DATA__',JSON.stringify(data)).replace('__SHEETS__',JSON.stringify(sheets)))
// Contact sheet in motion. Play both takes on exactly the same clock.
const width=576,height=288,frames=[],delay=[]
for(const action of ['walk','walk','attack','idle']){
 for(const [f,ms] of data.clips[action].durationMs.entries()){
   const page=Buffer.alloc(144*72*3)
   for(let i=0;i<2;i++){
     const {buf,raw}=refs[action][i]
     for(let y=0;y<72;y++)for(let x=0;x<72;x++){
       const k=(y*raw.width+72*f+x)*4,j=(y*144+72*i+x)*3
       if(buf[k+3])buf.copy(page,j,k,k+3)
       else page.set(x===0&&i?[85,90,116]:i?[31,38,55]:[40,36,51],j)
     }
   }
   frames.push(await sharp(page,{raw:{width:144,height:72,channels:3}}).resize(width,height,{kernel:'nearest'}).raw().toBuffer())
   delay.push(ms*2)
 }
}
await sharp(Buffer.concat(frames),{raw:{width,height:height*frames.length,channels:3,pageHeight:height}}).gif({loop:0,delay,dither:0,keepDuplicateFrames:true}).toFile(out+'comparison.gif')
const gif=await sharp(out+'comparison.gif',{animated:true}).metadata()
assert.equal(gif.pages,frames.length)

