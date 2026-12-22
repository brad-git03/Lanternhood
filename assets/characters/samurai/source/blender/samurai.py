"""Blender 4.5: blender -b --factory-startup -P samurai.py -- python
To export hand-edited keys: blender -b samurai-rig.blend -P samurai.py -- python
The external Python needs Pillow. --raw DIR keeps intermediate renders.
"""
import bpy, sys, json, subprocess, tempfile
from pathlib import Path
from dataclasses import dataclass, replace
from math import sin, cos, pi, radians, atan2, degrees, sqrt
from mathutils import Vector as V, Matrix as M
from bpy_extras.object_utils import world_to_camera_view

folder=Path(__file__).resolve().parent
directions=('se','sw','nw','ne')
body='Character_Body'
clips={
    'idle':dict(playback='loop',durationMs=[180,160,170,160,170,160]),
    'walk':dict(playback='loop',durationMs=[72]*8),
    'attack-main':dict(playback='once',durationMs=[90,100,60,55,72,74,100],impactIndex=3,impactHand='main'),
    'attack-off':dict(playback='once',durationMs=[90,100,60,55,72,74,100],impactIndex=3,impactHand='off'),
    'triple-slash':dict(playback='once',durationMs=[80,85,55,45,55,45,55,82,110],
                       impactIndices=[2,4,6],impactHands=['main','off','main']),
    'death-mark':dict(playback='once',durationMs=[95,115,70,70,90,90,90],releaseIndex=3,releaseHand='off'),
    'cast':dict(playback='once',durationMs=[115,135,350,350,350,350,350],nominalLengthMs=2000,
                castSpeedScales=True,chargePoseRange=[2,6],pairedReleaseClip='crimson-iaido'),
    'crimson-iaido':dict(playback='once',durationMs=[40,60,90,90,64,105,115],dashIndex=1,
                        impactIndices=[2,3,4],impactHands=['main','off','both'],finisherIndex=4,finisherDelayMs=45),
    'death':dict(playback='hold-last',durationMs=[70,85,110,110,115,0])
}
for clip in clips.values():
    clip['framesPerDirection']=len(clip['durationMs'])

# Distances to each item's active origin, blade width, tip offset, steel and edge.
sets={
    'default':(27,27,1.42,2,'Steel','Silver'),
    'lacquered-practice-katana':(25,24,1.42,2,'Wood','Cedar'),
    'folded-iron-uchigatana':(27,25,1.35,2,'Iron','Hamon'),
    'twin-edge-wakizashi-blade':(27,18,1.48,1,'Steel','Ice'),
    'sunscar-tempered-tachi':(32,27,1.53,2,'Bronze','Sun'),
    'rime-edged-nodachi':(37,28,1.55,3,'Glacier','Frost'),
    'crimson-iaido-muramasa':(30,27,1.57,3,'Obsidian','Blood')
}

T = M.Translation
def rot(axis, angle):
    return M.Rotation(radians(angle),4,axis)

def obj(name, data, group):
    o = bpy.data.objects.new(name,data)
    bpy.data.collections[group].objects.link(o)
    return o

def color(hexcode):
    def linear(c):
        return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
    return tuple(linear(i/255) for i in bytes.fromhex(hexcode))+(1,)

def toon(name, steps):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    n = mat.node_tree.nodes
    n.clear()
    nodes = []
    for i,typ in enumerate(['BsdfDiffuse','ShaderToRGB','ValToRGB','Emission','OutputMaterial']):
        node = n.new('ShaderNode'+typ)
        node.location = (i*265,0)
        if nodes:
            mat.node_tree.links.new(nodes[-1].outputs[0],node.inputs[0])
        nodes.append(node)
    nodes[0].inputs[0].default_value = (1,1,1,1)
    ramp = nodes[2].color_ramp
    ramp.interpolation = 'CONSTANT'
    ramp.elements[1].position = .76
    ramp.elements.new(.32)
    for element,hexcode in zip(ramp.elements,steps.split()):
        element.color = color(hexcode)
    mat.diffuse_color = ramp.elements[1].color

