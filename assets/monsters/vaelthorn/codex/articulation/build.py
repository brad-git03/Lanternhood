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
palette=dict(peat='402f31',shade='211926',bark='583d36',root='855d46',ivory='ffe3b2',antique='c79768',sun='ff7313',core='ffb92d',hoof='785543',pine='354426',moss='5e712c',fern='95a344')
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
bone('Hip','Root',(0,0,3.18),(0,0,3.65))
bone('Chest','Hip',(0,0,3.65),(0,0,5.49))
bone('Mask','Chest',(0,-.24,5.49),(0,-.24,6.54))
for s,t in [(1,'.L'),(-1,'.R')]:
    x=1.416*s
    bone('Arm'+t,'Chest',(x,0,5.28),(x,0,4.04))
    bone('Elbow'+t,'Arm'+t,(x,0,4.04),(x,0,2.76))
    bone('Fist'+t,'Elbow'+t,(x,0,2.76),(x,-.13,2))
    bone('Talon'+t,'Fist'+t,(x,-.13,2),(x,-.63,1.46))
    x=.73*s
    bone('Thigh'+t,'Hip',(x,0,3.18),(x,0,1.88))
    bone('Shin'+t,'Thigh'+t,(x,0,1.88),(x,0,.58))
    bone('Boot'+t,'Shin'+t,(x,0,.58),(x,-.65,.58))
b.ops.object.add(type='ARMATURE')
rig=b.context.object
rig.name='Vaelthorn | Codex'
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
# Mushroom profiles and radial antiques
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
                  [.042 if i else .014 for i in range(len(path))],'antique',5)
    vine(n,[(x+s*dx,dy,z) for z,dx,dy,r in levels],[.59*r for z,dx,dy,r in levels],'peat')

def bough(n,s,pts,rs,col):
    vine(n,[(s*x,y,z) for x,y,z in pts],rs,col,8)
def mantle(n,x,y,z,w,d,h,count):
    for j in range(count):
        a=2*pi*j/count
        dx=w*cos(a);dy=d*sin(a)
        vine(n,[(x+.16*dx,y+.16*dy,z),(x+.59*dx,y+.59*dy,z-.11),(x+.91*dx,y+.91*dy,z-h*.55),(x+1.06*dx,y+1.06*dy,z-h*(1+.21*sin(j*7)))],[.19*w,.3*w,.17*w,.008],['fern','moss','pine'][j%3])
bulb('Hip',0,0,3.18,.92,.51,.55,'peat')
n='Chest'
loft(n,[(0,0,3.18,.59,.49),(0,0,3.8,.56,.46),(0,0,4.68,1.19,.68),(0,0,5.22,1.42,.72),(0,0,5.58,.64,.5)],['root','bark','peat','bark'],12)
bulb(n,0,-.56,4.66,.61,.29,.73,'shade')
for s in [-1,1]:
    for f in [-1,1]:
        for j in range(3):
            z=3.88+j*.38
            bough(n,s,[(.52+j*.17,.04,z+.32),(.71+j*.188,.34*f,z+.16),(.49+j*.114,.65*f,z-.045),(.24+j*.035,.846*f,z+.15)],[.14,.158,.10,.028],'antique' if f<0 else 'root')
        bough(n,s,[(1.15,.39*f,5.37),(.48,.68*f,5.18),(.07,.78*f,4.99)],[.154,.129,.029],'antique')
    bough('Hip',s,[(.81,0,3.57),(.44,-.44,3.31),(.11,-.53,3.06),(0,-.47,2.61)],[.046,.158,.139,.017],'root')
    bough(n,s,[(.04,-.851,4.42),(.21,-.837,4.68),(.29,-.78,4.92)],[.06,.091,.02],'sun')
    bough(n,s,[(.48,0,5.13),(.78,-.22,5.62),(.49,-.47,6.1)],[.43,.22,.074],'bark')
vine(n,[(0,-.83,4.16),(0,-.862,4.55),(0,-.887,4.81),(0,-.84,5.02)],[.015,.133,.075,.012],'core')
for i in range(6):
    z=3.46+.355*i
    bulb(n,0,.49+.04*i,z,.176,.142,.29,'root')
