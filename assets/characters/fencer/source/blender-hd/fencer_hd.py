"""Blender 4.5: blender -b --factory-startup -P fencer_hd.py -- python"""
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
palette=dict(
    cobalt='101446 1837a1 295ae1', navy='100d30 1d205b 343c82',
    shadow='15102c 221737 34254f', ink='140f26 1b122f 241633',
    gold='c16b17 ffb320 ffe563', light='f69214 ffdf54 fffbd0',
    white='b4b0ca e7e8ff ffffff', silver='8989ad b9bddf e0e4fc',
    hair='8c83a6 d3cee1 fffaff', hair2='686284 b7b2cf eaeaf9',
    skin='eea270 ffd496 ffe4be', blush='a9463b db7657 f99b70',
    azure='0030a3 008fff 42eeff', ice='45bfff a7ffff ffffff',
    iris='1645ab 1645ab 1645ab', glint='ffffff ffffff ffffff')
for name,steps in palette.items():
    toon(name,steps)

# Character faces -Y. Solve two-link limbs from hand and foot targets.
def pose(action,i):
    walk = action=='walk'
    phase = 2*pi*i/len(clips[action])
    swing = sin(phase)
    thrust = [0,-.13,.35,1,.93,.7,.35,.1,0][i] if action=='piercing-lunge' else 0
    bob = -.85*abs(swing) if walk else .48*swing if action=='idle' else 0
    hip = V((0,-8*thrust,19+bob-5*thrust))
    chest = T(hip) @ rot('X',4+31*thrust+4*walk) @ rot('Z',4+32*thrust)
    neck = chest @ V((0,0,14))
    head = T(neck) @ rot('X',-2) @ M.Diagonal((.91,.91,.94,1))
    cape = chest @ T((2.5,2.2,11)) @ rot('X',20+7*swing+10*thrust+12*walk)
    bones = dict(Chest=chest,Head=head,Hair=head @ rot('X',2*swing+walk*3*cos(phase)),
                 **{'Cape.01':cape,'Cape.02':cape @ T((0,0,-8)) @ rot('X',9*cos(phase)+12)})
    for s,side in ((-1,'R'),(1,'L')):
        start = hip+V((s*2,s*1.3,0))
        foot = V((s*(3.6 if walk else 7.6-6.8*thrust),s*(8*swing if walk else .65)+(-19 if s<0 else 7.5)*thrust,
                  2.5+(max(0,-s*cos(phase))*3 if walk else 0)))
        knee = joint(start,foot,(s*.45,-1,0),9.15)
        shoulder = chest @ V((s*5,0,11))
        if s<0:
            hand = V((-10+walk,-8-2*walk,22+bob+2*walk)).lerp(V((-3,-35,25)),thrust)
            turn = rot('X',24-12*walk-24*thrust)
        else:
            hand = V((11,-1+walk*swing*5,19+bob)).lerp(V((7,4,26)),thrust)
            turn = M.Identity(4)
        elbow = joint(shoulder,hand,(s*.6,.25,-1),7)
        for label,a,b,length in [('Thigh',start,knee,8),('Boot',knee,foot,8),
                                  ('Sleeve',shoulder,elbow,7),('Arm',elbow,hand,7)]:
            bones[label+'_'+side] = bone_frame(a,b) @ M.Diagonal((1,(b-a).length/length,1,1))
        bones['Foot_'+side] = T(foot) @ rot('Z',s*15)
        bones['Hand_'+side] = T(hand) @ turn
    return bones

rig = base.rig = obj('Fencer HD',bpy.data.armatures.new('Fencer'),'Studio')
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


# Raised enamel panels. The ridge divides light and dark facets.
def plate(b,mat,pts,rise=(0,-.3,0),group=body):
    center=sum(map(V,pts),V())/len(pts)+V(rise)
    mesh('Enamel',pts+[center],[(i,(i+1)%len(pts),len(pts)) for i in range(len(pts))],
         mat,b,group=group)

def gem(b,x,y,z,w,h,mat='azure'):
    for factor,m,off in [(1.24,'gold',0),(1.09,'light',.19),(1,mat,.33)]:
        plate(b,m,[(x+factor*w*u,y-off,z+factor*h*v)
                   for u,v in [(0,-1),(1,0),(0,1),(-1,0)]],(0,-.36,0))

# Angular jaw, broad cheeks and a shallow face plane.
b='Head'
vertical('Face',b,'skin',[(0,.4,.45,3),(.65,2.4,2.3,1.9),(2,4.35,4.1,1),
                           (3.4,5.45,5.1,.4),(6,5.85,5.45,.25),(9,5.5,5,0),(12,3,3,0)])