def attach(o,bone,local):
    # Bone parenting uses the tail. Model coordinates start at the head.
    o.parent = rig
    o.parent_type = 'BONE'
    o.parent_bone = bone
    o.matrix_basis = T((0,-rig.data.bones[bone].length,0)) @ local
    return o

def mesh(name,vertices,faces,mat,bone,local=M.Identity(4),group=body):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices,[],faces)
    data.materials.append(bpy.data.materials[mat])
    return attach(obj(name,data,group),bone,local)

def oval(name,bone,mat,p,r,tilt=0,group=body):
    # Rounded rings with a mildly flattened profile.
    v,f=[],[]
    for j in range(13):
        a=pi*(j/12-.5)
        h=cos(a)**.82
        for i in range(24):
            t=i*pi/12
            v.append((r[0]*cos(t)*h,r[1]*sin(t)*h,r[2]*sin(a)))
            k=j*24+i
            l=j*24+(i+1)%24
            if j: f.append((k-24,l-24,l,k))
    o=mesh(name,v,f,mat,bone,T(p)@rot('Y',tilt),group)
    for poly in o.data.polygons: poly.use_smooth=True
    return o

def bone_frame(a,b):
    return T(a) @ (V(b)-V(a)).to_track_quat('Y','Z').to_matrix().to_4x4()

def joint(a,b,pole,length):
    d=b-a
    n=d.normalized()
    bend=(V(pole)-n*n.dot(V(pole))).normalized()
    return (a+b)*.5+bend*sqrt(max(0,length**2-d.length_squared/4))

def skeleton():
    # Torso and hand frames use XYZ world axes. Limb segments extend down local Y.
    bones={}
    def add(name,parent,pos,length):
        bones[name]=(parent,V(pos),length)
    add('Root',None,(0,0,0),3)
    add('Pelvis','Root',(0,0,11),3)
    add('Spine','Pelvis',(0,0,14),3)
    add('Chest','Spine',(0,0,17),4)
    add('Head','Chest',(0,0,28),7)
    for side,s in [('L',1),('R',-1)]:
        add('Obi_'+side+'.01','Pelvis',(s*2,3,12),10)
        add('Obi_'+side+'.02','Obi_'+side+'.01',(s*2,13,12),10)
        for names,parent,start,lengths in [
            (['Shoulder','UpperArm','Forearm','Hand'],'Chest',(4*s,0,19),[2,6,6,2]),
            (['Thigh','Shin','Foot'],'Pelvis',(3*s,0,11),[6,6,3])]:
            p=V(start)
            for part,length in zip(names,lengths):
                name=part+'_'+side
                add(name,parent,p,length)
                parent=name
                p=p+V((0,length,0))
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(parent,p,length) in bones.items():
        b=rig.data.edit_bones.new(name)
        b.head=p
        b.tail=p+V((0,length,0))
        if parent: b.parent=rig.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')


def loft(name,bone,sections,mat,group=body):
    # Elliptical rings along bone Y. Sections are (distance, width, thickness, rise).
    verts,faces=[],[]
    for y,w,h,z in sections:
        for k in range(16):
            a=k*pi/8
            verts.append((w*cos(a),y,z+h*sin(a)))
            i=len(verts)-1
            j=i+1 if k<15 else i-15
            if i>=16: faces.append((i-16,i,j,j-16))
    faces.extend([tuple(range(16)),tuple(reversed(range(len(verts)-16,len(verts))))])
    return mesh(name,verts,faces,mat,bone,group=group)


