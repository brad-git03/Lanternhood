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
palette=dict(night='171326',iron='39364d',steel='655e79',silver='b7a4a2',bronze='846e71',gold='e2c9ad',aqua='ee46ff',light='ffadff',highlight='ffdebf',wine='251b39',red='493260',sash='812e61')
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
    x=s*.76
    bone('Thigh'+t,'Hip',(x,0,3.11),(x,0,1.86))
    bone('Shin'+t,'Thigh'+t,(x,0,1.86),(x,0,.61))
    bone('Boot'+t,'Shin'+t,(x,0,.61),(x,-.66,.61))
    bone('Cape'+t,'Chest',(0,.56,5.33),(0,.88,3.06))
    bone('Hem'+t,'Cape'+t,(0,.88,3.06),(0,1.2,.79))
b.ops.object.add(type='ARMATURE')
rig=b.context.object
rig.name='Vharok | Codex'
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
loft(n,[(0,0,3.24,.56,.46),(0,0,3.86,.66,.49),(0,0,4.83,1.24,.68),(0,0,5.36,1.12,.54)],['iron','night','steel'],12)
vine(n,[(0,-.51,3.65),(0,-.74,4.8),(0,-.68,5.25)],[.015,.084,.04],'aqua')
for s in [-1,1]:
    for j in range(4):
        z=3.89+j*.335
        a=.78+j*.12
        vine(n,[(s*a,-.04,z+.2),(s*a*.86,-.48,z),(s*a*.5,-.68,z+.1),(.12*s,-.77,z-.1)],[.14,.106,.115,.016],'gold',5)
        line(n,(0,-.752,z-.03),(.18*s,-.738,z+.12),.049,'light',.005)
    vine(n,[(0,-.65,5.15),(.72*s,-.62,5.42),(1.22*s,0,5.46),(.5*s,.57,5.38),(0,.66,5.38)],[.17,.26,.29,.32,.29],'red')
block('Hip',0,0,3.1,.85,.57,.93,'iron')
block('Hip',0,0,3.44,.93,.63,.31,'bronze','gold')
for j in range(-2,3):
    loft('Hip',[(j*.239,-.78,1.01+.36*abs(j)+.15*(j%2),.01,.01),(j*.211,-.71,2.48,.19,.08),(j*.19,-.53,3.49,.212,.14)],['sash','sash'])
gem('Hip',0,-.69,3.41,.42,'gold')
gem('Hip',0,-.85,3.41,.22,'aqua')
n='Helm'
loft(n,[(0,-.08,5.31,1.0,.82),(0,-.12,5.78,.815,.775),(0,-.16,6.36,.62,.658),(0,-.08,6.74,.38,.42),(0,.13,6.99,.04,.06)],['wine','red','red','wine'],12)
bulb(n,0,-.696,5.94,.611,.315,.676,'night')
block(n,0,-.9,5.94,.429,.183,.562,'bronze','gold')
for s in [-1,1]:
    vine(n,[(0,-.9,6.57),(.38*s,-.949,6.31),(.636*s,-.896,5.85),(.854*s,-.695,5.47),(.762*s,-.743,5.16)],[.19,.14,.134,.171,.008],'red')
    line(n,(.056*s,-1.08,5.99),(.353*s,-1.06,6.106),.109,'night',.148)
    line(n,(.081*s,-1.174,6.01),(.296*s,-1.18,6.088),.05,'light',.063)
    line(n,(.04*s,-1.145,6.095),(.38*s,-1.1,6.248),.057,'gold',.086)
    for j in range(2):line(n,(s*(.068+.158*j),-1.04,5.88),(s*(.055+.15*j),-1.093,5.43+.145*j),.097,'gold',.009)
    vine(n,[(.42*s,-.18,6.41),(.879*s,-.13,6.57),(1.027*s,-.108,6.887),(.864*s,-.14,7.267),(.554*s,-.19,7.526)],[.239,.282,.185,.096,.004],'iron')
    for x,z,r in [(.57,6.47,.28),(.94,6.712,.246),(.952,7.07,.16)]:
        line(n,(s*x,-.14,z),(s*(x+.034),-.14,z+.073),r,'bronze',r*.94)
