"""Blender 4.5: blender -b --factory-startup -P rogue_hd.py -- python"""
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


catalog=json.loads((folder/'../../modular/animation-and-equipment.json').read_text(encoding='utf8'))['clips']
clips={'idle':[150,120,140,120,130,130], **{a:catalog[a]['durationMs'] for a in ('attack','attack-off','twin-strike')}}
hits={a:catalog[a].get('impactIndices',[catalog[a]['impactIndex']]) for a in clips if a!='idle'}
angles = dict(zip(('se','sw','nw','ne'),(-45,45,135,-135)))
weapon = 'Twin Knives'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
for group in (body,weapon,'Studio'):
    scene.collection.children.link(bpy.data.collections.new(group))

palette=dict(
 hood='231c2d 463849 736071', panel='291f32 514153 826e7b', hem='49364a 755669 9e7780',
 tunic='221b28 393040 564554', wool='251e29 332836 4b3a48', boot='201921 392934 523d40',
 void='100f17 18151e 251b25', band='46212f 813542 ab5051', red='572632 93414a c4665d',
 fold='381d2b 612d39 853d43', hide='402831 64403a 94624a', tan='573536 885740 b17b55',
 brass='885537 cf9256 f8d391', trim='936951 d4a583 ffe3b6', wrap='755449 b48c72 efcbae',
 blade='59434d b6a0a0 fff4dc', steel='413241 786474 c4aeb0', mint='84ffda 84ffda 84ffda',
 heart='e3ffed e3ffed e3ffed', green='215852 215852 215852')
for name,steps in palette.items():
    toon(name,steps)
    ramp=bpy.data.materials[name].node_tree.nodes.get('Color Ramp').color_ramp
    ramp.interpolation='EASE'
    ramp.elements[1].position=.44
    ramp.elements[2].position=.99

# Each stroke goes from windup through contact and across the opposite hip.
def pose(action,i):
    wave=sin(i*pi/3)
    strokes={'attack':(1,2,3,4,5,0),'attack-off':(1,2,3,4,5,0)}
    r=strokes['attack'][i] if action=='attack' else 0
    l=strokes['attack-off'][i] if action=='attack-off' else 0
    if action=='twin-strike':
        r=(1,2,3,4,5,0,0,0)[i]
        l=(0,0,0,1,2,3,4,0)[i]
    step=max(r,l) if not (l and r) else l
    reach=[0,-.9,1.1,6,4,1][step]
    if r and l: reach+=3
    twist=[0,-32,-16,29,45,13]
    bob=.44*wave if action=='idle' else [0,-1.9,-1.2,-3.3,-2.8,-1][step]
    hip=V((0,-reach,15.8+bob))
    chest=T(hip) @ rot('X',6+reach*2) @ rot('Z',twist[r]-twist[l])
    head=T(chest @ V((0,0,14))) @ rot('Z',(twist[r]-twist[l])*.24) @ rot('X',-3+reach*.5)
    scarf=chest @ T((-3,4,13)) @ rot('Z',14+5*wave) @ rot('X',-19+wave*8+reach*3)
    bones={'Head':head,'Chest':chest,'Cape.01':scarf,
           'Cape.02':scarf @ T((0,9.3,0)) @ rot('X',-18+12*cos(i*pi/3)+reach*2)}
    for s,side,k in ((-1,'R',r),(1,'L',l)):
        start=hip+V((s*3.5,0,0))
        foot=V((s*(10.1-.42*reach),-max(0,reach)*1.68 if k==3 or k==4 else 0,2.3))
        knee=joint(start,foot,(s*.74,-1,0),8.14)
        shoulder=chest @ V((s*5.1,0,10))
        dx,dy,dz,turnZ,turnX=[(12,-5,18,47,34),(15,3,24,100,-42),
            (14,-6,29,58,-26),(2,-24,22,-25,9),(-7,-16,16,-78,28),(5,-9,17,12,37)][k]
        if k==0 and (l or r): dy+=8
        if side=='L' and k==0:
            dz+=4
            turnX=22
            turnZ=113
        hand=V((s*dx,dy,dz+.6*bob))
        turn=rot('Z',s*turnZ) @ rot('X',turnX) @ rot('Y',s*18)
        elbow=joint(shoulder,hand,(s*.65,.63,-1),6.35)
        for label,a,b,length in [('Thigh',start,knee,8),('Boot',knee,foot,8),
                                  ('Sleeve',shoulder,elbow,7),('Arm',elbow,hand,7)]:
            bones[label+'_'+side] = bone_frame(a,b) @ M.Diagonal((1,(b-a).length/length,1,1))
        bones['Foot_'+side] = T(foot) @ rot('Z',s*15)
        bones['Hand_'+side] = T(hand) @ turn
    return bones

