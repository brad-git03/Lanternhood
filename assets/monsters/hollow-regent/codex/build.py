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
palette=dict(night='1c1728',iron='40394b',steel='655f72',silver='b4aaa5',bronze='9a6134',gold='e4aa56',aqua='45e6ea',light='c8ffff',highlight='ffe4a2',wine='611631',red='aa3045')
mats={}
for name,col in palette.items():
    mat=mats[name]=b.data.materials.new(name)
    mat.diffuse_color=[(x/255)**2.2 for x in bytes.fromhex(col)]+[1]
    if name in ['aqua','light']:
        mat.use_nodes=True
        node=mat.node_tree.nodes.get('Principled BSDF')
        node.inputs['Emission Color'].default_value=mat.diffuse_color
        node.inputs['Emission Strength'].default_value=2

    if name not in ['aqua','light']:
        mat.use_nodes=True
        bs=mat.node_tree.nodes.get('Principled BSDF')
        bs.inputs['Roughness'].default_value=.72
        bs.inputs['Metallic'].default_value=.28 if name not in ['wine','red'] else 0
        noise=mat.node_tree.nodes.new('ShaderNodeTexNoise')
        noise.location=(-590,-60)
        noise.inputs['Scale'].default_value=37
        bump=mat.node_tree.nodes.new('ShaderNodeBump')
        bump.location=(-295,-110)
        bump.inputs['Strength'].default_value=.19
        bump.inputs['Distance'].default_value=.028
        mat.node_tree.links.new(noise.outputs[0],bump.inputs['Height'])
        mat.node_tree.links.new(bump.outputs[0],bs.inputs['Normal'])
    mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=mat.diffuse_color
weights=[]
bones={}
def bone(n,p,start,end): bones[n]=(p,V(start),V(end))
bone('Root',None,(0,0,0),(0,0,.5))
bone('Hip','Root',(0,0,3.11),(0,0,3.65))
bone('Chest','Hip',(0,0,3.65),(0,0,5.47))
bone('Helm','Chest',(0,-.18,5.47),(0,-.18,6.55))
bone('Blade','Root',(0,0,0),(0,0,3.16))
for s,t in [(1,'.L'),(-1,'.R')]:
    x=s*1.256
    bone('Arm'+t,'Chest',(x,0,5.23),(x,0,3.98))
    bone('Mantle'+t,'Chest',(x,0,5.23),(x,0,5.77))
    bone('Elbow'+t,'Arm'+t,(x,0,3.98),(x,0,2.73))
    bone('Hand'+t,'Elbow'+t,(x,0,2.652),(x,0,2.27))
    x=s*.67
    bone('Thigh'+t,'Hip',(x,0,3.11),(x,0,1.86))
    bone('Shin'+t,'Thigh'+t,(x,0,1.86),(x,0,.61))
    bone('Boot'+t,'Shin'+t,(x,0,.61),(x,-.66,.61))
    bone('Cape'+t,'Chest',(0,.56,5.33),(0,.88,3.06))
    bone('Hem'+t,'Cape'+t,(0,.88,3.06),(0,1.2,.79))
b.ops.object.add(type='ARMATURE')
rig=b.context.object
rig.name='Hollow Regent | Codex'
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

def bulb(n,x,y,z,w,d,h,c,k=8):
    loft(n,[(x,y,z+h*a,w*r,d*r) for a,r in [(-1,.12),(-.6,.81),(0,1),(.66,.77),(1,.13)]],[c],k)
