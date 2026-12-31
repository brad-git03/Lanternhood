from pathlib import Path
import json,re
from PIL import Image,ImageDraw,ImageFont
clips=json.loads(Path('model.json').read_text())['timings']
h=Path('../../kharok/codex/qa-preview.html').read_text(encoding='utf8')
h=h.replace('Kharok','Basilisk').replace('kharok-','serpent-').replace('the Sunscarred Colossus','the Fire & Ice Serpent').replace('#f9b566','#89eaff').replace('<a id="sheet">','<a href="concept-3d.png">Concept</a><a href="detail.png">3D render</a><a id="sheet">')
h=re.sub('const timings=.*','const timings='+json.dumps(clips),h)
Path('qa-preview.html').write_text(h,encoding='utf8')
font=ImageFont.truetype('C:/Windows/Fonts/consolab.ttf',18)
frames=[]
for tick in range(80):
    page=Image.new('RGB',(960,230),'#23202b')
    draw=ImageDraw.Draw(page)
    for k,(clip,ts) in enumerate(clips.items()):
        name='serpent-'+clip+'-4dir.png'
        t=tick*50%(2000 if clip=='death' else sum(ts))
        j=0
        while j<len(ts)-1 and t>=ts[j]:
            t-=ts[j];j+=1
        with Image.open(name) as sheet:
            assert sheet.size==(96*len(ts),384)
            cell=sheet.crop((96*j,0,96*j+96,96)).resize((192,192),0)
            page.paste(cell,(192*k,0),cell)
        draw.text((192*k+96,206),clip.upper(),fill='#94e1ff',anchor='mm',font=font)
    frames.append(page)
frames[0].save('Basilisk-Codex.gif',save_all=True,append_images=frames[1:],duration=50,loop=0)
