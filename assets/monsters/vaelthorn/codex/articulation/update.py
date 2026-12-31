from pathlib import Path
s=Path('../build.py').read_text()
s=s[:s.index('        arm,out,elbow')]+Path('arms.py').read_text()+s[s.index('timings={'):]
s=s.replace('0,-21,-42,-54,28,54,63,38,14,0','0,-22,-48,-31,25,51,60,34,12,0')
Path('build.py').write_text(s)
Path('motion.py').write_text(s[s.index('def pose('):s.index('sc.render.fps')])

p=Path('build.py')
p.write_text(p.read_text().replace('(1.129,0,2.67),(.886,-.123,2.493),(.771,-.357,2.28)','(1.703,0,2.67),(1.946,-.123,2.493),(2.061,-.357,2.28)').replace('(.779,-.351,2.31),(.801,-.553,2.112),(.911,-.738,1.998)','(2.053,-.351,2.31),(2.031,-.553,2.112),(1.921,-.738,1.998)'))