def vine(n,points,radii,col,k=7):
    path=list(map(V,points))
    axis=V((1,0,0))
    first=len(verts)
    for j,(p,r) in enumerate(zip(path,radii)):
        tangent=(path[min(j+1,len(path)-1)]-path[max(j-1,0)]).normalized()
        axis=axis-tangent*axis.dot(tangent)
        if axis.length<.01:axis=tangent.orthogonal()
        axis.normalize()
        up=tangent.cross(axis)
        start=len(verts)
        for a in range(k):
            q=a*2*pi/k
            verts.append(tuple(p+r*(axis*cos(q)+up*sin(q))))
            if j:
                u=start+a;v=start+(a+1)%k
                faces.append([u-k,v-k,v,u]);colors.append(col)
    faces.extend([list(reversed(range(first,first+k))),list(range(start,start+k))])
    colors.extend([col,col])
    groups.setdefault(n,[]).extend(range(first,len(verts)))

def gem(n,x,y,z,r,col):
    loft(n,[(x,y,z-r,.01,.01),(x,y,z,.71*r,.47*r),(x,y,z+r,.01,.01)],[col],4,0)
n='Chest'
loft(n,[(0,0,3.22,.54,.42),(0,0,3.75,.66,.44),(0,0,4.74,1.16,.66),(0,0,5.13,1.21,.58),(0,0,5.42,.59,.45)],['iron','night','iron','silver'],12)
bulb(n,0,-.58,4.44,.39,.2,.53,'aqua')
gem(n,0,-.8,4.44,.233,'light')
gem(n,0,-.77,4.97,.416,'silver')
block('Hip',0,0,3.13,.83,.57,.91,'iron')
block('Hip',0,0,3.51,.915,.669,.352,'bronze','gold')
gem('Hip',0,-.669,3.51,.4,'gold')
gem('Hip',0,-.808,3.51,.164,'light')
loft('Hip',[(0,-.716,1.56,.02,.03),(0,-.697,2.19,.36,.07),(0,-.612,3.42,.257,.07)],['wine','red'])
gem('Hip',0,-.79,2.65,.32,'bronze')
for s in [-1,1]:
    for i in range(3):
        z=3.96+.36*i
        vine(n,[(s*(.62+.189*i),-.12,z+.22),(s*(.54+.117*i),-.51,z-.064),(s*.18,-.788,z+.135)],[.155,.147,.064],'silver',6)
    vine(n,[(0,-.65,5.19),(.59*s,-.674,5.33),(1.28*s,-.524,5.19),(1.5*s,.02,5.28),(1*s,.54,5.33),(0,.61,5.21)],[.19,.272,.26,.32,.275,.24],'red')
    disc(n,1.02*s,-.789,5.12,.25,'gold')
    gem(n,1.02*s,-.849,5.12,.155,'bronze')
    for j in range(3):
        z=4.87-.044*j
        loft(n,[(s*(1.04+.32*j),-.51,z-.68+.16*(j%2),.01,.01),(s*(1.04+.25*j),-.56,z,.233,.14),(s*(1+.174*j),-.25,5.36,.21,.25)],['wine','red'])
n='Helm'
block(n,0,-.15,5.99,.692,.659,1.341,'iron','steel',10)
block(n,0,-.713,5.84,.577,.243,.954,'night')
for s in [-1,1]:
    vine(n,[(.112*s,-.955,5.38),(.173*s,-.98,5.88),(.509*s,-.839,6.01),(.572*s,-.716,6.35)],[.064,.096,.084,.058],'gold')
    line(n,(.125*s,-.975,6.032),(.427*s,-.941,6.155),.074,'light',.091)
    line(n,(0,-1,6.115),(.548*s,-.784,6.395),.074,'gold',.105)
    line(n,(.387*s,-.78,5.958),(.387*s,-.75,5.45),.214,'steel',.127)
loft(n,[(0,-.186,6.36,.764,.772),(0,-.186,6.46,.83,.859),(0,-.186,6.71,.804,.83),(0,-.186,6.772,.872,.85)],['bronze','gold','highlight'],12)
for j in range(9):
    a=2*pi*j/9
    h=[1.08,.72,.94,.62,.82,.82,.62,.94,.72][j]
    def pt(r,z):return (r*sin(a),-.19-r*cos(a),z)
    vine(n,[pt(.72,6.49),pt(.841,6.77),pt(.965,6.58+h*.74),pt(1.055,6.68+h)],[.212,.115,.17,.01],'gold',5)
    gem(n,*pt(.848,6.58),.091,'highlight')
