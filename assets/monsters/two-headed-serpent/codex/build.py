import bpy as b
import json, sys, tempfile
from math import sin, cos, pi, radians as rad
from mathutils import Vector as V, Matrix as M
from bpy_extras.object_utils import world_to_camera_view
from pathlib import Path

import numpy as np
D=Path(b.data.filepath).parent
sc=b.context.scene
assert not sc.objects
ref=b.data.images.load(str(D/'concept-3d.png'))
ref.pack()
ref.use_fake_user=True
timings={'idle':[180,170]*3,'walk':[85]*8,'attack':[90,100,110,60,85,90,85,85,90,80],'cast':[95,100,115,80,120,105,95,90],'death':[85,85,90,105,95,100,110,120,140,0]}
heat={'idle':[.33,.48,.7,.85,.7,.48],'walk':[.4,.5,.65,.8,.85,.73,.58,.46],'attack':[.46,.7,1,1.35,1.8,1.5,1.15,.88,.66,.46],'cast':[.45,.86,1.26,1.8,2.36,1.7,.94,.48],'death':[.8,1.1,.7,.48,.24,.14,0,0,0,0]}
sc.render.resolution_x=sc.render.resolution_y=800
sc.render.film_transparent=True
sc.render.fps=10
sc.render.engine='CYCLES'
sc.cycles.samples=12
def obj(name,data):
    o=b.data.objects.new(name,data)
    sc.collection.objects.link(o)
    return o
cam=sc.camera=obj('Isometric',b.data.cameras.new('Pixel'))
cam.data.type='ORTHO'
cam.data.ortho_scale=96
def view(angle):
    cam.rotation_euler=(rad(74),0,rad(angle))
    # The root marker below the coil centre projects to (48, 90).
    cam.location=cam.rotation_euler.to_matrix() @ V((0,31.5,250))
view(-27)
sun=obj('Key',b.data.lights.new('Sun','SUN'))
sun.parent=cam
sun.rotation_euler=(rad(-35),rad(-28),0)
sun.data.energy=3.4
sun.data.use_shadow=False


palette=dict(slate='514859',ridge='877580',ash='cdb8a7',ivory='ffebc5',ember='ef812d',frost='78cfee',frill='655768',ink='1b1223',mouth='581c30',amber='ff941c',cyan='70eaff',solar='fff497',ice='eeffff',coal='ef4423',rime='218bdd')
materials=[]
for i,(key,col) in enumerate(palette.items()):
    m=b.data.materials.new(key)
    m.diffuse_color=[(v/255)**2.2 for v in bytes.fromhex(col)]+[1]
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=m.diffuse_color
    if i>=9:
        bs.inputs['Emission Color'].default_value=m.diffuse_color
        for frame,power in enumerate(sum(heat.values(),[]),1):
            socket=bs.inputs['Emission Strength']
            socket.default_value=power*4
            socket.keyframe_insert(data_path='default_value',frame=frame)
    elif i<7:
        noise=m.node_tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=55
        noise.location=(-560,0)
        bump=m.node_tree.nodes.new('ShaderNodeBump')
        bump.location=(-275,0)
        bump.inputs['Strength'].default_value=.25
        bump.inputs['Distance'].default_value=.26
        m.node_tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
        m.node_tree.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    materials.append(m)
hide,bronze,belly,bone,fire,ice,fin,ink,lip=range(9)
eyes=[9,10];glint=[11,12];glow=[13,14]
verts=[]; faces=[]; ids=[]; groups={}
def point(p,w):
    for k,v in w.items(): groups.setdefault(k,[]).append((len(verts),v))
    verts.append(tuple(p))
    return len(verts)-1
def face(indices,m):
    faces.append(indices)
    ids.append(m)
def tube(path,rs,weights,m,n=10,axis=(1,0,0),pattern=None):
    path=list(map(V,path))
    rings=[]
    for j,(c,radius,w) in enumerate(zip(path,rs,weights)):
        tangent=(path[min(j+1,len(path)-1)]-path[max(j-1,0)]).normalized()
        up=tangent.cross(V(axis)).normalized()
        side=up.cross(tangent)
        ring=[point(c+radius*(side*cos(i*2*pi/n)+up*sin(i*2*pi/n)),w) for i in range(n)]
        if rings:
            prev=rings[-1]
            for i in range(n):
                face([prev[i-1],prev[i],ring[i],ring[i-1]],pattern(i,j) if pattern else m)
        rings.append(ring)
    face(rings[0][::-1],m)
    face(rings[-1],m)
