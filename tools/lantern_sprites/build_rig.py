"""Shared Blender 4.5 character builder. All distances are world pixels."""
import bpy, sys, json, subprocess, tempfile
from pathlib import Path
from dataclasses import dataclass
from math import sin, cos, pi, radians, atan2, degrees, sqrt
from mathutils import Vector as V, Matrix as M
from bpy_extras.object_utils import world_to_camera_view


directions=('se','sw','nw','ne')
body='Character_Body'

T = M.Translation
def rot(axis, angle):
    return M.Rotation(radians(angle),4,axis)

def obj(name, data, group):
    o = bpy.data.objects.new(name,data)
    bpy.data.collections[group].objects.link(o)
    return o

def color(hexcode):
    def linear(c):
        return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
    return tuple(linear(i/255) for i in bytes.fromhex(hexcode))+(1,)

def toon(name, steps):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    n = mat.node_tree.nodes
    n.clear()
    nodes = []
    for i,typ in enumerate(['BsdfDiffuse','ShaderToRGB','ValToRGB','Emission','OutputMaterial']):
        node = n.new('ShaderNode'+typ)
        node.location = (i*265,0)
        if nodes:
            mat.node_tree.links.new(nodes[-1].outputs[0],node.inputs[0])
        nodes.append(node)
    nodes[0].inputs[0].default_value = (1,1,1,1)
    ramp = nodes[2].color_ramp
    ramp.interpolation = 'CONSTANT'
    ramp.elements[1].position = .76
    ramp.elements.new(.32)
    for element,hexcode in zip(ramp.elements,steps.split()):
        element.color = color(hexcode)
    mat.diffuse_color = ramp.elements[1].color

def attach(o,bone,local):
    # Bone parenting uses the tail. Model coordinates start at the head.
    o.parent = rig
    o.parent_type = 'BONE'
    o.parent_bone = bone
    o.matrix_basis = T((0,-rig.data.bones[bone].length,0)) @ local
    return o

def mesh(name,vertices,faces,mat,bone,local=M.Identity(4),group=body):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices,[],faces)
    data.materials.append(bpy.data.materials[mat])
    return attach(obj(name,data,group),bone,local)

def oval(name,bone,mat,p,r,tilt=0,group=body):
    # Rounded rings with a mildly flattened profile.
    v,f=[],[]
    for j in range(13):
        a=pi*(j/12-.5)
        h=cos(a)**.82
        for i in range(24):
            t=i*pi/12
            v.append((r[0]*cos(t)*h,r[1]*sin(t)*h,r[2]*sin(a)))
            k=j*24+i
            l=j*24+(i+1)%24
            if j: f.append((k-24,l-24,l,k))
    o=mesh(name,v,f,mat,bone,T(p)@rot('Y',tilt),group)
    for poly in o.data.polygons: poly.use_smooth=True
    return o

def bone_frame(a,b):
    return T(a) @ (V(b)-V(a)).to_track_quat('Y','Z').to_matrix().to_4x4()

def joint(a,b,pole,length):
    d=b-a
    n=d.normalized()
    bend=(V(pole)-n*n.dot(V(pole))).normalized()
    return (a+b)*.5+bend*sqrt(max(0,length**2-d.length_squared/4))

def skeleton():
    # Torso frames use XYZ world axes. Limb segments extend down local Y.
    bones={}
    def add(name,parent,pos,length):
        bones[name]=(parent,V(pos),length)
    add('Root',None,(0,0,0),3)
    add('Pelvis','Root',(0,0,11),3)
    add('Spine','Pelvis',(0,0,14),3)
    add('Chest','Spine',(0,0,17),4)
    add('Head','Chest',(0,0,28),7)
    for side,s in [('L',1),('R',-1)]:
        for names,parent,start,lengths in [
            (['Shoulder','UpperArm','Forearm','Hand'],'Chest',(4*s,0,19),[2,6,6,2]),
            (['Thigh','Shin','Foot'],'Pelvis',(3*s,0,11),[6,6,3])]:
            p=V(start)
            for part,length in zip(names,lengths):
                name=part+'_'+side
                add(name,parent,p,length)
                parent=name
                p=p+V((0,length,0))
    for chain in chains:
        add(chain+'.01',anchor,(0,4,18),length)
        add(chain+'.02',chain+'.01',(0,4+length,18),length)
    if who=='wizard': add('HatTip','Head',(0,0,35),6)
    if book: add(book,'Root',(7,-7,17),4)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(parent,p,length) in bones.items():
        b=rig.data.edit_bones.new(name)
        b.head=p
        b.tail=p+V((0,length,0))
        if parent: b.parent=rig.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')


def loft(name,bone,sections,mat,group=body):
    # Elliptical rings along bone Y. Sections are (distance, width, thickness, rise).
    verts,faces=[],[]
    for y,w,h,z in sections:
        for k in range(16):
            a=k*pi/8
            verts.append((w*cos(a),y,z+h*sin(a)))
            i=len(verts)-1
            j=i+1 if k<15 else i-15
            if i>=16: faces.append((i-16,i,j,j-16))
    faces.extend([tuple(range(16)),tuple(reversed(range(len(verts)-16,len(verts))))])
    return mesh(name,verts,faces,mat,bone,group=group)


def point(name,bone,mat,a,b,r,group=body):
    o=loft(name,bone,[(0,r,r,0),((V(b)-V(a)).length,.06,.06,0)],mat,group)
    attach(o,bone,bone_frame(a,b))


def rod(label,bone,mat,a,b,r,group=body):
    h=(V(b)-V(a)).length
    o=loft(label,bone,[(-.15,r,r,0),(h+.15,r,r,0)],mat,group)
    attach(o,bone,bone_frame(a,b))

class HeadArt:
    """All dimensions in head-local pixels. Negative Y faces the viewer."""
    def oval(self,name,mat,center,radii,tilt=0):
        return oval(name,'Head',mat,center,radii,tilt)

    def spike(self,name,mat,start,end,r):
        point(name,'Head',mat,start,end,r)

    def line(self,name,mat,r,*path):
        for a,b in zip(path,path[1:]):
            rod(name,'Head',mat,a,b,r)

    def form(self,name,mat,*rings,tilt=0,sides=10):
        # Stack polygon sections (x, y, z, x radius, y radius) from bottom to top.
        verts,faces=[],[]
        for x,y,z,w,d in rings:
            start=len(verts)
            for i in range(sides):
                a=2*pi*i/sides
                verts.append((x+w*cos(a),y+d*sin(a),z))
                if start:
                    k=start+i
                    j=start+(i+1)%sides
                    faces.append((k-sides,j-sides,j,k))
        faces.extend([tuple(reversed(range(sides))),tuple(range(start,start+sides))])
        return mesh(name,verts,faces,mat,'Head',rot('Y',tilt))