gem(n,0,-1.052,6.56,.395,'bronze')
gem(n,0,-1.189,6.56,.239,'aqua')
for s,t in [(1,'.L'),(-1,'.R')]:
    x=s*.67
    n='Thigh'+t
    block(n,x,0,2.62,.454,.451,1.43,'night','iron')
    for j in range(3):
        z=2.42+.336*j
        loft(n,[(x+s*.204,-.102,z-.3,.503,.567),(x+s*.173,-.09,z-.198,.489,.557),(x+s*.136,-.05,z+.282,.42,.508)],['gold','steel'])
    n='Shin'+t
    loft(n,[(x,0,.4,.51,.488),(x,0,.68,.456,.445),(x,.05,1.23,.37,.38),(x,0,1.762,.527,.524),(x,0,1.98,.405,.401)],['bronze','iron','steel','gold'])
    block(n,x,-.364,1.824,.48,.289,.695,'steel','gold',6)
    gem(n,x,-.633,1.794,.183,'gold')
    for sign in [-1,1]:
        line(n,(x,-.431,1.18),(x+.323*sign,-.321,1.52),.055,'gold')
    n='Boot'+t
    block(n,x,-.191,.255,.526,.803,.511,'night','steel')
    for j in range(3):
        block(n,x,-.73+.249*j,.243+.081*j,.525,.389,.367,'iron','steel')
    x=1.256*s
    n='Arm'+t
    block(n,x,0,4.58,.388,.394,1.56,'night','steel')
    block(n,x,0,4.25,.426,.412,.26,'silver')
    n='Mantle'+t
    loft(n,[(x,0,4.843,.77,.72),(x,0,4.948,.895,.823),(x,0,5.07,.84,.778),(x,0,5.448,.657,.646),(x,0,5.597,.347,.369)],['bronze','gold','iron','steel'])
    vine(n,[(x,0,5.344),(x+s*.323,0,5.723),(x+s*.335,0,6.1),(x+s*.197,0,6.349)],[.284,.193,.114,.009],'steel')
    line(n,(x+.439*s,0,5.156),(x+.876*s,0,5.799),.215,'steel',.012)
    line(n,(x-.228*s,-.732,5.037),(x+.174*s,-.12,5.594),.087,'gold')
    n='Elbow'+t
    loft(n,[(x,0,2.836,.277,.27),(x,0,2.978,.42,.409),(x,0,3.096,.335,.331),(x,0,3.811,.489,.433),(x,0,3.92,.389,.38),(x,0,4.079,.258,.254)],['bronze','gold','steel','gold','iron'])
    gem(n,x,-.4,3.711,.267,'gold')
    block('Hand'+t,x,0,2.652,.347,.345,.588,'iron','silver')
    for j in [-1,0,1]:
        block('Hand'+t,x+.166*j,-.226,2.614,.117,.15,.396,'silver','steel')
    # Twin torn panels, each weighted along the shoulder, middle and hem.
    start=len(verts)
    for k in range(9):
        f=k/8
        for j in range(13):
            u=j/12
            p=(s*(.025+.17*f+u*(1.26+.91*f)),.56+.64*f+.092*cos(6*pi*u)+.14*sin(3*f),5.33-4.54*f+(.36*sin(j*8.2)+.38*(j%2) if k==8 else 0))
            verts.append(p)
            if k and j:
                q=len(verts)-1
                face=[q-14,q-13,q,q-1][::s]
                faces.extend([face,face[::-1]])
                colors.extend(['wine','red' if j%4!=2 else 'wine'])
    for k in range(9):
        for j in range(13):
            q=start+k*13+j
            u=k/4
            for boneId,w in [('Cape'+t,max(0,1-u)),('Hem'+t,min(1,u))]:
                if w:weights.append((boneId,q,w))
