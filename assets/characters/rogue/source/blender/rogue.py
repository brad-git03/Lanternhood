"""Pass --extend after the Python path to add missing actions to an existing rig.
Run in Blender 4.5 with -b --factory-startup -P rogue.py -- /path/to/python
Use -b rogue-rig.blend -P rogue.py -- /path/to/python to export edited poses.
The external Python needs Pillow. Frame units are world pixels."""
import bpy, sys, json, subprocess, tempfile
from pathlib import Path
from dataclasses import dataclass
from math import sin, cos, pi, radians, atan2, degrees, sqrt
from mathutils import Vector as V, Matrix as M
from bpy_extras.object_utils import world_to_camera_view

folder = Path(__file__).resolve().parent
directions = ('se','sw','nw','ne')
clips = {
    'cross-thrust': dict(framesPerDirection=10,durationMs=[50,45,45,55,55,50,50,50,50,55],
                         playback='once',impactIndex=3,impactIndices=[3,4],impactSlots=['main','offhand']),
    'walk': dict(framesPerDirection=8,durationMs=[75]*8,playback='loop'),
    'idle': dict(framesPerDirection=6,durationMs=[150,120,140,120,130,130],playback='loop'),
}
order=('idle','walk','attack','attack-off','twin-strike','backstab','fan-of-knives',
       'shadow-evade','sonic-slash','cross-thrust','death')
catalog=json.loads((folder/'../../modular/animation-and-equipment.json').read_text(encoding='utf8'))
for name in order:
    if name not in clips:
        clips[name]=catalog['clips'][name]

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

def costume():
    for name,palette in {
        'Wine':'3d131c 6b2430 943746','Scarf':'561422 98293b cd4950',
        'Trim':'6b222e a83d49 dc6462','Hide':'241714 3a2720 593a2c',
        'Boot':'160f15 281920 49292a','Hair':'1e1012 39201a 643827',
        'Copper':'583023 9a6544 c89062','Gold':'844827 d99550 ffd693',
        'Skin':'b96b47 f4ac76 ffd49b','Ink':'130d12 1c1016 2a1719',
        'Steel':'62738c 9aa9bc e6fbff','Edge':'b6cce2 e6fbff ffffff',
        'Flash':'ffdaca fff4db ffffff','Red':'bc1231 f32845 ff6662'
    }.items(): toon(name,palette)
    def head(name,mat,p,r,tilt=0):
        oval(name,'Head',mat,p,r,tilt)
    head('Cowl','Wine',(0,1,1),(9.6,9,9))
    head('Fold','Wine',(0,6,2),(7,6,6))
    head('Hood opening','Ink',(0,-4,0),(8.6,5.1,7.8))
    head('Brow','Skin',(0,-6.8,.2),(7.6,3.3,5.8))
    head('Veil','Wine',(0,-6,-3),(8,4.4,4.2))
    head('Mask seam','Scarf',(0,-7,-1.8),(7.5,3.6,1.1))
    head('Fringe','Hair',(0,-7,5),(7.7,3,2.7))
    head('Lock','Hair',(-1,-9.7,3.9),(1.5,.9,2.4),28)
    head('Hood brim','Wine',(0,-4.7,6.4),(8.7,5.4,3.6))
    oval('Collar','Chest','Scarf',(0,0,3.8),(8,6,3))
    oval('Doublet','Chest','Hide',(0,0,-.4),(6,4,5.6))
    oval('Tunic','Spine','Hide',(0,0,0),(5.6,4,4))
    oval('Hem','Pelvis','Wine',(0,0,0),(6,4.3,2.7))
    oval('Belt','Pelvis','Boot',(0,0,1.9),(6,4.6,1.6))
    oval('Clasp','Pelvis','Gold',(0,-4.5,2),(1.7,.7,1.45))
    oval('Baldric','Chest','Copper',(0,-4,0),(.85,.65,5),40)
    for side,s,slot in [('L',1,'Off'),('R',-1,'Main')]:
        head('Eye','Ink',(3.55*s,-9.55,.75),(1.25,.85,2))
        head('Glint','Flash',(3.55*s,-10.35,1.4),(.52,.4,.52))
        head('Brow line','Hair',(3.7*s,-9.45,2.25),(2.25,.75,.65),-16*s)
        head('Temple','Hair',(6*s,-8,2),(1.25,1.5,3.7),-12*s)
        head('Hood lapel','Wine',(7.4*s,-5.2,.5),(2.3,3.2,6.9),-12*s)
        head('Piping','Trim',(5*s,-8.2,5.3),(4,1.45,1.15),30*s)
        head('Cowl folds','Wine',(6*s,3,-1),(3.8,6.8,3),-20*s)
        for part,mat,y,r in [
            ('Thigh','Hide',3,2.8),('Shin','Boot',3,2.35),
            ('Shin','Copper',2,2.52),('UpperArm','Hide',3,2.2),
            ('UpperArm','Copper',.6,3.35),('UpperArm','Gold',1.9,3.05),
            ('Forearm','Boot',3,2.15),('Forearm','Copper',4.4,2.4)]:
            length=3.85 if mat in ('Hide','Boot') else (2.85 if y==.6 else .85)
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
        blade=mesh('Stiletto',[(0,-12,0),(-1.8,-3,0),(0,-3,1.25),(1.8,-3,0),(0,-3,-1.25)],
                   [(0,1,2),(0,2,3),(0,3,4),(0,4,1)],'Steel',hand,group=gear)
        blade.data.materials.append(bpy.data.materials['Edge'])
        for poly in blade.data.polygons: poly.material_index=poly.index%2
    # Tapered drape on the rear of the hood
    mesh('Hood point',[(-6,6,4),(0,6,8),(6,6,4),(0,7,-4),(0,15,3)],
         [(i,(i+1)%4,4) for i in range(4)],'Wine','Head')