n='Mask'
bulb(n,0,-.21,5.89,.651,.591,.784,'peat')
loft(n,[(0,-1.172,5.27,.152,.148),(0,-1.09,5.82,.28,.282),(0,-.843,6.13,.49,.452),(0,-.656,6.47,.498,.41),(0,-.55,6.61,.265,.236)],['ivory','ivory','ivory','antique'])
for s in [-1,1]:
    def horn(pts,rs,col='ivory'):bough(n,s,pts,rs,col)
    horn([(.33,-.5,6.32),(.62,-.41,6.72),(1.02,-.31,6.92),(1.58,-.26,6.88),(1.97,-.11,6.81),(2.39,-.025,7.23),(2.46,.04,7.59),(2.32,.12,7.99)],[.182,.199,.169,.138,.122,.109,.073,.008])
    horn([(1.21,-.3,6.88),(1.51,-.18,7.22),(1.58,-.04,7.72),(1.39,.04,8.11),(.99,.15,8.37)],[.147,.161,.128,.086,.008])
    horn([(1.54,-.07,7.56),(1.92,-.13,7.88),(1.78,-.15,8.19)],[.111,.084,.006])
    horn([(.55,-.43,6.64),(.73,-.39,7.07),(.72,-.32,7.51),(.51,-.31,7.84)],[.136,.115,.074,.007])
    horn([(.71,-.35,7.13),(1,-.39,7.29),(1.08,-.35,7.54)],[.096,.063,.006])
    horn([(1.95,-.11,6.84),(2.01,-.13,7.18),(1.91,-.21,7.52)],[.102,.086,.008])
    horn([(1.18,-.28,6.9),(1.38,-.42,6.64),(1.62,-.48,6.48)],[.091,.071,.006],'antique')
    horn([(.4,-.24,6.02),(.78,-.22,6.2),(1.01,-.18,6.46)],[.124,.127,.005],'root')
    horn([(.16,-.61,6.42),(.26,-.55,6.84),(.15,-.51,7.14)],[.154,.12,.006],'bark')
    horn([(.105,-1.19,5.91),(.334,-1.14,6.035),(.566,-.89,6.23)],[.076,.217,.099],'shade')
    horn([(.175,-1.304,5.976),(.341,-1.309,6.055),(.475,-1.168,6.169)],[.032,.11,.016],'core')
    horn([(.051,-1.29,6.077),(.275,-1.22,6.253),(.53,-.961,6.4)],[.095,.119,.012])
    horn([(.17,-1.202,5.71),(.24,-1.15,5.86),(.47,-.964,5.955),(.52,-.88,6.21)],[.047,.068,.087,.054],'antique')
    horn([(.035,-1.326,5.36),(.058,-1.366,5.624),(.068,-1.325,5.764)],[.019,.051,.011],'shade')
    horn([(.47,-.282,6.14),(.61,-.415,5.61),(.46,-.61,5.16)],[.17,.158,.007],'bark')
