"""Blender 4.5: blender -b --factory-startup -P dragoon.py -- python
Re-export edits: blender -b dragoon-rig.blend -P dragoon.py -- python
The external Python needs Pillow. Append --check for a geometry check only.
"""
import bpy, sys, json, subprocess, tempfile
from pathlib import Path
from dataclasses import dataclass
from math import sin, cos, pi, radians, atan2, degrees, sqrt
from mathutils import Vector as V, Matrix as M
from bpy_extras.object_utils import world_to_camera_view

folder=Path(__file__).resolve().parent
directions=('se','sw','nw','ne')
body='Character_Body'

def clip(times,mode='once',impact=None):
    data=dict(framesPerDirection=len(times),durationMs=times,playback=mode)
    if impact is not None: data['impactIndex']=impact
    return data

clips={
    'idle':clip([180,160,170,160,170,160],'loop'),
    'walk':clip([72]*8,'loop'),
    'attack':clip([95,110,60,55,75,75,100],impact=3),
    'piercing-skewer':clip([100,115,90,55,75,75,80,100],impact=3),
    'dragonrend-sweep':clip([100,95,65,65,55,50,85,85,110],impact=6),
    'skyward-leap':clip([80,70,80,80,70,55,90,100,110],impact=6),
    'cast':dict(clip([100,95,90,70,90]),releaseIndex=3),
    'death':clip([70,90,100,95,95,0],'hold-last')
}
weapons=('default','ash-shafted-partisan','glacial-dragon-lance','iron-tipped-pike',
         'mire-scale-glaive','skyrend-sovereign-halberd','steppe-wind-halberd')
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
    # Torso frames use XYZ world axes. Limb segments extend down local Y.
    bones={}
    def add(name,parent,pos,length):
        bones[name]=(parent,V(pos),length)
    add('Root',None,(0,0,0),3)
    add('Pelvis','Root',(0,0,11),3)
    add('Spine','Pelvis',(0,0,14),3)
    add('Chest','Spine',(0,0,17),4)
    add('Head','Chest',(0,0,28),7)
    for side,s in [('L',1),('R',-1)]:
        for names,parent,start,lengths in [
            (['Shoulder','UpperArm','Forearm','Hand'],'Chest',(4*s,0,19),[2,6,6,2]),
            (['Thigh','Shin','Foot'],'Pelvis',(3*s,0,11),[6,6,3])]:
            p=V(start)
            for part,length in zip(names,lengths):
                name=part+'_'+side
                add(name,parent,p,length)
                parent=name
                p=p+V((0,length,0))
    add('Cape.01','Pelvis',(0,3,13),7)
    add('Cape.02','Cape.01',(0,10,13),7)
    add('Polearm','Root',(0,0,17),14)
    add('Tassel.01','Polearm',(0,26,17),4)
    add('Tassel.02','Tassel.01',(0,30,17),5)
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


def point(name,bone,mat,a,b,r,group=body):
    o=loft(name,bone,[(0,r,r,0),((V(b)-V(a)).length,.06,.06,0)],mat,group)
    attach(o,bone,bone_frame(a,b))


