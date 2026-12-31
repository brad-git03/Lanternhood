import fs from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {palette,renderPart} from '../seraph-rig/art.mjs'
import {packTracks} from '../seraph-rig/pack.mjs'
import {read} from '../seraph-rig/donor.mjs'
const {acts,ms,images,palette:sourcePal}=read(process.argv[2]||'../2DGAME-SPRITEFACTORY/reginleif')
const root='assets/monsters/astral-archon/',out=root+'reginleif-prototype/',base=out+'aurelion'
fs.mkdirSync(out,{recursive:true})
const src=await sharp(root+'source/turnaround.png').ensureAlpha().raw().toBuffer()
const atlas=Array.from({length:360*360},(_,i)=>src[4*i+3]?palette.findIndex(p=>p.equals(src.subarray(4*i,4*i+3))):0)
assert(!atlas.includes(-1))
const N=180,X=83,Y=157
const lut=Array(256).fill(1)
for(const [i,group] of Object.entries({1:[18],8:[11,7,6,5,4,4,3,2],40:[14,14,13,13,13,12,12,1],72:[7,7,6,5,4,3],88:[11,10,9,8,4,3,2],112:[10,9,8,8,4,3,2,1],120:[11,11,10,10,9,9,8,3],129:[7,6,5,5,4,3,2],200:[7,6,5,4,3,2,1],209:[10,9,8,8,3,2,1],216:[11,7,6,5,4,4,3,2],255:[18]}))lut.splice(+i,group.length,...group)
const add=([x,y],a,b)=>[x+a,y+b]
// Chest, shield, sword guard. Coordinates relative to the ACT ground point.
const front=[
[5,-73,-17,-48,28,-56],[6,-76,-17,-51,32,-60],[5,-78,-18,-52,31,-61],[5,-81,-18,-54,31,-65],[5,-79,-18,-53,31,-63],[6,-76,-17,-51,32,-60]]
const back=[[0,-68,23,-44], [0,-71,22,-45],[1,-73,21,-47],[1,-75,20,-48],[1,-73,21,-47],[0,-71,22,-45]]
const atk=[[5,-73,-17,-48,28,-56],[0,-78,-19,-51,22,-62],[-5,-80,-12,-61,14,-69],[-9,-82,-14,-65,10,-72],[-11,-83,-15,-66,8,-74],[8,-72,-20,-57,40,-49],[16,-65,-12,-51,46,-43],[15,-67,-13,-53,45,-45],[15,-67,-13,-53,45,-45],[12,-69,-16,-55,42,-47]]
const reverse=[[0,-68,23,-44],[0,-70,23,-45],[-2,-72,22,-45],[-5,-74,20,-47],[-7,-75,18,-49],[10,-69,30,-44],[16,-63,38,-39],[17,-63,38,-39],[14,-65,34,-41],[11,-66,31,-42]]
function pose(name,f,rear,a){
 const pixels=Buffer.alloc(N*N),b=a.layers[0]
 if(!b)return {pixels,alpha:0}
 const attack=name==='attack',hit=name==='hit'||name==='death',burst=name==='death'&&f>=5
 const [x,y,sx,sy,gx,gy]=attack?(rear?reverse:atk)[f]:hit&&f?(rear?[b.x,b.y-14,b.x+24,b.y+10]:[b.x+8,b.y-15,b.x-14,b.y+9,b.x+29,b.y-2]):(rear?back:front)[f]
 const chest=[X+x,Y+Math.max(-86,y)],shield=[X+sx,Y+sy]
 // The helmet artwork is asymmetric. Position its neck joint independently of the halo.
 const collarX=rear?1:2
 const neck=add(chest,collarX,-8)
 const head=add(neck,rear?1:-7,-11)
 const halo=add(chest,0,-53)
 function stamp(origin,u,v,box,angle=0,mirror=1,mask=()=>true){
  const rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad)
  for(let j=-65;j<=65;j++)for(let i=-65;i<=65;i++){
   const xx=u+Math.round((c*i+s*j)*mirror),yy=v+Math.round(c*j-s*i)
   if(xx<box[0]||xx>box[2]||yy<box[1]||yy>box[3]||!mask(xx,yy))continue
   const k=atlas[yy*360+xx]
   if(k){const px=origin[0]+i,py=origin[1]+j;assert(px>0&&px<179&&py>0&&py<179,[px,py,f,name]);pixels[py*N+px]=k}
  }
 }
 // Signed rotations away from the turnaround. Upper primaries lead, lower feathers follow.
 // Reginleif folds on frames 3–5 and opens again at the strike on frame 6.
 const glide=[[33,26,14],[1,12,9],[-80,-63,-40],[-106,-83,-57],[-82,-72,-51],[0,-14,-18]]
 const slash=[[33,26,14],[0,10,8],[-79,-58,-40],[-96,-76,-52],[-106,-83,-57],
              [22,6,-6],[34,27,14],[36,31,20],[33,29,18],[31,26,14]]
 const old=burst?-4:f?38:0
 const [upper,middle,lower]=hit?[old*.64-2,old*.25-9,old*.06-6]:attack?slash[f]:glide[f]
 const fold=Math.max(0,-upper/106)
 function wings(){
 for(const side of [-1,1]){
  const m=-side,root=add(chest,rear?-3+side*6:side*(attack&&f<5?9:13),rear?5+side*3:1-side*2)
  const tuck=Math.round(fold*5)
  stamp(add(root,side*(8-tuck),22-tuck-Math.max(0,Math.round(lower/3))),61,291,[26,281,64,310],m*lower,m,(u,v)=>v>300-(u-29)*.56&&u<63-(v-290)*.24)
  stamp(add(root,side*8,6),62,267,[18,253,64,279],m*middle,m)
  stamp(add(root,side*(fold>.85?9:fold>.6?5:7),-5),68,64,[17,22,72,73],m*upper,m,(u,v)=>u<70&&v<71&&v<53+(u-18)*.55&&v>24+(u-22)*.53)
 }
 }
 function body(){
 const bodyLayer=burst?acts[rear?5:7][0].layers[0]:b
 const {data,w,h}=images[bodyLayer.id]
 data.forEach((k,i)=>{
 if(!k)return
 const dx=bodyLayer.x+Math.floor(w/2)-i%w+(burst?x-(rear?0:5):0),dy=bodyLayer.y-Math.floor(h/2)+Math.floor(i/w)+(burst?y+(rear?68:73):0)
 const u=dx-x,v=dy-y


 if(v>28||v<8||u< -30||u>(rear?18:23)||dy>5)return
 if(!rear&&(!attack||f<5)&&u< -12&&v>21)return
 if(!rear&&(!attack||f<5)&&u>13&&v>21)return
 if(!rear&&(u>15&&v>42||u< -23&&v<44))return
 if(!rear&&attack&&f>=5&&(u>9&&v>32||dx< -29))return
 const color=rear&&k>=40&&k<=46?(k<42?14:13):(k===1||k===255)&&dy>-18?10:lut[k]
 pixels[(Y+dy)*N+X+dx]=color
 })
 }
 renderPart({},{pixels,size:N,paint({line,brush,dot}){
 function star(p,r,col=7){
 const q=brush(p)
 q(col,[0,-r,1,-1,r*.73,0,1,1,0,r,-1,1,-r*.73,0,-1,-1])
 dot(p,18)
 }
 function crest(p,r){
 const q=brush(p)
 q(4,[0,-r,r*.75,0,0,r,-r*.75,0],1)
 q(7,[0,1-r,r*.75-1,0,0,r-1,1-r*.75,0])
 q(15,[0,3-r,r*.75-3,0,0,r-3,3-r*.75,0])
 star(p,r-3,16)
 }
 function guard(){
 const q=brush(shield,attack&&f>4?-10:5,rear?-1:1)
 q(4,[-15,-13,-6,-20,0,-24,7,-20,14,-13,12,3,7,15,0,23,-10,12,-14,4],1)
 q(7,[-13,-12,0,-22,12,-13,10,2,0,20,-11,4])
 q(10,[-11,-11,0,-18,10,-11,8,3,0,17,-9,4],3)
 q(11,[-10,-10,0,-17,0,15,-8,4])
 q(13,[-8,-8,0,-14,8,-8,6,3,0,13,-6,3],4)
 q(5,[-13,0,13,0]);q(7,[0,-18,0,17])
 crest(shield,10)
 }
 const thrust=attack&&f>=5
 const wind=attack&&f>0&&f<5
 const swordAngle=rear?(thrust?16:-23):(thrust?43:wind?53:42)
 const hand=rear?add(chest,thrust?27:26,thrust?14:13):burst?add(chest,26,20):add([X+gx,Y+gy],thrust?0:wind?3:4,thrust?1:wind?6:3)
 const socket=d=>add(hand,Math.round(d*Math.cos(swordAngle*Math.PI/180)),Math.round(d*Math.sin(swordAngle*Math.PI/180)))
 function sword(){
  // Reginleif's hanging arm runs diagonally from the pauldron to the hilt.
  // Place the elbow just inside that axis, with one silhouette around both bones.
  const shoulder=add(chest,13,-3)
  const dx=hand[0]-shoulder[0],dy=hand[1]-shoulder[1]
  const elbow=add(shoulder,Math.round(dx*.48)-2,Math.round(dy*.5)+1)
  const reach=Math.hypot(hand[0]-elbow[0],hand[1]-elbow[1])
  assert(reach>=7&&reach<=20,'Forearm reach '+[name,f,rear,reach])
  const grip=brush(hand,swordAngle)
  const q=brush(socket(3),swordAngle)
  // The pommel passes behind the wrist in projection.
  grip(12,[-10,-2,14,-2,14,2,-10,2],1)
  for(const i of [-8,6,8,10])grip(5,[i,-1,i+1,1])
  grip(6,[-13,0,-10,-3,-8,-2,-8,2,-10,3],1)
  line(shoulder,elbow,1,6);line(elbow,hand,1,5)
  line(shoulder,elbow,3,5);line(elbow,hand,3,4)
  line(shoulder,elbow,8,4)
  line(add(shoulder,1,-1),add(elbow,1,-1),10,3)
  const plate=brush(elbow,Math.atan2(hand[1]-elbow[1],hand[0]-elbow[0])*180/Math.PI)
  const D=Math.round(reach)
  plate(4,[-4,-4,0,-5,D-2,-3,D-2,3,1,5,-4,3])
  plate(10,[-3,-3,0,-4,D-3,-2,D-3,1,1,3,-2,2])
  plate(11,[-2,-2,1,-3,D-4,-2,2,0])
  plate(5,[-4,-4,-2,-5,0,0,-2,4,-4,3,-2,0])
  plate(7,[-3,-4,-2,-3,-1,0])
  plate(6,[D-6,-4,D-4,-4,D-3,3,D-5,4],3)
  plate(7,[D-5,-3,D-4,0])
  const end=rear?43:60, bevel=end-12
  q(4,[10,-5,bevel,-5,end,0,bevel,5,10,5],1)
  q(11,[12,-4,bevel,-4,end-2,0,12,0])
  q(9,[12,0,end-2,0,bevel,4,12,4])
  q(15,[13,0,17,-3,end-5,0,17,3]);q(17,[15,0,end-7,0])
  q(6,[8,-4,14,-12,13,-5,17,0,13,5,14,12,8,4],1)
  q(7,[9,-3,13,-9,11,-2,14,0,9,3])
  crest(socket(14),5)
  // Thumb on the blade side, three knuckle plates across the handle.
  grip(3,[-6,-4,-4,-6,2,-6,5,-3,5,3,2,6,-4,5,-6,2],1)
  grip(9,[-5,-3,-3,-5,1,-5,4,-2,1,2,-4,2])
  for(const i of [-4,-1,2]){
   grip(10,[i,0,i+1,-1,i+2,1,i+1,4,i,4],3)
   grip(11,[i,1,i+1,1])
  }
  grip(10,[0,-4,4,-4,5,-1,2,1,-1,-1],1)
  grip(11,[1,-3,3,-3,4,-2])
  grip(7,[-5,-3,-3,-5,-1,-5,-4,-2])
 }
 function legs(){
  // Visible toe tips in Reginleif ACT space. The far foot folds behind the shin in flight.
  const glide=rear?[[6,6],[6,3],[5,2],[4,0],[5,1],[6,4]]:[[-2,0],[-3,-4],[-4,-5],[-3,-8],[-2,-5],[-2,-2]]
  const strike=rear?[[6,6],[2,3],[4,-2],[4,-6],[3,-8],[-10,0],[-2,7],[-3,6],[-5,5],[-8,3]]:
    [[-2,0],[-5,-6],[-9,-8],[-8,-10],[-10,-11],[-19,-18],[-11,-12],[-12,-12],[-14,-13],[-17,-15]]
  const recoil=rear?[[6,6],[6,5],[3,2],[2,1],[2,1]]:[[-2,0],[-5,-4],[-10,-5],[-11,-6],[-11,-6]]
  const toe=burst?[x-7,y+72]:hit?recoil[f]:attack?strike[f]:glide[f]
  for(const near of [false,true]){
   const side=(near?-1:1)*(rear?-1:1)
   const hip=add(chest,side*7,23)
   const ankle=near?[X+toe[0]-2,Y+toe[1]-11]:add(chest,thrust?-8:rear?-5:-6,thrust?34:46)
   const knee=near?add(ankle,thrust?13:rear?-2:4,-17):add(hip,thrust?2:rear?-1:4,thrust?6:10)
   line(hip,knee,1,7);line(hip,knee,12,6)
   line(knee,ankle,1,5);line(knee,ankle,3,4)
   const thigh=brush(hip,near?(thrust?26:-4):-19)
   thigh(4,[-7,-1,6,-1,7,10,1,14,-6,10],1)
   thigh(9,[-6,0,5,0,5,8,1,11,-5,8])
   thigh(6,[-6,4,0,6,5,4,5,6,0,8,-6,6],3)
   const a=Math.atan2(knee[0]-ankle[0],ankle[1]-knee[1])*180/Math.PI
   const shin=brush(knee,a),len=Math.round(Math.hypot(ankle[0]-knee[0],ankle[1]-knee[1]))
   shin(4,[-6,0,6,0,4,len,-4,len],1)
   shin(rear?8:near?10:9,[-5,2,4,2,2,len-2,-3,len-2])
   shin(rear?9:near?11:10,[-4,4,0,5,-2,len-3])
   shin(6,[-5,len-4,4,len-4,4,len-1,-5,len-1],3)
   shin(7,[-4,len-3,1,len-3])
   const cap=brush(knee)
   cap(5,[-7,-2,-1,-6,6,-3,6,2,1,7,-5,4],1)
   cap(near?11:10,[-5,-2,-1,-4,4,-2,3,2,1,4,-4,2],4)
   cap(7,[-2,0,1,-2,2,0,0,2])
   // Foreshortened sabatons. The heel sits high behind the pointed toe.
   const foot=brush(ankle)
   foot(2,[-5,-3,4,-3,5,5,5,10,2,11,-2,10,-6,5],1)
   foot(rear?12:8,[-5,-1,3,-2,4,5,3,10,0,9,-5,4])
   foot(near?10:9,[rear?1:-4,2,3,1,4,5,4,9,1,10,-1,8])
   if(!rear){
    foot(near?11:10,[-3,4,0,5,4,4,4,8,2,9,0,8])
    foot(9,[-3,3,0,5,3,4,0,6])
   }else{
    foot(13,[-4,1,0,2,1,8,-1,8,-4,5])
    foot(11,[3,4,4,8,3,9])
   }
   foot(5,[-5,-4,0,-2,4,-4,4,0,1,4,-4,1],3)
   foot(7,[-4,-3,1,-1,4,-3,1,1])
   foot(16,[1,0,2,1,1,2,0,1])
   dot(add(ankle,1,1),17)
  }
 }
 if(!rear)wings()
 if(rear){
   if(!hit||!f||burst)sword()
   guard()
 }
 body()
 legs()
 const t=brush(chest)
 t(8,[-15,-7,12,-9,16,7,9,23,0,30,-11,24,-16,9],1)
 t(10,[-14,-4,13,-6,12,7,0,16,-12,7])
 t(11,[-13,-3,0,-5,1,10,-10,4])
 t(9,[-11,4,0,10,12,4,10,9,0,14,-10,9],4)
 t(7,[-12,-4,0,1,12,-4,0,5],4)
 t(6,[-12,10,0,15,11,10,10,16,0,20,-10,16],1)
 t(12,[-10,17,0,21,10,17,8,28,0,39,-8,28],4)
 t(7,[0,21,0,36]);t(6,[-6,27,6,27])
 if(!rear&&(!hit||!f||burst))sword()
 for(let side of [-1,1]){
 const depth=rear?side:-side
 const q=brush(add(chest,side*(depth>0?14:11),-3+depth*3),rear?10:-6,side)
 q(5,[-5,-4,3,-10,10,-5,14,6,7,4,0,8,-5,4],1)
 q(7,[-3,-3,3,-8,9,-4,12,4,6,2,0,6])
 q(9,[-2,-3,3,-6,7,-3,9,1,5,0,0,4],3)
 q(11,[-1,-2,3,-5,7,-2,3,-2,1,2])
 }
 if(rear){
 const trail=attack&&f>=5?24:12
 const cape=add(chest,-3,2)
 const p=brush(cape,trail)
 p(5,[-15,-5,14,-5,19,43,3,54,-22,45],1)
 p(12,[-13,-3,12,-3,17,42,3,52,-20,44])
 p(13,[-11,0,-1,3,-8,43,-17,42]);p(13,[3,4,9,0,15,42,9,45])
 p(6,[-10,0,0,7,10,0,4,23,0,31,-5,24],1)
 p(12,[-8,2,0,9,8,2,3,22,0,28,-4,22])
 p(5,[-16,43,3,49,15,41,3,51])
 p(7,[0,30,0,49]);p(7,[-6,42,6,42])
 for(let [i,j] of [[-11,25],[-6,34],[9,30],[12,39],[-12,41]])p(11,[i,j,i+1,j])
 // The wing clasp replaces the cape gem at the shoulder blades.
 const collar=brush(chest,10)
 collar(5,[-13,-10,2,-5,11,-8,9,0,0,6,-11,0],1)
 collar(10,[-11,-8,1,-4,10,-6,6,-1,0,2,-9,-2])
 collar(7,[-9,-2,0,2,7,-1,0,4])
 // Back views expose the roots over the cape. Front views hide them behind the cuirass.
 wings()
 const back=add(chest,-3,7)
 for(const side of [-1,1]){
   const fan=brush(back,10,side)
   for(const [dy,rise,len] of [[4,19,25],[2,4,20],[0,-10,19]]){
     const feather=brush(add(back,-Math.round(dy*.17),dy),10+side*(rise*2-(hit?0:(rise<0?upper:rise>10?lower:middle)*.30)),side)
     feather(8,[0,-3,len-4,-6,len+3,-2,len,3,7,5,0,3],1)
     feather(10,[2,-2,len-4,-5,len+2,-2,len-1,1,7,3])
     feather(11,[4,-1,len-4,-4,len-1,-2,8,1])
     feather(5,[2,1,8,2,15,0,9,4,3,3]);feather(7,[4,1,8,2,11,1])
   }
   fan(6,[0,-3,6,-6,11,-5,6,0,4,5,0,7],3)
 }
 crest(back,6)
 }else{crest(add(chest,2,4),9);guard()}
 // Top-left is SE, bottom-right is NE. Align the neck socket, not the visor tip.
 const helmX=rear?268:92
 stamp(head,helmX,rear?237:57,rear?[250,214,286,249]:[75,34,111,70],0,1,(u,v)=>!(v%180===38&&Math.abs(u-90)<6)&&!(rear&&u<255&&v>=231)&&v%180>=38&&Math.abs(u-helmX)<(v%180<57?18:13))
 stamp(halo,90,23,[60,6,121,37],0,1,(u,v)=>v<35||Math.abs(u-90)<4)
 if(!rear){line(add(head,2,2),add(head,8,0),1,1);line(add(head,3,2),add(head,7,1),16);dot(add(head,5,1),18)}
 if(hit&&f>0&&f<5){
   for(const side of [-1,1]){
    const q=brush(add(chest,side*16,-4),0,side)
    q(8,[0,-5,8,-3,10,5,2,14,-11,19,-24,16,-15,12,-26,9,-15,5,-24,1,-10,2],1)
    for(let i=0;i<3;i++){
      let v=i*5
      q(10,[5,v-2,-5,v+1,-22+i*2,v+2,-13,v+5,-3,v+5,6,v+1],4)
      q(11,[3,v,-10,v+2,-15,v+2,-5,v+3])
      q(6,[-19+i*2,v+2,-13+i*2,v+3])
    }
   }
 }
 if(attack&&f>=5){
 const tip=socket(rear?38:61)
 for(let i=0;i<5;i++){
 const r=5+(f-5)*2,ang=i*2.4
 star(add(tip,Math.round(r*Math.cos(ang))-(rear?0:r+1),Math.round(r*Math.sin(ang))),Math.max(2,7-(f-5)),i%2?16:7)
 }
 }
 if(name==='idle'&&a.layers[1])star([X+a.layers[1].x,Y+a.layers[1].y],[4,6,5,4,3,2][f],16)
 if(burst){
 const p=Math.min(4,f-5)
 pixels.forEach((k,i)=>{if(k&&((Math.imul((i%N+97*Math.floor(i/N/5))^34587,1597334677)>>>16)%37)<[0,8,21,33,37][p])pixels[i]=0})
 for(let j=0;j<30;j++){
 let dx=(j*43)%109-55,dy=(j*53)%100-50
 star(add(chest,dx,dy+p*3),[2,4,5,4,2][p],j%3?7:16)
 }
 if(p===1)star(chest,14,17)
 if(!p){crest(chest,19);star(chest,25,17)}
 }
 }})
 return {pixels,alpha:b.color>>>24}
}
const clips={},meta={cell:[N,N],anchor:[X,Y],rows:['SE','NE'],clips:{}}
function sheet(frames,cols,bg=false){
 const width=cols*N,height=frames.length/cols*N,buf=Buffer.alloc(width*height*4)
 for(const [j,{pixels,alpha}] of frames.entries())pixels.forEach((k,i)=>{
 if(k){let offset=((Math.floor(j/cols)*N+Math.floor(i/N))*width+j%cols*N+i%N)*4
 buf.set(palette[k],offset);buf[offset+3]=alpha}
 })
 const img=sharp(buf,{raw:{width,height,channels:4}})
 return bg?img.flatten({background:'#24253d'}):img
}
for(const [g,name] of ['idle','walk','attack','hit','death'].entries()){
 const rows=[7,5].map((d,r)=>acts[g*8+d].map((a,i)=>pose(name,i,!!r,a)))
 const n=rows[0].length,delay=ms[g*8+7]
 clips[name]={rows,delay}
 meta.clips[name]={frames:n,frameMs:delay,loop:g<2}
 await sheet(rows.flat(),n).png().toFile(base+'-'+name+'.png')
}
const key=[]
for(let r=0;r<2;r++)for(let [name,ids] of Object.entries({idle:[0,2,3],attack:[3,5,6],hit:[2],death:[5,7]}))for(let i of ids)key.push(clips[name].rows[r][i])
await sheet(key,9,true).png().toFile(base+'-poses.png')
packTracks(base,clips,acts,ms,palette,N,X,Y)





