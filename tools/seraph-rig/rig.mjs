// Editable 2.5D rig. Coordinates are native pixels. Positive Z points toward the viewer.
import assert from 'node:assert/strict'
const add=(p,x,y)=>[p[0]+x,p[1]+y]
export const along=(p,q,t)=>add(p,(q[0]-p[0])*t,(q[1]-p[1])*t)
const rad=d=>Math.PI*d/180
export const polar=(p,d,l)=>add(p,l*Math.cos(rad(d)),l*Math.sin(rad(d)))

// Intersect two spheres. The pole controls how much of the bend is visible
// vs. foreshortened. Endpoints stay on the ground or the weapon socket.
export function chain(a,b,L,pole) {
  const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)
  assert(d>0 && d<=2*L, JSON.stringify({a,b,d,L}))
  const h=Math.sqrt(L*L-d*d/4)
  const mid=add(along(a,b,.5),dy/d*h*pole,-dx/d*h*pole)
  return [...mid,h*Math.sqrt(1-pole*pole)]
}

// Pelvis offset, chest lead, lead boot travel/lift, shaft direction, lead hand,
// spacing between hands, wing flare and plume lag. The right hand catches
// the shaft on frame 3, releases after frame 8.
const guard=[0,0,0,0,0,-83,49,41,0,0,0]
export const thrust=[
  guard,[ -2,1,-1, -1,1,-62,46,42,0,4,1],
  [-4,3,-2,-3,1,-28,40,43,13,12,3],
  [-6,4,-3,-3,0,  6,35,44,15,21,5],
  [ 3,5, 5, 11,0, 20,46,44,14,31,-6],
  [ 4,6, 5, 11,0, 26,45,46,14,19,-4],
  [ 4,5, 4, 11,0, 26,44,45,14,10,1],
  [ 2,3, 2, 6,2, 12,41,43,13, 4,4],
  [ 0,1, 0, 2,2,-65,45,42, 0,-3,2],guard
]
export function solve(action,f,rear) {
  const walk=action==='walk', attack=action==='attack',s=rear?-1:1
  const phase=f*Math.PI/4, swing=walk?Math.cos(phase):0
  const inhale=action==='idle'?[0,1,2,3,2,1][f]:0
  let [shift,drop,lean,step,lift,angle,gx,gy,span,flare,lag]=attack?thrust[f]:guard
  if(walk){
    drop=[0,2,0,-1][f%4]; shift=-swing*.7
    lean=1; gx+=2*swing; gy+=drop+Math.sin(phase)
    angle+=3*Math.sin(phase-.6); flare=4*Math.sin(phase*2-.6)
    lag=2*Math.cos(phase*2-.8)
  }
  const hips=[34+shift,46+drop],chest=add(hips,lean, -11-inhale*.38)
  const head=add(chest,1+lean*.4,-9+Math.abs(lean)*.3)
  const feet=[],arms=[]
  for(let side of [-1,1]){
    const near=side===-1, q=(f+(near===!rear?0:4))%8
    const travel=walk?[8,4,0,-4,-8,-6,0,6][q]:near?(attack?[0,0,-1,-2,-4,-4,-4,-2,-1,0][f]:0):step
    const up=walk?[0,0,0,0,0,4,6,4][q]:near?0:lift
    const ankle=[34+side*(walk?4:6)+travel,59-side*2+travel*s*.5-up]
    const hip=add(hips,side*4, -side)
    feet.push({hip,knee:chain(hip,ankle,10.25,.73),ankle,toe:walk?[0,0,0,0,0,2,1,-1][q]:0})
  }
  const lead=[gx,gy-(rear?(span?6:2):0)]
  const pitch=rear?angle-(angle+83)*.49:angle
  const grip=polar(lead,pitch,-span)
  const free=add(chest,-6-5*swing,11-Math.abs(swing)*2)
  const nearGrip=span?(rear?lead:grip):free
  const farGrip=span?(rear?grip:lead):lead
  for(const [side,hand] of [[-1,nearGrip],[1,farGrip]]){
    const shoulder=add(chest,side*(6-(span?2:0))+swing*side, -side*1.5)
    const elbow=chain(shoulder,hand,11,side*(span?.68:.42))
    arms.push({shoulder,elbow,hand})
  }
  return {hips,chest,head,feet,arms,lead,pitch,span,flare:flare+inhale,lag,rear,
    tip:polar(lead,pitch,span?24:31),butt:polar(lead,pitch,span?-27:-20),
    cloth:walk?-3*Math.sin(phase-.7):lag*.8}
}

