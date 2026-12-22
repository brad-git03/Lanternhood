"""Blender 4.5: blender -b --factory-startup -P fencer_v2.py -- python"""
import bpy, sys, json, tempfile, subprocess
import numpy as np
from pathlib import Path
from math import sin, cos, pi, radians
from mathutils import Vector as V, Matrix as M
from bpy_extras.object_utils import world_to_camera_view

folder = Path(__file__).resolve().parent
sys.path.insert(0, str(folder.parents[4]/'tools'/'lantern_sprites'))
import build_rig as base
from build_rig import obj, T, rot, body, oval, rod, loft, attach, bone_frame, joint, mesh, toon

clips = {'idle':[180,150,170,150,170,150], 'walk':[72]*8,
         'piercing-lunge':[75,80,65,65,75,80,85,90,95]}
angles = dict(zip(('se','sw','nw','ne'),(-45,45,135,-135)))
weapon = 'Swept Rapier'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
for group in (body,weapon,'Studio'):
    scene.collection.children.link(bpy.data.collections.new(group))
palette = dict(
    navy='1f2942 32436b 516ba3', silk='33416d 577dc0 91b4e5',
    gold='b88228 f2c45a fff1a0', skin='c1775b f3ae7c ffdca5',
    hair='462232 883839 ce6335', amber='743037 c0552d ffaa49',
    shade='351928 622637 a44533', wine='58132e a8203d e84146',
    velvet='430e29 781438 b3274a', linen='878baa c8d8eb ffffff',
    pants='19182b 343144 514960', leather='241424 482533 794136',
    steel='8293b5 c8d8eb ffffff', blue='2b6bd4 2b6bd4 66b2ff')
for name,steps in palette.items():
    toon(name,steps)

# Character faces -Y. Solve two-link limbs from hand and foot targets.
def pose(action,i):
    walk = action=='walk'
    phase = 2*pi*i/len(clips[action])
    swing = sin(phase)
    thrust = [0,-.13,.35,1,.93,.7,.35,.1,0][i] if action=='piercing-lunge' else 0
    bob = -.85*abs(swing) if walk else .48*swing if action=='idle' else 0
    hip = V((0,-8*thrust,16+bob-4*thrust))
    chest = T(hip) @ rot('X',4+31*thrust+4*walk) @ rot('Z',10+24*thrust)
    neck = chest @ V((0,0,16))
    head = T(neck) @ rot('X',-2) @ M.Diagonal((.94,.92,.86,1))
    cape = chest @ T((5,1,13)) @ rot('X',18+9*swing+23*thrust+12*walk)
    bones = dict(Chest=chest,Head=head,Hair=head @ rot('X',2*swing+walk*3*cos(phase)),
                 **{'Cape.01':cape,'Cape.02':cape @ T((0,0,-8)) @ rot('X',9*cos(phase)+12)})
    for s,side in ((-1,'R'),(1,'L')):
        start = hip+V((s*2,s*1.3,0))
        foot = V((s*(2.6 if walk else 1),s*(7*swing if walk else 6)+(-13 if s<0 else 3)*thrust,
                  2+(max(0,-s*cos(phase))*3 if walk else 0)))
        knee = joint(start,foot,(s*.45,-1,0),7.8)
        shoulder = chest @ V((s*5,0,12))
        if s<0:
            hand = V((-6,-13-2*walk,23+bob-2*walk)).lerp(V((-3,-36,23)),thrust)
            turn = rot('X',-19+17*walk+19*thrust)
        else:
            hand = V((2,8+walk*swing,20+bob)).lerp(V((7,4,24)),thrust)
            turn = M.Identity(4)
        elbow = joint(shoulder,hand,(s*.6,.25,-1),7)
        for label,a,b,length in [('Thigh',start,knee,8),('Boot',knee,foot,8),
                                  ('Sleeve',shoulder,elbow,7),('Arm',elbow,hand,7)]:
            bones[label+'_'+side] = bone_frame(a,b) @ M.Diagonal((1,(b-a).length/length,1,1))
        bones['Foot_'+side] = T(foot) @ rot('Z',s*15)
        bones['Hand_'+side] = T(hand) @ turn
    return bones

