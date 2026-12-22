"""Blender 4.5: blender -b --factory-startup -P archer.py -- python
Re-export edits: blender -b archer-rig.blend -P archer.py -- python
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

def clip(times,mode):
    return dict(framesPerDirection=len(times),durationMs=times,playback=mode)

clips={
    'idle':clip([180,145,170,145,170,145],'loop'),
    'walk':clip([72]*8,'loop'),
    'attack':dict(clip([90,140,240,80,140],'once'),drawIndex=2,launchIndex=3),
    'death':clip([80,120,110,130,0],'hold-last')
}
# Half string length, limb thickness, stave, binding, string.
weapons={
    'default':(13.4,1.08,'leather' ,'bronze','ivory'),
    'fenwood-longbow':(15,.94,'jerkin','moss','linen'),
    'sunscar-hornbow':(12.2,1.35,'linen','bronze','gold'),
    'frostveil-sinew-recurve':(13.75,1.19,'ice','silver','silver'),
    'eagle-eye-composite-greatbow':(14.4,1.51,'iron','gold','linen')
}

def branches():
    for i,(wid,(height,r,wood,trim,cord)) in enumerate(weapons.items()):
        for sign in (1,-1):
            suffix=str(i)+('.Upper' if sign==1 else '.Lower')
            yield wid,sign,height,'Limb.'+suffix,'String.'+suffix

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
        add('Cloak_'+side+'.01','Pelvis',(s*2,3,12),5)
        add('Cloak_'+side+'.02','Cloak_'+side+'.01',(s*2,8,12),5)
        for names,parent,start,lengths in [
            (['Shoulder','UpperArm','Forearm','Hand'],'Chest',(4*s,0,19),[2,6,6,2]),
            (['Thigh','Shin','Foot'],'Pelvis',(3*s,0,11),[6,6,3])]:
            p=V(start)
            for part,length in zip(names,lengths):
                name=part+'_'+side
                add(name,parent,p,length)
                parent=name
                p=p+V((0,length,0))
    add('Quiver','Chest',(-5,4,16),11)
    for wid,s,h,limb,string in branches():
        add(limb,'Hand_L',(5,2,20+s*5),8)
        add(string,'Hand_L',(5,6,20+s*h),h)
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
        'gi':'421622 6e2738 993c4f','edge':'282435 48445b 6c6681',
        'skin':'b56c4a eba373 ffd0a1','linen':'ac8261 e4cca6 fff1cd',
        'ink':'140d10 140d10 140d10','white':'fff4de fff4de fff4de','ivory':'bd986a e9cc97 fff2c5',
        'bronze':'673521 b06433 e09955','gold':'a45b29 edaa4e ffe19b',
        'iron':'211926 393646 615974','steel':'475064 91a0b4 cfdded',
        'silver':'8493ae d7e0ef ffffff','ice':'2784b4 57d6fc d5ffff','moss':'183627 3c6740 89ae51','jerkin':'3b2820 5e4234 85614e',
        'hide':'432025 844429 b66a39','leather':'693228 b46a34 edaa64'
    }.items(): toon(name,ramp)
    h='Head'
    oval('Jaw',h,'skin',(0,-.7,-.6),(7,6.6,6.7))
    oval('Hood',h,'gi',(0,1,.99),(9.22,8.7,9.4))
    oval('Hood shadow',h,'ink',(0,-3.3,-.6),(7.69,4,6.7))
    oval('Face',h,'skin',(0,-4,-1),(6.38,4.24,5.81))
    oval('Hood lip',h,'gi',(0,-3.6,4.24),(8.85,6.14,4.11))
    point('Hood point',h,'gi',(0,5,5),(0,11,6.5),3.52)
    for x in (-4,0,4):
        point('Bang',h,'hair',(x,-6.4,2.7),(x-1.48,-9+abs(x)*.28,-.72),2.43)
    oval('Cowl','Chest','gi',(0,0,4),(7.17,5.45,2.31))
    oval('Jerkin','Chest','jerkin',(0,0,0),(5.95,4.25,5.7))
    oval('Neckerchief','Chest','gi',(0,-3,2),(3,1.5,3.5))
    oval('Trousers','Pelvis','edge',(0,0,0),(5.6,3.8,3))
    oval('Belt','Spine','hide',(0,0,-1),(5.85,4.55,1.6))
    oval('Buckle','Spine','gold',(0,-4.6,-1),(1.55,.66,1.24))
    oval('Cross belt','Chest','hide',(0,-4.52,0),(1.22,.64,7.3),-45)
    oval('Back belt','Chest','hide',(0,4,0),(1.2,.61,7.3),-45)
    for z in (-2,2):
        oval('Button','Chest','gold',(.4,-4.78,z),(.7,.57,.7))
    loft('Quiver','Quiver',[(0,2.3,2.3,0),(11,3,3,0)],'hide')
    loft('Rim','Quiver',[(9.5,3.2,3.2,0),(11.35,3.23,3.23,0)],'bronze')
    for j in range(3):
        x=1.75*(j-1)
        length=(19.3,21,18.4)[j]
        for name,mat,start,end,r in [('Shaft','leather',10,length,.48),
                                      ('Fletching','silver',length-4.4,length,1.05)]:
            o=loft(name,'Quiver',[(start,r*.54,r,0),(end,r,r,0)],mat)
            attach(o,'Quiver',T((x,0,.65*(j%2))) @ rot('Z',-x*3))
    for side,s in [('L',1),('R',-1)]:
        oval('Temple',h,'hair',(s*6,-5.35,0),(1.35,1.5,3.85))
        oval('Eye',h,'white',(s*2.9,-7.63,-2),(1.95,.87,1.68))
        oval('Gaze',h,'ink',(s*2.55,-8.22,-1.94),(.99,.57,1.57))
        oval('Brow',h,'ink',(s*2.97,-7.95,-.48),(2.36,.67,.62),-s*19)
        oval('Lapel','Chest','edge',(s*2.3,-3.9,2.25),(.82,.6,4.1),s*29)
        oval('Sleeve','UpperArm_'+side,'jerkin',(0,2.8,0),(2.85,4.77,2.85))
        oval('Cuff','Forearm_'+side,'edge',(0,1.95,0),(2.46,3.56,2.46))
        oval('Binding','Forearm_'+side,'bronze',(0,4.28,0),(2.45,.85,2.45))
        hand='Hand_'+side
        oval('Glove',hand,'skin',(0,0,0),(2.22,2.23,2.21))
        oval('Thumb',hand,'skin',(s*1.96,0,.7),(1.18,1.68,1.25))
        oval('Breeches','Thigh_'+side,'edge',(0,3,0),(3.28,4.7,3.28))
        oval('Boot','Shin_'+side,'hide',(0,3,0),(2.54,4,2.54))
        oval('Boot lip','Shin_'+side,'leather',(0,1.8,0),(2.8,1.1,2.8))
        oval('Toe','Foot_'+side,'hide',(0,-.94,0),(2.66,3.75,2.1))
        oval('Sole','Foot_'+side,'ink',(0,-.94,-1.37),(2.72,3.8,1))
        for j in (1,2):
            panel='Cloak_'+side+'.0'+str(j)
            loft('Coattail',panel,[(-.4,3.2,1,0),(5.25,3.65,.8,0)],'gi')
            if j==2: loft('Hem',panel,[(4,3.72,.9,0),(5,3.64,.93,0)],'red')
    for name,bone,p in [('Bow','Hand_L',(0,0,0)),('Nock','Hand_R',(0,0,0)),
                        ('DrawTip','Hand_L',(0,-2.8,0)),('Launch','Hand_L',(0,-2.8,0))]:
        attach(obj('Socket_'+name,None,'Rig'),bone,T(p))

def equipment():
    for wid,s,height,limb,string in branches():
        group='Weapon_'+wid
        _,r,wood,trim,cord=weapons[wid]
        if s==1:
            oval('Riser','Hand_L','hide',(0,0,0),(1.28,1.31,3.67),group=group)
        inner=loft('Fade','Hand_L',[(1,r,r,0),(3,r*1.24,r*1.19,0),(5.6,r,r,0)],wood,group)
        attach(inner,'Hand_L',rot('X',90*s))
        oval('Binding','Hand_L',trim,(0,0,4.63*s),(r+.36,r+.36,1.35),group=group)
        curve=1.42 if 'longbow' in wid else 2.6 if 'hornbow' in wid else 1.97
        loft('Stave',limb,[(-.36,r,r,0),(2,r,r,.56),(5,.84*r,r,curve),
                           (7,r*.7,r*.82,1.16),(8,.6,.68,0)],wood,group)
        loft('Tip',limb,[(6.29,r*.94,r,1.55),(7.96,.7,.77,0)],trim,group)
        if 'greatbow' in wid or 'frostveil' in wid:
            for j in (0,1):
                point('Feather',limb,trim if not j else wood,(0,1+j,1),(0,4+j,5-j),1.28,group)
        if 'hornbow' in wid:
            oval('Horn',limb,trim,(0,3,1.35),(1.62,1.65,1.58),group=group)
        loft('Bowstring',string,[(0,.67,.67,0),(height,.67,.67,0)],cord,group)


@dataclass
class Pose:
    bow:tuple=(7,-8,17)
    hand:tuple=(-7,-6,16)
    tilt:float=48
    hip:float=12
    pitch:float=8
    twist:float=-17
    coat:tuple=(-42,-53)
    feet:tuple=(2,-2)
    lean:float=0
    shift:float=0
    yaw:float=5

guard=Pose()
actions={
    'attack':[
        Pose((5,-12,19),(-12.6,1,26.7),33,12,9,-35,(-36,-34)),
        Pose((2,-15,20),(-4,-7,21),13,12,8,-51,(-28,-24),(4,-4)),
        Pose((-1,-17,21),(-4,1.5,23),4,12,6,-68,(-35,-38),(4,-4)),
        Pose((-1,-18,21),(-7,6,23),-6,12,7,-70,(-14,-17),(4,-4),yaw=13),
        guard],
    'death':[guard,
        Pose((9,-5,17),(-11,1,19),32,12,-11,-10),
        Pose((6,-8,13),(-8,-5,11),60,8,14,-8,(-26,-23)),
        Pose((2,-9,12),(-9,-5,10),82,8,8,0,(-14,-14),lean=-43,shift=4),
        Pose((1,-9,11),(-9,-5,10),90,9,2,0,(-8,-7),lean=-75,shift=7)]
}

def cyclic_pose(action,i):
    if action=='idle':
        t=i*pi/3
        s=sin(t)
        return Pose((7,-8,17+s),(-7,-6,16+.65*s),48+5*s,12+s,8-2*s,-17+4*s,
                    (-42+8*s,-53+10*s))
    t=i*pi/4
    b=(0,-1.3,0,1.34)[i%4]
    lag=(1.34,0,-1.3,0)[i%4]
    return Pose((8,-8+2*cos(t),17+b),(-8,-2-6*cos(t),15+b+abs(cos(t))),
                46+5*lag,12+b,19,-14+8*cos(t),(-17+7*lag,-9+10*lag),(5*cos(t),-5*cos(t)))

def animate(action='idle',bind=False):
    looping=clips[action]['playback']=='loop'
    n=clips[action]['framesPerDirection']
    poses=[cyclic_pose(action,i%n) for i in range(n+1)] if looping else actions[action]
    if bind: poses=[guard]
    else: rig.animation_data_create().action=None
    # Frame zero is the idle lead-in. Export frames 1..5 from the reach onward.
    lead=action=='attack'
    if lead: poses=[guard]+poses
    last={}
    for i,p in enumerate(poses):
        frame=i+1-int(lead)
        world={}
        def key(name,m,stretch=1):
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
            b.scale=(1,stretch,1)
            for prop in ('location','rotation_quaternion','scale'):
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
        lag=(1.34,0,-1.3,0)[i%4] if walk else 0
        bag=T((shift-4.3,4.35,p.hip+3.15+lag)) @ rot('Z',111) @ rot('X',40 if not shift else 11)
        if shift: bag=T((1,4,11)) @ rot('Z',-85) @ rot('X',10)
        key('Quiver',bag)
        grip,nock=V(p.bow),V(p.hand)
        drawn=lead and frame in (2,3)
        if drawn:
            bow=bone_frame(grip,nock) @ rot('Y',p.tilt)
        else:
            bow=T(grip) @ rot('Z',p.yaw) @ rot('Y',p.tilt)
        for side,s in [('L',1),('R',-1)]:
            a=chest @ V((6*s,0,2))
            key('Shoulder_'+side,bone_frame(chest @ V((4*s,0,2)),a))
            end=grip if s>0 else nock
            assert (end-a).length<=12,(action,frame,side,(end-a).length)
            elbow=joint(a,end,(s*.86,1,.34 if lead and s<0 and frame<5 else -.67),6)
            key('UpperArm_'+side,bone_frame(a,elbow))
            key('Forearm_'+side,bone_frame(elbow,end))
            key('Hand_'+side,bow if s>0 else T(end))
            a=hip @ V((s*3,0,0))
            step=(i+(4 if s<0 else 0))%8
            travel=p.feet[0 if s>0 else 1]
            rise=(0,0,0,.5,1.6,4,4.5,2)[step] if walk else 0
            roll=(-8,0,0,4,12,32,14,-6)[step] if walk else 0
            foot=V((s*(3 if walk else 4.5),-travel,5.3+rise+.35*abs(travel)))
            if shift: foot=V((s*4+shift*1.35,3 if s>0 else -4,6+shift*.49))
            if (foot-a).length>11.99: foot=a+(foot-a).normalized()*11.99
            knee=joint(a,foot,(s*.55,-1,0),6)
            key('Thigh_'+side,bone_frame(a,knee))
            key('Shin_'+side,bone_frame(knee,foot))
            key('Foot_'+side,T(foot) @ rot('Z',s*12) @ rot('X',roll))
            seam=hip @ V((s*2.5,2.8,3.5))
            for j,angle in enumerate(p.coat,1):
                m=T(seam) @ rot('Z',-s*(36 if shift else 16)) @ rot('X',angle+s*4)
                key('Cloak_'+side+'.0'+str(j),m)
                seam=m @ V((0,5,0))
        # Constant string length. The tip moves back and inward under tension.
        pull=(nock-grip).length if drawn else 4.8
        bend=4.8+.44*(pull-4.8)
        for wid,s,h,limb,string in branches():
            tip_z=s*sqrt(h*h-(pull-bend)**2)
            base=bow @ V((0,0,5.25*s))
            tip=bow @ V((0,bend,tip_z))
            middle=nock if drawn else bow @ V((0,4.8,0))
            arc=bow @ T((0,0,5.25*s)) @ rot('X',degrees(atan2(tip_z-5.25*s,bend)))
            if s<0: arc=arc @ rot('Y',180)
            key(limb,arc,(tip-base).length/8)
            key(string,bone_frame(tip,middle))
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
    rig=obj('Archer',bpy.data.armatures.new('Archer'),'Rig')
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
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/'archer-rig.blend'))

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




def sockets(cam):
    result={}
    for name in ('Nock','Bow','DrawTip','Launch'):
        o=bpy.data.objects['Socket_'+name]
        x,y,_=project(cam,o.matrix_world.translation)
        result[name[0].lower()+name[1:]]=dict(x=x,y=y)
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
        scene.render.resolution_x,scene.render.resolution_y=48,48
        rows={d:[] for d in directions}
        views=[]
        for i in range(n):
            scene.frame_set(i+1)
            pose={o:np.array(o.matrix_world) for parts,_ in batches for o in parts}
            for row,d in enumerate(directions):
                cam=bpy.data.objects[d]
                assert project(cam,V((0,0,0)))[:2]==(24,45)
                rows[d].append(sockets(cam))
                view=T(((i-(n-1)/2)*48,(1.5-row)*48,150)) @ cam.matrix_world.inverted()
                views.append((np.array(view),pose))
        for _,update in batches: update(views)
        scene.render.resolution_x,scene.render.resolution_y=n*48,192
        stage.data.ortho_scale=n*48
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
        data=dict(frameSize=dict(width=48,height=48),groundAnchor=dict(x=24,y=45),
                  rowOrder=directions,sockets=rows,**clip)
        (dest/'poses.json').write_text(json.dumps(data,indent=2))
        print('Rendered',name,flush=True)
    subprocess.run([sys.argv[sys.argv.index('--')+1],str(folder/'pack.py'),str(tmp),
                    *clips,'--weapons',*list(weapons)[1:]],check=True)

if bpy.data.filepath:
    scene=bpy.context.scene
    rig=bpy.data.objects['Archer']
else:
    setup()
if '--check' in sys.argv:
    check()
elif '--raw' in sys.argv:
    export(Path(sys.argv[sys.argv.index('--raw')+1]))
else:
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        export(Path(tmp))