def caster_head(design):
    art=HeadArt()
    void=who=='necromancer'
    if void: toon('Void','03030a 080612 100d1b')
    art.oval('Face','Void' if void else 'skin',(0,-.88,-.704),
             tuple(.88*r for r in (7.35,7,6.8)))
    for s in (-1,1):
        art.oval('Eye','jade' if void else 'cream',(s*2.6,-7.24,-1.48) if void else (s*2.59,-6.52,-1.18),
                 (1.65,.81,1.19 if void else 1.42),-s*15)
        if not void:
            art.oval('Iris','ink',(s*2.25,-7.04,-1.16),(.82,.53,1.21))
            art.oval('Brow','ink',(s*2.67,-6.64,.15),(2.03,.56,.5),-s*18)
    design(art)


def costume():
    for name,ramp in {
        'ink':'100e1a 211a2b 3b3047','iron':'222133 424055 635f76',
        'steel':'56596f 999fb6 ccd8ec','silver':'8a91a4 d3ddeb ffffff',
        'cream':'ab886e e6d6ad fff4dc','skin':'ac6141 e79b6e ffd3ab',
        'brown':'42222a 794632 b47648','dark':'291820 493032 704a39',
        'gold':'975325 e7aa42 ffe58b','bronze':'733429 b56431 e99d56',
        'red':'671627 be2539 ff6052','wine':'3c1027 78233c b84159',
        'blue':'1d2252 353f8b 5b7bd6','navy':'13172e 282d50 444b79',
        'ice':'3478ba 66c5f8 e3ffff','cyan':'39b9dd 8cffff ffffff',
        'purple':'321843 5b3478 9962ac','violet':'7c39c2 d078ff f6deff',
        'teal':'143042 23596b 408f93','jade':'128664 39ecaf c3ffea',
        'green':'1b3328 385e34 659246','lime':'5c8b2b 9fe246 eaff92',
        'amber':'e85c1c ffaa29 fff096','pink':'ae2856 f77093 ffd7dd'
    }.items(): toon(name,ramp)
    h='Head'
    c,t,hair=palette
    ghost=who in ('reaper','necromancer')
    hood=ghost or who in ('ninja','priest','druid')
    helm=who=='crusader'
    face='ink' if ghost else 'skin'
    if head_design:
        caster_head(head_design)
    else:
        oval('Face',h,face,(0,-1,-.8),(7.35,7,6.8))
        oval('Crown',h,c if hood or helm else hair,(0,1.5,1.7),(9.15,8.72,8.94))
        if helm:
            oval('Visor',h,'iron',(0,-5,2),(8.88,4.25,4))
            oval('Bevor',h,'steel',(0,-5,-3.24),(7.57,3.28,3.72))
            oval('Ridge',h,t,(0,-1.5,6.44),(1.4,8.55,4.66))
            point('Nasal',h,t,(0,-8.84,4),(0,-9.38,-2),1.7)
            for x in (-4,-2,2,4): oval('Vent',h,'iron',(x,-8+.065*x*x,-3.6),(.48,.59,1.58))
        elif who=='wizard':
            oval('Brim',h,c,(0,0,2.9),(11.2,10.35,1.32),-6)
            oval('Hatband',h,t,(0,0,4.45),(8.88,8.38,1.21))
            oval('Felt',h,c,(0,0,5.96),(8.6,8.2,4.51))
            loft('Bent point','HatTip',[(-1,6,4,0),(4,4,3.2,1),(10,.19,.22,-1)],c)
            oval('Star',h,'cyan',(-4,-7.4,5),(1.29,1,1.67))
        elif hood:
            oval('Hood',h,c,(0,-3,4.59),(8.92,6.35,4.85))
            point('Peak',h,c,(0,4,5),(0,11,7),3.86)
            if who=='ninja':
                oval('Mask',h,'ink',(0,-5.8,-3.15),(6.92,2.67,3.39))
                oval('Head wrap',h,'navy',(0,-4,2.4),(8.92,5.48,2.18))
            if who in ('druid','priest'):
                oval('Brooch',h,t,(0,-9,3),(1.28,.76,1.71))
        else:
            oval('Fringe',h,hair,(0,-3.73,4.24),(8.46,5.14,4.33))
            for x in (-5,0,5):
                point('Lock',h,hair,(x,-6,4.32),(x-2,-8.4+.24*abs(x),-.75),2.22)
            if who=='cryomancer':
                oval('Circlet',h,'steel',(0,-6.8,3),(7.54,2.14,.86))
                oval('Diamond',h,'cyan',(0,-8.8,2.86),(1.34,.8,1.93))
            if who=='fencer':
                point('Feather',h,'cream',(-6,-1,4),(-12,4,11),2.1)
                oval('Cockade',h,'red',(-7,-2,4),(2,2,2))
    oval('Doublet','Chest',c,(0,0,0),(6.03,4.28,5.8))
    oval('Belt','Spine','dark',(0,0,-1),(5.93,4.49,1.65))
    oval('Clasp','Spine',t,(0,-4.37,-1),(1.52,.65,1.26))
    oval('Breeches','Pelvis',c,(0,0,0),(5.8,4,3.4))
    if caster:
        oval('Robe','Pelvis',c,(0,0,-2.4),(6.22,4.71,5.7))
        oval('Edging','Pelvis',t,(0,-4.24,-2.7),(.79,.56,4.55))
    if helm:
        oval('Tabard','Pelvis','cream',(0,-4,-2.3),(3,.82,5.25))
        oval('Cross','Pelvis','gold',(0,-4.89,-2),(.67,.47,3.48))
        oval('Crossbar','Pelvis','gold',(0,-4.9,-1),(2.1,.48,.76))
    if who in ('fencer','priest'):
        for j in range(3): oval('Cravat','Chest','cream',(0,-4.22,3-j),(2.4-.52*j,1.26,1.1))
    collar={'cryomancer':'silver','ninja':'wine','reaper':'wine','necromancer':'purple'}.get(who,c)
    oval('Mantle','Chest',collar,(0,0,3.64),(7.32,5.67,2.58))
    for side,s in [('L',1),('R',-1)]:
        if not head_design:
            if not helm:
                oval('Side lock',h,c if hood else hair,(s*6.8,-3.63,-1.56),(2.16,2.95,5.68))
            eye='jade' if who=='necromancer' else 'red' if ghost else 'cream'
            oval('Eye',h,eye,(s*2.94,-7.41,-1.34),(1.81,.87,.85 if ghost or helm or who=='ninja' else 1.57),-s*15)
            if not ghost:
                oval('Iris',h,'ink',(s*2.54,-8,-1.31),(.9,.56,1.32))
            oval('Brow',h,'ink',(s*3.04,-7.54,.11),(2.3,.63,.56),-s*18)
            if who=='druid':
                for j in range(3):
                    oval('Leaf',h,'lime' if j==1 else 'green',(s*(5+j),-5+j,5+j),(1.51,1.2,3.9),s*45)
        if who=='ninja':
            oval('Knot',h,'navy',(0,6,7),(3.82,4.22,3.61))
            point('Ponytail',h,'ink',(0,7,6),(s*2,14,0),3.18)
            for x in (0,1.38): oval('Seal fingers','Hand_'+side,'dark',(x,0,2),(.68,.73,2.64))
        if who=='necromancer':
            for j in (-1,0,1): point('Claw','Hand_'+side,'cream',(j,0,1),(j*1.78,-2.53,3.6),.68)
        oval('Braid','Chest',t,(s*2.35,-4,1),(.71,.58,4),s*(7 if who=='priest' else 30))
        arm='UpperArm_'+side
        oval('Sleeve',arm,c,(0,3,0),(2.94,4.74,2.94))
        if helm:
            for j in range(3):
                r=4.59-j*.46
                oval('Pauldron',arm,t if j==1 else c,(0,j*1.48,0),(r,2.81,r))
        elif caster or ghost:
            for j in range(3):
                oval('Mantle fringe',arm,collar if j!=1 else t,(j-1,1+j*.7,0),(2.82,2.14,3.08))
        oval('Bracer','Forearm_'+side,c if caster or helm else 'dark',(0,2.5,0),(2.64,3.92,2.64))
        oval('Cuff','Forearm_'+side,t,(0,4.46,0),(2.96 if caster else 2.54,1,2.84))
        oval('Glove','Hand_'+side,'steel' if helm else 'skin' if caster and not ghost else 'iron',(0,0,0),(2.21,2.31,2.25))
        oval('Thigh','Thigh_'+side,'iron',(0,3,0),(3.11,4.6,3.11))
        oval('Boot','Shin_'+side,'steel' if helm else 'dark',(0,3,0),(2.6,4,2.59))
        oval('Boot top','Shin_'+side,t if helm else 'brown',(0,1.54,0),(2.88,1.27,2.88))
        oval('Toe','Foot_'+side,'iron' if helm else 'dark',(0,-.85,0),(2.74,3.66,2.14))
    for chain in chains:
        w=clothwidth
        for j in (1,2):
            bone=chain+'.0'+str(j)
            end=.22 if j==2 and (ghost or who in ('ninja','druid')) else 1
            loft('Panel',bone,[(-.5,w,1,0),(length*.6,w*1.1,1.14,.49),(length,w*end,.95,0)],cloth)
            if j==2 and end==1: loft('Hem',bone,[(length-1,w*1.06,1.13,.27),(length,w,1,0)],t)
    for name,bone,xyz in socketspec:
        attach(obj(name,None,'Rig'),bone,T(xyz))