for s,t in [(1,'.L'),(-1,'.R')]:
    x=.73*s
    braid('Thigh'+t,x,s,[(3.42,-.09,0,.421),(3.1,.04,0,.53),(2.56,.124,-.066,.49),(2.19,.071,-.11,.43),(1.86,0,0,.34)],.5)
    mantle('Thigh'+t,x,0,3.36,.631,.61,.739,10)
    n='Shin'+t
    braid(n,x,s,[(2.04,0,0,.362),(1.78,.033,-.07,.46),(1.35,.14,.19,.414),(.96,.14,.23,.31),(.52,.057,.02,.478)],.22)
    bough(n,s,[(.57,-.33,.61),(.95,-.37,1.083),(1.12,.04,1.67),(1.259,.11,2.05)],[.074,.105,.177,.012],'moss')
    bough(n,s,[(1.242,-.13,.54),(.86,-.37,.85),(.54,-.276,1.12)],[.087,.12,.022],'root')
    bough(n,s,[(.69,-.25,1.43),(.84,-.47,1.86),(.71,-.41,2.27)],[.076,.134,.013],'root')
    n='Boot'+t
    bulb(n,x,.046,.39,.46,.53,.376,'peat')
    for k in [-1,1]:
        loft(n,[(x+k*.29,-.346,.003,.27,.624),(x+k*.296,-.366,.102,.28,.648),(x+k*.26,-.287,.355,.237,.57),(x+k*.177,-.146,.583,.169,.414)],['shade','hoof','root'])
    n='Arm'+t;x=1.416*s
    braid(n,x,s,[(5.56,-.07,0,.44),(5.17,.061,0,.57),(4.72,.058,0,.465),(4.29,0,.052,.308),(3.94,0,0,.345)],.71)
    mantle(n,x,-.04,5.57,.871,.783,1.08,14)
    mantle(n,x-.16*s,-.042,5.72,.884,.854,.67,13)
    bough(n,s,[(1.14,0,5.41),(1.31,.137,5.78),(1.23,.13,6.032)],[.18,.118,.009],'bark')
    bough(n,s,[(1.09,0,5.33),(1.52,.22,5.62),(1.92,.252,5.72)],[.177,.137,.012],'root')
    n='Elbow'+t
    braid(n,x,s,[(4.14,0,.046,.306),(3.84,.028,0,.389),(3.49,.12,-.05,.54),(3.05,.098,-.023,.41),(2.7,0,0,.312)],.13)
    for j in range(2):
        bough(n,s,[(1.233,-.37,2.87+j*.28),(1.745,-.433,3.174+j*.29),(1.991,-.21,3.518+j*.29),(1.946,-.17,3.92+j*.29)],[.066,.134,.114,.014],['root','moss'][j])
    bough(n,s,[(1.53,-.36,3.29),(1.16,-.31,3.55),(.916,-.087,3.86)],[.08,.158,.008],'root')
    n='Fist'+t
    bulb(n,x,0,2.511,.514,.347,.474,'bark')
    for j in [-1,0,1]:
        u=.322*j
        z=1.98+abs(j)*.117
        bough(n,s,[(1.416+u*.65,-.021,2.74),(1.416+u,-.137,2.414),(1.416+u*1.34,-.133,z)],[.129,.192,.124],'root')
        bough('Talon'+t,s,[(1.416+u*1.34,-.133,z+.07),(1.416+u*1.5,-.24,z-.201),(1.416+u*1.54,-.506,z-.466),(1.416+u*1.39,-.698,z-.54)],[.126,.105,.062,.006],'ivory')
    bough(n,s,[(1.703,0,2.67),(1.946,-.123,2.493),(2.061,-.357,2.28)],[.138,.167,.108],'root')
    bough(n,s,[(2.053,-.351,2.31),(2.031,-.553,2.112),(1.921,-.738,1.998)],[.109,.073,.004],'ivory')


# Increase the skull mask's visible area while retaining the antler spread.
for idx in groups['Mask']:
    x,y,z=verts[idx]
    w=max(0,min(1,(6.78-z)*3))
    verts[idx]=(x*(1+.17*w),y-.065*w,z-.086*w)