# Eye decals wrap around each cheek in the head's local coordinates.
def decal(points,mat,depth,s):
    def pos(x,z):
        x*=.91
        return (x*s,-5.76+.091*x*x+max(0,3.6-z)*.18-depth*.65,z)
    mid=np.mean(points,axis=0)
    verts=[pos(*mid)]
    for i,a in enumerate(points):
        c=points[(i+1)%len(points)]
        for t in (0,.25,.5,.75):
            verts.append(pos(a[0]*(1-t)+c[0]*t,a[1]*(1-t)+c[1]*t))
    mesh('Expression',verts,[(0,i,i%(len(verts)-1)+1) for i in range(1,len(verts))],mat,b)

def disk(x,z,w,h,mat,d,s):
    decal([(x+w*cos(j*pi/10),z+h*sin(j*pi/10)) for j in range(20)],mat,d,s)

for s in (-1,1):
    oval('Ear',b,'skin',(5.45*s,0,4.1),(.82,1,1.65))
    decal([(1,5.28),(2.8,5.9),(4.75,5.82),(4.38,4.04),(3.6,3.28),(2,3.24),(1.3,4)],'glint',.08,s)
    for args in [(2.84,4.62,1.23,1.55,'ink',.22),(2.84,4.56,1.07,1.36,'iris',.31),
                 (2.84,4.05,.98,.79,'azure',.38),(2.84,4.88,.69,1,'ink',.45),
                 (2.42,5.28,.36,.36,'glint',.53),(3.34,3.86,.21,.21,'glint',.55)]:
        disk(*args,s)
    decal([(.75,5.05),(2.4,6.13),(4.1,6.38),(5.3,6.05),(4.55,5.88),
           (4.12,4.47),(4.06,5.7),(2.6,5.64)],'ink',.6,s)
    decal([(.66,6.1),(3.9,7.63),(4.8,7.3),(3.85,7.2)],'shadow',.22,s)
    decal([(3.57,2.97),(4.19,3.16),(4.3,3.05)],'blush',.12,s)
plate(b,'blush',[(-.26,-5.55,2.93),(0,-5.89,2.53),(.29,-5.55,2.78)],(0,0,0))
plate(b,'shadow',[(-.87,-5.34,1.66),(.2,-5.36,1.57),(.86,-5.41,1.84),(.15,-5.4,1.76)],(0,0,0))

# Swept locks with variable width, pointed ends and a central spine.
def lock(path,widths,across,mat):
    verts=[]
    for i,(c,w) in enumerate(zip(path,widths)):
        u=V(across).normalized()
        v=(V(path[min(i+1,len(path)-1)])-V(path[max(i-1,0)])).cross(u).normalized()
        verts.extend(V(c)+w*d for d in (u,v*.55,-u,-v*.55))
    mesh('Silver tuft',verts,[(j+k,j+(k+1)%4,j+4+(k+1)%4,j+4+k)
         for j in range(0,len(verts)-4,4) for k in range(4)],mat,'Hair')

oval('Crown','Hair','hair2',(0,1.05,8.65),(6.65,6.13,6.13))
for i in range(15):
    t=i*2*pi/15
    x,y=cos(t),sin(t)
    lock([(-1,1,14.6),(4*x,1+4*y,13.6),(6.1*x,1+5.55*y,10.6),
          (7.2*x-1,1+6.7*y,6.4+i%3)], [.5,2,2.13,.025],(-y,x,0),
          'hair2' if i%3==0 else 'hair')
    if y>-.1:
        lock([(4*x,4*y,10),(5.9*x,5.4*y+1,7),(5.3*x,5*y+1,4),
              (6*x-1,6*y+2,1+i%3)], [1.5,2.24,1.85,.02],(-y,x,0),'hair2' if i%2 else 'hair')
for i,x in enumerate([-5,-3,-1,1,3,5]):
    lock([(1,-1,14.4),(x*.5,-4.3,12.83),(x,-6.1+.082*x*x,10),
          (x-1.45,-6.3+.09*(x-1.45)**2,6.3+i%3)], [.5,1.75,1.82,.01],(1,.16*x,0),'hair')
for s in (-1,1):
    lock([(5*s,-2,10),(5.9*s,-3.3,6.5),(5.6*s,-3.2,4.4),(4.74*s,-3.9,1.15)],
         [1.4,1.39,1,.01],(.65,s,0),'hair2')