rig = base.rig = obj('Fencer v2',bpy.data.armatures.new('Fencer'),'Studio')
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,m in pose('idle',0).items():
    bone = rig.data.edit_bones.new(name)
    bone.head = m.translation
    bone.tail = m @ V((0,3,0))
    if name=='Cape.02':
        bone.parent = rig.data.edit_bones['Cape.01']
bpy.ops.object.mode_set(mode='OBJECT')
rig.animation_data_create()
for action,timing in clips.items():
    act = bpy.data.actions.new(action)
    act.use_fake_user = True
    act['durationMs'] = timing
    act['playback'] = 'once' if action=='piercing-lunge' else 'loop'
    if action=='piercing-lunge':
        act['impactIndex'] = 3
        act.pose_markers.new('Impact').frame = 4
    rig.animation_data.action = act
    for i in range(len(timing)):
        matrices = pose(action,i)
        for name,m in matrices.items():
            p = rig.pose.bones[name]
            rest = p.bone.matrix_local
            if p.parent:
                m = p.parent.bone.matrix_local @ matrices[p.parent.name].inverted() @ m
            p.matrix_basis = rest.inverted() @ m
            for key in ('location','rotation_quaternion','scale'):
                p.keyframe_insert(key,frame=i+1)
    for fc in act.fcurves:
        for k in fc.keyframe_points:
            k.interpolation = 'CONSTANT'

def vertical(label,b,mat,sections):
    attach(loft(label,b,sections,mat),b,rot('X',90))

def strand(b,mat,a,bend,end,r):
    # Faceted swept diamonds taper to a sharp point.
    axis = (V(end)-V(a)).normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    verts = [V(c)+d*w for c,w in [(a,r*.7),(bend,r),(end,.03)]
             for d in (u,v,-u,-v)]
    mesh('Lock',verts,[(j+k,j+(k+1)%4,j+4+(k+1)%4,j+4+k)
                       for j in (0,4) for k in range(4)],mat,b)

oval('Jaw','Head','skin',(0,-.6,6),(6.3,5.8,6))
oval('Crop','Hair','shade',(0,1,9),(7.1,6,6))
for j in range(12):
    t = j*pi/6
    x,y = cos(t),sin(t)
    strand('Hair',['hair','amber','hair','shade'][j%4],(-2,0,13),
           (5*x,5*y+1,12),(9*x+2,9*y+3,8+2*(j%3)),2.85)
for j,x in enumerate((-6,-4,-2,1,4,6)):
    strand('Hair','amber' if j in (1,4) else 'hair',(2,-1,14),
           (x,-4.7+abs(x)*.34,11.8),(x-2,-7+abs(x)*.48,7.6+j%3),2.2)
for s in (-1,1):
    oval('Ear','Head','skin',(6*s,0,5),(1.1,1.4,1.7))
    oval('Iris','Head','blue',(3.4*s,-5.25,5.8),(.55,.32,1.1))
    strand('Hair','hair',(4*s,-2,12),(6*s,-3,8),(5*s,-4.3,3),1.9)
    for j in range(3):
        strand('Hair','shade' if j==1 else 'hair',(2*s,3,12),
               ((5-j)*s,5,7),((9-j*3)*s,7+j,2+j%2),2.8)
strand('Hair','amber',(-3,-3,11),(0,0,14),(6,5,15.6),2.5)