gem(n,0,-1.014,6.497,.444,'gold')
gem(n,0,-1.2,6.483,.237,'aqua')
for s,t in [(1,'.L'),(-1,'.R')]:


    x=s*.76
    n='Thigh'+t
    loft(n,[(x,0,1.98,.293,.31),(x,0,2.34,.33,.36),(x,0,3.1,.415,.432),(x,0,3.36,.32,.32)],['iron','iron','night'])
    for j in range(2):
        z=2.72+.474*j
        vine(n,[(x+s*.5,-.39,z-.394),(x+s*.224,-.32,z+.088),(x+s*.135,-.216,z+.454)],[.015,.307,.196],'steel',5)
        vine(n,[(x-s*.11,-.433,z+.076),(x+s*.154,-.549,z-.069),(x+s*.49,-.409,z-.395)],[.031,.087,.009],'gold',5)
        line(n,(x+.16*s,-.561,z-.05),(x+.18*s,-.433,z+.33),.06,'bronze',.012)
    n='Shin'+t
    loft(n,[(x,0,.42,.302,.32),(x,0,.84,.228,.256),(x,.044,1.42,.308,.331),(x,.06,1.701,.406,.399),(x,0,2.08,.303,.314)],['steel','iron','steel','iron'])
    for d in [-1,1]:
        vine(n,[(x,-.395,.75),(x+d*.316,-.218,.545),(x+d*.29,.06,.75)],[.081,.057,.006],'gold')
        vine(n,[(x,-.382,.757),(x+d*.203,-.318,1.395),(x+d*.4,-.24,1.609),(x+d*.345,-.198,1.939)],[.009,.046,.076,.012],'bronze')
        line(n,(x,-.464,1.42),(x+d*.163,-.416,1.616),.041,'aqua',.012)
        vine(n,[(x,-.52,2.285),(x+d*.243,-.492,2.032),(x+d*.519,-.251,2.091),(x+d*.393,-.26,1.85)],[.039,.146,.014,.007],'gold',5)
        line(n,(x,-.46,1.661),(x+d*.35,-.385,1.926),.03,'gold',.071)
    loft(n,[(x,-.256,.789,.045,.041),(x,-.322,1.421,.195,.125),(x,-.27,1.744,.298,.139)],['iron','iron'],5)
    line(n,(x,-.464,1.447),(x,-.326,1.047),.047,'aqua',.009)
    gem(n,x,-.266,1.982,.464,'steel')
    gem(n,x,-.484,2.004,.341,'gold')
    gem(n,x,-.592,2.018,.224,'bronze')
    n='Boot'+t
    block(n,x,-.23,.204,.361,.688,.414,'night','iron')
    for j in range(3):
        y=-.683+.213*j;z=.251+.162*j
        block(n,x,y,z,.372-.02*j,.289,.306,'iron','steel')
        for d in [-1,1]:line(n,(x,y-.289,z+.139),(x+d*.322,y-.187,z-.037),.042,'bronze',.026)
    for j in [-1,0,1]:
        vine(n,[(x+.259*j,-.73,.343),(x+.281*j,-.943,.217),(x+.298*j,-1.088+.108*abs(j),.025)],[.069,.094,.007],'gold',5)


    x=1.256*s
    n='Arm'+t
    block(n,x,0,4.58,.388,.394,1.56,'night','steel')
    block(n,x,0,4.25,.426,.412,.26,'silver')
    n='Mantle'+t
    loft(n,[(x,0,4.674,.839,.76),(x,0,4.854,.94,.83),(x,0,4.951,.928,.85),(x+s*.17,0,5.456,.816,.767),(x+s*.18,0,5.716,.37,.39)],['red','gold','iron','steel'])
    vine(n,[(x,0,5.44),(x+s*.31,0,5.93),(x+s*.174,0,6.347)],[.321,.165,.005],'iron')
    for j in range(3):
        z=4.86+.289*j
        vine(n,[(x+s*.459,-.18,z),(x+s*.884,-.174,z+.08),(x+s*(1.18+.076*j),-.163,z-.18+.32*j)],[.24,.164,.005],'gold' if j==2 else 'iron')
    vine(n,[(x-s*.69,-.489,5.417),(x-s*.383,-.765,4.802),(x+s*.138,-.836,5.011),(x+s*.761,-.65,5.08)],[.092,.142,.083,.01],'gold')
    gem(n,x+s*.13,-.801,5.317,.22,'aqua')


    n='Elbow'+t
    loft(n,[(x,0,2.836,.277,.27),(x,0,2.978,.42,.409),(x,0,3.096,.335,.331),(x,0,3.811,.489,.433),(x,0,3.92,.389,.38),(x,0,4.079,.258,.254)],['bronze','gold','steel','gold','iron'])
    gem(n,x,-.4,3.711,.267,'gold')
    block('Hand'+t,x,0,2.652,.347,.345,.588,'iron','silver')
    for j in [-1,0,1]:
        block('Hand'+t,x+.166*j,-.226,2.614,.117,.15,.396,'silver','steel')
        vine('Hand'+t,[(x+.17*j,-.28,2.57),(x+.19*j,-.319,2.302),(x+.167*j,-.157,2.075),(x+.14*j,.011,2.041)],[.105,.082,.062,.003],'steel')
    gem('Elbow'+t,x,-.472,3.72,.164,'aqua')
    vine('Hand'+t,[(x+.25*s,.04,2.78),(x+.324*s,.228,2.577),(x+.115*s,.249,2.443)],[.139,.11,.026],'steel')
    # Twin torn panels, each weighted along the shoulder, middle and hem.
    start=len(verts)
    for k in range(9):
        f=k/8
        for j in range(13):
            u=j/12
            p=(s*(.025+.17*f+u*(1.26+1.29*f)),.56+.64*f+.092*cos(6*pi*u)+.14*sin(3*f),5.33-5.19*f+(.46*sin(j*8.2)+.66*(j%2) if k==8 else 0))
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
line(n,(0,0,-3.24),(0,0,3.61),.101,'iron')
for i in range(-7,9):
    z=i*.41
    line(n,(0,0,z),(0,0,z+.055),.121,'bronze')