def costume():
    for name,ramp in {
        'blue':'1b2e5e 2f5099 5d85d6','red':'7a1826 b8283c ff5a56',
        'steel':'6a7485 a7b3c7 e8f2ff','silver':'9cb6d0 d4e9ff ffffff',
        'skin':'b56c4a eba373 ffd0a1','ash':'856141 c49d62 f1d196',
        'ink':'140d10 191828 302c40','iron':'222433 424966 666f8f',
        'bronze':'734129 be7632 f2b259','gold':'a76328 eca93d fff197',
        'ice':'235aaf 54b9ed c0fbff','moss':'183d36 35755a 85c774'
    }.items(): toon(name,ramp)
    h='Head'
    oval('Chin',h,'skin',(0,-1,-1),(6.76,6.66,6))
    oval('Helm',h,'steel',(0,1,1.95),(8.85,8.25,8.05))
    oval('Visor',h,'ink',(0,-5.4,.44),(7.56,3.19,2.48))
    oval('Forehead',h,'steel',(0,-5,2.99),(8.15,3.99,3.14))
    oval('Crest',h,'blue',(0,.12,6.1),(2.42,8.52,4.66))
    point('Dragon crest',h,'blue',(0,2,8),(0,10,13),2.94)
    point('Brow',h,'blue',(0,-7,4),(0,-10,.15),2.43)
    oval('Cuirass','Chest','blue',(0,0,0),(6,4.52,5.41))
    oval('Scarf','Chest','red',(0,0,4),(7.65,6.15,2.65))
    oval('Fauld','Pelvis','blue',(0,0,0),(6,4.08,3.2))
    oval('Belt','Spine','ink',(0,0,-1),(5.9,4.6,1.32))
    oval('Clasp','Spine','gold',(0,-4.38,-1),(1.47,.81,1.38))
    for side,s in [('L',1),('R',-1)]:
        oval('Eye',h,'silver',(s*3,-8.34,.34),(1.77,.45,.71),-s*13)
        oval('Iris',h,'blue',(s*2.66,-8.7,.28),(.62,.35,.72))
        oval('Cheek',h,'steel',(s*6.85,-3.7,-.76),(2.25,3.11,4.66),-s*11)
        oval('Hinge',h,'blue',(s*8.38,-1.8,1.4),(1.19,2.32,2.35))
        for j in range(3):
            point('Wing',h,'silver' if not j else 'steel',(s*7.93,0,2-j*1.52),
                  (s*(12-j),6.6,9-j*4),2.26)
        oval('Gorget','Chest','steel',(s*2.8,-4,1.12),(3.32,1.13,1.04),-s*22)
        arm='UpperArm_'+side
        oval('Mail',arm,'iron',(0,3,0),(2.47,4.86,2.47))
        for j in range(3):
            r=3.83-j*.43
            oval('Scale',arm,'blue' if j!=1 else 'steel',(0,j*1.48,0),(r,2.56,r))
        oval('Vambrace','Forearm_'+side,'steel',(0,2.89,0),(2.56,3.89,2.56))
        oval('Band','Forearm_'+side,'blue',(0,4.63,0),(2.66,.9,2.66))
        oval('Gauntlet','Hand_'+side,'iron',(0,0,0),(2.46,2.46,2.46))
        oval('Knuckles','Hand_'+side,'steel',(0,0,1.42),(2.38,2.25,1.35))
        oval('Cuisses','Thigh_'+side,'iron',(0,3,0),(3,4.73,3))
        oval('Greave','Shin_'+side,'steel',(0,3,0),(2.62,4.25,2.62))
        oval('Knee','Shin_'+side,'blue',(0,1,0),(3.07,2.61,3.07))
        oval('Sabatons','Foot_'+side,'iron',(0,-1,0),(2.65,3.87,2.03))
        oval('Toe','Foot_'+side,'steel',(0,-2.36,.6),(2.65,2.53,1.51))
        attach(obj('Socket_'+('ForwardGrip' if s>0 else 'RearGrip'),None,'Rig'),
               'Hand_'+side,M.Identity(4))
    loft('Mantle','Cape.01',[(-1,5,1,0),(3,6.6,1.43,.54),(7,7.42,1.18,0)],'blue')
    loft('Train','Cape.02',[(-.6,7.36,1.18,0),(4,8.56,1.27,.54),(7,8.53,1,0)],'blue')
    loft('Border','Cape.02',[(5,8.62,1.32,.43),(6,8.61,1.32,.18)],'steel')
    attach(obj('Tip_Spear',None,'Rig'),'Polearm',T((0,38,0)))