# Foot travel is linear on the ground, then lifts through passing and up.
stride=(5.6,2.8,0,-2.8,-5.6,-3.6,.8,4.6)
bob=(0,-1.05,0,.85)
def walk_pose(i):
    phase=i*pi/4
    delayed=bob[(i-1)%4]
    return (0,10.4+bob[i%4],12-bob[i%4],9*cos(phase),
            stride[i],stride[(i+4)%8],8.8,2.5,13.3,12,-23,
            -23+delayed*7,-38+delayed*9+3*sin(phase))

def idle_pose(i):
    phase=i*pi/3
    breath=sin(phase)
    sway=1-cos(phase)
    return (0,10.5+.56*breath,2+1.6*sway,1.4*breath,1,-1,
            9+.3*breath,3+.35*sway,14+.55*breath,7+3*sway,-22+4*breath,
            -36+3*breath,-56+4*sin(phase)-2*sway)

# Hand targets: signed lateral, forward from pelvis, height, yaw, elevation.
# Negative yaw swings toward the main (right) side. Unused hand stays in guard.

@dataclass(frozen=True)
class Pose:
    main: tuple=(-9,3,13.5,-7,-22)
    off: tuple=(9,3,14.5,7,-22)
    run: float=0
    height: float=10.5
    pitch: float=2
    twist: float=0
    feet: tuple=(1,-1)
    scarf: tuple=(-36,-56)
    turn: float=0
    slide: float=0
    lean: float=0
    jump: float=0

guard=Pose()
draw=Pose((-13,-3,21,-72,41),(6,7,13,-9,-18),-1,8,15,-32,(4,-4),(-35,-47))
cut=Pose((-1,14,16,12,-17),(11,-1,15,48,-32),4,8,19,29,(8,-1),(-6,-21))
finish=Pose((4,10,10,74,-27),(12,-2,18,64,-20),4,8,16,43,(8,-1),(3,-6))
coil=Pose((-7,6,14,8,-32),(12,-4,13,83,-23),-1,8,14,39,(3,-5),(-29,-49))
reverse=Pose((-12,-1,14,-58,-29),(1,14,18,-9,17),4,9,16,-31,(0,9),(1,-18))
sweep=Pose((-10,-3,18,-67,8),(-5,9,22,-92,35),4,9,12,-51,(0,9),(9,0))
recover=Pose((-9,6,12,-14,-35),(10,3,15,25,-13),1,9,8,8,(4,-2),(-19,-29))
recoil=Pose((-10,2,14,-28,-22),(9,6,16,-17,3),1,9,7,-14,(0,4),(-16,-24))

