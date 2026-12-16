// Run from the project with node previews/frost-reaper/build.mjs [source stem]
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const stem=process.argv[2]?path.resolve(process.argv[2]):fileURLToPath(new URL('../../../2DGAME-EFFECTS/kades',import.meta.url))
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

const smoke=spr.subarray(ptr+4,-1024)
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


const art=await sharp('concept.png').resize(320,160,{kernel:'nearest'}).ensureAlpha().raw().toBuffer()
const {cos,sin,round,PI,hypot,atan2,min,max}=Math
const countAttack=44,impact=20
function ease(a,b,t){
 const p=min(1,max(0,(t-a)/(b-a)))
 return p*p*(3-2*p)
}
const mix=(a,b,t)=>a+(b-a)*t
// Timed pose keys with shared tangents and no overshoot at extrema.
function curve(t,keys){
 const index=keys.findIndex(([frame])=>frame>=t)
 if(index<=0)return keys[index===0?0:keys.length-1][1]
 const [a,x]=keys[index-1],[b,y]=keys[index],p=(t-a)/(b-a)
 function speed(k){
  if(k===0||k===keys.length-1)return 0
  const [l,f]=keys[k-1],[m,g]=keys[k],[r,h]=keys[k+1]
  const u=(g-f)/(m-l),v=(h-g)/(r-m)
  return u*v<=0?0:2*u*v/(u+v)
 }
 return mix(x,y,ease(0,1,p))+(b-a)*p*(1-p)*((1-p)*speed(index-1)-p*speed(index))
}
const W=320,H=240,X=160,Y=198
const dark=0x0c182f
function cut(str){
 const pts=str.split(' ').map(Number),pixels=new Uint32Array(320*160)
 let left=320,right=0,top=160,bottom=0
 for(let y=0;y<160;y++){
  let hits=[]
  for(let j=0,k=pts.length-2;j<pts.length;k=j,j+=2){
   if((pts[j+1]>y)!=(pts[k+1]>y))hits.push(pts[j]+(pts[k]-pts[j])*(y-pts[j+1])/(pts[k+1]-pts[j+1]))
  }
  hits.sort((a,b)=>a-b)
  for(let p=0;p<hits.length;p+=2)for(let x=Math.ceil(hits[p]);x<hits[p+1];x++){
   let n=320*y+x
   if(art[n*4+3]<126)continue
   pixels[n]=art.readUInt32BE(n*4)>>>8
   left=min(left,x);right=max(right,x);top=min(top,y);bottom=max(bottom,y)
  }
 }
 return {pixels,left,right,top,bottom}
}
const blade=cut('1 85 1 10 62 10 57 49 49 50 38 51 36 36 29 45 12 87')
const ferrule=cut('54 127 64 124 70 133 66 146 54 145')
// Spend more drawings on the fastest part of the cut. Keep the contact cue fixed.
function attackTime(frame){
 return curve(frame,[[0,0],[6,6],[13,15],[16,17.7],[20,20],[24,22.3],[28,25.6],[31,30],[38,37],[43,43]])
}
function rig(back){
 const p=(a,b)=>cut(back?b:a)
 const helm=p('75 5 104 5 104 30 101 44 96 52 82 53 79 37','215 4 245 4 245 42 238 44 224 45 216 40')
 const trunk=p('71 44 77 33 92 25 111 27 119 40 105 61 108 71 100 85 81 84 73 68','200 42 214 29 241 39 249 46 234 60 241 78 208 89 199 64')
 const skirt=p('59 107 76 82 88 86 102 82 118 105 129 112 154 151 85 156 59 131','162 149 169 125 207 84 235 81 247 110 254 144 199 155')
 const waist=p('67 104 77 76 89 83 103 78 110 94 117 109 104 108 93 99 83 105 79 94','227 91 240 77 250 101 250 112 229 104')
 const cape=p('58 90 82 66 105 64 120 92 129 80 153 95 152 128 125 109 97 98 65 118','162 105 188 80 209 53 231 52 236 61 228 100 216 114 211 132 201 127 200 113 161 132')
 const pad=p('59 28 82 30 76 38 80 57 69 64 59 62','228 61 246 39 261 39 261 69 248 76 233 67')
 const upper=p('61 58 76 57 74 69 65 74 60 70','234 68 254 66 256 80 247 84 239 79')
 const fore=p('51 66 62 59 68 73 53 77','244 81 254 70 267 71 272 80 249 87')
 const hand=p('39 67 53 65 56 76 49 81 41 80','266 70 273 62 282 67 277 82 268 81')
 const otherPad=p('96 56 108 47 123 35 132 48 129 65 117 71 104 65','187 29 213 31 205 43 205 61 192 63 187 56')
 const otherArm=p('104 63 125 63 126 78 113 81','188 55 205 58 200 74 192 77')
 const magic=p('111 80 131 65 132 84 121 92 118 106 104 105 104 96 113 91','182 60 195 66 203 73 191 88 184 83')
 return function pose(frame,mode,i){
  const l=frame.layers[0],flip=l.mirror?-1:1,attack=mode==='attack',dead=mode==='death'
  const pixels=new Uint32Array(W*H)
  const t=attack?i*PI*4/(countAttack-1):i*PI/3
  if(attack)i=attackTime(i)
  const dying=dead&&i>0
  const lean=attack?curve(i,[[0,0],[6,.04],[15,-.13],[20,.02],[25,.16],[30,.11],[39,-.02],[43,0]]):dying?.22+min(i,12)*.016:.022*sin(t)
  const x=attack?curve(i,[[0,0],[6,3],[15,-6],[19,-10],[25,5],[29,7],[38,-1],[43,0]]):dying?l.x*flip-3:flip*l.x-(back?3:2)
  const y=attack?curve(i,[[0,0],[5,4],[15,-8],[18,-6],[23,6],[29,3],[38,-2],[43,0]]):l.y+68
  const pulse=dying?max(.16,1-i*.08):attack?curve(i,[[0,1],[14,1.36],[19,1.6],[24,1.16],[32,.92],[43,1]]):1+.19*sin(t)
  const set=(a,b,c)=>{
   let u=X+round(a),v=Y+round(b)
   if(u<1||u>=W-1||v<1||v>=H-1)throw Error([a,b,mode,i])
   pixels[v*W+u]=c
  }
  function line(a,b,c,d,w,col){
   let n=Math.ceil(hypot(a-c,b-d))||1
   for(let k=0;k<=n;k++)for(let u=-w;u<=w;u++)for(let v=-w;v<=w;v++)
    if(u*u+v*v<=w*w)set(a+(c-a)*k/n+u,b+(d-b)*k/n+v,col)
  }
  function draw(layer,cx,cy,u,v,angle=0,cloth=0,scale=1,width=1,slope=0,roll=0,mirror=false){
   let {pixels:tex,left,right,top,bottom}=layer
   let co=cos(angle),si=sin(angle),dir=(back&&layer!==blade&&layer!==ferrule?-1:1)*(mirror?-1:1)
   let dx=max(cx-left,right-cx)*scale,dy=max(cy-top,bottom-cy)*scale
   let w=Math.ceil(dx*Math.abs(co)+dy*Math.abs(si))+absCloth(cloth)
   let h=Math.ceil(dx*Math.abs(si)+dy*Math.abs(co))+absCloth(cloth)
   w+=Math.ceil(dx*max(0,width-1)+Math.abs(roll)); h+=Math.ceil(dx*width*Math.abs(slope))
   function absCloth(c){return c?14:1}
   for(let b=-h;b<=h;b++)for(let a=-w;a<=w;a++){
    const weight=cloth?min(1,max(0,b/55)):0
    const wind=weight*cloth*(sin(t-b*.054)+.34*sin(t*2+a*.1))
    // Project the cross-section of the cuirass and crown around the spine.
    const along=((a-wind)*co+b*si)/scale
    const across=(-(a-wind)*si+b*co)/scale
    const relief=max(0,1-(along/(dx*width))**2)
    const q=round(cx+dir*(along-roll*relief)/width)
    const r=round(cy+across-slope*along+weight*3*cos(t+a*.14))
    if(q<left||q>right||r<top||r>bottom)continue
    let c=tex[r*320+q]
    if(!c)continue
    let red=c>>16,g=c>>8&255,blue=c&255
    if(g>red+40&&blue>red+45)c=(min(255,round(red*pulse))<<16)|(min(255,round(g*pulse))<<8)|min(255,round(blue*pulse))
    set(u+a,v+b,c)
   }
  }
  const root=(u,v)=>[x+u*cos(lean)-v*sin(lean),y-66+u*sin(lean)+v*cos(lean)]
  const locked=attack&&i>0&&i<countAttack-1
  const grasp=attack?ease(0,8,i)*(1-ease(32,42,i)):0
  const side=back?-1:1
  // Wind the ribs up before the cut. The hips follow later, the head leads.
  const twist=f=>curve(f,[[0,0],[5,.08],[14,-.67],[16,-.64],[19,-.04],[22,.94],[25,1.31],[28,1.24],[32,.76],[39,-.055],[43,0]])
  const turn=locked?twist(i):0
  const yaw=-.42+turn
  const spread=locked?max(.58,cos(yaw)/cos(.42)):1
  const depth=locked?mix(1.5,-side*15*sin(yaw),grasp):1.5
  const [chestX,chestY]=root(4*turn,-20)
  function shoulder(k){
   if(!locked){const [a,b]=root(k*22,-18);return [a,b+k*1.5]}
   return [chestX+k*22*spread,chestY+2+k*depth]
  }
  const [sx,sy]=shoulder(-1),[fx,fy]=shoulder(1)
  const idle=[-43+sin(t),-74+2*cos(t),.032*sin(t-.3)]
  // Sweep in the ground plane about a vertical axis through the waist.
  // Back views reverse the depth component; opposite facings mirror at export.
  function sweep(time){
   // The hands roll the scythe down into the sweep, then lift it upright.
   const angle=curve(time,[[0,158],[7,163],[14,207],[16,205],[18,171],[20,123],[22,77],[25,37],[27,35],[32,85],[36,140],[39,166],[43,168]])*PI/180
   const co=cos(angle),si=sin(angle),reach=curve(time,[[0,43],[14,42],[20,42],[25,39],[30,36],[43,43]])
   const flat=ease(0,8,time)*(1-ease(35,43,time))
   const lower=curve(time,[[0,0],[26,0],[32,back?10:15],[36,11],[41,0]])
   const wristX=mix(idle[0],-7+co*reach,flat),wristY=mix(idle[1],-69+y+lower+side*(5+.5*si*reach),flat)
   const length=mix(1,hypot(co,si*.5),flat)
   const from=idle[2]-.21
   let to=atan2(co,-side*.5*si)
   if(flat===1)to=atan2(co,-side*.5*si)
   const pitch=mix(from,to,flat),dx=-sin(pitch)*length,dy=cos(pitch)*length
   const point=d=>[wristX+dx*d,wristY+dy*d]
   // The blade's width axis turns with the shaft. The rear view rolls
   // through edge-on when the cutting edge moves to the far side.
   const shear=flat*(.75*si*co)/hypot(co,si*.5)
   const cross=mix(1,side*.5/hypot(co,si*.5),flat)
   const tx=cos(pitch)*cross-sin(pitch)*shear,ty=sin(pitch)*cross+cos(pitch)*shear
   const [ox,oy]=point(-54)
   const bladePoint=(u,v)=>[ox+dx*(.208*u+.978*v)+tx*(.978*u-.208*v),oy+dy*(.208*u+.978*v)+ty*(.978*u-.208*v)]
   return {point,bladePoint}
  }
  const plane=sweep(attack?i:0)
  const [hx,hy]=locked?plane.point(0):dying?[x+6,y-74]:idle
  const [bx,by]=plane.point(31)
  const ang=locked?atan2(hx-bx,by-hy)+.21:dying?0:idle[2]
  const pole=[hx,hy,ang]
  function shaft([u,v,r],d){
   return locked?plane.point(d):[u-d*sin(r-.21),v+d*cos(r-.21)]
  }
  // Inverse sample the same two blade axes used to generate the trail.
  function sweepBlade(){
   const [a,b]=plane.bladePoint(0,0),[u,v]=plane.bladePoint(1,0),[m,n]=plane.bladePoint(0,1)
   const A=u-a,B=v-b,C=m-a,D=n-b,det=A*D-B*C
   for(let j=-70;j<=70;j++)for(let k=-70;k<=70;k++){
    let q=round(34+(D*j-C*k)/det),r=round(20+(A*k-B*j)/det)
    if(q<0||q>=64||r<0||r>=88)continue
    const col=blade.pixels[r*320+q]
    if(col)set(a+j,b+k,col)
   }
  }
  function scythe(){
   const a=ang-.21
   let dx=-sin(a),dy=cos(a)
   const at=d=>shaft(pole,d)
   let [u,v]=at(-54),[m,n]=at(60)
   line(u,v,m,n,3,dark);line(u,v,m,n,2,0x38485e);line(u-1,v,m-1,n,0,0x7194af)
   for(let j of [-18,-15,16,19,52]){
    let [a,b]=at(j)
    line(a-3*dy,b+3*dx,a+3*dy,b-3*dx,1,0x88cce4)
   }
   if(locked)sweepBlade();else draw(blade,34,20,u,v,ang)
   draw(ferrule,60,127,m,n,ang)
  }
  function weaponArm(){
   let ex=(sx+hx)/2-5,ey=(sy+hy)/2+10
   line(sx,sy,ex,ey,7,dark);line(ex,ey,hx,hy,6,0x243954)
   draw(upper,back?244:69,back?71:63,sx,sy+4,atan2(sx-ex,ey-sy))
   draw(fore,back?265:54,back?75:72,hx+5,hy,atan2(ey-hy,ex-hx))
   if(!dying)scythe()
   draw(hand,back?272:47,73,hx,hy,ang*.45)
   draw(pad,back?245:70,back?60:51,sx,sy-6,lean-.14*ang)
  }
  function freeArm(){
   const u=dying?x-15:fx+4+sin(t)*2+(attack?[0,0,1,3,-6,14,15,7,2][i]:0)
   const v=dying?y-87:fy+31+cos(t)*2-(attack?abs(ang)*8:0)
   function abs(z){return Math.abs(z)}
   line(fx,fy,u,v,7,dark);line(fx,fy,u,v,5,0x334a63)
   draw(otherArm,back?197:116,back?62:69,fx,fy+6,lean)
   draw(magic,back?192:115,back?79:94,u,v,atan2(fx-u,v-fy))
   draw(otherPad,back?199:114,back?48:55,fx,fy-7,lean)
   if(!back&&!dying)for(let k=0;k<3;k++){
    let a=u+15*cos(t+k*2.1),b=v+9*sin(t+k*2.1)
    line(a,b-2,a-1,b+2,1,0x53dfff);line(a,b-2,a,b,0,0xeaffff)
   }
  }
  // Both fists follow the same horizontal pole. Keep the near
  // elbow bent as the wrist turns over the far side of the chest.
  function wrist(second){
   let [u,v]=shaft(pole,second?31:0)

   if(second){
    u=mix(fx+4+2*sin(t),u,grasp)
    v=mix(fy+31+2*cos(t),v,grasp)-8*sin(PI*grasp)
   }
   return [u,v]
  }
  function strikeArm(second){
   const [ax,ay]=second?[fx,fy]:[sx,sy]
   const [u,v]=wrist(second)
   const dist=max(1,hypot(u-ax,v-ay))
   const bend=19/(1+(dist/43)**4)
   const ex=(ax+u)/2+(second?1:-1)*mix(second?0:5,bend*.84,grasp)
   const ey=(ay+v)/2+mix(second?0:10,bend*.67,grasp)
   for(const [a,b,c,d] of [[ax,ay,ex,ey],[ex,ey,u,v]]){
    line(a,b,c,d,8,dark);line(a,b,c,d,6,0x253854);line(a,b-2,c,d-2,3,0x527695)
    const r=atan2(d-b,c-a)
    for(const t of [.28,.65]){
     const m=a+(c-a)*t,n=b+(d-b)*t
     line(m-6*sin(r),n+6*cos(r),m+6*sin(r),n-6*cos(r),1,0x13253f)
     line(m-5*sin(r),n+5*cos(r)-1,m+5*sin(r),n-5*cos(r)-1,0,0x93cbe2)
    }
   }
   const theta=atan2(ey-v,ex-u)
   draw(fore,back?265:54,back?75:72,u+5*cos(theta),v+5*sin(theta),theta,0,min(1.1,max(.7,hypot(ex-u,ey-v)/19)))
   draw(upper,back?244:69,back?71:63,ax,ay+4,atan2(ax-ex,ey-ay))
   if(back)return
   if(second)draw(otherPad,back?199:114,back?48:55,ax,ay-7,lean+.08*turn)
   else draw(pad,back?245:70,back?60:51,ax,ay-6,lean-.14*turn)
  }
  function grip(second){
   const [u,v]=wrist(second)
   const rotation=second?ang*grasp:ang
   if(second&&grasp<.22)draw(magic,back?192:115,back?79:94,u,v,atan2(fx-u,v-fy),0,1-grasp*2)
   const close=second?ease(0,.28,grasp):1
   if(!close)return
   draw(hand,back?272:47,73,u,v,rotation,0,second?.91*close:1)
   if(close<.7)return
   const co=cos(rotation-.21),si=sin(rotation-.21)
   for(const d of [-5,-2,1,4]){
    const m=u-d*si,n=v+d*co
    line(m-5*co,n-5*si,m+4*co,n+4*si,1,0x172841)
    line(m-4*co,n-4*si,m+2*co,n+2*si,0,second?0x71ecff:0xb8dcef)
   }
  }

  const drag=locked?twist(i-2.1)*(1-ease(36,43,i)):0
  if(!back)draw(cape,91,70,x,y-76,lean*.5+.31*drag,6)
  if(back){
   if(locked){strikeArm(true);strikeArm(false);scythe();grip(true);grip(false)}
   else freeArm()
  }
  draw(skirt,back?222:92,92,x,y-54,lean*.4,7)
  line(...root(0,-32),x,y-66,12,dark)
  draw(waist,back?221:91,86,x+drag*3,y-60,lean*.3-.09*side*drag)
  function pauldron(k){
   const near=k*(depth-1.5)/15
   const size=1+.15*near
   if(k<0)draw(pad,245,60,sx-3*turn,sy-6,lean-.22*turn,0,size,1+.28*near)
   else {
    const reveal=ease(.38,1.21,turn)
    draw(otherPad,199,48,fx,fy-7,lean+.16*turn,0,1+near*.14,1+near*.22)
    if(reveal>.04)draw(pad,245,60,fx+2,fy-6,lean-.12*turn,0,1.09*reveal,1,0,0,true)
   }
  }
  if(locked){
   const slope=(depth-1.5)/39
   if(back)pauldron(1)
   draw(trunk,back?226:91,70,chestX+side*5*turn,chestY+14,lean*.23,0,1,.46+.54*spread,slope,side*3*turn)
   if(back)draw(cape,224,62,chestX-6*turn,chestY+1,lean*.25+.63*drag,6,1,1,slope*.24)
  }else{
   draw(trunk,back?226:91,70,x,y-72,lean)
   if(back)draw(cape,224,62,...root(0,-19),lean*.5,6)
  }
  const fabric=locked&&!back?pixels.slice():null
  if(locked){
   if(!back){
    strikeArm(true);strikeArm(false);scythe();grip(true);grip(false)
   }else{
    pauldron(-1)
    if(turn>.38)pauldron(1)
   }
  }else{
   if(!back)freeArm()
   weaponArm()
  }
  const [headX,headY]=root(-2,-38)
  const look=locked?twist(i+.85):0
  draw(helm,back?231:90,40,headX+turn*4+look*3,headY+2*look*look,lean*.65+.028*sin(t-.7),0,1,1-.08*look*look,-side*.12*look,side*3*look)
  const out=Buffer.alloc(W*H*4)
  function dot(u,v,c,a=255){
   const j=(v*W+(flip<0?W-1-u:u))*4
   if(u<0||u>=W||v<0||v>=H)return
   out.writeUInt32BE(c*256+round(a),j)
  }
  for(let j=W;j<pixels.length-W;j++){
   let u=j%W,v=Math.floor(j/W),c=pixels[j]
   if(!c&&(pixels[j-1]||pixels[j+1]||pixels[j-W]||pixels[j+W]))c=dark
   if(!c)continue
   if(dying&&i>=9){
    const phase=(i-8)/5,noise=((Math.floor(u/3)*13+Math.floor(v/2)*17+Math.floor(v/4)*29)%61)/61
    const depth=(u-X-x+68)/135
    if(i>=13||depth+noise*.46<phase*1.35)continue
    u+=round(phase*(12+noise*24))
    if(noise<.15)c=0x76ecff
   }
   dot(u,v,c)
  }
  if(attack&&i>=17&&i<=28){
   // Sweep the live blade's cutting contour through the same interpolated
   // transform as the keyframes, fading samples by age. No fixed arc sprite.
   const edge=[]
   for(let r=26;r<=80;r++){
    let q=blade.left
    while(q<=33&&!blade.pixels[r*320+q])q++
    if(q<=33){
     const a=q-34,b=r-20
     if(edge.length){
      const [p,z]=edge.at(-1),steps=Math.ceil(hypot(a-p,b-z)*2)
      for(let h=1;h<steps;h++)edge.push([p+(a-p)*h/steps,z+(b-z)*h/steps])
     }
     edge.push([a,b])
    }
   }
   const start=max(16,i-4.5),fade=ease(16,19,i)*(1-ease(22,29,i))
   const trail=new Uint32Array(W*H)
   for(let s=0;s<=420;s++){
    const t=s/420,projection=sweep(start+(i-start)*t)
    for(let j=0;j<edge.length;j++){
     const [p,q]=edge[j],[a,b]=projection.bladePoint(p,q)
     const u=X+round(a),v=Y+round(b)
     const pos=(v*W+(flip<0?W-1-u:u))*4
     if(out[pos+3]===255&&(!fabric||fabric[v*W+u]!==pixels[v*W+u]||!fabric[v*W+u]))continue
     const z=j/edge.length,bright=z<.05||z>.965
     const alpha=fade*(.34+.66*Math.sqrt(t))*(bright?255:224-66*z)
     const color=bright?0xeaffff:z<.15?0x83ffff:z<.46?0x36deff:0x249fed
     if((trail[pos/4]&255)<alpha)trail[pos/4]=color*256+round(alpha)
    }
   }
   for(let j=0;j<trail.length;j++){
    const c=trail[j],a=c&255
    if(!a)continue
    const pos=j*4
    if(!out[pos+3])out.writeUInt32BE(c,pos)
    else for(let m=0;m<3;m++)out[pos+m]=round(out[pos+m]*(1-a/255)+((c>>>(24-m*8))&255)*a/255)
   }
  }
  // Use the exact ACT positions, stacking order and opacity of the dissolution particles.
  for(const layer of frame.layers.filter(l=>l.type===1)){
   let u=X+flip*layer.x,v=Y+layer.y,alpha=layer.rgba>>>24
   let len=round(3+layer.sx*28)
   for(let d=0;d<len;d++){
    const a=u+d,b=v-round(d*.45)
    if(a<1||a>=W-1||b<1||b>=H-1)continue
    let pos=(b*W+(flip<0?W-1-a:a))*4
    if(out[pos+3]===255&&i<9)continue
    dot(a,b,d<2?0xd6ffff:0x50c9f3,min(245,alpha*1.6))
    if(d<5&&i>=10&&i<20){
     dot(a,b+1,0x2ea6e2,min(255,alpha*2))
     if(d===2)dot(a,b-1,0xffffff,min(255,alpha*2))
    }
   }
  }
  return out
 }
}

