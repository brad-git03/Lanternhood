from pathlib import Path
p=Path('build.py')
s=Path('../build.py').read_text()
i=s.index('for s,t in',s.index("mushroom('Canopy',0,.04"))
s=s[:i]+Path('limbs.py').read_text()+s[s.index('mesh=b.data.meshes.new'):]
i=s.index("    if act in ['attack'")
s=s[:i]+"""    if act=='attack':
        lean=[5,-5,-14,-11,63,57,39,16,1,5][i]
        drop=[0,.18,.48,.72,.57,.66,.54,.31,.13,0][i]
        tilt=[-3,-5,-8,-2,27,32,18,-7,-6,-3][i]
    if act=='cast':
        lean=[5,12,19,28,-5,0,9,5][i]
        drop=[0,.34,.62,.98,0,.05,.2,0][i]
        tilt=-lean*.62
"""+s[s.index("    if act=='death':",i):]
s=s.replace("    if act=='walk':nod", """    if act=='attack':
        spread=[1,.98,.93,.87,1.04,1.09,.93,1.045,.986,1][i]
        nod=[0,-5,-12,-7,14,2,-8,13,-4,0][i]
    if act=='walk':nod""")
i=s.index("        if act=='attack':")
s=s[:i]+"""        if act=='attack':
            arm=[2,-24,-46,-57,12,9,-4,-20,-10,2][i]
            out=[18,29,41,53,35,29,24,23,22,18][i]
            elbow=[-23,-32,-35,-26,7,2,-8,-21,-29,-23][i]
"""+s[s.index("        if act=='cast':",i):]
s=s.replace('18,12,11,9,52,43,28,18','18,12,11,9,47,39,28,18').replace('crush*29','crush*19').replace('s*.36*crush','s*.19*crush')
s=s.replace("rig.animation_data.action.name=", "sc.timeline_markers.new('Canopy Bash | contact',frame=19)\nrig.animation_data.action.name=")
p.write_text(s.replace('Mycelion-Codex.blend','Mycelion-Rooted.blend'))
p=Path('materials.py')
p.write_text(Path('../materials.py').read_text().replace('(5,2,7)',"(9,6,1.9) if key in ('peat','root','bark') else (5,2,7)"))
p=Path('pixel.cjs')
p.write_text(Path('../pixel.cjs').read_text().replace(' if(m===4',""" if(m===0||m===2||m===3){
   const grainline=Math.sin(33*x+17*y+2.6*Math.sin(z*4+3*x)+1.9*z)
   return (grainline<-.72?.65:grainline>.73?1.19:.96)*(chip<.06?.75:1)
 }
 if(m===11||m===12)return grain<.2?.68:chip>.72?1.26:1
 if(m===4"""))