sequences={
    'attack':[guard,draw,cut,finish,recover,guard],
    'attack-off':[guard,coil,reverse,sweep,recoil,guard],
    'twin-strike':[guard,draw,cut,finish,
        Pose((-6,7,11,44,-18),(14,-3,19,62,22),2,7,21,36,(6,-2),(-9,7)),
        reverse,recoil,guard],
    'backstab':[guard,
        Pose((-9,-2,17,-24,55),(8,6,7,14,-24),-3,6,33,-27,(3,-7),(-13,-31)),
        Pose((-9,7,24,19,-51),(13,-2,12,91,-21),8,8,22,10,(15,0),(8,-8)),
        Pose((-2,15,14,9,-53),(12,-4,15,102,-21),14,6,31,22,(20,5),(15,6)),
        Pose((-4,12,9,-24,-27),(14,0,13,72,-9),13,6,28,34,(20,4),(11,19)),
        Pose((-14,4,16,-79,9),(6,6,14,9,-28),9,8,13,-14,(16,2),(-4,10)),
        recover,guard],
    'fan-of-knives':[guard,
        Pose((-6,8,13,-24,-19),(5,7,11,62,-17),0,7,21,-19,(4,-4),(-27,-37),-32),
        Pose((-15,9,22,-52,8),(7,5,16,-32,-13),1,12,12,13,(4,-4),(4,-7),47,jump=3),
        Pose((-10,1,20,-94,8),(16,7,23,67,4),2,14,7,-12,(2,-4),(14,11),150,jump=5),
        Pose((-16,7,19,-68,-8),(13,-3,22,108,15),2,12,13,23,(4,-3),(8,18),254,jump=3),
        Pose((-12,2,10,-67,-24),(10,6,11,61,-19),2,7,24,19,(6,-2),(1,15),336),
        recover,guard],
    'shadow-evade':[guard,
        Pose((-12,3,10,-62,-9),(8,7,12,4,-35),-3,7,27,-24,(3,-8),(2,-9),slide=-9,lean=-26),
        Pose((-13,-1,11,-84,-9),(12,5,9,65,-15),-5,6,31,-12,(1,-10),(14,6),slide=-13,lean=-31),
        Pose((-10,1,13,-45,-35),(13,4,14,35,-16),-2,8,17,14,(3,-7),(1,14),slide=-7,lean=-8),
        recoil,guard],
    'sonic-slash':[guard,
        Pose((-3,14,21,10,18),(11,-2,12,54,-28),3,9,14,23,(7,-2),(-10,-24)),
        Pose((-12,1,19,-63,20),(2,14,11,-14,-17),5,7,24,-27,(8,0),(3,-12)),
        Pose((-1,14,15,23,2),(13,-2,20,74,28),6,8,18,32,(10,0),(9,5)),
        Pose((-12,-1,11,-61,-16),(3,14,21,-10,24),6,9,16,-23,(10,1),(-4,8)),
        Pose((-2,14,10,12,-19),(12,2,18,73,-3),6,7,27,25,(10,1),(12,-3)),
        Pose((-14,2,18,-78,3),(0,14,17,-76,9),5,9,17,-33,(8,0),(3,13)),guard],
    'death':[
        Pose((-12,1,17,-36,14),(12,3,18,46,18),-1,10,-13,7,(2,-2),(-31,-47)),
        Pose((-12,0,13,-57,-27),(9,5,13,37,-39),-4,8,-8,-19,(1,-7),(-38,-42),lean=-13),
        Pose((-11,3,7,-63,-12),(8,7,9,33,-18),-5,5,19,-18,(0,-10),(-22,-29),lean=-20),
        Pose((-12,1,3,-65,-2),(11,1,9,53,-15),-5,4,-14,-9,(1,-10),(-14,-11),lean=-32),
        Pose((-14,-5,3,-82,0),(12,-7,5,82,-6),-4,4,-58,-8,(5,3),(-13,-8),lean=-19),
        Pose((-14,-6,2.3,-109,0),(13,-9,2.3,76,0),-4,4,-72,0,(6,5),(-14,-3),lean=-10)]
}