def equipment():
    for i,wid in enumerate(weapons):
        bone=book or 'Hand_R'
        group=main(wid)
        wood,trim,gem=colors[i].split()
        def bead(mat,p,r,angle=0):
            oval('Setting',bone,mat,p,r,angle,group)
        def bar(mat,a,b,r):
            rod('Bar',bone,mat,a,b,r,group)
        def spike(mat,a,b,r):
            point('Facet',bone,mat,a,b,r,group)
        def profile(mat,path,w):
            # Extrusion in the plane of the weapon.
            n=len(path)
            v=[(x,y,z) for x in (-w,w) for y,z in path]
            f=[tuple(reversed(range(n))),tuple(range(n,n*2))]
            for k in range(n):
                j=(k+1)%n
                f.append((k,j,j+n,k+n))
            o=mesh('Forging',v,f,mat,bone,group=group)
            o.data.update()
            if sum(p.center.dot(p.normal)*p.area for p in o.data.polygons)<0: o.data.flip_normals()
        def box(mat,p,r,angle=0):
            v=[(x*r[0],y*r[1],z*r[2]) for z in (-1,1) for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]
            mesh('Plate',v,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat,bone,T(p)@rot('Y',angle),group)
        if book:
            for s in (-1,1):
                box(wood,(s*3.16,0,0),(3.4,4.59,.6),-s*17)
                box('cream' if i not in (4,5,8) else trim,(s*2.94,0,1.09),(3.03,4.11,.67),-s*17)
                for j in (-1,1):
                    box(trim,(s*5.96,j*3.83,1.19),(.78,.78,.72))
                for j in range(i%3+1):
                    box(gem,(s*3.14,j*1.3-1,1.89),(1.92,.37,.24),-s*17)
                if i in (3,7):
                    for k in (-1,0,1): bar('cream',(0,k*1.8,-1.51),(s*4,k*2,-.1),.52)
                if i in (5,6,8): spike(gem,(s*6,0,1),(s*8,0,3),.96)
            bar(trim,(0,-4.82,0),(0,4.82,0),1.15)
            bead(gem,(0,-4.74,.37),(1.55,1,1.56))
            continue
        if who=='ninja':
            n=(4,4,5,3,2,4)[i]
            bead(wood,(0,3,0),(1.08,2.45,2.45))
            for k in range(n):
                a=2*pi*k/n
                end=(0,3+5.38*cos(a),5.38*sin(a))
                spike(trim,(0,3+1.33*cos(a+.52),1.33*sin(a+.52)),end,1.54)
                bar(gem,(0,3+2*cos(a+.77),2*sin(a+.77)),end,.49)
            bead(gem,(0,3,0),(1.31,1,1))
            continue
        if who=='crusader':
            bar(wood,(0,-4,0),(0,13,0),1.22)
            for y in (-4,5,10): bead(trim,(0,y,0),(1.76,1,1.76))
            if i==5:
                box(wood,(0,14,0),(3.43,3.8,5.29))
                for s in (-1,1): box(trim,(0,14,s*3.6),(3.77,4.05,1))
            else:
                bead(wood,(0,14,0),(3.77,4.21,3.77))
                for k in range(6):
                    a=pi*k/3
                    if i in (2,3):
                        spike(trim,(2*cos(a),14,2*sin(a)),(5.6*cos(a),15,5.6*sin(a)),1.66)
                    else: bead(trim,(3*cos(a),14,3*sin(a)),(1.31,4.4,1.34))
            bead(gem,(0,17,0),(1.86,1.7,1.86))
            group=off(wid)
            bone='Hand_L'
            r=10.85 if i in (4,5) else 9.31
            for y,w,z,mat in [(-2.1,7.64,r,trim),(-2.92,6.65,r-1,wood)]:
                box(mat,(0,y,1),(w,.68,z-1))
                for s in (-1,1): box(mat,(s*w*.44,y,-z+.9),(w*.57,.66,2),s*-23)
            box(trim,(0,-3.9,0),(1.1,.58,r-.65))
            box(trim,(0,-3.9,2),(6.8,.58,1.08))
            if i in (1,3,5):
                for s in (-1,1): box(trim,(0,-4,2),(.65,.52,6),s*45)
            bead(gem,(0,-4.62,2),(2.63,1.17,2.64))
            continue
        if who=='reaper':
            scythe[0](i,(wood,trim,gem),bar,bead,profile,spike)
            continue
        if who=='fencer':
            bar(wood,(0,-5,0),(0,4,0),1.06)
            bead(trim,(0,3,0),(3.48,1.54+i*.17,3.46))
            bead(gem,(0,-5,0),(1.5,1.62,1.5))
            bar(trim,(0,3,-4),(0,3,4),.71)
            if i!=1:
                bar(trim,(0,3,-4),(0,-3,-3),.67)
                bar(trim,(0,-3,-3),(0,-4,0),.67)
            bar(gem,(0,4,0),(0,29,0),.78 if i!=4 else 1.19)
            spike(gem,(0,27,0),(0,33,0),1.09)
            if i==1: bead(wood,(0,33,0),(.86,.86,.86))
            if i in (5,6): spike(trim,(0,4,0),(0,17,0),1.84)
            continue
        # Staves share the spell origin at the center of the crown.
        reach=tip
        base=-12 if who in ('druid','cryomancer') else -6
        bar(wood,(0,base,0),(0,reach,0),1.12)
        for y in (base,4,reach-3.5): bead(trim,(0,y,0),(1.45,1.15,1.45))
        bead(gem,(0,reach,0),(2.47,3.1,2.47))
        if who=='druid' or (who=='priest' and i in (2,3)):
            for k in range(3+i%4):
                a=2*pi*k/(3+i%4)
                x,z=cos(a),sin(a)
                bar(trim,(0,reach-5,0),(3*x,reach,3*z),.8)
                spike(trim if i not in (5,8) else 'pink',(2*x,reach,2*z),(5*x,reach+2,5*z),1.62)
                if i in (3,7): bar('green',(4*x,reach,4*z),(4*x,reach-5,4*z),.55)
            if i in (1,2,6,7,8): bar(trim,(1,1,1),(-1,reach-3,-1),1.32)
        elif who=='cryomancer' or (who=='wizard' and i in (0,1,3,4)):
            spike(gem,(0,reach,0),(0,reach+4.22,0),2.35)
            for s in (-1,1):
                if i!=1: spike(trim,(0,reach-4,0),(s*(2.6+i*.23),reach+1+i%3,0),1.6)
                if i in (3,6,7,8): spike(gem,(s*3,reach,0),(s*4,reach-6,0),1.33)
                if i==8: bead('violet',(s*3,reach,0),(1.61,1.93,1.53))
        else:
            for s in (-1,1):
                bar(trim,(0,reach-4,0),(s*3.6,reach,0),.95)
                bar(trim,(s*3.6,reach,0),(s*2,reach+2.5,0),.8)
                if i==5: spike('cream',(s*2,reach,0),(s*6,reach+3,0),1.56)
            if who=='priest':
                bar(trim,(0,reach-4,0),(0,reach+4,0),.85)
                bar(trim,(-4,reach,0),(4,reach,0),.85)