lock([(-1,1,14),(0,0,15.65),(2,.4,16.47),(3.4,1,16.2)],[1,.8,.46,.01],(0,1,0),'hair')
# Winged coronet
for s in (-1,1):
    def wing(mat,coords,offset=0):
        plate('Head',mat,[(x*s,y+offset,z) for x,y,z in coords])
    wing('cobalt',[(0,-7.35,6.45),(0,-7.56,9.4),(5,-5.94,8.7),(7,-3,10),
                   (7.3,-2,7.15),(5,-5.4,6.8)])
    wing('gold',[(5.3,-5.86,7.1),(7.5,-3.8,11),(9,1,15),(8,.3,8.5),(7,-2,6.25)])
    wing('cobalt',[(5.3,-6,8.3),(6.7,-4.7,12.8),(9,1,17.6),(8.34,-.8,10.9),(7.6,-3.2,8.65)])
    wing('white',[(6.7,-4.76,12.8),(9,1,17.6),(8.34,-.9,11.1)])
    wing('light',[(2,-7.58,7.25),(5,-6.3,7.7),(6.4,-5,9.05),(5,-6.26,8.16)])
    wing('cobalt',[(5,-5.7,7.3),(7.2,-3.4,7.86),(6.9,-3.2,3.7),(4.4,-4.7,.8),(5.7,-4.2,4.2)])
    wing('white',[(6.48,-4.3,6.9),(6.79,-3.87,4),(5.2,-4.8,2.18)])
gem('Head',0,-7.7,8.46,1.84,2.46,'gold')
oval('Gleam','Head','glint',(-.25,-8.52,9.15),(.62,.24,.78))

b='Chest'
vertical('Tunic',b,'navy',[(-2,4.4,3,0),(3,3.3,2.65,0),(10,5.44,3.2,0),(12,4,2.4,0)])
vertical('Gorget',b,'cobalt',[(10,3,2.6,0),(14,3.5,3,0)])
vertical('Sash',b,'gold',[(1.2,4.16,3.16,0),(2.84,4,3,0)])
vertical('Belt',b,'white',[(1.55,4.22,3.25,0),(2.56,4.1,3.18,0)])
for s,side in ((-1,'R'),(1,'L')):
    def panel(mat,pts,off=0):
        plate(b,mat,[(s*x,y+off,z) for x,y,z in pts])
    panel('white',[(0,-3.36,2),(4,-2,4),(5,-1.9,11),(0,-3.5,10)])
    panel('cobalt',[(0,-3.86,3.4),(4.9,-2.7,9.6),(4.6,-2.6,12),(0,-4,6)])
    panel('gold',[(0,-4,4),(5,-2.83,10),(4.6,-3,10.4),(0,-4,4.6)])
    panel('white',[(0,-4.3,6),(4.6,-2.94,12),(2.6,-3,13.8),(0,-3.7,11)])
    panel('cobalt',[(1,-3.3,1.4),(4.46,-2,2.4),(7,-2.4,-3.74),(3,-3.6,-3)])
    panel('gold',[(2,-3.6,1.3),(4.2,-2.4,2),(6.37,-2.86,-2.8),(3.6,-3.74,-2.36)])
    panel('white',[(2.3,-3.68,1.08),(4,-2.69,1.6),(5.77,-3.2,-2.3),(3.8,-3.9,-2.1)])
    # Domed shoulder and swept edge
    oval('Spaulder',b,'cobalt',(s*5.53,0,10.93),(3.55,3.85,2.88))
    panel('gold',[(3,-2.44,12),(5,-3.1,14.6),(8,-2,13.25),(9.66,-1,9.5),(6,-4,11)])
    panel('white',[(3,-2.66,12),(5,-3.3,14.25),(7.8,-2.3,13.03),(9,-1.7,10.5),(6,-4.28,11.4)])
    panel('light',[(5,-3.52,14.76),(8,-2.65,13.5),(9,-1.9,11.8),(7.6,-2.89,12.95)])
    # Layered vanes wrap the back of the shoulder.
    panel('gold',[(3.3,2.5,11.8),(5,3,14.3),(8,2.8,13),(9.7,1,9.4),(6,4,11)])
    panel('white',[(3.6,2.8,12),(5,3.35,13.95),(7.8,3.16,12.77),(9,1.84,10.26),(6,4.31,11.4)])
    for mat,u in [('gold',1),('white',.82),('cobalt',.54)]:
        plate(b,mat,[(s*(9.16+(1-u)*.86),y*u,11+z*u)
            for y,z in [(0,2.9),(-2.84,.46),(0,-1.87),(2.86,.46)]],(s*.29,0,0))
    for part,mat,sections in [
        ('Thigh','navy',[(-1,2.55),(3,2.3),(8.6,1.93)]),
        ('Boot','cobalt',[(-1,2.27),(4,2.6),(8.5,2.39)]),
        ('Boot','gold',[(.7,2.55),(1.44,2.84)]),
        ('Boot','white',[(1.4,2.86),(2.2,3.05),(5.4,2.66)]),
        ('Boot','gold',[(5.15,2.77),(5.8,2.68)]),
        ('Sleeve','navy',[(-.5,2),(2,2.22),(7.55,1.58)]),
        ('Arm','shadow',[(-1,1.55),(7,1.8)]),
        ('Arm','gold',[(.85,2.57),(1.4,2.64)]),
        ('Arm','cobalt',[(1.36,2.7),(3.6,2.36),(5.6,2.07)]),
        ('Arm','white',[(4.25,2.54),(6,2.26)]),
        ('Arm','gold',[(5.87,2.29),(6.28,2.19)])]:
        loft(part,part+'_'+side,[(y,r,r,0) for y,r in sections],mat)
    f='Foot_'+side
    vertical('Sole',f,'navy',[(-2.53,3.29,4.68,1.24),(-1.82,3.36,4.78,1.24)])
    vertical('Toe cap',f,'gold',[(-1.84,3.4,4.8,1.24),(-.83,3.42,4.77,1.22),(.66,3,4,1)])
    vertical('Sabatons',f,'white',[(-.87,3.37,4.89,1.27),(.43,3.26,4.32,1.1),(1.8,2.66,2.8,.19)])
    vertical('Instep',f,'cobalt',[(.28,3.29,4.5,1),(2.67,2.88,2.79,0)])
    gem(f,0,-5.53,.17,.98,.94,'gold')
    oval('Ankle',f,'gold',(s*3,-.87,1.4),(.66,1.67,1.65))
    plate(f,'light',[(s*3,-2,1),(s*4,-1,4),(s*4.54,2,6.34),(s*3,1,1)])
    for m,u in [('gold',1),('white',.79),('cobalt',.43)]:
        plate(f,m,[(x*u,3.25+(1-u)*.58,.1+z*u)
            for x,z in [(0,2),(-2.17,0),(0,-1.76),(2.17,0)]],(0,.21,0))
    h='Hand_'+side
    oval('Fist',h,'navy',(0,0,0),(2.35,2.65,2.36))
    for k in range(4):
        oval('Finger',h,'shadow',((k-1.5)*.92,-1.43,-.6),(.62,1.23,1.35))
    oval('Thumb',h,'navy',(-s*1.7,-1.7,.27),(1.02,1.26,1.27))
