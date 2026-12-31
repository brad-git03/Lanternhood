import bpy as b, math, json, numpy as np
from math import sin,cos,pi,radians as rad
from mathutils import Vector as V, Quaternion as Q, Matrix
from pathlib import Path
D=Path(b.data.filepath).parent
sc=b.context.scene
assert not sc.objects
b.context.preferences.filepaths.save_version=0
ref=b.data.images.load(str(D.parent.parent/'source/concept-3d.png'))
ref.pack()
ref.use_fake_user=True
palette=dict(basalt='472c2a',shadow='291c26',stone='a24b34',sand='c67245',edge='eda959',bronze='985033',sun='ffac18',core='fff584',coal='613835',ivory='ffd18c')
mats={}
for name,col in palette.items():
    mat=mats[name]=b.data.materials.new(name)
    mat.diffuse_color=[(x/255)**2.2 for x in bytes.fromhex(col)]+[1]
    if name in ['sun','core']:
        mat.use_nodes=True
        node=mat.node_tree.nodes.get('Principled BSDF')
        node.inputs['Emission Color'].default_value=mat.diffuse_color
        node.inputs['Emission Strength'].default_value=2
exec((D/'materials.py').read_text())
bones={}
def bone(n,p,start,end): bones[n]=(p,V(start),V(end))
bone('Root',None,(0,0,0),(0,0,.5))
bone('Hip','Root',(0,0,2.6),(0,0,3.15))
bone('Chest','Hip',(0,0,3.15),(0,0,4.8))
bone('Mask','Chest',(0,-.17,4.8),(0,-.17,5.85))
for s,t in [(1,'.L'),(-1,'.R')]:
    bone('Arm'+t,'Chest',(1.46*s,0,4.65),(1.46*s,0,3.42))
    bone('Elbow'+t,'Arm'+t,(1.46*s,0,3.42),(1.46*s,0,2.36))
    bone('Fist'+t,'Elbow'+t,(1.46*s,0,2.36),(1.46*s,0,1.6))
    bone('Thigh'+t,'Hip',(.76*s,0,2.64),(.76*s,0,1.53))
    bone('Shin'+t,'Thigh'+t,(.76*s,0,1.53),(.76*s,0,.52))
    bone('Boot'+t,'Shin'+t,(.76*s,0,.52),(.76*s,-.63,.52))
b.ops.object.add(type='ARMATURE')
rig=b.context.object
rig.name='Kharok | Codex'
rig.data.display_type='OCTAHEDRAL'
b.ops.object.mode_set(mode='EDIT')
for n,(p,a,z) in bones.items():
    e=rig.data.edit_bones.new(n)
    e.head=a;e.tail=z
    if p:e.parent=rig.data.edit_bones[p]
b.ops.object.mode_set(mode='OBJECT')
verts=[];faces=[];colors=[];groups={}
def loft(n,rings,c,k=8,offset=.5):
    start=len(verts)
    for x,y,z,w,d in rings:
        for i in range(k):
            a=(i+offset)*2*pi/k
            verts.append((x+w*cos(a),y+d*sin(a),z))
    groups.setdefault(n,[]).extend(range(start,len(verts)))
    def face(indices,color):
        faces.append(indices);colors.append(color)
    face(list(reversed(range(start,start+k))),c[0])
    for j in range(len(rings)-1):
        for i in range(k):
            u=start+j*k+i; v=start+j*k+(i+1)%k
            face([u,v,v+k,u+k],c[min(j,len(c)-1)])
    face(list(range(len(verts)-k,len(verts))),c[-1])
def block(n,x,y,z,w,d,h,c,cap=None,k=8):
    loft(n,[(x,y,z+h*a,w*r,d*r) for a,r in [(-.5,.72),(-.3,1),(.32,1),(.5,.74)]],[c,c,cap or c],k)
