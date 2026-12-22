"""Build and export: blender -b --factory-startup -P rogue_runegard.py -- python"""
import bpy, sys, json, tempfile, subprocess
import numpy as np
from pathlib import Path
from math import sin, cos, pi, radians
from mathutils import Vector as V, Matrix as M


folder = Path(__file__).resolve().parent
sys.path.insert(0, str(folder.parents[4]/'tools'/'lantern_sprites'))
import build_rig as base
from build_rig import obj, T, rot, body, oval, rod, loft, attach, bone_frame, joint, mesh, toon


clips={'idle':[160,140,150,140,150,140], 'walk':[72]*8,
       'twin-strike':[45,45,55,45,45,55,50,55]}
hits={'twin-strike':[2,5]}
angles = dict(zip(('se','sw','nw','ne'),(-45,45,135,-135)))
weapon = 'Twin Knives'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
for group in (body,weapon,'Studio'):
    scene.collection.children.link(bpy.data.collections.new(group))

palette=dict(
 hood='4f2438 733a54 94526e', panel='392c3b 514052 695466', lining='684758 966572 c38c88', rose='843c55 bd6079 de8c97', hem='914661 b6687c e29c94',
 tunic='251d2a 392e40 544354', cloak='2b222e 403345 59465b', wool='462032 5e2b42 7d3e59',
 boot='241b22 402b2a 60403a', band='4b2436 733545 984959', red='742844 9e4268 c4627c',
 fold='40192a 612537 853d49', hide='40272a 5c3b28 85573b', tan='5c3b28 85573b ae7752',
 brass='986039 c99749 f6d08a', trim='b88c65 e9c696 ffe7bb', wrap='90786c b8a996 dfd3c3',
 blade='c8cfd9 eef5fa fffef8', steel='8891a4 b3c1d0 c8cfd9')
for name,steps in palette.items():
    toon(name,steps)
    ramp=bpy.data.materials[name].node_tree.nodes.get('Color Ramp').color_ramp
    tree=bpy.data.materials[name].node_tree
    ao=tree.nodes.new('ShaderNodeAmbientOcclusion')
    ao.location=(220,-300)
    ao.inputs['Distance'].default_value=3.2
    mul=tree.nodes.new('ShaderNodeMath')
    mul.operation='MULTIPLY'
    mul.location=(490,-200)
    tree.links.new(ao.outputs['AO'],mul.inputs[1])
    tree.links.new(tree.nodes.get('Shader to RGB').outputs[0],mul.inputs[0])
    tree.links.new(mul.outputs[0],tree.nodes.get('Color Ramp').inputs[0])
    ramp.interpolation='EASE'
    ramp.elements[1].position=.34
    ramp.elements[2].position=.92
    ramp.elements.new(.055).color=base.color(steps.split()[0])
    ramp.elements.new(.43).color=base.color(steps.split()[1])
for name,hexcode in dict(void='16121b',green='32685e',mint='7ef2d4',heart='e6fff8').items():
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    em=mat.node_tree.nodes.new('ShaderNodeEmission')
    mat.diffuse_color=em.inputs[0].default_value=base.color(hexcode)
    mat.node_tree.links.new(em.outputs[0],mat.node_tree.nodes.get('Material Output').inputs[0])

