"""Blender 4.5: blender -b --factory-startup -P bard.py -- python
Re-export edits: blender -b bard-rig.blend -P bard.py -- python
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

def clip(times,mode='once',release=None):
    data=dict(framesPerDirection=len(times),durationMs=times,playback=mode)
    if release is not None: data['releaseIndex']=release
    return data

clips={
    'idle':clip([170,145,160,145,160,145],'loop'),
    'walk':clip([75]*8,'loop'),
    'attack':clip([100,110,65,100,75],release=2),
    'battle-song':clip([90,105,100,90,100,85],release=2),
    'discord':clip([85,95,80,85,75],release=2),
    'death':clip([75,105,105,125,0],'hold-last')
}
weapons=('default','cedar-travel-mandolin','frost-stringed-harp','gilded-oasis-lute',
         'hollowbone-lute','resonant-sovereign-lyre')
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
    if bone=='Socket_Instrument':
        o.parent=bpy.data.objects[bone]
        o.matrix_basis=local
        return o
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
        add('Coat_'+side+'.01','Pelvis',(s*2,3,12),5)
        add('Coat_'+side+'.02','Coat_'+side+'.01',(s*2,8,12),5)
        for names,parent,start,lengths in [
            (['Shoulder','UpperArm','Forearm','Hand'],'Chest',(4*s,0,19),[2,6,6,2]),
            (['Thigh','Shin','Foot'],'Pelvis',(3*s,0,11),[6,6,3])]:
            p=V(start)
            for part,length in zip(names,lengths):
                name=part+'_'+side
                add(name,parent,p,length)
                parent=name
                p=p+V((0,length,0))
    add('Plume.01','Head',(-7,0,33),5)
    add('Plume.02','Plume.01',(-7,5,33),6)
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
        'hair':'3d2215 6b3e26 99603d','red':'6e1824 b02939 e84d59',
        'gi':'3d1828 662943 8f3f60','edge':'282435 48445b 6c6681',
        'skin':'b56c4a eba373 ffd0a1','linen':'ac8261 e4cca6 fff1cd',
        'ink':'140d10 140d10 140d10','white':'fff4de fff4de fff4de',
        'bronze':'673521 b06433 e09955','gold':'865125 d49f3b ffe082',
        'iron':'211926 393646 615974','steel':'475064 91a0b4 cfdded',
        'silver':'788da4 d7e0ef ffffff','ice':'3378c0 76cff1 c9fcff',
        'teal':'123a45 177d83 63e5d9','ivory':'997859 e4d1af fff7de',
        'cedar':'823526 c55e32 f09e57','cyan':'92e8ff d1ffff ffffff',
        'hide':'432025 844429 b66a39','leather':'693228 b46a34 edaa64'
    }.items(): toon(name,ramp)
    h='Head'
    oval('Jaw',h,'skin',(0,-.7,-.6),(7,6.6,6.7))
    oval('Chestnut waves',h,'hair',(0,2,-.3),(8.15,6.8,8))
    oval('Brim',h,'gi',(0,0,2.6),(11.6,10.35,1.64),-7)
    oval('Velvet crown',h,'gi',(0,.9,5.5),(8.82,8.19,5.59),-8)
    oval('Ribbon',h,'red',(0,.5,4.4),(9.1,8.45,1.47),-7)
    oval('Brooch',h,'gold',(-7.6,-4.7,4.3),(1.94,1.63,2.06))
    oval('Ruby',h,'red',(-8.67,-5.53,4.4),(.94,1,1))
    loft('Quill','Plume.01',[(0,.6,.54,0),(3,1.6,1.64,.7),(5,2,2,0)],'steel')
    loft('Fan','Plume.02',[(-1,1.95,1.84,0),(2,2.12,2,.5),(6,.2,.22,-1.1)],'steel')
    for j in (1,2):
        loft('Vane','Plume.0'+str(j),[(0,.55,.5,.46),(3,.72,.65,1.95),(5,.12,.16,.6)],'silver')
    for x in (-5,-1,3):
        point('Bang',h,'hair',(x,-5.6,2.6),(x+2,-8+abs(x)*.29,-.6),2.1)
    oval('Smile',h,'red',(0,-7.1,-4.35),(1.36,.42,.58))
    oval('Vest','Chest','gi',(0,0,0),(5.95,4.25,5.7))
    oval('Cravat','Chest','linen',(0,-3,2),(3,1.5,3.5))
    oval('Trousers','Pelvis','edge',(0,0,0),(5.6,3.8,3))
    oval('Belt','Spine','hide',(0,0,-1),(5.85,4.55,1.6))
    oval('Buckle','Spine','gold',(0,-4.6,-1),(1.55,.66,1.24))
    for i in range(3):
        oval('Ruffle','Chest','linen',(0,-4.4,3-i*1.35),(3-i*.46,1.4,1.33))
    oval('Pin','Chest','gold',(0,-5.65,3.6),(1,.6,.9))
    for side,s in [('L',1),('R',-1)]:
        oval('Lock',h,'hair',(s*6.69,.4,-3.42),(2.05,3.32,5.85),-s*14)
        oval('Ear',h,'skin',(s*6.9,-1,-2),(1.45,1.25,2))
        oval('Temple',h,'hair',(s*6.5,-3.6,0),(1.35,1.5,3.85))
        oval('Eye',h,'white',(s*2.9,-6.63,-2),(1.95,.87,1.68))
        oval('Gaze',h,'ink',(s*2.55,-7.28,-1.94),(.99,.57,1.57))
        oval('Brow',h,'ink',(s*2.97,-7.16,-.48),(2.36,.67,.62),-s*19)
        oval('Lapel','Chest','gold',(s*2.3,-3.9,2.25),(.82,.6,4.1),s*29)
        oval('Sleeve','UpperArm_'+side,'gi',(0,2.8,0),(2.85,4.77,2.85))
        oval('Cuff','Forearm_'+side,'gi',(0,1.95,0),(2.46,3.56,2.46))
        oval('Binding','Forearm_'+side,'gold',(0,4.28,0),(2.45,.85,2.45))
        hand='Hand_'+side
        oval('Palm',hand,'skin',(0,0,0),(2.15,2.15,2.12))
        oval('Thumb',hand,'skin',(s*1.61,0,.7),(1.18,1.68,1.25))
        oval('Breeches','Thigh_'+side,'edge',(0,3,0),(3.28,4.7,3.28))
        oval('Boot','Shin_'+side,'hide',(0,3,0),(2.54,4,2.54))
        oval('Boot lip','Shin_'+side,'leather',(0,1.8,0),(2.8,1.1,2.8))
        oval('Toe','Foot_'+side,'hide',(0,-.94,0),(2.66,3.75,2.1))
        oval('Sole','Foot_'+side,'ink',(0,-.94,-1.37),(2.72,3.8,1))
        for j in (1,2):
            panel='Coat_'+side+'.0'+str(j)
            loft('Coattail',panel,[(-.4,3.2,1,0),(5.25,3.65,.8,0)],'gi')
            if j==2: loft('Hem',panel,[(4,3.72,.9,0),(5,3.64,.93,0)],'gold')
    mount=attach(obj('Socket_Instrument',None,'Rig'),'Hand_L',M.Identity(4))
    origin=obj('Socket_SpellOrigin',None,'Rig')
    origin.parent=mount
    origin.location=(-7,-2.08,0)

def equipment():
    # X points up the neck, -Y faces the audience. Origin at the fretting hand.
    mount='Socket_Instrument'
    for i,wid in enumerate(weapons):
        group='Weapon_'+wid
        def bead(name,mat,p,r,tilt=0):
            oval(name,mount,mat,p,r,tilt,group)
        def rod(name,mat,a,b,r):
            length=(V(b)-V(a)).length
            part=loft(name,mount,[(-.15,r,r,0),(length+.15,r,r,0)],mat,group)
            attach(part,mount,bone_frame(a,b))
        def line(name,mat,points,r,y=0):
            for (x,z),(u,v) in zip(points,points[1:]):
                rod(name,mat,(x,y,z),(u,y,v),r)
        if i in (2,5):
            harp=i==2
            mat='ice' if harp else 'gold'
            bead('Resonator',mat,(-10.7,0,0),(2.83,1.9,5.48))
            if harp:
                line('Pillar',mat,[(-11,-4),(-4,-4),(7,0),(5,2),(0,2),(-9,6),(-11,3)],1.27)
                line('Crest','silver',[(-9,6),(-4,5),(2,2),(6,3)],.74)
                for j in range(5):
                    x=-9+j*2
                    line('String','cyan',[(x,-3.65),(x,5.4-j*.78)],.39,-.65)
            else:
                for s in (-1,1):
                    line('Horn',mat,[(-11,0),(-10,s*4),(-7,s*5.4),(-2,s*4.7),(1,s*2.6),(4,s*4)],1.23)
                    bead('Jewel','red',(3.86,-.5,s*4),(1.62,1.19,1.66))
                line('Yoke','bronze',[(0,-3),(0,3)],1.27)
                for z in (-3,-1.5,0,1.5,3):
                    line('String','ivory',[(-10,z),(0,z*.78)],.32,-.67)
                bead('Garnet','red',(-11.4,-1.55,0),(1.58,1.07,2.72))
            continue
        face=('leather','cedar',None,'gold','ivory')[i]
        rim=('hide','bronze',None,'teal','iron')[i]
        accent='ivory' if i==4 else 'gold'
        r=4.48 if i==1 else 5.49
        if i==1:
            # A brass tailpiece distinguishes the compact cedar bowl from behind.
            bead('Tailpiece','bronze',(-12.48,-.36,.2),(1.72,1.42,1.76))
            bead('Endpin','gold',(-14.14,-.65,.2),(1.26,1.12,1.17))
        bead('Bowl',rim,(-8,.4,0),(r+.79,2.46,r+.39))
        bead('Soundboard',face,(-7.75,-.7,0),(r+.65,1.36,r))
        bead('Shoulder',face,(-4.1,-.42,0),(4.38,1.24,3.16))
        bead('Rosette',rim,(-6.8,-1.91,0),(2.53,.34,2.44))
        bead('Soundhole','ink',(-6.8,-2.18,0),(1.65,.24,1.61))
        line('Neck',rim,[(-3,0),(6.4,0)],1.35)
        line('Bridge',rim,[(-10,-2),(-10,2)],.6,-1.8)
        for x in (-2,1,3,5):
            line('Fret',accent,[(x,-1.28),(x,1.28)],.32,-1.24)
        for z in (-.7,.7):
            rod('String','ink' if i==4 else 'linen',(-10,-2.37,z),(6,-1.36,z*.66),.24)
        tip=3 if i==3 else .92
        line('Headstock',face,[(5,0),(8,tip)],1.6)
        for s in (-1,1):
            bead('Peg',accent,(6.8,0,tip*.6+s*1.98),(.88,.95,.92))
            if i==3:
                line('Inlay','teal',[(-11,2*s),(-8,4*s),(-5,3*s)],.69,-1.65)
            if i==4:
                for x in (-10,-8,-6):
                    line('Ribs','ivory',[(x,1.5*s),(x+1,3*s),(x,5*s)],.67,-2)
                    line('Carving','hide',[(x+.6,1.64*s),(x+1.5,3*s)],.39,-2.57)


@dataclass
class Pose:
    # Hand target relative to the strings, then neck angle, shoulder and step cues.
    strum:tuple=(-9,-3.45,1.8)
    lift:float=26
    hip:float=12
    pitch:float=5
    twist:float=0
    lean:float=0
    plume:tuple=(38,0)
    coat:tuple=(-43,-48)
    feet:tuple=(2,-2)
    reach:float=7
    shift:float=0
    yaw:float=0

guard=Pose()
actions={
    'attack':[guard,
        Pose((-9,-2,9),32,13,-9,13,-6,(14,-22),(-39,-27)),
        Pose((-8,-2.7,0),17,11,16,-8,5,(59,28),(-12,-6),(4,-3),8),
        Pose((-12,0,-3),23,11,9,-14,7,(25,32),(-32,-15),(3,-2)),
        guard],
    'battle-song':[guard,
        Pose((-9,0,-2),36,11,1,-9,5,(20,-19)),
        Pose((-9,-3,6),39,13,-8,3,-7,(54,19),(-20,-17)),
        Pose((-12,-1,10),31,14,-9,12,-6,(12,-17),(-29,-9)),
        Pose((-10,-1.8,-3),20,10,9,-8,6,(58,31),(-12,-18)),
        guard],
    'discord':[guard,
        Pose((-14,1,8),38,11,-6,-19,-9,(12,-20),(-29,-19),(4,-3)),
        Pose((-8,-3,-2),8,9,26,18,8,(55,31),(4,9),(5,-4),8,0,-9),
        Pose((-13,-1,-4),14,10,18,13,8,(23,12),(-15,-5),(4,-3)),
        guard],
    'death':[guard,
        Pose((-14,0,7),42,12,-13,7,-4,(16,-28)),
        Pose((-8,-3,0),22,8,19,6,-9,(57,24),(-28,-19)),
        Pose((-8,-3,0),8,8,9,0,-45,(21,-20),(-20,-14),shift=4),
        Pose((-8,-3,0),0,9,2,0,-72,(12,-12),(-10,-7),shift=7)]
}

def cyclic_pose(action,i):
    if action=='idle':
        t=i*pi/3
        b=sin(t)
        return Pose((-9,-3.45,1.8+2.7*sin(2*t)),26+4*b,12+.76*sin(2*t),5,4*b,4*b,
                    (38+11*b,16*sin(2*t)),(-43+6*b,-48+9*b))
    t=i*pi/4
    b=(0,-1.2,0,1.32)[i%4]
    lag=(1.32,0,-1.2,0)[i%4]
    return Pose((-9,-3.1,1+2.45*sin(2*t)),27+4*lag,13+b,11,-6*cos(t),4*sin(t),
                (36+13*lag,14*lag),(-35+10*lag,-42+12*lag),(5*cos(t),-5*cos(t)))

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
        if shift: center.z+=2.5
        if walk: center.z+=(1.32,1.2,-1.2,-1.32)[i%4]*.6
        head=T(center) @ rot('Y',max(-48,p.lean)) @ rot('Z',p.twist*.35) @ rot('X',p.pitch*.6-17)
        key('Head',head)
        pin=head @ V((-7.6,-4.7,4.3))
        for j,angle in enumerate(p.plume,1):
            shaft=T(pin) @ rot('Z',-72 if shift else 38) @ rot('X',angle)
            key('Plume.0'+str(j),shaft)
            pin=shaft @ V((0,5,0))
        grip=chest.translation+V((5,-p.reach,2))
        instrument=T(grip) @ rot('Z',p.yaw) @ rot('Y',-p.lift)
        if shift:
            instrument=T((2,-10,13) if i==3 else (5,-8,11)) @ rot('Y',-p.lift) @ rot('X',-56)
        for side,s in [('L',1),('R',-1)]:
            a=chest @ V((6*s,0,2))
            key('Shoulder_'+side,bone_frame(chest @ V((4*s,0,2)),a))
            end=instrument.translation if s>0 else instrument @ V(p.strum)
            if shift and s<0: end=V((-9,-6,11))
            if (end-a).length>12:
                raise ValueError((action,i,side,(end-a).length))
            elbow=joint(a,end,(s*.86,1,-.64 if not shift else .1),6)
            key('UpperArm_'+side,bone_frame(a,elbow))
            key('Forearm_'+side,bone_frame(elbow,end))
            key('Hand_'+side,instrument if s>0 else T(end))
            a=hip @ V((s*3,0,0))
            step=(i+(4 if s<0 else 0))%8
            travel=p.feet[0 if s>0 else 1]
            rise=(0,0,0,.5,1.6,4,4.5,2)[step] if walk else 0
            roll=(-8,0,0,4,12,32,14,-6)[step] if walk else 0
            foot=V((s*(3 if walk else 4.5),-travel,5.35+rise+.35*abs(travel)))
            if action=='battle-song' and i in (2,3) and s<0:
                foot.z+=4
                roll=32
            if falling and i>=3:
                foot=V((s*4+shift*1.35,3 if s>0 else -4,6+shift*.48))
            knee=joint(a,foot,(s*.55,-1,.3 if falling and i else 0),6)
            key('Thigh_'+side,bone_frame(a,knee))
            key('Shin_'+side,bone_frame(knee,foot))
            key('Foot_'+side,T(foot) @ rot('Z',s*12) @ rot('X',roll))
            seam=hip @ V((s*2.5,2.8,3.35))
            for j,angle in enumerate(p.coat,1):
                m=T(seam) @ rot('Z',-s*(36 if shift else 16)) @ rot('X',angle+s*4)
                key('Coat_'+side+'.0'+str(j),m)
                seam=m @ V((0,5,0))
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
    rig=obj('Bard',bpy.data.armatures.new('Bard'),'Rig')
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
        cam.data.ortho_scale=48
        cam.matrix_world=T((0,0,21/cos(pi/6))) @ rot('Z',angle) @ rot('X',60) @ T((0,0,150))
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
    r.resolution_x=r.resolution_y=48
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
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/'bard-rig.blend'))

def project(cam,point):
    p=world_to_camera_view(scene,cam,point)
    return round(48*p.x,2),round(48*(1-p.y),2),p.z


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
                for edge,space in [('x',24-spread.max()),('top',45-(z+.5*spread).max()),('base',3+(z-.5*spread).min())]:
                    if edge not in worst or space<worst[edge][0]: worst[edge]=(space,o.name)
            if min(v for v,o in worst.values())<1.65: print(name,i+1,' '.join(f'{k} {v:.2f} {o}' for k,(v,o) in worst.items() if v<1.65))



def placement(cam,d):
    grip=bpy.data.objects['Socket_Instrument'].matrix_world.translation
    origin=bpy.data.objects['Socket_SpellOrigin'].matrix_world.translation
    x,y,_=project(cam,grip)
    u,v,z=project(cam,origin)
    angle=degrees(atan2(x-u,v-y))
    return dict(x=x,y=y,angleDegrees=round(angle,2),flipX=x>u,visible=True,
                behindBody=z>project(cam,rig.pose.bones['Chest'].head)[2],
                spellOrigin=dict(x=u,y=v))

def render(layer,path):
    overlay=layer in weapons
    for wid in weapons:
        col=bpy.data.collections['Weapon_'+wid]
        col.hide_render=col.hide_viewport=wid!=('default' if layer=='preview' else layer)
    body_layer=bpy.context.view_layer.layer_collection.children[body]
    body_layer.holdout=overlay
    try:
        scene.render.filepath=str(path)
        bpy.ops.render.render(write_still=True)
    finally:
        body_layer.holdout=False

def export(tmp):
    cache={}
    for action,clip in clips.items():
        rig.animation_data.action=bpy.data.actions[action]
        dest=tmp/action
        dest.mkdir(exist_ok=True)
        data=dict(frameSize=dict(width=48,height=48),rowOrder=directions,
                  groundAnchor=dict(x=24,y=45),frames={},**clip)
        for d in directions:
            cam=scene.camera=bpy.data.objects[d]
            bpy.data.objects['Key'].parent=cam
            data['frames'][d]=[]
            for i in range(clip['framesPerDirection']):
                scene.frame_set(i+1)
                assert project(cam,V((0,0,0)))[:2]==(24,45)
                data['frames'][d].append(placement(cam,d))
                pose=tuple(tuple(x for row in b.matrix for x in row) for b in rig.pose.bones)
                for layer in ('preview','body',*weapons):
                    key=(d,layer,pose)
                    path=dest/f'{layer}-{d}-{i}.png'
                    if key in cache:
                        path.write_bytes(cache[key])
                    else:
                        render(layer,path)
                        cache[key]=path.read_bytes()
        (dest/'poses.json').write_text(json.dumps(data,indent=2))
    subprocess.run([sys.argv[sys.argv.index('--')+1],str(folder/'pack.py'),str(tmp),
                    *clips,'--weapons',*list(weapons)[1:]],check=True)

if bpy.data.filepath:
    scene=bpy.context.scene
    rig=bpy.data.objects['Bard']
else:
    setup()
if '--check' in sys.argv:
    check()
elif '--raw' in sys.argv:
    export(Path(sys.argv[sys.argv.index('--raw')+1]))
else:
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        export(Path(tmp))