def line(n,a,z,r,c,tip=None,k=6):
    axis=(V(z)-V(a)).normalized()
    u=axis.orthogonal().normalized();v=axis.cross(u)
    start=len(verts)
    for pos,w in [(a,r),(z,tip if tip!=None else r)]:
        for i in range(k):verts.append(tuple(V(pos)+w*(u*cos(i*2*pi/k)+v*sin(i*2*pi/k))))
    groups.setdefault(n,[]).extend(range(start,len(verts)))
    for i in range(k):
        f=start+i;g=start+(i+1)%k
        faces.append([f,g,g+k,f+k]);colors.append(c)
    faces.extend([list(reversed(range(start,start+k))),list(range(start+k,start+2*k))])
    colors.extend([c,c])
def disc(n,x,y,z,w,c):
    line(n,(x,y+.12,z),(x,y,z),w,c,w*.83,10)
block('Hip',0,0,2.83,1.04,.64,.89,'basalt')
block('Hip',0,0,3.12,1.08,.72,.31,'bronze','edge')
disc('Hip',0,-.78,3.12,.32,'edge')
disc('Hip',0,-.82,3.12,.2,'stone')
n='Chest'
block(n,0,0,3.68,.92,.65,1.26,'basalt','coal')
loft(n,[(0,0,3.45,.7,.57),(0,0,3.88,1.24,.76),(0,0,4.58,1.63,.91),(0,0,4.96,1.07,.62)],['bronze','stone','sand'])
block(n,0,0,4.92,.84,.67,.5,'shadow')
for s,t in [(1,'.L'),(-1,'.R')]:
    block(n,.64*s,-.54,4.39,.74,.47,.84,'sand','edge',6)
    block(n,.43*s,-.55,3.86,.43,.26,.47,'stone','sand')
    line(n,(0,-.98,4.32),(.67*s,-.986,4.7),.111,'sun',.045)
    line(n,(0,.87,4.15),(.78*s,.784,4.65),.073,'sun',.022)
    line(n,(.22*s,-1,4.88),(.89*s,-.88,4.79),.114,'edge')
line(n,(0,-.98,4.35),(.14,-.94,4.01),.12,'core',.083)
line(n,(.14,-.94,4.01),(-.13,-.76,3.56),.09,'sun',.035)
line(n,(0,.855,4.22),(0,.675,3.57),.09,'sun',.03)
disc(n,0,-1.03,4.37,.18,'core')
n='Mask'
block(n,0,-.28,5.43,.78,.66,1.27,'basalt','bronze')
block(n,0,-.29,5.83,.85,.76,.71,'sand','edge')
block(n,0,-.97,5.48,.62,.16,.55,'shadow')
for s in [-1,1]:
    loft(n,[(.54*s,-.23,5.47,.36,.39),(1*s,-.19,5.76,.42,.42),(1.05*s,-.15,6.08,.29,.29),(.89*s,-.13,6.43,.16,.18),(.56*s,-.12,6.74,.014,.015)],['bronze','sand','edge','ivory'])
    line(n,(.17*s,-1.13,5.42),(.51*s,-1.1,5.57),.145,'core',.11)
    line(n,(.03*s,-1.16,5.54),(.7*s,-.95,5.85),.124,'edge',.142)
    line(n,(.54*s,-.92,5.5),(.38*s,-.96,4.91),.19,'sand',.114)
    line(n,(.22*s,-1.08,5.92),(.54*s,-.99,6.3),.11,'edge',.009)