fs.writeFileSync(base+'.json',JSON.stringify(meta,null,2))
function reference(a){
 const buf=Buffer.alloc(N*N*3)
 for(let i=0;i<N*N;i++)buf.set([36,37,61],3*i)
 for(const l of a.layers){
  const {data,w,h}=images[l.id],opacity=(l.color>>>24)/255
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const u=Math.floor(w/2)+Math.round((x-X-l.x)*(l.flip?-1:1)/l.sx),v=Math.floor(h/2)+Math.round((y-Y-l.y)/l.sy)
   if(u<0||v<0||u>=w||v>=h)continue
   const k=data[v*w+u]
   if(k)for(let c=0;c<3;c++){
    const p=(y*N+x)*3+c
    buf[p]=Math.round(buf[p]*(1-opacity)+sourcePal[4*k+c]*opacity)
   }
  }
 }
 return buf
}
const compare=[],solo=[],delays=[]
for(const [g,{rows,delay}] of Object.values(clips).entries()){
 for(let i=0;i<rows[0].length;i++){
  // Empty end frames are retained in the ACT. Shorten the blank hold in the preview.
  if(g===4&&i>=14)continue
  const current=await sheet(rows.map(row=>row[i]),2,true).raw().toBuffer()
  const original=Buffer.concat([reference(acts[g*8+7][i]),reference(acts[g*8+5][i])])
  const page=Buffer.alloc(4*N*N*3)
  for(let j=0;j<2;j++)for(let y=0;y<N;y++){
   const k=(j*N+y)*N*3
   original.copy(page,k*2,k,k+N*3)
   current.copy(page,k*2+N*3,(2*y+j)*N*3,(2*y+j+1)*N*3)
  }
  compare.push(page);solo.push(current);delays.push(delay)
 }
}
for(const [suffix,pages,h] of [['-compare',compare,N*2],['-preview',solo,N]]){
 const file=base+suffix+'.gif',width=N*2
 const scaled=await sharp(Buffer.concat(pages),{raw:{width,height:h*pages.length,channels:3}}).resize(width*2,h*2*pages.length,{kernel:'nearest'}).raw().toBuffer()
 await sharp(scaled,{raw:{width:width*2,height:h*2*pages.length,channels:3,pageHeight:2*h}}).gif({delay:delays,loop:0,keepDuplicateFrames:true,dither:0}).toFile(file)
 const info=await sharp(file,{animated:true}).metadata()
 assert.equal(info.pages,delays.length);assert.deepEqual(info.delay,delays)
 console.log(file,info.width,info.pageHeight,info.pages)
}










