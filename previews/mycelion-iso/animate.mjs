import sharp from 'sharp'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const meta=JSON.parse(fs.readFileSync('mycelion-animation.json'))
const art=await sharp('concept.png').ensureAlpha().raw().toBuffer()
const {round,sin,cos,PI,hypot,atan2,max,min}=Math
const size=144,unit=.128,ink=0x1c1020
function rig(rear){
 function layer(f,r=f){
  const a=(rear?r:f).split(' ').map(s=>s.split(',').map(Number))
  const tex=new Uint32Array(887*887)
  for(let y=0;y<887;y++){
   const xx=[]
   for(let i=0;i<a.length;i++){
    const [u,v]=a[i],[w,z]=a[(i+1)%a.length]
    if((v>y)!=(z>y))xx.push(round(u+(y-v)*(w-u)/(z-v)))
   }
   xx.sort((a,b)=>a-b)
   for(let i=0;i<xx.length;i+=2)for(let x=xx[i];x<xx[i+1];x++){
    let j=(y*1774+x+(rear?887:0))*4
    if(art[j+3]>150)tex[y*887+x]=art.readUInt32BE(j)>>>8
   }
  }
  return tex
 }
 const crown=layer('0,0 887,0 880,360 752,367 701,327 636,354 629,335 526,369 457,375 414,388 253,382 178,408 0,433',
 '0,0 887,0 879,431 731,381 651,403 591,410 577,451 524,420 460,420 407,459 365,500 322,479 291,439 238,401 215,436 188,372 150,314 109,314 0,351')
 const trunk=layer('333,323 620,300 663,400 649,465 608,516 634,573 555,637 344,673 314,560 360,519 350,466 416,418',
 '190,343 498,348 552,458 504,493 521,563 454,608 407,688 264,646 198,575 236,524 243,447')
 const legs=[layer('314,555 418,528 538,604 480,702 559,785 548,885 229,885 243,747 308,721 357,653','102,529 213,512 296,575 310,638 187,676 96,647'),layer('482,511 587,489 724,614 687,700 511,682 471,656','263,541 387,509 512,669 611,830 549,884 289,885 293,754 373,707 289,648')]
 const biceps=[layer('140,527 180,397 265,368 445,413 420,532 356,530 285,559 178,539','124,333 215,312 305,385 325,433 216,453 156,429'),
 layer('625,346 705,322 783,395 715,479 656,484 645,395','464,442 551,394 660,401 744,491 678,574 592,643 534,558 488,548')]
 const fists=[layer('20,507 137,509 268,544 324,601 326,718 233,791 29,807','22,332 112,307 172,370 233,407 239,511 44,520'),
 layer('652,439 732,357 855,362 878,592 641,606','541,634 624,530 698,489 837,532 839,758 568,781')]
 const claws=layer('347,692 463,710 567,872 229,884 251,787','353,703 454,701 601,868 294,880 294,760')
 const wood=layer('334,536 473,493 504,639 350,637')
 return function draw(name,q){
  const out=Buffer.alloc(144*144*4)
  const walk=name==='walk',atk=name==='attack',cast=name==='cast',die=name==='death'
  const t=q*PI*2/meta.clips[name].framesPerDirection
  function tween(keys){
   for(let j=1;j<keys.length;j++){
    let [a,...v]=keys[j-1],[b,...w]=keys[j]
    if(q<=b)return v.map((n,k)=>n+(w[k]-n)*(q-a)/(b-a))
   }
   return keys.at(-1).slice(1)
  }
  // Body offset, lean, cap lag, light, left and right hand targets, crown tilt.
  const base=[0,0,0,0,1,-34,105,35,103,0]
  const [x,y,lean,lag,gl,lx,ly,rx,ry,tilt]=atk?tween([
   [0,...base],[1,-4,3,-.12,2,.9,-43,84,38,109,.03],
   [2,-6,-5,-.16,-2,1.3,-34,28,40,101,-.13],[2.46,-4,-5,-.1,-1,1.4,-24,22,40,102,-.05],
   [2.8,1,1,.14,-2,1.45,8,56,41,105,.12],
   [3,5,13,.23,5,1.2,rear?43:47,115,24,110,.14],[4,4,12,.2,3,.94,41,115,22,111,.06],
   [5,2,6,.1,0,1,-13,110,37,108,-.04],[6,...base]]):
  cast?tween([[0,...base],[1,0,-3,0,-2,1.35,-40,88,41,88,0],[2,0,-8,0,-4,1.85,-47,67,47,67,-.04],
   [2.48,0,-8,0,-5,2,-48,64,48,64,-.03],[3,4,13,.1,5,2.1,-15,117,32,117,.08],
   [4,3,12,.09,4,1.65,-16,117,32,117,.05],[5,1,6,.05,1,1.2,-26,110,35,109,.02],[6,...base]]):
  die?tween([[0,...base],[1,-4,-2,-.14,-2,.68,-40,95,33,96,-.11],[2,1,10,.08,2,.42,-37,114,37,113,.06],
   [3,4,22,.16,4,.2,-33,116,36,116,.16],[4,1,39,.1,6,.04,-37,117,37,117,.15],[5,0,57,0,7,0,-36,120,35,120,-.1],[6,0,68,0,8,0,-34,122,34,122,.04]]):
  walk?[2*cos(t),3*cos(t*2),.055*sin(t),1.5*sin(t*2),1+.15*sin(t),-34-10*cos(t),102+4*sin(t),35+10*cos(t),102-4*sin(t),.04*cos(t)]:
  [sin(t),2*cos(t),.017*sin(t),2*cos(t-.6),1+.3*sin(t),-34-2*sin(t),105+3*cos(t-.9),35+2*sin(t),103+3*cos(t+.1),.03*sin(t)]
  const fall=die?max(0,(q-2)/4):0
  const squat=1-max(0,y)*.009
  function dot(u,v,c){
   u=round(72+u);v=round(v)
   if(u<0||u>=144||v<0||v>=144)return
   out.writeUInt32BE(c*256+255,(v*144+u)*4)
  }
  function stroke(a,b,c,d,r,col){
   let n=round(hypot(c-a,d-b))+1
   for(let k=0;k<=n;k++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++)
    if(i*i+j*j<=r*r)dot(a+(c-a)*k/n+i,b+(d-b)*k/n+j,col)
  }
  function stamp(tex,cx,cy,u,v,rot=0,sx=1,sy=sx){
   let co=cos(rot),si=sin(rot)
   for(let z=0;z<144;z++)for(let j=-72;j<72;j++){
    let a=round(cx+((j-u)*co+(z-v)*si)/(unit*sx))
    let b=round(cy+((z-v)*co-(j-u)*si)/(unit*sy))
    if(a<0||a>=887||b<0||b>=887)continue
    let c=tex[b*887+a]
    if(!c)continue
    let R=c>>16,G=c>>8&255,B=c&255
    if(G>R+14&&B>R+10){
     let p=gl
     R=min(255,R*p+max(0,p-1)*55);G=min(255,G*p);B=min(255,B*p)
    }
    let shade=1-fall*.46
    dot(j,z,round(R*shade)<<16|round(G*shade)<<8|round(B*shade))
   }
  }
  function leg(k){
   let s=k?1:-1,phase=(q/6+(k?0:.5))%1
   let dx=walk?9*(phase<.5?1-phase*4:-cos(phase*2*PI)):0
   let lift=walk?max(0,-sin(phase*2*PI))*10:0
   const near=rear?k:!k
   let footX=s*16+dx+s*fall*5,footY=(near?132:117)+fall*(near?0:13)-lift+(rear?-1:1)*dx*.48
   let h=footY-96-y*.35
   let ang=(atan2(s*13+x*.5-footX,max(10,h))-atan2(-5*s,31))*(1-fall)
   stamp(legs[k],rear?(k?435:223):(k?575:398),near?840:640,footX,footY,ang,1,max(.28,h/(near?39:22)))
  }
  leg(rear?0:1);leg(rear?1:0)
  const rootY=93+y*.62-fall*14
  function arm(k){
   let s=k?1:-1,a=x+s*21+lean*21,b=74+y*.78-fall*9
   let u=k?rx:lx,v=k?ry:ly
   const near=rear?k:!k
   const bias=cast||atk?max(0,1-Math.min(q,6-q)*.65):1-fall
   v+=(near?4:-14)*bias
   u+=s*3*bias
   if(rear&&atk&&!k){
    let reach=min(1,max(0,q-2),max(0,5-q))
    v-=17*reach;u+=7*reach
   }
   const swing=atk&&!k
   const ang=(atan2(a-u,v-b)-s*-.42)*(1-fall)
   let wrist=swing?tween([[0,0],[1,.5],[2,2.35],[2.48,2.64],[2.82,1.4],[3,-.45],[4,-.52],[5,-.3],[6,0]])[0]:
    cast?s*-.6*sin(q*PI/3):near?ang*.5:ang*.15
   let m=u+sin(wrist)*10,h=v-cos(wrist)*10
   let elbowX=(a+m)/2+s*(swing?6:3),elbowY=(b+h)/2+4
   for(let [r,c] of [[10,ink],[8,0x432333],[5,0x70402d],[2,0xa76c3f]]){
    stroke(a,b,elbowX,elbowY,r,c);stroke(elbowX,elbowY,m,h,r,c)
   }
   if((swing&&q>2.7&&q<5)||(!near&&hypot(u-a,v-b)>26)){
    for(let n=1;n<5;n++){
     stamp(wood,390,550,a+(m-a)*n/5,b+(h-b)*n/5,atan2(a-m,h-b),1.02,1.25)
    }
   }
   stamp(biceps[k],rear?(k?568:225):(k?693:312),rear?(k?469:391):(k?400:437),a,b,ang,1,(1-fall*.62)*min(1.6,max(.7,hypot(u-a,v-b)/34)))
   let w=swing&&q>=3&&q<=4?1.13:1
   stamp(fists[k],rear?(k?679:141):(k?750:189),rear?(k?627:411):(k?479:646),u,v,wrist,w,1-fall*.54)
   if(cast&&q>=1.65&&q<=4.4){
    const spread=q<3
    stamp(claws,413,776,u,v+(spread?-12:10),spread?PI+s*.3:s*-.12,.83,.74)
    for(let j=0;j<6;j++){
     let z=q*5+j*2.4
     dot(u+sin(z)*15,v+cos(z)*7-(spread?17:2),j%2?0x68ffe6:0xffdb63)
    }
   }
  }
  if(!rear)arm(1);else arm(0)
  stamp(trunk,rear?367:466,500,x+lean*16,rootY,lean,1,1-fall*.6)
  if(!rear)arm(0);else arm(1)
  const capY=68+y+lag-fall*31
  stamp(crown,444,300,x+lean*34,capY,lean*.46+tilt,1,1-fall*.4)
  
  if(atk&&rear&&q>=3&&q<=4)stamp(fists[0],141,411,lx+7,ly-17,-.45,1.04,1)
  if(atk&&q>=1.4&&q<3.1&&!rear)arm(0)
  if(cast&&q>=1.5&&q<=4.5&&!rear){arm(0);arm(1)}
  if(die&&q>2&&q<6)for(let j=0;j<22;j++){
   let a=j*2.4,r=(q-2)*8
   dot(sin(a)*(30+r*.8),107+cos(a)*14-r*(j%3),j%2?0xc48333:0xffcd59)
  }
  let edge=[]
  for(let p=0;p<144*144;p++)if(out[p*4+3]&&(p<144||p>=143*144||p%144===0||p%144===143))edge.push([p%144,Math.floor(p/144)])
  if(edge.length)console.log(name,q,rear,edge.length,edge[0])
  let res=Buffer.from(out)
  for(let j=576;j<out.length-576;j+=4)if(!out[j+3]&&(out[j-1]||out[j+7]||out[j-573]||out[j+579]))res.writeUInt32BE(ink*256+255,j)
  return res
 }
}