line(n,(0,-1.12,5.85),(0,-1.19,5.09),.18,'edge',.044)
line(n,(0,-.87,6),(0,-.79,6.55),.2,'edge',.01)
disc(n,0,-1.18,5.99,.33,'bronze')
disc(n,0,-1.24,5.99,.255,'edge')
disc(n,0,-1.29,5.99,.172,'sun')
for s,t in [(1,'.L'),(-1,'.R')]:
    x=.76*s
    block('Thigh'+t,x,0,2.1,.55,.52,1.39,'basalt','coal')
    block('Thigh'+t,x,0,2.51,.62,.57,.55,'stone','edge')
    n='Shin'+t
    loft(n,[(x,0,.37,.49,.54),(x,0,.6,.63,.62),(x,0,1.15,.56,.56),(x,0,1.49,.71,.68),(x,0,1.69,.5,.51)],['edge','stone','sand','edge'])
    block(n,x,-.48,1.42,.51,.29,.58,'bronze','edge',6)
    line(n,(x,-.75,1.28),(x,-.77,1.63),.08,'edge',.012)
    block('Boot'+t,x,-.22,.31,.69,.91,.62,'basalt','bronze')
    for i in [-1,0,1]:block('Boot'+t,x+i*.34,-.84,.23,.26,.36,.46,'coal','sand')
    x=1.46*s;n='Arm'+t
    block(n,x,0,3.97,.52,.53,1.57,'basalt','coal')
    loft(n,[(x,0,4.18,.69,.67),(x,0,4.32,.92,.89),(x,0,4.49,.86,.86),(x,0,5.07,.74,.74),(x,0,5.29,.48,.5)],['bronze','edge','stone','sand'])
    block(n,x,0,4.86,.842,.842,.139,'edge')
    line(n,(x+.67*s,0,4.37),(x+.94*s,0,4.88),.24,'edge',.025)
    line(n,(x,-.49,4.22),(x+.24*s,-.49,3.88),.066,'sun')
    line(n,(x+.24*s,-.49,3.88),(x,-.47,3.41),.068,'sun',.03)
    n='Elbow'+t
    loft(n,[(x,0,2.22,.55,.56),(x,0,2.39,.74,.74),(x,0,2.57,.71,.71),(x,0,3.24,.65,.65),(x,0,3.4,.72,.72),(x,0,3.54,.47,.48)],['bronze','edge','stone','edge','sand'])
    for side in [-1,1]:
        line(n,(x,side*.63,3.32),(x+.18*s,side*.66,2.97),.09,'sun')
        line(n,(x+.18*s,side*.66,2.97),(x-.11*s,side*.69,2.52),.098,'sun',.04)
    line(n,(x+s*.64,-.14,3.28),(x+s*.68,.12,2.93),.083,'sun')
    line(n,(x+s*.68,.12,2.93),(x+s*.69,-.12,2.5),.08,'sun',.045)
    n='Fist'+t
    block(n,x,-.02,2.03,.62,.58,.91,'basalt','sand')
    for i in [-1,0,1]:block(n,x+i*.335,-.36,1.91,.24,.32,.65,'bronze','sand')
    block(n,x-.46*s,-.19,2.09,.27,.32,.56,'sand','edge')
    # Paired sun seals in the pauldrons and greaves, with gold inlay.
    for face in [-1,1]:
        for radius,depth,color in [(.285,.83,'basalt'),(.228,.875,'edge'),(.144,.91,'stone'),(.082,.945,'sun')]:
            line('Arm'+t,(x,face*(depth-.16),4.72),(x,face*depth,4.72),radius,color,radius*.94,4)
        for dx in [-.36,.36]:
            line('Arm'+t,(x+dx,face*.59,4.64),(x+dx,face*.756,4.64),.079,'edge',.058)
    for dx in [-1,1]:
        line('Shin'+t,(s*.76,-.765,1.25),(s*.76+dx*.29,-.704,1.48),.056,'edge')
    line('Shin'+t,(s*.76,-.584,.65),(s*.76,-.565,1.19),.042,'bronze')
    line('Arm'+t,(x+s*.77,0,4.72),(x+s*.86,0,4.72),.19,'bronze',.14,6)
    line('Arm'+t,(x+s*.85,0,4.72),(x+s*.89,0,4.72),.092,'sun',.067,6)
    # Branching fissure on the gauntlet.
    line('Elbow'+t,(x+s*.19,-.66,2.98),(x+s*.42,-.55,3.09),.057,'sun',.014)
# Give the eyes breathing room above the nearer pauldron at sprite scale.
for i in groups['Mask']:
    x,y,z=verts[i]
    verts[i]=(1.26*x,1.15*y-.15,5.58+(z-5.43)*1.12)
for t in ['.L','.R']:
    for i in groups['Arm'+t]:
        x,y,z=verts[i]
        verts[i]=(x,y*.9,z-.19*max(0,min(1,z-3.65)))
    for i in groups['Fist'+t]:
        x,y,z=verts[i]
        ctr=bones['Fist'+t][1].x
        verts[i]=(ctr+(x-ctr)*1.16,1.16*y,z)