@dataclass
class Pose:
    # Targets use (lateral, forward, height). Elevation 90 is upright.
    r:tuple
    l:tuple
    yaw:float=0
    elev:float=0
    hip:float=12
    pitch:float=7
    twist:float=0
    flare:float=-42
    turn:float=0
    stride:float=2
    hover:float=0
    lean:float=0
    shift:float=0
    floatbook:float=0

def pose(action,i):
    n=clips[action]['framesPerDirection']
    p=Pose(*stance)
    if who in ('wizard','priest','druid'):
        p.r=(-13,1,p.r[2])
        p.yaw,p.elev=(-95,69) if who=='wizard' else (-95,84)
    if who=='ninja':
        p.r,p.yaw=(-13,1,15),-61
    if action=='idle':
        t=i*pi/3
        b=sin(t)
        p.hip+=b*.87
        p.pitch-=b*2
        p.flare+=8*b
        p.elev+=b*(1 if who=='druid' else 3)
        p.r=(*p.r[:2],p.r[2]+b*(.18 if who=='druid' else .94))
        p.l=(*p.l[:2],p.l[2]+b*.8)
        return p
    if action=='walk':
        t=i*pi/4
        b=(0,-1,0,1.1)[i%4]
        lag=(1.1,0,-1,0)[i%4]
        p.hip+=b*(.32 if who in ('reaper','priest','cryomancer') else 1)
        p.flare=-23+lag*8
        p.twist+=cos(t)*7
        p.pitch+=5
        p.r=(p.r[0],p.r[1]+2*cos(t),p.r[2]+lag)
        p.l=(p.l[0],p.l[1]-1.3*cos(t),p.l[2]+b)
        p.elev+=lag*4
        if who=='crusader': p.l=(6,10,17+b*.64)
        if who=='ninja':
            p.yaw=-83
            p.pitch,p.flare,p.r,p.l=34,3+lag*6,(-12,-2,13+b),(8,-4,14+b)
        if who=='fencer': p.elev=-14+3*lag
        if who=='druid': p.r=(-13,1+3*cos(t),13+3*max(0,-sin(t)))
        if who=='necromancer':
            p.hover=3+2.4*sin(t)
            p.pitch,p.flare=22,-12+lag*6
        return p
    if action=='death':
        t=i/(n-1)
        if i==0: return p
        if t<.36: return Pose((-9,2,18),(4,6,20),-39,36,12,-17,-9,-36)
        if t<.59: return Pose((-7,6,14),(6,6,15),25,32,9 if W==48 else 8,19,4,-20,lean=-9)
        f=(t-.59)/.41
        p=Pose((-8,6,11),(6,-5,11),75,1,11 if W==48 else 9,4,0,-8,lean=-37-36*f,shift=3+4*f)
        if who=='reaper': p.r,p.yaw=(-8,7,9),90
        if who=='fencer': p.r,p.yaw=(-8,7,7),91
        if who=='crusader': p.r,p.yaw=(-8,7,10),81
        if who in ('wizard','priest','ninja'): p.r,p.yaw=(-7,5,11),99
        if who in ('druid','cryomancer'): p.r,p.yaw=(-6,6,9),91
        return p
    if action=='cast-hold':
        t=i*pi/2
        return Pose((-10,7,21+3*sin(t)),(10,7,21-3*sin(t)),0,0,12,4,0,-15+6*sin(t),floatbook=1)
    if action=='cast-windup' and i==n-1 or action=='cast-release' and i==0:
        return pose('cast-hold',0)
    if i in (0,n-1): return p
    t=i/(n-1)
    u=sin(pi*t)
    p.flare=-42+34*u
    p.hip-=u
    if who=='crusader':
        if action=='bastion-of-faith':
            return Pose((-10,0,14),(2,10,18-4.7*u),-35,59,12-4*u,17,0,-30,stride=4)
        if action=='enrage-call':
            if i in (1,5): return Pose((-7,12,18),(5,13,16),62,9,10,18,10,-13)
            return Pose((-12,1,24+2*u),(11,6,22+3*u),-47,68,13,-8,0,3)
        j=i-clips[action]['impactIndex']
        holy=action!='attack'
        if j<0:
            return Pose((-9,3,25 if holy else 22),(5,9,17),-15,([64,91,53] if holy else [69,116])[i-1],12,-7,-14,-24)
        if j<2: return Pose((-2,13-j,16-j),(9,6,16),12,-7-2*j,9,30,39,8-j*13,stride=5)
        return Pose((-11,7,15),(5,11,16),-10,13+9*j,11,14,15,-27)
    if who=='reaper': return p
    if who=='ninja':
        if action=='smoke-veil':
            if i<4: return Pose((-1,8,17-i),(1,9,17-i),-34,8,10-i,22,0,-28+i*7)
            return Pose((-9,2,17),(9,5,19),-20,0,12,12,0,6,hover=2 if i==4 else 0)
        p.r=[(-10,-4,19),(-12,1,22),(-2,15,19),(4,12,15),(-5,10,14),(-8,5,15)][i-1]
        p.l=(9,7 if i<3 else -2,16)
        p.twist=[-38,-20,47,56,26,8][i-1]
        p.pitch,p.yaw,p.flare=13+19*u,-90+29*i,-32+43*u
        return p
    if who=='fencer':
        if action=='cast':
            p.yaw,p.elev=[(-47,41),(39,67),(-29,-21),(36,27)][i-1]
            return p
        if action=='en-garde' or action=='riposte' and i==1:
            return Pose((-3,9,20),(9,-5,22),25,78 if i<=2 else 36,12,2,39,-38)
        hits=clips[action].get('impactIndices',[clips[action].get('impactIndex')])
        if i in hits:
            deep=action=='piercing-lunge' or i==10
            return Pose((-1,20 if deep else 17,16 if deep else 18),(7,-9,18),0,
                        [0,9,-7,4,-9,0][i//2] if len(hits)>1 else 0,
                        9 if deep else 10,34 if deep else 24,65,7,stride=10 if deep else 6)
        p.r=(-6,7 if i<=hits[-1] else 11,18+sin(i)*2)
        p.elev=17 if i<hits[0] else -9
        p.hip=10+cos(2*pi*t)
        return p
    if who=='wizard':
        return [Pose((-10,0,24),(7,8,19),-18,97,12,-7,0,-17),
                Pose((0,9.2,19),(9,0,16),5,2,10,21,35,4),
                Pose((0,10,17),(7,4,17),8,30,11,14,18,-27)][i-1]
    if who=='priest':
        return Pose((0,12,[16,23,20][i-1]),(0,12,19),0,[73,68,73][i-1],12,
                    [18,-5,4][i-1],0,-43+22*u)
    if who=='aegis-sage':
        if action=='cast-windup':
            p.floatbook=t
            p.r,p.l=(-8,7,14+9*t),(9,7,17+6*t)
        elif action=='cast-release':
            p.floatbook=min(1,2*(1-t))
            p.r,p.l=(-(5 if i==1 else 12),10,21),(5 if i==1 else 12,10,21)
            p.pitch,p.flare=18*u,12-7*i
        else:
            p.r=(-3,15,21) if i==2 else (-7,7+2*u,19+4*cos(pi*t))
            p.floatbook=.75*u
        return p
    if action in ('spectral-passage','frost-slide','petal-drift'):
        p.pitch=(46 if who=='necromancer' else 29 if who=='cryomancer' else 12)*u
        p.r,p.l=(-9,-4,15),(8,-4 if book else 9,16)
        p.flare,p.hover=8*u,(6 if who=='druid' else 3 if book else .5)*u
        p.turn=165*u if who=='druid' else 0
        p.yaw,p.elev=(71,9) if who=='druid' else (-140,15)
        p.lean=-14*u if who=='cryomancer' else 0
        return p
    if action in ('attack','nature-bolt','ice-shard','soul-bolt','frost-lance'):
        j=i-clips[action]['releaseIndex']
        sweep=who=='druid'
        if j==0: return Pose((-3,15,19),(8,5,17),7,3,10,23,38,5,stride=5)
        p.r=(-10,1,20) if j<0 else (-7,10,18)
        p.yaw=(-55 if sweep else -14) if j<0 else 29
        p.elev=(4 if action=='frost-lance' else 66) if j<0 else 17*j
        p.twist=-28 if j<0 else 18
        return p
    if who=='necromancer':
        if action in ('raise-skeleton','army-of-the-dead'):
            z=[10,16,26,29,22][i-1]
            p.r=(-8,6,z)
            if action=='army-of-the-dead': p.l=(8,6,z)
            p.flare=-36+52*u
        elif action=='undead-empowerment': p.l,p.r=(8,6,17+11*u),(-8,12,20)
        elif action=='corpse-explosion':
            p.r=(-3,8,23) if i<2 else (-8,11,10+2*i)
            p.pitch=27 if i==2 else 5
        elif action=='bone-prison': p.r=(-4-7*sin(2*pi*t),9,14+12*u)
        else: p.r=(-8+6*u,6+8*u,22-8*t)
        p.elev=75-134*t
        return p
    if action in ('frozen-ground','glacial-burst','absolute-zero','entangling-roots','garden-of-eden'):
        if action=='garden-of-eden' and i>2 or action=='absolute-zero' and i<=2:
            p.r,p.l,p.elev=(-12,4,26),(12,4,26),64
            p.hover=3*u
        elif i==1 and who=='cryomancer':
            p.r,p.l,p.elev=(0,10,24),(0,9,20),80
        elif i<5:
            p.r,p.l,p.elev=(0,13,12),(7,10,11) if who=='druid' else (0,13,16),82
            p.pitch,p.flare=23,9 if i==3 else -14
            if action=='garden-of-eden': p.l=(0,13,17)
        return p
    if who=='druid':
        if action in ('cast','barkskin'): p.r,p.l,p.yaw,p.elev=(-2,8,16),(0,10,20),73,41
        else: p.r,p.l,p.elev=(-8-4*u,5,17+10*u),(8+4*u,4,17+10*u),90-28*u
    elif action=='frozen-heart': p.r,p.l=(-5,9,18+6*u),(0,6,19)
    else:
        p.r=(-6+3*sin(2*pi*t),8,16+8*u)
        p.l=(7-6*u,9,21)
        p.elev,p.yaw=35+51*u,90*cos(pi*t)
    return p

def animate(action='idle',bind=False):
    looping=clips[action]['playback']=='loop'
    n=clips[action]['framesPerDirection']
    poses=[pose(action,i%n) for i in range(n+int(looping))]
    if bind: poses=[pose("idle",0)]
    else: rig.animation_data_create().action=None
    last={}
    for i,p in enumerate(poses):
        if who=='reaper':
            roll_angle,support=scythe[1](p,action,i%n,n)
        frame=i+1
        world={}
        def key(name,m):
            world[name]=m
            if bind: return
            b=rig.pose.bones[name]
            rest=b.bone.matrix_local
            if b.parent:
                m=b.parent.bone.matrix_local @ world[b.parent.name].inverted() @ m
            local=rest.inverted() @ m
            if name=="Root": local=T((0,0,p.hover)) @ rot("Z",p.turn) @ local
            q=local.to_quaternion()
            if name in last and q.dot(last[name])<0: q.negate()
            last[name]=q
            b.location=local.translation
            b.rotation_quaternion=q
            for prop in ('location','rotation_quaternion'):
                b.keyframe_insert(prop,frame=frame,group=name)

        key('Root',M.Identity(4))
        walk=action=='walk'
        shift=p.shift
        hip_turn = p.twist*.43 if who=='reaper' else (-p.twist*.35 if walk else 0)
        hip=T((shift,0,p.hip)) @ rot('Z',hip_turn)
        key('Pelvis',hip)
        spine=T((shift,0,p.hip)) @ rot('Y',p.lean) @ rot('X',p.pitch) @ T((0,0,3))
        key('Spine',spine)
        chest=spine @ T((0,0,3)) @ rot('Z',p.twist)
        key('Chest',chest)
        center=chest @ V((0,0,10))
        if shift: center.z+=2 if W>48 else 4
        head=T(center) @ rot('Y',max(-46,p.lean)) @ rot('Z',p.twist*(.055 if who=='reaper' else .31)) @ rot('X',p.pitch*.57-15)
        key('Head',head)
        lag=sin((i-1)*pi/2) if walk else sin(i*pi/3)
        if who=='wizard':
            key('HatTip',head @ T((0,1,7.6)) @ rot('Z',58) @ rot('X',32+10*lag))
        for k,chain in enumerate(chains):
            s=(0 if len(chains)==1 or k==2 else 2*k-1)
            seam=world[anchor] @ V((s*2.97+(4 if who=='fencer' else 0),4,2 if anchor!='Head' else -4))
            for j in (1,2):
                angle=p.flare+lag*(5 if j==1 else 10)+s*6
                if chain=='Scarf': angle=p.flare*.36+lag*11
                if chain=='Veil': angle-=7
                if shift: angle=-6
                yaw=-s*14-p.twist*.41+(-38 if action=='blood-harvest' and 0<i<n-1 else 0)
                m=T(seam) @ rot('Z',yaw) @ rot('X',angle)
                key(chain+'.0'+str(j),m)
                seam=m @ V((0,length,0))
        right=V((p.r[0],-p.r[1],p.r[2]))
        left=V((p.l[0],-p.l[1],p.l[2]))
        weapon=rot('Z',180+p.yaw) @ rot('X',p.elev)
        if who=='reaper':
            weapon=weapon @ rot('Y',roll_angle)
            if support:
                axis=weapon @ V((0,1,0))
                left=right+axis*support
                # Keep both hands on the shaft as the shoulders wind up.
                for _ in range(64):
                    if all((target-chest @ V((sign*6,0,2))).length<=11.99
                           for sign,target in [(-1,right),(1,left)]): break
                    for sign,target in [(-1,right),(1,left)]:
                        shoulder=chest @ V((sign*6,0,2))
                        delta=target-shoulder
                        if delta.length>11.9:
                            adjust=delta.normalized()*(11.9-delta.length)
                            right+=adjust
                            left+=adjust
                else:
                    raise ValueError(f'Unreachable grip: {action} {i}')
        for side,s in [('L',1),('R',-1)]:
            a=chest @ V((6*s,0,2))
            key('Shoulder_'+side,bone_frame(chest @ V((4*s,0,2)),a))
            target=left if s>0 else right
            end=a+(target-a).normalized()*min((target-a).length,12)
            elbow=joint(a,end,(s*.88,1,-.6 if not shift else .1),6)
            key('UpperArm_'+side,bone_frame(a,elbow))
            key('Forearm_'+side,bone_frame(elbow,end))
            key('Hand_'+side,T(end) @ (weapon if s<0 or (who=='reaper' and support) else rot('X',78 if shift else -6)))
            a=hip @ V((s*3,0,0))
            step=(i+(4 if s<0 else 0))%8
            run=walk and who!='necromancer'
            travel=5*cos(step*pi/4) if run else s*p.stride*(-1 if who=='fencer' else 1)
            rise=(0,0,0,.6,1.5,3.5,4,2)[step] if run else 0
            roll=(-8,0,0,4,12,26,14,-6)[step] if run else 0
            foot=V((s*(3.3 if run else 4.25),-travel,(5.42+.36*abs(travel) if W==48 else 3.46)+rise))
            if action=='frost-slide' and s<0 and 0<i<n-1: foot=V((-6,9,9))
            if shift: foot=V((s*4+shift*1.35,3 if s>0 else -4,6+shift*.52))
            if (foot-a).length>12: foot=a+(foot-a).normalized()*12
            knee=joint(a,foot,(s*.55,-1,0),6)
            key('Thigh_'+side,bone_frame(a,knee))
            key('Shin_'+side,bone_frame(knee,foot))
            key('Foot_'+side,T(foot) @ rot('Z',s*12) @ rot('X',roll))
        if book:
            f=p.floatbook
            pos=world['Hand_L'].translation+V((1,-2,2.6))
            if who=='aegis-sage':
                pos=V((3,-15,pos.z))
            pos=pos.lerp(V((0,-13,20+1.3*sin(i*pi/2) if action=='cast-hold' else 20)),f)
            if action=='spectral-passage' and 0<i<n-1: pos=V((15,-2,15))
            if shift: pos=V((0,-15,6))
            key(book,T(pos) @ rot('Z',14*(1-f)) @ rot('X',0 if shift else -23+13*f))
        if not bind and who=='ninja':
            rig['released']=int(action=='attack' and 3<=i<7)
            rig.keyframe_insert(data_path='["released"]',frame=frame,group='Throw')
    if bind:
        # Make the final guard the neutral pose for future actions.
        bpy.ops.object.mode_set(mode='EDIT')
        for name,m in world.items():
            b=rig.data.edit_bones[name]
            saved_length=b.length
            b.matrix=m
            b.length=saved_length
        bpy.ops.object.mode_set(mode='OBJECT')
        return
    clip=rig.animation_data.action
    clip.name=action
    clip.use_fake_user=True
    if looping:
        clip.use_cyclic=True
    curves = (clip.fcurves if hasattr(clip,'fcurves') else
              clip.layers[0].strips[0].channelbag(rig.animation_data.action_slot).fcurves)
    for curve in curves:
        if looping:
            curve.modifiers.new('CYCLES')
        for k in curve.keyframe_points:
            k.interpolation='CONSTANT' if 'released' in curve.data_path else 'BEZIER'
            k.handle_left_type=k.handle_right_type='AUTO_CLAMPED'

def main(wid): return 'Weapon_'+wid+('_Main' if dual else '')
def off(wid): return 'Weapon_'+wid+'_Off'

def setup():
    global scene,rig
    assert bpy.app.background , 'Build in a new background session'
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    for name in ('Rig',body,'Iso_Cameras',*('Weapon_'+wid for wid in weapons)):
        scene.collection.children.link(bpy.data.collections.new(name))
    if dual:
        for wid in weapons:
            for slot in (main,off):
                bpy.data.collections['Weapon_'+wid].children.link(bpy.data.collections.new(slot(wid)))
    rig=obj(who,bpy.data.armatures.new(who),'Rig')
    rig.data.display_type='STICK'
    skeleton()
    animate(bind=True)
    costume()
    equipment()
    for wid in weapons:
        col=bpy.data.collections['Weapon_'+wid]
        col.hide_render=col.hide_viewport=wid!='default'
    for action in clips:
        animate(action)
    if who=='ninja':
        for wid in weapons:
            for part in bpy.data.collections[main(wid)].objects:
                driver=part.driver_add('hide_render').driver
                var=driver.variables.new()
                var.name='released'
                var.targets[0].id=rig
                var.targets[0].data_path='["released"]'
                driver.expression='released'
    rig.animation_data.action=bpy.data.actions['idle']
    for d,angle in zip(directions,(-45,45,135,-135)):
        cam=obj(d,bpy.data.cameras.new(d),'Iso_Cameras')
        cam.data.type='ORTHO'
        cam.data.ortho_scale=W
        cam.matrix_world=T((0,0,(Y-H/2)/cos(pi/6))) @ rot('Z',angle) @ rot('X',60) @ T((0,0,150))
    sun=obj('Key',bpy.data.lights.new('Key','SUN'),'Iso_Cameras')
    sun.data.energy=3.4
    sun.data.use_shadow=False
    sun.parent=bpy.data.objects['se']
    sun.rotation_euler=(radians(-42),radians(-35),0)
    scene.camera=sun.parent
    scene.frame_start,scene.frame_end=1,6
    scene.frame_set(1)
    r=scene.render
    r.engine='BLENDER_EEVEE' if bpy.app.version >= (5,0,0) else 'BLENDER_EEVEE_NEXT'
    r.resolution_x,r.resolution_y=W,H
    r.resolution_percentage=100
    r.fps=8
    r.film_transparent=True
    r.image_settings.file_format='PNG'
    r.image_settings.color_mode='RGBA'
    r.dither_intensity=0
    r.use_motion_blur=False
    r.filter_size=.01
    scene.eevee.taa_render_samples=1
    scene.view_settings.view_transform='Standard'
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.region_3d.view_perspective='CAMERA'
                view.region_3d.view_camera_zoom=35
                view.overlay.show_overlays=False
                view.shading.color_type='MATERIAL'
    bpy.context.preferences.filepaths.save_version=0
    if '--check' not in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/f'{who}-rig.blend'))

