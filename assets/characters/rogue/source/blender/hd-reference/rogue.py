"""Run in Blender 4.5 with -b --factory-startup -P rogue.py -- /path/to/python
Use -b rogue-rig.blend -P rogue.py -- /path/to/python to export edited poses.
The external Python needs Pillow. Frame units are world pixels."""
import bpy, sys, json, subprocess, tempfile
from pathlib import Path
from math import sin, cos, pi, radians, atan2, degrees, sqrt
from mathutils import Vector as V, Matrix as M
from bpy_extras.object_utils import world_to_camera_view

SIZE = 192
PITCH = 65
palette = {}
folder = Path(__file__).resolve().parent
directions = ('se','sw','nw','ne')
times = [50,45,45,55,55,50,50,50,50,55]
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
    palette[name]=steps.split()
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

body, gear, fx = 'Character_Body','Weapons_Daggers','VFX_SlashArc'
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
        add('Scarf_'+side+'.01','Chest',(s*2,3,21),8)
        add('Scarf_'+side+'.02','Scarf_'+side+'.01',(s*2,11,21),8)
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

def panel(name,mat,outline,y,depth,bone='Head',transform=M.Identity(4)):
    """Extruded XZ profile, with an optional curved front surface."""
    front=[(x,y(x,z) if callable(y) else y,z) for x,z in outline]
    n=len(front)
    verts=front+[(x,d+depth,z) for x,d,z in front]
    faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    o=mesh(name,verts,faces,mat,bone,transform)
    return o

def armour(bone):
    # Two overlapping hammered plates with flared lips.
    for j,profile in enumerate([
        [(-2,1.4),(-1.5,2.7),(-.5,3.45),(1.1,3.85),(1.55,3.8),(1.8,3.3)],
        [(1.4,2.7),(2.4,3.4),(2.9,3.45),(3.2,2.9)]]):
        v,f=[],[]
        for y,r in profile:
            for k in range(12):
                a=k*pi/6
                v.append((r*cos(a),y,r*sin(a)))
                i=len(v)-1
                l=i+1 if k<11 else i-11
                if i>=12: f.append((i-12,i,l,l-12))
        f.extend([tuple(range(12)),tuple(reversed(range(len(v)-12,len(v))))])
        o=mesh('Spaulder '+str(j+1),v,f,'Copper',bone)
        for mat in ('Gold','Patina'):
            o.data.materials.append(bpy.data.materials[mat])
        for p in o.data.polygons:
            if p.index//12==len(profile)-3: p.material_index=1
            if p.index//12==len(profile)-2: p.material_index=2