b='Chest'
vertical('Doublet',b,'navy',[(-3,5,3,0),(3,3.7,2.8,0),(12,5.7,3.7,0),(14,4,3,0)])
vertical('Belt',b,'leather',[(1,4.6,3.5,0),(3.2,4.5,3.3,0)])
oval('Buckle',b,'gold',(0,-3.4,2),(1.6,.5,1.2))
vertical('Collar',b,'silk',[(13,4,3,0),(16,4.5,3.6,0)])
for s in (-1,1):
    rod('Braid',b,'gold',(4*s,-2.4,14),(0,-3.85,8),.58)
    rod('Hem',b,'gold',(4.6*s,-1,-3),(1*s,-3,1),.55)
    for z in (4,6,8):
        oval('Button',b,'gold',(s*1.6,-3.1,z),(.64,.6,.65))
for j in range(3):
    oval('Jabot',b,'linen',(0,-4,14-1.65*j),(2.4-.41*j,1.25,1.5))
oval('Brooch',b,'blue',(0,-5.2,14),(1,.6,1))
for bone,w in [('Cape.01',3.5),('Cape.02',5)]:
    vertical('Mantle',bone,'wine',[(-8,w+1.5,2,-1),(-4,w+1,2,0),(0,w,2,0)])
    for x in (-1,1):
        rod('Fold',bone,'velvet',(x*w*.55,1.6,0),(x*w*.8,2.6,-8),.8)
vertical('Cape hem','Cape.02','gold',[(-7.9,6.6,2.2,-1),(-7.1,6.4,2.2,-1)])
oval('Cape clasp',b,'gold',(5,-2,13),(1.6,1,1.6))
for side in ('L','R'):
    for part,mat,sections in [
        ('Thigh','pants',[(0,2.4),(4,2.2),(8,1.8)]),
        ('Boot','leather',[(-1,2.5),(2,2.35),(6,1.65),(8,2)]),
        ('Boot','gold',[(.2,2.6),(1.15,2.5)]),
        ('Boot','gold',[(6,2),(6.8,2)]),
        ('Sleeve','wine' if side=='L' else 'navy',[(-2,2),(1,3),(4,2.5),(7,1.65)]),
        ('Sleeve','gold',[(2,3),(3,2.9)]),
        ('Arm','navy',[(-1,1.8),(6,1.7)]),
        ('Arm','gold',[(4,2),(5,2)]),
        ('Arm','linen',[(5,1.85),(6.5,2.35)])]:
        loft(part,part+'_'+side,[(y,r,r,0) for y,r in sections],mat)
    oval('Toe','Foot_'+side,'leather',(0,-1,-.5),(2.1,3.7,1.55))
    oval('Glove','Hand_'+side,'leather',(0,0,0),(1.7,2.1,1.8))

b='Hand_R'
rod('Grip',b,'leather',(0,4,0),(0,-3,0),.8,weapon)
oval('Pommel',b,'gold',(0,4,0),(1,1,1),group=weapon)
rod('Quillons',b,'gold',(0,-3,-4),(0,-3,4),.72,weapon)
for s in (-1,1):
    path=[(0,3,0),(2*s,1,2*s),(3*s,-2,3*s),(s,-5,s),(0,-6,0)]
    for a,c in zip(path,path[1:]):
        rod('Basket',b,'gold',a,c,.72,weapon)
oval('Bell',b,'gold',(0,-4,0),(2.5,1.6,2.5),group=weapon)
base.point('Blade',b,'steel',(0,-5,0),(0,-24.5,0),1.26,weapon)
rod('Edge',b,'linen',(0,-5,.72),(0,-24.5,0),.49,weapon)

for d,angle in angles.items():
    cam=obj(d,bpy.data.cameras.new(d),'Studio')
    cam.data.type='ORTHO'
    cam.data.ortho_scale=96
    cam.matrix_world=T((0,0,28/cos(radians(16)))) @ rot('Z',angle) @ rot('X',74) @ T((0,0,150))