def project(cam,point):
    p=world_to_camera_view(scene,cam,point)
    return round(W*p.x,2),round(H*(1-p.y),2),p.z


def check():
    # Project the actual mesh vertices to flag poses with insufficient outline space.
    import numpy as np
    coords={}
    for o in scene.objects:
        if o.type!='MESH': continue
        v=np.ones((len(o.data.vertices),4))
        v[:,:3]=[tuple(pt.co) for pt in o.data.vertices]
        coords[o]=v
    for wid in weapons:
        bpy.data.collections['Weapon_'+wid].hide_render=bpy.data.collections['Weapon_'+wid].hide_viewport=False
    for name,clip in clips.items():
        rig.animation_data.action=bpy.data.actions[name]
        for i in range(clip['framesPerDirection']):
            scene.frame_set(i+1)
            worst={}
            for o,v in coords.items():
                if o.hide_render: continue
                points=v @ np.array(o.matrix_world).T
                spread=np.abs(points[:,:2]).sum(axis=1)*sqrt(.5)
                z=points[:,2]*cos(pi/6)
                for edge,space in [('x',X-spread.max()),('top',Y-(z+.5*spread).max()),('base',H-Y+(z-.5*spread).min())]:
                    if edge not in worst or space<worst[edge][0]: worst[edge]=(space,o.name)
            if min(v for v,o in worst.values())<1.52: print(name,i+1,' '.join(f'{k} {v:.2f} {o}' for k,(v,o) in worst.items() if v<1.52))