rig = base.rig = obj('Rogue HD',bpy.data.armatures.new('Rogue'),'Studio')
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
    act['playback'] = 'once' if action!='idle' else 'loop'
    if action in hits:
        for j,index in enumerate(hits[action]):
            act.pose_markers.new('Impact '+str(j+1)).frame=index+1
        act['impactIndices']=hits[action]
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


def panel(b,mat,pts,offset=(0,-.2,0),group=body):
    center=sum(map(V,pts),V())/len(pts)+V(offset)
    mesh(mat,pts+[center],[(i,(i+1)%len(pts),len(pts)) for i in range(len(pts))],mat,b,group=group)

def diamond(b,mat,x,y,z,w,h):
    panel(b,mat,[(x,y,z+h),(x+w,y,z),(x,y,z-h),(x-w,y,z)])

# Hood rings travel from the inset shadow through the peak and down the bent tip.
b='Head'
def ring(y,w,h,z,peak=0,lean=0):
    pts=[]
    for j in range(32):
        a=j*pi/16
        u=cos(a)
        v=sin(a)
        pts.append((w*u+lean,y-peak*max(v,0)**4,z+h*v+peak*.53*max(v,0)**12-1.42*min(1,peak)*max(0,v)*(1-max(0,v)**12)))
    return pts

def join(b,mat,a,c,smooth=False):
    n=len(a)
    ob=mesh(mat,a+c,[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],mat,b)
    if smooth:
        for p in ob.data.polygons: p.use_smooth=True

rows=[('void',(-4.85,.01,.01,5)),('void',(-6.7,7.65,5.82,5.45,1.3)),
      ('hem',(-7,8.3,6.41,5.55,2.15)),('hood',(-6.68,8.65,6.7,5.67,2.24)),
      ('trim',(-6.21,8.96,6.96,5.76,2.32)),('hood',(-5.45,9.38,7.32,5.9,2.32)),
      ('hood',(-2,10.1,8.95,7.2,1.2)),('hood',(2.3,9.83,9.36,7.56)),
      ('hood',(6,8.98,7.32,7.61,0,-.5)),('hood',(9,7.22,5.33,7.78,0,-1.5)),
      ('hood',(12.4,4.9,3.36,7,0,-2.9)),('hood',(15,2.42,1.74,5.78,0,-4)),
      ('hood',(17,.02,.02,4.32,0,-5.1))]
for (_,a),(m,c) in zip(rows,rows[1:]):
    join(b,m,ring(*a),ring(*c),m=='void')
# Raised stitching on both sides of the arch
for s in (-1,1):
    panel(b,'trim',[(0,-8.18,14.68),(s*1.51,-6.82,15.48),(0,-5.16,16.37),
                    (s*.79,-6.82,15.53)],(0,-.05,.09))
diamond(b,'green',0,-5.89,6.16,1.03,2.56)
diamond(b,'mint',0,-6.12,6.16,.72,2.05)
diamond(b,'heart',0,-6.35,6.16,.29,1.6)

