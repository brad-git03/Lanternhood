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
# Tapered root tubes with continuous cross-sections along each bend.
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

def braid(n,x,s,levels,phase):
    for j in range(7):
        path=[];width=[]
        for i,(z,dx,dy,r) in enumerate(levels):
            a=j*2*pi/7+phase+s*(i*.31+.21*sin(i+j))
            path.append((x+s*dx+r*.62*cos(a),dy+r*.62*sin(a),z))
            width.append(r*(.41+.067*sin(2*i+j)))
        vine(n,path,width,['bark','root','peat','root','bark','peat','bark'][j])
        if j%2==1:
            vine(n,[(xx+.11*cos(j*2*pi/7+phase+s*i*.31),yy+.11*sin(j*2*pi/7+phase+s*i*.31),zz) for i,(xx,yy,zz) in enumerate(path)],
                  [.042 if i else .014 for i in range(len(path))],'gill',5)
    vine(n,[(x+s*dx,dy,z) for z,dx,dy,r in levels],[.59*r for z,dx,dy,r in levels],'peat')

def tuft(n,x,y,z,r):
    for j in range(7):
        a=j*2.39;w=r*(.58+.16*cos(j*4))
        p=(x+.68*r*cos(a),y+.74*r*sin(a),z+.11*sin(2*a))
        bulb(n,*p,w,w*.84,w*.86,'moss' if j%3 else 'fern',6)
        if j%2:
            vine(n,[p,(p[0]+.07*cos(a),p[1]-.05,p[2]-w),(p[0]-.06,p[1]-.11,p[2]-w*2.15)],[w*.68,w*.52,.009],'moss',5)