def equipment():
    # All heads terminate at the same point, 38 units along the shaft.
    for i,wid in enumerate(weapons):
        group='Weapon_'+wid
        shaft=('blue','ash','ice','iron','moss','blue','bronze')[i]
        edge=('silver','steel','silver','steel','moss','gold','gold')[i]
        band=('steel','bronze','ice','iron','bronze','gold','bronze')[i]
        def ring(y,r,w,mat):
            loft('Shaft','Polearm',[(y-w,r,r,0),(y+w,r,r,0)],mat,group)
        def blade(mat,profile,w):
            n=len(profile)
            v=[(x,y,z) for x in (-w,w) for y,z in profile]
            faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]
            for k in range(n):
                j=(k+1)%n
                faces.append((k,j,j+n,k+n))
            o=mesh('Blade',v,faces,mat,'Polearm',group=group)
            o.data.update()
            if sum(p.center.dot(p.normal)*p.area for p in o.data.polygons)<0:
                o.data.flip_normals()
        ring(7,.98,20,shaft)
        ring(7,1.09,4.43,'iron')
        for y in (-12,-3,17,25): ring(y,1.37,.83,band)
        point('Butt','Polearm',band,(0,-12,0),(0,-15,0),1.65,group)
        if i==4:
            blade('bronze',[(25,-1),(28,-3),(34,-2),(38,0),(33,4),(27,2)],1.08)
            blade('moss',[(26,1),(31,1),(38,0),(34,4),(30,5)],1.27)
        else:
            r=(2.74,2.4,3.35,1.76,0,3,2.41)[i]
            blade(edge,[(25,0),(29,-r),(38,0),(29,r)],1.16)
            blade(shaft,[(26,0),(29,-r*.72),(37,0),(30,.48)],1.29)
            if i!=3:
                for s in (-1,1):
                    z=s*(4 if i==1 else 6 if i!=6 else 7)
                    if i==6 and s<0: continue
                    blade(band,[(25,0),(23,z),(27,z*.58),(30,0)],1.38)
                    if i in (0,5,6) and (i!=0 or s==1):
                        blade(edge,[(23,z),(28,z*.51),(33,z*.76),(29,z),(26,z*1.09)],1.04)
                    if i==2:
                        point('Crystal','Polearm','ice',(0,27,s),(0,31,z),1.95,group)
        oval('Boss','Polearm',shaft,(0,26,0),(2.12,2.07,2.14),group=group)
        for j,length in [(1,4),(2,5)]:
            width=1.72 if i==6 else 1.14
            loft('Silk','Tassel.0'+str(j),[(-.4,width,.85,0),(2,width+.42,.89,.4),
                 (length,.16 if j==2 else width,.64,0)],'red',group)


@dataclass
class Pose:
    # Shaft midpoint between the palms (x, forward, height), heading and elevation.
    mid:tuple=(-1,7,18)
    yaw:float=79
    lift:float=19
    hip:float=12
    pitch:float=9
    twist:float=-17
    feet:tuple=(3,-3)
    cape:tuple=(-44,-54)
    silk:tuple=(-53,-69)
    turn:float=0
    lean:float=0
    shift:float=0