def ball(c,size,w,m,tilt=0,spin=0,n=10):
    rot=M.Rotation(rad(spin),3,'Z') @ M.Rotation(rad(tilt),3,'X')
    for j in range(7):
        t=pi*(j/6-.5)
        ring=[point(V(c)+rot@V((size[0]*cos(t)*cos(i*2*pi/n),size[1]*cos(t)*sin(i*2*pi/n),size[2]*sin(t))),w) for i in range(n)]
        if j:
            for i in range(n): face([prev[i-1],prev[i],ring[i],ring[i-1]],m)
        prev=ring
def spike(path,rs,w,m,axis=(1,0,0)):
    tube(path,rs,[w]*len(path),m,7,axis)
def wing(a,d,c,w,m):
    mid=(V(a)+V(d)+V(c))/3
    for s in [-1,1]:
        p=[point(q,w) for q in (a,d,c,mid+V((0,.7*s,0)))]
        for i in range(3): face([p[i-1 if i else 2],p[i],p[3]][::s],m)
def one(k): return {k:1}
rest={}
def bone_at(k,p,parent='Root',length=6):
    rest[k]=(V(p),parent,length)
    return one(k)
bone_at('Root',(0,0,-10.5/cos(rad(30))),None)
coil=bone_at('Coil_Base',(0,0,6))
trunk=bone_at('Trunk',(0,-12,15),'Coil_Base',12)
# Spiral, with alternating overlapping rows of pointed dorsal shields.
path=[]; weights=[]; widths=[]
for i in range(8):
    a=i*pi/4
    bone_at(f'Ripple.{i}',(19*cos(a),19*sin(a),8),'Coil_Base',4)
for j in range(107):
    t=j/106
    a=.45+t*3.35*pi
    radius=23-10*t**2
    p=V((radius*cos(a),radius*sin(a),6+10*t**1.7))
    path.append(p)
    sector=a*4/pi
    index=int(sector)
    mix=sector-index
    w={f'Ripple.{index%8}':1-mix,f'Ripple.{(index+1)%8}':mix}
    weights.append(w)
    width=6+1.6*t
    widths.append(width)
    if j%3==0:
        ball(p+V((0,0,width*.91)),(4.1,4.9,2.4),w,bronze,22,a*180/pi)
        for side in [-1,1]:
            ball(p+V((side*width*.76*cos(a),side*width*.76*sin(a),width*.54)),(2.1,4.5,3.3),w,fin if j%2 else hide,18,a*180/pi)
tube(path,widths,weights,hide,14,(0,0,1),lambda i,j: belly if i in [6,7,8,9] else hide)
ball((0,0,9),(17,17,7),coil,hide)

