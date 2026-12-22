"""blender -b --factory-startup -P two_headed_serpent.py, then python pack.py."""
import bpy as b
import json, sys, tempfile
from math import sin, cos, pi, radians as rad
from mathutils import Vector as V, Matrix as M
from bpy_extras.object_utils import world_to_camera_view
from pathlib import Path

base = Path(__file__).resolve().parent
raw = Path(tempfile.gettempdir()) / "lantern-basilisk-frames"
raw.mkdir(exist_ok=True)
meta = json.loads((base.parent.parent/'serpent-animation.json').read_text())
meta.pop('effects')
meta['clips']['idle'].update(framesPerDirection=6,durationMs=[180,170]*3)
b.ops.wm.read_factory_settings(use_empty=True)
sc=b.context.scene
r=sc.render
try: r.engine='BLENDER_EEVEE_NEXT'
except TypeError: r.engine='BLENDER_EEVEE'
sc.eevee.taa_render_samples=1
r.filter_size=.01
r.dither_intensity=0
r.use_motion_blur=False
sc.view_settings.view_transform='Standard'
r.film_transparent=True
r.resolution_x=r.resolution_y=96
r.resolution_percentage=100
r.image_settings.file_format='PNG'
r.image_settings.color_mode='RGBA'
def obj(name,data):
    o=b.data.objects.new(name,data)
    sc.collection.objects.link(o)
    return o
cam=sc.camera=obj('Isometric',b.data.cameras.new('Pixel'))
cam.data.type='ORTHO'
cam.data.ortho_scale=96
def view(angle):
    cam.rotation_euler=(rad(60),0,rad(angle))
    # The root marker below the coil centre projects to (48, 90).
    cam.location=cam.rotation_euler.to_matrix() @ V((0,31.5,250))
view(-45)
sun=obj('Key',b.data.lights.new('Sun','SUN'))
sun.parent=cam
sun.rotation_euler=(rad(-35),rad(-28),0)
sun.data.energy=3.4
sun.data.use_shadow=False

materials=[]
def paint(name,colors):
    mat=b.data.materials.new(name)
    materials.append(mat)
    mat.use_nodes=True
    nt=mat.node_tree
    nt.nodes.clear()
    def node(kind,x):
        n=nt.nodes.new('ShaderNode'+kind)
        n.location=(x,0)
        return n
    def linear(h):
        return tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1,)
    link=nt.links.new
    out=node('OutputMaterial',300)
    em=node('Emission',80)
    link(em.outputs[0],out.inputs[0])
    pal=colors.split()
    mat.diffuse_color=linear(pal[-1])
    if len(pal)==1: em.inputs[0].default_value=linear(colors)
    else:
        diff=node('BsdfDiffuse',-760)
        diff.inputs[0].default_value=(1,1,1,1)
        rgb=node('ShaderToRGB',-550)
        ramp=node('ValToRGB',-270)
        link(diff.outputs[0],rgb.inputs[0])
        link(rgb.outputs[0],ramp.inputs[0])
        cr=ramp.color_ramp
        cr.interpolation='CONSTANT'
        cr.elements.remove(cr.elements[1])
        for i,t in enumerate([0,.22,.55,.88]):
            (cr.elements.new(t) if i else cr.elements[0]).color=linear(pal[i])
        link(ramp.outputs[0],em.inputs[0])
    return len(materials)-1
hide=paint('Verdigris','102528 24504a 428070 93ba92')
bronze=paint('Bronze','2d3025 5c5737 998453 d6c28b')
belly=paint('Ventral','464449 858279 c4bea2 f6efd1')
bone=paint('Horn','443533 917156 dabc92 fff0cd')
fire=paint('Laurel','152b26 37553b 708448 b6be70')
ice=paint('Glacier','102735 20505b 368895 92ded6')
fin=paint('Membrane','303433 605948 a49571 e6d7b8')
ink=paint('Socket','160f19')
lip=paint('Palate','451726')
eyes=[paint('Amber','ff9c24'),paint('Cyan','4be8ff')]
glint=[paint('Solar','fff0a6'),paint('Lunar','e8ffff')]
glow=[paint('Embers','e34c22'),paint('Rime','279fc9')]
verts=[]; faces=[]; ids=[]; groups={}
def point(p,w):
    for k,v in w.items(): groups.setdefault(k,[]).append((len(verts),v))
    verts.append(tuple(p))
    return len(verts)-1