def costume():
    for name,steps in {
        'Kasa':'241d1c 423532 66544e','Reed':'352725 58433b 897066',
        'Ink':'100e15 18141e 27202a','Hair':'130f16 241b20 413039',
        'Do':'5c141d 8f2432 c94452','Silk':'7a1c28 b82e3f ef4955',
        'Hakama':'141420 252436 413c4e','Skin':'cc8459 f6bb83 ffdca9',
        'Bronze':'593321 a56a38 e2a856','Gold':'9a582e d79a4a ffdb84',
        'Steel':'667891 a6b9cf d7e4f2','Silver':'b7cde5 e0f6ff f0fbff',
        'Spirit':'3b0d18 761124 a81931','Flame':'bc1836 ff4059 ff8492',
        'Wood':'2a1411 45271d 744939','Cedar':'704536 a47355 d99963',
        'Iron':'22212c 454453 767684','Hamon':'8c97a5 cad4de f2f3ff',
        'Ice':'8dc3ee c5e6ff f0faff','Sun':'ce8123 f9bf54 fff0a7',
        'Glacier':'29567f 488fc0 81d7fc','Frost':'57d5ff aefbff ffffff',
        'Obsidian':'150a1d 311127 5e142d','Blood':'e60029 ff1c36 ff5761'
    }.items(): toon(name,steps)

    # A shallow conical crown with a bound lip, a red ribbon and woven ribs.
    rings=[(12.45,3.5),(12.65,4.25),(10.9,4.95),(5,8.35),(4.3,9.35),(2.7,10.3),(.1,10.7)]
    verts,faces=[],[]
    for j,(r,z) in enumerate(rings):
        for k in range(32):
            a=k*pi/16
            verts.append((r*cos(a),r*sin(a),z))
            i=j*32+k
            nxt=j*32+(k+1)%32
            if j: faces.append((i-32,nxt-32,nxt,i))
    faces.append(tuple(reversed(range(32))))
    hat=mesh('Kasa',verts,faces,'Kasa','Head')
    for m in ('Ink','Reed','Silk'):
        hat.data.materials.append(bpy.data.materials[m])
    for f in hat.data.polygons:
        row=f.index//32
        if row in (0,6): f.material_index=1
        elif row==3: f.material_index=3
        elif row==1 or f.index%8==1: f.material_index=2
    oval('Hair','Head','Hair',(0,1,-.4),(8.3,7.8,7.4))
    oval('Face','Head','Skin',(0,-4,-1.1),(6.7,4.55,5.3))
    oval('Fringe','Head','Hair',(0,-6.5,2.85),(7.1,2.6,2.05))
    oval('Forelock','Head','Hair',(-.8,-8.65,1.6),(1.1,.6,2.2),25)
    oval('Neck wrap','Head','Do',(0,-4,-4.55),(6.25,4.45,2.2))
    oval('Cuirass','Chest','Do',(0,0,-.5),(6.2,4.7,5.1))
    oval('Waist','Spine','Iron',(0,0,0),(5.4,4.15,4))
    for z in (-2.8,-.6,1.6):
        oval('Lamella','Chest','Ink',(0,-.35,z),(6.23,4.58,.6))
    oval('Obi','Pelvis','Silk',(0,0,1.7),(6,4.8,1.7))
    oval('Knot','Pelvis','Gold',(0,-4.5,1.7),(1.55,.65,1.2))
    oval('Collar','Chest','Ink',(0,0,4),(6.7,5.2,2.2))
    for side,s in [('L',1),('R',-1)]:
        oval('Eye','Head','Ink',(3*s,-8.2,-.7),(.95,.6,1.46))
        oval('Brow','Head','Hair',(3.2*s,-8.36,.48),(1.8,.5,.5),-15*s)
        oval('Side lock','Head','Hair',(6*s,-5.45,-.25),(1.6,2.4,5.6),-8*s)
        oval('Clasp','Chest','Gold',(3.8*s,-3.8,1.2),(.8,.7,1.4))
        for part,mat,y,w,l in [
            ('Thigh','Hakama',3,3,4.1),('Shin','Ink',3,2.2,3.8),
            ('Shin','Hakama',2,2.44,1.3),('Shin','Do',4.4,2.3,.64),
            ('UpperArm','Ink',3,2.1,3.6),('Forearm','Iron',3,2.2,3.4),
            ('Forearm','Do',3.8,2.36,1.45),('Forearm','Bronze',5,2.25,.6)]:
            oval(part+mat,part+'_'+side,mat,(0,y,0),(w,l,w))
        for b,w in [('UpperArm_'+side,3.15),('Thigh_'+side,3.42)]:
            for j in range(3):
                y=-1+j*1.57
                loft('Sode' if b.startswith('Upper') else 'Kusazuri',b,
                     [(y,w-.35,w-.55,0),(y+1.32,w+.4,w,0)],'Do')
                oval('Lacing',b,'Ink',(0,y+1.42,0),(w+.35,.38,w+.05))
        oval('Tabi','Foot_'+side,'Ink',(0,-1,0),(2.5,3.7,1.7))
        oval('Waraji','Foot_'+side,'Bronze',(0,-1,-1.26),(2.58,3.7,.62))
        oval('Glove','Hand_'+side,'Ink',(0,0,0),(2.2,2.45,2.35))
        oval('Hand','Hand_'+side,'Skin',(0,0,.45),(1.86,1.9,2.2))
        for j in (1,2):
            b='Obi_'+side+'.0'+str(j)
            loft('Sash',b,[(-.65,1.6,.6,0),(4,2,.7,0),(10.4,1.65,.44,0)],'Silk' if s>0 else 'Do')
            if j==2:
                mesh('Split hem',[(-1.65,10,0),(1.65,10,0),(-1.8,13,0),(1.4,12.2,0),(0,10,0)],
                     [(0,4,2),(4,1,3)],'Silk',b)
        slot='Main' if side=='R' else 'Off'
        for prefix,pos in [('Socket',(0,0,0)),('Tip',(0,-27,2))]:
            e=attach(obj(prefix+'_'+slot,None,'Rig'),'Hand_'+side,T(pos))
            e.empty_display_size=.8