guard=Pose()
coil=Pose((-6,1,15),27,4,10,15,-39,(4,-4),(-22,-42),(-62,-37))
drive=Pose((-2,7,15),18,1,10,22,-44,(5,-5),(-8,-18),(-28,-16))
hit=Pose((0,12,16),10,2,10,32,-53,(6,-6),(7,2),(-14,-8))
flick=Pose((-2,8,17),25,13,11,19,-34,(5,-4),(-7,16),(-86,-120))
back=Pose((-4,5,17),62,10,11,13,-24,(4,-3),(-35,-17),(-94,-60))
actions={
    'attack':[guard,coil,drive,hit,flick,back,guard],
    'piercing-skewer':[guard,Pose((0,8,19),111,1,11,16,22,turn=-38),coil,
        Pose((0,13.7,14),6,0,9,43,-61,(7,-10),(14,7),(-8,-3)),
        Pose((-1,12,13),9,-2,8,39,-54,(7,-8),(2,19),(-28,-14)),
        drive,back,guard],
    'dragonrend-sweep':[guard,
        Pose((-5,3,17),108,3,10,16,38,turn=60),
        Pose((0,8,17),75,0,10,21,5,cape=(-4,6),turn=-15),
        Pose((0,9,18),76,2,12,14,7,cape=(9,15),turn=-102),
        Pose((0,9,18),82,1,13,9,8,cape=(16,12),turn=-194),
        Pose((0,9,17),73,1,11,15,-8,cape=(5,19),turn=-279),
        Pose((0,10,16),46,0,9,25,-28,(6,-5),(3,10),(-12,-5),-370),
        Pose((0,8,17),65,9,10,17,-14,cape=(-15,4),turn=-408),guard],
    'skyward-leap':[guard,
        Pose((-3,6,31),42,59,23,4,-15,cape=(-57,-72)),
        Pose((-1,7,45),43,34,37,8,-10,cape=(-72,-88)),
        Pose((-3,7,43),40,-52,36,16,-21,cape=(-15,-24)),
        Pose((-3,7,39),31,-77,31,23,-20,cape=(38,53)),
        Pose((-2,8,31),30,-67,22,25,-25,cape=(61,69)),
        Pose((-1,9,17),30,-31,8,34,-38,(5,-5),(43,56),(-5,23)),
        Pose((-1,6,19),44,39,10,9,-17,cape=(-9,21)),guard],
    'cast':[guard,Pose((-1,6,19),62,56,12,5,-6),
        Pose((-1.7,6,22),65,89,14,-3,-5,cape=(5,17)),
        Pose((-2,6,21),65,90,13,0,-4,cape=(16,29)),guard],
    'death':[guard,Pose((-2,5,20),40,54,12,-10,-11),
        Pose((-3,6,16),52,43,8,15,-11,lean=-9),
        Pose((-2,8,12),70,8,7,11,0,lean=-33,shift=3),
        Pose((-5,10,6),90,0,6,6,0,cape=(-15,-8),lean=-62,shift=5),
        Pose((-6,11,4),90,0,5,2,0,cape=(-7,1),lean=-79,shift=7)]
}