# Each stroke goes from windup through contact and across the opposite hip.
def pose(action,i):
    phase=i*2*pi/len(clips[action])
    jog=action=='walk'
    wave=sin(phase)
    lag=sin(phase-pi/4)
    r=l=0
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
    if jog:
        hip.z-=1.45+cos(2*phase)*.85
        chest=T(hip) @ rot('X',16) @ rot('Z',-14*wave)
        head=T(chest @ V((0,0,14))) @ rot('X',2)
    if action=='idle' or (action in hits and i==7):
        head=head @ rot('X',-5)
    flare=[0,4,23,34,14,25,39,0][i] if action in hits else 0
    if action in hits:
        wave=lag=[0,-.5,.1,1,.45,-.1,-1,0][i]
    scarf=chest @ T((2,4,13)) @ rot('Z',-27+9*lag) @ rot('X',-38+wave*6+flare+(26 if jog else 0))
    tip=head @ T((-2,5.8,11.45)) @ rot('Z',37+7*lag) @ rot('X',-18+6*lag+flare*.42)
    bones={'Head':head,'Chest':chest,'Scarf.01':scarf,
           'Scarf.02':scarf @ T((0,9.3,0)) @ rot('X',-11+12*lag+flare*.6),
           'HoodTip.01':tip,'HoodTip.02':tip @ T((0,12,0)) @ rot('X',-25+12*lag+flare*.6)}
    for s,side,k in ((-1,'R',r),(1,'L',l)):
        start=hip+V((s*3.5,0,0))
        foot=V((s*(7.95-.42*reach),-max(0,reach)*1.68 if k==3 or k==4 else 0,2.3))
        bones['Cloak_'+side]=chest @ T((0,2,12)) @ rot('Z',s*(-12-flare*.45)+lag*6) @ rot('X',flare+4*lag+(18 if jog else 0))
        if jog:
            foot=V((s*5.3,-s*wave*8,2.3+max(0,s*cos(phase))*5))
        knee=joint(start,foot,(s*.93,-1,0),7.76)
        shoulder=chest @ V((s*5.1,0,10))
        dx,dy,dz,turnZ,turnX=[(12.35,-4.25,17,47,34),(15,3,24,100,-42),
            (14,-6,29,58,-26),(2,-24,22,-25,9),(-7,-16,16,-78,28),(5,-9,17,12,37)][k]
        if k==0 and (l or r): dy+=6
        if k==0:
            turnX,turnZ=59,47
        if jog:
            dx,dy,dz=10,-3+s*wave*9,18+3*abs(wave)
            turnX=44+s*wave*23
        hand=V((s*dx,dy,dz+.6*bob))
        turn=rot('Z',s*turnZ) @ rot('X',turnX) @ rot('Y',-s*12)
        elbow=joint(shoulder,hand,(s*.65,.63,-1),6.35)
        for label,a,b,length in [('Thigh',start,knee,8),('Boot',knee,foot,8),
                                  ('Sleeve',shoulder,elbow,7),('Arm',elbow,hand,7)]:
            bones[label+'_'+side] = bone_frame(a,b) @ M.Diagonal((1,(b-a).length/length,1,1))
        bones['Foot_'+side] = T(foot) @ rot('Z',s*15)
        bones['Hand_'+side] = T(hand) @ turn
    return bones

rig = base.rig = obj('Runegard Rogue',bpy.data.armatures.new('Rogue'),'Studio')
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,m in pose('idle',0).items():
    bone = rig.data.edit_bones.new(name)
    bone.head = m.translation
    bone.tail = m @ V((0,3,0))
    if name.endswith('.02'):
        bone.parent = rig.data.edit_bones[name[:-1]+'1']
bpy.ops.object.mode_set(mode='OBJECT')
# Stage the resting guard toward the viewer, with the matching return pose.
def guard_yaw(d,action,i):
    resting=action=='idle' or (action=='twin-strike' and i==7)
    return (-24 if d in ('se','nw') else 24) if resting else 0

rig.animation_data_create()
for action,timing in clips.items():
    act = bpy.data.actions.new(action)
    act.use_fake_user = True
    act['durationMs'] = timing
    act['playback'] = 'once' if action in hits else 'loop'
    if action in hits:
        for j,index in enumerate(hits[action]):
            act.pose_markers.new('Impact '+str(j+1)).frame=index+1
        act['impactIndices']=hits[action]
    rig.animation_data.action = act
    for i in range(len(timing)):
        rig.rotation_euler.z=radians(guard_yaw('se',action,i))
        rig.keyframe_insert('rotation_euler',index=2,frame=i+1)
        matrices = pose(action,i)
        for name,m in matrices.items():
            p = rig.pose.bones[name]
            rest = p.bone.matrix_local
            if p.parent:
                m = p.parent.bone.matrix_local @ matrices[p.parent.name].inverted() @ m
            p.matrix_basis = rest.inverted() @ m
            for key in ('location','rotation_quaternion','scale'):
                p.keyframe_insert(key,frame=i+1)
    curves=act.fcurves if hasattr(act,'fcurves') else act.layers[0].strips[0].channelbags[0].fcurves
    for fc in curves:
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
        # Fold the opening down to a V at the scarf, with a flatter brow.
        if y < -4:
            if v<0:
                v=-1+abs(u)*.89+.11*(1+v)
            else:
                v=.74*v+.26*(1-abs(u))
        pts.append((w*u+lean,y-peak*max(v,0)**4,z+h*v+peak*.28*max(v,0)**12-0.42*min(1,peak)*max(0,v)*(1-max(0,v)**12)))
    return pts