for s,t in [(1,'.L'),(-1,'.R')]:
    mushroom('Canopy',s*1.04,.26,6.58,.615)
    x=s*.76
    braid('Thigh'+t,x,s,[(2.76,0,0,.47),(2.45,.04,0,.61),(2.08,.08,-.08,.53),(1.81,.02,-.04,.43),(1.48,0,0,.42)],.6)
    tuft('Thigh'+t,x+s*.31,-.29,2.42,.29)
    n='Shin'+t
    braid(n,x,s,[(1.75,0,0,.42),(1.48,.03,-.03,.48),(1.15,.13,.09,.59),(.78,.06,.05,.43),(.39,.04,0,.48)],.12)
    tuft(n,x+s*.32,-.28,1.23,.24)
    mushroom(n,x+s*.48,-.06,1.42,.32)
    mushroom(n,x+s*.51,-.2,1.14,.18)
    n='Boot'+t
    bulb(n,x,0,.38,.51,.53,.37,'peat')
    for j,(dx,dy) in enumerate([(-.49,-.94),(.08,-1.34),(.72,-1.04),(1.01,-.36),(.78,.56),(-.29,.71)]):
        u=s*dx
        path=[(x+.26*u,.17*dy,.82),(x+.35*u,.33*dy,.54),(x+.53*u,.59*dy,.3),(x+.78*u,.79*dy,.18),(x+u,dy,.071),(x+u*1.13-s*.08,dy*1.07,.036)]
        vine(n,path,[.167,.258,.262,.183,.079,.018],'root' if j%2 else 'bark',8)
        vine(n,[(a+.042,b,c+h) for (a,b,c),h in zip(path,[.01,.13,.225,.15,.064,.01])],[.021,.064,.063,.052,.022,.006],'gill',5)
    tuft(n,x+.12*s,-.41,.55,.28)
    tuft(n,x+s*.54,.15,.35,.16)
    mushroom(n,x+s*.38,-.37,.72,.2)
    # Fine lateral roots splitting from the load-bearing toes.
    for u,v in [(.72,-1.04),(1.01,-.36),(.78,.56)]:
        vine(n,[(x+s*u*.58,v*.59,.32),(x+s*u*.86,v*.6,.19),(x+s*(u+.14),v*.67,.08),(x+s*(u+.26),v*.71-.16,.045)],[.112,.085,.047,.008],'bark',6)
    tuft(n,x+s*.46,-.42,.36,.153)
    tuft(n,x-s*.24,-.33,.51,.155)
    x=1.46*s;n='Arm'+t
    braid(n,x,s,[(4.92,0,0,.49),(4.61,.03,0,.72),(4.24,.14,-.04,.55),(3.94,.1,.02,.41),(3.52,-.04,.07,.39),(3.28,0,0,.34)],.4)
    mushroom(n,x,0,4.95,.74)
    mushroom(n,x+s*.55,-.07,4.48,.43)
    mushroom(n,x-s*.09,-.49,4.71,.34)
    tuft(n,x+s*.34,-.33,4.4,.225)
    vine(n,[(x-s*.35,-.47,4.73),(x-s*.17,-.63,4.42),(x+s*.36,-.45,4.15),(x+s*.48,-.16,3.9),(x+.28*s,.14,3.55)],[.09,.12,.105,.07,.02],'cream')
    n='Elbow'+t
    braid(n,x,s,[(3.64,0,.06,.36),(3.36,.09,.08,.45),(3.07,.18,-.04,.54),(2.81,.12,-.08,.64),(2.52,-.04,-.02,.52),(2.23,0,0,.38)],.5)
    vine(n,[(x+s*.17,.08,3.14),(x+s*.57,.16,3.24),(x+s*.75,.23,3.5),(x+s*.68,.29,3.72)],[.26,.17,.095,.014],'root')
    vine(n,[(x+s*.52,-.15,3.2),(x+s*.33,-.55,2.97),(x-.26*s,-.52,2.71),(x-.46*s,-.17,2.46),(x-.33*s,.19,2.28)],[.015,.087,.115,.063,.013],'cream')
    tuft(n,x+s*.46,-.22,2.88,.25)
    mushroom(n,x+s*.59,-.09,3.16,.364)
    mushroom(n,x+s*.42,-.28,3.37,.217)
    vine(n,[(x+s*.27,-.29,3.33),(x+s*.55,-.31,3.08),(x+s*.68,-.24,2.74),(x+s*.77,-.33,2.48),(x+s*.69,-.47,2.32)],[.117,.118,.082,.053,.007],'moss')
    vine(n,[(x+s*.54,-.24,2.88),(x+s*.74,-.16,2.72),(x+s*.84,-.06,2.51),(x+s*.96,-.13,2.41)],[.083,.07,.042,.007],'fern')
    vine(n,[(x-s*.22,-.41,2.71),(x+s*.18,-.55,2.87),(x+s*.41,-.43,3.11),(x+s*.36,-.28,3.29)],[.053,.104,.101,.039],'bark')
    for j in range(3):
        bulb(n,x+s*(.12+.14*j),-.55+.045*j,2.84+.11*j,.066,.063,.073,'sun')
    n='Fist'+t
    bulb(n,x,0,2.08,.525,.48,.53,'peat')
    for j in range(4):
        u=(j-1.5)*.281
        z=1.21+abs(u)*.47
        path=[(x+s*u*.55,-.09,2.47),(x+s*u,-.24,2.16),(x+s*u*1.39,-.29,1.87),(x+s*u*1.57,-.46,z+.23),(x+s*u*1.49,-.64,z+.06),(x+s*u*1.17,-.81,z+.14)]
        vine(n,path,[.146,.212,.17,.119,.064,.012],'root' if j%2 else 'bark')
        vine(n,[(a,b-.14,c) for a,b,c in path[:4]],[.021,.076,.059,.012],'gill',5)
    vine(n,[(x-.26*s,0,2.22),(x-.57*s,-.14,2.03),(x-.71*s,-.44,1.85),(x-.6*s,-.74,1.77),(x-.4*s,-.91,1.88)],[.205,.197,.14,.083,.01],'root')
    tuft(n,x+.21*s,-.28,2.16,.25)
    mushroom(n,x+.27*s,-.39,2.33,.42)
    mushroom(n,x+.51*s,-.24,2.09,.215)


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
    if act=='attack':
        lean=[5,-5,-14,-11,63,57,39,16,1,5][i]
        drop=[0,.18,.48,.72,.57,.66,.54,.31,.13,0][i]
        tilt=[-3,-5,-8,-2,27,32,18,-7,-6,-3][i]
    if act=='cast':
        lean=[5,12,19,28,-5,0,9,5][i]
        drop=[0,.34,.62,.98,0,.05,.2,0][i]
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
    if act=='attack':
        spread=[1,.98,.93,.87,1.04,1.09,.93,1.045,.986,1][i]
        nod=[0,-5,-12,-7,14,2,-8,13,-4,0][i]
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
            arm=[2,-24,-46,-57,12,9,-4,-20,-10,2][i]
            out=[18,29,41,53,35,29,24,23,22,18][i]
            elbow=[-23,-32,-35,-26,7,2,-8,-21,-29,-23][i]
        if act=='cast':
            arm=[2,-19,-25,-28,-29,-15,0,2][i]
            out=[18,12,11,9,47,39,28,18][i]
            yaw=s*[0,-8,-9,-12,0,0,0,0][i]
            elbow=[-23,-27,-35,-43,-22,-19,-19,-23][i]
            
        if act=='death':
            arm=[5,21,11,-14,-35,-67,-59,-68,-77,-83][i]
            out=23+crush*19+sin(i)*5
            elbow=-22+crush*19
        rotate('Arm'+t,arm,-s*out,yaw,move=(s*.17*crush,.12*crush,0))
        rotate('Elbow'+t,elbow,0,0,move=(s*.19*crush,0,0))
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
sc.timeline_markers.new('Canopy Bash | contact',frame=19)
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
b.ops.wm.save_as_mainfile(filepath=str(D/'Mycelion-Rooted.blend'))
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








