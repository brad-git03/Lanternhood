"""Run with Blender --background --factory-startup -P tools/camp_scene.py [-- movie]."""
import bpy, random, sys
from math import *
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parents[1]
out=root/'assets/ui/char-select/source'
out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
r=s.render
r.engine='BLENDER_EEVEE'
s.eevee.taa_render_samples=4
s.view_settings.view_transform='Standard'
r.resolution_x,r.resolution_y,r.resolution_percentage=1920,1080,100
r.fps=24
s.frame_end=144
s.world=bpy.data.worlds.new('Twilight')
bpy.ops.object.camera_add(location=(0,-4000,4000/sqrt(3)),rotation=(pi/3,0,0))
cam=s.camera=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=1920
cam.data.clip_end=12000
random.seed(1221)
U=random.uniform
pick=random.choice
mat=bpy.data.materials.new('Painted twilight')
mat.use_nodes=True
n=mat.node_tree.nodes
v=n.new('ShaderNodeVertexColor')
v.layer_name='Dusk'
e=n.new('ShaderNodeEmission')
link=mat.node_tree.links.new
link(v.outputs[0],e.inputs[0])
link(e.outputs[0],n.get('Material Output').inputs[0])
V,F,C=[],[],[]
def rgb(c):
    return tuple(bytes.fromhex(c)) if isinstance(c,str) else c
def shade(c,t):
    return tuple(k*t for k in rgb(c))
def mix(c,b,t):
    return tuple(x+(y-x)*t for x,y in zip(rgb(c),rgb(b)))
def face(points,c):
    F.append(tuple(range(len(V),len(V)+len(points))))
    V.extend(points)
    C.extend([tuple((max(0,k)/255)**2.2 for k in rgb(c))+(1,)]*len(points))
def flush(name,origin=(0,0,0)):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([Vector(p)-Vector(origin) for p in V],[],F)
    mesh.materials.append(mat)
    attr=mesh.color_attributes.new(name='Dusk',type='FLOAT_COLOR',domain='POINT')
    attr.data.foreach_set('color',[x for c in C for x in c])
    obj=bpy.data.objects.new(name,mesh)
    s.collection.objects.link(obj)
    obj.location=origin
    V.clear();F.clear();C.clear()
    return obj
def animate(o,prop,i,formula):
    o.driver_add(prop,i).driver.expression=formula.replace('@','((frame-1)*pi/72)')
def flat(coords,c,d):
    face([(x-960,d,(540-y-d*.5)/.8660254) for x,y in coords],c)
def rect(x,y,w,h,c,d):
    flat([(x,y),(x+w,y),(x+w,y+h),(x,y+h)],c,d)
for j in range(-2,560):
    rect(-5,j,1930,1.1,mix('171932','fb9778',min(1,(max(0,j)/405)**1.8)),3800)
for _ in range(470):
    x,y=U(0,1920),U(0,260)
    a=U(.5,2.3)
    rect(x,y,a,a,shade('ffefcb',U(.4,1)),3700)
    if a>2.2:
        rect(x-3,y+.6,8,1,'efcda2',3699)
        rect(x+.6,y-4,1,10,'ffe8c6',3699)
for i in range(65):
    x,y=U(-200,1920),U(115,260)
    a=U(60,410)
    flat([(x,y),(x+.6*a,y-U(2,12)),(x+a,y),(x+.3*a,y+U(1,6))],mix('564868','ef947a',(y-110)/220),3600-i)
def pine(x,y,h,c,d):
    rect(x-h*.025,y-h*.55,h*.05,h*.56,c,d)
    for j in range(6):
        w=h*(.062+j*.028)
        b=y-h*(.78-.126*j)
        pts=[(x,b-h*.25)]
        for k in range(11):
            pts.append((x+w*(k/5-1),b-h*U(0,.065)*(k%2)))
        flat(pts,c,d-j-1)