def animate(action='cross-thrust',bind=False):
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
    walking=action=='walk'
    looping=clips[action]['playback']=='loop'
    if looping:
        pose=walk_pose if walking else idle_pose
        poses=[pose(i) for i in range(clips[action]['framesPerDirection'])]
        # One closing key for Blender's cyclic tangents, excluded from export.
        poses.append(poses[0])
    sequence=sequences.get(action)
    if sequence:
        poses=[(p.run,p.height,p.pitch,p.twist,*p.feet,0,0,0,0,0,*p.scarf) for p in sequence]
    assert len(poses)==clips[action]['framesPerDirection']+int(looping)
    if not bind:
        rig.animation_data_create().action=None
    for frame,(run,h,pitch,twist,front,rear,x,y,z,yaw,up,lift,lag) in enumerate(poses,1):
        i=frame-1
        pose=sequence[i] if sequence else None
        world={}
        def key(name,m):
            world[name]=m
            if bind: return
            b=rig.pose.bones[name]
            rest=b.bone.matrix_local
            if b.parent:
                m=b.parent.bone.matrix_local @ world[b.parent.name].inverted() @ m
            local=rest.inverted() @ m
            # Rotate and translate the whole solved pose around the stationary pivot.
            if name=='Root' and pose:
                local=T((pose.slide,0,0)) @ local @ rot('Z',pose.turn)
            q=local.to_quaternion()
            if name in last and q.dot(last[name])<0: q.negate()
            last[name]=q
            b.location=local.translation
            b.rotation_quaternion=q
            for prop in ('location','rotation_quaternion'):
                b.keyframe_insert(prop,frame=frame,group=name)
        key('Root',T((0,-run,0)))
        hip=T((0,-run,h))
        if walking:
            hip=T((.57*sin(i*pi/4),0,h)) @ rot('Z',-twist*.85)
        key('Pelvis',hip)
        spine=hip @ rot('Y',pose.lean) if pose and pose.lean else hip
        key('Spine',spine @ rot('X',pitch) @ T((0,0,3)))
        chest=world['Spine'] @ T((0,0,3)) @ rot('Z',twist)
        if walking:
            chest=chest @ rot('Z',twist*.85)
        key('Chest',chest)
        head=chest @ V((0,0,10))
        if walking:
            head.z+=bob[(i-1)%4]-bob[i%4]
        neck=rot('Y',pose.lean) if pose and pose.lean else M.Identity(4)
        nod=pitch-7 if action=='death' else -16+pitch*.08
        key('Head',T(head) @ neck @ rot('Z',twist*.35) @ rot('X',nod))
        for side,s in [('L',1),('R',-1)]:
            top=chest @ V((4*s,0,2))
            a=chest @ V((6*s,0,2))
            key('Shoulder_'+side,bone_frame(top,a))
            if pose:
                lateral,reach,level,angle,up=pose.main if s<0 else pose.off
                end=V((lateral,-run-reach,level))
                yaw=s*angle
            elif walking:
                swing=-s*cos(i*pi/4)
                end=V((x*s,-y-5.6*swing,z+1.2*swing*swing+.4*bob[i%4]))
            else:
                offset=1.4 if not looping and frame in (3,4) else .5
                end=V((x*s,-run-y,z+s*offset))
            if (end-a).length>11.98: end=a+(end-a).normalized()*11.98
            fallen=action=='death' and frame>=4
            elbow=joint(a,end,(s*.65,.7,.25) if fallen else (s*.55,1,-.45),6)
            key('UpperArm_'+side,bone_frame(a,elbow))
            key('Forearm_'+side,bone_frame(elbow,end))
            key('Hand_'+side,T(end) @ rot('Z',s*yaw) @ rot('X',-up))
            a=hip @ V((s*3,0,0))
            foot=V((s*4,-(front if s==1 else rear),1.9))
            roll=0
            if walking:
                step=(i+(4 if s<0 else 0))%8
                foot.x=3.2*s
                foot.z+=(.24,0,0,.08,.46,2.45,3.2,1.65)[step]
                roll=(-10,0,0,3,13,29,12,-8)[step]
            if pose:
                foot.z+=pose.jump
                if pose.slide:
                    foot.x-=pose.slide*(.65 if s>0 else .16)
            knee=joint(a,foot,(s*.45,-1,.45) if fallen else (s*.45,-1,0),6)
            key('Thigh_'+side,bone_frame(a,knee))
            key('Shin_'+side,bone_frame(knee,foot))
            key('Foot_'+side,T(foot) @ rot('Z',s*16) @ rot('X',roll))
            knot=chest @ V((s*2,3,3))
            for j,angle in enumerate((lift,lag),1):
                spread=54 if action=='fan-of-knives' and 3<=frame<=5 else 12+6*j
                incline=angle+s*4
                if fallen:
                    spread=49
                    incline=max(incline,degrees(atan2(1.25-knot.z,8)))
                m=T(knot) @ rot('Z',-s*spread-twist) @ rot('X',incline)
                key('Scarf_'+side+'.0'+str(j),m)
                knot=m @ V((0,8,0))
        if not bind:
            # Visibility follows the action even when swapping clips in the editor.
            rig['slash']=frame if action=='cross-thrust' and frame in (4,5,6) else 0
            rig.keyframe_insert(data_path='["slash"]',frame=frame,group='Effects')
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
            k.interpolation='CONSTANT' if curve.data_path=='["slash"]' else 'BEZIER'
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
                for prop in ('hide_render','hide_viewport'):
                    driver=o.driver_add(prop).driver
                    var=driver.variables.new()
                    var.name='slash'
                    var.targets[0].id=rig
                    var.targets[0].data_path='["slash"]'
                    driver.expression=f'slash != {frame}'