for z in [-3.15,2.84,3.52]:
    block(n,0,0,z,.202,.201,.32,'bronze','gold')
gem(n,0,0,-3.21,.28,'gold')
# Diamond-section blade with a hooked cutting edge
path=[(-.76,3.09,.01),(-.45,3.568,.21),(0,3.55,.482),(.54,3.62,.39),(1.23,3.564,.346),(1.946,3.234,.333),(2.504,2.7,.251),(2.883,1.984,.142),(3,1.169,.002)]
for j,(x,z,r) in enumerate(path):
    u=max(0,j-3)*.273
    start=len(verts)
    for a,y in [(1,0),(.1,-.119),(-1,0),(.1,.119)]:
        verts.append((x+a*r*sin(u),y*min(1,r*10),z+a*r*cos(u)))
    groups.setdefault(n,[]).extend(range(start,start+4))
    if j:
        for k in range(4):
            a=start+k;h=start+(k+1)%4
            faces.append([a-4,h-4,h,a]);colors.append('steel' if k in (1,2) else 'iron')
vine(n,[(x+r*sin(max(0,j-3)*.273),0,z+r*cos(max(0,j-3)*.273)) for j,(x,z,r) in enumerate(path)],[.01,.117,.154,.123,.111,.094,.067,.05,.002],'gold')
for y in [-.12,.12]:
    vine(n,[(x,y,z) for x,z,r in path[2:-1]],[.035,.061,.043,.034,.025,.004],'aqua')
    gem(n,0,y*1.5,3.426,.464,'gold')
    gem(n,0,y*3,3.426,.251,'light')