def equipment():
    for wid,(main,off,width,bend,core,edge) in sets.items():
        parent=bpy.data.collections.new('Weapon_'+wid)
        scene.collection.children.link(parent)
        parent.hide_render=parent.hide_viewport=wid!='default'
        for slot,bone,length in [('Main','Hand_R',main),('Off','Hand_L',off)]:
            group=wid+'_'+slot
            parent.children.link(bpy.data.collections.new(group))
            wrap='Do' if core in ('Wood','Obsidian') else 'Ink'
            oval('Tsuka',bone,wrap,(0,1,0),(1.05,5,1.05),group=group)
            oval('Tsuba',bone,'Bronze',(0,-3,0),(3.1,.82,2.62),group=group)
            oval('Kashira',bone,'Gold',(0,5.6,0),(1.12,.92,1.12),group=group)
            if wid=='default' and slot=='Off': core,edge='Spirit','Flame'
            vertices,faces=[],[]
            for j in range(10):
                t=j/10
                r=width*(1-.24*t)
                for x,z in [(0,-1),(.72,-.24),(.52,.27),(0,1),(-.52,.27),(-.72,-.24)]:
                    vertices.append((x*r,-3-(length-3)*t,z*r+bend*t*t))
            vertices.append((0,-length,bend))
            for i in range(60):
                k=i-i%6+(i+1)%6
                faces.append((i,k,k+6,i+6) if i<54 else (i,k,60))
            blade=mesh('Katana '+slot,vertices,faces,core,bone,group=group)
            blade.data.materials.append(bpy.data.materials[edge])
            for face in blade.data.polygons:
                face.material_index=int(face.index%6 in (2,3))

@dataclass(frozen=True)
class Pose:
    # Hand targets in pixels relative to pelvis XY, then yaw and elevation.
    main: tuple=(-9,5,15,9,-10)
    off: tuple=(9,0,16,94,22)
    run: float=0
    height: float=11
    pitch: float=5
    twist: float=0
    feet: tuple=(0,0)
    sash: tuple=(-9,-11)
    lean: float=0

