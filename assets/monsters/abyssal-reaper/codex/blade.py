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

