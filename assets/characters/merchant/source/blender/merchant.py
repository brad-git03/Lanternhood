"""Blender 4.5: blender -b --factory-startup -P merchant.py -- python
Re-export edits: blender -b merchant-rig.blend -P merchant.py -- python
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
    'idle':clip([180,150,170,150,170,150],'loop'),
    'walk':clip([75]*8,'loop'),
    'attack':clip([90,95,100,95,95,100,100],impact=2),
    'coin-burst':clip([95,100,105,95,95,100,100],impact=2),
    'appraise-weakness':clip([90,95,110,110,100,95,95]),
    'death':clip([95,100,100,105,105,110,0],'hold-last')
}
weapons=('default','brass-bound-hammer','bullion-war-greataxe','caravan-halberd-axe',
         'gilded-ledger-cleaver','ironwood-woodsman-axe')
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
    add('Satchel','Pelvis',(5,3,13),3)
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
    add('Finger','Hand_L',(6,14,19),3)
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
        'hair':'3b2217 663d28 996241','red':'6e1824 b02939 e84d59',
        'gi':'1c1e26 323642 505669','edge':'282435 48445b 6c6681',
        'skin':'b56c4a eba373 ffd0a1','linen':'ac8261 e4cca6 fff1cd',
        'ink':'140d10 140d10 140d10','white':'fff4de fff4de fff4de',
        'bronze':'673521 b06433 e09955','gold':'a45b29 edaa4e ffe19b',
        'iron':'211926 393646 615974','steel':'475064 91a0b4 cfdded',
        'silver':'8493ae d7e0ef ffffff',
        'hide':'432025 844429 b66a39','leather':'693228 b46a34 edaa64'
    }.items(): toon(name,ramp)
    h='Head'
    oval('Jaw',h,'skin',(0,-.7,-.6),(7,6.6,6.7))
    oval('Crown',h,'hair',(0,1,2.6),(8.4,7.9,6.8))
    oval('Swept fringe',h,'hair',(0,-1,4.4),(8.6,7.6,3.5))
    for j in range(11):
        a=j*2*pi/11
        point('Spike',h,'hair',(5*cos(a),4*sin(a),5),
              (10.8*cos(a)+1,9*sin(a)+1,6+2*sin(4*a)),2.95)
    for x in (-5,0,5):
        point('Tuft',h,'hair',(x*.65,0,6),(x+2,2,12.4-abs(x)*.32),3.28)
        point('Bang',h,'hair',(x,-6+abs(x)*.2,5),(x+2,-8.7+abs(x)*.25,-.6),2.1)
    oval('Vest','Chest','gi',(0,0,0),(5.95,4.25,5.7))
    oval('Cravat','Chest','linen',(0,-3,2),(3,1.5,3.5))
    oval('Trousers','Pelvis','gi',(0,0,0),(5.6,3.8,3))
    oval('Belt','Spine','hide',(0,0,-1),(5.85,4.55,1.6))
    oval('Buckle','Spine','gold',(0,-4.6,-1),(1.55,.66,1.24))
    oval('Cross belt','Chest','hide',(0,-4.52,0),(1.22,.64,7.3),-45)
    oval('Back belt','Chest','hide',(0,4,0),(1.2,.61,7.3),-45)
    for z in (-2,2):
        oval('Button','Chest','gold',(.4,-4.78,z),(.7,.57,.7))
    oval('Coin purse','Satchel','hide',(0,0,0),(4.18,3.36,3.78))
    oval('Leather flap','Satchel','leather',(.5,.48,1.29),(4,3.46,2.45))
    oval('Clasp','Satchel','gold',(2.95,2.5,.25),(1.16,1.11,1.22))
    for side,s in [('L',1),('R',-1)]:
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
        oval('Glove',hand,'hide',(0,0,0),(2.58,2.52,2.55))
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
    oval('Index','Finger','leather',(0,1.6,0),(.94,2.55,.91))
    for name,y,z in [('Socket_LeadGrip',0,0),('Socket_LowerGrip',-6,0),('Tip_Strike',15,-6)]:
        attach(obj(name,None,'Rig'),'Hand_R',T((0,y,z)))

def equipment():
    hand='Hand_R'
    for i,wid in enumerate(weapons):
        group='Weapon_'+wid
        def plate(name,mat,w,outline):
            # Extrude the blade profile along X.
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
        def ring(y,r,l,mat):
            loft('Ferrule',hand,[(y-l,r,r,0),(y+l,r,r,0)],mat,group)
        ring(4,1.14,14,'hide' if i==5 else 'leather')
        ring(-3,1.28,5.85,'red' if i==4 else 'hide')
        for y in (-9,3,10): ring(y,1.57,.84,'steel' if i in (3,5) else 'gold')
        if i<2:
            block('bronze' if i else 'iron',15,0,4,5.8,3.4)
            for s in (-1,1):
                block('gold' if i else 'bronze',15,s*3.75,4.48,1.02,3.86)
                block('iron' if i else 'steel',15,s*5.45,4.08,.66,3.45)
            block('gold',15,0,1.22,2.9,3.66)
        else:
            block('iron',15,0,2.15,2.5,2.34)
            if i==4:
                plate('Ledger','bronze',1.85,[(9,2),(20,2),(21,-7),(12,-6),(9,-3)])
                plate('Gilt bevel','gold',2,[(9,-2),(12,-4),(21,-5),(21,-7),(11,-6)])
                block('iron',14.6,2,5.7,.94,2.06)
            else:
                for s in ([-1,1] if i==2 else [-1]):
                    plate('Bit','bronze' if i==2 else 'iron',1.85,
                          [(13,0),(17,0),(20,s*5),(16,s*6.5),(10,s*6)])
                    plate('Edge','gold' if i==2 else 'steel',1.94,
                          [(11,4*s),(16,4.8*s),(19,3*s),(20,5*s),(16,7*s),(10,6*s)])
            if i==3:
                point('Pike',hand,'silver',(0,16,0),(0,24,0),2.6,group)
                point('Hook',hand,'steel',(0,14,1),(0,12,6),2,group)
                point('Tassel',hand,'red',(0,11,0),(0,6,5),2,group)
            if i==5: block('steel',15,2,1.9,1.32,1.91)
            oval('Pin',hand,'gold' if i!=5 else 'steel',(0,15,0),(3,1.65,1.65),group=group)


@dataclass
class Pose:
    # Right hand position, haft yaw and elevation. None locks the free hand to the haft.
    right:tuple=(-9,-7,18)
    yaw:float=8
    lift:float=34
    left:tuple=(8,-3,14)
    hip:float=12
    pitch:float=5
    twist:float=0
    coat:tuple=(-52,-63)
    feet:tuple=(2,-2)
    lean:float=0
    shift:float=0
    bounce:float=0
    roll:float=0

guard=Pose()
recover=Pose((-8,-8,21),51,64,(7,-6,16),12,7,10,(-47,-26))
actions={
    'attack':[guard,
        Pose((-1.5,-8.7,29),180,108,None,12,0,0,(-26,-39),roll=16),
        Pose((-1,-14,12),180,3,None,9,34,9,(-2,18),(5,-4),bounce=3),
        Pose((-1,-13,11),180,5,None,8,37,8,(-21,-2),(5,-4),bounce=1),
        Pose((-4,-11,17),169,29,None,10,20,12,(-57,-26),(4,-3)),
        recover,guard],
    'coin-burst':[guard,
        Pose((-1,-8.6,32),169,116,None,15,1,4,(-10,-22),(2.8,-4),bounce=3,roll=24),
        Pose((0,-15,11),180,6,None,8,46,10,(12,25),(6,-5),bounce=5),
        Pose((0,-14,10),180,8,None,7,49,8,(-4,16),(6,-5),bounce=2),
        Pose((-3,-13,13),176,13,None,9,33,11,(-46,-15),(4,-4),bounce=-1),
        recover,guard],
    'appraise-weakness':[guard,
        Pose((-9,-8,18),10,36,(9,-7,17),11,12,-10,feet=(4,-2)),
        Pose((-9,-9,18),11,40,(6,-14,21),12,15,-22,feet=(5,-2)),
        Pose((-9,-9,18),13,38,(5,-16,21),12,16,-26,feet=(5,-2)),
        Pose((-9,-8,17),9,38,(6,-15,20),11,15,-24,feet=(5,-2)),
        Pose((-9,-7,17),9,33,(9,-7,16),11,10,-9),guard],
    'death':[guard,
        Pose((-10,-4,20),22,18,(11,1,21),12,-18,5),
        Pose((-11,-3,14),36,-4,(10,-3,15),10,11,2),
        Pose((-10,-6,10),14,1,(7,-7,12),8,20,0,lean=-14),
        Pose((-9,-9,9),-23,2,(6,-7,10),6,14,0,(-28,-16),lean=-36,shift=2,roll=55),
        Pose((-7,-10,8),-68,0,(1,5,8),6,7,0,(-14,-8),lean=-64,shift=5,roll=83),
        Pose((-6,-10,7),-92,0,(0,8,7),6,3,0,(-12,-4),lean=-79,shift=7,roll=90)]
}

def cyclic_pose(action,i):
    if action=='idle':
        t=i*pi/3
        b=sin(t)
        return Pose((-9,-7,18+.8*b),8+2*b,34+2*b,(8,-3,14+.5*b),
                    12+.8*b,5-2*b,2*b,(-52+5*b,-63+7*b),bounce=.5*b)
    t=i*pi/4
    swing=cos(t)
    b=(0,-1.3,0,1.35)[i%4]
    lag=(1.35,0,-1.3,0)[i%4]
    return Pose((-9,-8,19+.6*b+.4*lag),9+3*swing,35+2*lag,
                (9,-2+7*swing,14+abs(swing)+b),13+b,10,-9*swing,
                (-38+7*lag,-48+9*sin(t)),(5*swing,-5*swing),bounce=lag-b)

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
        hoist=action in ('attack','coin-burst') and i==1
        if hoist: center.y+=3
        if walk: center.z+=(1.25,1.3,-1.3,-1.25)[i%4]*.65
        head=T(center) @ rot('Y',p.lean) @ rot('Z',p.twist*.35) @ rot('X',p.pitch if falling and i else p.pitch*.7-14)
        key('Head',head)
        key('Satchel',hip @ T((5.5,3,1+p.bounce)) @ rot('Y',12*p.bounce))
        grip=T(p.right) @ rot('Z',p.yaw) @ rot('X',p.lift) @ rot('Y',p.roll)
        for side,s in [('L',1),('R',-1)]:
            a=chest @ V((4*s,-sqrt(2),2+sqrt(2)) if hoist else (6*s,0,2))
            key('Shoulder_'+side,bone_frame(chest @ V((4*s,0,2)),a))
            end=V(p.right) if s<0 else V(p.left) if p.left else grip @ V((0,-6,0))
            if (end-a).length>12:
                raise ValueError((action,i,side,(end-a).length))
            elbow=joint(a,end,(s*.86,1,-.67 if not falling or i<3 else .1),6)
            key('UpperArm_'+side,bone_frame(a,elbow))
            key('Forearm_'+side,bone_frame(elbow,end))
            hand=T(end) @ (grip.to_3x3().to_4x4() if s<0 else M.Identity(4))
            key('Hand_'+side,hand)
            if s>0:
                point_out=action=='appraise-weakness' and 2<=i<=4
                key('Finger',hand @ T((0,-1,1)) @ rot('Z',180 if point_out else 0)
                    @ rot('X',4 if point_out else -32))
            a=hip @ V((s*3,0,0))
            step=(i+(4 if s<0 else 0))%8
            travel=p.feet[0 if s>0 else 1]
            rise=(0,0,0,.5,1.6,4,4.5,2)[step] if walk else 0
            roll=(-8,0,0,4,12,32,14,-6)[step] if walk else 0
            foot=V((s*(3 if walk else 4.5),-travel,3.45+rise))
            if action=='coin-burst' and i==1 and s<0:
                foot.z+=4
                roll=32
            if falling and i>=3:
                foot=V((s*4+shift*1.35,3 if s>0 else -4,4+shift*.32))
            knee=joint(a,foot,(s*.55,-1,.3 if falling and i else 0),6)
            key('Thigh_'+side,bone_frame(a,knee))
            key('Shin_'+side,bone_frame(knee,foot))
            key('Foot_'+side,T(foot) @ rot('Z',s*12) @ rot('X',roll))
            seam=hip @ V((s*2.5,2.8,1))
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
    rig=obj('Merchant',bpy.data.armatures.new('Merchant'),'Rig')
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
        cam.matrix_world=T((0,0,22/cos(pi/6))) @ rot('Z',angle) @ rot('X',60) @ T((0,0,150))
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
    r.resolution_x=r.resolution_y=64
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
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/'merchant-rig.blend'))

def project(cam,point):
    p=world_to_camera_view(scene,cam,point)
    return round(64*p.x,2),round(64*(1-p.y),2),p.z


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
                for edge,space in [('x',32-spread.max()),('top',54-(z+.5*spread).max()),('base',10+(z-.5*spread).min())]:
                    if edge not in worst or space<worst[edge][0]: worst[edge]=(space,o.name)
            if min(v for v,o in worst.values())<1.65: print(name,i+1,' '.join(f'{k} {v:.2f} {o}' for k,(v,o) in worst.items() if v<1.65))



def grips(cam,d):
    def socket(name):
        x,y,z=project(cam,bpy.data.objects[name].matrix_world.translation)
        return dict(x=x,y=y),z
    lead,_=socket('Socket_LeadGrip')
    lower,_=socket('Socket_LowerGrip')
    tip,depth=socket('Tip_Strike')
    angle=degrees(atan2(lead['x']-lower['x'],lower['y']-lead['y']))
    return dict(leadGrip=lead,lowerGrip=lower,angleDegrees=round(angle,2),
                flipX=d in ('sw','nw'),behindBody=depth>project(cam,rig.pose.bones['Chest'].head)[2],
                strikeTip=tip)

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
        data=dict(frameSize=dict(width=64,height=64),rowOrder=directions,
                  groundAnchor=dict(x=32,y=54),frames={},**clip)
        for d in directions:
            cam=scene.camera=bpy.data.objects[d]
            bpy.data.objects['Key'].parent=cam
            data['frames'][d]=[]
            for i in range(clip['framesPerDirection']):
                scene.frame_set(i+1)
                assert project(cam,V((0,0,0)))[:2]==(32,54)
                data['frames'][d].append(grips(cam,d))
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
    rig=bpy.data.objects['Merchant']
else:
    setup()
if '--check' in sys.argv:
    check()
elif '--raw' in sys.argv:
    export(Path(sys.argv[sys.argv.index('--raw')+1]))
else:
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        export(Path(tmp))
