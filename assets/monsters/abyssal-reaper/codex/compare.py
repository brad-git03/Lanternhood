from zipfile import ZipFile
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from io import BytesIO
import json,glob
old=ZipFile('Vharok-v1.zip')
name='abyssal-reaper-attack-4dir.png'
meta='abyssal-reaper-animation.json'
sheets=[Image.open(BytesIO(old.read(name))), Image.open(name)]
times=[json.loads(a)['clips']['attack']['durationMs'] for a in [old.read(meta),Path(meta).read_bytes()]]
font=ImageFont.truetype('C:/Windows/Fonts/consolab.ttf',17)
frames=[]
for tick in range(0,1520,10):
    im=Image.new('RGB',(800,372),'#393448')
    d=ImageDraw.Draw(im)
    for k,ts in enumerate(times):
        t=tick-220
        i=0
        while i<9 and t>=ts[i]:
            t-=ts[i];i+=1
        cel=sheets[k].crop((i*200,0,i*200+200,186)).resize((400,372),0)
        im.paste(cel,(400*k,0),cel)
        d.text((200+400*k,30),['ORIGINAL','REVISED'][k],fill=['#ded5d4','#f1b8ff'][k],anchor='mm',font=font)
    d.line((399,0,399,372),'#615471')
    frames.append(im)
frames[0].save('Cleave-comparison.gif',save_all=True,append_images=frames[1:],duration=10,loop=0)
for a in sheets[1:]:
    for row in range(4):
        y=row*186
        assert a.crop((0,y,200,y+186)).tobytes()==a.crop((1800,y,2000,y+186)).tobytes()
a=Image.open('abyssal-reaper-death-4dir.png')
assert a.crop((1800,0,2000,744)).tobytes()==a.crop((1600,0,1800,744)).tobytes()
with ZipFile('Vharok-Codex.zip','w',8) as z:
    for p in glob.glob('abyssal-reaper-*')+['qa-preview.html','detail.png','concept-3d.png','Vharok.gif','Vharok.blend','Cleave-comparison.gif']:z.write(p)
assert not ZipFile(z.filename).testzip()
print(times,len(z.namelist()))