# Blade cross sections: distance from grip, lateral offset, half-width, ridge height.
# Each weapon ends at the existing 12 px socket tip. The left hand mirrors the curve.
weapons={
    'crypt-steel-stiletto':('Gunmetal','Honed','Iron',4.5,[
        (2.5,0,1.25,.92),(4,0,1.1,.82),(10,0,.68,.52),(12,0,0,0)]),
    'frostglass-shivs':('Glacier','Rime','Steel',3.2,[
        (2.5,0,1.7,1.25),(4.6,.1,2.28,1.55),(5.2,-.4,1.42,1.32),
        (7.2,0,1.8,1.3),(10,.25,.9,.7),(12,0,0,0)]),
    'nightshade-assassin-blades':('Obsidian','Amethyst','Obsidian',3.9,[
        (2.4,0,1.5,1),(5,1,2.4,1.5),(8,2.35,1.9,1.36),(10,1.85,1,.8),(12,0,0,0)]),
    'sunscar-curved-kris':('Sunsteel','Sunfire','Bronze',3.7,[
        (2.5,0,1.75,1.12),(4,1.05,1.65,1.2),(6,-.84,1.42,1.12),
        (8,.92,1.21,1),(10,-.45,.9,.68),(12,0,0,0)]),
    'venomfang-twin-daggers':('Fang','Venom','Iron',3.3,[
        (2.4,0,1.65,1.1),(4.5,1.1,1.9,1.27),(7,1.95,1.52,1.23),
        (9.6,1.65,1.25,.85),(12,0,0,0)])
}