// Source pose renderer for the side-by-side timing check.
function original(frame){
 const out=Buffer.alloc(W*H*4)
 for(const l of frame.layers){
  let {w,h,idx}=l.type?{w:128,h:128}:parts[l.sprite]
  const angle=l.angle*PI/180,c=cos(angle),s=sin(angle)
  const ww=Math.ceil((w*l.sx*Math.abs(c)+h*l.sy*Math.abs(s))/2)+1
  const hh=Math.ceil((w*l.sx*Math.abs(s)+h*l.sy*Math.abs(c))/2)+1
  for(let y=-hh;y<=hh;y++)for(let x=-ww;x<=ww;x++){
   let a=Math.floor(((x+.5)*c+(y+.5)*s)/l.sx+Math.floor(w/2))
   let b=Math.floor(((y+.5)*c-(x+.5)*s)/l.sy+Math.floor(h/2))
   if(a<0||a>=w||b<0||b>=h)continue
   if(l.mirror)a=w-1-a
   const u=X+l.x+x,v=Y+l.y+y
   if(u<0||u>=W||v<0||v>=H)continue
   const j=(v*W+u)*4
   const k=l.type?0:idx[b*w+a]
   let alpha=(l.rgba>>>24)*(l.type?smoke[((127-b)*128+a)*4]/255:k?1:0)
   if(!alpha)continue
   const rem=out[j+3]*(1-alpha/255)
   for(let t=0;t<3;t++)out[j+t]=round((out[j+t]*rem+(l.type?0:palette[k*4+t])*alpha)/(rem+alpha))
   out[j+3]=round(rem+alpha)
  }
 }
 return out
}
fs.mkdirSync('poses',{recursive:true})
const front=rig(false),rear=rig(true),gif=[],delay=[]
const meta={name:'Frost Reaper',frameWidth:W,frameHeight:H,groundAnchor:[X,Y],rows:['sw','nw','ne','se'],clips:{}}
let elapsed=0
for(const [group,name] of [[0,'idle'],[1,'move'],[2,'attack'],[4,'death']]){
 let clips=[1,3,5,7].map(d=>actions[group*8+d]),count=group===2?countAttack:clips[0].frames.length,ms=group===2?40:clips[0].ms
 const sheet=Buffer.alloc(W*count*H*4*4),poses=Buffer.alloc(sheet.length)
 meta.clips[name]={frames:count,frameMs:ms,sourceActions:clips.map(c=>c.id),playback:group<2?'loop':group===4?'hold-last':'once',...(group===2?{impactIndex:impact}:{})}
 for(let i=0;i<count;i++){
  let page=Buffer.alloc(4*W*H*4)
  for(let r=0;r<4;r++){
   const src=group===2?round(curve(attackTime(i),[[0,0],[6,1],[15,4],[20,6],[27,8],[43,8]])):i
   const render=r===0||r===3?front:rear
   const pic=group===2&&(i===0||i===count-1)?render(actions[1+r*2].frames[0],'idle',0):render(clips[r].frames[src],name,i)
   const ref=original(clips[r].frames[src])
   for(let y=0;y<H;y++){
    ref.copy(poses,((r*H+y)*count*W+i*W)*4,y*W*4,(y+1)*W*4)
    pic.copy(sheet,((r*H+y)*count*W+i*W)*4,y*W*4,(y+1)*W*4)
    for(let x=0;x<W;x++){
     let j=(y*W+x)*4,k=(y*W*4+r*W+x)*4,a=pic[j+3]/255
     let bg=((x-X)/46)**2+((y-Y)/12)**2<1&&!(group===4&&i>10)?[11,17,29]:[30,40,59]
     for(let m=0;m<3;m++)page[k+m]=round(pic[j+m]*a+bg[m]*(1-a))
     page[k+3]=255
    }
   }
  }
  gif.push(page);delay.push(10*(round((elapsed+ms)/10)-round(elapsed/10)));elapsed+=ms
 }
 await sharp(poses,{raw:{width:W*count,height:4*H,channels:4}}).png().toFile('poses/'+name+'.png')
 await sharp(sheet,{raw:{width:W*count,height:4*H,channels:4}}).png().toFile(name+'.png')
}
fs.writeFileSync('manifest.json',JSON.stringify(meta,null,2))
await sharp(Buffer.concat(gif.slice(12,12+countAttack)),{raw:{width:W*4,height:H*countAttack,channels:4,pageHeight:H}}).gif({delay:100,loop:0,dither:0,effort:3}).toFile('attack-slow.gif')
await sharp(Buffer.concat(gif.slice(12,12+countAttack)),{raw:{width:W*4,height:H*countAttack,channels:4,pageHeight:H}}).gif({delay:delay.slice(12,12+countAttack),loop:0,dither:0,effort:3}).toFile('attack.gif')
await sharp(Buffer.concat(gif),{raw:{width:W*4,height:H*gif.length,channels:4,pageHeight:H}}).gif({delay,loop:0,dither:0,effort:2}).toFile('preview.gif')