mesh=b.data.meshes.new('Sunscar sandstone')
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=b.data.objects.new('Kharok | Carved plates',mesh)
sc.collection.objects.link(obj)
for m in mats.values():mesh.materials.append(m)
for f,c in zip(mesh.polygons,colors):f.material_index=list(mats).index(c)
for n,ids in groups.items():obj.vertex_groups.new(name=n).add(ids,1,'REPLACE')
obj.parent=rig
obj.modifiers.new('Biped','ARMATURE').object=rig
def rotate(n,x=0,y=0,z=0,move=(0,0,0)):
    pb=rig.pose.bones[n]
    basis=pb.bone.matrix_local.to_quaternion()
    pb.rotation_quaternion=basis.inverted()@Q((0,0,1),rad(z))@Q((1,0,0),rad(x))@Q((0,1,0),rad(y))@basis
    pb.location=basis.inverted()@V(move)
    for prop in ('location','rotation_quaternion'):pb.keyframe_insert(data_path=prop,frame=frame)
def pose(act,i,N):
    a=2*pi*i/N;wave=sin(a)
    lean,twist,drop,tilt,side,shift=5,0,0,0,0,0
    crush=0
    if act=='idle':drop=.055*(1-cos(a));lean+=wave*2;tilt=-wave*2
    if act=='walk':drop=.15-.055*wave**2;twist=12*cos(a);side=.105*wave;lean=11
    if act in ['attack','cast']:
        hit=act=='attack'
        lean=([4,-9,-17,9,49,46,35,21,10,5] if hit else [5,14,19,-10,43,39,22,7])[i]
        drop=([0,.09,.03,.1,1.31,1.16,.67,.3,.12,0] if hit else [0,.18,.27,0,1.37,1.12,.43,.03])[i]
        if hit:twist=[0,-16,-28,-8,48,45,26,8,4,0][i]
        tilt=-lean*.47
    if act=='death':
        lean=[-9,-23,-12,19,49,77,63,74,81,85][i]
        drop=[0,.02,.32,.86,1.35,1.87,1.78,1.88,1.89,1.91][i]
        tilt=[-12,-21,-7,14,15,6,8,5,0,-5][i]
        crush=[0,0,0,0,.22,.75,.77,.9,.98,1][i]
        shift=crush*1.36
    rotate('Root',move=(side,shift,-drop))
    rotate('Hip')
    rotate('Chest',lean,0,twist,move=(0,crush*.3,crush*.35))
    rotate('Mask',tilt-7,0,-twist*.43,move=(0,-.1*crush,-.6*crush))
    for s,t in [(1,'.L'),(-1,'.R')]:
        stride=0;lift=0
        if act=='walk':
            stride=-s*21*cos(a)
            lift=max(0,-s*wave)*.38
        bend=math.degrees(math.acos(max(0,min(1,(2.12-drop-lift)/(2.12*cos(rad(stride)))))))
        rotate('Thigh'+t,stride-bend,-s*crush*28)
        rotate('Shin'+t,bend*2)
        rotate('Boot'+t,-stride-bend+lift*32,0,s*6)
        arm,out,elbow,yaw=2,18,-23,0
        if act=='A-pose':out=55;elbow=0;arm=-5
        if act=='idle':out+=wave*2;elbow+=cos(a)*4
        if act=='walk':arm=30*s*cos(a);out=19;elbow=-25+9*s*wave
        if act=='attack':
            if s==-1:
                arm=[2,-46,-115,-97,-78,-75,-64,-38,-15,2][i]
                out=[18,30,23,19,-6,-4,6,14,17,18][i]
                elbow=[-23,-69,-47,-28,-5,-7,-14,-28,-30,-23][i]
            else:arm=[2,18,27,32,18,18,12,8,6,2][i];out+=drop*22
        if act=='cast':
            arm=[2,-42,-62,-52,-58,-58,-32,2][i]
            out=[18,3,0,68,24,25,28,18][i]
            yaw=s*[0,-23,-34,0,0,0,0,0][i]
            elbow=[-23,-36,-52,-31,-5,-8,-24,-23][i]
            if i==2:arm+=s*13
        if act=='death':
            arm=[5,21,11,-14,-35,-67,-59,-68,-77,-83][i]
            out=23+crush*29+sin(i)*5
            elbow=-22+crush*19
        rotate('Arm'+t,arm,-s*out,yaw,move=(s*.17*crush,.12*crush,0))
        rotate('Elbow'+t,elbow,0,0,move=(s*.36*crush,0,0))
        rotate('Fist'+t,0,s*6,move=(0,0,-.18*crush))