def join(b,mat,a,c,smooth=False):
    n=len(a)
    ob=mesh(mat,a+c,[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],mat,b)
    if smooth:
        for p in ob.data.polygons: p.use_smooth=True

rows=[('void',(-4.85,.01,.01,5)),('void',(-6.7,8.14,5.05,5.57,1.3)),
      ('hem',(-7,8.74,5.63,5.57,2.15)),('hood',(-6.68,9.15,6.07,5.58,2.24)),
      ('trim',(-6.21,9.55,6.52,5.64,2.32)),('hood',(-5.45,10.5,6.88,5.85,2.32)),
      ('hood',(-2,10.1,8.3,7.3,1.2)),('hood',(2.3,9.1,8.76,8.35)),
      ('hood',(6,8,7.1,9.25,0,-.5)),('hood',(9,6,5.55,9.1,0,-1.5)),
      ('hood',(11,3.4,3.6,7,0,-2.4)),('hood',(12,.02,.02,6,0,-2.8))]
for (_,a),(m,c) in zip(rows,rows[1:]):
    join(b,m,ring(*a),ring(*c),m in ('void','hood'))
# Brow inlay follows the slope of the peak.
for s in (-1,1):
    panel(b,'trim',[(0,-8.85,13.14),(s*2.15,-7.12,14.58),(0,-5.2,16.16),
                    (s*1.05,-7.12,14.58)],(0,-.05,.09))
for side in (-1,1):
    panel(b,'hood',[(side*x,y,z) for x,y,z in
        [(4,-6.5,1),(8.2,-6.28,6.4),(11.4,-3.6,2.3),(6,-3,-.75)]])
    # The cheek folds turn out at the scarf, like the corners of a folded cowl.
    for m,pts in [('hood',[(8,-6.6,8),(10.6,-5,6),(11.5,-3.5,2.3),(7,-6.5,.7)]),
                  ('lining',[(8,-6.9,7),(11.6,-3.6,2.3),(7,-6.8,.6),(9.8,-5,2.7)]),
                  ('lining',[(0,-8.1,13.66),(4,-7.2,12.85),(8.8,-5.5,9.65),(4,-6.9,13.34)])]:
        panel(b,m,[(side*x,y,z) for x,y,z in pts])
diamond(b,'green',0,-6.3,6.16,1.33,2.68)
diamond(b,'mint',0,-6.55,6.16,.87,2.23)
diamond(b,'heart',0,-6.81,6.16,.38,1.65)
b='HoodTip.01'
loft('Folded hood',b,[(0,6.25,5.05,0),(4,4.8,3.7,.56),(12,1.25,1.32,0)],'hood')
loft('Tie',b,[(10.6,2.37,2.21,0),(12.3,1.78,1.78,0)],'boot')
loft('Thread',b,[(11.8,2,2,0),(12.22,1.96,1.96,0)],'brass')
b='HoodTip.02'
loft('Tassel',b,[(0,1,1,0),(3,2.1,1.7,.2),(6,2.84,1.3,.65),(7,.2,.1,1)],'red')
base.point('Fringe',b,'hood',(0,3,0),(-1,8,-1),1.64)