for j in range(3):
    x=.47+j*.5
    line(n,(x,0,3.43-.1*j),(x-.16,0,2.948-.115*j),.16,'steel',.004)


mesh=b.data.meshes.new('Regalia')
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=b.data.objects.new('Vharok | Abyssal plate and scythe',mesh)
sc.collection.objects.link(obj)
for m in mats.values():mesh.materials.append(m)
for f,c in zip(mesh.polygons,colors):f.material_index=list(mats).index(c)
for n,ids in groups.items():obj.vertex_groups.new(name=n).add(ids,1,'REPLACE')
obj.parent=rig
obj.modifiers.new('Biped','ARMATURE').object=rig

for key,idx,w in weights:
    group=obj.vertex_groups.get(key) or obj.vertex_groups.new(name=key)
    group.add([idx],w,'REPLACE')
times={'idle':[170]*6,'walk':[110,95,105,110]*2,'hurt':[70,110,110,100],'attack':[85,103,164,58,68,88,139,89,96,80],'attack-hook':[90,100,110,70,75,90,95,90],'attack-guillotine':[110,130,140,160,105,115,100,90,105,100],'cast':[105,120,150,165,105,110,115,90],'phase-transition':[95,120,170,105,150,155,135,120],'death':[100,110,115,110,120,100,110,120,125,0]}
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
    length=1.43 if n.startswith('Arm') else 1.65
    second=1.43
    t=(v.length_squared+length**2-second**2)/(2*v.length)
    mid=a+v.normalized()*t
    up=V(pole)-v.normalized()*v.normalized().dot(V(pole))
    joint=mid+up.normalized()*math.sqrt(max(0,length**2-t*t))
    for key,start,end in [(n,a,joint),(m,joint,c)]:
        q=V((0,0,-1)).rotation_difference(end-start)
        setpose(key,start,q)
        stretch=(end-start).length/1.25
        pb=rig.pose.bones[key]
        pb.scale=(1,stretch,1)
        pb.keyframe_insert(data_path='scale',frame=frame)
        transforms[key]=transforms[key]@Matrix.Translation(bones[key][1])@Matrix.Diagonal((1,1,stretch,1))@Matrix.Translation(-bones[key][1])
    return joint
