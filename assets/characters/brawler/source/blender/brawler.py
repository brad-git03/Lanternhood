"""Blender 4.5: blender -b --factory-startup -P brawler.py -- python
Re-export edits: blender -b brawler-rig.blend -P brawler.py -- python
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

def clip(times,hits=(),mode='once'):
    return dict(framesPerDirection=len(times),durationMs=times,playback=mode,impactIndices=list(hits))

clips={
    'idle':clip([135,110,100,130,115,120],mode='loop'),
    'walk':clip([70]*8,mode='loop'),
    'attack':clip([55,50,55,50,75,80],[1,3]),
    'flurry':clip([55,45,55,45,58,52,72,80],[1,3,5]),
    'spinning-kick':clip([70,75,85,65,80,85,90],[3]),
    'counter':clip([45,55,72,85],[1]),
    'death':clip([75,95,100,110,115,125,0],mode='hold-last')
}
# Cuff, glove, trim and knuckle material.
weapons={
    'default':('bronze','linen','gold',None),
    'blood_bracers':('iron','red','red','steel'),
    'rimeclaw-wraps':('frost','frost','ice','ice'),
    'ember-forged-gauntlets':('iron','iron','lava','lava'),
    'studded-leather-cestus':('hide','hide','leather','gold'),
    'titan-iron-knuckledusters':('steel','iron','steel','silver')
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
        add('Band_'+side+'.01','Head',(s*2,6,29),6)
        add('Band_'+side+'.02','Band_'+side+'.01',(s*2,12,29),6)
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


def point(name,bone,mat,a,b,r,group=body):
    o=loft(name,bone,[(0,r,r,0),((V(b)-V(a)).length,.06,.06,0)],mat,group)
    attach(o,bone,bone_frame(a,b))

def costume():
    for name,ramp in {
        'hair':'16131f 2b2538 473e5c','red':'6e1824 b02939 e84d59',
        'gi':'17151c 282530 413c4d','edge':'282435 48445b 6c6681',
        'skin':'b56c4a eba373 ffd0a1','linen':'ac8261 e4cca6 fff1cd',
        'ink':'140d10 140d10 140d10','white':'fff4de fff4de fff4de',
        'bronze':'673521 b06433 e09955','gold':'a45b29 edaa4e ffe19b',
        'iron':'211926 393646 615974','steel':'475064 91a0b4 cfdded',
        'silver':'8493ae d7e0ef ffffff','frost':'225081 409ccf 8ddeff',
        'ice':'65c6fa b1f6ff ffffff','lava':'e84314 ff7e12 ffdf53',
        'hide':'432025 844429 b66a39','leather':'693228 b46a34 edaa64'
    }.items(): toon(name,ramp)
    h='Head'
    oval('Jaw',h,'skin',(0,-.7,-.6),(7,6.6,6.7))
    oval('Crown',h,'hair',(0,1,2.6),(8.4,7.9,6.8))
    oval('Hachimaki',h,'red',(0,0,1.45),(8.6,8.2,2.2))
    oval('Swept fringe',h,'hair',(0,-1,4.4),(8.6,7.6,3.5))
    oval('Knot',h,'red',(0,8,1),(2.4,2,1.8))
    for j in range(11):
        a=j*2*pi/11
        point('Spike',h,'hair',(5*cos(a),4*sin(a),5),
              (12*cos(a)-1,10*sin(a)+3,7+3*sin(4*a)),2.95)
    for x in (-5,0,5):
        point('Tuft',h,'hair',(x*.65,0,6),(x-3,4,13.1-abs(x)*.32),3.28)
        point('Bang',h,'hair',(x,-6+abs(x)*.2,5),(x-2,-8+abs(x)*.25,1),2.1)
    oval('Vest','Chest','gi',(0,0,0),(5.95,4.25,5.7))
    oval('Chest inset','Chest','skin',(0,-3,2),(3,1.5,3.5))
    oval('Trousers','Pelvis','gi',(0,0,0),(5.6,3.8,3))
    oval('Obi','Spine','linen',(0,0,-1),(5.75,4.5,1.65))
    oval('Tie','Spine','linen',(0,-4.5,-1),(1.5,1.2,1.5))
    for side,s in [('L',1),('R',-1)]:
        oval('Ear',h,'skin',(s*6.9,-1,-2),(1.45,1.25,2))
        oval('Temple',h,'hair',(s*6.5,-3.6,0),(1.35,1.5,3.85))
        oval('Eye',h,'white',(s*2.9,-6.63,-2),(1.95,.87,1.68))
        oval('Gaze',h,'ink',(s*2.55,-7.28,-1.94),(.99,.57,1.57))
        oval('Brow',h,'ink',(s*2.97,-7.16,-.48),(2.36,.67,.62),-s*19)
        oval('Lapel','Chest','edge',(s*1.75,-3.9,1.7),(.82,.6,4.1),s*29)
        oval('Sash end','Spine','linen',(s*1.3,-4.3,-3.2),(.93,.6,3),-s*27)
        oval('Deltoid','UpperArm_'+side,'skin',(0,1,0),(3,3,3))
        oval('Biceps','UpperArm_'+side,'skin',(0,3.8,0),(2.48,3.4,2.48))
        oval('Forearm','Forearm_'+side,'skin',(0,2.5,0),(2.1,4,2.1))
        hand='Hand_'+side
        oval('Fist',hand,'skin',(0,1.2,0),(2.28,2.47,2.28))
        oval('Thumb',hand,'skin',(s*1.8,1.2,0),(1,1.5,1))
        socket=obj('Socket_Wrist_'+('Main' if s<0 else 'Off'),None,'Rig')
        attach(socket,hand,M.Identity(4))
        oval('Hakama','Thigh_'+side,'gi',(0,3,0),(3.55,5,3.55))
        oval('Knee','Shin_'+side,'gi',(0,1,0),(3,2.85,3))
        oval('Puttee','Shin_'+side,'linen',(0,4.55,0),(2.08,2.2,2.08))
        oval('Sandal','Foot_'+side,'gi',(0,-.75,0),(2.5,3.4,1.65))
        oval('Strap','Foot_'+side,'edge',(0,-1.55,.7),(2.46,.7,1.14))
        for j in (1,2):
            loft('Silk','Band_'+side+'.0'+str(j),[(-.4,1,.65,0),(3,1.3,.67,.35),(6,1 if j==1 else .24,.6,0)],'red')

def equipment():
    for wid,(cuff,glove,trim,detail) in weapons.items():
        group='Weapon_'+wid
        heavy=glove=='iron'
        r=3.28 if heavy else 2.86
        for side in ('L','R'):
            arm,hand='Forearm_'+side,'Hand_'+side
            loft('Bracer',arm,[(1.55,r,r,0),(5.9,r-.42,r-.42,0)],cuff,group)
            for y,w in [(1.8,r+.12),(5.3,r-.15)]:
                loft('Binding',arm,[(y-.48,w,w,0),(y+.48,w,w,0)],trim,group)
            oval('Wrap',hand,glove,(0,1.28,0),(r,2.86,r),group=group)
            if detail:
                for x in (-1,1):
                    if detail in ('steel','ice'):
                        point('Talon',hand,detail,(x*1.25,2,0),(x*2,6 if detail=='ice' else 5,.9),1.34,group)
                        point('Spur',arm,glove,(x*2,3,0),(x*4.6,1,0),1.46,group)
                    else:
                        oval('Stud',hand,detail,(x*1.6,3.15,0),(1.4,1.35,2.16 if heavy else 1.46),group=group)


@dataclass
class Pose:
    # Targets in pixels, positive reach toward the opponent.
    right:tuple=(-8,6,16)
    left:tuple=(7,9,19.5)
    hip:float=12
    pitch:float=9
    twist:float=-15
    band:tuple=(-25,-42)
    feet:tuple=(3,-3)
    lean:float=0
    turn:float=0
    shift:float=0

guard=Pose()
jab=Pose((-9,4,17),(3,18,21),11,19,-31,(-8,-25),(5,-3))
coil=Pose((-9,2,14),(6,9,20),10,15,-34,(8,-13))
cross=Pose((-2,20,20),(9,4,16),11,24,38,(4,-10),(5,-4))
recoil=Pose((-7,10,19),(8,6,17),11,13,9,(-7,8))
actions={
    'attack':[guard,jab,coil,cross,recoil,guard],
    'flurry':[guard,jab,coil,
        Pose((-3,11,27),(9,4,16),14,6,31,(-42,-23)),
        Pose((-8,9,20),(10,0,12),9,22,39,(7,-30),(4,-4)),
        Pose((-10,0,15),(1,21,19),11,31,-43,(12,1),(6,-4)),
        Pose((-7,6,16),(6,12,20),11,15,-21,(-9,10)),guard],
    'counter':[guard,Pose((0,19,21),(8,6,21),10,21,37,(6,-22),(5,-4)),recoil,guard],
    'spinning-kick':[guard,
        Pose((-8,6,16),(8,4,15),10,19,32,(-8,-32),turn=36),
        Pose((-7,7,19),(7,8,21),13,12,20,(2,-13),turn=154),
        Pose((-10,6,18),(9,-6,19),15,-17,-18,(-6,-14),lean=17,turn=286),
        Pose((-9,3,16),(8,9,18),12,18,-35,(9,-9),turn=352),
        Pose((-8,7,14),(8,6,17),10,17,-23,(7,6),turn=372),guard],
    'death':[guard,Pose((-12,1,19),(12,0,20),12,-19,8,(-51,-38)),
        Pose((-9,5,12),(8,6,15),9,14,3,(0,-23)),
        Pose((-8,7,10),(6,6,12),8,24,4,(-30,-11),lean=-12),
        Pose((-10,5,10),(5,7,10),6,14,0,(-53,-42),lean=-38,shift=2),
        Pose((-11,4,10),(0,-6,9),8,7,0,(-32,-32),lean=-64,shift=5),
        Pose((-10,5,10),(0,-7,9),9,3,0,(-24,-8),lean=-68,shift=7)]
}

def cyclic_pose(action,i):
    if action=='idle':
        t=i*pi/3
        b=sin(t)
        return Pose((-8,6+.7*b,16+1.45*b),(7,9-b,19.5+.6*b),12+b,9-3*b,-15+5*b,
                    (-25+13*b,-42+18*b+6*(cos(t)-1)))
    t=i*pi/4
    swing=sin(t)
    b=(0,-1.3,0,1.25)[i%4]
    return Pose((-8,8+3*cos(t),18+2*cos(t)+b),(8,8-3*cos(t),18-2*cos(t)+b),
                13+b,18,-17*cos(t),(-6+7*sin(2*t),-9+10*swing),(6*cos(t),-6*cos(t)))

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
        head=T(center) @ rot('Y',max(-48,p.lean)) @ rot('Z',p.twist*.35) @ rot('X',p.pitch if falling and i else -16)
        key('Head',head)
        for side,s in [('L',1),('R',-1)]:
            a=chest @ V((6*s,0,2))
            key('Shoulder_'+side,bone_frame(chest @ V((4*s,0,2)),a))
            x,y,z=p.right if s<0 else p.left
            end=V((x,-y,z))
            if (end-a).length>11.98: end=a+(end-a).normalized()*11.98
            elbow=joint(a,end,(s*.73,1,-.77 if not falling or i<3 else .1),6)
            key('UpperArm_'+side,bone_frame(a,elbow))
            key('Forearm_'+side,bone_frame(elbow,end))
            key('Hand_'+side,bone_frame(end,end+(end-elbow)))
            a=hip @ V((s*3,0,0))
            step=(i+(4 if s<0 else 0))%8
            travel=p.feet[0 if s>0 else 1]
            rise=(0,0,0,.5,1.6,4,4.5,2)[step] if walk else 0
            roll=(-8,0,0,4,12,32,14,-6)[step] if walk else 0
            foot=V((s*(3 if walk else 4.5),-travel,4.65+rise+.38*max(0,abs(travel)-1)))
            if action=='spinning-kick' and 2<=i<=4:
                foot=V(((-7,-5,13),(-14.43,-2,18),(-8,2,9))[i-2] if s<0 else (4,2,8 if i==3 else 6))
            if falling and i>=3:
                foot=V((s*4+shift*1.35,3 if s>0 else -4,6+shift*.55))
            knee=joint(a,foot,(s*.55,-1,.3 if falling and i else 0),6)
            key('Thigh_'+side,bone_frame(a,knee))
            key('Shin_'+side,bone_frame(knee,foot))
            key('Foot_'+side,T(foot) @ rot('Z',s*12) @ rot('X',roll) @ rot('Y',-65 if action=='spinning-kick' and i==3 and s<0 else 0))
            knot=head @ V((s,7,1))
            for j,angle in enumerate(p.band,1):
                yaw=-s*16-p.twist*.5
                if action=='spinning-kick' and 1<=i<=5: yaw+=45
                if shift:
                    yaw=-77+s*15
                    angle=-12 if i==4 else -3
                m=T(knot) @ rot('Z',yaw) @ rot('X',angle+s*6)
                key('Band_'+side+'.0'+str(j),m)
                knot=m @ V((0,6,0))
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
    rig=obj('Brawler',bpy.data.armatures.new('Brawler'),'Rig')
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
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/'brawler-rig.blend'))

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



def wrists(cam):
    result=[]
    for side in ('Main','Off'):
        socket=bpy.data.objects['Socket_Wrist_'+side]
        x,y,_=project(cam,socket.matrix_world.translation)
        result.append(dict(x=x,y=y))
    return result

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
                  groundAnchor=dict(x=24,y=45),wrists={},**clip)
        for d in directions:
            cam=scene.camera=bpy.data.objects[d]
            bpy.data.objects['Key'].parent=cam
            data['wrists'][d]=[]
            for i in range(clip['framesPerDirection']):
                scene.frame_set(i+1)
                assert project(cam,V((0,0,0)))[:2]==(24,45)
                data['wrists'][d].append(wrists(cam))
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
    rig=bpy.data.objects['Brawler']
else:
    setup()
if '--check' in sys.argv:
    check()
elif '--raw' in sys.argv:
    export(Path(sys.argv[sys.argv.index('--raw')+1]))
else:
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        export(Path(tmp))