for j,c in enumerate(['785e79','585477','424566','30395b']):
    y0=180+j*56
    d=3300-200*j
    def hill(x):
        return y0+55*sin(x*.006+j)+27*sin(x*.018+j)+U(-9,9)
    a=hill(-30)
    for x in range(0,1981,30):
        b=hill(x)
        flat([(x-30,a),(x,b),(x,560),(x-30,560)],c,d)
        flat([(x-30,a),(x,b),(x-90,b+105)],shade(c,.94),d-1)
        if j>=2:
            for k in range(6):
                pine(x-30+5*k,a+(b-a)*k/6+12,U(12,47),c,d-10)
        a=b
flush('Emberstead • sky and mountain ridges')
def tower(x,y,w,h,d,c):
    rect(x,y,w,h,c,d)
    rect(x+w*.65,y,w*.35,h,shade(c,.8),d-1)
    rect(x-3,y-4,w+6,6,shade(c,1.2),d-2)
    flat([(x-6,y-4),(x+w*.48,y-w*1.4),(x+w+6,y-4)],'242642',d-3)
    flat([(x-6,y-4),(x+w*.48,y-w*1.4),(x+w*.36,y-4)],'423450',d-4)
    for j in range(int(h/16)):
        for k in range(1,4):
            rect(x+k*w/5,y+6+j*15,2,5,pick(['fead59','ffda86','23243c']),d-5)
    if w>26:
        rect(x+w/2,y-w*1.4-15,2,24,'24233c',d-7)
        flat([(x+w/2,y-w*1.4-15),(x+w/2+21,y-w*1.4-10),(x+w/2,y-w*1.4-6)],'ba5540',d-8)
for x,y,w in [(1288,185,35),(1330,147,45),(1376,193,31),(1245,212,24),(1440,190,27)]:
    tower(x,y,w,146,2400,'403957')
for j in range(90):
    x=U(1050,1640)
    y=U(235,309)+abs(1340-x)*.13
    tower(x,y,U(10,23),80,2310-j*10,'383452')
rect(1010,326,700,94,'292e49',1400)
for x in range(1020,1700,13):
    rect(x,320,8,8,'292e49',1399)
for x in (1060,1160,1260,1325,1450,1550,1650):
    tower(x,287,30,107,1380,'303452')
rect(1295,334,24,38,'ffb761',1350)
rect(900,367,880,160,'434260',1320)
a=1306
for j in range(132):
    b=1306+sin(j*.095)*(1+j*2.25)
    rect(a-6-j*.12,367+j,13+j*.25,1.5,'b97a63',1300-j)
    a=b
flush('Lanternhold • gate, keep and winding road')
for j in range(3):
    for i in range(12):
        x,y=U(0,1700),U(370,454)
        flat([(x-150,y),(x+60,y-5),(x+300,y),(x+70,y+3)],'595573',1140-i)
    animate(flush('Valley mist'),'location',0,f'28*sin(@+{j*2})')
for i in range(125):
    x=U(-60,2000)
    if 1140<x<1490: continue
    pine(x,530,U(80,235),'212b46',1050-i)
flush('Distant firs')
for i,x in enumerate([-25,90,202,300,415,532,721,1600,1700,1820,1940]):
    h=U(275,450) if x<230 or x>1670 else U(140,265)
    pine(x,542,h,'141d34',850-i*10)
    animate(flush('Swaying pine',(x-960,850-i*10,-490)),'rotation_euler',1,f'.009*sin(@+{i})')
def ring(x,y,z,w,h,n=8,phase=pi/8):
    return [(x+w*cos(phase+i*tau/n),y+h*sin(phase+i*tau/n),z) for i in range(n)]
def solid(bottom,top,c):
    for i,a in enumerate(bottom):
        b=bottom[i-1]
        face([b,a,top[i],top[i-1]],shade(c,.51+.2*sin(i*tau/len(bottom)+.3)))
    face(top,c)
def drum(x,y,z,r,h,c,t=1,n=8):
    solid(ring(x,y,z,r,r,n),ring(x,y,z+h,r*t,r*t,n),c)
