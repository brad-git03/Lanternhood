"""Build with Blender 5.3 in background mode, factory startup, -P knight.py.
Use -- export to also cache evaluated triangles for the sprite renderer.
"""
import bpy, sys, tempfile, json
from math import *
from mathutils import Matrix as M, Vector as V
from pathlib import Path
import numpy as np
out=Path(__file__).resolve().parent
cache=Path(tempfile.gettempdir())/'crimson_knight_geo'
cache.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.fps=24
sc.render.engine='CYCLES'
sc.cycles.samples=12
sc.render.film_transparent=True
sc.render.resolution_x=sc.render.resolution_y=640
sc.view_settings.view_transform='Standard'
sc.world=bpy.data.worlds.new('Twilight')
sc.world.color=(.24,.2,.3)
def link(name,data):
    o=bpy.data.objects.new(name,data)
    sc.collection.objects.link(o)
    return o
def aim(o,pos,at=(0,0,2.25)):
    o.location=pos
    o.rotation_euler=(V(at)-V(pos)).to_track_quat('-Z','Y').to_euler()
for i,pos in enumerate([(-4,-5,8),(3,3,6),(5,-4,3)]):
    l=bpy.data.lights.new(['Pearl','Furnace','Ice'][i],'AREA')
    l.energy=[680,950,270][i]
    l.color=[(1,.89,.8),(1,.26,.22),(.48,.72,1)][i]
    l.size=4
    aim(link(l.name,l),pos)
for deg in range(0,360,45):
    c=bpy.data.cameras.new('Yaw %03d'%deg)
    c.type='ORTHO'
    c.ortho_scale=11.35
    a=radians(deg)
    cam=link(c.name,c)
    aim(cam,(12*sin(a),-12*cos(a),2.25+12*tan(radians(12))))
    if deg==45: sc.camera=cam
bpy.context.view_layer.objects.active=rig=link('Crimson Knight',bpy.data.armatures.new('Lantern • humanoid'))
rig.select_set(True)
rig.show_in_front=False
rig.data.display_type='OCTAHEDRAL'
bpy.ops.object.mode_set(mode='EDIT')
X,Y,Z=map(V,[(1,0,0),(0,1,0),(0,0,1)])
def bone(n,a,b,parent=None):
    e=rig.data.edit_bones.new(n)
    e.head=a;e.tail=b
    if parent:e.parent=rig.data.edit_bones[parent]
    return n
bone('Hips',Z*2,Z*2.25)
bone('Spine',Z*2.25,Z*2.65,'Hips')
bone('Chest',Z*2.65,Z*3.4,'Spine')
bone('Head',Z*3.4,Z*4.4,'Chest')
sides=[(-1,'.R'),(1,'.L')]
for s,k in sides:
    u=X*s*.69;v=X*s*.33
    bone('Shoulder'+k,Z*3.19,u+Z*3.19,'Chest')
    for n,p,t,h in [('Arm','Shoulder',3.19,2.51),('Forearm','Arm',2.51,1.86),('Hand','Forearm',1.86,1.6),('Thigh','Hips',2,1.1),('Shin','Thigh',1.1,.2),('Foot','Shin',.2,.1)]:
        d=u if t>2 or n=='Hand' else v
        if n=='Forearm':d=u
        bone(n+k,d+Z*t,d+Z*h- (Y*.43 if n=='Foot' else V()),p+k if p!='Hips' else p)
grip=V((-.69,0,1.74))
bone('Sword',grip,grip+Z*2.12,'Hand.R')
for i in range(4):
    bone('Plume_%02d'%(i+1),Z*4.4+Y*(.4*i),Z*4.4+Y*(.4*i+.4),'Head' if not i else 'Plume_%02d'%i)
cols=['.R','','.L']
for j,k in enumerate(cols):
    for i in range(4):
        p=V(((j-1)*.62,.36,3.28-.78*i))
        bone('Cape_%02d'%(i+1)+k,p,p-Z*.78,'Chest' if not i else 'Cape_%02d'%i+k)
fx=[]
def effect(n):
    fx.append(bone(n,V(),Z,'Hips'))