def face(indices,m):
    faces.append(indices)
    ids.append(m)
def tube(path,rs,weights,m,n=10,axis=(1,0,0),pattern=None):
    path=list(map(V,path))
    rings=[]
    for j,(c,radius,w) in enumerate(zip(path,rs,weights)):
        tangent=(path[min(j+1,len(path)-1)]-path[max(j-1,0)]).normalized()
        up=tangent.cross(V(axis)).normalized()
        side=up.cross(tangent)
        ring=[point(c+radius*(side*cos(i*2*pi/n)+up*sin(i*2*pi/n)),w) for i in range(n)]
        if rings:
            prev=rings[-1]
            for i in range(n):
                face([prev[i-1],prev[i],ring[i],ring[i-1]],pattern(i,j) if pattern else m)
        rings.append(ring)
    face(rings[0][::-1],m)
    face(rings[-1],m)
def ball(c,size,w,m,tilt=0,spin=0,n=10):
    rot=M.Rotation(rad(spin),3,'Z') @ M.Rotation(rad(tilt),3,'X')
    for j in range(7):
        t=pi*(j/6-.5)
        ring=[point(V(c)+rot@V((size[0]*cos(t)*cos(i*2*pi/n),size[1]*cos(t)*sin(i*2*pi/n),size[2]*sin(t))),w) for i in range(n)]
        if j:
            for i in range(n): face([prev[i-1],prev[i],ring[i],ring[i-1]],m)
        prev=ring
def spike(path,rs,w,m,axis=(1,0,0)):
    tube(path,rs,[w]*len(path),m,7,axis)
def wing(a,d,c,w,m):
    mid=(V(a)+V(d)+V(c))/3
    for s in [-1,1]:
        p=[point(q,w) for q in (a,d,c,mid+V((0,.7*s,0)))]
        for i in range(3): face([p[i-1 if i else 2],p[i],p[3]][::s],m)
def one(k): return {k:1}
rest={}
def bone_at(k,p,parent='Root',length=6):
    rest[k]=(V(p),parent,length)
    return one(k)
bone_at('Root',(0,0,-10.5/cos(rad(30))),None)
coil=bone_at('Coil_Base',(0,0,6))
trunk=bone_at('Trunk',(0,-12,15),'Coil_Base',12)
# Spiral, with alternating overlapping rows of pointed dorsal shields.
path=[]; weights=[]; widths=[]
for i in range(8):
    a=i*pi/4
    bone_at(f'Ripple.{i}',(19*cos(a),19*sin(a),8),'Coil_Base',4)
for j in range(107):
    t=j/106
    a=.45+t*3.35*pi
    radius=23-10*t**2
    p=V((radius*cos(a),radius*sin(a),6+10*t**1.7))
    path.append(p)
    sector=a*4/pi
    index=int(sector)
    mix=sector-index
    w={f'Ripple.{index%8}':1-mix,f'Ripple.{(index+1)%8}':mix}
    weights.append(w)
    width=6+1.6*t
    widths.append(width)
    if j%3==0:
        ball(p+V((0,0,width*.86)),(3.7,4,1.9),w,bronze,22,a*180/pi)
        for side in [-1,1]:
            ball(p+V((side*width*.76*cos(a),side*width*.76*sin(a),width*.54)),(1.6,3.6,2.5),w,fire if j%2 else hide,18,a*180/pi)