b='Chest'
vertical('Coat',b,'tunic',[(-4,8.2,5.4,0),(1,5.36,4,0),(6,4.6,3.6,0),(11,6.43,4.4,0),(13,5,4,0)])
vertical('Belt',b,'hide',[(1,5.9,4.44,0),(3.3,5.62,4.16,0)])
for s in (-1,1):
    def front(m,coords):
        panel(b,m,[(s*x,y,z) for x,y,z in coords])
    front('hood',[(1.8,-5.72,4),(5,-3.16,9),(11.9,-5.5,-5.4),(3,-6.15,-2.4)])
    front('wrap',[(2,-6.34,-1.6),(11.9,-5.58,-5.4),(11.58,-5.75,-4.65),(2,-6.35,-1.12)])
    front('panel',[(2,-6.1,4),(5.76,-4.66,6),(9.86,-5.85,-3.7),(4,-6.46,-.9)])
    front('hide',[(s*2,-4.3,1),(4,-4.13,10),(5.36,-3,10),(1,-5,1)])
    for h,m,radius in [(13,'fold',6.95),(14.3,'band',7.42),(15.55,'red',7.74)]:
        oval('Cowl',b,m,(0,0,h),(radius,6.33,2.14),s*12)
    front('band',[(0,-8.4,9.41),(7,-3.36,14.85),(4,-5.84,15),(0,-8.45,13.32)])
    front('red',[(0,-8.6,12.36),(7.11,-3.82,16),(4,-6.12,16),(0,-8.55,14.66)])
panel(b,'band',[(-2.4,-5.86,1),(2,-5.86,1),(2.66,-6.36,-8.1),(-2.28,-6.51,-5.55)])
panel(b,'trim',[(-2.26,-6.53,-5.6),(2.66,-6.39,-8.16),(2.63,-6.39,-7.56),(-2.26,-6.53,-5.01)])
diamond(b,'wrap',0,-6.55,-3,1.18,2.1)
diamond(b,'band',0,-6.81,-3,.63,1.25)
diamond(b,'brass',0,-6.06,2.42,2.22,2.34)
diamond(b,'trim',0,-6.39,2.42,1.45,1.64)
diamond(b,'hide',0,-6.65,2.42,.62,.85)
oval('Satchel',b,'hide',(-5.5,-6,1),(2.34,1.29,2.84),19)
oval('Flap',b,'tan',(-5.5,-6.8,1.67),(2.34,1,1.41),19)
oval('Rivet',b,'brass',(-5.46,-7.88,1.31),(.52,.28,.52))

# Two articulated, folded scarf sections with a forked tail.
for j in (1,2):
    b='Cape.0'+str(j)
    def knot(y,z):
        return (-.31*z,y,z)
    for lo,hi,m in [(-3,-.25,'band'),(-.25,1.4,'fold'),(1.4,3,'red')]:
        panel(b,m,[knot(-.86,lo),knot(-.86,hi),knot(10,hi),knot(10,lo)],(.45,0,.31))
    if j==2:
        for s in (-1,1):
            panel(b,'band',[knot(9,0),knot(9,3*s),knot(15,3.78*s)],(.3,0,0))
            for x in (-1,1):
                panel(b,'wrap',[(a*x,y,z*s) for a,y,z in [(.91,4,0),(.91,7,1.98),(.91,10,2.43),(.91,7,1.46)]],(0,0,0))

