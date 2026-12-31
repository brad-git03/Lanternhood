from pathlib import Path
p=Path('../../hollow-regent/codex')
def read(name):return Path(name+'.py').read_text(encoding='utf-8-sig')
s=(p/'build.py').read_text()
def sub(a,z,r):
    global s
    s=s[:s.index(a)]+r+'\n'+s[s.index(z,s.index(a)):]
sub('palette=', 'mats={}',"palette=dict(night='171326',iron='39364d',steel='655e79',silver='b7a4a2',bronze='846e71',gold='e2c9ad',aqua='ee46ff',light='ffadff',highlight='ffdebf',wine='251b39',red='493260',sash='812e61')")
sub("n='Chest'\nloft","    x=s*.67\n    n='Thigh'",read('design'))
sub("    loft(n,[(x,0,4.843","    n='Elbow'",read('limbs'))
sub("n='Blade'\n#","mesh=b.data",read('blade'))
s=s.replace("    # Twin","""        vine('Hand'+t,[(x+.17*j,-.28,2.57),(x+.19*j,-.319,2.302),(x+.167*j,-.157,2.075),(x+.14*j,.011,2.041)],[.105,.082,.062,.003],'steel')
        line('Boot'+t,(s*.67+.264*j,-.769,.38),(s*.67+.27*j,-1.251,.039),.145,'gold',.012)
    gem('Elbow'+t,x,-.472,3.72,.164,'aqua')
    gem('Shin'+t,s*.67,-.469,1.16,.176,'aqua')
    # Twin""").replace('.36*sin(j*8.2)+.38*(j%2)', '.46*sin(j*8.2)+.66*(j%2)').replace('1.26+.91*f','1.26+1.29*f')
s=s.replace("'attack-thrust'","'attack-hook'").replace("'attack-slam'","'attack-guillotine'").replace(",'attack':[105",",'hurt':[70,110,110,100],'attack':[105").replace(",'death':[100",",'phase-transition':[95,120,170,105,150,155,135,120],'death':[100")
sub('    R=(-','    if act==\'death\':',read('motion'))
s=s.replace('right=v(R,','right=v(tuple(origin),').replace('    base=V((0,-slide,-drop))','    base=V((0,-slide,jump-drop))')
sub('    bladepos=right','    bladeRot=',"""    if act=='death':
        if i<2:origin=V((-1.7,-.814,3.72));right=origin
        else:
            origin=V((-2.82,-.31,1.74 if i==2 else .205))
            aim=V((-.22,-1,.35 if i==2 else 0));edge=V((-.98,.22,0))
    direction=aim.normalized()
    across=(edge-direction*edge.dot(direction)).normalized()
    if act!='death':
        right=origin+direction*(.73 if free is None else 0)
        left=free if free is not None else origin-direction*.73
    bladepos=origin""")
sub('        gripping=', '        if gripping',"""        gripping=(s<0 and (act!='death' or i<2)) or (s>0 and free is None and act!='death')""")
s=s.replace('.61+(.38','.61+jump+(.38').replace('s*3+flow','s*(3-flare)+flow').replace('s*5+flow','s*(5-flare)+flow').replace('end=60','end=72').replace('range(1,61)','range(1,73)').replace('Hollow Regent','Vharok').replace('Hollow-Regent','Vharok').replace('hollow-regent','abyssal-reaper').replace('Crown and plate','Abyssal plate and scythe').replace('Regent | March • Cleave • Impale • Guillotine • Decree • Fall','Vharok | Stalk • Reap • Hook • Guillotine • Ascension').replace('width=96,height=96','width=200,height=186').replace('x=48,y=90','x=100,y=156').replace('scale=10.15','scale=12.5')
Path('build.py').write_text(s)
def convert(file,changes):
    s=(p/file).read_text()
    for a,z in changes:s=s.replace(a,z)
    Path(file).write_text(s)
convert('pixel.cjs',[('9216','37200'),('240*96*96','288*200*186'),('9.22','14.55'),('f<60','f<72'),('48+S','100+S'),('85-S','156-S'),('r>=95||c>=95','r>=185||c>=199'),('r*96','r*200'),('i-96','i-200'),('i+96','i+200'),('d*60','d*72'),('f<50','f<62'),('f-50','f-62')])
convert('pack.py',[('hollow-regent','abyssal-reaper'),('240*36864','288*148800'),('960,672','2000,1674'),('96*n,384','200*n,744'),('60+offset','72+offset'),('36864','148800'),('96,96','200,186'),('max(box[2:])<96','box[2]<200 and box[3]<186'),('96*i,96*','200*i,186*')])
convert('render.py',[])


