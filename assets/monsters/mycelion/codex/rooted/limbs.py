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