b='Chest'
vertical('Coat',b,'tunic',[(-4,8.2,5.4,0),(1,5.36,4,0),(6,4.6,3.6,0),(11,6.43,4.4,0),(13,5,4,0)])
vertical('Belt',b,'hide',[(1,5.9,4.44,0),(3.3,5.62,4.16,0)])
for s in (-1,1):
    def front(m,coords):
        panel(b,m,[(s*x,y,z) for x,y,z in coords])
    front('cloak',[(1.8,-6.12,4),(5,-4.16,8),(11.4,-7.6,-4.6),(3,-8.15,-1.6)])
    front('wrap',[(2,-8.44,-1.9),(11.4,-7.75,-4.6),(10.98,-7.95,-3.74),(2,-8.45,-1.1)])
    front('panel',[(2,-6.1,4),(5.76,-4.66,6),(10.26,-7.85,-3.46),(4,-8.46,-1.5)])
    front('tan',[(1,-6.2,3),(4,-4.13,10),(5.36,-3,10),(2.6,-6.2,3)])
    front('rose',[(0,-6.95,3),(6,-5.45,2.4),(6,-5.1,4.45),(0,-6.75,4.65)])
    front('hide',[(0,-7,1),(7,-5.5,.32),(7,-5.5,2.4),(0,-7,3)])
    front('trim',[(0,-7.8,7.3),(5,-6,9.8),(5,-6,10.35),(0,-7.8,8.03)])
    front('cloak',[(1,-6,11.5),(7,-5.6,13),(12,-2,7.4),(5,-6.2,9.5)])
    front('panel',[(1,-6.6,11.9),(7,-5.9,13.6),(11,-2.4,9.5),(5,-6.5,10.2)])
    oval('Mantle pin',b,'brass',(s*5.1,-6.92,10.32),(1.25,.64,1.25))
    oval('Mantle',b,'cloak',(s*5.7,-.5,10.3),(4.84,5.77,2.46),s*21)
    for h,m,radius in [(13,'fold',6.95),(14.3,'band',7.42),(15.55,'red',7.74)]:
        oval('Cowl',b,m,(0,0,h),(radius,6.33,2.14),s*12)
    front('band',[(0,-8.4,9.41),(7,-3.36,14.85),(4,-5.84,15),(0,-8.45,13.32)])
    front('red',[(0,-8.6,12.36),(7.11,-3.82,16),(4,-6.12,16),(0,-8.55,14.66)])
panel(b,'rose',[(-2.4,-7.4,1),(2,-7.4,1),(2.66,-10.36,-9.1),(-2.28,-10.51,-6.55)])
panel(b,'trim',[(-2.26,-10.53,-6.6),(2.66,-10.39,-9.16),(2.63,-10.39,-8.56),(-2.26,-10.53,-6.01)])
diamond(b,'wrap',0,-9.55,-4,1.18,2.1)
diamond(b,'band',0,-9.81,-4,.63,1.25)
diamond(b,'brass',0,-7.24,2.12,2.22,2.34)
diamond(b,'trim',0,-7.56,2.12,1.45,1.64)
diamond(b,'hide',0,-7.9,2.12,.62,.85)
oval('Satchel',b,'hide',(-6.35,-6.45,1),(2.34,1.29,2.84),19)
oval('Flap',b,'tan',(-6.35,-7.25,1.67),(2.34,1,1.41),19)
oval('Rivet',b,'brass',(-6.31,-8.33,1.31),(.52,.28,.52))