def equip_meshes():
    for name,steps in {
        'Gunmetal':'48505f 8997ac bccad5','Honed':'8f9eaf bdcbdc eff6ff',
        'Iron':'161721 33313b 525466','Glacier':'2580bd 4fb8e8 a6f0ff',
        'Rime':'4fb8e8 a6f0ff ffffff','Obsidian':'1a0e2c 2d1a3d 6f3ba8',
        'Amethyst':'6f3ba8 ad65f8 d58cff','Sunsteel':'794024 b8732a e8b24c',
        'Sunfire':'d98932 e8b24c fff0b3','Bronze':'3e2316 704124 ad7040',
        'Fang':'141d20 25302a 536655','Venom':'3ed16b 7bea74 b4ff8a'
    }.items():
        if name not in bpy.data.materials:
            toon(name,steps)
    for wid,(core,edge,guard_mat,span,profile) in weapons.items():
        group='Weapon_'+wid
        if group in bpy.data.collections:
            continue
        collection=bpy.data.collections.new(group)
        scene.collection.children.link(collection)
        collection.hide_render=collection.hide_viewport=True
        for hand,sign in [('Hand_R',1),('Hand_L',-1)]:
            oval('Wrap',hand,'Boot',(0,0,0),(1,3.5,1),group=group)
            oval('Quillons',hand,guard_mat,(0,-2.5,0),(span,.85,1),group=group)
            oval('Pommel',hand,guard_mat,(0,3,0),(1.22,1.05,1.22),group=group)
            oval('Inlay',hand,edge,(0,-2.65,0),(1.12,.95,1.32),group=group)
            vertices,faces=[],[]
            # Facets on both sides keep the cutting edge visible through a spin.
            ring=[(-1,0),(-.56,.65),(0,1),(.56,.65),(1,0),(.56,-.65),(0,-1),(-.56,-.65)]
            for y,x,w,h in profile[:-1]:
                vertices.extend((sign*(x+u*w),-y,v*h) for u,v in ring)
            tip=len(vertices)
            vertices.append((0,-profile[-1][0],0))
            for i in range(tip):
                j=i-i%8+(i+1)%8
                face=(i,j,j+8,i+8) if i+8<tip else (i,j,tip)
                faces.append(face if sign>0 else face[::-1])
            blade=mesh(wid,vertices,faces,core,hand,group=group)
            blade.data.materials.append(bpy.data.materials[edge])
            for poly in blade.data.polygons:
                poly.material_index=int(poly.index%8 in (0,3,4,7))

def align_guard():
    # Preserve the approved attack keys after the opening guard.
    idle=bpy.data.actions['idle']
    for curve in bpy.data.actions['cross-thrust'].fcurves:
        source=idle.fcurves.find(curve.data_path,index=curve.array_index)
        if source:
            curve.keyframe_points[0].co.y=source.evaluate(1)
            curve.update()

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
    for action in clips:
        animate(action)
    rig.animation_data.action=bpy.data.actions['cross-thrust']
    slashes()
    equip_meshes()
    align_guard()
    for d,angle in zip(directions,(-45,45,135,-135)):
        cam=obj(d,bpy.data.cameras.new(d),'Iso_Cameras')
        cam.data.type='ORTHO'
        cam.data.ortho_scale=96
        cam.matrix_world=T((0,0,22/cos(pi/6))) @ rot('Z',angle) @ rot('X',60) @ T((0,0,150))
    sun=obj('Key',bpy.data.lights.new('Key','SUN'),'Iso_Cameras')
    sun.data.energy=3.4
    sun.data.use_shadow=False
    sun.parent=bpy.data.objects['se']
    sun.rotation_euler=(radians(-42),radians(-35),0)
    scene.camera=sun.parent
    scene.frame_start,scene.frame_end=1,10
    scene.frame_set(10)
    for i,title in enumerate(('Ready','Coil','Launch','Main','Offhand','Flare','Brake','Recoil','Settle','Idle'),1):
        scene.timeline_markers.new(title,frame=i)
    r=scene.render
    r.engine='BLENDER_EEVEE_NEXT'
    r.resolution_x=r.resolution_y=96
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
    return round(96*p.x,2),round(96*(1-p.y),2),p.z