def cyclic_pose(action,i):
    if action=='idle':
        s=sin(i*pi/3)
        return Pose((-1,7,18+s),79+3*s,19+3*s,12+s,9-2*s,-17+4*s,
                    cape=(-44+7*s,-54+9*s),silk=(-53+8*s,-69+16*s))
    t=i*pi/4
    b=(0,-1.35,0,1.45)[i%4]
    lag=(1.45,0,-1.35,0)[i%4]
    return Pose((-4,5+cos(t),15+b),21+5*cos(t),-5+lag,13+b,22,-32+6*cos(t),
                (6*cos(t),-6*cos(t)),(-10+6*lag,-5+7*lag),(-18+6*lag,-10+6*sin(t)))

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
            if name=="Root": local=rot("Z",p.turn) @ local
            q=local.to_quaternion()
            if name in last and q.dot(last[name])<0: q.negate()
            last[name]=q
            b.location=local.translation
            b.rotation_quaternion=q
            for prop in ('location','rotation_quaternion'):
                b.keyframe_insert(prop,frame=frame,group=name)

        key('Root',M.Identity(4))
        walk=action=='walk'
        falling=action=='death'
        shift=p.shift
        hip=T((shift,0,p.hip)) @ rot('Z',-p.twist*.7 if walk else 0)
        key('Pelvis',hip)
        spine=T((shift,0,p.hip)) @ rot('Y',p.lean) @ rot('X',p.pitch) @ T((0,0,3))
        key('Spine',spine)
        chest=spine @ T((0,0,3)) @ rot('Z',p.twist)
        key('Chest',chest)
        center=chest @ V((0,0,10))
        if walk: center.z+=(1.25,1.3,-1.3,-1.25)[i%4]*.65
        head=T(center) @ rot('Y',p.lean) @ rot('Z',p.twist*.36) @ rot('X',p.pitch*.43-17)
        key('Head',head)
        mid=V((p.mid[0],-p.mid[1],p.mid[2]))
        shaft=T(mid) @ rot('Z',180+p.yaw) @ rot('X',p.lift) @ T((0,-7,0))
        if falling and i>=4: shaft=shaft @ rot('Y',90)
        key('Polearm',shaft)
        pin=shaft @ V((0,26,0))
        hem=hip @ V((0,3,2))
        for j in (1,2):
            tail=T(pin) @ rot('Z',p.yaw+(-55 if action=='dragonrend-sweep' and 0<i<n-1 else 16)) @ rot('X',p.silk[j-1] if not shift else -7)
            key('Tassel.0'+str(j),tail)
            pin=tail @ V((0,4,0))
            panel=T(hem) @ rot('Z',-p.twist*.73+(-42 if action=='dragonrend-sweep' and 0<i<n-1 else 0)) @ rot('X',p.cape[j-1])
            key('Cape.0'+str(j),panel)
            hem=panel @ V((0,7,0))
        for side,s in [('L',1),('R',-1)]:
            a=chest @ V((6*s,0,2))
            key('Shoulder_'+side,bone_frame(chest @ V((4*s,0,2)),a))
            end=shaft @ V((0,7+s*7,0))
            if shift: end=V((a.x+s*3,-5 if s<0 else 5,8 if i==3 else 6))
            assert (end-a).length<=12,(action,i,side,(end-a).length)
            elbow=joint(a,end,(s*.91,1,-.62),6)
            key('UpperArm_'+side,bone_frame(a,elbow))
            key('Forearm_'+side,bone_frame(elbow,end))
            key('Hand_'+side,T(end) @ shaft.to_3x3().to_4x4())
            a=hip @ V((s*3,0,0))
            step=(i+(4 if s<0 else 0))%8
            travel=p.feet[0 if s>0 else 1]
            rise=(0,0,0,.5,1.6,4,4.5,2)[step] if walk else 0
            roll=(-8,0,0,4,12,32,14,-6)[step] if walk else 0
            foot=V((s*(3 if walk else 4.5),-travel,2.57+rise))
            if action=='skyward-leap' and 1<=i<=5:
                foot=V((s*4,4 if s<0 else -3,p.hip-(8 if s<0 else 5)))
                roll=36 if s<0 else 15
            if shift: foot=V((s*4+shift*1.35,3 if s>0 else -4,4))
            if (foot-a).length>11.99:
                foot=a+(foot-a).normalized()*11.99
            knee=joint(a,foot,(s*.55,-1,0),6)
            key('Thigh_'+side,bone_frame(a,knee))
            key('Shin_'+side,bone_frame(knee,foot))
            key('Foot_'+side,T(foot) @ rot('Z',s*12) @ rot('X',roll))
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
    for name in ('Rig',body,'Iso_Cameras',*('Weapon_'+wid for wid in weapons)):
        scene.collection.children.link(bpy.data.collections.new(name))
    rig=obj('Dragoon',bpy.data.armatures.new('Dragoon'),'Rig')
    rig.data.display_type='STICK'
    skeleton()
    animate(bind=True)
    costume()
    equipment()
    for wid in weapons:
        col=bpy.data.collections['Weapon_'+wid]
        col.hide_render=col.hide_viewport=wid!='default'
    for action in clips:
        animate(action)
    rig.animation_data.action=bpy.data.actions['idle']
    for d,angle in zip(directions,(-45,45,135,-135)):
        cam=obj(d,bpy.data.cameras.new(d),'Iso_Cameras')
        cam.data.type='ORTHO'
        cam.data.ortho_scale=112
        cam.matrix_world=T((0,0,24/cos(pi/6))) @ rot('Z',angle) @ rot('X',60) @ T((0,0,150))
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
    r.resolution_x,r.resolution_y=112,96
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
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/'dragoon-rig.blend'))