n='Blade'
# Grip centre at origin, sword points up its local Z axis.
line(n,(0,0,-.795),(0,0,.452),.104,'wine')
gem(n,0,0,-.824,.206,'gold')
for s in [-1,1]:
    vine(n,[(0,0,.408),(.43*s,0,.394),(.723*s,0,.566),(.767*s,0,.78)],[.156,.125,.098,.017],'gold')
loft(n,[(0,0,.436,.237,.109),(0,0,.792,.359,.129),(0,0,.963,.289,.122),(0,0,2.59,.228,.094),(0,0,3.16,.009,.008)],['steel','silver','silver','highlight'],4,0)
for side in [-1,1]:
    gem(n,0,side*.136,.516,.243,'bronze')
    gem(n,0,side*.207,.527,.135,'aqua')
    line(n,(0,side*.119,.829),(0,side*.087,2.597),.049,'steel',.015)
    for j in range(2):line(n,(side*.246,0,1.13+.318*j),(side*.302,0,1.214+.318*j),.054,'iron',.011)

mesh=b.data.meshes.new('Regalia')
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=b.data.objects.new('Hollow Regent | Crown and plate',mesh)
sc.collection.objects.link(obj)
for m in mats.values():mesh.materials.append(m)
for f,c in zip(mesh.polygons,colors):f.material_index=list(mats).index(c)
for n,ids in groups.items():obj.vertex_groups.new(name=n).add(ids,1,'REPLACE')
obj.parent=rig
obj.modifiers.new('Biped','ARMATURE').object=rig

for key,idx,w in weights:
    group=obj.vertex_groups.get(key) or obj.vertex_groups.new(name=key)
    group.add([idx],w,'REPLACE')
times={'idle':[170]*6,'walk':[110,95,105,110]*2,'attack':[105,105,110,85,80,85,85,95,90,80],'attack-thrust':[90,100,110,70,75,90,95,90],'attack-slam':[110,130,140,160,105,115,100,90,105,100],'cast':[105,120,150,165,105,110,115,90],'death':[100,110,115,110,120,100,110,120,125,0]}
def rot(x=0,y=0,z=0):return Q((0,0,1),rad(z))@Q((1,0,0),rad(x))@Q((0,1,0),rad(y))
def setpose(name,pos,q):
    p=rig.pose.bones[name]
    parent,base,_=bones[name]
    transform=Matrix.Translation(pos)@q.to_matrix().to_4x4()@Matrix.Translation(-base)
    transforms[name]=transform
    local=transforms[parent].inverted()@transform if parent else transform
    bind=p.bone.matrix_local
    p.matrix_basis=bind.inverted()@local@bind
    for key in ['rotation_quaternion','location']:p.keyframe_insert(data_path=key,frame=frame)
def chain(n,m,a,c,pole):
    v=c-a
    mid=(a+c)*.5
    up=V(pole)-v.normalized()*v.normalized().dot(V(pole))
    joint=mid+up.normalized()*math.sqrt(max(0,1.25**2-v.length**2/4))
    for key,start,end in [(n,a,joint),(m,joint,c)]:
        q=V((0,0,-1)).rotation_difference(end-start)
        setpose(key,start,q)
        stretch=(end-start).length/1.25
        pb=rig.pose.bones[key]
        pb.scale=(1,stretch,1)
        pb.keyframe_insert(data_path='scale',frame=frame)
        transforms[key]=transforms[key]@Matrix.Translation(bones[key][1])@Matrix.Diagonal((1,1,stretch,1))@Matrix.Translation(-bones[key][1])
