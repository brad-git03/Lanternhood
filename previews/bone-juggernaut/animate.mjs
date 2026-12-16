// Run with node animate.mjs (requires sharp). Native pixel coordinates.
import sharp from 'sharp'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const src=await sharp('rig.png').ensureAlpha().raw().toBuffer()
const W=288,H=224,X=144,Y=191,pi=Math.PI,{sin,cos,round,hypot,atan2}=Math
const ink=0x171622,steel=0x42414e,deep=0x262431,light=0x939998,cyan=0x49efdf
function makeRig(back){
 const dir=back?-1:1,origin=back?225:95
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
   if(Math.min(R,G,B)>220)continue
   texture[y*320+x+160]=(R<<16)|(G<<8)|B
  }
  return {texture,l,r,t,b}
 }
 const helm=part('72 14 112 14 107 41 102 43 100 54 96 59 84 59 80 53 80 42 73 39','210 16 249 16 246 48 237 49 225 44 216 45 218 39 210 36')
 const body=part('75 42 105 40 111 45 105 68 118 73 110 91 82 91 74 81 76 66','210 45 216 42 239 48 230 65 240 76 240 90 206 93 198 76 202 60')
 const waist=part('66 112 74 93 83 89 109 89 119 93 120 110 127 127 108 117 104 106 82 108 80 105 69 114','194 115 205 90 240 90 245 102 232 100 235 118 250 119 250 127 227 111 205 106')
 const cloth=part('81 104 92 110 103 103 102 119 109 134 91 144 81 132','192 126 203 104 230 100 234 120 250 120 243 127 233 126 231 141 207 140 203 127')
 const pad=part('54 31 74 31 81 42 76 50 75 68 61 71 54 67','230 62 237 48 268 33 269 71 252 75 231 69')
 const pad2=part('103 64 111 40 125 28 144 28 141 67 131 70 122 71 105 68','179 27 212 33 212 48 204 53 199 70 182 72')
 const arm=part('58 68 76 68 75 91 66 98 54 91','237 69 264 70 260 84 245 95 238 81')
 const arm2=part('112 70 139 69 134 80 125 84 119 81','182 69 200 66 201 78 197 88 183 84')
 const gauntlet=part('49 75 61 75 62 82 74 85 66 98 59 101 60 108 54 108 49 95','244 83 259 86 270 80 272 108 259 110 246 98')
 const glove=part('51 98 62 100 68 103 66 113 54 115 56 110 50 106','255 106 270 108 270 122 258 120 255 116')
 const free=part('120 85 134 75 149 73 150 99 140 101 137 119 119 119 123 100','171 71 181 73 191 83 199 82 199 111 183 112 182 99 173 94')
 const hammer=part('7 96 41 96 41 110 50 112 51 117 45 121 55 135 39 151 13 148','270 139 266 134 276 124 275 112 280 95 312 99 309 151 286 150')
 const thigh=[part('68 112 79 102 85 128 76 133 64 126','230 122 255 118 256 130 246 138 232 136'),part('103 107 121 114 125 130 108 134 103 125','196 122 207 123 212 138 195 141')]
 const shin=[part('62 113 80 120 86 133 86 149 59 154 58 145 69 139','232 131 251 131 250 147 264 153 259 164 231 163'),part('103 129 112 117 125 124 132 164 111 164 111 142','192 125 202 127 212 134 207 143 212 151 202 157 190 155')]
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
  const pose=atk?curve([[0,0,0,0,0,0,0,0],[3,4,6,.09,6,-3,.18,-.08],[6,8,-2,.16,-10,-40,1.17,-.12],[9,10,-5,.2,10,-69,2.02,-.18],[11,8,-4,.17,11,-70,2.12,-.2],[12,1,0,.04,-11,-61,1.56,.07],[13,-8,6,-.13,-23,-33,.72,.16],[14,-12,12,-.24,-19,0,-.02,.17],[16,-11,11,-.22,-18,-1,-.02,.03],[19,-5,6,-.13,-10,-1,.06,-.02],[23,0,0,0,0,0,0,0]]):
  die?curve([[0,0,0,0,0,0,0,0],[2,8,-3,.22,6,-15,.46,.22],[5,6,8,.09,4,1,.04,.1],[8,1,25,-.13,-5,-10,-.06,-.25],[11,1,24,-.18,-6,-13,-.08,-.27],[15,-10,46,-.58,-6,-34,-.09,-.35],[18,-16,58,-.98,-3,-45,-.12,-.55],[23,-16,58,-1,-3,-45,-.12,-.55]]):
  walk?[3*sin(t),3*cos(2*t),.05*sin(t),-10*cos(t),-5+3*sin(t),.13*cos(t),-.04*sin(t+.6)]:
  [0,2*sin(t),.022*sin(t),sin(t),-sin(t+.4),.045*sin(t-.8),.035*sin(t-.7)]
  let [x,y,lean,wx,wy,pitch,neck]=pose
  const drop=die?Math.max(0,Math.min(1,(i-5)/10)):0
  const pulse=die?Math.max(0,1-i/9):1+.22*sin(t*2)+(atk&&i>=8&&i<=14?.45:0)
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
  function leg(k){
   let s=k?1:-1
   let [kx,ky,fx,fy]=back?(k?[23,134,26,153]:[-17,136,-17,160]):k?[19,127,24,160]:[-22,124,-20,151]
   let phase=(i/n+k*.5)%1
   let stride=walk?(phase<.5?phase*4-1:cos(2*pi*(phase-.5)))*12:0
   let lift=walk&&phase>.5?-12*sin(phase*2*pi):0
   let a=fx+stride+s*drop*16,b=fy+stride*(back?.48:-.48)-lift
   let h=s*12+x*.55,j=100+y*.58
   let u=kx+stride*.48-lift*.75+x*.6-y*.28+s*drop*7,v=ky+y*.25-lift*.6+stride*(back?.25:-.25)+drop*3
   line(h,j,u,v,9,ink);line(h,j,u,v,7,steel)
   draw(thigh[k],kx,ky,u,v,atan2(h-u,v-j)-atan2(s*12-kx,ky-100))
   draw(shin[k],kx,ky,u,v,atan2(u-a,b-v)-atan2(kx-fx,fy-ky),hypot(a-u,b-v)/hypot(kx-fx,fy-ky))
  }
  if(atk&&i>=12&&i<=14){
   const path=back?[[-18,-6],[-58,4],[-99,51],[-101,104]]:[[-18,-3],[-62,16],[-100,71],[-97,134]]
   for(let j=0;j<3;j++)for(let k=0;k<65;k++){
    let t=k/65, [a,b]=path[i-12],[c,d]=path[i-11]
    let u=a*t+c*(1-t)-sin(t*pi)*6+j*2,v=b*t+d*(1-t)+4
    if(k<40||k%3)pixel(u,v,[0x198888,cyan,0xdbffff][j])
   }
  }
  leg(back?1:0);leg(back?0:1)
  const [sx,sy]=root(-28,66),[fx,fy]=root(30,65)
  let hx=(back?-38:-37)+x+wx,hy=(back?114:106)+y+wy
  if(atk&&back)hy-=Math.max(0,1-Math.abs(i-14)/9)*25
  if(die){hx-=12*drop;hy=Math.min(hy,back?120:113)}
  const ex=(sx+hx)/2-13*sin(pitch),ey=(sy+hy)/2+7*Math.abs(sin(pitch))
  function weapon(){
   line(sx,sy,ex,ey,10,ink);line(ex,ey,hx,hy,8,deep)
   draw(arm,-28,71,sx,sy+5,atan2(sx-ex,ey-sy))
   draw(gauntlet,back?-36:-35,back?107:102,hx,hy-5,atan2(ex-hx,hy-ey)-.25)
   let angle=(back?-.29:-.47)+pitch
   let mx=hx-33*cos(angle),my=hy-33*sin(angle)
   line(hx+12*cos(angle),hy+12*sin(angle),mx,my,4,ink)
   line(hx+11*cos(angle),hy+11*sin(angle),mx,my,2,0x624541)
   line(hx,hy-2,mx,my-2,0,0x99705b)
   draw(hammer,back?-62:-65,back?121:122,mx,my,pitch)
   draw(glove,back?-38:-37,back?114:106,hx,hy,pitch*.6)
   draw(pad,-28,61,sx,sy-5,.22*pitch+lean-drop*.5)
  }

  function chainArm(){
   const swing=walk?10*cos(t):atk?pitch*5:2*sin(t-.5)
   let a=fx+6+swing+drop*23,b=Math.min(141,fy+42-Math.abs(swing)*.55-drop*9)
   line(fx,fy,a,b,9,deep)
   draw(arm2,30,71,fx,fy+6,-swing*.04)
   draw(free,back?36:35,back?102:108,a,b,-swing*.032-drop*.6)
   draw(pad2,30,60,fx,fy-5,lean-.12*pitch)
   let u=a+9,v=b-7
   for(let j=0;j<7;j++){
    let r=(walk?.43:.14)*sin(t-.42*j)+pitch*.19+drop*1.1
    let m=u+sin(r)*5,h=v+cos(r)*5
    if(j%2===0){for(const side of [-1,1]){line(u,v,u+2*side,v+2,1,steel);line(u+2*side,v+2,m,h,1,steel)}pixel(u+2,v+2,light)}else{line(u,v,m,h,1,deep);line(u,v,m,h,0,light)}
    u=m;v=h
   }
  }
  if(back)chainArm();else weapon()
  let beltY=96+y*.75
  line(x,beltY,x,beltY+21,13,deep)
  draw(cloth,0,104,x,beltY+8,(walk?.18:.055)*sin(t-.9)+lean*.6,.99-drop*.42)
  line(...root(0,58),x,beltY-7,12,ink)
  if(back){
   line(x-13,beltY+5,x-22,beltY+23,10,ink)
   line(x-13,beltY+5,x-22,beltY+23,8,deep)
   line(x-17,beltY+4,x-26,beltY+22,3,steel)
   line(x-19,beltY+4,x-28,beltY+21,1,light)
   line(x-27,beltY+22,x-13,beltY+24,1,steel)
  }
  draw(waist,0,96,x,beltY,lean*.4)

  draw(body,0,91,x,91+y,lean)
  if(back)weapon();else chainArm()
  let [headX,headY]=root(back?-3:-5,50)
  draw(helm,back?-3:-5,50,headX,headY+drop*5,lean+neck)
  // Contact shock and dust
  if(atk&&i>=14&&i<=19){
   let z=i-14,u=hx-32,v=back?133:157
   for(let j=0;j<24;j++){
    let a=j*2.4,r=(6+z*6)*(.7+.3*sin(j*17))
    let q=u+r*cos(a),h=v+sin(a)*r*.26-(j%4)*z*(6-z)*.85
    line(q,h,q+cos(a)*2,h+1,z<3?1:0,j%3?0xb39c81:cyan)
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
const names=['idle','walk','attack','die'],counts=[16,16,24,24],ms=[110,65,45,70]
const front=makeRig(false),rear=makeRig(true)
const meta={frameWidth:W,frameHeight:H,anchor:[X,Y],rows:[1,5,7,11],clips:{}}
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
    let bg=((x-X)/59)**2+((y-Y)/9)**2<1?0x12151eff:0x303643ff
    board.writeUInt32BE(value||bg,(y*W*4+row*W+x)*4)
   }
  }
  gif.push(board);delay.push(10*(round(ms[j]*(i+1)/10)-round(ms[j]*i/10))+(j===3&&i===n-1?600:0))
 }
 await sharp(sheet,{raw:{width:n*W,height:4*H,channels:4}}).png().toFile(name+'.png')
 meta.clips[name]={frames:n,frameMs:ms[j],loop:j<2,atlasFirstRow:4*j,...(j===2?{impactIndex:14}:{})}
}
await sharp(atlas,{raw:{width:24*W,height:16*H,channels:4}}).png().toFile('juggernaut.png')
fs.writeFileSync('manifest.json',JSON.stringify(meta,null,2))
await sharp(Buffer.concat(gif),{raw:{width:W*4,height:H*gif.length,channels:4,pageHeight:H}}).gif({delay,loop:0,effort:2,dither:0}).toFile('preview.gif')