guard=Pose()
draw=Pose((-11,-3,18,-132,34),(7,6,15,93,11),-2,8,16,-35,(3,-6),(-12,-20))
raise_main=Pose((-12,3,22,-62,51),(12,2,13,110,6),2,10,14,-12,(8,-3),(3,-12))
cut=Pose((-1,14,16,12,-9),(12,-3,15,107,12),8,8,23,30,(14,0),(8,4))
follow=Pose((4,9,11,85,-7),(11,-4,18,159,14),7,8,18,46,(13,-1),(12,11))
recover=Pose((-8,6,13,3,-15),(11,2,15,99,5),2,10,10,10,(6,-2),(-8,4))
coil=Pose((-8,6,14,6,12),(12,-3,13,100,-4),-1,8,18,39,(2,-5),(-8,-19))
release=Pose((-13,0,17,-123,9),(13,5,11,66,-12),3,8,22,17,(0,8),(4,-8))
reverse=Pose((-12,-4,15,-137,9),(1,14,17,-9,18),8,9,18,-33,(0,14),(11,1))
spin=Pose((-12,-2,18,-137,9),(-5,9,22,-85,25),7,9,14,-53,(0,13),(5,13))
reset=Pose((-10,2,16,-70,-11),(8,7,17,83,27),2,10,9,-17,(-2,6),(-8,4))
cross=Pose((-4,13,19,32,-17),(4,13,13,-31,21),10,8,23,0,(16,2),(13,5))
brake=Pose((-14,3,13,-83,-8),(14,4,15,86,7),6,7,18,9,(13,-1),(4,15))
seal=Pose((-5,8,16,34,41),(5,9,17,-34,41),0,10,9,0,(3,-3),(-12,-15))
charge=Pose((-8,-1,10,-174,6),(9,-3,12,184,12),-2,7,24,-22,(4,-7),(3,-4))
actions={
    'attack-main':[guard,draw,raise_main,cut,follow,recover,guard],
    'attack-off':[guard,coil,release,reverse,spin,reset,guard],
    'triple-slash':[guard,draw,cut,replace(coil,run=4,feet=(9,-2)),reverse,
                    Pose((-12,3,21,-65,39),(12,4,20,65,33),6,9,16,0,(10,2),(4,9)),
                    cross,brake,guard],
    'death-mark':[guard,seal,replace(seal,height=11,twist=13,sash=(2,-8)),
                  Pose((-11,-2,14,-121,17),(4,13,18,4,3),3,10,12,-20,(0,7),(7,0)),
                  replace(spin,run=3,feet=(0,7)),reset,guard],
    'cast':[guard,draw]+[replace(charge,sash=angles) for angles in
                        [(3,-8),(12,4),(4,16),(-6,6),(3,-8)]],
    'crimson-iaido':[guard,replace(charge,run=5,feet=(10,-3),sash=(7,1)),
                     replace(cut,run=13,feet=(19,5)),replace(reverse,run=15,feet=(9,21)),
                     replace(cross,run=16,feet=(22,8)),brake,guard],
    'death':[Pose((-10,1,17,-80,18),(11,1,18,91,33),-2,10,-9,8,(2,-5),(-18,-32)),
             Pose((-9,7,16,5,-32),(10,0,13,100,4),-4,7,15,-16,(2,-9),(-9,-18),-7),
             Pose((-9,8,15,3,-33),(11,2,9,99,-5),-4,5,23,-12,(2,-11),(-5,-9),-14),
             Pose((-11,7,10,1,-17),(10,3,6,116,-4),-3,5,32,-8,(4,-11),(-6,-6),-31),
             Pose((-13,6,4,-67,-6),(10,6,4,96,-2),-2,5,37,-5,(6,-10),(-7,-4),-51),
             Pose((-13,7,2.6,-82,-3),(11,6,2.6,87,-3),-2,5,30,0,(7,-11),(-8,-3),-63)]
}