def sockets(cam,d,action,i):
    def at(name):
        return bpy.data.objects[name].matrix_world.translation
    def xy(p):
        x,y,_=project(cam,p)
        return dict(x=x,y=y)
    def behind(p):
        return project(cam,p)[2]>project(cam,rig.pose.bones['Chest'].head)[2]
    def angle(a,b,vertical=True):
        delta=V((b['x']-a['x'],b['y']-a['y']))
        return round(degrees(atan2(delta.x,-delta.y) if vertical else atan2(delta.y,delta.x)),2)
    palm=rig.pose.bones['Hand_R'].head
    grip=xy(palm)
    flip=d in ('se','ne')
    if book:
        pos=rig.pose.bones[book].head
        center=xy(pos)
        if who=='aegis-sage':
            origin=xy(at('Socket_SpellOrigin'))
            return dict(rightPalm=grip,spellOrigin=origin,channelSeal=origin,
                        grimoire=dict(center=center,state='open',aboveBody=not behind(pos)))
        return dict(**center,angleDegrees=angle(center,xy(rig.pose.bones[book].tail)),
                    rightPalm=grip,equipmentTip=xy(pos+V((0,0,3))),socketMode='held',spellOrigin=grip)
    end=xy(at(socketspec[-1][0])) if who!='ninja' else xy(rig.pose.bones['Hand_R'].tail)
    if dual:
        shield=at('Socket_Shield')
        return dict(mace=dict(**grip,angleDegrees=angle(grip,end),head=end,
                              layer='behind-body' if behind(palm) else 'front'),
                    shield=dict(**xy(shield),angleDegrees=angle(xy(shield),xy(shield+rig.pose.bones['Hand_L'].matrix.to_3x3() @ V((0,0,4)))),
                                layer='behind-body' if behind(shield) else 'front'))
    if who=='reaper':
        support=xy(at('Socket_Support'))
        return dict(leadGrip=support,lowerGrip=grip,angleDegrees=angle(grip,xy(rig.pose.bones['Hand_R'].tail)),flipX=flip,bladeTip=end)
    if who=='fencer':
        opts=dict(angleDegrees=angle(grip,end,False),flipY=not flip,behindBody=behind(palm))
        return dict(grip=dict(**grip,**opts),**opts,bladeTip=end,rightPalm=grip)
    base=dict(**grip,angleDegrees=angle(grip,end),flipX=flip,visible=True)
    if who=='ninja':
        if action=='attack' and 3<=i<7:
            base['visible']=False
            if i==3: base['projectileOrigin']=grip
        return base
    return dict(**base,behindBody=behind(palm),spellOrigin=end,rightPalm=grip,equipmentTip=end,socketMode='held')