# Two articulated, folded scarf sections with a forked tail.
for j in (1,2):
    b='Scarf.0'+str(j)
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
    b='Cloak_'+side
    # Faceted shoulders, box pleat, split hem with contrasting braid.
    top=[(0,2,0),(3,3,1),(6,2,0),(7,0,-1),(6,-3,-2)]
    hem=[(1,6,-16),(11,5,-18),(15.5,4,-22),(20,2,-16),(15,-1,-10)]
    def seam(j,t):
        x,y,z=V(top[j]).lerp(V(hem[j]),t)
        x+=sin(pi*t)*[0,2,4.2,2,0][j]
        return (x*s,y,z)
    for j,m in enumerate(['cloak','panel','cloak','tunic']):
        for start,end,fabric in [(0,.44,m),(.44,.75,m),(.75,.8,'lining'),(.8,.84,'wrap'),(.84,1,m)]:
            panel(b,fabric,[seam(j,start),seam(j+1,start),seam(j+1,end),seam(j,end)],(0,0,0))
    # Follow the cloth face so the inlay is visible from both sides.
    for sign in (-1,1):
        def motif(u,t):
            return V(seam(1,t)).lerp(V(seam(2,t)),u)+V((0,sign*.27,0))
        panel(b,'trim',[motif(.56,.51),motif(.75,.65),motif(.56,.75),motif(.37,.65)],(0,0,0))
    for part,mat,sections in [
       ('Thigh','wool',[(-2,3.3),(2.4,4.15),(5.66,4.42),(7.2,4.02),(8.1,2.95)]),
       ('Boot','wool',[(-2,3.5),(.89,3.9),(2,2.63)]),
       ('Boot','boot',[(1.3,2.58),(6,2.08),(8.2,2.45)]),
       ('Boot','wrap',[(1.15,3),(3.08,2.67)]),
       ('Boot','tan',[(3,2.51),(4,2.52)]),
       ('Boot','wrap',[(3.9,2.63),(6.41,2.34)]),
       ('Sleeve','hood',[(-1.68,2.3),(.44,3.45),(3.93,2.84),(7.4,1.89)]),
       ('Sleeve','hide',[(1,3.44),(2.22,3.25)]),
       ('Sleeve','tan',[(3.5,2.99),(4,2.89)]),
       ('Arm','hide',[(-1,2.21),(6.4,1.9)]),
       ('Arm','wrap',[(.1,2.42),(2,2.38)]),
       ('Arm','tan',[(2.18,2.43),(3.68,2.2)]),
       ('Arm','hide',[(3.83,2.28),(5.35,2.17)]),
       ('Arm','boot',[(5.41,2.26),(6.6,1.97)])]:
        loft(part,part+'_'+side,[(y,r,r,0) for y,r in sections],mat)
    f='Foot_'+side
    oval('Boot',f,'boot',(0,-.95,-.32),(3.02,4.71,2))
    vertical('Sole',f,'hide',[(-2.39,2.94,4.62,1),(-1.7,3.04,4.74,1)])
    base.point('Toe',f,'boot',(0,-3,-.45),(0,-7.4,-1.4),2)
    rod('Ankle binding',f,'tan',(-2.45,-1.65,1.65),(2.38,-1.65,3.74),.53)
    rod('Ankle binding',f,'tan',(-2.38,-1.75,3.74),(2.45,-1.75,1.65),.49)
    oval('Spat',f,'hide',(0,-.36,.66),(2.56,2.71,1.8))
    rod('Strap',f,'tan',(-2.4,-2.1,.4),(2.4,-2.1,1.1),.52)
    diamond(f,'brass',0,-2.99,1,.68,.66)
    h='Hand_'+side
    oval('Glove',h,'boot',(0,0,0),(2.24,2,2))
    oval('Thumb',h,'hide',(-s*1.45,-.72,.53),(.95,1.33,.84))
    for i in range(3):
        oval('Grip',h,'hide',((i-1)*1.12,-1,-.48),(.71,1.1,1.28))
    rod('Tang',h,'boot',(0,-3,0),(0,3,0),.66,weapon)
    for j in (-2.5,-1.5,1.5,2.5):
        loft('Binding',h,[(j,.71,.71,0),(j+.42,.71,.71,0)],'hide',weapon)
    loft('Quillon',h,[(-4.8,.2,.2,0),(-3,1.2,2,0),(-2,.2,.2,0)],'brass',weapon)
    oval('Pommel',h,'brass',(0,3,0),(.89,.91,.91),group=weapon)
    for sign in (-1,1):
        rod('Guard',h,'brass',(0,-2.7,0),(0,-3.55,sign*2.75),.46,weapon)
        for edge,mat in [(-1,'steel'),(1,'blade')]:
            panel(h,mat,[(0,-3,0),(0,-4.7,edge*1.88),(0,-14.5,0),
                   (sign*.86,-5,0)],(0,0,0),weapon)
    oval('Guard',h,'brass',(0,-3,0),(1.2,1,1.2),group=weapon)