gem(b,0,-4.42,9.37,1.32,1.87,'cobalt')
gem(b,0,-3.65,2.15,1.22,1.14,'gold')
plate(b,'white',[(0,-3.86,1.43),(1.72,-3.6,0),(0,-4,-2.4),(-1.72,-3.6,0)])
for j in (1,2):
    bone='Cape.0'+str(j)
    for s in (-1,1):
        x=(2.7 if j==1 else 3.51)*s
        plate(bone,'cobalt',[(0,.3,0),(x,0,0),(x*1.3,0,-8),(0,.3,-8)],(0,.48,0))
        rod('Piping',bone,'gold',(x,0,0),(x*1.3,0,-8),.195)
    if j==2:
        for m,u in [('gold',1),('white',.78),('cobalt',.45)]:
            plate(bone,m,[(x*u,1.18+(1-u)*.3,-4+z*u)
                  for x,z in [(0,3),(-1.74,0),(0,-3),(1.74,0)]],(0,.1,0))

# Gilded swept hilt with a faceted double-edged blade.
b='Hand_R'
rod('Grip',b,'shadow',(0,4,0),(0,-4,0),.69,weapon)
oval('Pommel',b,'gold',(0,4,0),(.94,1,.94),group=weapon)
for s in (-1,1):
    path=[(0,3,0),(2.9*s,1,2*s),(3*s,-2,3*s),(s,-5,s),(0,-6,0)]
    for a,c in zip(path,path[1:]):
        rod('Basket',b,'gold',a,c,.38,weapon)
    for m,size in [('gold',1),('cobalt',.73)]:
        plate(b,m,[(-.38*size, -4+y*size, z*s*size) for y,z in
             [(2,0),(1,3),(-2,5.4),(-1,2),(-4,0)]],(-.5,0,0),weapon)
    for mat,w,x in [('white',1.36,0),('cobalt',.87,.12),('light',.26,.24)]:
        plate(b,mat,[(x*s,-5,0),(x*s,-8,w),(x*s,-25*w/1.36-1,0),(x*s,-8,-w)],(.29*s,0,0),weapon)
    oval('Cabochon',b,'gold',(s*1.14,-4,0),(.64,1.6,1.6),group=weapon)
    oval('Sapphire',b,'azure',(s*1.56,-4,0),(.6,1.07,1.07),group=weapon)
