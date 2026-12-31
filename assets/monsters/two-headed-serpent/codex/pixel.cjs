const fs=require('fs'), meta=require('./model.json')
const data=(name,T)=>new T(Uint8Array.from(fs.readFileSync(name+'.bin')).buffer)
const P=data('poses',Float32Array),F=data('faces',Uint32Array)
const rest=data('rest',Float32Array)
const wear=new Float32Array(9216)
function hash(x,y,z){
 let n=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791)
 n=Math.imul(n^(n>>>16),0x45d9f3b)
 return ((n^(n>>>16))>>>0)/4294967296
}
function surface(i,U,V,m){
 const a=3*F[i],b=3*F[i+1],c=3*F[i+2]
 function at(k){return .1*(rest[a+k]*(1-U-V)+rest[b+k]*U+rest[c+k]*V)}
 const x=at(0),y=at(1),z=at(2)
 const grain=hash(Math.floor(x*4.6),Math.floor(y*4.6),Math.floor(z*6.2))
 const strata=Math.sin(21*z+3*x+1.8*y+Math.sin(6*x-3*y)*.9)
 const chip=hash(Math.floor(x*7),Math.floor(y*7),Math.floor(z*8))
 if(m===4||m===5)return grain>.88?1.23:chip<.09?.7:grain<.3?.9:1
 if(m===1||z>5.18)return 1
 const vein=Math.abs(Math.sin(x*5.2+y*5+z*2.8+6.8*Math.sin(z*9+2*y)))
 if(vein<.15&&grain<.6)return .64
 if(chip>.947)return 1.32
 return (grain<.18?.8:grain>.76?1.13:1)*(strata<-.74?.88:1)
}

const rgb=h=>h.match(/../g).map(s=>parseInt(s,16)), pal=Object.values(meta.palette).map(rgb)
const out=Buffer.alloc(168*96*96*4),zbuf=new Float32Array(9216),pix=new Int32Array(9216)
const S=1.01, pitch=.243, C=Math.cos(pitch),T=Math.sin(pitch)
for(let d=0;d<4;d++)for(let f=0;f<42;f++){
 const a=[-1,1,1,-1][d]*.44,b=[-1,-1,1,1][d]*.898
 const v=[]
 for(let j=f*meta.vertices*3;j<(f+1)*meta.vertices*3;j+=3){
    const x=P[j],y=P[j+1],z=P[j+2],dep=a*x+b*y
    v.push([48+S*(-b*x+a*y),83-S*(Math.max(0,z)*C-dep*T),dep*C+z*T])
 }
 zbuf.fill(-100);pix.fill(-1)
 for(let i=0;i<F.length;i+=4){
   const [x,y,z]=v[F[i]],[X,Y,Z]=v[F[i+1]],[u,w,q]=v[F[i+2]],m=F[i+3]
   const dx=X-x,dy=Y-y,dz=Z-z,h=u-x,k=w-y,l=q-z,det=dx*k-dy*h
   if(det>=-1e-6)continue
   const nx=(dz*k-dy*l)*S,ny=(dx*l-dz*h)*S,nz=-det
   const light=(-.46*nx-.79*ny+.39*nz)/Math.hypot(nx,ny,nz)
   const level=light<-.34?0:light<.05?1:light<.42?2:light<.79?3:4
   for(let r=Math.floor(Math.min(y,Y,w));r<Math.max(y,Y,w);r++)
    for(let c=Math.floor(Math.min(x,X,u));c<Math.max(x,X,u);c++){
     const U=((c+.5-x)*k-(r+.5-y)*h)/det,V=(dx*(r+.5-y)-dy*(c+.5-x))/det
     if(U<0||V<0||U+V>1)continue
     if(r<1||c<1||r>=95||c>=95)throw Error([d,f,c,r])
     const index=r*96+c,dep=z+U*dz+V*l
     if(dep>zbuf[index]){zbuf[index]=dep;pix[index]=m*5+level;wear[index]=surface(i,U,V,m)}
    }
 }
 const heat=Object.values(meta.power).flat()[f]
 // Accumulate local bounce from visible emissive pixels, leaving the outline intact.
 const maps=[new Float32Array(9216),new Float32Array(9216)]
 const radius=2.25+1.5*heat
 for(let i=0;i<9216&&heat>0;i++){
   const mat=Math.floor(pix[i]/5)
   if(mat<9)continue;const lightmap=maps[(mat-9)%2]
   const range=Math.floor(radius)
   for(let y=-range;y<=range;y++)for(let x=-range;x<=range;x++){
     const j=i+y*96+x
     if(pix[j]<0||Math.abs(zbuf[i]-zbuf[j])>12.5)continue
     const weight=Math.max(0,1-Math.hypot(x,y)/radius)
     lightmap[j]+=weight*weight*(mat>=11?1.34:1)
   }
 }

 for(let i=0;i<9216;i++){
   const neighbors=[i-96,i-1,i+1,i+96],id=pix[i],mat=Math.floor(id/5)
   let color=[34,19,29]
   if(id<0){if(!neighbors.some(j=>pix[j]>=0))continue}
   else {
    const edge=neighbors.some(j=>zbuf[j]>zbuf[i]+6.8)
    const hot=mat>=9

    let mul=[.47,.65,.86,1.05,1.23][id%5]
    mul*=1+.72*(wear[i]-1)
    if(edge)mul*=.51
    else if(zbuf[i-96] < zbuf[i]-4 && id%5>=2)mul*=1.12
    else if(zbuf[i-96] > zbuf[i]+2.1)mul*=.78

    const warm=1-Math.exp(-maps[0][i]*.46*heat),cold=1-Math.exp(-maps[1][i]*.46*heat)
    color=pal[mat].map((x,k)=>Math.min(255,Math.round(x*mul+warm*[145,61,6][k]+cold*[10,93,144][k])))
    if(hot){
      const ramp=mat%2?[255,115+83*heat,9+46*heat*heat]:[36+89*heat,206+27*heat,255]
      color=ramp.map((v,k)=>Math.min(255,Math.round(20+(v-20+(mat>=11&&mat<=12?85:0))*Math.min(1,heat/.33))))
    }
   }
   out.set([...color,255],((d*42+f)*9216+i)*4)
 }
}
fs.writeFileSync('frames.bin',out)