mesh=b.data.meshes.new('Thornwood')
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=b.data.objects.new('Vaelthorn | Cursed stag',mesh)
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
    phase=2*pi*i/N
    wave=sin(phase)
    def cue(values):return values[i]
    breathe=0;lean=8;pitch=-9;turn=bank=drop=side=0
    fall=0;shift=0
    if act=='A-pose':lean=pitch=0
    if act=='idle':
        breathe=(1-cos(phase))*.5
        lean-=3*breathe;pitch+=5*wave;drop=.085*(1-breathe)
    if act=='walk':
        side=-.128*wave;drop=.17+.087*sin(2*phase)
        lean=13;pitch=-11+3*sin(phase*2);turn=12*cos(phase);bank=-3*wave
    if act=='attack':
        lean=cue([8,12,16,21,39,43,40,26,14,8])
        turn=cue([0,-22,-48,-31,25,51,60,34,12,0])
        pitch=cue([-9,0,7,12,26,18,7,-1,-6,-9])
        drop=cue([.08,.2,.36,.49,.46,.58,.54,.38,.21,.08])
        bank=cue([0,-3,-6,-9,10,13,9,5,2,0])
    if act=='cast':
        lean=cue([8,0,-10,-16,54,53,30,8])
        pitch=cue([-9,-21,-29,-34,3,4,-4,-9])
        drop=cue([.08,.24,.12,0,1.53,1.49,.66,.08])
    if act=='death':
        lean=cue([-8,-19,-5,18,32,69,84,78,84,84])
        pitch=cue([-11,-18,3,15,19,3,-6,-5,-6,-6])
        bank=cue([4,-5,-8,-6,5,6,1,3,1,1])
        drop=cue([0,.03,.43,.86,1.42,1.93,2.28,2.19,2.29,2.29])
        fall=cue([0,0,.02,.1,.22,.7,.96,.94,1,1]);shift=1.74*fall
    rotate('Root',move=(side,shift,-drop))
    rotate('Hip')
    rotate('Chest',lean,bank,turn,move=(0,0,.29*fall))
    rotate('Mask',pitch,-bank*.6,-turn*.77,move=(0,-.1*fall,0))
    for s,t in [(1,'.L'),(-1,'.R')]:
        stride=lift=0
        if act=='walk':
            stride=s*19*cos(phase)
            lift=max(0,s*wave)*.426
        bend=math.degrees(math.acos(max(0,min(1,(2.6-drop-lift)/(2.6*cos(rad(stride)))))))
        rotate('Thigh'+t,stride-bend,s*(7*fall-2))
        rotate('Shin'+t,2*bend,-s*fall*28)
        rotate('Boot'+t,-stride-bend+lift*23,0,s*8)
        # Let the shoulder lead, with independent forearm roll and wrist follow-through.
        arm,out,elbow,yaw,wrist,curl=12,21,-42,0,14,14
        roll=13*s
        if act=='A-pose':arm=elbow=curl=wrist=roll=0;out=55
        if act=='idle':
            arm+=4*sin(phase+.4*s)
            out+=4*breathe
            elbow-=9*sin(phase-.8+.4*s)
            wrist+=8*sin(phase-1.4+.3*s)
            curl+=11*sin(phase-1.9+.3*s)
        if act=='walk':
            arm=8-s*33*cos(phase+.35)
            elbow=-39-s*18*cos(phase-.95)
            out=20+4*s*wave
            wrist=11+11*s*sin(phase-.92)
            curl=14+10*s*sin(phase-1.4)
            roll=15*s+9*wave
        if act=='attack':
            if s<0:
                arm=cue([12,31,51,-12,-90,-92,-66,-26,5,12])
                out=cue([21,37,59,58,10,3,5,16,23,21])
                yaw=cue([0,-11,-18,-4,15,21,18,7,-2,0])
                elbow=cue([-42,-54,-69,-81,-32,-21,-54,-67,-52,-42])
                wrist=cue([14,9,18,23,-1,-13,-22,6,24,14])
                curl=cue([14,8,2,-14,-18,-9,28,36,23,14])
                roll=cue([-13,-24,-41,-45,-20,-6,24,15,-7,-13])
            else:
                arm=cue([12,-4,-22,-41,23,33,27,13,8,12])
                elbow=cue([-42,-54,-72,-65,-32,-24,-31,-47,-53,-42])
                out=cue([21,18,14,16,36,46,38,31,25,21])
                wrist=cue([14,10,0,-16,22,28,15,6,8,14])
                curl=cue([14,9,1,-7,5,21,27,19,13,14])
        if act=='cast':
            arm=cue([12,-9,-66,-127,-51,-48,-19,12])
            out=cue([21,42,52,39,10,12,21,21])
            elbow=cue([-42,-72,-65,-43,-23,-27,-59,-42])
            curl=cue([14,1,-9,14,71,71,35,14])
            wrist=cue([14,26,9,-13,21,24,15,14])
            roll=s*cue([13,29,41,23,0,0,8,13])
        if act=='death':
            arm=cue([-48,-59,-57,-36,-22,-58,-78,-72,-78,-78])
            out=cue([0,0,1,4,19,28,34,33,34,34])
            yaw=-s*cue([28,36,38,29,9,0,0,0,0,0])
            elbow=cue([-51,-57,-43,-30,-22,-12,-4,-9,-4,-4])
            wrist=cue([0,-5,-11,7,13,9,0,5,0,0])
            roll=0
        # Turn the palm toward the inner leg. Separate wrist pitch from forearm twist.
        rest=1 if act in ('idle','walk') else 0
        if act=='attack':rest=cue([1,.84,.46,.19,0,0,.13,.5,.88,1])
        if act=='cast':rest=cue([1,.71,.27,.08,0,0,.41,1])
        rotate('Arm'+t,arm,-s*(out+7*rest),yaw,move=(0,0,.11*breathe))
        rotate('Elbow'+t,elbow,0,roll*.35*(1-rest)-s*22*rest)
        rotate('Fist'+t,wrist,s*4,roll)
        if rest:
            hand=rig.pose.bones['Fist'+t]
            def rotation(name):
                basis=rig.data.bones[name].matrix_local.to_quaternion()
                return basis@rig.pose.bones[name].rotation_quaternion@basis.inverted()
            swing=sin(phase-.5)*s if act=='walk' else wave*.21
            target=Q((1,0,0),rad(-lean+9*swing))@Q((0,1,0),rad(-s*8))@Q((0,0,1),rad(-s*(77+6*swing)))
            local=(rotation('Arm'+t)@rotation('Elbow'+t)).inverted()@target
            basis=hand.bone.matrix_local.to_quaternion()
            hand.rotation_quaternion=hand.rotation_quaternion.slerp(basis.inverted()@local@basis,rest)
            hand.keyframe_insert(data_path='rotation_quaternion',frame=frame)
        rotate('Talon'+t,-curl*(1-rest)+rest*(13+4*wave if act in ('idle','walk') else 13))


