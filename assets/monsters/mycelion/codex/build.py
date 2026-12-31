import bpy as b, math, json, numpy as np
from math import sin,cos,pi,radians as rad
from mathutils import Vector as V, Quaternion as Q, Matrix
from pathlib import Path
D=Path(b.data.filepath).parent
sc=b.context.scene
assert not sc.objects
b.context.preferences.filepaths.save_version=0
ref=b.data.images.load(str(D/'concept-3d.png'))
ref.pack()
ref.use_fake_user=True
palette=dict(peat='422931',shade='211a26',bark='644338',root='956649',cream='f2d4a0',gill='b28567',sun='39dbbf',core='8dfff4',wine='472041',plum='773463',berry='ab5272',moss='778233',fern='a6b743',lamella='d7c490')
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
bone('Canopy','Mask',(0,0,5.71),(0,0,7.21))
for s,t in [(1,'.L'),(-1,'.R')]:
    bone('Arm'+t,'Chest',(1.46*s,0,4.65),(1.46*s,0,3.42))
    bone('Elbow'+t,'Arm'+t,(1.46*s,0,3.42),(1.46*s,0,2.36))
    bone('Fist'+t,'Elbow'+t,(1.46*s,0,2.36),(1.46*s,0,1.6))
    bone('Thigh'+t,'Hip',(.76*s,0,2.64),(.76*s,0,1.53))
    bone('Shin'+t,'Thigh'+t,(.76*s,0,1.53),(.76*s,0,.52))
    bone('Boot'+t,'Shin'+t,(.76*s,0,.52),(.76*s,-.63,.52))
b.ops.object.add(type='ARMATURE')
rig=b.context.object
rig.name='Mycelion | Codex'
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
# Mushroom profiles and radial gills
def bulb(n,x,y,z,w,d,h,c,k=8):
    loft(n,[(x,y,z+h*a,w*r,d*r) for a,r in [(-1,.12),(-.6,.81),(0,1),(.66,.77),(1,.13)]],[c],k)
def mushroom(n,x,y,z,r,big=False):
    count=48 if big else 12
    def pos(t,f,h):
        ripple=1+.044*sin(5*t)+.026*cos(9*t)
        rise=f*(.048*sin(6*t+.6)+.028*sin(3*t)+.11*max(0,-sin(t))**6) if big else .025*f*sin(4*t)
        return V((x+r*f*cos(t)*ripple,y+r*.86*f*sin(t)*ripple,z+r*(h+rise)))
    profile=[(.16,-.24),(.43,-.165),(.73,-.105),(.965,-.047),(1,0),(.975,.055),(.82,.16),(.58,.235),(.37,.356),(.19,.413),(.035,.437)]
    start=len(verts)
    for f,h in profile:
        for j in range(count):verts.append(tuple(pos(2*pi*j/count,f,h)))
    groups.setdefault(n,[]).extend(range(start,len(verts)))
    for i in range(len(profile)-1):
        for j in range(count):
            a=start+i*count+j;b=start+i*count+(j+1)%count
            faces.append([a,b,b+count,a+count])
            colors.append(('gill' if j%2 else 'cream') if i<3 else ['wine','berry','plum','plum','wine','plum','berry'][i-3])
    faces.append(list(range(len(verts)-count,len(verts))));colors.append('berry')
    faces.append(list(reversed(range(start,start+count))));colors.append('gill')
    if big:
        for j in range(32):
            t=j*pi/16
            line(n,pos(t,.25,-.228),pos(t,.94,-.055),.036,'cream' if j%3 else 'lamella',.071)
        for j in range(19):
            t=j*2*pi/19
            f,h=[(.75,.188),(.58,.238),(.87,.131),(.68,.21)][j%4]
            p=pos(t,f,h)
            q=[.217,.142,.099,.169][j%4]
            bulb(n,*p,q,q,q*.78,'sun')
    elif r>.66:
        for j in range(7):
            p=pos(j*2*pi/7,.68,.208)
            bulb(n,*p,.06,.06,.038,'sun')
