from pathlib import Path
import re
base=Path('../../vaelthorn/codex')
s=(base/'build.py').read_text()
def part(a,b):return s[s.index(a):s.index(b,s.index(a))]
s=part('import bpy',"exec((D/'materials")+"""
    if name not in ['sun','core']:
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
    x=s*.67
    bone('Thigh'+t,'Hip',(x,0,3.11),(x,0,1.86))
    bone('Shin'+t,'Thigh'+t,(x,0,1.86),(x,0,.61))
    bone('Boot'+t,'Shin'+t,(x,0,.61),(x,-.66,.61))
    bone('Cape'+t,'Chest',(0,.56,5.33),(0,.88,3.06))
    bone('Hem'+t,'Cape'+t,(0,.88,3.06),(0,1.2,.79))
"""+part('b.ops.object.add','def braid')+Path('armor.py').read_text()+part("mesh=b.data.meshes.new","def rotate(")+"""
for key,idx,w in weights:
    group=obj.vertex_groups.get(key) or obj.vertex_groups.new(name=key)
    group.add([idx],w,'REPLACE')
"""+Path('poses.py').read_text()+part('for area in b.context.screen.areas',"for name in ('sun','core')")+part('sc.frame_set(1)\nb.ops.object.select_all','result=dict(vertices')+"""
clips={}
for act,ts in times.items():
    clip=dict(framesPerDirection=len(ts),durationMs=ts,playback='loop' if act in ('idle','walk') else ('hold-last' if act=='death' else 'once'))
    if act.startswith('attack'):clip['impactIndex']=3 if act=='attack-thrust' else 4
    if act=='cast':clip['releaseIndex']=4
    clips[act]=clip
kit=dict(id='hollow-regent',name='Hollow Regent',frameSize=dict(width=96,height=96),groundAnchor=dict(x=48,y=90),rowOrder=['se','sw','nw','ne'],sheetPattern='hollow-regent-{action}-4dir.png',clips=clips)
(D/'hollow-regent-animation.json').write_text(json.dumps(kit,indent=2))
result=dict(vertices=len(verts),bones=len(bones),palette=palette,timings=times)
(D/'model.json').write_text(json.dumps(result,indent=2))
"""
s=re.sub('palette=dict.*',"""palette=dict(night='1c1728',iron='40394b',steel='655f72',silver='b4aaa5',bronze='9a6134',gold='e4aa56',aqua='45e6ea',light='c8ffff',highlight='ffe4a2',wine='611631',red='aa3045')""",s)
s=s.replace('Vaelthorn','Hollow Regent').replace('Hollow Regent-Codex.blend','Hollow-Regent.blend').replace('Thornwood','Regalia').replace('Cursed stag','Crown and plate').replace("['sun','core']","['aqua','light']").replace('range(1,43)','range(1,61)').replace('ortho_scale=11.3','ortho_scale=10.15').replace('0,0,4.15','0,0,3.88').replace('# Mushroom profiles and radial antiques','')
Path('build.py').write_text(s)
p=(base/'pixel.cjs').read_text()
p=p[:p.index(' const x=at(0)')]+""" const x=at(0),y=at(1),z=at(2)
 return hash(Math.floor(5*x),Math.floor(5*y),Math.floor(7*z))<.17?.88:1
}

"""+p[p.index('const rgb='):]
p=p.replace('168*144*144','240*96*96').replace('20736','9216').replace('f<42','f<60').replace('d*42','d*60').replace('S=14.3','S=9.22').replace('*.56,b=','*.572,b=').replace('*.8285','*.82').replace('72+S','48+S').replace('127-S','85-S').replace('143','95').replace('144','96').replace('f<32','f<50').replace('f-32','f-50').replace('[54,26,18]','[22,18,34]')
Path('pixel.cjs').write_text(p)



