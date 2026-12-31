from pathlib import Path
def read(n):return Path(n+'.py').read_text(encoding='utf-8-sig')
s=read('build')
def sub(a,z,r):
    global s
    s=s[:s.index(a)]+r+'\n'+s[s.index(z,s.index(a)):]
sub("    n='Thigh'+t","    x=1.256*s",read('greaves'))
s='\n'.join(l for l in s.splitlines() if "line('Boot'+t" not in l and "gem('Shin'+t" not in l)
sub("    if act=='attack':","    if act=='attack-hook':",read('cleave'))
s=s.replace('    base=V((0,-slide,jump-drop))',"""    rise=.73*(1-fall)
    base=V((0,-slide,jump-drop+rise))""")
s=s.replace('    mid=(a+c)*.5',"""    length=1.43 if n.startswith('Arm') else 1.65
    second=1.43
    t=(v.length_squared+length**2-second**2)/(2*v.length)
    mid=a+v.normalized()*t""").replace('1.25**2-v.length**2/4','length**2-t*t').replace('    mid=a+v.normalized()*t','    mid=a+v.normalized()*t').replace('    for key,start,end in [(n,a,joint)','    for key,start,end in [(n,a,joint)').replace('def pose(act,i,N):','    return joint\ndef pose(act,i,N):')
s=s.replace('    x=s*.67','    x=s*.76').replace('s*.67,0,0','s*.76,0,0').replace('ankle=V((s*.67,s*step','ankle=V((s*(.96+.18*abs(step)),s*step').replace('s*.12,-1,0','s*.32,-1,0')
s=s.replace('5.33-4.54*f','5.33-5.19*f').replace('1.21+.36*abs(j)','1.01+.36*abs(j)')
s=s.replace('-.48,-1.49,3.72','-.24,-1.37,4.03').replace('-.65,.028,.88','-.74,.034,.82').replace('origin.z+=lift*.63','origin.z+=lift*.63;origin.x+=.074*w;origin.y+=.107*w')
sub("    if act!='death':\n        right=origin","    bladepos=origin",read('grip'))
s=s.replace("        chain('Arm'+t,'Elbow'+t,shoulder,hand,(s*.8,.62,-.73))","""        pole=q@V((s*(1.03+.12*w if act=='idle' else 1.03),.55,-.62 if s<0 else -.35))
        elbow=chain('Arm'+t,'Elbow'+t,shoulder,hand,pole)
        if act!='A':print('reach',act,i,s,round((hand-shoulder).length,3))
""")
sub('            gripAxis=', '        else:handRot=',"""            axis=-direction
            fore=elbow-hand
            up=(fore-axis*fore.dot(axis)).normalized()
            handRot=Matrix((axis,up.cross(axis),up)).transposed().to_quaternion()""")
s=s.replace('    # Twin',"""    vine('Hand'+t,[(x+.25*s,.04,2.78),(x+.324*s,.228,2.577),(x+.115*s,.249,2.443)],[.139,.11,.026],'steel')
    # Twin""")
s=s.replace('105,105,110,85,80,85,85,95,90,80','85,103,164,58,68,88,139,89,96,80').replace('Regent | March • Cleave • Impale • Guillotine • Decree • Fall','Vharok | Reap • Hook • Guillotine • Ascension')
Path('build.py').write_text(s,encoding='utf8')


s=s.replace("        if act=='death':ankle", """        if act=='attack':
            if s<0:ankle=V((-.96,0,.61))
            else:ankle+=V((0,0,f(0,.035,.16,.083,0,0,0,.117,.078,0)))
        if act=='death':ankle""")
s=s.replace('s*(6+fall*27)','s*(6+fall*27)+(max(0,turn)*.47 if act=="attack" and s<0 else 0)')
s=s.replace('x,-.434,1.447','x,-.434,1.447').replace('x,-.382,.965','x,-.326,1.047')
s=s.replace('    line(n,(x,-.434,1.447)',"""    loft(n,[(x,-.256,.789,.045,.041),(x,-.322,1.421,.195,.125),(x,-.27,1.744,.298,.139)],['iron','iron'],5)
    line(n,(x,-.434,1.447)""")
s=s.replace('x,-.434,1.447','x,-.464,1.447').replace('x,-.434,1.42','x,-.464,1.42')
Path('build.py').write_text(s,encoding='utf8')