def cyclic_pose(action,i):
    if action=='idle':
        phase=i*pi/3
        b=sin(phase)
        return Pose((-9,5+.4*b,15+.6*b,9+3*b,-10+3*b),
                    (9,0,16+.6*b,94-3*b,22+3*b),height=11+.55*b,
                    pitch=5+1.25*b,twist=2*b,sash=(-9+5*b,-11+6*(1-cos(phase))))
    phase=i*pi/4
    stride=(7,3.5,0,-3.5,-7,-5,1.5,6)
    bounce=(0,-1.4,.25,1.6)
    lag=bounce[(i-1)%4]
    swing=cos(phase)
    return Pose((-9,-4+2*swing,11+.8*lag,-180+4*swing,-9+3*sin(phase)),
                (9,-6-1.5*swing,13+.7*lag,186+4*swing,5+4*sin(phase)),
                0,10+bounce[i%4],28-bounce[i%4],8*swing,
                (stride[i],stride[(i+4)%8]),(5+lag*5,4+lag*7+3*sin(phase)))

def animate(action='idle',bind=False):
    looping=clips[action]['playback']=='loop'
    n=clips[action]['framesPerDirection']
    poses=[cyclic_pose(action,i%n) for i in range(n+1)] if looping else actions[action]
    if bind: poses=[guard]
    else: rig.animation_data_create().action=None
    last={}
    for i,p in enumerate(poses):
        frame=i+1
        world={}
        def key(name,m):
            world[name]=m
            if bind: return
            b=rig.pose.bones[name]
            rest=b.bone.matrix_local
            if b.parent:
                m=b.parent.bone.matrix_local @ world[b.parent.name].inverted() @ m
            local=rest.inverted() @ m
            q=local.to_quaternion()
            if name in last and q.dot(last[name])<0: q.negate()
            last[name]=q
            b.location=local.translation
            b.rotation_quaternion=q
            for prop in ('location','rotation_quaternion'):
                b.keyframe_insert(prop,frame=frame,group=name)

        key('Root',T((0,-p.run,0)))
        walk=action=='walk'
        fallen=action=='death'
        hip=T((0,-p.run,p.height)) @ rot('Z',-p.twist*.85 if walk else 0)
        key('Pelvis',hip)
        spine=T((0,-p.run,p.height)) @ rot('Y',p.lean) @ rot('X',p.pitch) @ T((0,0,3))
        key('Spine',spine)
        chest=spine @ T((0,0,3)) @ rot('Z',p.twist)
        key('Chest',chest)
        center=chest @ V((0,0,10))
        if walk: center.z+=.65*((1.6,0,-1.4,.25)[i%4]-(0,-1.4,.25,1.6)[i%4])
        tilt=p.pitch if fallen else (4 if walk else -14+p.pitch*.25)
        key('Head',T(center) @ rot('Y',p.lean) @ rot('Z',p.twist*.4) @ rot('X',tilt))
        for side,s in [('L',1),('R',-1)]:
            a=chest @ V((6*s,0,2))
            key('Shoulder_'+side,bone_frame(chest @ V((4*s,0,2)),a))
            x,y,z,yaw,up=p.main if s<0 else p.off
            end=V((x,-p.run-y,z))
            if (end-a).length>11.98: end=a+(end-a).normalized()*11.98
            elbow=joint(a,end,(s*.6,1,.25 if fallen else -.45),6)
            key('UpperArm_'+side,bone_frame(a,elbow))
            key('Forearm_'+side,bone_frame(elbow,end))
            key('Hand_'+side,T(end) @ rot('Z',yaw) @ rot('X',-up))
            a=hip @ V((s*3,0,0))
            step=(i+(4 if s<0 else 0))%8
            rise=(0,0,.1,1,2.6,4.7,5.6,3.2)[step] if walk else 0
            roll=(-7,0,0,13,27,44,19,-9)[step] if walk else 0
            foot=V((s*(3.1 if walk else 4),-p.feet[0 if s>0 else 1],1.9+rise))
            knee=joint(a,foot,(s*.48,-1,.35 if fallen else 0),6)
            key('Thigh_'+side,bone_frame(a,knee))
            key('Shin_'+side,bone_frame(knee,foot))
            key('Foot_'+side,T(foot) @ rot('Z',s*13) @ rot('X',roll))
            knot=hip @ V((s*2,3,1.4))
            for j,angle in enumerate(p.sash,1):
                spread=10 if walk else 19
                wave=sin((i-j)*pi/2)*6 if walk else 0
                incline=angle+s*(5+wave)
                if j==2 and not fallen: incline=max(incline,-degrees(atan2(knot.z-1,12)))
                m=T(knot) @ rot('Z',-s*spread-p.twist*.58+wave) @ rot('X',incline)
                key('Obi_'+side+'.0'+str(j),m)
                knot=m @ V((0,10,0))
    if bind:
        # Make the final guard the neutral pose for future actions.
        bpy.ops.object.mode_set(mode='EDIT')
        for name,m in world.items():
            b=rig.data.edit_bones[name]
            length=b.length
            b.matrix=m
            b.length=length
        bpy.ops.object.mode_set(mode='OBJECT')
        return
    clip=rig.animation_data.action
    clip.name=action
    clip.use_fake_user=True
    if looping:
        clip.use_cyclic=True
    for curve in clip.fcurves:
        if looping:
            curve.modifiers.new('CYCLES')
        for k in curve.keyframe_points:
            k.interpolation='BEZIER'
            k.handle_left_type=k.handle_right_type='AUTO_CLAMPED'