def box(x,y,z,w,l,h,c,b=4,angle=0):
    def loop(z,inset):
        a=w/2-inset
        m=l/2-inset
        return [(x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle),z) for u,v in [(-a+b,-m),(a-b,-m),(a,-m+b),(a,m-b),(a-b,m),(-a+b,m),(-a,m-b),(-a,-m+b)]]
    solid(loop(z,0),loop(z+h-b*.5,0),c)
    solid(loop(z+h-b*.5,0),loop(z+h,b*.52),shade(c,1.25))
def light(x,y):
    return min(1,exp(-((x/400)**2+((y+144)/460)**2))+exp(-(((x-765)/215)**2+((y+340)/260)**2)))
box(0,-525,-55,2180,1270,48,'201c2b')
for j in range(18):
    y=65-j*72
    x=-1090+U(0,120)
    while x<1060:
        w=U(84,160)
        c=mix('34344a','a3623c',light(x,y))
        if abs(x)>640 or y<-880: c=mix(c,'203342',U(.15,.72))
        box(x+w/2,y,-8,w-3,69,U(7,11),shade(c,U(.79,1.15)),U(5,13),U(-.024,.024))
        x+=w
for x in range(-1000,1050,100):
    y=102-.00027*x*x
    box(x,y,0,99,65,62,'505168',6,-.00054*x)
    box(x,y,62,99,77,15,'686177',5,-.00054*x)
    if x%400==0:
        box(x,y,0,90,90,103,'55566b')
        box(x,y,103,98,98,20,'767184')
for i in range(2600):
    x,y=U(-850,850),U(-1080,50)
    w=U(1,10)
    face([(x,y,3),(x+w,y+1,3),(x+w*.4,y+U(1,6),3)],shade(mix('35354a','a2633c',light(x,y)),U(.52,1.48)))
flush('Overlook • hand cut paving and parapet')
for x,y in [(-307,-346),(-77,-194),(115,-216),(346,-367)]:
    drum(x,y,5,95,7,'393042',1,24)
    drum(x,y,12,92,2,'aa7046',1,24)
    drum(x,y,14,89,1,'53414a',1,24)
    for i in range(12):
        a=i*pi/6
        box(x+84*cos(a),y+84*sin(a),15,6,6,2,'ecaa5c',1,a+.785)
flush('Four waystones')
def lamp(x,y,z,k):
    def D(a,b,h,c,t=1):
        drum(x,y,z+a*k,b*k,h*k,c,t)
    for a,b,h,c,t in [(0,118,19,'5a535c',1),(19,102,18,'80706a',1),(37,80,25,'b67843',.8),(62,60,79,'655462',.83),(141,65,13,'d19a54',1),(154,78,22,'966041',.8),(176,56,14,'ffb44a',1),(190,52,113,(1300,640,160),1),(303,73,12,'ff993a',1),(315,85,11,'80513c',1),(326,80,51,'594357',.27),(377,24,10,'ffc455',1),(387,11,42,'e29a45',.05)]:
        D(a,b,h,c,t)
    for i in range(8):
        a=pi/8+pi*i/4
        drum(x+54*k*cos(a),y+54*k*sin(a),z+181*k,6*k,129*k,'773c28')
        drum(x+77*k*cos(a),y+77*k*sin(a),z+322*k,9*k,21*k,'ffb142',.01)
    for a,b,w,h,c in [(243,53,24,49,'9b4923'),(243,54,15,34,(600,300,100)),(103,53,21,29,'fdab40'),(103,54,13,19,'5d3932')]:
        flatpoints=[(x+u*k,y-b*k,z+(a+v)*k) for u,v in [(0,h),(w,0),(0,-h),(-w,0)]]
        face(flatpoints,c)
lamp(0,-44,2,1)
lamp(755,-305,3,.65)
flush('Wayside Lantern • brass and basalt')
for i in range(4):
    x,y=-785+i*55,-423-i*58
    drum(x,y,0,85,U(57,128),'445361',.6,7)
