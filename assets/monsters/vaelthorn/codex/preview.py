from pathlib import Path
import json,re
from PIL import Image,ImageDraw,ImageFont
clips=json.loads(Path('model.json').read_text())['timings']
h=Path('../../kharok/codex/qa-preview.html').read_text(encoding='utf8')
h=h.replace('Kharok','Vaelthorn').replace('kharok-','vaelthorn-').replace('the Sunscarred Colossus','the Antlered Gloam').replace('#f9b566','#ffbd5e').replace('<a id="sheet">','<a href="concept-3d.png">Concept</a><a href="detail.png">3D render</a><a id="sheet">')
h=h.replace('96','144').replace('192','288').replace('288">Fit','432">Fit')
h=re.sub('const timings=.*','const timings='+json.dumps(clips),h)
Path('qa-preview.html').write_text(h,encoding='utf8')
font=ImageFont.truetype('C:/Windows/Fonts/consolab.ttf',18)
frames=[]
for tick in range(80):
    page=Image.new('RGB',(720,178),'#23202b')
    draw=ImageDraw.Draw(page)
    for k,(clip,ts) in enumerate(clips.items()):
        name='vaelthorn-'+clip+'-4dir.png'
        t=tick*50%(2000 if clip=='death' else sum(ts))
        j=0
        while j<len(ts)-1 and t>=ts[j]:
            t-=ts[j];j+=1
        with Image.open(name) as sheet:
            assert sheet.size==(144*len(ts),576)
            cell=sheet.crop((144*j,0,144*j+144,144)).resize((144,144),0)
            page.paste(cell,(144*k,0),cell)
        draw.text((144*k+72,158),clip.upper(),fill='#ffbd5e',anchor='mm',font=font)
    frames.append(page)
frames[0].save('Vaelthorn-Codex.gif',save_all=True,append_images=frames[1:],duration=50,loop=0)