sun=obj('Key',bpy.data.lights.new('Key','SUN'),'Studio')
sun.data.energy=3.5
sun.data.use_shadow=False
scene.camera=sun.parent=bpy.data.objects['se']
sun.rotation_euler=(radians(-42),radians(-35),0)
scene.frame_end=6
rig.animation_data.action=bpy.data.actions['idle']
scene.frame_set(1)
r=scene.render
r.engine='BLENDER_EEVEE_NEXT'
r.resolution_x=r.resolution_y=96
r.resolution_percentage=100
r.fps=8
r.film_transparent=True
r.dither_intensity=0
r.use_motion_blur=False
r.filter_size=.01
scene.eevee.taa_render_samples=1
scene.view_settings.view_transform='Standard'
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        view=area.spaces.active
        view.region_3d.view_perspective='CAMERA'
        view.region_3d.view_camera_zoom=35
        view.overlay.show_overlays=False
        view.shading.color_type='MATERIAL'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'fencer-v2-rig.blend'))

def region(o):
    b=o.parent_bone
    if b.startswith('Cape') or b=='Sleeve_L': return 3
    if b=='Head': return 1
    if b=='Hair': return 2
    if o.name.startswith(('Belt','Buckle')): return 4
    if b.startswith(('Thigh','Boot','Foot')): return 5 if b.endswith('L') else 6
    if b=='Hand_R' and o.users_collection[0].name==weapon: return 8
    return 7

def export(tmp):
    groups=[body,weapon]
    batches=[base.batch(g,36) for g in groups]
    stage=obj('Atlas',bpy.data.cameras.new('Atlas'),'Studio')
    stage.data.type='ORTHO'
    stage.location=(0,0,150)
    scene.camera=sun.parent=stage
    for k in range(1,9):
        mat=bpy.data.materials.new('ID'+str(k))
        mat.use_nodes=True
        n=mat.node_tree.nodes
        em=n.new('ShaderNodeEmission')
        em.inputs[0].default_value=base.color('%02x0000'%(k*25))
        mat.node_tree.links.new(em.outputs[0],n.get('Material Output').inputs[0])
    for name,timing in clips.items():
        rig.animation_data.action=bpy.data.actions[name]
        count=len(timing)
        views=[]
        eyes=[]
        r.resolution_x=r.resolution_y=96
        for i in range(count):
            scene.frame_set(i+1)
            matrices={o:np.array(o.matrix_world) for parts,_ in batches for o in parts}
            for row,d in enumerate(angles):
                cam=bpy.data.objects[d]
                view=T(((i-(count-1)/2)*96,(1.5-row)*96,150)) @ cam.matrix_world.inverted()
                views.append((np.array(view),matrices))
                if row<2:
                    for s in (-1,1):
                        pt=view @ rig.pose.bones['Head'].matrix @ V((s*3.4,-5.25,5.8))
                        eyes.append([int(pt.x+count*48),int(192-pt.y),s])
        for _,update in batches: update(views)
        r.resolution_x,r.resolution_y=count*96,384
        stage.data.ortho_scale=count*96
        for ids in (False,True):
            for g,(parts,_) in zip(groups,batches):
                slots=bpy.data.objects['Atlas '+g].data.materials
                for j,o in enumerate(parts):
                    slots[j]=bpy.data.materials['ID'+str(region(o))] if ids else o.data.materials[0]
            for key in ('preview','body'):
                bpy.data.collections[weapon].hide_render=key=='body'
                r.filepath=str(tmp/(name+'-'+key+('-id' if ids else '')+'.png'))
                bpy.ops.render.render(write_still=True)
        data=dict(frameSize=[96,96],groundAnchor=[48,76],rowOrder=list(angles),
                  durationMs=timing,playback='loop' if name!='piercing-lunge' else 'once',eyes=eyes)
        if name=='piercing-lunge': data['impactIndex']=3
        (tmp/(name+'.json')).write_text(json.dumps(data))

with tempfile.TemporaryDirectory() as tmp:

    export(Path(tmp))
    if '--' in sys.argv:
        subprocess.run([sys.argv[-1],str(folder/'pack_v2.py'),tmp],check=True)