const F=rig(false),B=rig(true)
const frames={},timings={}
for(let [name,clip] of Object.entries(meta.clips)){
 const times=[],ids=[]
 clip.durationMs.forEach((d,i)=>{
  let count=clip.playback!=='loop'&&i===clip.durationMs.length-1?1:max(1,round(d/48))
  for(let j=0;j<count;j++){
   times.push(round(d*(j+1)/count)-round(d*j/count))
   ids.push(i+j/count)
  }
 })
 timings[name]=times
 frames[name]=ids.map(i=>{
  let a=F(name,i),b=B(name,i),buf=Buffer.alloc(144*576*4)
  for(let r=0;r<4;r++)for(let y=0;y<144;y++)for(let x=0;x<144;x++){
   let c=(r<2?a:b).readUInt32BE((y*144+((r===1||r===2)?143-x:x))*4)
   buf.writeUInt32BE(c,((r*144+y)*144+x)*4)
  }
  return buf
 })
 for(let smooth of [false,true]){
  const pics=frames[name].filter((_,i)=>smooth||Number.isInteger(ids[i]))
  let width=144*pics.length
  const sheet=Buffer.alloc(width*576*4)
  pics.forEach((p,i)=>{for(let y=0;y<576;y++)p.copy(sheet,(y*width+i*144)*4,y*576,y*576+576)})
  await sharp(sheet,{raw:{width,height:576,channels:4}}).png().toFile((smooth?'smooth/':'')+'mycelion-'+name+'-4dir.png')
 }
}
fs.writeFileSync('times.json',JSON.stringify(timings))

