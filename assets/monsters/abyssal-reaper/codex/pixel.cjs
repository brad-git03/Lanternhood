const fs=require('fs'), meta=require('./model.json')
const data=(name,T)=>new T(Uint8Array.from(fs.readFileSync(name+'.bin')).buffer)
const P=data('poses',Float32Array),F=data('faces',Uint32Array)
const rest=data('rest',Float32Array)
const wear=new Float32Array(37200)
function hash(x,y,z){
 let n=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791)
 n=Math.imul(n^(n>>>16),0x45d9f3b)
 return ((n^(n>>>16))>>>0)/4294967296
}
function surface(i,U,V,m){
 const a=3*F[i],b=3*F[i+1],c=3*F[i+2]
 function at(k){return rest[a+k]*(1-U-V)+rest[b+k]*U+rest[c+k]*V}
 const x=at(0),y=at(1),z=at(2)
 return hash(Math.floor(5*x),Math.floor(5*y),Math.floor(7*z))<.17?.88:1
}

const rgb=h=>h.match(/../g).map(s=>parseInt(s,16)), pal=Object.values(meta.palette).map(rgb)
const out=Buffer.alloc(288*200*186*4),zbuf=new Float32Array(37200),pix=new Int32Array(37200)
const S=14.55, pitch=.19, C=Math.cos(pitch),T=Math.sin(pitch)
for(let d=0;d<4;d++)for(let f=0;f<72;f++){
 const a=[-1,1,1,-1][d]*.572,b=[-1,-1,1,1][d]*.82
 const v=[]
 for(let j=f*meta.vertices*3;j<(f+1)*meta.vertices*3;j+=3){
    const x=P[j],y=P[j+1],z=P[j+2],dep=a*x+b*y
    v.push([100+S*(-b*x+a*y),156-S*(Math.max(0,z)*C-dep*T),dep*C+z*T])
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
     if(r<1||c<1||r>=185||c>=199)throw Error([d,f,c,r])
     const index=r*200+c,dep=z+U*dz+V*l
     if(dep>zbuf[index]){zbuf[index]=dep;pix[index]=m*5+level;wear[index]=surface(i,U,V,m)}
    }
 }
 for(let i=0;i<37200;i++){
   const neighbors=[i-200,i-1,i+1,i+200],id=pix[i],mat=Math.floor(id/5)
   let color=[24,15,31]
   if(id<0){if(!neighbors.some(j=>pix[j]>=0))continue}
   else {
    const edge=neighbors.some(j=>zbuf[j]>zbuf[i]+.68)
    const hot=mat===6||mat===7

    let mul=[.47,.65,.86,1.05,1.23][id%5]
    mul*=1+.72*(wear[i]-1)
    if(edge)mul*=.51
    else if(zbuf[i-200] < zbuf[i]-.4 && id%5>=2)mul*=1.12
    else if(zbuf[i-200] > zbuf[i]+.21)mul*=.78
    color=pal[mat].map(x=>Math.min(255,Math.round(x*mul)))
    if(hot){
      let strength=f<62?1:[1,.92,.73,.6,.44,.18,0,0,0,0][f-62]
      color=pal[mat].map((x,k)=>Math.round(x*strength+[22,18,34][k]*(1-strength)))
    }
   }
   out.set([...color,255],((d*72+f)*37200+i)*4)
 }
}
fs.writeFileSync('frames.bin',out)