def moss(n,x,y,z,w):
    for j in range(10):
        t=j*pi/5
        a=x+w*cos(t);b=y+w*sin(t)
        bulb(n,a,b,z+.065*sin(3*t),.215,.195,.17,'moss' if j%3 else 'fern',6)
        if j%2:line(n,(a,b,z),(a+.035,b,z-.23-.07*cos(2*t)),.12,'fern',.022)
def stem(n,x,z1,z2,r):
    block(n,x,0,(z1+z2)/2,r,r,z2-z1,'peat','bark')
    for j in range(7):
        a=2*pi*j/7
        path=[(x+.79*r*cos(a+t*.56),.79*r*sin(a+t*.56),z1+t*(z2-z1)) for t in [.1,.46,.87]]
        for p,q in zip(path,path[1:]):line(n,p,q,r*.27,'bark' if j%3 else 'root',r*.32)
stem('Hip',0,2.32,3.42,.93)
n='Chest'
loft(n,[(0,0,2.95,.76,.52),(0,0,3.59,1.03,.7),(0,0,4.38,1.52,.94),(0,0,4.77,1.35,.86),(0,0,5.04,.66,.54)],['root','bark','gill','cream'],12)
for i in range(4):
    z=2.75+.405*i
    w=.71+i*.187
    for s in [-1,1]:
        for face in [-1,1]:
            line(n,(0,face*(.67+i*.1),z),(s*w*.86,face*(.37+i*.081),z+.44),.18,'cream' if face<0 else 'gill',.285)
            line(n,(0,face*(.66+i*.1),z-.15),(s*w*.69,face*(.35+i*.08),z+.22),.116,'gill',.17)
for face in [-1,1]:
    for x,z,r in [(0,4.37,.235),(-.72,4.05,.157),(.72,4.05,.157)]:
        y=face*(1.06-abs(x)*.17)
        bulb(n,x,y,z,r*1.3,r*.76,r*1.36,'peat')
        bulb(n,x,y+.10*face,z,r,r*.74,r*1.1,'sun')
        bulb(n,x,y+face*(.1+r*.65),z,r*.48,.06,r*.57,'core')
moss(n,0,0,4.73,.95)
n='Mask'
stem(n,0,4.61,5.96,.704)
block(n,0,-.52,5.32,.77,.49,1.05,'shade')
for s in [-1,1]:
    line(n,(s*.114,-1.013,5.26),(s*.51,-.962,5.46),.088,'core',.105)
    line(n,(s*.057,-1.035,5.37),(s*.74,-.78,5.79),.117,'bark',.183)
    line(n,(s*.39,-.91,5.19),(s*.63,-.79,4.82),.13,'root',.033)
    line(n,(s*.15,-.99,5.3),(s*.25,-1,4.74),.122,'bark',.023)
line(n,(0,-.997,5.62),(0,-1.14,4.93),.153,'root',.046)
mushroom('Canopy',0,0,5.89,2.69,True)
mushroom('Canopy',0,.04,7.01,.92)
for s,t in [(1,'.L'),(-1,'.R')]:
    mushroom('Canopy',s*1.04,.26,6.58,.615)
    x=.76*s
    stem('Thigh'+t,x,1.38,2.8,.55)
    moss('Thigh'+t,x,0,2.44,.46)
    stem('Shin'+t,x,.32,1.79,.54)
    moss('Shin'+t,x,0,1.41,.445)
    mushroom('Shin'+t,x+s*.51,-.12,1.64,.32)
    n='Boot'+t
    block(n,x,-.173,.303,.79,.9,.606,'peat','bark')
    for j in [-1,0,1]:block(n,x+.369*j,-.775,.244,.288,.423,.488,'bark','root')
    moss(n,x,-.3,.535,.584)
    x=1.46*s;n='Arm'+t
    stem(n,x,3.29,4.99,.591)
    mushroom(n,x,0,4.95,.72)
    mushroom(n,x+s*.53,-.07,4.53,.43)
    mushroom(n,x-s*.09,-.49,4.71,.34)
    line(n,(x-.35*s,-.46,4.68),(x+.27*s,-.54,4.05),.13,'cream',.104)
    line(n,(x+.27*s,-.54,4.05),(x+.43*s,-.33,3.49),.104,'cream',.024)
    n='Elbow'+t
    stem(n,x,2.14,3.56,.62)
    line(n,(x+.39*s,-.386,3.33),(x-.26*s,-.58,2.71),.095,'gill',.145)
    moss(n,x,0,2.61,.561)
    mushroom(n,x+s*.48,-.09,3.03,.353)
    n='Fist'+t
    block(n,x,-.02,2.03,.71,.69,.92,'peat','bark')
    for i in [-1,0,1]:block(n,x+i*.383,-.4,1.91,.245,.36,.65,'bark','root')
    block(n,x-.53*s,-.24,2.09,.271,.32,.56,'root')
    moss(n,x,0,2.32,.582)
    mushroom(n,x+s*.24,-.49,2.32,.466)