const effects={}
for(let [key,e] of Object.entries(meta.effects)){
 effects[key]=await sharp(e.file).ensureAlpha().raw().toBuffer()
}
let pages=[],delays=[],time=0
function overlay(dst,src,w,h,left,top,sx=0,stride=w){
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(y+top<0||y+top>=176||x+left<0||x+left>=192)continue
  let i=4*(y*stride+x+sx),j=4*((y+top)*192+x+left)
  if(!src[i+3])continue
  let a=src[i+3]/255
  for(let k=0;k<3;k++)dst[j+k]=round(dst[j+k]*(1-a)+src[i+k]*a)
 }
}
for(const name of ['idle','walk','walk','attack','cast','death']){
 let clip=meta.clips[name],ms=0
 for(let [i,pic] of frames[name].entries()){
  const page=Buffer.alloc(768*176*4)
  for(let r=0;r<4;r++){
   const dir=meta.rowOrder[r],dst=Buffer.alloc(192*176*4)
   for(let y=0;y<176;y++)for(let x=0;x<192;x++)
    dst.writeUInt32BE(((x-96)/46)**2+((y-139)/13)**2<1?0x10111dff:((Math.abs((x+2*y)%96-48)<1||Math.abs((x-2*y+480)%96-48)<1)?0x343448ff:0x242434ff),(y*192+x)*4)
   function fx(key,at,pos){
    let e=meta.effects[key],t=ms-at,j=0
    if(t<0)return
    while(j<e.frames&&t>=e.durationMs[j])t-=e.durationMs[j++]
    if(j>=e.frames)return
    let {width:w,height:h}=e.frameSize
    overlay(dst,effects[key],w,h,24+pos.x-e.groundAnchor.x,12+pos.y-e.groundAnchor.y,j*w,w*e.frames)
   }
   if(name==='walk')for(let k of [0,3])fx('footfall-dust',k?350:0,clip.footfallOrigins[dir][k])
   overlay(dst,pic.subarray(r*144*144*4),144,144,24,12)
   if(name==='attack')fx('slam-shockwave',390,clip.impactOrigins[dir])
   if(name==='cast')fx('canopy-spores',110,clip.bodyFx.origins[dir])
   for(let y=0;y<176;y++)dst.copy(page,(y*768+r*192)*4,y*768,(y+1)*768)
  }
  pages.push(page)
  let dt=timings[name][i]||850
  delays.push((round((time+dt)/10)-round(time/10))*10)
  time+=dt;ms+=dt
 }
}
await sharp(Buffer.concat(pages),{raw:{width:768,height:pages.length*176,channels:4,pageHeight:176}}).gif({loop:0,delay:delays,dither:0,effort:3}).toFile('preview.gif')