tail=[path[0],V((27,5,7)),V((30,-3,6)),V((30,-10,7)),V((27,-16,7)),V((21,-22,8))]
tw=[coil]
for i in range(3): tw.append(bone_at('Tail.0'+str(i+1),tail[i+1],list(tw[-1])[0]))
tw.extend([tw[-1]]*2)
tube(tail,[6,5,4,3,2,.1],tw,hide)
sockets={}
heads=['Fire','Ice']
for h,label in enumerate(heads):
    s=2*h-1
    color=[fire,ice][h]
    names=['Neck_'+label+'.0'+str(i) for i in (1,2,3)]+['Head_'+label]
    centers=[(0,-10,11),(s*3,-15,21),(s*12,-9,31),(s*18,0,40),(s*19,-7,51)]
    ws=[trunk]
    for k,p in zip(names,centers[1:]):
        ws.append(bone_at(k,p,next(iter(ws[-1])),9))
    # Sample a Catmull-Rom spine. Carry the same weights onto the ventral plates.
    pts=[]; radii=[]; skin=[]
    controls=list(map(V,centers))
    for j in range(25):
        i=min(3,j//6)
        t=j/6-i
        a,d,e,f=[controls[max(0,min(4,l))] for l in (i-1,i,i+1,i+2)]
        p=d+.5*t*(e-a+t*(2*a-5*d+4*e-f+t*(3*(d-e)+f-a)))
        w={next(iter(ws[i])):1-t,next(iter(ws[i+1])):t}
        pts.append(p); skin.append(w); radii.append(9.05-j*.10)
    tube(pts,radii,skin,hide,14)
    for j in range(1,24,2):
        p,w,u=pts[j],skin[j],radii[j]
        front=V((1,0,0)).cross((pts[j+1]-pts[j-1]).normalized())
        from math import atan2, degrees
        angle=degrees(atan2(-front.z,-front.y))
        ball(p+front*(u*.975),(u*.89,2.85,3.96),w,belly if j<12 else color,angle-19)
        ball(p-front*(u*.9),(u*.68,2,3.6),w,bronze,angle-18)
        spike([p-front*u,p-front*(u+2)+V((0,0,3))],[2,.05],w,bronze)
        for side in [-1,1]:
            spike([p+V((side*u*.74,0,2)),p+V((side*u*.91,0,-.3)),p+V((side*(u+1.2),0,-3.7))],[2.35,2.54,.06],w,fin,(0,1,0))
    C=controls[-1]
    head=ws[-1]
    jaw=bone_at('Jaw_'+label,C+V((0,-2,-2)),names[-1])
    def oval(x,y,z,rx,ry,rz,mat,w=head,tilt=0,spin=0):
        ball(C+V((x,y,z)),(rx,ry,rz),w,mat,tilt,spin)
    oval(0,0,1,8,8,7,hide)
    oval(0,-7,1,6.4,8,4,hide)
    oval(0,-12,1,5.4,4,3.1,hide)
    oval(0,-8,-1.8,5.7,7.4,1.3,lip)
    oval(0,-7,-4.6,5.1,7,1.9,bronze,jaw)
    oval(0,-8,-3.5,4.6,6,1,lip,jaw)
    oval(0,-6,-3,4.2,3.5,2.4,glow[h])
    charge=bone_at('Charge_'+label,C+V((0,-6,-3)),names[-1],2)
    oval(0,-8,-4,4.4,4,3,eyes[h],charge)
    oval(0,-9,-4,3,3.8,2.5,glint[h],charge)
    gaze=bone_at('Eyes_'+label,C+V((0,-4,2)),names[-1],2)
    for side in (-1,1):
        def q(x,y,z): return C+V((x*side,y,z))
        frill=bone_at('Fan_'+label+str(side),q(5,2,0),names[-1],4)

        spike([q(5,1,4),q(10,1,7),q(10,2,10),q(8,2,13),q(4,1,16)],[3.9,3.4,2.45,1.6,.06],head,color,(0,1,0))
        spike([q(5,0,1),q(10,1,1),q(13,3,2)],[3.2,1.7,.04],frill,bronze,(0,1,0))
        spike([q(4,0,-1),q(9,1,-2),q(12,2,-5)],[3.1,1.8,.05],frill,fin,(0,1,0))
        for off,radius,mat,bind in [(0,2.25,ink,head),(.63,1.64,eyes[h],gaze),(1.08,.95,glint[h],gaze)]:
            spike([q(2.6+off,-11.6-off,2),q(4.9+off,-9.8-off,3.05),q(7.6+off,-7-off,5.2)],[.27,radius,.12],bind,mat,(0,0,1))
        spike([q(2.1,-12.4,2.9),q(5.5,-10.2,5.1),q(10,-4.6,8)],[.88,1.72,.05],head,bronze,(0,0,1))
        oval(3*side,-14.9,2.2,1,1,.8,ink)
        spike([q(4,-12,-1.3),q(4,-13,-4),q(3.5,-12,-8)],[1.55,1.1,.03],head,bone)
        spike([q(4,-8,-1.7),q(4,-8,-4.8)],[.97,.02],head,bone)
    spike([q(0,-8,4),q(0,-1,8),q(0,1,15)],[1,3.1,.05],head,color)
    sockets[label]=C+V((0,-13,-6))

arm=b.data.armatures.new('Basilisk')
rig=obj('Basilisk',arm)
b.context.view_layer.objects.active=rig
rig.select_set(True)
b.ops.object.mode_set(mode='EDIT')
for k,(p,parent,length) in rest.items():
    eb=arm.edit_bones.new(k)
    eb.head=p
    eb.tail=p+V((0,0,length))
    if parent: eb.parent=arm.edit_bones[parent]
b.ops.object.mode_set(mode='OBJECT')
arm.display_type='STICK'
mesh=b.data.meshes.new('Scales and regalia')
mesh.from_pydata(verts,[],faces)
for mat in materials: mesh.materials.append(mat)
mesh.polygons.foreach_set('material_index',ids)
mesh.update()
body=obj('Twin Serpent',mesh)
for k,values in groups.items():
    group=body.vertex_groups.new(name=k)
    for i,v in values:
        if v>0: group.add([i],v,'REPLACE')
body.modifiers.new('Spine','ARMATURE').object=rig
for label,p in sockets.items():
    o=obj('Socket_Mouth_'+label,None)
    o.empty_display_size=.65
    o.parent=rig
    o.parent_type='BONE'
    o.parent_bone='Head_'+label
    o.location=arm.bones[o.parent_bone].matrix_local.inverted()@p-V((0,9,0))

rig.animation_data_create()
def animate(action,i,count):
    phase=2*pi*i/count
    walk=action=='walk'
    loop=walk or action=='idle'
    sway=sin(phase) if loop else 0
    breath=sin(phase*2) if walk else (sin(phase+.65)-sin(.65) if loop else 0)
    def cue(name,values): return values[i] if action==name else 0

    wind=cue('attack',[0,.4,.85,1,0,0,0,0,0,0])
    strike=cue('attack',[0,0,0,0,1,.88,.6,.32,.1,0])
    rise=cue('cast',[0,.28,.66,1,.23,.15,.07,0])
    blast=cue('cast',[0,0,0,0,1,.73,.32,0])
    fall=cue('death',[0,0,.06,.17,.38,.65,.88,.8,.96,1])
    shock=cue('death',[.35,-1,.85,-.56,.36,-.12,0,0,0,0])
    def pose(k,delta=(0,0,0),x=0,y=0,z=0,scale=(1,1,1)):
        pb=rig.pose.bones[k]
        pb.location=arm.bones[k].matrix_local.to_3x3().inverted()@V(delta)
        # Edit bones point along world Z, local Y.
        pb.rotation_mode='XYZ'
        pb.rotation_euler=(rad(x),rad(z),rad(-y))
        pb.scale=scale
        for prop in ['location','rotation_euler','scale']:
            pb.keyframe_insert(data_path=prop,frame=frame)
    pose('Root')
    wide=1+.024*breath+.06*fall
    pose('Coil_Base',(2*sway*walk,0,.22*breath-1.4*fall),z=6*sway*walk,
         scale=(wide,1-.03*breath,1+.045*breath-.28*fall+.07*rise))
    for j in range(8):
        ripple=sin(phase-j*pi/4)*walk
        pose(f'Ripple.{j}',(2.6*ripple,1.3*cos(phase-j*pi/4)*walk,.7*ripple))
    pose('Trunk',(0,0,1.5*rise))
    for j in range(3):
        curl=sin(phase-(j+1)*pi/4) if walk else sway
        pose('Tail.0'+str(j+1),x=curl*(3 if walk else 1)-2*wind-4*fall,y=shock*3-4*fall,z=curl*5)
    for h,label in enumerate(heads):
        s=h*2-1
        for j in range(3):
            a=j+1
            dx=s*(sway*.95+wind*(-1)+strike*1.05+fall*1.3)+shock*2-1.6*sway*walk
            dy=(wind*3.6-strike*(7.1-2*h)-blast*6.7-walk*2.8-fall*3.9+shock*3)
            dy+=(-1.4,3.6,-2.2)[j]*(1-rise-strike-blast-fall)
            dz_extra=(1-h)*rise*1.45+-.4*rise+2.4*strike+1.3*blast
            dy+=(2,-6,4)[j]*rise
            dz=(rise*(1.2-.6*h)-strike*(7.1-2*h)-blast*3.6-walk*2+wind*.6+shock*1.3)
            pose('Neck_'+label+'.0'+str(a),(dx,dy,dz+dz_extra-fall*(11.65+.4*h)))
        pitch=wind*(-24)+strike*9-rise*19-blast*12+shock*24+fall*6
        pose('Eyes_'+label,scale=((.01 if fall>.7 else 1+.095*rise),)*3)
        pose('Head_'+label,(0,0,0),x=pitch-5,z=s*(strike*7+shock*8+fall*9),scale=(1.14,1.09,1.08))
        gape=cue('attack',[0,12,28,38,22,4,1,4,1,0])+rise*25+blast*36+abs(shock)*23
        pose('Jaw_'+label,x=14+gape+breath*3+10*blast)
        power=.08+.55*rise+blast
        pose('Charge_'+label,scale=(power,)*3)
        for side in [-1,1]:
            pose('Fan_'+label+str(side),z=-side*rise*30,scale=(1+.32*rise,1,1+.3*rise))


frame=1
for action,ts in timings.items():
    sc.timeline_markers.new(action,frame=frame)
    for i in range(len(ts)):
        animate(action,i,len(ts))
        frame+=1
rig.animation_data.action.name='Basilisk | Five clips'
sc.frame_end=42
sc.frame_set(1)
for area in b.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.overlay.show_overlays=False
        space.shading.color_type='MATERIAL'
        space.region_3d.view_distance=120
        space.region_3d.view_location=(0,0,32)
        space.region_3d.view_rotation=cam.rotation_euler.to_quaternion()
b.context.preferences.filepaths.save_version=0
b.ops.wm.save_as_mainfile(filepath=str(D/'Basilisk-Codex.blend'))
mesh.calc_loop_triangles()
np.array([list(f.vertices)+[f.material_index] for f in mesh.loop_triangles],dtype=np.uint32).tofile(D/'faces.bin')
np.array(verts,dtype=np.float32).tofile(D/'rest.bin')
with open(D/'poses.bin','wb') as out:
    for i in range(1,43):
        sc.frame_set(i)
        ev=body.evaluated_get(b.context.evaluated_depsgraph_get())
        arr=np.empty(len(verts)*3,dtype=np.float32)
        ev.data.vertices.foreach_get('co',arr)
        arr.tofile(out)
result=dict(vertices=len(verts),bones=len(rest),palette=palette,timings=timings,power=heat)
(D/'model.json').write_text(json.dumps(result,indent=2))