def pose(act,i,N):
    phase=i*2*pi/N
    w=sin(phase);c=cos(phase)
    def f(*a):return a[i]
    def v(*a):return V(a[i])
    drop=turn=tilt=lean=step=slide=fall=lift=flow=0
    R=(-1.75,-.69,2.91);L=(1.7,-.39,2.83);G=(-.69,-.09,-.74)
    right,left,aim=map(V,[R,L,G])
    if act=='idle':
        lift=.104*(1-c);tilt=4*w;flow=.18*w
        right.z+=lift*.45;left.z+=lift*.78
    if act=='walk':
        step=.71*c;drop=.15+.095*sin(2*phase);lean=6;turn=9*c;flow=.29*w
        right+=V((-.06*w,.49*c,.16*w));left+=V((.11*w,-.674*c,.16*c))
        aim+=V((.055*w,.086*c,-.099*w))
    if act=='attack':
        turn=f(0,-26,-47,-53,31,58,51,32,13,0);lean=f(0,-2,-6,1,23,27,24,14,5,0)
        drop=f(0,.13,.22,.29,.39,.51,.47,.29,.13,0)
        flow=f(0,.2,.51,.67,-.24,-.91,-.75,-.43,.11,0)
        right=v(R,(-2.23,-.49,3.91),(-2.06,-.23,5.1),(-1.87,.32,5.67),(-.46,-2.65,4.08),(.73,-2.53,3.14),(.98,-2.27,2.91),(-.12,-2,3.08),(-1.41,-1.38,3.07),R)
        aim=v(G,(-.48,-.68,.34),(-.59,.1,.82),(-.35,.59,.8),(.52,-.76,-.38),(.798,-.27,-.536),(.81,-.31,-.52),(.21,-.88,-.41),(-.37,-.81,-.42),G)
        left+=V((.34,-1.55,1.55))*f(0,.43,.8,1,-.41,-.52,-.32,.1,.12,0)
    if act=='attack-thrust':
        step=f(0,-.34,-.44,1.1,1.04,.85,.21,0);slide=f(0,-.27,-.37,.74,.72,.49,.14,0)
        drop=f(0,.39,.69,.62,.63,.59,.25,0);lean=f(0,8,14,26,24,18,7,0)
        turn=f(0,-14,-19,27,26,19,8,0)
        right=v(R,(-1.27,-.55,3.32),(-1.05,-.34,3.56),(-.65,-3.94,3.88),(-.65,-3.88,3.98),(-.78,-3.26,3.85),(-1.37,-1.4,3.31),R)
        aim=v(G,(-.11,-1,-.17),(0,-1,0),(.091,-1,0),(.091,-1,0),(0,-1,-.06),(-.22,-1,-.23),G)
        left+=V((.52,1.88,1.19))*f(0,.3,.42,1,.92,.74,.31,0)
    if act=='attack-slam':
        lean=f(0,-3,-10,-16,55,57,53,38,14,0);drop=f(0,.14,.08,.03,1.49,1.53,1.49,1.04,.39,0)
        tilt=f(0,0,-8,-12,-21,-19,-19,-12,-7,0)
        right=v(R,(-.42,-1.54,4.07),(-.26,-1.36,5.91),(-.24,-1.21,6.98),(-.09,-2.82,2.74),(-.08,-2.78,2.68),(-.09,-2.8,2.74),(-.17,-2.41,3.03),(-1.14,-1.69,3.29),R)
        aim=v(G,(-.19,-.26,.96),(-.06,.48,.87),(0,.85,.52),(0,-.514,-.858),(0,-.532,-.844),(0,-.51,-.86),(-.1,-.51,-.82),(-.34,-.65,-.67),G)
        if 1<=i<=7:left=right-aim.normalized()*.52+V((.039,0,0))
    if act=='cast':
        tilt=f(0,-10,-19,-26,11,8,4,0);lean=f(0,0,-4,-8,12,12,6,0)
        drop=f(0,.13,.055,0,.37,.35,.18,0)
        right=v(R,(-1.99,-1,3.51),(-2.53,-.66,4.48),(-2.76,-.44,5.24),(-2.46,-1.06,3.19),(-2.36,-1.1,3.18),(-1.82,-.89,3.06),R)
        aim=v(G,(-.43,-.76,.49),(-.23,-.21,1),(0,0,1),(-.17,-.14,-1),(-.17,-.14,-1),(-.33,-.46,-.8),G)
        left=v(L,(.91,-1.07,3.97),(.42,-1.01,4.43),(.22,-1.03,4.66),(1.22,-2.65,4.55),(1.27,-2.62,4.37),(1.62,-1.48,3.59),L)
    if act=='death':
        fall=f(0,0,0,.08,.24,.69,.97,1,1,1)
        drop=f(0,.1,.33,.68,1.15,1.8,2.26,2.42,2.45,2.45)
        lean=f(-9,-22,-9,12,31,67,87,92,94,94)
        tilt=f(-14,-19,-4,12,8,-5,-10,-9,-9,-9)
        slide=-1.2*fall
        right=v(R,(-1.99,-.32,3.76),(-1.92,-.47,2.69),(-1.71,-.85,2.05),(-1.69,-1.32,.98),(-1.86,-1.79,.44),(-1.87,-1.81,.35),(-1.9,-1.93,.34),(-1.96,-1.95,.34),(-1.96,-1.95,.34))
        left=v((.68,-1.07,4.09),(.31,-.73,4.72),(.26,-.96,4.28),(.25,-1.32,3.47),(.49,-1.5,2.74),(1.4,-2.1,.78),(1.57,-2.14,.37),(1.66,-2.04,.34),(1.67,-2.05,.34),(1.67,-2.05,.34))
    base=V((0,-slide,-drop))
    setpose('Root',base,Q())
    hip=base+V((0,0,3.11))
    setpose('Hip',hip,rot(72*fall))
    pivot=base+V((0,0,3.65+lift))
    q=rot(lean,0,turn)
    setpose('Chest',pivot,q)
    setpose('Helm',pivot+q@V((0,-.18,1.82)),rot(lean+tilt,0,turn*.4))
    bladepos=right.copy()
    if act=='death' and i>=2:
        bladepos=V((-2.16,-1.04,1.31 if i==2 else .28))
        aim=V((.91,-.42,-.38 if i==2 else 0))
    direction=aim.normalized()
    if direction.z<0 and bladepos.z+direction.z*3.16<.035:
        direction.z=-(bladepos.z-.035)/3.16
        flat=V((direction.x,direction.y,0)).normalized()*math.sqrt(1-direction.z**2)
        direction.x=flat.x;direction.y=flat.y
    across=direction.cross(V((.05,1,.09))).normalized()
    if act=='attack-thrust' and i in [1,2,3,4,5]:
        across=direction.cross(V((1,0,.24))).normalized()
    if act=='death' and i>2:across=direction.cross(V((0,0,1))).normalized()
    bladeRot=Matrix((across,direction.cross(across),direction)).transposed().to_quaternion()
    setpose('Blade',bladepos,bladeRot)
    for s,t in [(1,'.L'),(-1,'.R')]:
        shoulder=pivot+q@V((s*1.256,0,1.58))
        hand=right if s<0 else left
        if act=='A':hand=shoulder+V((s*2.04,0,-1.44))
        chain('Arm'+t,'Elbow'+t,shoulder,hand,(s*.8,.62,-.73))
        gripping=(s<0 and (act!='death' or i<2)) or (s>0 and act=='attack-slam' and 1<=i<=7)
        if gripping and act!='A':
            gripAxis=direction if direction.z>=0 else -direction
            handRot=V((0,0,1)).rotation_difference(gripAxis)
        else:handRot=rot(-73 if act=='cast' and s>0 and i in [4,5] else 0,0,-s*14)
        setpose('Hand'+t,hand,handRot)
        setpose('Mantle'+t,shoulder,q@rot(0,-s*max(0,hand.z-4.45)*14))
        ankle=V((s*.67,s*step,.61+(.38*max(0,s*w) if act=='walk' else 0)))
        if act=='death':ankle+=V((.68*s*fall,fall*1.24+(1 if s>0 else -1)*drop*.26,0))
        chain('Thigh'+t,'Shin'+t,hip+V((s*.67,0,0)),ankle,(s*.12,-1,0))
        setpose('Boot'+t,ankle,rot(0,0,s*(6+fall*27)))
        top=pivot+q@V((0,.56,1.68))+V((0,0,.26*drop*(1-fall)+.23*abs(flow)))
        drape=rot(8+abs(step)*7+drop*16+fall*25,s*3+flow*12,turn*.38)
        setpose('Cape'+t,top,drape)
        setpose('Hem'+t,top+drape@V((0,.32,-2.27)),rot(10+abs(step)*11+drop*20+fall*2+flow*11,s*5+flow*24,turn*.22))