def portrait():
    def layer(name,mat,pts,y,thickness=.13):
        return panel(name,mat,pts,y,thickness)
    oval('Cowl','Head','Wine',(0,1,1),(10,9,9.6))
    oval('Fold','Head','Wine',(0,6,2),(7,6,6))
    oval('Hood opening','Head','Ink',(0,-4,0),(9.1,5.3,8.2))
    # A broad, shallow face keeps the far eye visible from both diagonals.
    layer('Face','Skin',[(-7,-3),(7,-3),(7.4,3),(5.4,6),(-5.4,6),(-7.4,3)],-9.7,5)
    oval('Veil','Head','Wine',(0,-6,-3.4),(8,4.2,4.1))
    for s in (-1,1):
        def side(name,mat,points,y,depth=.14):
            p=[(x*s,z) for x,z in points]
            layer(name,mat,p if s>0 else p[::-1],y,depth)
        def disc(name,mat,x,z,w,h,y):
            side(name,mat,[(x+w*cos(i*pi/8),z+h*sin(i*pi/8)) for i in range(16)],y,.07)
        side('Sclera','Ivory',[(1.2,1.9),(1.7,-.3),(3.7,-.65),(5.5,.1),(5.7,2.7),(3.8,2.8)],-9.78)
        disc('Iris rim','Ink',3.4,1.16,1.64,1.86,-9.84)
        disc('Iris','Amber',3.4,1.1,1.27,1.57,-9.91)
        disc('Pupil','Ink',3.4,1.47,.78,1.2,-9.98)
        disc('Catchlight','Glint',3.4-.45*s,1.53,.54,.49,-10.05)
        side('Upper lash','Ink',[(1,2.2),(3.9,2.78),(5.9,2.8),(6.4,3.3),(5.85,1.2),
                                  (5.25,2.17),(3.8,2.22),(1.5,1.65)],-10.13)
        side('Brow','Ink',[(.85,3.37),(4.7,4.59),(5.9,4.39),(4.25,3.87),(1.15,2.85)],-10.02)
        side('Temple lock','Hair',[(5.7,6.3),(7.6,5),(7.3,-1.2),(6.1,.4),(6.3,3.4)],-9.98,1.7)
        side('Side fringe','Hair',[(1.4,6.4),(6.6,5.9),(6.4,2.6),(4.2,5.35),(2,4.37)],-10.18,.5)
        side('Hair sheen','Chestnut',[(3.2,5.65),(5.6,5.55),(6.1,3.68),(4.8,4.97)],-10.29)
        # Fold the two halves of the veil along the nose.
        ridge=lambda x,z:-11.55+abs(x)*.18
        side('Mask','Scarf',[(0,-6.85),(6,-5),(7.8,-1.15),(4.7,-1.55),(0,.08)],ridge,2)
        side('Bound seam','Trim',[(0,-.45),(4.7,-2.05),(7.8,-1.62),(7.8,-1.1),(4.7,-1.52),(0,.13)],
             lambda x,z:ridge(x,z)-.1)
        side('Veil pleat','Wine',[(0,-6.85),(6,-5),(7.8,-1.4),(4,-3.65),(0,-4.72)],
             lambda x,z:ridge(x,z)-.12)
        oval('Hood lapel','Head','Wine',(8.25*s,-5.3,.4),(2.1,4,7),-12*s)
        oval('Cowl folds','Head','Wine',(6*s,3,-1),(3.8,6.8,3),-20*s)
        side('Cowl edge','Wine',[(0,6.8),(4.8,5.8),(7,4.1),(8,-2),(9.8,1),(9,6),(5,9),(0,10)],
             lambda x,z:-10.7+.047*x*x+.32*(z-6),6)
        side('Brim piping','Trim',[(0,6.2),(4.8,5.45),(7.1,3.65),(8.15,.3),(7.9,4.7),(5,6.5),(0,7.45)],
             lambda x,z:-10.94+.018*x*x,1.6)
        side('Fold crease','Velvet',[(1.6,7.7),(6,7.1),(8.7,5.7),(5.9,7.8)],
             lambda x,z:-10.86+.043*x*x+.32*(z-6))
    layer('Center bang','Hair',[(-3.5,6.4),(-1,3.85),(-.42,1.58),(2.45,6.4)],-10.35,.78)
    layer('Fringe facet','Chestnut',[(-2.5,6.3),(-.45,3.37),(-.7,5.72)],-10.43)
    oval('Hood crown','Head','Wine',(0,-3.3,5.9),(9.4,6.5,4.9))