// Clockwise facings on the right, mirrored partners on the left. Decode the shipped files.
const packed=read(base),views=[],viewDelay=[]
for(const g of [0,1,2])for(let f=0;f<packed.acts[8*g].length;f++){
 viewDelay.push(ms[8*g])
 const tiles=[3,5,1,7].map(d=>{
  const [layer]=packed.acts[g*8+d][f].layers
  const {w,h,data}=packed.images[layer.id],pixels=Buffer.alloc(N*N)
  data.forEach((k,i)=>{
   if(!k)return
   const x=(layer.flip?N-X:X)+layer.x+(layer.flip?w/2-1-i%w:i%w-w/2)
   const y=Y+layer.y+Math.floor(i/w)-h/2
   assert(x>=0&&x<N&&y>=0&&y<N)
   pixels[y*N+x]=k
  })
  return {pixels,alpha:255}
 })
 for(let j of [0,2])for(let k=0;k<N*N;k++){
  const x=k%N,y=Math.floor(k/N),mx=N-1-x
  assert.equal(tiles[j].pixels[k],mx>=0&&mx<N?tiles[j+1].pixels[y*N+mx]:0)
 }
 views.push(await sheet(tiles,2,true).resize(720,720,{kernel:'nearest'}).raw().toBuffer())
}
await sharp(Buffer.concat(views),{raw:{width:720,height:720*views.length,pageHeight:720,channels:3}}).gif({delay:viewDelay,loop:0,keepDuplicateFrames:true,dither:0}).toFile(base+'-alignment.gif')