frame=0
for act,ts in [('A',[0]),*times.items()]:
    sc.timeline_markers.new(act,frame=frame)
    for i in range(len(ts)):
        transforms={}
        pose(act,i,len(ts))
        frame+=1
sc.frame_end=60
sc.render.fps=10
rig.animation_data.action.name='Regent | March • Cleave • Impale • Guillotine • Decree • Fall'




for area in b.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.region_3d.view_distance=12
        space.region_3d.view_location=(0,0,3.88)
        space.region_3d.view_rotation=Q((1,0,0),rad(79))
        space.shading.color_type='MATERIAL'
        space.overlay.show_overlays=False
for name,loc in [('Key',(-4,-6,10)),('Fill',(5,-4,6)),('Rim',(2,4,9))]:
    b.ops.object.light_add(type='AREA',location=loc)
    l=b.context.object;l.name=name;l.data.energy=1050 if name!='Fill' else 490;l.data.shape='DISK';l.data.size=5
    l.rotation_euler=(V((0,0,3))-l.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(-6,-14,6.1))
cam=sc.camera=b.context.object
cam.rotation_euler=(V((0,0,3.88))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=10.15
sc.render.resolution_x=sc.render.resolution_y=960
sc.render.film_transparent=True
sc.render.engine='CYCLES'
sc.cycles.samples=16
sc.cycles.use_denoising=True
sc.frame_set(1)
b.ops.object.select_all(action='DESELECT')
rig.select_set(True);b.context.view_layer.objects.active=rig
b.ops.wm.save_as_mainfile(filepath=str(D/'Hollow-Regent.blend'))
np.array(verts,dtype=np.float32).tofile(D/'rest.bin')
mesh.calc_loop_triangles()
tri=np.array([list(f.vertices)+[f.material_index] for f in mesh.loop_triangles],dtype=np.uint32)
tri.tofile(D/'faces.bin')
with open(D/'poses.bin','wb') as out:
    for i in range(1,61):
        sc.frame_set(i)
        ev=obj.evaluated_get(b.context.evaluated_depsgraph_get())
        arr=np.empty(len(verts)*3,dtype=np.float32)
        ev.data.vertices.foreach_get('co',arr)
        arr.tofile(out)


clips={}
for act,ts in times.items():
    clip=dict(framesPerDirection=len(ts),durationMs=ts,playback='loop' if act in ('idle','walk') else ('hold-last' if act=='death' else 'once'))
    if act.startswith('attack'):clip['impactIndex']=3 if act=='attack-thrust' else 4
    if act=='cast':clip['releaseIndex']=4
    clips[act]=clip
kit=dict(id='hollow-regent',name='Hollow Regent',frameSize=dict(width=96,height=96),groundAnchor=dict(x=48,y=90),rowOrder=['se','sw','nw','ne'],sheetPattern='hollow-regent-{action}-4dir.png',clips=clips)
(D/'hollow-regent-animation.json').write_text(json.dumps(kit,indent=2))
result=dict(vertices=len(verts),bones=len(bones),palette=palette,timings=times)
(D/'model.json').write_text(json.dumps(result,indent=2))
