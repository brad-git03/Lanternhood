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