for s,side in ((-1,'R'),(1,'L')):
    for part,mat,sections in [
       ('Thigh','wool',[(-2,3.3),(2.4,3.86),(5.66,3.62),(8.1,2.6)]),
       ('Boot','wool',[(-2,3.03),(.89,3.2),(2,2.25)]),
       ('Boot','boot',[(1.3,2.58),(6,2.08),(8.2,2.45)]),
       ('Boot','wrap',[(1.15,3),(2.4,2.67)]),
       ('Boot','tan',[(3,2.51),(4,2.52)]),
       ('Boot','wrap',[(4.48,2.43),(5.66,2.34)]),
       ('Sleeve','hood',[(-1.68,2.3),(.44,3.45),(3.93,2.84),(7.4,1.89)]),
       ('Sleeve','hide',[(1,3.44),(2.22,3.25)]),
       ('Sleeve','tan',[(3.5,2.99),(4,2.89)]),
       ('Arm','hide',[(-1,2.21),(6.4,1.9)]),
       ('Arm','wrap',[(.1,2.42),(2,2.38)]),
       ('Arm','wrap',[(2.18,2.43),(3.68,2.2)]),
       ('Arm','wrap',[(3.83,2.28),(5.35,2.17)]),
       ('Arm','boot',[(5.41,2.26),(6.6,1.97)])]:
        loft(part,part+'_'+side,[(y,r,r,0) for y,r in sections],mat)
    f='Foot_'+side
    oval('Boot',f,'boot',(0,-.95,-.32),(3.02,4.71,2))
    vertical('Sole',f,'hide',[(-2.39,2.94,4.62,1),(-1.7,3.04,4.74,1)])
    oval('Spat',f,'hide',(0,-.36,.66),(2.56,2.71,1.8))
    rod('Strap',f,'tan',(-2.4,-2.1,.4),(2.4,-2.1,1.1),.52)
    diamond(f,'brass',0,-2.99,1,.68,.66)
    h='Hand_'+side
    oval('Glove',h,'boot',(0,0,0),(2.24,2,2))
    oval('Thumb',h,'hide',(-s*1.45,-.72,.53),(.95,1.33,.84))
    for i in range(3):
        oval('Grip',h,'hide',((i-1)*1.12,-1,-.48),(.71,1.1,1.28))
    rod('Tang',h,'boot',(0,-3,0),(0,3,0),.66,weapon)
    oval('Pommel',h,'brass',(0,3,0),(.89,.91,.91),group=weapon)
    for sign in (-1,1):
        rod('Guard',h,'brass',(0,-2.7,0),(0,-3.55,sign*2.75),.46,weapon)
        for edge,mat in [(-1,'steel'),(1,'blade')]:
            panel(h,mat,[(0,-3,0),(0,-4.7,edge*1.68),(0,-13.86,0),
                   (sign*.63,-5,0)],(0,0,0),weapon)
    oval('Guard',h,'brass',(0,-3,0),(1.2,1,1.2),group=weapon)
turnaround={f'View{i}':a for i,a in enumerate((0,-32,-90,-135,180,135,90,32))}
for d,angle in {**angles,**turnaround}.items():
    cam=obj(d,bpy.data.cameras.new(d),'Studio')
    cam.data.type='ORTHO'
    cam.data.ortho_scale=96
    pitch=84 if d in turnaround else 74
    cam.matrix_world=T((0,0,28/sin(radians(pitch)))) @ rot('Z',angle) @ rot('X',pitch) @ T((0,0,150))
sun=obj('Key',bpy.data.lights.new('Key','SUN'),'Studio')
sun.data.energy=2.85
sun.data.use_shadow=False
scene.camera=sun.parent=bpy.data.objects['se']
sun.rotation_euler=(radians(-42),radians(-35),0)
fill=obj('Bounce',bpy.data.lights.new('Bounce','SUN'),'Studio')
fill.data.energy=.85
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
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'rogue-hd-rig.blend'))

def region(o):
    b=o.parent_bone
    if b.startswith('Cape'): return 3
    if b=='Head': return 1
    if b=='Hair': return 2
    if o.name.startswith(('Belt','Buckle')): return 4
    if b.startswith(('Thigh','Boot','Foot')): return 5 if b.endswith('L') else 6
    if o.users_collection[0].name==weapon: return 8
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
        count=len(timing) if name in clips else 2
        views=[]

        r.resolution_x=r.resolution_y=672
        for i in range(len(timing)):
            scene.frame_set(i+1)
            matrices={o:np.array(o.matrix_world) for parts,_ in batches for o in parts}
            for row,d in enumerate(angles if name in clips else turnaround):
                cam=bpy.data.objects[d]
                view=T(((i+row//4-(count-1)/2)*96,(1.5-row%4)*96,150)) @ cam.matrix_world.inverted()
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
                  durationMs=timing,playback='loop' if name=='idle' else 'once')
        if name in hits:
            data.update(impactIndex=hits[name][0],impactIndices=hits[name])
        (tmp/(name+'.json')).write_text(json.dumps(data))

with tempfile.TemporaryDirectory() as tmp:

    export(Path(tmp))
    if '--' in sys.argv:
        subprocess.run([sys.argv[-1],str(folder/'pack_hd.py'),tmp],check=True)







