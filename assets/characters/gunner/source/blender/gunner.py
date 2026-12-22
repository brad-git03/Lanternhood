"""Blender 4.5: blender -b --factory-startup -P gunner.py -- python
Re-export edits: blender -b gunner-rig.blend -P gunner.py -- python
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
    'idle':clip([170,140,175,140,170,140],'loop'),
    'walk':clip([72]*8,'loop'),
    'attack':clip([70,90,120,48,88,96,100],release=3),
    'buckshot':clip([85,105,110,52,105,105,100],release=3),
    'armor-piercing':clip([90,125,170,50,115,107,108],release=3),
    'quick-reload':clip([75,80,85,68,90,100]),
    'death':clip([78,98,105,110,115,126,0],'hold-last')
}
weapons=('default','brassfire-carbine','cryo-lock-rifle','sovereign-siege-musket',
         'twin-barrel-steppe-repeater')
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
    add('Breech','Hand_R',(-5,19,21),3)
    add('Cartridge','Chest',(2,-4,17),2)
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
        'hair':'8a7865 bfa991 ebd9c3','red':'6e1824 b02939 e84d59',
        'gi':'1b1d26 303442 4f5569','edge':'282435 48445b 6c6681',
        'skin':'b56c4a eba373 ffd0a1','linen':'ac8261 e4cca6 fff1cd',
        'ink':'140d10 140d10 140d10','white':'fff4de fff4de fff4de',
        'bronze':'673521 b06433 e09955','gold':'a45b29 edaa4e ffe19b',
        'iron':'211926 393646 615974','steel':'475064 91a0b4 cfdded',
        'silver':'8493ae d7e0ef ffffff','ice':'2784b4 57d6fc d5ffff','ember':'e05019 ff8b25 ffe46c',
        'hide':'432025 844429 b66a39','leather':'693228 b46a34 edaa64'
    }.items(): toon(name,ramp)
    h='Head'
    oval('Jaw',h,'skin',(0,-.7,-.6),(7,6.6,6.7))
    oval('Ash hair',h,'hair',(0,1.53,.96),(8.21,7.59,7.36))
    for x in (-5,-1,3):
        point('Fringe',h,'hair',(x,-5.6,3.3),(x+2,-8.46+abs(x)*.3,-.51),2.23)
    oval('Felt crown',h,'gi',(0,.6,5.7),(8.1,7.64,5.12))
    oval('Hatband',h,'hide',(0,.6,4.6),(8.58,8.11,2.3))
    # A raised triangular brim with a narrow rolled gilt edge.
    def brim(name,mat,levels):
        verts,faces=[],[]
        for radius,z in levels:
            for k in range(48):
                a=k*pi/24
                lobe=cos(3*(a+pi/2))
                r=radius*(1+.18*lobe)
                verts.append((r*cos(a),r*sin(a),z-1.32*lobe+.08*r*cos(a)))
                j=len(verts)-1
                n=j+1 if k<47 else j-47
                if j>=48: faces.append((j-48,n-48,n,j))
        mesh(name,verts,faces,mat,h)
    brim('Tricorn','gi',[(6,2.5),(10.6,2.5),(10,6),(9.22,6),(8.6,3.5),(6,2.5)])
    brim('Braid','gold',[(10.17,5.24),(10.12,6.04),(9.23,6.12)])
    oval('Cockade',h,'bronze',(-7,-5.5,6.2),(1.83,1.42,2.09))
    oval('Chain',h,'gold',(-8,-5.99,3.5),(.48,.5,2.7))
    oval('Charm',h,'gold',(-8,-6.05,1.05),(1.2,1,1.42))
    oval('Vest','Chest','gi',(0,0,0),(5.95,4.25,5.7))
    oval('Neckerchief','Chest','red',(0,-3,2),(3,1.5,3.5))
    oval('Trousers','Pelvis','gi',(0,0,0),(5.6,3.8,3))
    oval('Belt','Spine','hide',(0,0,-1),(5.85,4.55,1.6))
    oval('Buckle','Spine','gold',(0,-4.6,-1),(1.55,.66,1.24))
    oval('Cross belt','Chest','hide',(0,-4.52,0),(1.22,.64,7.3),-45)
    oval('Back belt','Chest','hide',(0,4,0),(1.2,.61,7.3),-45)
    for z in (-2,2):
        oval('Button','Chest','gold',(.4,-4.78,z),(.7,.57,.7))
    for x in (-3,-1,1,3):
        if x!=1:
            oval('Cartridge loop','Chest','bronze',(x,-5.18,-x),(.59,.71,1.47),40)
    oval('Round','Cartridge','gold',(0,0,0),(.73,.73,1.93))
    for side,s in [('L',1),('R',-1)]:
        point('Side lock',h,'hair',(s*5.98,.8,.6),(s*9,3,-6.45),3.21)
        oval('Ear',h,'skin',(s*6.9,-1,-2),(1.45,1.25,2))
        oval('Temple',h,'hair',(s*6.5,-3.6,0),(1.35,1.5,3.85))
        oval('Eye',h,'white',(s*2.9,-6.63,-2),(1.95,.87,1.68))
        oval('Gaze',h,'ink',(s*2.55,-7.28,-1.94),(.99,.57,1.57))
        oval('Brow',h,'ink',(s*2.97,-7.16,-.48),(2.36,.67,.62),-s*19)
        oval('Lapel','Chest','edge',(s*2.3,-3.9,2.25),(.82,.6,4.1),s*29)
        oval('Sleeve','UpperArm_'+side,'gi',(0,2.8,0),(2.85,4.77,2.85))
        oval('Cuff','Forearm_'+side,'edge',(0,1.95,0),(2.46,3.56,2.46))
        oval('Binding','Forearm_'+side,'bronze',(0,4.28,0),(2.45,.85,2.45))
        hand='Hand_'+side
        oval('Glove',hand,'ink',(0,0,0),(2.22,2.23,2.21))
        oval('Thumb',hand,'leather',(s*1.96,0,.7),(1.18,1.68,1.25))
        oval('Breeches','Thigh_'+side,'gi',(0,3,0),(3.28,4.7,3.28))
        oval('Boot','Shin_'+side,'hide',(0,3,0),(2.54,4,2.54))
        oval('Boot lip','Shin_'+side,'leather',(0,1.8,0),(2.8,1.1,2.8))
        oval('Toe','Foot_'+side,'hide',(0,-.94,0),(2.66,3.75,2.1))
        oval('Sole','Foot_'+side,'ink',(0,-.94,-1.37),(2.72,3.8,1))
        for j in (1,2):
            panel='Coat_'+side+'.0'+str(j)
            loft('Coattail',panel,[(-.4,3.2,1,0),(5.25,3.65,.8,0)],'gi')
            if j==2: loft('Hem',panel,[(4,3.72,.9,0),(5,3.64,.93,0)],'bronze')
    for name,bone,p in [('Trigger','Hand_R',(0,0,0)),('Support','Hand_L',(0,0,0)),
                        ('Lock','Hand_R',(0,3,3)),('Muzzle','Hand_R',(0,21,3))]:
        attach(obj('Socket_'+name,None,'Rig'),bone,T(p))

def equipment():
    hand='Hand_R'
    for i,wid in enumerate(weapons):
        group='Weapon_'+wid
        def plate(name,mat,w,outline):
            # Extrude the stock profile along X.
            n=len(outline)
            v=[(x,y,z) for x in (-w,w) for y,z in outline]
            faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]
            for k in range(n):
                j=(k+1)%n
                faces.append((k,j,j+n,k+n))
            o=mesh(name,v,faces,mat,hand,group=group)
            o.data.update()
            if sum(p.center.dot(p.normal)*p.area for p in o.data.polygons)<0:
                o.data.flip_normals()
        def block(mat,y,z,w,h,r):
            plate('Forging',mat,r,[(y-w,z-h),(y+w,z-h),(y+w,z+h),(y-w,z+h)])
        def tube(name,mat,y0,y1,r,z=3):
            loft(name,hand,[(y0,r,r,z),(y1,r,r,z)],mat,group)
        metal=('iron','bronze','steel','iron','iron')[i]
        trim=('bronze','gold','silver','gold','bronze')[i]
        stock=('hide','leather','iron','gi','leather')[i]
        plate('Stock',stock,1.49,[(-10,-1.6),(-5,-.34),(-1,1.43),(12,1.14),
                                   (12,2.75),(0,3.52),(-5,2.64),(-10,2.48)])
        block(trim,-9.62,.47,.66,2.26,1.62)
        block(stock,6,1.54,5.35,.93,1.69)
        block(trim,2.68,2.45,2.51,1.56,1.87)
        block('iron',.47,.39,.49,1.46,1.15)
        block('ink',1.7,-.57,1.25,.36,.79)
        if i==4:
            for z in (2.24,4.66):
                tube('Twin barrel',metal,4,21,1.07,z)
                tube('Band',trim,18,19.64,1.39,z)
            block(trim,12,3.38,.73,2.43,1.24)
        else:
            r=(1.14,1.78,1.29,1.61)[i]
            tube('Barrel',metal,3.5,21,r)
            tube('Muzzle ring',trim,18 if i==3 else 19,20.92,r+.41)
            tube('Band',trim,11.5,12.8,r+.28)
            if i==3:
                tube('Siege sleeve','ink',13,18,1.98)
                for y in (6,9,15): tube('Filigree','gold',y,y+.75,2.14)
                oval('Royal seal',hand,'ice',(0,3,2.5),(2.57,1.38,1.41),group=group)
            if i==1:
                for y in (6,8.5,11): tube('Ember','ember',y,y+1.41,2.02)
                tube('Flared bell','bronze',16,19,2.22)
            if i==2:
                tube('Frost cell','ice',4.5,11,2.06)
                for y in (5,8,11):
                    point('Crystal',hand,'ice',(0,y,3),(0,y-1,6.85),1.6,group)
        oval('Bolt','Breech',metal,(0,0,.77),(1.62,2.17,.94),group=group)
        oval('Hammer','Breech',trim,(1.25,-1,1.51),(.87,.85,1.31),group=group)


@dataclass
class Pose:
    # Trigger XYZ, yaw relative to forward and barrel elevation in degrees.
    trigger:tuple=(-5,-5,17)
    yaw:float=23
    lift:float=-13
    hip:float=12
    pitch:float=7
    twist:float=-28
    coat:tuple=(-48,-52)
    feet:tuple=(2,-2)
    lean:float=0
    shift:float=0
    roll:float=0

guard=Pose()
raise_gun=Pose((-4,-5,18),14,-5,12,11,-35)
aim=Pose((-3,-5,19),6,0,11,14,-42,(-38,-41),(4,-3))
kick=Pose((-4,-3,20),5,12,11,-4,-38,(-15,-7),(4,-3))
lower=Pose((-5,-4,16),17,-8,11,8,-32)
actions={
    'attack':[guard,raise_gun,aim,kick,
        Pose((-4,-4,19),7,5,11,5,-40,(-28,-11),(4,-3)),raise_gun,guard],
    'buckshot':[guard,
        Pose((-6,-4,14),23,-8,10,12,-31,feet=(4,-4)),
        Pose((-6,-4,13),14,0,9,18,-35,(-29,-38),(5,-5)),
        Pose((-7,-1,16),14,19,10,-13,-32,(1,14),(5,-5)),
        Pose((-6,-2,15),13,11,9,-5,-30,(-12,10),(5,-5)),
        lower,guard],
    'armor-piercing':[guard,
        Pose((-4,-5,16),12,-3,9,15,-37,feet=(4,-4)),
        Pose((-3,-6,14),5,0,7,19,-46,(-24,-27),(6,-5)),
        Pose((-4,-3,15),5,9,7,-2,-39,(2,13),(6,-5)),
        Pose((-4,-4,14),5,3,7,9,-42,(-14,0),(6,-5)),
        Pose((-4,-5,16),11,-5,9,12,-35,feet=(4,-4)),guard],
    'quick-reload':[guard,
        Pose((-4,-7,16),53,44,11,9,-9),
        Pose((-4,-8,15),60,52,11,11,-5),
        Pose((-3,-7,16),56,46,12,7,-8),
        Pose((-4,-6,18),42,15,12,4,-14,(-27,-16)),guard],
    'death':[guard,
        Pose((-6,-3,18),28,9,12,-11,-17),
        Pose((-4,-4,15),41,-27,10,11,-21),
        Pose((-5,-5,14),54,-28,8,16,-17,(-35,-31),lean=-9),
        Pose((-9,-7,11),75,-18,7,13,0,(-16,-14),lean=-35,shift=2,roll=38),
        Pose((-10,-8,8),88,-4,6,6,0,(-10,-6),lean=-62,shift=5,roll=74),
        Pose((-8,-7,8.4),91,0,6,2,0,(-6,-4),lean=-79,shift=7,roll=90)]
}

def cyclic_pose(action,i):
    if action=='idle':
        t=i*pi/3
        b=sin(t)
        return Pose((-5,-5,17+.75*b),23+2*b,-13+2*b,12+.88*b,7-2*b,-28+4*b,
                    (-48+8*b,-52+10*b))
    t=i*pi/4
    b=(0,-1.25,0,1.4)[i%4]
    lag=(1.4,0,-1.25,0)[i%4]
    return Pose((-6,-5,17+.61*b+.35*lag),20+4*cos(t),-14+2*lag,13+b,19,
                -30+7*cos(t),(-17+9*lag,-12+12*lag),(5.75*cos(t),-5.75*cos(t)))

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
        if walk: center.z+=(1.4,1.25,-1.25,-1.4)[i%4]*.58
        if shift: center.z+=3
        head=T(center) @ rot('Y',max(-56,p.lean)) @ rot('Z',p.twist*.28) @ rot('X',p.pitch*.6-15)
        key('Head',head)
        gun=T(p.trigger) @ rot('Z',180+p.yaw) @ rot('X',p.lift) @ rot('Y',p.roll)
        reload_step=i if action=='quick-reload' else 0
        support=gun @ V((0,9,0))
        if reload_step==1: support=gun @ V((-1,3,3))
        if reload_step==2: support=chest @ V((2,-6,-1))
        if reload_step==3: support=gun @ V((-1,3,4))
        if reload_step==4: support=gun @ V((-1,1.5,3))
        if shift: support=V((3,-6,9))
        for side,s in [('L',1),('R',-1)]:
            a=chest @ V((5.2,-1.6,2) if s>0 and not shift else (6*s,0,2))
            key('Shoulder_'+side,bone_frame(chest @ V((4*s,0,2)),a))
            end=V(p.trigger) if s<0 else support
            assert (end-a).length<=12,(action,i,side,(end-a).length)
            elbow=joint(a,end,(s*.86,1,-.65 if not shift else .12),6)
            key('UpperArm_'+side,bone_frame(a,elbow))
            key('Forearm_'+side,bone_frame(elbow,end))
            key('Hand_'+side,gun if s<0 else T(end))
            a=hip @ V((s*3,0,0))
            step=(i+(4 if s<0 else 0))%8
            travel=p.feet[0 if s>0 else 1]
            rise=(0,0,0,.5,1.6,4,4.5,2)[step] if walk else 0
            roll=(-8,0,0,4,12,32,14,-6)[step] if walk else 0
            foot=V((s*(3 if walk else 4.5),-travel,3.92+rise+.18*abs(travel)))
            kneel=action=='armor-piercing' and 2<=i<=4 and s<0
            if kneel: foot=V((-4,6,5))
            if shift: foot=V((s*4+shift*1.35,3 if s>0 else -4,4.5+shift*.44))
            if (foot-a).length>11.99: foot=a+(foot-a).normalized()*11.99
            knee=joint(a,foot,(0,-.4,-1) if kneel else (s*.55,-1,0),6)
            key('Thigh_'+side,bone_frame(a,knee))
            key('Shin_'+side,bone_frame(knee,foot))
            key('Foot_'+side,T(foot) @ rot('Z',s*12) @ rot('X',37 if kneel else roll))
            seam=hip @ V((s*2.5,2.8,2))
            for j,angle in enumerate(p.coat,1):
                m=T(seam) @ rot('Z',-s*(36 if shift else 16)) @ rot('X',angle+s*4)
                key('Coat_'+side+'.0'+str(j),m)
                seam=m @ V((0,5,0))
        opening=(0,1,1,.72,.28,0)[reload_step]
        key('Breech',gun @ T((0,3-2*opening,3)) @ rot('X',-35*opening))
        round_pose=chest @ T((1,-5.16,-1)) @ rot('Y',40)
        if reload_step in (2,3): round_pose=T(support+V((0,-1.6,1))) @ rot('Y',60)
        if reload_step==4: round_pose=gun @ T((0,3,3))
        key('Cartridge',round_pose)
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
    rig=obj('Gunner',bpy.data.armatures.new('Gunner'),'Rig')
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
        cam.data.ortho_scale=64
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
    r.resolution_x,r.resolution_y=64,56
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
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/'gunner-rig.blend'))

def project(cam,point):
    p=world_to_camera_view(scene,cam,point)
    return round(64*p.x,2),round(56*(1-p.y),2),p.z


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
                for edge,space in [('x',32-spread.max()),('top',49-(z+.5*spread).max()),('base',7+(z-.5*spread).min())]:
                    if edge not in worst or space<worst[edge][0]: worst[edge]=(space,o.name)
            if min(v for v,o in worst.values())<1.65: print(name,i+1,' '.join(f'{k} {v:.2f} {o}' for k,(v,o) in worst.items() if v<1.65))




def grips(cam):
    result={}
    for key in ('trigger','support','lock','muzzle'):
        socket=bpy.data.objects['Socket_'+key.title()]
        x,y,_=project(cam,socket.matrix_world.translation)
        result[key]=dict(x=x,y=y)
    result['triggerHandVisible']=True
    return result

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
        scene.render.resolution_x,scene.render.resolution_y=64,56
        rows={d:[] for d in directions}
        views=[]
        for i in range(n):
            scene.frame_set(i+1)
            pose={o:np.array(o.matrix_world) for parts,_ in batches for o in parts}
            for row,d in enumerate(directions):
                cam=bpy.data.objects[d]
                assert project(cam,V((0,0,0)))[:2]==(32,49)
                rows[d].append(grips(cam))
                view=T(((i-(n-1)/2)*64,(1.5-row)*56,150)) @ cam.matrix_world.inverted()
                views.append((np.array(view),pose))
        for _,update in batches: update(views)
        scene.render.resolution_x,scene.render.resolution_y=n*64,224
        stage.data.ortho_scale=n*64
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
        data=dict(frameSize=dict(width=64,height=56),groundAnchor=dict(x=32,y=49),
                  rowOrder=directions,grips=rows,**clip)
        (dest/'poses.json').write_text(json.dumps(data,indent=2))
        print('Rendered',name,flush=True)
    subprocess.run([sys.argv[sys.argv.index('--')+1],str(folder/'pack.py'),str(tmp),
                    *clips,'--weapons',*weapons[1:]],check=True)

if bpy.data.filepath:
    scene=bpy.context.scene
    rig=bpy.data.objects['Gunner']
else:
    setup()
if '--check' in sys.argv:
    check()
elif '--raw' in sys.argv:
    export(Path(sys.argv[sys.argv.index('--raw')+1]))
else:
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        export(Path(tmp))