def costume():
    for name,palette in {
        'Ivory':'ddd0bd fff1d8 fff7e5','Glint':'ffffff ffffff ffffff',
        'Amber':'e95b20 f17921 ffba39','Chestnut':'633126 91512f c47941',
        'Velvet':'35111d 541727 722331','Patina':'351c17 562e23 794134',
        'Fuller':'35405c 506885 7589a3','Wine':'3d131c 6b2430 943746','Scarf':'561422 98293b cd4950',
        'Trim':'6b222e a83d49 dc6462','Hide':'241714 3a2720 593a2c',
        'Boot':'160f15 281920 49292a','Hair':'1e1012 39201a 643827',
        'Copper':'583023 9a6544 c89062','Gold':'844827 d99550 ffd693',
        'Skin':'e39663 f4ac76 ffd49b','Ink':'130d12 1c1016 2a1719',
        'Steel':'62738c 9aa9bc e6fbff','Edge':'b6cce2 e6fbff ffffff',
        'Flash':'ffdaca fff4db ffffff','Red':'bc1231 f32845 ff6662'
    }.items(): toon(name,palette)
    portrait()
    oval('Collar','Chest','Scarf',(0,0,3.8),(8,6,3))
    oval('Doublet','Chest','Hide',(0,0,-.4),(6,4,5.6))
    oval('Tunic','Spine','Hide',(0,0,0),(5.6,4,4))
    oval('Hem','Pelvis','Wine',(0,0,0),(6,4.3,2.7))
    oval('Belt','Pelvis','Boot',(0,0,1.9),(6,4.6,1.6))
    panel('Buckle','Gold',[(-2,.5),(1.5,.5),(2,1),(2,3.4),(-1.5,3.4),(-2,3)],-5,.8,'Pelvis')
    panel('Recess','Patina',[(-1.2,1.2),(1.2,1.2),(1.2,2.75),(-1.2,2.75)],-5.1,.2,'Pelvis')
    panel('Baldric','Copper',[(-4,-3.6),(-1.6,-3.6),(5,2.9),(2.5,2.9)],-4.1,.8,'Chest')
    panel('Inlay','Patina',[(-3.6,-3.6),(-2.4,-3.6),(4.2,2.9),(3,2.9)],-4.25,.2,'Chest')
    for side,s,slot in [('L',1,'Off'),('R',-1,'Main')]:
        armour('UpperArm_'+side)
        for part,mat,y,r in [
            ('Thigh','Hide',3,2.8),('Shin','Boot',3,2.35),
            ('Shin','Copper',2,2.52),('UpperArm','Hide',3,2.2),
            ('Forearm','Boot',3,2.15),('Forearm','Copper',4.4,2.4)]:
            length=3.85 if mat in ('Hide','Boot') else .85
            oval(part+mat,part+'_'+side,mat,(0,y,0),(r,length,r))
        oval('Boot','Foot_'+side,'Boot',(0,-1,0),(2.65,3.65,1.9))
        oval('Toe','Foot_'+side,'Hide',(0,-2.8,.4),(2.5,2,1.4))
        for j in (1,2):
            b='Scarf_'+side+'.0'+str(j)
            oval('Silk',b,'Scarf',(0,4,0),(2.35,5.1,.85))
            oval('Hemline',b,'Trim',(s*1.5,4,.35),(.6,4.4,.55))
        hand='Hand_'+side
        oval('Glove',hand,'Hide',(0,0,0),(2.1,2,2.1))
        for prefix,y in [('Socket',0),('Tip',-12)]:
            e=attach(obj(prefix+'_Weapon_'+slot,None,gear),hand,T((0,y,0)))
            e.empty_display_size=.7
        for name,mat,y,r in [('Grip','Boot',0,(1,3.5,1)),('Pommel','Gold',3,(1.2,1,1.2)),
                             ('Guard','Copper',-2.5,(3,1,1.1))]:
            oval(name,hand,mat,(0,y,0),r,0,gear)
        # Wide diamond section with a recessed central fuller on both faces.
        ring=[(-2.25,0),(-1.5,1),(-.42,1.55),(.42,1.55),(1.5,1),(2.25,0),
              (1.5,-1),(.42,-1.55),(-.42,-1.55),(-1.5,-1)]
        blade=mesh('Stiletto',[(0,-12,0)]+[(x,-2.85,z) for x,z in ring],
                   [(0,i+1,(i+1)%10+1) for i in range(10)],'Steel',hand,group=gear)
        for mat in ('Edge','Fuller'): blade.data.materials.append(bpy.data.materials[mat])
        for poly in blade.data.polygons: poly.material_index=(1,0,2,0,1)[poly.index%5]
    # Tapered drape on the rear of the hood
    mesh('Hood point',[(-6,6,4),(0,6,8),(6,6,4),(0,7,-4),(0,15,3)],
         [(i,(i+1)%4,4) for i in range(4)],'Wine','Head')