timings={'idle':[160]*6,'walk':[85]*8,'attack':[90,100,110,60,75,95,95,90,85,80],'cast':[95,105,110,80,95,100,90,85],'death':[75,85,90,95,100,105,110,115,120,0]}
sc.render.fps=10
sc.frame_end=42
frame=0
for act,ts in [('A-pose',[0]),*timings.items()]:
    sc.timeline_markers.new(act,frame=frame)
    for i in range(len(ts)):
        pose(act,i,len(ts))
        frame+=1
# Correct contact in world space at the keyed poses, retaining rigid joint rotations.
for frame in range(1,43):
    sc.frame_set(frame)
    for part in ['Boot.L','Boot.R','Arm.L','Arm.R']:
        if part.startswith('Arm') and frame<37:continue
        side=part[-2:]
        parts=[part] if part.startswith('Boot') else [part,'Elbow'+side,'Fist'+side]
        low=min((rig.pose.bones[n].matrix @ rig.data.bones[n].matrix_local.inverted() @ V(verts[v])).z for n in parts for v in groups[n])
        if low<0 or (part.startswith('Boot') and (not 7<=frame<=14 or low<.08)):
            pb=rig.pose.bones[part]
            m=pb.matrix.copy()
            m.translation.z-=low
            pb.matrix=m
            pb.keyframe_insert(data_path='location',frame=frame)
            b.context.view_layer.update()
rig.animation_data.action.name='Kharok | 01 Idle 07 Walk 15 Attack 25 Cast 33 Death'
for area in b.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.region_3d.view_distance=12
        space.region_3d.view_location=(0,0,3.2)
        space.region_3d.view_rotation=Q((1,0,0),rad(79))
        space.shading.color_type='MATERIAL'
        space.overlay.show_overlays=False
for name,loc in [('Key',(-4,-6,10)),('Fill',(5,-4,6)),('Rim',(2,4,9))]:
    b.ops.object.light_add(type='AREA',location=loc)
    l=b.context.object;l.name=name;l.data.energy=1050 if name!='Fill' else 490;l.data.shape='DISK';l.data.size=5
    l.rotation_euler=(V((0,0,3))-l.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(-10,-12,8))
cam=sc.camera=b.context.object
cam.rotation_euler=(V((0,0,3.3))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=9.5
sc.render.resolution_x=sc.render.resolution_y=960
sc.render.film_transparent=True
exec((D/'heat.py').read_text())
sc.frame_set(1)
b.ops.object.select_all(action='DESELECT')
rig.select_set(True);b.context.view_layer.objects.active=rig
b.ops.wm.save_as_mainfile(filepath=str(D/'Kharok-Glow.blend'))
np.array(verts,dtype=np.float32).tofile(D/'rest.bin')
mesh.calc_loop_triangles()
tri=np.array([list(f.vertices)+[f.material_index] for f in mesh.loop_triangles],dtype=np.uint32)
tri.tofile(D/'faces.bin')
with open(D/'poses.bin','wb') as out:
    for i in range(1,43):
        sc.frame_set(i)
        ev=obj.evaluated_get(b.context.evaluated_depsgraph_get())
        arr=np.empty(len(verts)*3,dtype=np.float32)
        ev.data.vertices.foreach_get('co',arr)
        arr.tofile(out)

result=dict(vertices=len(verts),bones=len(bones),triangles=len(tri),palette=palette,timings=timings,power=power)
(D/'model.json').write_text(json.dumps(result,indent=2))