def batch(group,count):
    # Bake rigid instances into one temporary mesh per collection. Keep the
    # original face materials and smoothing, then update only points per action.
    import numpy as np
    parts=[o for o in bpy.data.collections[group].objects if o.type=='MESH']
    verts,indices,starts,mats,smooth,materials=[],[],[],[],[],[]
    offset=0
    for o in parts:
        o.hide_render=True
        m=o.data
        v=np.ones((len(m.vertices),4))
        v[:,:3]=[tuple(p.co) for p in m.vertices]
        verts.append(v)
        materials.extend(list(m.materials))
        for p in m.polygons:
            starts.append(len(indices))
            indices.extend(offset+k for k in p.vertices)
            mats.append(len(materials)-len(m.materials)+p.material_index)
            smooth.append(p.use_smooth)
        offset+=len(v)
    data=bpy.data.meshes.new('Batch '+group)
    obj('Atlas '+group,data,group)
    for mat in materials: data.materials.append(mat)
    data.vertices.add(offset*count)
    data.loops.add(len(indices)*count)
    data.polygons.add(len(starts)*count)
    def repeat(values,stride):
        return (np.asarray(values)[None,:]+stride*np.arange(count)[:,None]).astype('int32').ravel()
    data.loops.foreach_set('vertex_index',repeat(indices,offset))
    data.polygons.foreach_set('loop_start',repeat(starts,len(indices)))
    data.polygons.foreach_set('material_index',repeat(mats,0))
    data.polygons.foreach_set('use_smooth',np.tile(smooth,count))
    points=np.empty((count,offset,3),dtype='float32')
    def update(views):
        points.fill(10000)
        for cell,(view,pose) in enumerate(views):
            start=0
            for o,v in zip(parts,verts):
                points[cell,start:start+len(v)]=v @ (view @ pose[o])[:3,:].T
                start+=len(v)
        data.vertices.foreach_set('co',points.ravel())
        data.update(calc_edges=True)
    return parts,update