def setup():
    global scene,rig
    assert bpy.app.background and not bpy.data.filepath, 'Build in a new background session'
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    for name in ('Rig',body,'Iso_Cameras'):
        scene.collection.children.link(bpy.data.collections.new(name))
    rig=obj('Samurai',bpy.data.armatures.new('Samurai'),'Rig')
    rig.data.display_type='STICK'
    skeleton()
    animate(bind=True)
    costume()
    equipment()
    for action in clips:
        animate(action)
    rig.animation_data.action=bpy.data.actions['idle']
    for d,angle in zip(directions,(-45,45,135,-135)):
        cam=obj(d,bpy.data.cameras.new(d),'Iso_Cameras')
        cam.data.type='ORTHO'
        cam.data.ortho_scale=128
        cam.matrix_world=T((0,0,18/cos(pi/6))) @ rot('Z',angle) @ rot('X',60) @ T((0,0,150))
    sun=obj('Key',bpy.data.lights.new('Key','SUN'),'Iso_Cameras')
    sun.data.energy=3.4
    sun.data.use_shadow=False
    sun.parent=bpy.data.objects['se']
    sun.rotation_euler=(radians(-42),radians(-35),0)
    scene.camera=sun.parent
    scene.frame_start,scene.frame_end=1,6
    scene.frame_set(1)
    r=scene.render
    r.engine='BLENDER_EEVEE_NEXT'
    r.resolution_x,r.resolution_y=128,96
    r.resolution_percentage=100
    r.fps=8
    r.film_transparent=True
    r.image_settings.file_format='PNG'
    r.image_settings.color_mode='RGBA'
    r.dither_intensity=0
    r.use_motion_blur=False
    r.filter_size=.01
    scene.eevee.taa_render_samples=1
    scene.view_settings.view_transform='Standard'
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.region_3d.view_perspective='CAMERA'
                view.region_3d.view_camera_zoom=35
                view.overlay.show_overlays=False
                view.shading.color_type='MATERIAL'
    bpy.context.preferences.filepaths.save_version=0
    if '--check' not in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/'samurai-rig.blend'))