turnaround={'Front':0,'Quarter':-26,'Rear':180,'Guard':32}
for d,angle in {**angles,**turnaround}.items():
    cam=obj(d,bpy.data.cameras.new(d),'Studio')
    cam.data.type='ORTHO'
    cam.data.ortho_scale=96
    pitch=84 if d in turnaround else 74
    cam.matrix_world=T((0,0,28/sin(radians(pitch)))) @ rot('Z',angle) @ rot('X',pitch) @ T((0,0,150))
sun=obj('Key',bpy.data.lights.new('Key','SUN'),'Studio')
sun.data.energy=4.1
sun.data.use_shadow=False
scene.camera=sun.parent=bpy.data.objects['se']
sun.rotation_euler=(radians(-42),radians(-35),0)
fill=obj('Bounce',bpy.data.lights.new('Bounce','SUN'),'Studio')
fill.data.energy=1.16
fill.data.use_shadow=False
fill.parent=sun.parent
fill.rotation_euler=(radians(28),radians(45),0)
scene.frame_end=6
rig.animation_data.action=bpy.data.actions['idle']
scene.frame_set(1)
r=scene.render
r.engine='BLENDER_EEVEE_NEXT'
r.resolution_x=r.resolution_y=672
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
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'fencer-hd-rig.blend'))

def region(o):
    b=o.parent_bone
    if b.startswith('Cape'): return 3
    if b=='Head': return 1
    if b=='Hair': return 2
    if o.name.startswith(('Belt','Buckle')): return 4
    if b.startswith(('Thigh','Boot','Foot')): return 5 if b.endswith('L') else 6
    if b=='Hand_R' and o.users_collection[0].name==weapon: return 8
    if b.startswith(('Arm','Sleeve','Hand')): return 9
    return 7

def export(tmp):
    groups=[body,weapon]
    batches=[base.batch(g,36) for g in groups]
    stage=obj('Atlas',bpy.data.cameras.new('Atlas'),'Studio')
    stage.data.type='ORTHO'
    stage.location=(0,0,150)
    scene.camera=fill.parent=sun.parent=stage
    for k in range(1,10):
        mat=bpy.data.materials.new('ID'+str(k))
        mat.use_nodes=True
        n=mat.node_tree.nodes
        em=n.new('ShaderNodeEmission')
        em.inputs[0].default_value=base.color('%02x0000'%(k*25))
        mat.node_tree.links.new(em.outputs[0],n.get('Material Output').inputs[0])
    for name,timing in {**clips,'turnaround':[180]}.items():
        rig.animation_data.action=bpy.data.actions[name if name in clips else "idle"]
        count=len(timing)
        views=[]

        r.resolution_x=r.resolution_y=672
        for i in range(count):
            scene.frame_set(i+1)
            matrices={o:np.array(o.matrix_world) for parts,_ in batches for o in parts}
            for row,d in enumerate(angles if name in clips else turnaround):
                cam=bpy.data.objects[d]
                view=T(((i-(count-1)/2)*96,(1.5-row)*96,150)) @ cam.matrix_world.inverted()
                views.append((np.array(view),matrices))
        for _,update in batches: update(views)
        r.resolution_x,r.resolution_y=count*672,2688
        stage.data.ortho_scale=max(4,count)*96
        for ids in (False,True):
            for g,(parts,_) in zip(groups,batches):
                slots=bpy.data.objects['Atlas '+g].data.materials
                for j,o in enumerate(parts):
                    slots[j]=bpy.data.materials['ID'+str(region(o))] if ids else o.data.materials[0]
            for key in ('preview','body'):
                if name=='turnaround' and key=='body': continue
                bpy.data.collections[weapon].hide_render=key=='body'
                r.filepath=str(tmp/(name+'-'+key+('-id' if ids else '')+'.png'))
                bpy.ops.render.render(write_still=True)
        data=dict(frameSize=[672,672],groundAnchor=[336,532],rowOrder=list(angles),
                  durationMs=timing,playback='loop' if name!='piercing-lunge' else 'once')
        if name=='piercing-lunge': data['impactIndex']=3
        (tmp/(name+'.json')).write_text(json.dumps(data))

with tempfile.TemporaryDirectory() as tmp:

    export(Path(tmp))
    if '--' in sys.argv:
        subprocess.run([sys.argv[-1],str(folder/'pack_hd.py'),tmp],check=True)