def pose(act,i,N):
    phase=i*2*pi/N
    w=sin(phase);c=cos(phase)
    def f(*a):return a[i]
    def v(*a):return V(a[i])
    drop=turn=tilt=lean=step=slide=fall=lift=flow=0
    jump=flare=0
    origin=V((-.24,-1.37,4.03));aim=V((-.74,.034,.82));edge=V((-.76,-.26,-.82))
    free=None
    def mix(k,pos,axis,cut):
        nonlocal origin,aim,edge
        origin=origin.lerp(V(pos),k);aim=aim.lerp(V(axis),k);edge=edge.lerp(V(cut),k)
    if act=='A':origin.x=-5
    if act=='idle':
        lift=.119*(1-c);tilt=5*(1-c);flow=.29*w;origin.z+=lift*.63;origin.x+=.074*w;origin.y+=.107*w;aim.z+=.061*w
    if act=='walk':
        step=.79*c;drop=.18+.117*sin(phase*2);lean=9;turn=12*c;flow=.43*w
        origin+=V((-.38,-.15+.12*c,-.27+.14*w));aim=V((-.77,.39+.18*c,.37+.056*w))
    if act=='hurt':
        k=f(.85,1,.37,0);lean=-22*k;drop=.37*k;tilt=f(-12,36,14,0);turn=-19*k
        mix(k,(-1.42,-.68,3.37),(-.32,.15,.92),(-.86,-.54,-.33))
        if i<3:free=V((.63,-1.28,5.64))
    if act=='attack':
        turn=f(0,-21,-53,-56,12,63,78,54,20,0)
        lean=f(0,2,-6,4,26,33,30,18,7,0)
        tilt=f(0,3,10,4,-13,-20,-17,-9,-3,0)
        drop=f(0,.16,.29,.42,.61,.73,.65,.45,.19,0)
        slide=f(0,-.14,-.24,-.12,.39,.51,.44,.26,.08,0)
        step=f(0,-.07,-.24,-.49,-.71,-.71,-.71,-.5,-.19,0)
        flow=f(0,.22,.58,.8,.44,-.58,-1,-.68,-.3,0)
        if 0<i<9:
            origin=v((0,0,0),(-.97,-1.3,4.14),(-1.49,-.49,4.66),(-1.8,-.89,4.86),(.06,-2.79,3.95),(1.87,-1.84,3.24),(2.18,-.69,3.14),(1.52,-1.29,3.09),(.42,-1.69,3.34),(0,0,0))
            aim=v((0,0,0),(-.82,.32,.6),(-.65,.72,.47),(-.94,-.307,.39),(.064,-1,-.209),(.81,-.54,-.31),(.966,.16,-.34),(.43,-.83,-.23),(-.5,-.81,.21),(0,0,0))
            edge=v((0,0,0),(-.62,-.79,-.43),(-.68,-.77,-.32),(-.09,-1,-.45),(1,0,-1.11),(.49,.78,-.95),(-.16,.97,-.89),(.24,.23,-1),(-.73,.26,-.93),(0,0,0))




    if act=='attack-hook':
        k=f(0,.52,1,0,0,0,0,0);pull=f(0,0,0,1,.99,.83,.38,0)
        slide=.72*k-.47*pull;step=.83*k+.47*pull;lean=26*k-24*pull;drop=.48*k+.28*pull;turn=-24*k+17*pull
        mix(k,(.13,-3.62,4.03),(-.19,-1,-.128),(.92,0,.55))
        mix(pull,(-.14,-.73,4.13),(-.86,-.48,.25),(.53,-.85,.77))
    if act=='attack-guillotine':
        jump=f(0,0,.205,.281,0,0,0,0,0,0);lean=f(0,28,-9,-16,54,56,52,37,16,0)
        drop=f(0,1.11,0,0,1.19,1.23,1.17,.82,.32,0)
        if i==1:mix(1,(0,-1.99,2.15),(-1,0,.24),(0,-.7,.74))
        if i in [2,3]:mix(1,(-.31,-.59,6.04+.26*(i-2)),(-.14,.51,.86),(.39,-.88,.42))
        if 4<=i<=7:mix(1,(0,-2.65,3.13+.45*(i==7)),(-.16,-1,-.041),(.01,0,-1))
        if i==8:mix(.57,(0,-2.12,3.82),(-.44,-.83,.29),(.7,-.31,-.78))
    if act in ['phase-transition','cast']:
        if act=='cast':
            k=f(0,.52,1,1,1,1,.59,0);lean=f(0,-1,-5,-9,15,13,6,0);tilt=f(0,-6,-16,-19,9,9,2,0)
            mix(k,(-2.16,-.79,3.49),(0,0,1),(-.74,-.68,0))
            if k:free=V((1.68,-1.29,4.38)).lerp(V((2.26,-.58,7.26) if i<4 else (1.28,-2.92,4.28)),k)
        else:
            low=f(0,.73,1,0,0,0,0,0);high=f(0,0,0,.91,1,.97,.82,0)
            lean=33*low-13*high;tilt=21*low-39*high;drop=1.08*low;flare=high*34-low*12
            mix(low,(0,-2.18,2.08),(-1,0,.21),(0,-1,.3))
            mix(high,(-3.42,-.52,5.16),(-.34,.02,.96),(.92,-.39,.33))
            if high:free=V((3.61,-.52,5.26+high*.62))



    if act=='death':
        fall=f(0,0,0,.08,.24,.69,.97,1,1,1)
        drop=f(0,.1,.33,.68,1.15,1.8,2.26,2.42,2.45,2.45)
        lean=f(-9,-22,-9,12,31,67,87,92,94,94)
        tilt=f(-14,-19,-4,12,8,-5,-10,-9,-9,-9)
        slide=-1.2*fall
        right=v(tuple(origin),(-1.99,-.32,3.76),(-1.92,-.47,2.69),(-1.71,-.85,2.05),(-1.69,-1.32,.98),(-1.86,-1.79,.44),(-1.87,-1.81,.35),(-1.9,-1.93,.34),(-1.96,-1.95,.34),(-1.96,-1.95,.34))
        left=v((.68,-1.07,4.09),(.31,-.73,4.72),(.26,-.96,4.28),(.25,-1.32,3.47),(.49,-1.5,2.74),(1.4,-2.1,.78),(1.57,-2.14,.37),(1.66,-2.04,.34),(1.67,-2.05,.34),(1.67,-2.05,.34))
    rise=.73*(1-fall)
    base=V((0,-slide,jump-drop+rise))
    setpose('Root',base,Q())
    hip=base+V((0,0,3.11))
    setpose('Hip',hip,rot(72*fall))
    pivot=base+V((0,0,3.65+lift))
    q=rot(lean,0,turn)
    setpose('Chest',pivot,q)
    setpose('Helm',pivot+q@V((0,-.18,1.82)),rot(lean+tilt,0,turn*.4))
    if act=='death':
        if i<2:origin=V((-1.7,-.814,3.72));right=origin
        else:
            origin=V((-2.82,-.31,1.74 if i==2 else .205))
            aim=V((-.22,-1,.35 if i==2 else 0));edge=V((-.98,.22,0))
    direction=aim.normalized()
    across=(edge-direction*edge.dot(direction)).normalized()
    reach=2.74
    high=.865+.08*w if act in ['idle','walk'] else .865
    low=.535
    if act=='attack':
        high=f(.865,.87,.99,1.05,.814,.64,.61,.75,.79,.865)
        low=f(.535,.55,.61,.63,.52,.43,.45,.46,.5,.535)
    if free is not None:high=0
    def shoulderAt(s):return pivot+q@V((s*1.256,0,1.58))
    def limit(pt,s):
        vec=pt-shoulderAt(s)
        return shoulderAt(s)+vec.normalized()*reach if vec.length>reach else pt
    if act not in ['death','A']:
        if act=='cast' and i in [2,3,4,5]:high=.82
        elif act!='attack-guillotine' or i not in [2,3,4,5,6,7]:
            origin.z+=rise
        if act=='attack-guillotine' and i in [4,5,6,7]:high=-.05;low=1.04
        if act=='attack-guillotine' and i in [2,3]:origin.y=-1.22
        for _ in range(16):
            origin=limit(origin+direction*high,-1)-direction*high
            if free is None:origin=limit(origin-direction*low,1)+direction*low
        right=origin+direction*high
        left=limit(free+V((0,0,rise)),1) if free is not None else origin-direction*low
    elif act=='death':
        if i<2:origin.z+=rise;right=origin
        else:right=limit(right,-1)
        left=limit(left+V((0,0,rise*max(0,1-i/5))),1)
    else:right=left=origin


    bladepos=origin
    bladeRot=Matrix((across,direction.cross(across),direction)).transposed().to_quaternion()
    setpose('Blade',bladepos,bladeRot)
    for s,t in [(1,'.L'),(-1,'.R')]:
        shoulder=pivot+q@V((s*1.256,0,1.58))
        hand=right if s<0 else left
        if act=='A':hand=shoulder+V((s*2.04,0,-1.44))
        pole=q@V((s*(1.03+.12*w if act=='idle' else 1.03),.55,-.62 if s<0 else -.35))
        elbow=chain('Arm'+t,'Elbow'+t,shoulder,hand,pole)
        if act!='A':print('reach',act,i,s,round((hand-shoulder).length,3))

        gripping=(s<0 and (act!='death' or i<2)) or (s>0 and free is None and act!='death')
        if gripping and act!='A':
            axis=-direction
            fore=elbow-hand
            up=(fore-axis*fore.dot(axis)).normalized()
            handRot=Matrix((axis,up.cross(axis),up)).transposed().to_quaternion()
        else:handRot=rot(-73 if act=='cast' and s>0 and i in [4,5] else 0,0,-s*14)
        setpose('Hand'+t,hand,handRot)
        setpose('Mantle'+t,shoulder,q@rot(0,-s*max(0,hand.z-4.45)*14))
        ankle=V((s*(.96+.18*abs(step)),s*step,.61+jump+(.38*max(0,s*w) if act=='walk' else 0)))
        if act=='attack':
            if s<0:ankle=V((-.96,0,.61))
            else:ankle+=V((0,0,f(0,.035,.16,.083,0,0,0,.117,.078,0)))
        if act=='death':ankle+=V((.68*s*fall,fall*1.24+(1 if s>0 else -1)*drop*.26,0))
        chain('Thigh'+t,'Shin'+t,hip+V((s*.76,0,0)),ankle,(s*.32,-1,0))
        setpose('Boot'+t,ankle,rot(0,0,s*(6+fall*27)+(max(0,turn)*.47 if act=="attack" and s<0 else 0)))
        top=pivot+q@V((0,.56,1.68))+V((0,0,.26*drop*(1-fall)+.23*abs(flow)))
        drape=rot(8+abs(step)*7+drop*16+fall*25,s*(3-flare)+flow*12,turn*.38)
        setpose('Cape'+t,top,drape)
        setpose('Hem'+t,top+drape@V((0,.32,-2.27)),rot(10+abs(step)*11+drop*20+fall*2+flow*11,s*(5-flare)+flow*24,turn*.22))