def project(cam,point):
    p=world_to_camera_view(scene,cam,point)
    return round(128*p.x,2),round(96*(1-p.y),2),p.z



def sockets(cam,d):
    pose={'artFacing':d}
    depth={}
    for slot in ('Main','Off'):
        key=slot.lower()
        def projected(prefix):
            point=bpy.data.objects[prefix+'_'+slot].matrix_world.translation
            return project(cam,point)
        x,y,depth[key]=projected('Socket')
        u,v,_=projected('Tip')
        angle=atan2(v-y,u-x)
        pose[key]=dict(grip=dict(x=x,y=y),tip=dict(x=u,y=v),weaponDropped=False,
                       angleRadians=round(angle,6),rotationDeg=round(degrees(angle-atan2(-2,27)),4),
                       depth='auto',placementOverride=True)
    pose['drawOrder']=sorted(depth,key=depth.get,reverse=True)
    return pose

def export(tmp):
    # Batch the frames on a temporary orthographic stage. Each instance uses the
    # saved camera's view matrix and exactly one world unit per output pixel.
    # The original meshes and the stage never render together or share a save.
    cols=bpy.data.collections
    groups=[body]+[wid+'_'+slot for wid in sets for slot in ('Main','Off')]
    for wid in sets:
        parent=cols['Weapon_'+wid]
        parent.hide_viewport=parent.hide_render=False
    originals=[o for g in groups for o in cols[g].objects if o.type=='MESH']
    membership={o:o.users_collection[0].name for o in originals}
    for o in originals: o.hide_render=True
    stage=obj('Atlas',bpy.data.cameras.new('Atlas'),'Iso_Cameras')
    stage.data.type='ORTHO'
    stage.location=(0,0,150)
    pool=[]
    for cell in range(36):
        pool.append([obj(f"Instance{cell} {o.name}",o.data,membership[o]) for o in originals])
    sun=bpy.data.objects['Key']
    sun.parent=stage
    for name,clip in clips.items():
        dest=tmp/name
        dest.mkdir(exist_ok=True)
        rig.animation_data.action=bpy.data.actions[name]
        n=clip['framesPerDirection']
        scene.render.resolution_x,scene.render.resolution_y=128,96
        rows={d:[] for d in directions}
        for i in range(n):
            scene.frame_set(i+1)
            for row,d in enumerate(directions):
                cam=bpy.data.objects[d]
                assert project(cam,V((0,0,0)))[:2]==(64,66)
                rows[d].append(sockets(cam,d))
                view=T(((i-(n-1)/2)*128,(1.5-row)*96,150)) @ cam.matrix_world.inverted()
                for o,copy in zip(originals,pool[row*n+i]):
                    copy.matrix_world=view @ o.matrix_world
        for cell,items in enumerate(pool):
            for copy in items: copy.hide_render=cell>=4*n
        scene.camera=stage
        scene.render.resolution_x,scene.render.resolution_y=n*128,384
        stage.data.ortho_scale=n*128
        layer=bpy.context.view_layer.layer_collection.children[body]
        for g in groups:
            for weapon in groups[1:]:
                cols[weapon].hide_render=g!=weapon
            layer.holdout=g!=body
            try:
                scene.render.filepath=str(dest/(g+'.png'))
                bpy.ops.render.render(write_still=True)
            finally:
                layer.holdout=False
        (dest/'poses.json').write_text(json.dumps(dict(**clip,sockets=rows),indent=2))
        print('Rendered',name,flush=True)
    subprocess.run([sys.argv[sys.argv.index('--')+1],str(folder/'pack.py'),str(tmp),
                    *clips,'--weapons',*list(sets)[1:]],check=True)

if bpy.data.filepath:
    scene=bpy.context.scene
    rig=bpy.data.objects['Samurai']
else:
    setup()
if '--raw' in sys.argv:
    export(Path(sys.argv[sys.argv.index('--raw')+1]))
else:
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        export(Path(tmp))
