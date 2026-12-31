import {along,polar} from './rig.mjs'
export const palette='ff00ff 1b1418 392532 633f32 94603a c38c48 eeb863 ffe59c 99736a c4a18a ebd2b4 fff2d9 262044 493775 7457ac 2187a6 52dcf7 b5faff ffffff'.split(' ').map(c=>Buffer.from(c,'hex'))
export function draw(rig){
 return renderPart(rig)
}
export function renderPart(rig,layer){
 const N=layer?.size??72, pixels=layer?.pixels??Buffer.alloc(N*N)
 const {head,chest,hips,feet,arms,lead,pitch,span,flare,lag,rear,cloth,tip,butt}=rig
 const plus=([x,y],a,b)=>[x+a,y+b]
 function dot([x,y],c){
   x=Math.round(x);y=Math.round(y)
   if(x<=0||x>=N-1||y<=0||y>=N-1)throw Error('Outside safe area '+[x,y])
   pixels[y*N+x]=c
 }
 function line(a,b,c,w=0){
   const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*1.5)||1
   for(let k=0;k<=n;k++)for(let i=-w;i<=w;i++)for(let j=-w;j<=w;j++)
    if(i*i+j*j<=w*w+.4)dot(plus(along(a,b,k/n),i,j),c)
 }
 // Rasterize outlined polygons around a bone pivot in local coordinates.
 function brush(origin,degrees=0,flip=1){
   const a=degrees*Math.PI/180,C=Math.cos(a),S=Math.sin(a)
   const scale=layer?.scale??1
   const at=(x,y)=>plus(origin,scale*(x*C*flip-y*S),scale*(x*S*flip+y*C))
   return (color,points,edge=color)=>{
     const pts=[]
     for(let i=0;i<points.length;i+=2)pts.push(at(points[i],points[i+1]))
     const edges=pts.map((p,i)=>[p,pts[(i+1)%pts.length]])
     for(let y=Math.ceil(Math.min(...pts.map(p=>p[1])));y<=Math.max(...pts.map(p=>p[1]));y++){
       const xs=edges.filter(([[,a],[,b]])=>(a>y)!=(b>y)).map(([[a,b],[c,d]])=>a+(y-b)*(c-a)/(d-b)).sort((a,b)=>a-b)
       for(let j=0;j<xs.length;j+=2)for(let x=Math.ceil(xs[j]);x<=xs[j+1];x++)dot([x,y],color)
     }
     for(const [p,q] of edges)line(p,q,edge)
   }
 }
 function leg({hip,knee,ankle,toe},near){
   const b=brush(ankle,toe*10)
   line(hip,knee,1,4);line(hip,knee,12,3);line(knee,ankle,1,4);line(knee,ankle,8,3)
   line(plus(knee,1,0),plus(ankle,1,0),near?10:9,1)
   b(8,[-4,0,2,-2,4,0,7,2,7,4,-4,4],1)
   b(near?10:9,[-2,0,2,-1,5,2,-2,2]);b(3,[-3,3,6,3]);b(6,[2,0,4,1])
   const k=brush(knee)
   k(5,[-4,-2,0,-4,4,-3,4,1,0,4,-4,2],1)
   k(near?10:9,[-3,-1,1,-3,3,-2,2,1,0,2,-3,1]);k(7,[-3,-1,0,-2])
 }
 function wing(far){
   let w=layer?brush(chest,layer.angle,far?-1:1):brush(plus(chest,far?Math.min(0,40-chest[0]):-5+Math.max(0,33-chest[0]),-3),(far?-1:1)*(flare+(rear?5:0)),far?-1:1)
   if(far&&!rear)return
   w(8,[0,2,-7,-8,-11,-10,-16,-6,-20,3,-19,6,-22,14,-20,13,-20,21,-16,17,-14,11,-7,8,1,6],1)
   for(let i=0;i<3;i++){
     let x=-19+i*4,y=19-i*4
     w(far?9:10,[x+2,y-13,x+5,y-12,x+3,y-5,x,y,x,y-7],8)
     w(11,[x+1,y-7,x+2,y-10])
   }
   w(10,[-2,0,-9,-8,-12,-8,-16,-4,-18,3,-13,0,-11,2,-5,1])
   w(11,[-16,-2,-12,-7,-9,-7,-13,-4])
   w(9,[-14,3,-10,-2,-8,1,-13,5])
 }
 function trunk(){
   const h=brush(hips,cloth*2)
   h(12,[5,-3,-6,-4,-10,4,-12,9,-7,6,-2,8,6,5],1)
   h(13,[-7,0,-10,7,-6,4,0,6,4,0])
   const p=brush(chest)
   p(8,[-9,-4,-2,-7,8,-4,9,2,5,10,-6,10,-10,2],1)
   p(10,[-6,-4,5,-3,8,0,4,4,-3,3])
   p(11,[-4,-3,0,-3,-3,0,-6,0])
   p(5,[-7,5,2,7,7,5,6,9,-6,9],1)
   p(7,[1,7,4,7,3,8,1,8])
   const t=brush(plus(hips,rear?-3:3,-2),cloth*3)
   t(5,[-5,-1,5,0,5,8,0,12,-5,8],1)
   t(13,[-4,0,4,1,3,8,0,10,-4,7])
   t(6,[0,2,0,8]);t(7,[-2,5,2,5])
 }
 function helm(){
   const h=brush(head,layer?.angle??(span?(rear?-8:9):0))
   const p=brush(layer?polar(head,layer.angle-90,6*layer.scale):plus(head,0,-6),lag)
   p(4,[2,1,3,-4,0,-9,-7,-11,-13,-9,-18,-4,-19,1,-13,-3,-14,2,-8,-2,-2,-1],1)
   p(6,[1,-3,-1,-8,-8,-10,-14,-7,-17,-3,-10,-6,-4,-6])
   p(7,[-13,-7,-8,-9,-4,-8,-9,-8]);p(5,[-12,-1,-8,-5,-4,-4])
   h(2,[-9,-3,-6,-8,1,-10,7,-7,9,-1,7,6,4,10,-4,6,-8,4],1)
   h(9,[-8,-4,-4,-8,1,-9,7,-6,8,-2,4,0,-7,-1])
   h(10,[-7,-4,-3,-8,2,-8,6,-5,3,-2,-4,-2])
   h(11,[-4,-6,0,-8,2,-7,-2,-5])
   if(rear){h(8,[-8,-2,0,-1,7,-4,6,3,2,6,-6,4]);h(10,[-5,0,4,-2,3,2,-4,3]);h(5,[-8,-3,-1,-2,6,-4,6,-3,0,0,-8,-1]);return}
   h(5,[-8,-2,2,-2,6,-6,8,-2,9,0,5,2,-6,0],1)
   h(7,[-6,-2,2,-1,6,-5,6,-2,4,0])
   h(9,[-6,1,-3,1,-1,4,6,6,5,9,-4,5],1)
   h(11,[-3,2,0,5,5,6,5,8,0,6])
   h(16,[1,2,6,3]);h(17,[3,3,5,3])
 }

 function arm({shoulder,elbow,hand},near){
   line(shoulder,elbow,1,4);line(shoulder,elbow,12,3)
   line(elbow,hand,1,4);line(elbow,hand,8,3);line(plus(elbow,0,-1),plus(hand,0,-1),near?10:9,1)
   line(elbow,elbow,5,2)
   let p=brush(shoulder)
   p(5,[-8,1,-4,-4,1,-6,5,-3,8,3,3,6,-5,4],1)
   p(9,[-6,1,-3,-3,1,-4,5,1,3,3,-3,2])
   p(near?11:10,[-5,0,-2,-3,1,-3,3,0,1,2,-3,1])
   p(7,[-6,2,2,4,6,2]);p(4,[2,5,6,4])
 }
 function glove({hand}){
   const h=brush(hand)
   h(8,[-4,-2,-1,-4,3,-3,4,1,2,4,-3,3],1)
   h(10,[-3,-1,-1,-3,2,-2,2,1,-2,1]);h(11,[-2,-2,1,-2])
   h(5,[-3,2,2,2]);h(3,[0,0,0,1])
 }
 function weapon(){
   line(butt,along(butt,tip,.9),1,2);line(butt,tip,4,1);line(butt,tip,6)
   line(plus(butt,0,0),butt,1,2);dot(butt,7)
   const p=brush(tip,pitch+90)
   p(5,[0,0,2,9,4,12,1,15,1,19,-2,18,-2,15,-7,14,-5,11,-2,10],1)
   p(15,[0,0,2,8,0,11,-2,8],1)
   p(17,[0,2,1,8,0,9,0,5]);p(16,[0,1,0,5])
   p(16,[4,6,7,10,8,15,5,19,5,14,2,13,4,11],1)
   p(17,[5,9,6,12,6,15])
   p(7,[-5,13,-2,11,4,12,4,13,-2,12]);p(17,[0,12,1,12])
   p(7,[-2,17,2,17])
 }
 if(layer){
   if(layer.paint){
     layer.paint({line,brush,dot})
     return pixels
   }
   if(layer.part==='helm')helm()
   else if(layer.part==='glove'){
     if(chest){
       line(chest,lead,1,5);line(chest,lead,8,4)
       line(plus(chest,0,-1),plus(lead,0,-1),10,2)
       line(along(chest,lead,.65),along(chest,lead,.65),5,4)
     }
     glove({hand:lead})
   }
   else if(layer.part==='wing')wing(layer.far)
   else weapon()
   return pixels
 }
 leg(feet[1],false)
 if(!rear)wing(false)
 if(rear&&span)wing(true)
 arm(arms[1],false)
 trunk()
 leg(feet[0],true)
 if(rear&&!span)wing(true)
 helm()
 if(rear)wing(false)
 arm(arms[0],true)
 weapon()
 glove(arms[1]);glove(arms[0])
 const result=Buffer.from(pixels)
 for(let i=0;i<pixels.length;i++)if(pixels[i]&&[1,-1,N,-N].some(j=>!pixels[i+j]))result[i]=1
 return result
}