def socket(cam,slot):
    x,y,depth=project(cam,bpy.data.objects['Socket_Weapon_'+slot].matrix_world.translation)
    a,b,_=project(cam,bpy.data.objects['Tip_Weapon_'+slot].matrix_world.translation)
    chest=rig.matrix_world @ rig.pose.bones['Chest'].head
    angle=degrees(atan2(b-y,a-x)-atan2(-12,-1))%360
    return dict(x=x,y=y,angleDegrees=round(angle,2),flipX=False,visible=True,
                behindBody=depth>project(cam,chest)[2],bladeTip=dict(x=a,y=b))

def render_layer(layer,action,path):
    overlay=layer not in ('body','preview')
    selected='Weapon_'+layer if layer in weapons else gear
    collections=bpy.data.collections
    for group in [gear]+['Weapon_'+wid for wid in weapons]:
        col=collections[group]
        col.hide_render=layer=='body' or group!=selected
        col.hide_viewport=col.hide_render
    collections[fx].hide_render=layer!='preview' or action!='cross-thrust'
    body_layer=bpy.context.view_layer.layer_collection.children[body]
    body_layer.holdout=overlay
    scene.render.filepath=str(path)
    try:
        bpy.ops.render.render(write_still=True)
    finally:
        body_layer.holdout=False

def export(tmp,action,clip,cache):
    rig.animation_data.action=bpy.data.actions[action]
    frames={}
    for d in directions:
        cam=scene.camera=bpy.data.objects[d]
        bpy.data.objects['Key'].parent=cam
        frames[d]={'main':[],'offhand':[]}
        for i in range(clip['framesPerDirection']):
            # The last weapon pass hid the default collection. Its socket
            # empties must evaluate again before reading their world matrices.
            bpy.data.collections[gear].hide_viewport=False
            scene.frame_set(i+1)
            if clip['playback']=='loop':
                assert all(o.hide_render for o in bpy.data.collections[fx].objects)
                assert project(cam,rig.pose.bones['Root'].head)[:2]==(48,70)
            for key,slot in [('main','Main'),('offhand','Off')]:
                frames[d][key].append(socket(cam,slot))
            # Identical guard poses recur on many clips. Reuse the same pixels.
            pose=tuple(tuple(v for row in b.matrix for v in row) for b in rig.pose.bones)
            for layer in ('body','preview','hand-gear',*weapons):
                key=(d,layer,pose,rig['slash'] if layer=='preview' else 0)
                path=tmp/f'{layer}-{d}-{i}.png'
                if key in cache:
                    path.write_bytes(cache[key])
                else:
                    render_layer(layer,action,path)
                    cache[key]=path.read_bytes()
    (tmp/'poses.json').write_text(json.dumps(dict(clip=clip,frames=frames),indent=2))
    subprocess.run([sys.argv[sys.argv.index('--')+1],str(folder/'pack.py'),str(tmp),action,*weapons],check=True)

if bpy.data.filepath:
    scene=bpy.context.scene
    rig=bpy.data.objects['Rogue']
    if '--extend' in sys.argv:
        original=rig.animation_data.action
        for name in sequences:
            if name not in bpy.data.actions:
                animate(name)
        equip_meshes()
        align_guard()
        rig.animation_data.action=original
        scene.frame_set(scene.frame_current)
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/'rogue-rig.blend'))
else:
    setup()
with tempfile.TemporaryDirectory() as tmp:
    cache={}
    for name in order:
        assert bpy.data.actions[name].use_fake_user
        export(Path(tmp),name,clips[name],cache)
    subprocess.run([sys.argv[sys.argv.index('--')+1],str(folder/'pack.py'),tmp,'showcase',*order,'--weapons',*weapons],check=True)