def animate(bind=False):
    last={}
    # forward travel, hip height, pitch, chest twist, lead and rear foot,
    # hand lateral/forward/height, blade yaw/elevation, scarf lift and lag
    poses=[
        (-1,9,12,-9,4,-5,8,0,12,28,-16,-36,-57),
        (-3,7,23,-16,4,-6,9,-3,14,60,-22,-29,-48),
        (11,8,21,-5,17,1,4,13,16,-15,10,4,-8),
        (15,7,21,0,21,5,2,15,15,-24,4,12,6),
        (15,8,21,8,21,6,14,10,17,48,5,18,18),
        (14,8,16,15,21,5,16,1,18,96,8,24,27),
        (11,9,12,10,20,3,13,0,14,80,-14,14,22),
        (5,10,6,3,10,-2,10,2,13,46,-24,-9,6),
        (1,9,5,-4,4,-2,8,3,12,28,-25,-39,-32),
        (0,10.5,2,0,1,-1,9,3,14,7,-22,-36,-56)]
    for frame,(run,h,pitch,twist,front,rear,x,y,z,yaw,up,lift,lag) in enumerate(poses,1):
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
        key('Root',T((0,-run,0)))
        hip=T((0,-run,h))
        key('Pelvis',hip)
        key('Spine',hip @ rot('X',pitch) @ T((0,0,3)))
        chest=world['Spine'] @ T((0,0,3)) @ rot('Z',twist)
        key('Chest',chest)
        key('Head',T(chest @ V((0,0,10.65))) @ rot('Z',twist*.35) @ rot('X',(-5,-6,-9,-10,-9,-7,-6,-5,-5,-5)[frame-1]))
        for side,s in [('L',1),('R',-1)]:
            top=chest @ V((4*s,0,2))
            a=chest @ V((6*s,0,2))
            key('Shoulder_'+side,bone_frame(top,a))
            end=V((x*s,-run-y,z+s*(1.4 if frame in (3,4) else .5)))
            if (end-a).length>11.98: end=a+(end-a).normalized()*11.98
            elbow=joint(a,end,(s*.55,1,-.45),6)
            key('UpperArm_'+side,bone_frame(a,elbow))
            key('Forearm_'+side,bone_frame(elbow,end))
            key('Hand_'+side,T(end) @ rot('Z',s*yaw) @ rot('X',-up))
            a=hip @ V((s*3,0,0))
            foot=V((s*4,-(front if s==1 else rear),1.9))
            knee=joint(a,foot,(s*.45,-1,0),6)
            key('Thigh_'+side,bone_frame(a,knee))
            key('Shin_'+side,bone_frame(knee,foot))
            key('Foot_'+side,T(foot) @ rot('Z',s*16))
            knot=chest @ V((s*2,3,3))
            for j,angle in enumerate((lift,lag),1):
                m=T(knot) @ rot('Z',-s*(12+6*j)-twist) @ rot('X',angle+s*4)
                key('Scarf_'+side+'.0'+str(j),m)
                knot=m @ V((0,8,0))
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
    rig.animation_data.action.name='cross-thrust'
    for curve in rig.animation_data.action.fcurves:
        for k in curve.keyframe_points:
            k.interpolation='BEZIER'
            k.handle_left_type=k.handle_right_type='AUTO_CLAMPED'

def slashes():
    for frame in (4,5,6):
        for s in (-1,1):
            for mat,w,offset in [('Red',4.6,0),('Flash',2.2,1.4)]:
                v,f=[],[]
                for i in range(33):
                    t=i/32
                    width=w*sin(pi*t)**.68*(.55 if frame==6 else 1)
                    for sign,zsign in ((-1,0),(0,1),(1,0),(0,-1)):
                        r=sign*width*.5+offset
                        height=zsign*width*.39
                        if frame==4:
                            p=(s*(2-4*t)+r,-14-23*t,15+s*(8-18*t)+height+2*t)
                        else:
                            angle=radians((0 if frame==5 else 50)+t*112)
                            radius=25+r
                            p=(s*radius*sin(angle),-radius*cos(angle),15+s*(1-4*t)+height)
                        v.append(p)
                    if i:
                        for k in range(4):
                            a,b=i*4+k,i*4+(k+1)%4
                            f.append((a-4,b-4,b,a))
                o=mesh('Thrust' if frame==4 else 'Crescent',v,f,mat,'Root',group=fx)
                for index in (frame-1,frame,frame+1):
                    o.hide_render=o.hide_viewport=index!=frame
                    for prop in ('hide_render','hide_viewport'): o.keyframe_insert(prop,frame=index)

