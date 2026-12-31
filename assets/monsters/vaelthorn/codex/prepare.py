from pathlib import Path
import re
base=Path('../../mycelion/codex/rooted')
s=(base/'build.py').read_text()
def part(a,z): return s[s.index(a):s.index(z,s.index(a))]
s=part('import bpy',"bone('Hip'")+"""bone('Hip','Root',(0,0,3.18),(0,0,3.65))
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
"""+part('b.ops.object.add','def mushroom')+part('def vine','def tuft')+Path('body.py').read_text()+part('mesh=b.data.meshes.new','def pose')+Path('motion.py').read_text()+s[s.index('sc.render.fps=10'):]
s=re.sub('palette=dict.*',"""palette=dict(peat='402f31',shade='211926',bark='583d36',root='855d46',ivory='ffe3b2',antique='c79768',sun='ff7313',core='ffb92d',hoof='785543',pine='354426',moss='5e712c',fern='95a344')""",s)
s=s.replace('Mycelion-Rooted','Vaelthorn-Codex').replace('Mycelion','Vaelthorn').replace('Bog canopy','Thornwood').replace('Mycelium','Cursed stag').replace('Canopy Bash','Root-Claw Cleave').replace("if part.startswith('Arm') and frame<37:continue","if part.startswith('Arm') and frame<37 and frame not in (29,30):continue").replace("'Fist'+side]","'Fist'+side,'Talon'+side]").replace('if low<0 or (part','if low<0 or (frame in (29,30) and part.startswith("Arm")) or (part').replace('0,0,3.65))-cam','0,0,4.15))-cam').replace('0,0,3.2)','0,0,4.15)').replace('10.1\nsc.render','11.3\nsc.render')
s=s.replace("exec((D/'heat.py').read_text())","""sc.render.engine='CYCLES'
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
""").replace('timings=timings,power=power','timings=timings,impactIndex=4,releaseIndex=4,frameSize=[144,144],groundAnchor=[72,135],rowOrder=["se","sw","nw","ne"]')
Path('build.py').write_text(s.replace('gill','antique'))
p=(base/'pixel.cjs').read_text()
p=p[:p.index(' const heat=')]+p[p.index(' for(let i=0;i<20736;i++){',p.index(' const heat=')):]
p=p[:p.index('    const glow=')]+"""    color=pal[mat].map(x=>Math.min(255,Math.round(x*mul)))
    if(hot){
      let strength=f<32?1:[1,.92,.73,.6,.44,.18,0,0,0,0][f-32]
      color=pal[mat].map((x,k)=>Math.round(x*strength+[54,26,18][k]*(1-strength)))
    }
"""+p[p.index('   }\n   out.set'):]
p=p.replace('S=15.7','S=14.3').replace('125-S','127-S').replace('m===11||m===12','m===11||m===10||m===9')
Path('pixel.cjs').write_text(p)
Path('pack.py').write_text((base/'pack.py').read_text().replace('mycelion','vaelthorn'))