mesh=b.data.meshes.new('Bog canopy')
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=b.data.objects.new('Mycelion | Mycelium',mesh)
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
        lean=([4,-9,-17,9,49,46,35,21,10,5] if hit else [5,12,19,28,-5,0,9,5])[i]
        drop=([0,.09,.03,.1,1.31,1.16,.67,.3,.12,0] if hit else [0,.34,.62,.98,0,.05,.2,0])[i]
        if hit:twist=[0,-16,-28,-8,48,45,26,8,4,0][i]
        tilt=-lean*.62
    if act=='death':
        lean=[-9,-23,-12,19,49,77,63,74,81,85][i]
        drop=[0,.02,.32,.86,1.35,1.87,1.78,1.88,1.89,1.91][i]
        tilt=[-12,-21,-7,14,15,6,8,5,0,-5][i]
        crush=[0,0,0,0,.22,.75,.77,.9,.98,1][i]
        shift=crush*1.36
    rotate('Root',move=(side,shift,-drop))
    rotate('Hip')
    rotate('Chest',lean,0,twist,move=(0,crush*.3,crush*.35))
    rotate('Mask',tilt-11,0,-twist*.43,move=(0,-.1*crush,-.6*crush))
    spread=1
    nod=0
    if act=='cast':
        spread=[1,.94,.86,.78,1.29,1.17,1.04,1][i]
        nod=[0,6,12,14,-8,-5,2,0][i]
    if act=='walk':nod=4*sin(2*a)
    if act=='idle':spread=1+.019*(1-cos(a));nod=2*wave
    if act=='death':spread=1-.24*crush;nod=-24*crush
    rotate('Canopy',nod,side*20,0,move=(0,0,-.14*crush))
    cap=rig.pose.bones['Canopy']
    cap.scale=(spread,1+(spread-1)*.57,spread)
    cap.keyframe_insert(data_path='scale',frame=frame)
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
                out=[18,34,43,31,-6,-4,6,14,17,18][i]
                elbow=[-23,-69,-47,-28,-5,-7,-14,-28,-30,-23][i]
            else:arm=[2,18,27,32,18,18,12,8,6,2][i];out+=drop*22
        if act=='cast':
            arm=[2,-19,-25,-28,-29,-15,0,2][i]
            out=[18,12,11,9,52,43,28,18][i]
            yaw=s*[0,-8,-9,-12,0,0,0,0][i]
            elbow=[-23,-27,-35,-43,-22,-19,-19,-23][i]
            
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
rig.animation_data.action.name='Mycelion | 01 Idle 07 Walk 15 Attack 25 Cast 33 Death'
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
b.ops.object.camera_add(location=(-6,-14,6.1))
cam=sc.camera=b.context.object
cam.rotation_euler=(V((0,0,3.65))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=10.1
sc.render.resolution_x=sc.render.resolution_y=960
sc.render.film_transparent=True
exec((D/'heat.py').read_text())
sc.frame_set(1)
b.ops.object.select_all(action='DESELECT')
rig.select_set(True);b.context.view_layer.objects.active=rig
b.ops.wm.save_as_mainfile(filepath=str(D/'Mycelion-Codex.blend'))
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