def setup():
    global scene,rig
    assert bpy.app.background and not bpy.data.filepath, 'Build in a new background session'
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    for name in ('Rig',body,gear,fx,'Iso_Cameras'):
        scene.collection.children.link(bpy.data.collections.new(name))
    rig=obj('Rogue',bpy.data.armatures.new('Rogue'),'Rig')
    rig.data.display_type='STICK'
    skeleton()
    animate(bind=True)
    costume()
    animate()
    slashes()
    for d,angle in zip(directions,(-45,45,135,-135)):
        cam=obj(d,bpy.data.cameras.new(d),'Iso_Cameras')
        cam.data.type='ORTHO'
        cam.data.ortho_scale=96
        cam.matrix_world=T((0,0,22/sin(radians(PITCH)))) @ rot('Z',angle) @ rot('X',PITCH) @ T((0,0,150))
    sun=obj('Key',bpy.data.lights.new('Key','SUN'),'Iso_Cameras')
    sun.data.energy=3.4
    sun.data.use_shadow=False
    sun.parent=bpy.data.objects['se']
    sun.rotation_euler=(radians(-42),radians(-35),0)
    scene.camera=sun.parent
    scene['palette']=json.dumps(palette)
    scene.frame_start,scene.frame_end=1,10
    scene.frame_set(10)
    for i,title in enumerate(('Ready','Coil','Launch','Main','Offhand','Flare','Brake','Recoil','Settle','Idle'),1):
        scene.timeline_markers.new(title,frame=i)
    r=scene.render
    r.engine='BLENDER_EEVEE_NEXT'
    r.resolution_x=r.resolution_y=SIZE
    r.resolution_percentage=100
    r.fps=20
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
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/'rogue-rig.blend'))

def project(cam,point):
    p=world_to_camera_view(scene,cam,point)
    return round(SIZE*p.x,2),round(SIZE*(1-p.y),2),p.z

def socket(cam,slot):
    x,y,depth=project(cam,bpy.data.objects['Socket_Weapon_'+slot].matrix_world.translation)
    a,b,_=project(cam,bpy.data.objects['Tip_Weapon_'+slot].matrix_world.translation)
    chest=rig.matrix_world @ rig.pose.bones['Chest'].head
    angle=degrees(atan2(b-y,a-x)-atan2(-12,-1))%360
    return dict(x=x,y=y,angleDegrees=round(angle,2),flipX=False,visible=True,
                behindBody=depth>project(cam,chest)[2],bladeTip=dict(x=a,y=b))

def export(tmp):
    frames={}
    (tmp/'palette.json').write_text(json.dumps(palette))
    for d in directions:
        cam=scene.camera=bpy.data.objects[d]
        bpy.data.objects['Key'].parent=cam
        assert project(cam,V((0,0,0)))[:2]==(96,140)
        frames[d]={'main':[],'offhand':[]}
        for i in range(10):
            scene.frame_set(i+1)
            for key,slot in [('main','Main'),('offhand','Off')]:
                frames[d][key].append(socket(cam,slot))
            for layer in ('preview','body'):
                for group in (gear,fx):
                    bpy.data.collections[group].hide_render=layer=='body'
                scene.render.filepath=str(tmp/f'{layer}-{d}-{i}.png')
                bpy.ops.render.render(write_still=True)
    clip=dict(framesPerDirection=10,durationMs=times,playback='once',
              impactIndex=3,impactIndices=[3,4],impactSlots=['main','offhand'])
    (tmp/'poses.json').write_text(json.dumps(dict(frameSize=dict(width=SIZE,height=SIZE),groundAnchor=dict(x=96,y=140),clip=clip,frames=frames),indent=2))
    subprocess.run([sys.argv[sys.argv.index('--')+1],str(folder/'pack.py'),str(tmp)],check=True)

if bpy.data.filepath:
    scene=bpy.context.scene
    rig=bpy.data.objects['Rogue']
    palette=json.loads(scene['palette'])
else:
    setup()
with tempfile.TemporaryDirectory() as tmp:
    export(Path(tmp))