rig.scale=(1.145,)*3
rig['groundAnchor']=[48,78]
for d,angle in angles.items():
    cam=obj(d,bpy.data.cameras.new(d),'Studio')
    cam.data.type='ORTHO'
    cam.data.ortho_scale=96
    pitch=74
    cam.matrix_world=T((0,0,30/sin(radians(pitch)))) @ rot('Z',angle) @ rot('X',pitch) @ T((0,0,150))
sun=obj('Key',bpy.data.lights.new('Key','SUN'),'Studio')
sun.data.energy=2.45
sun.data.use_shadow=False
scene.camera=sun.parent=bpy.data.objects['se']
sun.rotation_euler=(radians(-51),radians(-29),0)
fill=obj('Bounce',bpy.data.lights.new('Bounce','SUN'),'Studio')
fill.data.energy=.86
fill.data.use_shadow=False
fill.parent=sun.parent
fill.rotation_euler=(radians(28),radians(45),0)
scene.frame_end=6
rig.animation_data.action=bpy.data.actions['idle']
scene.frame_set(1)
r=scene.render
r.engine='BLENDER_EEVEE_NEXT' if bpy.app.version<(5,0,0) else 'BLENDER_EEVEE'
r.resolution_x=r.resolution_y=96
r.resolution_percentage=100
r.fps=8
r.film_transparent=True
r.dither_intensity=0
r.use_motion_blur=False
r.filter_size=1.0
scene.eevee.taa_render_samples=16
ee=scene.eevee
if hasattr(ee,'use_gtao'):
    ee.use_gtao=True
else:
    ee.use_fast_gi=True
    ee.fast_gi_method='AMBIENT_OCCLUSION_ONLY'
    ee.fast_gi_distance=3
    ee.fast_gi_thickness_near=1
r.image_settings.file_format='PNG'
r.image_settings.color_mode='RGBA'
scene.view_settings.view_transform='Standard'
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        view=area.spaces.active
        view.region_3d.view_perspective='CAMERA'
        view.region_3d.view_camera_zoom=35
        view.overlay.show_overlays=False
        view.shading.color_type='MATERIAL'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'rogue-runegard-rig.blend'))

def export(tmp):
    (folder/'out').mkdir(exist_ok=True)
    batches=[base.batch(g,32) for g in (body,weapon)]
    stage=obj('Atlas',bpy.data.cameras.new('Atlas'),'Studio')
    stage.data.type='ORTHO'
    stage.location=(0,0,150)
    scene.camera=fill.parent=sun.parent=stage
    for name,timing in clips.items():
        rig.animation_data.action=bpy.data.actions[name]
        count=len(timing)
        views=[]

        for i in range(len(timing)):
            scene.frame_set(i+1)
            matrices={o:np.array(o.matrix_world) for parts,_ in batches for o in parts}
            for row,d in enumerate(angles):
                cam=bpy.data.objects[d]
                view=T(((i-(count-1)/2)*96,(1.5-row)*96,150)) @ cam.matrix_world.inverted() @ rot("Z",guard_yaw(d,name,i)-guard_yaw("se",name,i))
                views.append((np.array(view),matrices))
        for _,update in batches: update(views)
        r.resolution_x,r.resolution_y=count*96,384
        stage.data.ortho_scale=count*96
        if name=='idle':
            r.resolution_x,r.resolution_y=count*384,1536
            r.filepath=str(tmp/'detail.png')
            bpy.ops.render.render(write_still=True)
            r.resolution_x,r.resolution_y=count*96,384
        for key in ('preview','body'):
            bpy.data.collections[weapon].hide_render=key=='body'
            r.filepath=str(tmp/(name+'-'+key+'.png'))
            bpy.ops.render.render(write_still=True)
    manifest=dict(frameSize=[96,96],groundAnchor=[48,78],rowOrder=list(angles),
                  clips={a:dict(durationMs=t,playback='once' if a in hits else 'loop') for a,t in clips.items()})
    manifest['clips']['twin-strike']['impactIndices']=hits['twin-strike']
    (tmp/'rogue-runegard.json').write_text(json.dumps(manifest,indent=2))

with tempfile.TemporaryDirectory() as tmp:
    export(Path(tmp))
    subprocess.run([sys.argv[-1] if '--' in sys.argv else 'python',str(folder/'pack_runegard.py'),tmp],check=True)