for i in range(9):
    x,y=U(505,880),U(-649,-472)
    drum(x,y,0,U(57,118),U(52,129),'405251',.58,7)
for x,y in [(-626,-442),(-809,-644)]:
    box(x,y,5,163,142,135,'9c5531')
    for u in range(-70,71,28):
        box(x+u,y-73,8,25,9,124,'a05c34',2)
    for u in (-66,66):
        box(x+u,y,4,16,160,145,'564047')
        for z in (22,125):
            box(x+u,y-81,z,6,5,6,'df9953',1)
    for z in (10,116):
        box(x,y-80,z,159,13,18,'bc7843')
for x,w,c in [(-704,154,'567278'),(-682,12,'703f2f'),(-588,12,'703f2f'),(-546,3,'839390'),(-542,3,'324651'),(-538,3,'789084')]:
    def end(x,radius):
        return [(x,-448+radius*cos(a*pi/6),181+radius*sin(a*pi/6)) for a in range(12)]
    radius=43 if w==12 else 39 if w>3 else 34-(-x-538)*-2
    solid(end(x,radius),end(x+w,radius),c)
flush('Camp supplies • oak crates, bedroll and moss stones')
for _ in range(2900):
    x,y=U(-1010,1010),U(-1160,65)
    if abs(x)<510+U(0,157) and y>-910+U(-110,80): continue
    c=shade(pick(['364762','357074','6e783e','253448','263f4c']),U(.55,1.15))
    for i in range(6):
        u=x+U(-24,24)
        face([(u-5,y,2),(u+5,y,2),(u+U(-31,31),y+10,U(10,81))],shade(c,U(.55,1.48)))
    if random.random()<.09:
        drum(x,y,48,4,5,pick(['ecaa63','aba9ff','c58057']))
flush('Wild thyme and tufted grasses')
for x,y,z,k in [(0,-44,190,1),(755,-305,125,.65)]:
    for j in range(3):
        a=19-4*j
        face([(-a,0,6),(0,0,0),(a,0,6),(a*.7,0,30),(1,0,72-j*15),(-a,0,24)],[(480,132,22),(580,240,55),(620,460,212)][j])
        o=flush('Living flame')
        o.location=(x,y-(60+j)*k,z)
        o.scale.x=k
        animate(o,'scale',2,f'{k}*(1+.13*sin(11*@)+.09*sin(17*@+{j}))')
        animate(o,'rotation_euler',1,'.09*sin(8*@)')
for i in range(72):
    x,y,z=pick([0,0,755]),-136 if i%2 else -380,U(80,420)
    a=U(0,tau)
    k=U(1,3.6)
    face([(0,0,k*2),(k,0,0),(0,0,-k*2),(-k,0,0)],(500,212,62))
    o=flush('Firefly')
    o.location.y=y
    animate(o,'location',0,f'{x+U(-235,235)}+17*sin(@+{a})')
    animate(o,'location',2,f'{z}+46*sin(@+{a})')
    for j in [0,2]: animate(o,'scale',j,f'(.56+.44*cos(@+{a}))**2')
s.frame_set(1)
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':
        a.spaces.active.region_3d.view_perspective='CAMERA'
        a.spaces.active.overlay.show_overlays=False
        a.spaces.active.shading.type='MATERIAL'
for h in ('warden','wizard','priest','rogue'):
    src=next(root.glob('assets/characters/*/source/blender/'+h+'-rig.blend'))
    with bpy.data.libraries.load(str(src),link=False) as (lib,loaded):
        loaded.scenes=lib.scenes[:1]
    stage=loaded.scenes[0]
    stage.name='Starter • '+h
    stage.use_fake_user=True
s.name='Wayside Camp'
r.dither_intensity=0
r.image_settings.compression=12
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'wayside-camp.blend'),compress=True)
r.filepath=str(root/'.camp-render'/'bg')
if 'movie' in sys.argv:
    bpy.ops.render.render(animation=True)
else:
    bpy.ops.render.render(write_still=True)