def export(tmp):
    import numpy as np
    cols=bpy.data.collections
    groups=[body]+[main(w) for w in weapons]+([off(w) for w in weapons] if dual else [])
    for w in weapons:
        cols['Weapon_'+w].hide_viewport=cols['Weapon_'+w].hide_render=False
    for g in groups: cols[g].hide_viewport=cols[g].hide_render=False
    batches=[batch(g,4*max(c['framesPerDirection'] for c in clips.values())) for g in groups]
    stage=obj('Atlas',bpy.data.cameras.new('Atlas'),'Iso_Cameras')
    stage.data.type='ORTHO'
    stage.location=(0,0,150)
    bpy.data.objects['Key'].parent=stage
    scene.camera=stage
    if who=='ninja':
        for group in groups[1:]:
            for part in cols[group].objects:
                part.driver_remove('hide_render')
                part.hide_render=True
    for name,clip in clips.items():
        dest=tmp/name
        dest.mkdir(exist_ok=True)
        rig.animation_data.action=bpy.data.actions[name]
        n=clip['framesPerDirection']
        scene.render.resolution_x,scene.render.resolution_y=W,H
        rows={d:[] for d in directions}
        views=[]
        for i in range(n):
            scene.frame_set(i+1)
            pose={o:np.array(o.matrix_world) for parts,_ in batches for o in parts}
            if who=='ninja' and rig['released']:
                for parts,_ in batches[1:]:
                    for o in parts: pose[o][:3,3]=10000
            for row,d in enumerate(directions):
                cam=bpy.data.objects[d]
                assert project(cam,V((0,0,0)))[:2]==(X,Y)
                rows[d].append(sockets(cam,d,name,i))
                view=T(((i-(n-1)/2)*W,(1.5-row)*H,150)) @ cam.matrix_world.inverted()
                views.append((np.array(view),pose))
        for _,update in batches: update(views)
        scene.render.resolution_x,scene.render.resolution_y=n*W,H*4
        stage.data.ortho_scale=n*W
        layer=bpy.context.view_layer.layer_collection.children[body]
        for key in ['body','preview',*groups[1:]]:
            for group in groups[1:]:
                cols[group].hide_render=group!=key and not (key=='preview' and group in (main('default'),off('default')))
            layer.holdout=key not in ('body','preview')
            try:
                scene.render.filepath=str(dest/(key+'.png'))
                bpy.ops.render.render(write_still=True)
            finally:
                layer.holdout=False
        data=dict(frameSize=dict(width=W,height=H),groundAnchor=dict(x=X,y=Y),
                  rowOrder=directions,**clip)
        data["grips" if dual or who=="ninja" else "sockets" if who=="aegis-sage" else "frames"]=rows
        (dest/'poses.json').write_text(json.dumps(data,indent=2))
        print('Rendered',name,flush=True)

def build(directory,spec,fresh=False):
    global head_design,scythe,who,folder,W,H,X,Y,dual,book,caster,scene,rig,socketspec
    head_design=spec.get('head_design')
    scythe=spec.get('scythe')
    folder=directory
    who=spec['id']
    W,H,X,Y=spec['size']
    for field in ('clips','weapons','stance','palette','colors','length','cloth','clothwidth','anchor','chains','tip'):
        globals()[field]=spec[field]
    dual=who=='crusader'
    book={'aegis-sage':'Bone_Grimoire','necromancer':'Bone_Codex'}.get(who)
    caster=who in ('wizard','priest','druid','cryomancer') or bool(book)
    socketspec=[]
    for name in spec['names']:
        parent='Hand_L' if name in ('Shield','Support') else book if name=='SpellOrigin' else 'Hand_R'
        xyz=(0,0,4) if name=='SpellOrigin' else (0,0,0)
        if name.startswith('Tip_'):
            xyz=tip if who=='reaper' else (0,tip,0)
        else: name='Socket_'+name
        socketspec.append((name,parent,xyz))
    print('Building',who,flush=True)
    if bpy.data.filepath and not fresh:
        scene=bpy.context.scene
        rig=bpy.data.objects[who]
    else:
        setup()
    if '--check' in sys.argv:
        check()
        return
    if '--rig' in sys.argv: return
    if '--raw' in sys.argv:
        path=Path(sys.argv[sys.argv.index('--raw')+1])/who
        path.mkdir(exist_ok=True,parents=True)
        export(path)
        return
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        export(Path(tmp))
        subprocess.run([sys.argv[sys.argv.index('--')+1],str(folder/'pack.py'),tmp],check=True)