tube(path,widths,weights,hide,14,(0,0,1),lambda i,j: belly if i in [6,7,8,9] else hide)
ball((0,0,9),(17,17,7),coil,hide)
tail=[path[0],V((29,5,8)),V((36,-5,14)),V((40,-10,22)),V((39,-9,29)),V((37,-4,36))]
tw=[coil]
for i in range(3): tw.append(bone_at('Tail.0'+str(i+1),tail[i+1],list(tw[-1])[0]))
tw.extend([tw[-1]]*2)
tube(tail,[6,5,4,3,2,.1],tw,hide)
for s in [-1,1]:
    for i in [3,4]:
        tip=tail[i]+V((s*7,-s*3,6))
        wing(tail[i-1],tip,tail[i+1],tw[i],fin)
        spike([tail[i-1],tip],[1.5,.05],tw[i],bone)

sockets={}
heads=['Fire','Ice']
for h,label in enumerate(heads):
    s=2*h-1
    color=[fire,ice][h]
    names=['Neck_'+label+'.0'+str(i) for i in (1,2,3)]+['Head_'+label]
    centers=[(0,-10,11),(s*3,-15,21),(s*11,-9,30+2*h),(s*16,2,37+5*h),(s*16,-6,45+8*h)]
    ws=[trunk]
    for k,p in zip(names,centers[1:]):
        ws.append(bone_at(k,p,next(iter(ws[-1])),9))
    # Sample a Catmull-Rom spine. Carry the same weights onto the ventral plates.
    pts=[]; radii=[]; skin=[]
    controls=list(map(V,centers))
    for j in range(25):
        i=min(3,j//6)
        t=j/6-i
        a,d,e,f=[controls[max(0,min(4,l))] for l in (i-1,i,i+1,i+2)]
        p=d+.5*t*(e-a+t*(2*a-5*d+4*e-f+t*(3*(d-e)+f-a)))
        w={next(iter(ws[i])):1-t,next(iter(ws[i+1])):t}
        pts.append(p); skin.append(w); radii.append(8.6-j*.12)
    tube(pts,radii,skin,color,14,pattern=lambda i,j: hide if i in [2,3,5,6] else color)
    for j in range(1,24,2):
        p,w,u=pts[j],skin[j],radii[j]
        front=V((1,0,0)).cross((pts[j+1]-pts[j-1]).normalized())
        from math import atan2, degrees
        angle=degrees(atan2(-front.z,-front.y))
        ball(p+front*(u*.8),(u*.78,2.65,3.35),w,belly,angle-19)
        ball(p-front*(u*.9),(u*.68,2,3.6),w,bronze,angle-18)
        spike([p-front*u,p-front*(u+2)+V((0,0,3))],[2,.05],w,bronze)
    C=controls[-1]
    head=ws[-1]
    jaw=bone_at('Jaw_'+label,C+V((0,-2,-2)),names[-1])
    def oval(x,y,z,rx,ry,rz,mat,w=head,tilt=0,spin=0):
        ball(C+V((x,y,z)),(rx,ry,rz),w,mat,tilt,spin)
    oval(0,0,1,8,8,7,color)
    oval(0,-7,1,6.4,8,4,color)
    oval(0,-12,1,5.4,4,3.1,color)
    oval(0,-8,-1.8,5.7,7.4,1.3,lip)
    oval(0,-7,-4.6,5.1,7,1.9,color,jaw)
    oval(0,-8,-3.5,4.6,6,1,lip,jaw)
    oval(0,-6,-3,4.2,3.5,2.4,glow[h])
    charge=bone_at('Charge_'+label,C+V((0,-6,-3)),names[-1],2)
    oval(0,-8,-4,4.4,4,3,eyes[h],charge)
    oval(0,-9,-4,3,3.8,2.5,glint[h],charge)
    gaze=bone_at('Eyes_'+label,C+V((0,-4,2)),names[-1],2)
    for side in (-1,1):
        def q(x,y,z): return C+V((x*side,y,z))
        frill=bone_at('Fan_'+label+str(side),q(5,2,0),names[-1],4)
        tips=[q(6,5,7),q(12,8,8),q(13,7,2),q(12,6,-4),q(8,5,-8)]
        for a,d in zip(tips,tips[1:]):
            wing(q(5,-2,0),a,d,frill,fin)
            spike([q(5,-2,0),d],[1.25,.05],frill,bone)
        spike([q(4,1,5),q(6,5,8),q(8,8,10),q(8,10,13)],[3.3,2.5,1.4,.04],head,bone)
        spike([q(5,-5,4),q(9,3,7),q(10,6,8)],[2,1.4,.05],head,color)
        oval(5.8*side,-5.8,2.9,2.7,3.75,2.9,ink,tilt=23,spin=side*32)
        oval(6.55*side,-6.65,3,2,2.9,1.95,eyes[h],gaze,tilt=23,spin=side*32)
        oval(7.4*side,-7.7,3.6,1.1,1.3,1.2,glint[h],gaze)
        oval(3*side,-14.9,2.2,1,1,.8,ink)
        spike([q(4,-12,-1.3),q(4,-12,-4),q(3.5,-11,-6.7)],[1.35,.92,.03],head,bone)
        spike([q(4,-8,-1.7),q(4,-8,-4.8)],[.97,.02],head,bone)
    spike([q(0,-8,4),q(0,-1,8),q(0,4,11)],[1,2.4,.05],head,bronze)
    sockets[label]=C+V((0,-13,-6))

arm=b.data.armatures.new('Basilisk')
rig=obj('Basilisk',arm)
b.context.view_layer.objects.active=rig
rig.select_set(True)
b.ops.object.mode_set(mode='EDIT')
for k,(p,parent,length) in rest.items():
    eb=arm.edit_bones.new(k)
    eb.head=p
    eb.tail=p+V((0,0,length))
    if parent: eb.parent=arm.edit_bones[parent]
b.ops.object.mode_set(mode='OBJECT')
arm.display_type='STICK'
mesh=b.data.meshes.new('Scales and regalia')
mesh.from_pydata(verts,[],faces)
for mat in materials: mesh.materials.append(mat)
mesh.polygons.foreach_set('material_index',ids)
mesh.update()
body=obj('Twin Serpent',mesh)
for k,values in groups.items():
    group=body.vertex_groups.new(name=k)
    for i,v in values:
        if v>0: group.add([i],v,'REPLACE')
body.modifiers.new('Spine','ARMATURE').object=rig
for label,p in sockets.items():
    o=obj('Socket_Mouth_'+label,None)
    o.empty_display_size=.65
    o.parent=rig
    o.parent_type='BONE'
    o.parent_bone='Head_'+label
    o.location=arm.bones[o.parent_bone].matrix_local.inverted()@p-V((0,9,0))

rig.animation_data_create()
def animate(action,i,count):
    phase=2*pi*i/count
    walk=action=='walk'
    loop=walk or action=='idle'
    sway=sin(phase) if loop else 0
    breath=sin(phase*2) if walk else (sin(phase+.65)-sin(.65) if loop else 0)
    def cue(name,values): return values[i] if action==name else 0
    wind=cue('attack',[0,.5,1,.34,0,0,0,0,0])
    strike=cue('attack',[0,0,0,.4,1,.86,.48,.18,0])
    rise=cue('cast',[0,.18,.5,.82,1,.82,.53,.23,0])
    blast=cue('cast',[0,0,0,0,0,.15,.45,.77,1])
    fall=cue('death',[0,0,.13,.41,.72,.95,1])
    shock=cue('death',[.35,-1,.85,-.56,.36,-.12,0])
    def pose(k,delta=(0,0,0),x=0,y=0,z=0,scale=(1,1,1)):
        pb=rig.pose.bones[k]
        pb.location=arm.bones[k].matrix_local.to_3x3().inverted()@V(delta)
        # Edit bones point along world Z, local Y.
        pb.rotation_mode='XYZ'
        pb.rotation_euler=(rad(x),rad(z),rad(-y))
        pb.scale=scale
        for prop in ['location','rotation_euler','scale']:
            pb.keyframe_insert(data_path=prop,frame=i+1)
    pose('Root')
    wide=1+.024*breath+.06*fall
    pose('Coil_Base',(2*sway*walk,0,.4*breath-2*fall),z=6*sway*walk,
         scale=(wide,1-.03*breath,1+.045*breath-.32*fall+.07*rise))
    for j in range(8):
        ripple=sin(phase-j*pi/4)*walk
        pose(f'Ripple.{j}',(2.6*ripple,1.3*cos(phase-j*pi/4)*walk,.7*ripple))
    pose('Trunk',(0,0,1.5*rise))
    for j in range(3):
        curl=sin(phase-(j+1)*pi/4) if walk else sway
        pose('Tail.0'+str(j+1),x=curl*(8 if walk else 4)+6*wind+9*fall,y=shock*3-4*fall,z=curl*5)
    for h,label in enumerate(heads):
        s=h*2-1
        for j in range(3):
            a=j+1
            dx=s*(sway*.95+wind*(-1)+strike*1.05+fall*1.3)+shock*2-1.6*sway*walk
            dy=(wind*3.6-strike*6-blast*6.7-walk*2.8-fall*3.9+shock*3)
            dy+=(-1.4,3.6,-2.2)[j]*(1-rise-strike-blast-fall)
            dz_extra=(1-h)*rise*1.45+1.55*rise+2.4*strike+1.3*blast
            dy+=(2,-6,4)[j]*rise
            dz=(rise*(2.5-1.35*h)-strike*6-blast*3.6-walk*2+wind*.6+shock*1.3)
            pose('Neck_'+label+'.0'+str(a),(dx,dy,dz+dz_extra-fall*(10.15+2.4*h)))
        pitch=wind*(-24)+strike*9-rise*32-blast*24+shock*24+fall*6
        pose('Eyes_'+label,scale=((.01 if fall>.7 else 1+.095*rise),)*3)
        pose('Head_'+label,(0,0,0),x=pitch,z=s*(strike*7+shock*8+fall*9))
        gape=cue('attack',[0,18,40,39,6,1,4,1,0])+rise*25+blast*36+abs(shock)*23
        pose('Jaw_'+label,x=10+gape+breath*3+10*blast)
        power=.08+rise+blast
        pose('Charge_'+label,scale=(power,)*3)
        for side in [-1,1]:
            pose('Fan_'+label+str(side),z=-side*rise*30,scale=(1+.32*rise,1,1+.3*rise))

for name,clip in meta['clips'].items():
    act=b.data.actions.new(name)
    act.use_fake_user=True
    rig.animation_data.action=act
    count=clip['framesPerDirection']
    for i in range(count): animate(name,i,count)
    if name=='cast':
        # Post-roll for animators. The exported clip stops on the open mouth.
        animate('settle',count,count)
def select(name,i):
    rig.animation_data.action=b.data.actions[name]
    sc.frame_end=meta['clips'][name]['framesPerDirection']
    sc.frame_set(i+1)
select('idle',0)
b.context.preferences.filepaths.save_version=0
b.ops.wm.save_as_mainfile(filepath=str(base/'two-headed-serpent-rig.blend'))
(raw/'poses.json').unlink(missing_ok=True)
for row,(direction,angle) in enumerate(zip(meta['rowOrder'],[-45,45,135,-135])):
    view(angle)
    b.context.view_layer.update()
    anchor=world_to_camera_view(sc,cam,arm.bones['Root'].head_local)
    assert (round(96*anchor.x),round(96*(1-anchor.y)))==(48,90)
    for name in ['idle','attack','cast','death','walk']:
        for i in range(meta['clips'][name]['framesPerDirection']):
            # One simulation pose per sheet cell.
            select(name,i)
            if name=='cast' and i==8:
                for label in heads:
                    socket=b.data.objects['Socket_Mouth_'+label]
                    x,y,_=world_to_camera_view(sc,cam,socket.matrix_world.translation)
                    meta['castRelease']['mouths'][direction][label.lower()]=dict(x=round(96*x),y=round(96*(1-y)))
            r.filepath=str(raw/f'{name}-{row}-{i}.png')
            b.ops.render.render(write_still=True)
(raw/'poses.json').write_text(json.dumps(meta,indent=2))

