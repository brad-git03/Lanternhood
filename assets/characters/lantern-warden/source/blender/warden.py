"""Blender 4.5: blender -b --factory-startup -P warden.py -- python
Re-export edits: blender -b warden-rig.blend -P warden.py -- python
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
shield='Shield_LanternGuard'
clips={
    'idle':dict(playback='loop',durationMs=[150,130,140,130,140,130]),
    'walk':dict(playback='loop',durationMs=[75]*8),
    'attack':dict(playback='once',durationMs=[100]*5,impactIndex=2),
    'tempered-strike':dict(playback='once',durationMs=[90,120,210,80,100,140,100],cue=dict(type='impact',index=4)),
    'sweeping-cut':dict(playback='once',durationMs=[80,120,90,85,95,130,95],cue=dict(type='impact',index=3)),
    'lantern-guard':dict(playback='once',durationMs=[70,90,200,100,140,90],cue=dict(type='guard-ready',index=2)),
    'death':dict(playback='hold-last',durationMs=[100,100,100,100,0])
}
for spec in clips.values():
    spec['framesPerDirection']=len(spec['durationMs'])

# Core, edge, fuller, guard, and width at successive blade stations.
swords={
    'default':('Copper','Brass','Bronze','Bronze',[1.7,1.85,1.65,1.3]),
    'watchmans-shortsword':('Steel','Silver','Plate','Brass',[1.65,1.85,1.6,1.35]),
    'wick-iron-bastard-sword':('Iron','Steel','Wick','Iron',[2.15,2.4,2,1.7]),
    'emberglass-blade':('Obsidian','Lava','Wick','Bronze',[2.15,2.75,1.85,1.5]),
    'frostbite-gladius':('Ice','Frost','Steel','Silver',[2.2,1.65,2.25,1.65]),
    'mire-tempered-broadblade':('Moss','Verdigris','Bronze','Bronze',[2.3,2.6,2.7,2.3]),
    'sovereigns-beacon-blade':('Gold','Beacon','Amber','Gold',[2.7,2,1.85,1.5])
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
    add('Plume.01','Head',(0,0,36),6)
    add('Plume.02','Plume.01',(0,6,36),7)
    for side,s in [('L',1),('R',-1)]:
        add('Cape_'+side+'.01','Chest',(s*2,3,21),8)
        add('Cape_'+side+'.02','Cape_'+side+'.01',(s*2,11,21),8)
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
        'Plate':'2a2830 4d4a57 7f7a8c','Rim':'423d4c 756f80 b5aebb',
        'Iron':'16151c 312f3a 514e5c','Coal':'110e14 1d1b23 302b34',
        'Copper':'6e331c a6522e d67b4d','Bronze':'46261c 85482d b86d36',
        'Teal':'143840 266370 4796a6','Deep':'0b242c 17434d 2b7580',
        'Amber':'e09a2b ffd966 fff3a1','Brass':'794821 c48940 ffda84',
        'Steel':'424450 888997 c0c8d4','Silver':'8295aa cad8e5 f7ffff',
        'Obsidian':'1b1320 472434 804032','Lava':'bc3820 ff7424 ffb14b',
        'Wick':'fa6418 ffb137 fff6a3','Ice':'155284 258abd 6acef7',
        'Frost':'71d9fe b9f5ff ffffff','Moss':'292b22 4a5040 788051',
        'Verdigris':'667342 aaba77 e1e6aa','Gold':'a35d26 e6a036 ffdb67',
        'Beacon':'ffc14a ffe88f fffff0'
    }.items(): toon(name,steps)
    # A curved wraparound slit keeps the visor legible on the two diagonals.
    def band(name,r,low,high,mat,arc=79):
        verts,faces=[],[]
        for i in range(25):
            a=radians(arc*(i/12-1))
            for z in (low,high):
                verts.append((r*sin(a),-r*cos(a),z+.75*abs(sin(a))))
            if i: faces.append((2*i-2,2*i,2*i+1,2*i-1))
        mesh(name,verts,faces,mat,'Head')
    oval('Helm','Head','Plate',(0,0,.5),(8.65,8,8))
    oval('Gorget','Head','Iron',(0,-.5,-4.4),(7.5,7,3.3))
    band('Visor recess',8.8,-3.5,1.5,'Coal')
    band('Lantern slit',9,-2.45,-.38,'Amber',67)
    band('Bright core',9.05,-1.95,-.85,'Beacon',34)
    band('Brow ridge',9.1,.1,1.42,'Rim')
    band('Chin plate',8.55,-5.1,-3.25,'Plate',69)
    oval('Comb','Head','Iron',(0,-.2,2.1),(1.35,8.4,6.9))
    oval('Crest mount','Head','Brass',(0,-2.4,8),(2,2,1.6))
    loft('Horsehair','Plume.01',[(-1,1.2,.8,0),(2,2.35,2,0),(5,2.75,2.55,0),(6.8,2.5,1.9,0)],'Copper')
    loft('Plume taper','Plume.02',[(-1,2.52,2,0),(3,2,1.85,0),(5,1.5,1.3,-.4),(9.6,.15,.2,-1.6)],'Copper')
    oval('Breastplate','Chest','Plate',(0,-.25,-.7),(6.5,4.85,5))
    oval('Fauld','Spine','Plate',(0,0,0),(6,4.35,3))
    oval('Belt','Pelvis','Coal',(0,0,1.65),(6.3,4.5,1.35))
    oval('Clasp','Pelvis','Brass',(0,-4.4,1.65),(1.55,.5,1.2))
    oval('Tassets','Pelvis','Iron',(0,0,-.2),(6.2,4,2.2))
    oval('Mantle','Chest','Deep',(0,0,3.5),(8.3,6.6,3.3))
    oval('Cowl','Chest','Teal',(0,-.6,4.3),(8.4,6.9,2.7))
    for side,s in [('L',1),('R',-1)]:
        oval('Hinge','Head','Rim',(8.35*s,-.5,.1),(.8,2,2))
        oval('Rivet','Head','Brass',(9*s,-.5,.1),(.55,1,1))
        loft('Cape fold','Cape_'+side+'.01',[(-1,2.8,.85,0),(3,3.3,1.45,0),(9,4,1.1,0)],'Teal')
        b='Cape_'+side+'.02'
        loft('Cape fall',b,[(-1,4,1.1,0),(4,4.3,.95,0),(6,3.6,.45,0)],'Teal')
        for k in range(-1,2):
            length=7.6+sin(k*4+s)
            mesh('Torn hem',[(k*2.4-1.6,4,0),(k*2.4+1.6,4,0),(k*2.9,length,0)],
                 [(0,1,2)],'Teal',b)
        for part,mat,y,w,l in [
            ('Thigh','Plate',3,2.8,3.65),('Shin','Iron',3,2.5,3.55),
            ('Shin','Plate',1.8,2.75,2.2),('UpperArm','Iron',3,2.4,3.6),
            ('UpperArm','Plate',.8,3.8,3.25),('UpperArm','Rim',2.25,3.6,.72),
            ('Forearm','Plate',3,2.6,3.75),('Forearm','Rim',2,2.76,.8)]:
            oval(part+mat,part+'_'+side,mat,(0,y,0),(w,l,w))
        oval('Sabatons','Foot_'+side,'Plate',(0,-.65,0),(2.55,3.1,1.65))
        oval('Sole','Foot_'+side,'Iron',(0,-.7,-.7),(2.6,3.15,1.05))
        oval('Gauntlet','Hand_'+side,'Iron',(0,0,0),(2.5,2.55,2.5))
        oval('Knuckles','Hand_'+side,'Plate',(0,0,1),(2.42,2.3,1.78))
    for name,bone,pos in [('Socket_Sword','Hand_R',(0,0,0)),('Tip_Sword','Hand_R',(0,-17,0)),
                          ('Socket_Shield','Hand_L',(0,-2,0))]:
        e=attach(obj(name,None,'Rig'),bone,T(pos))
        e.empty_display_size=.7

def equipment():
    for wid,(core,edge,fuller,guard,widths) in swords.items():
        group='Weapon_'+wid
        hand='Hand_R'
        oval('Leather grip',hand,'Coal',(0,0,0),(1,4,1),group=group)
        oval('Pommel',hand,guard,(0,4,0),(1.36,1.3,1.36),group=group)
        oval('Crossguard',hand,guard,(0,-3.2,0),(4.2,1,1.48),group=group)
        oval('Seal',hand,fuller,(0,-3.5,0),(1.4,1.2,1.6),group=group)
        if core=='Gold':
            for s in (-1,1):
                oval('Wing',hand,guard,(3.4*s,-4.35,0),(.86,2.1,.75),group=group)
        # Double bevels and a central strip on both faces.
        ring=[(-1,0),(-.64,.62),(-.25,1),(.25,1),(.64,.62),(1,0),
              (.64,-.62),(.25,-1),(-.25,-1),(-.64,-.62)]
        vertices=[]
        for y,w in zip((3.25,6,11,14.5),widths):
            vertices.extend((x*w,-y,z*1.35) for x,z in ring)
        vertices.append((0,-17,0))
        faces=[]
        for i in range(40):
            j=i-i%10+(i+1)%10
            faces.append((i,j,j+10,i+10) if i<30 else (i,j,40))
        blade=mesh(wid,vertices,faces,core,hand,group=group)
        for mat in (edge,fuller): blade.data.materials.append(bpy.data.materials[mat])
        for poly in blade.data.polygons: poly.material_index=(1,0,2,0,1)[poly.index%5]
        if core=='Obsidian':
            for s in (-1,1):
                mesh('Glass shard',[(0,-6,1),(0,-6,-1),(s*3.25,-9,0),(0,-12,0)],
                     [(0,1,2),(0,2,3),(1,3,2)],'Lava',hand,group=group)
    for name,mat,p,r in [('Shield_LanternGuard','Bronze',(0,-2,0),(7,1.4,8)),
                          ('Boss','Teal',(0,-3,0),(5.9,1,6.8)),
                          ('Sun','Brass',(0,-4,0),(3,.8,3.5)),
                          ('Light','Amber',(0,-4.7,0),(1.3,.45,2.3))]:
        o=oval(name,'Hand_L',mat,p,r,group=shield)
        for prop in ('hide_render','hide_viewport'):
            driver=o.driver_add(prop).driver
            var=driver.variables.new()
            var.name='brace'
            var.targets[0].id=rig
            var.targets[0].data_path='["brace"]'
            driver.expression='brace < 0.5'

@dataclass(frozen=True)
class Pose:
    # Hand targets: lateral, forward, height, blade yaw and elevation.
    sword: tuple=(-8,3,15,-100,-10)
    off: tuple=(8,4,16)
    hip: float=12
    pitch: float=5
    twist: float=0
    feet: tuple=(0,0)
    cape: tuple=(-48,-63)
    plume: tuple=(11,-36)
    lean: float=0

guard=Pose()
wind=Pose((-10,-3,22,-112,34),(6,7,17),11,9,-32,(3,-2),(-42,-54),(19,-27))
hit=Pose((-2,11,17,6,-14),(10,0,16),10,21,25,(4,-2),(-19,-32),(1,-17))
finish=Pose((4,5,13,134,-12),(11,-2,17),10,17,41,(4,-2),(-15,-21),(1,-27))
brace=Pose((-9,-2,15,-88,11),(4,11,20),10,13,2,(3,-3),(-35,-49),(17,-26))
raise_shield=Pose((-8,0,15,-93,1),(7,7,16),11,9,0,(2,-2),(-42,-58))
actions={
    'attack':[guard,wind,hit,finish,guard],
    'tempered-strike':[guard,wind,
        Pose((-13,0,25,-94,72),(5,7,20),11,-4,-18,(3,-2),(-43,-49),(5,-43)),
        Pose((-8,6,24,-43,48),(7,6,19),12,6,0,(3,-2),(-36,-46),(3,-40)),
        Pose((-3,11,18,4,-21),(10,-1,14),9,27,25,(4,-3),(-10,-18),(-6,-24)),
        Pose((-4,10,12,9,-5),(11,1,12),8,26,26,(4,-3),(-21,-10),(7,-10)),guard],
    'sweeping-cut':[guard,
        Pose((-6,0,13,-157,8),(6,7,17),10,12,-42,(3,-3),(-34,-47)),
        Pose((-8,4,16,-83,1),(8,4,15),11,13,-20,(3,-3),(-20,-32),(8,-25)),
        Pose((0,10,16,9,0),(10,-2,17),10,19,27,(3,-3),(-8,-17),(4,-18)),
        Pose((5,7,15,100,-3),(10,-3,19),11,12,57,(3,-3),(-12,-4),(8,-19)),
        Pose((3,6,15,119,9),(9,1,17),11,8,31,(2,-2),(-29,-19)),guard],
    'lantern-guard':[guard,raise_shield,brace,brace,raise_shield,guard],
    'death':[
        Pose((-11,1,18,-102,12),(11,1,19),11,-10,9,(1,-1),(-40,-45),(17,-28)),
        Pose((-10,4,13,-88,1),(8,6,11),8,17,-7,(3,-3),(-24,-34),(8,-31),-8),
        Pose((-10,3,11,-88,10),(9,7,10),7,30,4,(3,-4),(-16,-20),(9,-25),-25),
        Pose((-10,3,11,-90,6),(8,9,8),8,21,8,(4,-5),(-8,-6),(6,-21),-48),
        Pose((-10,2,10,-101,3),(7,8,8),8,3,0,(4,-6),(7,7),(7,-23),-70)]
}

def cyclic_pose(action,i):
    if action=='idle':
        t=i*pi/3
        b=sin(t)
        return Pose((-8,3+.4*b,15+.6*b,-100+4*b,-10+4*b),(8,4,16+.6*b),
                    12+.55*b,5+1.2*b,1.5*b,cape=(-48+4*b,-63+4*(1-cos(t))),
                    plume=(11+4*b,-36+5*(1-cos(t))))
    t=i*pi/4
    stride=(4,2,0,-2,-4,-3,0,3)
    bob=(0,-.9,0,.85)
    delay=bob[(i-1)%4]
    return Pose((-8,2+4*cos(t),15+.6*cos(t),-94+6*cos(t),-7+4*cos(t)),
                (8,2-4*cos(t),16+.8*cos(t)),12+bob[i%4],9-bob[i%4],8*cos(t),
                (stride[i],stride[(i+4)%8]),(-34+6*delay,-48+7*delay),
                (11+6*delay,-32+8*delay))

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
        shift=(0,0,0,3,6.6)[i] if falling else 0
        hip=T((shift,0,p.hip)) @ rot('Z',-p.twist*.7 if walk else 0)
        key('Pelvis',hip)
        spine=T((shift,0,p.hip)) @ rot('Y',p.lean) @ rot('X',p.pitch) @ T((0,0,3))
        key('Spine',spine)
        chest=spine @ T((0,0,3)) @ rot('Z',p.twist)
        key('Chest',chest)
        center=chest @ V((0,0,10))
        if walk: center.z+=(.85,0,-.9,0)[i%4]-(0,-.9,0,.85)[i%4]
        head=T(center) @ rot('Y',p.lean) @ rot('Z',p.twist*.43) @ rot('X',(p.pitch*.94 if i<3 else -22) if falling else -9)
        key('Head',head)
        crest=head @ V((0,-2.65,8.95))
        for j,angle in enumerate(p.plume,1):
            m=T(crest) @ rot('Z',p.twist*.52) @ rot('X',angle+(14 if j==1 else 0))
            key('Plume.0'+str(j),m)
            crest=m @ V((0,6,0))
        for side,s in [('L',1),('R',-1)]:
            a=chest @ V((6*s,0,2))
            key('Shoulder_'+side,bone_frame(chest @ V((4*s,0,2)),a))
            x,y,z,yaw,up=p.sword if s<0 else (*p.off,0,0)
            end=V((x,-y,z))
            if (end-a).length>11.98: end=a+(end-a).normalized()*11.98
            elbow=joint(a,end,(s*.6,1,.3 if falling else -.35),6)
            key('UpperArm_'+side,bone_frame(a,elbow))
            key('Forearm_'+side,bone_frame(elbow,end))
            key('Hand_'+side,T(end) @ rot('Z',yaw) @ rot('X',-up))
            a=hip @ V((s*3,0,0))
            step=(i+(4 if s<0 else 0))%8
            travel=p.feet[0 if s>0 else 1]
            rise=(0,0,0,.2,.45,2.2,2.8,1.5)[step] if walk else 0
            roll=(-8,0,0,4,12,22,11,-6)[step] if walk else 0
            width=4.5 if action=='lantern-guard' and i in (2,3) else 3.85
            foot=V((s*width+shift*1.35,-travel,4.45+rise+.34*max(0,abs(travel)-1)))
            foot.z+=shift*.45
            knee=joint(a,foot,(s*.55,-1,.3 if falling else 0),6)
            key('Thigh_'+side,bone_frame(a,knee))
            key('Shin_'+side,bone_frame(knee,foot))
            key('Foot_'+side,T(foot) @ rot('Z',s*12) @ rot('X',roll))
            knot=chest @ V((s*2.4,3,3))
            for j,angle in enumerate(p.cape,1):
                m=T(knot) @ rot('Z',-s*10-p.twist*.7) @ rot('X',angle+s*3)
                key('Cape_'+side+'.0'+str(j),m)
                knot=m @ V((0,8,0))
        if not bind:
            rig['brace']=int(action=='lantern-guard' and 0<i<n-1)
            rig.keyframe_insert(data_path='["brace"]',frame=frame,group='Shield')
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
            k.interpolation='CONSTANT' if curve.data_path=='["brace"]' else 'BEZIER'
            k.handle_left_type=k.handle_right_type='AUTO_CLAMPED'

def setup():
    global scene,rig
    assert bpy.app.background and not bpy.data.filepath, 'Build in a new background session'
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    for name in ('Rig',body,shield,'Iso_Cameras',*('Weapon_'+wid for wid in swords)):
        scene.collection.children.link(bpy.data.collections.new(name))
    rig=obj('Warden',bpy.data.armatures.new('Warden'),'Rig')
    rig.data.display_type='STICK'
    skeleton()
    animate(bind=True)
    costume()
    equipment()
    for wid in swords:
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
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/'warden-rig.blend'))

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
    for wid in swords:
        bpy.data.collections['Weapon_'+wid].hide_viewport=False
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


def grips(cam,d,action):
    def socket(name):
        x,y,z=project(cam,bpy.data.objects[name].matrix_world.translation)
        chest=rig.matrix_world @ rig.pose.bones['Chest'].head
        return dict(x=x,y=y,flipX=False,behindBody=z>project(cam,chest)[2])
    sword=socket('Socket_Sword')
    x,y,_=project(cam,bpy.data.objects['Tip_Sword'].matrix_world.translation)
    sword.update(angleDegrees=round(degrees(atan2(y-sword['y'],x-sword['x'])),2),
                 bladeTip=dict(x=x,y=y))
    if 'cue' not in clips[action]: return sword
    guard=None
    if rig['brace']:
        guard=socket('Socket_Shield')
        guard['flipX']=d in ('sw','ne')
    return dict(sword=sword,shield=guard)

def render(layer,path):
    overlay=layer in swords
    for wid in swords:
        col=bpy.data.collections['Weapon_'+wid]
        col.hide_render=col.hide_viewport=wid!=('default' if layer=='preview' else layer)
    bpy.data.collections[shield].hide_render=layer!='preview'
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
                  groundAnchor=dict(x=24,y=45),clip=clip,frames={})
        for d in directions:
            cam=scene.camera=bpy.data.objects[d]
            bpy.data.objects['Key'].parent=cam
            data['frames'][d]=[]
            for i in range(clip['framesPerDirection']):
                scene.frame_set(i+1)
                assert project(cam,V((0,0,0)))[:2]==(24,45)
                data['frames'][d].append(grips(cam,d,action))
                pose=tuple(tuple(x for row in b.matrix for x in row) for b in rig.pose.bones)
                for layer in ('preview','body',*list(swords)[1:]):
                    key=(d,layer,pose,rig['brace'])
                    path=dest/f'{layer}-{d}-{i}.png'
                    if key in cache:
                        path.write_bytes(cache[key])
                    else:
                        render(layer,path)
                        cache[key]=path.read_bytes()
        (dest/'poses.json').write_text(json.dumps(data,indent=2))
    subprocess.run([sys.argv[sys.argv.index('--')+1],str(folder/'pack.py'),str(tmp),
                    *clips,'--weapons',*list(swords)[1:]],check=True)

if bpy.data.filepath:
    scene=bpy.context.scene
    rig=bpy.data.objects['Warden']
else:
    setup()
if '--check' in sys.argv:
    check()
elif '--raw' in sys.argv:
    export(Path(sys.argv[sys.argv.index('--raw')+1]))
else:
    with tempfile.TemporaryDirectory() as tmp:
        export(Path(tmp))