timings={'idle':[185]*6,'walk':[115,105,105,110]*2,'attack':[100,110,135,80,85,95,115,100,90,100],'cast':[100,115,130,115,115,120,100,100],'death':[95,110,110,125,125,90,130,125,160,0]}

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
        if part.startswith('Arm') and frame<37 and frame not in (29,30):continue
        side=part[-2:]
        parts=[part] if part.startswith('Boot') else [part,'Elbow'+side,'Fist'+side,'Talon'+side]
        low=min((rig.pose.bones[n].matrix @ rig.data.bones[n].matrix_local.inverted() @ V(verts[v])).z for n in parts for v in groups[n])
        if low<0 or (frame in (29,30) and part.startswith("Arm")) or (part.startswith('Boot') and (not 7<=frame<=14 or low<.08)):
            pb=rig.pose.bones[part]
            m=pb.matrix.copy()
            m.translation.z-=low
            pb.matrix=m
            pb.keyframe_insert(data_path='location',frame=frame)
            b.context.view_layer.update()
sc.timeline_markers.new('Root-Claw Cleave | contact',frame=19)
rig.animation_data.action.name='Vaelthorn | 01 Idle 07 Walk 15 Attack 25 Cast 33 Death'
for area in b.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.region_3d.view_distance=12
        space.region_3d.view_location=(0,0,4.15)
        space.region_3d.view_rotation=Q((1,0,0),rad(79))
        space.shading.color_type='MATERIAL'
        space.overlay.show_overlays=False
for name,loc in [('Key',(-4,-6,10)),('Fill',(5,-4,6)),('Rim',(2,4,9))]:
    b.ops.object.light_add(type='AREA',location=loc)
    l=b.context.object;l.name=name;l.data.energy=1050 if name!='Fill' else 490;l.data.shape='DISK';l.data.size=5
    l.rotation_euler=(V((0,0,3))-l.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(-6,-14,6.1))
cam=sc.camera=b.context.object
cam.rotation_euler=(V((0,0,4.15))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=11.3
sc.render.resolution_x=sc.render.resolution_y=960
sc.render.film_transparent=True
sc.render.engine='CYCLES'
sc.cycles.samples=16
sc.cycles.use_denoising=True
for name in ('sun','core'):
    bs=mats[name].node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(.08,.02,.003,1)
    bs.inputs['Emission Color'].default_value=(1,.26,.008,1) if name=='core' else (1,.088,.001,1)
    for f,p in enumerate([1.6]*32+[1.3,1.2,.9,.65,.42,.2,0,0,0,0],1):
        socket=bs.inputs['Emission Strength']
        socket.default_value=p
        socket.keyframe_insert(data_path='default_value',frame=f)

sc.frame_set(1)
b.ops.object.select_all(action='DESELECT')
rig.select_set(True);b.context.view_layer.objects.active=rig
b.ops.wm.save_as_mainfile(filepath=str(D/'Vaelthorn-Codex.blend'))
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

result=dict(vertices=len(verts),bones=len(bones),triangles=len(tri),palette=palette,timings=timings,impactIndex=4,releaseIndex=4,frameSize=[144,144],groundAnchor=[72,135],rowOrder=["se","sw","nw","ne"])
(D/'model.json').write_text(json.dumps(result,indent=2))