for i in range(19):effect('Soul.%02d'%i)
effect('Overcharge')
bpy.ops.object.mode_set(mode='OBJECT')
palette=dict(mail='20192b',ink='100e1c',wine='531328',red='9c2036',ruby='cd3341',rim='ee7467',ox='742039',cloth='99172b',fold='640e26',silk='ea2636',iron='51526b',steel='97aec9',silver='e1f6ff',gold='e39d46',brass='925331',light='ffda88',eye='48efff',core='e1ffff',fire='098dfb',blood='ff2447',night='240e29')
mats={}
for n,h in palette.items():
    m=mats[n]=bpy.data.materials.new(n)
    rgb=tuple((int(h[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    m.diffuse_color=rgb
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=rgb
    bs.inputs['Metallic'].default_value=.36 if n not in ('cloth','fold','silk') else .03
    bs.inputs['Roughness'].default_value=.41
    if n in ('eye','core','fire','blood'):
        bs.inputs['Emission Color'].default_value=rgb
        bs.inputs['Emission Strength'].default_value=3 if n!='blood' else 1.25
verts=[];faces=[];ids=[];groups={}
def vertex(p,g):
    idx=len(verts);verts.append(tuple(p))
    for name,w in (g.items() if isinstance(g,dict) else [(g,1)]):
        if w:groups.setdefault(name,[]).append((idx,w))
    return idx
def face(v,m):
    faces.append(v);ids.append(list(palette).index(m))
def loft(g,rings,m,N=10,offset=0):
    prev=None
    for j,r in enumerate(rings):
        x,y,z,w,d,*extra=r
        row=[]
        for i in range(N):
            a=2*pi*i/N+offset
            row.append(vertex((x+w*sin(a),y-d*cos(a),z-(extra[0] if extra else 0)*max(0,cos(a))**4),g))
        if prev:
            for i in range(N):
                face([prev[i-1],prev[i],row[i],row[i-1]],m if isinstance(m,str) else m[j-1])
        else:face(row[::-1],m if isinstance(m,str) else m[0])
        prev=row
    face(row,m if isinstance(m,str) else m[-1])
def ball(g,p,r,m,N=10):
    x,y,z=p;w,d,h=r
    loft(g,[(x,y,z+h*sin(a),w*cos(a),d*cos(a)) for a in (-1.37,-.73,0,.73,1.37)],m,N)
def spike(g,p,q,r,m,N=6):
    p=V(p);q=V(q);v=(q-p).normalized()
    u=v.orthogonal().normalized()*r;t=v.cross(u)
    row=[vertex(p+u*cos(i*tau/N)+t*sin(i*tau/N),g) for i in range(N)]
    tip=vertex(q,g)
    face(row[::-1],m)
    for i in range(N):face([row[i-1],row[i],tip],m)
def plate(g,pts,m,ridge=None):
    row=[vertex(p,g) for p in pts]
    if ridge is None:face(row,m)
    else:
        c=vertex(ridge,g)
        for i in range(len(row)):face([row[i-1],row[i],c],m if isinstance(m,str) else m[i%len(m)])
def band(g,x,z,w,d,h,m='red',y=0,drop=0):
    loft(g,[(x,y,z,w*.91,d*.91,drop),(x,y,z+.035,w,d,drop),(x,y,z+h,w*1.04,d*1.04,drop),(x,y,z+h+.026,w*.95,d*.95,drop)],['mail',m,'rim'])
# Cuirass, articulated fauld and collar
ball('Hips',(0,0,2),(.52,.36,.35),'mail')
ball('Spine',(0,0,2.45),(.44,.32,.54),'ink')
for i in range(3):band('Spine',0,2.23+i*.155,.43+.045*i,.355+.017*i,.14,'ox' if not i else 'red',0,.14)
band('Hips',0,2.08,.485,.385,.1,'mail')
loft('Chest',[(0,0,2.7,.43,.32,.21),(0,0,2.75,.52,.41,.2),(0,0,3.09,.68,.46,.12),(0,0,3.29,.61,.35,.05),(0,0,3.38,.32,.29)],['mail','red','ruby','ox'],12)
band('Chest',0,3.28,.405,.37,.11,'wine',0,.08)
for s,k in sides:
    plate('Chest',[(0,-.475,2.76),(s*.57,-.25,3.12),(s*.41,-.32,3.22),(0,-.445,2.99)],['wine','rim','ruby','red'],(s*.29,-.475,3.02))
    ball('Chest',(s*.48,-.322,3.21),(.072,.056,.072),'gold')
    plate('Hips',[(0,-.4,2.09),(s*.225,-.36,2.04),(s*.16,-.405,1.56),(0,-.42,1.22)],['wine','red','ox','cloth'],(s*.065,-.45,1.87))
for g,y,z,w,h,m in [('Hips',-.412,2.13,.135,.155,'gold'),('Chest',-.49,2.96,.105,.17,'brass'),('Chest',-.512,2.96,.064,.11,'eye')]:
    plate(g,[(-w,y,z),(0,y,z-h),(w,y,z),(0,y,z+h)],m,(0,y-.045,z))

# Closed sallet with a split V-shaped luminous slit
g='Head'
loft(g,[(0,0,3.38,.24,.26),(0,0,3.56,.405,.395),(0,0,3.99,.456,.445),(0,.01,4.26,.37,.37),(0,.04,4.4,.19,.24)],['mail','ink','red','ruby'],12)
loft(g,[(0,0,4.045,.49,.53,.19),(0,0,4.08,.495,.54,.185),(0,.01,4.28,.39,.42,.113),(0,.04,4.44,.14,.21)],['rim','red','ruby'],12)
for s,k in sides:
    def mask(points,m,r=None):
        plate(g,[(s*x,y,z) for x,y,z in points],m,(s*r[0],*r[1:]) if r else None)
    mask([(0,-.53,3.37),(.32,-.373,3.55),(.412,-.29,3.96),(.04,-.545,3.746)],['ox','wine','red','ruby'],(.195,-.52,3.67))
    mask([(.043,-.552,3.765),(.332,-.392,3.922),(.365,-.364,3.998),(.045,-.55,3.844)],'eye')
    mask([(.27,-.39,3.53),(.48,.02,3.43),(.485,.09,4.145),(.38,-.349,4.01)],['wine','ox','ruby','red'],(.48,-.217,3.81))
    spike(g,(s*.395,-.08,4.01),(s*.56,.05,4.55),.139,'ox')
    spike(g,(s*.414,-.126,4.058),(s*.55,.024,4.51),.092,'ruby')
    for j in range(3):
        x=.084+j*.056;y=-.555+j*.013
        mask([(x,y,3.49+j*.032),(x+.02,y,3.62+j*.033),(x+.041,y,3.637+j*.033)],'ink')
plate(g,[(0,-.565,3.52),(.057,-.546,3.87),(0,-.45,4.305),(-.057,-.546,3.87)],['ox','rim','ruby','wine'],(0,-.59,3.91))
ball(g,(0,.015,4.405),(.18,.2,.121),'brass')
for s,k in sides:
    x=s*.69
    a='Arm'+k;f='Forearm'+k;h='Hand'+k
    ball(a,(x,0,2.94),(.208,.226,.407),'mail')
    band(a,x,2.68,.206,.22,.19,'ox')
    loft(a,[(x,0,2.893,.308,.316,.05),(x,0,2.96,.378,.374,.074),(x,0,3.08,.387,.392,.062),(x,0,3.31,.315,.332,.02),(x,0,3.47,.123,.16)],['ink','ox','red','ruby'])
    band(a,x,3.004,.39,.396,.043,'wine',0,.07)
    for y,d in [(-.16,.33),(.127,.46)]:
        spike(a,(x+s*.135,y,3.25),(x+s*(d+.07),y*1.6,3.36+d),.168,'ox')
        spike(a,(x+s*.17,y-.022,3.322),(x+s*(d+.07),y*1.6,3.36+d),.132,'ruby')
    ball(f,(x,0,2.51),(.184,.18,.18),'mail')
    loft(f,[(x,0,1.86,.136,.153),(x,0,2.22,.194,.215),(x,0,2.43,.177,.176)],['red','ox'])
    for z,w in [(1.885,.159),(2.3,.21)]:band(f,x,z,w,w,.07,'wine')
    ball(h,(x,0,1.736),(.164,.17,.196),'mail')
    for j in range(3):band(h,x,1.593+j*.092,.164,.17,.062,'ox')
    ball(h,(x-s*.124,-.101,1.756),(.067,.078,.105),'red')
    x=s*.33;t='Thigh'+k;b='Shin'+k;ft='Foot'+k
    ball(t,(x,0,1.56),(.252,.243,.542),'mail')
    for j in range(3):band(t,x+s*(.137-.042*j),1.464+j*.189,.29,.322,.17,'red' if j==2 else 'ox',0,.11)
    ball(b,(x,0,1.079),(.203,.227,.226),'ink')
    plate(b,[(x,-.235,.79),(x+.216,-.151,1.084),(x,-.26,1.386),(x-.216,-.151,1.084)],['ox','red','ruby','wine'],(x,-.35,1.115))
    loft(b,[(x,0,.175,.158,.17),(x,0,.52,.183,.225),(x,0,.879,.226,.253),(x,0,1.01,.185,.209)],['ox','red','wine'])
    band(b,x,.263,.181,.19,.069,'wine')
    loft(ft,[(x,-.122,.012,.228,.407),(x,-.122,.086,.232,.414),(x,-.126,.184,.21,.382,.065),(x,0,.326,.17,.222)],['ink','ox','red'])
    for j in range(2):band(ft,x,.122+j*.054,.206,.169,.035,'ox',-.313+j*.113,.045)
# Sword points along local +Z in bind pose
g='Sword';x=-.69
loft(g,[(x,0,1.29,.063,.063),(x,0,1.94,.063,.063)],'mail')
ball(g,(x,0,1.297),(.098,.098,.124),'gold')
for i in range(5):band(g,x,1.405+i*.103,.069,.069,.02,'brass')
for s,k in sides:
    spike(g,(x,0,1.967),(x+s*.485,0,1.866),.109,'gold')
    ball(g,(x+s*.39,0,1.901),(.058,.072,.1),'light',6)
    plate(g,[(x,0,1.975),(x+s*.125,0,2.146),(x+s*.089,0,3.564),(x,0,3.86)],['silver','steel','silver','silver'],(x,-.057,2.468))
    plate(g,[(x,0,1.975),(x+s*.125,0,2.146),(x+s*.089,0,3.564),(x,0,3.86)],'steel',(x,.057,2.468))
ball(g,(x,0,1.976),(.142,.11,.139),'gold',8)
for s,k in sides:ball(g,(x,s*.095,1.976),(.065,.046,.073),'eye',6)
# Continuous pleated cape with interpolated column weights
for i in range(9):
    row=[]
    for u in range(25):
        a=u/12-1
        w={}
        for j in [1,1+int(copysign(1,a))]:
            for part in range(4):
                b=min(3,max(0,i*.5-.5))
                w['Cape_%02d'%(part+1)+cols[j]]=(1-abs(a) if j==1 else abs(a))*max(0,1-abs(b-part))
        row.append(vertex((a*(.62+i*.074),.36+.082*cos(u*pi/2)+.032*i,3.28-.39*i+(.115*(u%3)-.085*(u%2) if i==8 else 0)),w))
        if i and u:face([old[u-1],old[u],row[u],row[u-1]],['fold','cloth','red','cloth'][u%4])
    old=row
for i in range(9):
    row=[]
    for j in range(10):
        a=j*tau/10
        w={'Plume_%02d'%(p+1):max(0,1-abs(min(3,max(0,i*.5-.5))-p)) for p in range(4)}
        r=[.09,.18,.21,.19,.169,.164,.149,.109,.009][i]
        row.append(vertex((r*sin(a),.2*i,4.4+r*cos(a)),w))
        
    if i:
        for j in range(10):face([old[j-1],old[j],row[j],row[j-1]],['silk','ruby','cloth','fold','wine','fold','cloth','ruby','silk','ruby'][j])
    old=row
# Flame blades with curled profiles
for i in range(19):
    g=fx[i]
    for j,(w,h,m) in enumerate([(.415,1,'night'),(.335,.91,'blood'),(.31,.86,'fire'),(.205,.66,'eye'),(.095,.42,'core')]):
        for side in (1,-1):plate(g,[(u*w,side*.022*j,v*h) for u,v in [(0,0),(.76,.14),(1,.43),(.18,.7),(.63,1),(-.46,.74),(-.51,.53),(-1,.62),(-.83,.3)]],m)
for s,k in sides:
    plate('Overcharge',[(s*.025,-.566,3.74),(s*.36,-.395,3.92),(s*.39,-.38,4.03),(s*.03,-.566,3.85)],'core')
    spike('Overcharge',(s*.07,-.51,2.94),(s*.56,-.314,3.198),.043,'eye')
# Pose evaluation follows

T=M.Translation
def R(axis,a):return M.Rotation(radians(a),4,axis)
def align(a,b):return V(a).rotation_difference(V(b)).to_matrix().to_4x4()
def scale(x,y=None,z=None):return M.Diagonal((x,x if y==None else y,x if z==None else z,1))
def pivot(p,q,r):return T(q)@r@T(-p)
def mix(a,b,t):return a+(b-a)*t
def smooth(t):
    t=max(0,min(1,t));return t*t*(3-2*t)
clips=dict(Idle_Stand=32,Walk_Cycle=24,Combat_Stance=24,Diagonal_Guard_L=4,Diagonal_Guard_R=4,Dash_Crouch=4,High_Guard=4,Rested_Plant=4,Attack_DownwardSlash=18,Attack_HorizontalCleave=20,Attack_ThrustLunge=18,Pose_KneelPlant=22,Ability_AuraBurst=30)
def motion(c,f,track=False):
    n=list(clips).index(c)
    t=tau*(f-1)/clips[c]
    idle=n==0; walk=n==1;down=n==8;cut=n==9;stab=n==10;kneel=n==11;burst=n==12
    ready=n>=2
    start,end,hold=(5,10,11) if stab else (6,11,12) if cut else (6,10,12)
    wind=smooth((f-1)/(start-1))
    strike=max(0,min(1,(f-start)/(end-start)))
    rec=smooth((f-hold)/(clips[c]-hold)) if 8<=n<=10 else 0
    pull=(wind-strike)*(1-rec) if 8<=n<=10 else 0
    drive=strike*(1-rec) if 8<=n<=10 else 0
    bow=smooth((f-2)/16) if kneel else 0
    power=smooth((f-8)/4) if burst else 0
    gather=(smooth((f-1)/7)-power) if burst else 0
    blend=smooth(f/4)
    dash=blend if n==5 else 0
    plant=blend if n==7 else 0
    breath=sin(t)*(.035 if idle else .051) if n in (0,2) else -.061*cos(t*2) if walk else 0
    if burst:breath=power*.021*sin(f*2.6)
    spread=(.435 if not ready else .68)+.15*power-.26*plant-.27*bow
    advance=drive*(1.03 if stab else .59 if down else .115)
    hip=V((.055*sin(t) if walk else 0,-advance-.31*dash-.19*bow,(1.96 if idle else 1.865 if walk else 1.72)+breath-(.192 if stab else .24)*drive-.28*dash+.235*plant-.53*bow-.21*gather-.12*power-.147*pull*stab))
    lean=(10 if walk else 7 if ready else 0)+drive*(17 if stab else 12)-12*pull*down+21*dash+24*bow-7*plant-13*power+11*gather
    yaw=(9*cos(t) if walk else 0 if idle else 28)*(1-bow-plant-power)-pull*(76 if cut else 59)+drive*(54 if cut else 13)
    B=R('X',lean)@R('Z',yaw)
    C=pivot(Z*2,hip+Z*breath*.42,B)
    H=pivot(Z*3.4,C@(Z*3.4),R('Z',yaw*.29)@R('X',lean*.47+bow*27))
    D={'Hips':pivot(Z*2,hip,R('Z',yaw*.17)),'Spine':pivot(Z*2,hip,R('X',lean*.75)@R('Z',yaw*.62)),'Chest':C,'Head':H}
    if track:return H@(Z*4.4),C@V((0,.36,3.28))
    def limb(a,b,base,mid,last,src,dst,pole):
        v=dst-src;L=v.length;v.normalize()
        l=(mid-base).length;r=(last-mid).length
        d=min(l+r-.001,L)
        x=(d*d+l*l-r*r)/(2*d)
        p=V(pole)
        joint=src+v*x+(p-v*p.dot(v)).normalized()*sqrt(max(0,l*l-x*x))
        if L>d:joint+=v*((L-d)*.5)
        for name,o,h,u,vv in [(a,base,mid,src,joint),(b,mid,last,joint,dst)]:
            ratio=(vv-u).length/(h-o).length
            D[name]=pivot(o,u,align(h-o,vv-u)@scale(1,1,ratio))
    for s,k in sides:
        o=X*(s*.33)
        foot=V((s*spread,(-s*.575*cos(t) if walk else -s*.29 if ready else 0),.2))
        if walk:foot.z+=.345*max(0,-s*sin(t))
        if s==1:foot.y-=advance*1.52+.25*dash+.44*bow
        else:foot.y+=.23*dash+.826*bow
        foot.y*=1-plant-power
        ankle=R('Z',s*(-14)+drive*cut*38)@R('X',bow*53 if s==-1 else 0)
        if s==-1 and kneel:foot.z+=.37*bow+.035*sin(pi*bow)
        limb('Thigh'+k,'Shin'+k,o+Z*2,o+Z*1.1,o+Z*.2,D['Hips']@(o+Z*2),foot,(s*(.38-.34*bow),-1,-.37-bow))
        D['Foot'+k]=pivot(o+Z*.2,foot,ankle)
    # World-space hand targets and blade vectors
    hand=V((-.89,-.27,1.94))+Z*breath
    blade=V((-.72,-.41,-.67)).normalized()
    left=V((.9,-.31,1.96))+Z*breath
    if walk:
        hand=V((-.87,-.55-.32*cos(t),1.99+breath))
        blade=V((-.26,-.79,-.59)).normalized()
        left=V((.88,-.54+.54*cos(t),1.96+breath))
    if ready:
        hand=V((-.69,-1.04,1.97+breath))
        left=V((.84,-.93,2.18+breath))
        blade=V((-.48,-.77,-.42)).normalized()
    if 3<=n<=7:
        q,v={3:((-.09,-1.23,2.56),(.69,-.17,.71)),4:((.09,-1.23,2.56),(-.69,-.17,.71)),5:((-.55,-1.42,1.26),(.07,-1,-.39)),6:((0,-.94,4.27),(0,.82,.62)),7:((-.88,-.66,2.13),(0,0,-1))}[n]
        hand=hand.lerp(V(q),blend)
        blade=blade.lerp(V(v).normalized(),blend).normalized()
        if n in (3,4,6):left=left.lerp(hand-blade*(.26),blend)
    if down:
        a=radians(133-164*strike)
        q=V((-.89+.83*strike,.06-2.08*strike,4.17-2.79*strike))
        hand=hand.lerp(q,wind*(1-rec))
        blade=blade.lerp(V((-.24+.42*strike,-cos(a),sin(a))).normalized(),wind*(1-rec)).normalized()
    if cut:
        a=radians(-103+188*strike)
        v=V((sin(a),-cos(a),.06-.12*strike)).normalized()
        hand=hand.lerp(V((0,-.315,2.72))+v*1.53,wind*(1-rec))
        blade=blade.lerp(v,wind*(1-rec)).normalized()
    if stab:
        hand=hand.lerp(V((-.93,.24,1.96)),pull).lerp(V((-.45,-3.25,2.58)),drive)
        blade=blade.lerp(V((0,-1,0)),wind*(1-rec)).normalized()
    if 8<=n<=10:left=left.lerp(V((1.18,-.64 if stab else .36,2.42)),drive)
    if kneel:
        hand=hand.lerp(V((-.32,-1.46,2.105)),bow)+Z*.48*sin(pi*bow)
        blade=blade.lerp(-Z,bow).normalized()
        left=left.lerp(V((.57,-1.03,1.34)),bow)
    if burst:
        hand=hand.lerp(V((-.26,-1,2.45)),gather).lerp(V((-1.76,-.38,2.02+breath)),power)
        left=left.lerp(V((.26,-1,2.45)),gather).lerp(V((1.76,-.38,2.02+breath)),power)
    for s,k in sides:
        u=X*s*.69
        target=hand if s<0 else left
        shoulder=C@(u+Z*3.19)
        D['Shoulder'+k]=C
        wrist=target+(shoulder-target).normalized()*.12
        limb('Arm'+k,'Forearm'+k,u+Z*3.19,u+Z*2.51,u+Z*1.86,shoulder,wrist,(s,.68,-.69))
        D['Hand'+k]=pivot(u+Z*1.74,target,align(Z,wrist-target))
    D['Sword']=pivot(grip,hand,M((blade.cross(V((.27,-1,.16))).normalized(),blade.cross(blade.cross(V((.27,-1,.16)))).normalized(),blade)).transposed().to_4x4()@scale(.0001 if burst else 1))
    # Delayed follow-through
    lag=max(0,min(1,(f-start-2)/(end-start)))*(1-smooth((f-hold-1)/6)) if 8<=n<=10 else 0
    flow=min(1,lag*1.41+dash*.89+(.33 if walk else 0))
    if stab:flow=max(flow,drive)
    phase=t if n<3 else (f*.29 if n>=11 else .36*min(f-1,clips[c]-f))
    p=H@(Z*4.4)
    past=((f-3)%clips[c]+1 if n<3 else max(1,f-2))
    old_head,old_chest=motion(c,past,True)
    head_drag=old_head-p
    chest_drag=old_chest-C@V((0,.36,3.28))
    for i in range(4):
        angle=mix([58,2,-54,-79][i]+9*sin(phase-i*.5)+power*62,11-i*5,flow)
        v=R('Z',-34+16*sin(phase-i*.42)-.27*(yaw-(28 if ready else 0))*sin(pi*wind)-lag*cut*56)@R('X',angle)@Y
        v=(v+head_drag*.21*(1-flow)).normalized()
        D['Plume_%02d'%(i+1)]=pivot(Z*4.4+Y*(i*.4),p,align(Y,v)@scale(1,1.35,1))
        p+=v*.54
    for j,k in enumerate(cols):
        s=j-1
        p=C@V((s*.62,.36,3.28))
        for i in range(4):
            ang=mix(12+10*sin(phase-i*.83)+ready*6,87,flow)
            v=V((s*(.04+.12*ready)+.116*sin(phase-i*.8)-cut*lag*.77,sin(radians(ang)),-cos(radians(ang))))
            v+=chest_drag*.17*(1-flow)
            if p.z+v.z*.78<.22:v.z=(.22-p.z)/.78;v.y=max(.89,v.y)
            v.normalize()
            if p.z+v.z*.78<.22:v.z=(.22-p.z)/.78
            D['Cape_%02d'%(i+1)+k]=pivot(V((s*.62,.36,3.28-.78*i)),p,align(-Z,v))
            p+=v*.78
    for i in range(19):
        a=i*137.508+f*2.6
        w=power*(.86+.14*sin(f*1.73+i*3))
        D[fx[i]]=T(R('Z',a)@V((0,-1.91-.24*sin(i),.04+.19*(1+sin(i+f*.77)))))@R('Z',a+54)@scale(w+.0001,w+.0001,.0001+w*(4.95+1.15*sin(i+f*.67) if cos(radians(a))<.41 else 1.24+.47*cos(f+i)))
    D['Overcharge']=H@pivot(Z*3.85,Z*3.85,scale(1 if power>.1 else .0001))
    return D,hand,blade

bpy.ops.object.mode_set(mode='EDIT')
for i in range(2):
    for f in range(7,12+i):effect('Trail%d.%d'%(i,f))
bpy.ops.object.mode_set(mode='OBJECT')
for i,c in enumerate(list(clips)[8:10]):
    for f in range(7,12+i):
        name='Trail%d.%d'%(i,f)
        for j in range(25):
            end=min(f,10+i)
            u=j/24
            sample=end-min(end-6,2.52)*(1-u)
            _,h,v=motion(c,sample)
            size=(.14+.86*u**.6)*(.28 if f>end else 1)
            row=[vertex(h+v*(2.16-(2.16-d)*size),name) for d in [1.01,1.39,1.61,1.95,2.085,2.16,2.24,2.28]]
            if j:
                for b,m in enumerate(['wine','blood','fire','eye','core',None,'blood']):
                    if m:face([old[b],row[b],row[b+1],old[b+1]],m)
            old=row
mesh=bpy.data.meshes.new('Bloodsteel • articulated plates')
mesh.from_pydata(verts,[],faces)
for m in mats.values():mesh.materials.append(m)
mesh.polygons.foreach_set('material_index',ids)
mesh.update()
obj=link('Bloodsteel | armor • cloth • sword • FX',mesh)
obj.parent=rig
for name,pairs in groups.items():
    vg=obj.vertex_groups.new(name=name)
    for idx,w in pairs:vg.add([idx],w,'REPLACE')
obj.modifiers.new('Articulation','ARMATURE').object=rig
rig.animation_data_create()
bones=list(rig.pose.bones)
rest={p.name:p.bone.matrix_local.copy() for p in bones}
sc.frame_start=1
sc.frame_end=32
for c,length in clips.items():
    act=bpy.data.actions.new(c)
    rig.animation_data.action=act
    act.use_fake_user=True
    prev={}
    for f in range(1,length+1):
        D,h,v=motion(c,f)
        for i in range(2):
            for j in range(7,12+i):
                name='Trail%d.%d'%(i,j)
                D[name]=scale(1 if c==list(clips)[8+i] and j==f else .0001)
        for p in bones:
            n=p.name
            mat=rest[n].inverted()@(D[p.parent.name].inverted() if p.parent else M.Identity(4))@D[n]@rest[n]
            loc,q,s=mat.decompose()
            if n in prev and q.dot(prev[n])<0:q.negate()
            prev[n]=q
            p.location=loc;p.rotation_quaternion=q;p.scale=s
            for path in ['location','rotation_quaternion','scale']:p.keyframe_insert(path,frame=f,group=n)
    for curve in act.layers[0].strips[0].channelbag(act.slots[0]).fcurves:
        for key in curve.keyframe_points:key.interpolation='CONSTANT' if 'Trail' in curve.data_path else 'LINEAR'
    act.use_frame_range=True
    act.frame_start=1;act.frame_end=length
    act.use_cyclic=c in list(clips)[:3]
    act.asset_mark()
def select(c):
    rig.animation_data.action=bpy.data.actions[c]
    rig.animation_data.action_slot=rig.animation_data.action.slots[0]
    sc.frame_end=clips[c]
    sc.frame_set(1)
select('Idle_Stand')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        sp=area.spaces.active
        sp.overlay.show_overlays=False
        sp.shading.color_type='MATERIAL'
        sp.region_3d.view_perspective='CAMERA'
        sp.region_3d.view_camera_zoom=15
bpy.context.preferences.filepaths.save_version=0
path=str(out/'Crimson-Knight.blend')
bpy.ops.wm.save_as_mainfile(filepath=path,compress=True)
bpy.ops.wm.open_mainfile(filepath=path)
sc=bpy.context.scene
rig=bpy.data.objects['Crimson Knight']
obj=next(o for o in sc.objects if o.type=='MESH')
assert len(bpy.data.actions)==len(clips)
if 'export' in sys.argv:
    graph=bpy.context.evaluated_depsgraph_get()
    (cache/'meta.json').write_text(json.dumps([clips,palette]))
    for c,length in clips.items():
        select(c)
        assert tuple(rig.animation_data.action.frame_range)==(1,length)
        frames=[]
        for f in range(1,length+1):
            sc.frame_set(f)
            ev=obj.evaluated_get(graph).data
            points=np.empty((len(ev.vertices),3),dtype='f')
            ev.vertices.foreach_get('co',points.ravel())
            assert np.isfinite(points).all()
            frames.append(points)
            if f==1 and c=='Idle_Stand':
                np.save(cache/'tri.npy',np.array([list(t.vertices)+[t.material_index] for t in ev.loop_triangles]))
        np.save(cache/(c+'.npy'),frames)
        print(c,length)
print('Validated',path)