def project(cam,point):
    p=world_to_camera_view(scene,cam,point)
    return round(112*p.x,2),round(96*(1-p.y),2),p.z


def check():
    # Project the actual mesh vertices to flag poses with insufficient outline space.
    import numpy as np
    coords={}
    for o in scene.objects:
        if o.type!='MESH': continue
        v=np.ones((len(o.data.vertices),4))
        v[:,:3]=[tuple(pt.co) for pt in o.data.vertices]
        coords[o]=v
    for wid in weapons:
        bpy.data.collections['Weapon_'+wid].hide_render=bpy.data.collections['Weapon_'+wid].hide_viewport=False
    for name,clip in clips.items():
        rig.animation_data.action=bpy.data.actions[name]
        for i in range(clip['framesPerDirection']):
            scene.frame_set(i+1)
            worst={}
            for o,v in coords.items():
                if o.hide_render: continue
                points=v @ np.array(o.matrix_world).T
                spread=np.abs(points[:,:2]).sum(axis=1)*sqrt(.5)
                z=points[:,2]*cos(pi/6)
                for edge,space in [('x',56-spread.max()),('top',72-(z+.5*spread).max()),('base',24+(z-.5*spread).min())]:
                    if edge not in worst or space<worst[edge][0]: worst[edge]=(space,o.name)
            if min(v for v,o in worst.values())<1.65: print(name,i+1,' '.join(f'{k} {v:.2f} {o}' for k,(v,o) in worst.items() if v<1.65))




def sockets(cam,d,action,i):
    def pixel(o):
        x,y,_=project(cam,o)
        return dict(x=x,y=y)
    def pos(name):
        return bpy.data.objects[name].matrix_world.translation
    shaft=rig.matrix_world @ rig.pose.bones['Polearm'].matrix
    rear=pixel(shaft.translation)
    forward=pixel(shaft @ V((0,14,0)))
    tip=pixel(pos('Tip_Spear'))
    dropped=action=='death' and i>=3
    mid=shaft @ V((0,7,0))
    chest=rig.matrix_world @ rig.pose.bones['Chest'].head
    depth=project(cam,mid)[2]>project(cam,chest)[2]
    turn=0 if clips[action]['playback']=='loop' else actions[action][i].turn
    facing=directions[(directions.index(d)-round(turn/90))%4]
    return dict(rearGrip=None if dropped else pixel(pos('Socket_RearGrip')),
                forwardGrip=None if dropped else pixel(pos('Socket_ForwardGrip')),
                spearTip=tip,weaponDropped=dropped,
                shaftAxis={k:round(tip[k]-forward[k],2) for k in ('x','y')},
                artFacing=facing,shaftOccludedByTorso=depth and not dropped)


