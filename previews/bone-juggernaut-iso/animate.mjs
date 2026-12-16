// Run with node animate.mjs (requires sharp). Native pixel coordinates.
import sharp from 'sharp'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const src=await sharp('rig.png').ensureAlpha().raw().toBuffer()
const W=288,H=288,X=144,Y=255,pi=Math.PI,{sin,cos,round,hypot,atan2}=Math
const ink=0x171622,steel=0x42414e,deep=0x262431,light=0x939998,cyan=0x49efdf
function makeRig(back){
 const dir=back?-1:1,origin=back?219:99
 function part(front,rear){
  let a=(back?rear:front).split(' ').map(Number),px=[],py=[]
  for(let i=0;i<a.length;i+=2){px.push((a[i]-origin)*dir);py.push(a[i+1])}
  let texture=new Uint32Array(320*180)
  let l=Math.min(...px),r=Math.max(...px),t=Math.min(...py),b=Math.max(...py)
  for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
   let inside=false
   for(let i=0,j=px.length-1;i<px.length;j=i++){
    if((py[i]>y)!=(py[j]>y)&&x<(px[j]-px[i])*(y-py[i])/(py[j]-py[i])+px[i])inside=!inside
   }
   if(!inside)continue
   let n=(y*320+origin+x*dir)*4
   let [R,G,B]=[src[n],src[n+1],src[n+2]]
   if(src[n+3]<128)continue
   texture[y*320+x+160]=(R<<16)|(G<<8)|B
  }
  return {texture,l,r,t,b}
 }
 const helm=part('84 2 120 2 119 39 107 45 101 50 91 49 88 42 89 26','212 4 254 4 253 35 239 43 223 42 217 38')
 const body=part('83 29 112 24 127 34 110 58 112 66 120 71 114 85 92 83 81 68','207 39 230 38 245 42 231 52 230 66 237 75 231 84 210 82 201 66')
 const waist=part('68 90 77 71 87 69 90 77 103 82 115 78 127 97 117 104 105 100 103 89 94 94 89 90 89 83 78 91','193 90 201 70 210 69 211 82 232 80 242 90 246 109 230 106 226 90 207 90 198 92')
 const cloth=part('82 87 89 84 89 90 98 94 103 89 104 108 99 119 86 120 82 104','204 86 210 86 213 91 227 90 227 106 219 123 201 124')
 const pad=part('60 15 87 15 89 29 84 46 77 53 63 49','229 64 235 48 248 38 270 37 268 73 248 76')
 const pad2=part('108 63 111 51 127 32 150 32 150 69 129 72','180 16 213 16 218 36 210 41 203 49 190 56 181 50')
 const arm=part('68 50 83 47 83 65 72 71 61 65','235 69 262 72 258 84 247 91 239 79')
 const arm2=part('119 68 142 68 143 81 127 85','187 54 202 48 207 63 196 72 182 67')
 const gauntlet=part('54 51 69 50 70 59 79 64 71 76 55 70','245 80 263 75 270 92 261 99 245 90')
 const glove=part('53 70 72 73 70 86 58 88 59 80 53 79','255 94 271 89 271 107 258 106 254 101')
 const free=part('125 83 147 70 153 94 145 103 140 111 125 110 129 94','175 53 184 54 190 66 201 65 196 77 196 89 179 89 179 79 173 69')
 const hammer=part('3 76 32 76 36 94 40 97 37 102 46 115 31 129 6 121','280 87 285 80 286 62 317 60 319 111 279 113')
 const thigh=[part('69 88 79 87 84 81 84 103 69 103','216 111 228 96 244 109 239 123 221 126'),part('103 99 122 102 124 115 102 119','187 89 196 89 204 89 204 102 189 105')]
 const shin=[part('61 108 71 97 84 101 82 114 64 114','217 124 229 116 242 121 237 130 250 132 249 154 214 154'),part('102 115 112 106 124 111 131 159 105 159 103 124','183 100 191 91 204 98 204 109 197 116 183 115')]
 const greave=part('105 121 123 120 126 138 119 135 108 140 105 124','217 124 229 116 242 121 235 131 235 140 218 139')
 const boot=part('105 140 114 134 125 136 131 159 105 159','214 137 228 138 238 128 250 132 249 154 214 154')
 // Sabaton in SW projection. Ankle at (18,6), toe towards (-14,+7).
 // The complete SW pose is mirrored for SE, including both feet.
 const palette={k:0x14111d,d:0x231d2a,b:0x342f3c,m:0x4e4751,s:0x696269,h:0x958887,l:0xc2b5a6}
 const sabaton=[
 '............kkkkkkkkkk',
 '...........kdmmmmmmmmbk',
 '..........kdbbbddddbbbdk',
 '.........kddmssmmmbddbbk',
 '........kbshhhsssmmbddbk',
 '.......kdmsmmsssssmbddbk',
 '......kdbbdddbmmmmbbdddk',
 '.....kshhssmbdddbbbdkkdk',
 '....kshlhlhssmbdddddmbdk',
 '...ksmsshhsssmmbdkkmmbdk',
 '..kmbbdmmsssmmbbdmsbbdk',
 '.kmhhssbddbmbbdmsmbbdk',
 'kshllhhsmmbddmsmbbbdk',
 'kmssshhsssmbsmbbbdk',
 'kbbmmssssmbmbbbdk',
 '.kddbbbbbbbbddk',
 '..kkdddddddddkk',
 '....kkkkkkkk'
 ]
 const shoes=[.84,1].map(scale=>{
  const texture=new Uint32Array(320*180)
  for(let y=0;y<18*scale;y++)for(let x=0;x<24*scale;x++){
   let c=sabaton[Math.floor(y/scale)]?.[Math.floor(x/scale)]
   if(palette[c])texture[(80+y)*320+160+x]=palette[c]
  }
  return {texture,l:0,r:24,t:80,b:98}
 })
 return function render(mode,i,n){
  let buf=Buffer.alloc(W*H*4)
  const t=2*pi*i/n,walk=mode==='walk',atk=mode==='attack',die=mode==='die'
  const curve=keys=>{
   for(let j=1;j<keys.length;j++){
    const [s,...a]=keys[j-1],[e,...b]=keys[j]
    if(i<=e)return a.map((v,k)=>v+(b[k]-v)*(i-s)/(e-s))
   }
   return keys.at(-1).slice(1)
  }
  // root, chest inclination, wrist offset, hammer pitch, head lag
  // Attack wrist keys are absolute. Keep the head planted through compression.
  const pose=atk?curve([
   [0,0,0,0,-36,79,0,0],
   [2,-4,9,-.09,-41,93,-.12,.08],
   [3,-6,14,-.12,-44,98,-.2,.09],
   [4,-4,12,-.05,-46,91,-.21,.02],
   [6,2,6,.07,-53,68,.16,-.1],
   [7,5,1,.13,-55,55,.52,-.15],
   [8,8,-4,.17,-50,42,1.05,-.18],
   [9,9,-6,.21,-39,34,1.68,-.22],
   [10,9,-5,.23,-26,38,2.28,-.21],
   [11,7,-4,.22,-24,39,2.38,-.23],
   [12,2,-1,.08,-34,34,2.04,-.05],
   [13,-5,4,-.11,-55,46,1.36,.14],
   [14,-12,10,-.29,-68,78,.62,.22],
   [15,-17,17,-.42,-62,112,-.11,.2],
   [16,-18,21,-.49,-62,112,-.11,.04],
   [17,-17,19,-.45,-62,112,-.11,.01],
   [18,-15,17,-.4,-62,112,-.11,.09],
   [19,-12,14,-.3,-59,110,-.15,.14],
   [21,-4,5,-.12,-44,92,-.1,.08],
   [23,0,0,0,-36,79,0,0]]):
  die?curve([[0,0,0,0,0,0,0,0],[2,8,-3,.22,6,-15,.46,.22],[5,6,8,.09,4,1,.04,.1],[8,1,25,-.13,-5,-10,-.06,-.25],[11,1,24,-.18,-6,-13,-.08,-.27],[15,-10,46,-.58,-6,-34,-.09,-.35],[18,-16,58,-.98,-3,-45,-.12,-.55],[23,-16,58,-1,-3,-45,-.12,-.55]]):
  walk?[-3.5*sin(t-.12),2.6*cos(2*t-.65)+1.3*sin(t)*(back?1:-1),-.036*sin(t-.3),8*cos(t-.25),-3+4*cos(t-.25)*(back?1:-1)+1.3*sin(2*t),.075*sin(t-.65),.028*sin(t-.55)]:
  [0,2*sin(t),.022*sin(t),sin(t),-sin(t+.4),.045*sin(t-.8),.035*sin(t-.7)]
  let [x,y,lean,wx,wy,pitch,neck]=pose
  if(atk&&back){x*=.65;y*=.66;lean*=.78}
  if(atk){
   const lift=curve([[0,0],[6,0],[9,1],[12,1],[14,0],[23,0]])[0]
   x*=1-lift
   lean*=1-lift
   neck*=1-lift
   y+=lift*4
  }
  const drop=die?Math.max(0,Math.min(1,(i-5)/10)):0
  const pulse=die?Math.max(0,1-i/9):1+.22*sin(t*2)+(atk&&i>=8&&i<=15?.45:0)
  function pixel(x,y,c){
   let u=X+round(x),v=Y-157+round(y)
   if(u<0||u>=W||v<0||v>=H)throw Error([mode,i,u,v])
   const j=(v*W+u)*4
   buf[j]=c>>16;buf[j+1]=(c>>8)&255;buf[j+2]=c&255;buf[j+3]=255
  }
  function line(x,y,a,b,w,c){
   const n=Math.ceil(hypot(a-x,b-y))||1
   for(let k=0;k<=n;k++)for(let dx=-w;dx<=w;dx++)for(let dy=-w;dy<=w;dy++)
    if(dx*dx+dy*dy<=w*w)pixel(x+(a-x)*k/n+dx,y+(b-y)*k/n+dy,c)
  }
  function draw(part,cx,cy,u,v,rot=0,scale=1){
   let {texture,l,r,t,b}=part,co=cos(rot),si=sin(rot)
   let rx=Math.max(cx-l,r-cx),ry=Math.max(cy-t,b-cy)*scale
   let w=Math.ceil(Math.abs(co)*rx+Math.abs(si)*ry),h=Math.ceil(Math.abs(si)*rx+Math.abs(co)*ry)
   for(let a=-w;a<=w;a++)for(let z=-h;z<=h;z++){
    let q=round(cx+a*co+z*si),s=round(cy+(z*co-a*si)/scale)
    if(q<l||q>r||s<t||s>b)continue
    let c=texture[s*320+q+160]
    if(!c)continue
    let g=c>>8&255,bv=c&255,rv=c>>16
    if(g>rv+22&&bv>rv+13)c=(rv<<16)|(Math.min(255,round(rv+(g-rv)*pulse))<<8)|Math.min(255,round(rv+(bv-rv)*pulse))
    pixel(u+a,v+z,c)
   }
  }
  const root=(a,b)=>[x+a*cos(lean)-(b-91)*sin(lean),91+y+a*sin(lean)+(b-91)*cos(lean)]
  function farShin(u,v,a,b){
   line(u,v,a,b-6,7,deep)
   line(u-2,v,a-2,b-7,4,steel)
   line(u-4,v,a-4,b-7,1,0x675c62)
   const m=(a+u)/2,h=(b-6+v)/2
   line(m-5,h-2,m+3,h+2,1,ink)
   line(m-4,h-1,m+2,h+2,0,0x8c7e7b)
  }
  function frontBoot(near,a,b,roll){
   draw(shoes[+near],near?18:15,near?86:85,a+(near?-1:2),b-(near?10:8),roll)
  }
  // Offset the raised ridge toward the toe. Keep the outer hinge on the
  // trailing side, independent of the lower leg's swing.
  let nearPad
  function kneePlate(near,u,v){
   if(back)return
   const drawPlate=()=>{
    const plate=[
     '.......kkkkkkk',
     '.....kkmsssmmbkkk',
     '....kshhssmmmmbbdkk',
     '...kshlhhssmmmbddbdk',
     '..kshllhssmmmbddmmbk',
     '.kshhlhssmmmbddmhsbk',
     'kshhhlhssmmbdddbmbdk',
     'kmshshssmmmbdddbbdk',
     'kmbmshsmmmbbdbbbdk',
     '.kmbmsmmmbbdbbbdk',
     '..kmbbbbbddbbdk',
     '...kmmdddbbdk',
     '....kssmmbdk',
     '.....kbbdk',
     '......kk'
    ]
    const f=near?1:.82
    for(let j=0;j<plate.length*f;j++){
     const row=plate[Math.floor(j/f)]
     for(let c=0;c<row.length*f;c++){
      const col=palette[row[Math.floor(c/f)]]
      if(col)pixel(u+c-round(12*f),v+j-round(6*f),col)
     }
    }
   }
   if(near&&drop<.6)nearPad=drawPlate
   else drawPlate()
  }
  function leg(k){
   let s=k?1:-1
   let [kx,ky,fx,fy]=back?(k?[24,99,27,113]:[-9,124,-9,149]):k?[13,116,18,152]:[-23,101,-26,111]
   const near=back?!k:k
   // Narrow the front stance in both projected axes. Leave texture pivots in source space.
   const inset=back?0:1-drop
   const footIn=(walk?7:9)*inset, kneeIn=(walk?6:7)*inset
   if(walk){
    // Feet move exactly opposite the grid for 13 ticks, including double support.
    const tick=(i+12*k)%24, p=Math.max(0,tick-13)/11
    const stride=tick<=13?2*tick-13:13-26*p*p*(3-2*p)+22*p*(1-p)*(1-2*p)
    const lift=9*sin(pi*p)**1.4
    const z=back?.5:-.5
    const a=fx-s*(3+footIn)+stride, b=fy+(near?-5:5)-s*7*inset+z*stride-lift
    const hip=s*(11-3*inset)+x, top=87+y
    const bend=sin(pi*p)**1.1
    const u=kx-s*(2+kneeIn)+stride*.62-6*bend+x*.6
    const v=ky+(near?-3:4)-s*4*inset+stride*z*.59-7*bend+y*.52
    line(hip,top,u,v,9,ink);line(hip,top,u,v,7,steel)
    draw(thigh[k],kx,ky,u,v,atan2(hip-u,v-top)-atan2(s*11-kx,ky-87))
    const roll=.15*sin(2*pi*p)
    if(near){
     const ankleX=a+(back?2:-1),ankleY=b-13
     line(u,v,ankleX,ankleY,7,deep)
     if(back)draw(boot,fx,fy,a,b,roll);else frontBoot(true,a,b,roll)
     draw(greave,kx,ky,u,v,atan2(u-ankleX,ankleY-v)-atan2(kx-fx-(back?2:-1),fy-13-ky),
      Math.min(1.16,Math.max(.85,hypot(ankleX-u,ankleY-v)/hypot(fx-kx+(back?2:-1),fy-13-ky))))
    }else{
     line(u,v,a,b-6,7,deep)
     if(back)draw(shin[k],fx,fy,a,b,roll);else {farShin(u,v,a,b);frontBoot(false,a,b,roll)}
    }
    kneePlate(near,u,v)
    return
   }
   let a=fx-s*footIn+s*drop*16,b=fy-s*9*inset+(near?0:30*drop)
   let h=s*(12-3*inset)+x*.55,j=87+y*.46
   let u=kx-s*kneeIn+x*.6-y*.28+s*drop*7,v=ky-s*5*inset+y*.17+drop*3
   line(h,j,u,v,9,ink);line(h,j,u,v,7,steel)
   draw(thigh[k],kx,ky,u,v,atan2(h-u,v-j)-atan2(s*12-kx,ky-87))
   if(!back){
    if(near){
     const ax=a-1,ay=b-13
     line(u,v,ax,ay,7,deep)
     frontBoot(true,a,b,-drop*.3)
     draw(greave,kx,ky,u,v,atan2(u-ax,ay-v)-atan2(kx-fx+1,fy-13-ky),hypot(ax-u,ay-v)/hypot(fx-1-kx,fy-13-ky))
    }else{
     farShin(u,v,a,b)
     frontBoot(false,a,b,-drop*.65)
    }
    kneePlate(near,u,v)
    return
   }
   if(!near){line(u,v,a,b-5,7,deep);if(drop>.15||(atk&&i>=13&&i<=20)){line(u,v,a,b-5,5,steel);for(let j=1;j<=3;j++){let t=j/4,m=u+(a-u)*t,h=v+(b-5-v)*t;line(m-4,h+2,m+4,h-2,1,deep);line(m-3,h+1,m+2,h-2,0,light)}}draw(shin[k],fx,fy,a,b,drop*s*.65);return}
   draw(shin[k],kx,ky,u,v,atan2(u-a,b-v)-atan2(kx-fx,fy-ky),hypot(a-u,b-v)/hypot(kx-fx,fy-ky))
  }
  // Hammer centre follows the projected forward axis during the drop.
  const overhead=atk?curve([
   [0,back?-77:-76,back?87:102,back?.3:-.53],
   [3,-56,back?99:130,back?-.11:-.86],
   [5,-49,back?76:94,back?.4:-.31],
   [6,-46,back?45:57,.42],
   [7,-39,8,.93],[8,-27,-28,1.22],[9,-14,-53,1.45],
   [10,0,-65,pi/2],[11,0,-64,pi/2],
   [12,-9,-60,1.42],
   [13,-28,back?-29:-13,1.13],
   [14,-52,back?20:71,back?.93:.36],
   [15,-68,back?78:144,back?.15:-.94],
   [18,-68,back?78:144,back?.15:-.94],
   [19,-68,back?78:144,back?.15:-.94],
   [21,-72,back?82:127,back?.19:-.75],
   [23,back?-77:-76,back?87:102,back?.3:-.53]
  ]):null
  if(atk&&i>=13&&i<=15){
   const [a,b]=[[ -9,-60 ],[-28,back?-29:-13],[-52,back?20:71]][i-13]
   const [c,d]=overhead
   for(let k=0;k<70;k++)for(let j=0;j<3;j++){
    const f=k/70
    if(k>j*10)line(a+(c-a)*f-15+j*4,b+(d-b)*f,a+(c-a)*f-15+j*4,b+(d-b)*f,k>36&&j===0?2:1,[0x216879,cyan,0xbffff5][j])
   }
  }
  leg(back?1:0);leg(back?0:1)
  let [sx,sy]=root(back?-30:-22,back?65:49),[fx,fy]=root(back?22:30,back?47:60)
  let hx=(back?-43:-36)+x+wx,hy=(back?98:79)+y+wy
  if(atk){
   const [mx,my,angle]=overhead
   pitch=angle-(back?.3:-.53)
   hx=mx+(back?36:46)*cos(angle)
   hy=my+(back?36:46)*sin(angle)
  }
  if(die){hx-=10*drop;hy+=drop*(back?13:17)}
  const grasp=atk?curve([[0,0],[1,.25],[2,.68],[3,1],[20,1],[21,.66],[22,.23],[23,0]])[0]:0
  const theta=(back?.3:-.53)+pitch,dx=cos(theta),dy=sin(theta)
  const spacing=back?21:24
  const palmX=hx+dx*(spacing-5),palmY=hy+dy*(spacing-5)
  const leadX=hx-5*grasp*dx,leadY=hy-5*grasp*dy
  const raised=atk?curve([[0,0],[6,0],[9,1],[12,1],[14,0],[23,0]])[0]:0
  sy-=raised*18;fy-=raised*19
  const ex=(sx+hx)/2-13*sin(pitch)-5*raised,ey=(sy+hy)/2+7*Math.abs(sin(pitch))
  function weapon(){
   line(sx,sy,ex,ey,10,ink);line(ex,ey,leadX,leadY,8,deep)
   if(raised>0){
    // Carry the layered arm plates up with the elbow.
    for(const [a,b,c,d] of [[sx,sy,ex,ey],[ex,ey,leadX,leadY]]){
     const ang=atan2(d-b,c-a),nx=-sin(ang),ny=cos(ang)
     line(a,b,c,d,7,deep);line(a-1,b-1,c-1,d-1,5,steel)
     for(const t of [.2,.54,.86]){
      let q=a+t*(c-a),r=b+t*(d-b)
      line(q-7*nx,r-7*ny,q+7*nx,r+7*ny,2,ink)
      line(q-6*nx,r-6*ny-1,q+6*nx,r+6*ny-1,1,0x766d71)
      line(q-5*nx,r-5*ny-2,q-1*nx,r-1*ny-2,0,0xbaac97)
     }
    }
   }
   draw(arm,back?-30:-24,back?74:54,sx,sy+5,atan2(sx-ex,ey-sy))
   draw(gauntlet,back?-43:-36,back?93:74,leadX,leadY-5+10*raised,atan2(ex-leadX,leadY-ey)-.25)
   let angle=theta
   let mx=hx-(back?36:46)*cos(angle),my=hy-(back?36:46)*sin(angle)
   const tail=12+grasp*(spacing-6)
   line(hx+tail*dx,hy+tail*dy,mx,my,4,ink)
   if(grasp){
    line(hx+tail*dx,hy+tail*dy,hx,hy,2,0x79503b)
    for(let d of [tail-1,tail-4,7]){
     let u=hx+d*dx,v=hy+d*dy
     line(u-dy*3,v+dx*3,u+dy*3,v-dx*3,1,0xc19a63)
    }
   }
   line(hx+11*cos(angle),hy+11*sin(angle),mx,my,2,0x624541)
   line(hx,hy-2,mx,my-2,0,0x99705b)
   for(let j of [14,19,23]){
    const co=cos(angle),si=sin(angle),u=hx-j*co,v=hy-j*si
    line(u-2*si,v+2*co,u+2*si,v-2*co,1,j===19?0x402633:0xb48c58)
    pixel(u+2*si,v-2*co,0xffe1ae)
   }
   draw(hammer,back?-77:-76,back?87:103,mx,my,pitch+raised*(back?-.32:.06))
   draw(glove,back?-43:-36,back?98:79,leadX,leadY,pitch*.6)
   draw(pad,back?-30:-22,back?60:44,sx,sy-5,.22*pitch+lean-drop*.5)
  }

  function chainArm(){
   if(atk&&grasp>0){
    // The chain wrist closes over the butt of the handle. Solve the
    // elbow from the two endpoints, keeping a visible bend at the top.
    const a=(fx+(back?9:6))*(1-grasp)+palmX*grasp
    const b=(fy+(back?34:42))*(1-grasp)+palmY*grasp+9*sin(pi*grasp)
    const dist=Math.max(1,hypot(a-fx,b-fy))
    const bend=Math.sqrt(Math.max(16,29*29-dist*dist/4))
    const elbowX=(fx+a)/2+(b-fy)*bend/dist*(1-2*raised)
    const elbowY=(fy+b)/2-(a-fx)*bend/dist
    for(const [x0,y0,x1,y1] of [[fx,fy,elbowX,elbowY],[elbowX,elbowY,a,b]]){
     line(x0,y0,x1,y1,9,ink)
     line(x0,y0,x1,y1,7,deep)
     line(x0-1,y0-2,x1-1,y1-2,4,steel)
     for(let d of [.25,.58,.85]){
      const p=x0+(x1-x0)*d,q=y0+(y1-y0)*d,r=atan2(y1-y0,x1-x0)
      line(p-7*sin(r),q+7*cos(r),p+7*sin(r),q-7*cos(r),1,ink)
      line(p-5*sin(r),q+5*cos(r)-1,p+5*sin(r),q-5*cos(r)-1,0,0x827882)
     }
    }
    draw(arm2,back?25:32,back?57:74,fx,fy+5,atan2(fx-elbowX,elbowY-fy))
    draw(pad2,back?22:30,back?42:55,fx,fy-5,lean-.09*pitch)
    const rot=atan2(elbowX-a,b-elbowY)
    draw(free,back?31:36,back?81:102,a,b,rot,Math.min(1.05,hypot(elbowX-a,elbowY-b)/24))
    let u=a+7*sin(rot),v=b-7*cos(rot)
    const lag=curve([[0,0],[4,.65],[8,.5],[11,-.12],[13,1.15],[15,1.95],[16,1.1],[18,-.37],[20,.25],[23,-.2]])[0]
    for(let j=0;j<7;j++){
     let r=lag+.25*sin(j*.64-i*.64)
     let m=u+sin(r)*4,h=v+cos(r)*4
     line(u,v,m,h,1,ink)
     for(let sign of [-1,1])line(u,v,(m+u)/2+sign*(j%2?0:2)*cos(r),(v+h)/2-sign*(j%2?0:2)*sin(r),0,0x9d8d89)
     u=m;v=h
    }
    return
   }
   const swing=walk?-9*cos(t-.18):atk?curve([[0,0],[3,8],[8,-10],[11,-17],[13,1],[16,22],[19,14],[23,0]])[0]:2*sin(t-.5)
   let a=fx+(back?9:6)+swing+drop*23,b=Math.min(141,fy+(back?34:42)+(walk?swing*(back?.5:-.5)-2:-Math.abs(swing)*.55)-drop*9)
   if(atk)b+=curve([[0,0],[3,1],[10,-24],[12,-18],[16,-27],[19,-12],[23,0]])[0]
   line(fx,fy,a,b,9,deep)
   if(atk){
    line(fx,fy,a,b,6,steel)
    for(let p of [.28,.48,.68]){
     let u=fx+(a-fx)*p,v=fy+(b-fy)*p,r=atan2(b-fy,a-fx)
     line(u-7*sin(r),v+7*cos(r),u+7*sin(r),v-7*cos(r),2,ink)
     line(u-6*sin(r),v+6*cos(r),u+6*sin(r),v-6*cos(r),1,0x746974)
    }
   }
   draw(arm2,back?25:32,back?57:74,fx,fy+6,-swing*.04)
   draw(free,back?31:36,back?81:102,a,b,-swing*.032-drop*.6)
   draw(pad2,back?22:30,back?42:55,fx,fy-5,lean-.12*pitch)
   let u=a+9+(walk?1:0),v=b-5
   for(let j=0;j<7;j++){
    let r=(walk?.23:.14)*sin(t-.32*j+(walk?1.65:0))+pitch*.19+drop*1.1
    if(atk)r+=curve([[0,0],[5,.15],[11,-.65],[13,-.32],[16,1.1],[19,-.6],[23,0]])[0]*cos(.15*j)
    let m=u+sin(r)*5,h=v+cos(r)*5
    if(j%2===0){pixel(u+1,v,light);for(const side of [-1,1]){line(u,v,u+2*side,v+2,1,steel);line(u+2*side,v+2,m,h,1,steel)}pixel(u+2,v+2,light)}else{line(u,v,m,h,1,deep);line(u,v,m,h,0,light)}
    u=m;v=h
   }
  }
  if(back)chainArm();else weapon()
  let beltY=84+y*.76
  line(x,beltY,x,beltY+13,11,deep)
  draw(cloth,back?3:-6,92,x+(back?3:-6),beltY+8,(walk?.095:.055)*sin(t-.9)+lean*.6,.99-drop*.42)
  line(...root(0,58),x,beltY-7,12,ink)
  if(drop<.6)nearPad?.()
  draw(waist,0,84,x,beltY,lean*.4)

  draw(body,0,84,x,84+y,lean)
  if(back)weapon();else chainArm()
  let [headX,headY]=root(back?-10:2,40)
  headX*=1-raised*.85
  draw(helm,back?-10:2,40,headX,headY+drop*5,lean+neck)
  if(atk&&grasp===1){
   if(back&&!raised){
    // Visible part of the far bracer where it emerges past the torso.
    const reach=Math.max(0,Math.min(14,x-28-palmX))
    const angle=atan2(fy+9-palmY,fx-palmX)
    const a=palmX+reach*cos(angle),b=palmY+reach*sin(angle)
    line(palmX,palmY,a,b,7,ink)
    line(palmX,palmY,a,b,5,steel)
    line(palmX,palmY-3,a,b-3,1,0x776b71)
    if(reach>9)draw(free,31,81,palmX,palmY,angle+pi/2,.5)
   }
   if(!back&&i>=6&&i<=14){
    const [mx,my]=overhead
    line(leadX,leadY,mx,my,4,ink)
    line(leadX,leadY,mx,my,2,0x84543a)
    draw(hammer,-76,103,mx,my,pitch+raised*.06)
   }
   // The knuckles overlap the shaft even where the handle crosses the torso.
   line(leadX,leadY,palmX+dx*10,palmY+dy*10,4,ink)
   line(leadX,leadY,palmX+dx*10,palmY+dy*10,2,0x84543a)
   for(let d of [9,spacing-9,spacing+8]){
    let a=leadX+d*dx,b=leadY+d*dy
    line(a-3*dy,b+3*dx,a+3*dy,b-3*dx,1,0xd4b075)
   }
   for(const [a,b] of [[leadX,leadY],[palmX,palmY]]){
    draw(glove,back?-43:-36,back?98:79,a,b,pitch)
    for(let d of [-4,-1,2,5]){
     let u=a+d*dx,v=b+d*dy
     line(u-4*dy,v+4*dx,u+4*dy,v-4*dx,1,ink)
     line(u-3*dy,v+3*dx,u+3*dy,v-3*dx,1,0x534c55)
     line(u+dy,v-dx,u+3*dy,v-3*dx,0,0xac9d93)
    }
   }
  }
  // Contact shock and dust
  if(atk&&i>=15&&i<=20){
   const z=i-15,u=-68,v=back?100:168
   // Ground shock and individual pieces of debris settle at different speeds.
   for(let k=0;k<130;k++){
    let angle=k*2*pi/130,r=10+z*6
    if(z<4 && (z<2||sin(angle*7+z)>.15))
     pixel(u+r*cos(angle),v+.34*r*sin(angle),[0xffffcd,cyan,0x35a693,0x477577][z])
   }
   for(let j=0;j<32;j++){
    let a=j*2.4,r=(9+z*6)*(.55+.45*sin(j*17)),life=3+j%4
    if(z>=life)continue
    let q=u+r*cos(a),h=v+sin(a)*r*.33-(1+j%4)*z*(life-z)*1.16
    let c=j%3?0xb59777:0x65ffea
    line(q,h,q+cos(a)*2,h+1,z<3?1:0,j%3?0x64515c:c)
    pixel(q,h-1,z===0?0xfffbee:c)
   }
  }
  if(die&&i>=13){
   for(let j=0;j<40;j++){
    let a=j*2.4,z=(i-13)*1.7
    let u=cos(a)*(20+z*2.3),v=148+sin(a)*8-z*(j%5)
    if(j%12>i-14)line(u,v,u+1,v+1,0,j%3?0xad9678:cyan)
   }
  }
  // One pixel contour on newly exposed edges
  const res=Buffer.from(buf)
  for(let j=W*4;j<buf.length-W*4;j+=4)
   if(!buf[j+3]&&(buf[j-1]||buf[j+7]||buf[j-W*4+3]||buf[j+W*4+3]))res.writeUInt32BE(ink*256+255,j)
  return res
 }
}
const names=['idle','walk','attack','die'],counts=[16,24,24,24],ms=[110,45,45,70]
const slamMs=[70,90,90,140,110,90,80,70,60,60,80,160,50,40,30,90,60,80,130,90,80,70,60,60]
const front=makeRig(false),rear=makeRig(true)
const meta={frameWidth:W,frameHeight:H,anchor:[X,Y-23],rows:[1,5,7,11],clips:{}}
let atlas=Buffer.alloc(W*24*H*16*4),gif=[],delay=[]
for(let j=0;j<4;j++){
 let name=names[j],n=counts[j],sheet=Buffer.alloc(W*n*H*4*4)
 for(let i=0;i<n;i++){
  let a=front(name,i,n),b=rear(name,i,n)
  let board=Buffer.alloc(W*4*H*4)
  for(let row=0;row<4;row++){
   let data=row===0||row===3?b:a
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    let value=data.readUInt32BE((y*W+((row===0||row===1)?W-1-x:x))*4)
    sheet.writeUInt32BE(value,((row*H+y)*W*n+i*W+x)*4)
    atlas.writeUInt32BE(value,(((j*4+row)*H+y)*W*24+i*W+x)*4)
    let gx=x-(j===1?i*2*(row<2?-1:1):0),gy=y-(j===1?i*(row===0||row===3?1:-1):0)
    let bg=((x-X)/59)**2+((y-Y+23)/16)**2<1?0x12151eff:((gx+2*gy)%96===0||(gx-2*gy)%96===0?0x414858ff:0x303643ff)
    board.writeUInt32BE(value||bg,(y*W*4+row*W+x)*4)
   }
  }
  gif.push(board);delay.push(j===2?slamMs[i]:10*(round(ms[j]*(i+1)/10)-round(ms[j]*i/10))+(j===3&&i===n-1?600:0))
 }
 await sharp(sheet,{raw:{width:n*W,height:4*H,channels:4}}).png().toFile(name+'.png')
 meta.clips[name]={frames:n,frameMs:j===2?undefined:ms[j],loop:j<2,atlasFirstRow:4*j,...(j===1?{footfallIndices:[0,12],cycleTravelPx:[[48,-24],[48,24],[-48,24],[-48,-24]]}:{}),...(j===2?{twoHandedFrames:[3,20],impactIndex:15,impactOffsets:[[68,-34],[68,34],[-68,34],[-68,-34]],durationMs:slamMs}:{})}
}
await sharp(atlas,{raw:{width:24*W,height:16*H,channels:4}}).png().toFile('juggernaut.png')
fs.writeFileSync('manifest.json',JSON.stringify(meta,null,2))
await sharp(Buffer.concat(gif.slice(40,64)),{raw:{width:W*4,height:H*24,channels:4,pageHeight:H}}).gif({delay:slamMs,loop:0,effort:2,dither:0}).toFile('attack.gif')
await sharp(Buffer.concat(gif.slice(16,40)),{raw:{width:W*4,height:H*24,channels:4,pageHeight:H}}).gif({delay:delay.slice(16,40),loop:0,effort:2,dither:0}).toFile('walk.gif')
await sharp(Buffer.concat(gif),{raw:{width:W*4,height:H*gif.length,channels:4,pageHeight:H}}).gif({delay,loop:0,effort:2,dither:0}).toFile('preview.gif')