frame=0
for act,ts in [('A',[0]),*times.items()]:
    sc.timeline_markers.new(act,frame=frame)
    for i in range(len(ts)):
        transforms={}
        pose(act,i,len(ts))
        frame+=1
sc.frame_end=72
sc.render.fps=10
rig.animation_data.action.name='Vharok | Reap • Hook • Guillotine • Ascension'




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
cam.data.type='ORTHO';cam.data.ortho_scale=12.5
sc.render.resolution_x=sc.render.resolution_y=960
sc.render.film_transparent=True
sc.render.engine='CYCLES'
sc.cycles.samples=16
sc.cycles.use_denoising=True
sc.frame_set(1)
b.ops.object.select_all(action='DESELECT')
rig.select_set(True);b.context.view_layer.objects.active=rig
b.ops.wm.save_as_mainfile(filepath=str(D/'Vharok.blend'))
np.array(verts,dtype=np.float32).tofile(D/'rest.bin')
mesh.calc_loop_triangles()
tri=np.array([list(f.vertices)+[f.material_index] for f in mesh.loop_triangles],dtype=np.uint32)
tri.tofile(D/'faces.bin')
with open(D/'poses.bin','wb') as out:
    for i in range(1,73):
        sc.frame_set(i)
        ev=obj.evaluated_get(b.context.evaluated_depsgraph_get())
        arr=np.empty(len(verts)*3,dtype=np.float32)
        ev.data.vertices.foreach_get('co',arr)
        arr.tofile(out)


clips={}
for act,ts in times.items():
    clip=dict(framesPerDirection=len(ts),durationMs=ts,playback='loop' if act in ('idle','walk') else ('hold-last' if act=='death' else 'once'))
    if act.startswith('attack'):clip['impactIndex']=3 if act=='attack-hook' else 4
    if act=='cast':clip['releaseIndex']=4
    clips[act]=clip
kit=dict(id='abyssal-reaper',name='Vharok',frameSize=dict(width=200,height=186),groundAnchor=dict(x=100,y=156),rowOrder=['se','sw','nw','ne'],sheetPattern='abyssal-reaper-{action}-4dir.png',clips=clips)
(D/'abyssal-reaper-animation.json').write_text(json.dumps(kit,indent=2))
result=dict(vertices=len(verts),bones=len(bones),palette=palette,timings=times)
(D/'model.json').write_text(json.dumps(result,indent=2))