def batch(group,count):
    # Bake rigid instances into one temporary mesh per collection. Keep the
    # original face materials and smoothing, then update only points per action.
    import numpy as np
    parts=[o for o in bpy.data.collections[group].objects if o.type=='MESH']
    verts,indices,starts,mats,smooth,materials=[],[],[],[],[],[]
    offset=0
    for o in parts:
        o.hide_render=True
        m=o.data
        v=np.ones((len(m.vertices),4))
        v[:,:3]=[tuple(p.co) for p in m.vertices]
        verts.append(v)
        materials.extend(list(m.materials))
        for p in m.polygons:
            starts.append(len(indices))
            indices.extend(offset+k for k in p.vertices)
            mats.append(len(materials)-len(m.materials)+p.material_index)
            smooth.append(p.use_smooth)
        offset+=len(v)
    data=bpy.data.meshes.new('Batch '+group)
    obj('Atlas '+group,data,group)
    for mat in materials: data.materials.append(mat)
    data.vertices.add(offset*count)
    data.loops.add(len(indices)*count)
    data.polygons.add(len(starts)*count)
    def repeat(values,stride):
        return (np.asarray(values)[None,:]+stride*np.arange(count)[:,None]).astype('int32').ravel()
    data.loops.foreach_set('vertex_index',repeat(indices,offset))
    data.polygons.foreach_set('loop_start',repeat(starts,len(indices)))
    data.polygons.foreach_set('material_index',repeat(mats,0))
    data.polygons.foreach_set('use_smooth',np.tile(smooth,count))
    points=np.empty((count,offset,3),dtype='float32')
    def update(views):
        points.fill(10000)
        for cell,(view,pose) in enumerate(views):
            start=0
            for o,v in zip(parts,verts):
                points[cell,start:start+len(v)]=v @ (view @ pose[o])[:3,:].T
                start+=len(v)
        data.vertices.foreach_set('co',points.ravel())
        data.update(calc_edges=True)
    return parts,update


def export(tmp):
    import numpy as np
    cols=bpy.data.collections
    groups=[body]+['Weapon_'+w for w in weapons]
    for g in groups: cols[g].hide_viewport=cols[g].hide_render=False
    batches=[batch(g,4*max(c['framesPerDirection'] for c in clips.values())) for g in groups]
    stage=obj('Atlas',bpy.data.cameras.new('Atlas'),'Iso_Cameras')
    stage.data.type='ORTHO'
    stage.location=(0,0,150)
    bpy.data.objects['Key'].parent=stage
    scene.camera=stage
    for name,clip in clips.items():
        dest=tmp/name
        dest.mkdir(exist_ok=True)
        rig.animation_data.action=bpy.data.actions[name]
        n=clip['framesPerDirection']
        scene.render.resolution_x,scene.render.resolution_y=112,96
        rows={d:[] for d in directions}
        views=[]
        for i in range(n):
            scene.frame_set(i+1)
            pose={o:np.array(o.matrix_world) for parts,_ in batches for o in parts}
            for row,d in enumerate(directions):
                cam=bpy.data.objects[d]
                assert project(cam,V((0,0,0)))[:2]==(56,72)
                rows[d].append(sockets(cam,d,name,i))
                view=T(((i-(n-1)/2)*112,(1.5-row)*96,150)) @ cam.matrix_world.inverted()
                views.append((np.array(view),pose))
        for _,update in batches: update(views)
        scene.render.resolution_x,scene.render.resolution_y=n*112,384
        stage.data.ortho_scale=n*112
        layer=bpy.context.view_layer.layer_collection.children[body]
        for key in ('body','preview',*weapons):
            for wid in weapons:
                cols['Weapon_'+wid].hide_render=wid!=('default' if key=='preview' else key)
            layer.holdout=key in weapons
            try:
                scene.render.filepath=str(dest/(key+'.png'))
                bpy.ops.render.render(write_still=True)
            finally:
                layer.holdout=False
        data=dict(frameSize=dict(width=112,height=96),groundAnchor=dict(x=56,y=72),
                  rowOrder=directions,sockets=rows,**clip)
        (dest/'poses.json').write_text(json.dumps(data,indent=2))
        print('Rendered',name,flush=True)
    subprocess.run([sys.argv[sys.argv.index('--')+1],str(folder/'pack.py'),str(tmp),
                    *clips,'--weapons',*weapons[1:]],check=True)

if bpy.data.filepath:
    scene=bpy.context.scene
    rig=bpy.data.objects['Dragoon']
else:
    setup()
if '--check' in sys.argv:
    check()
elif '--raw' in sys.argv:
    export(Path(sys.argv[sys.argv.index('--raw')+1]))
else:
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        export(Path(tmp))
