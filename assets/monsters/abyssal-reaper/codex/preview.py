from pathlib import Path
import json,re
from PIL import Image, ImageDraw, ImageFont
meta=json.loads(Path('abyssal-reaper-animation.json').read_text())
clips={k:v['durationMs'] for k,v in meta['clips'].items()}
labels=['Idle','Stalk','Hurt','Reaping Cleave','Hook & Yank','Guillotine','Invocation','Ascension','Death']
h=Path('../../hollow-regent/codex/qa-preview.html').read_text(encoding='utf8')
for a,b in [('Hollow Regent','Vharok'),('Hollow-Regent','Vharok'),('Crypt Sovereign','the Abyssal Reaper'),('hollow-regent','abyssal-reaper'),('96 × 96','200 × 186'),('c.width=c.height=96','c.width=200;c.height=186'),('96*i,96*d','200*i,186*d'),('96,96','200,186'),('value="96"','value="200"'),('value="192"','value="400"'),('#87ecf8','#e4a0ff'),('#82e5ee','#e4a0ff'),('#574047','#625477'),('figure{','figure{min-width:0;'),('main{display','main:has(~section #zoom option[value="400"]:checked){grid-template-columns:repeat(2,minmax(0,1fr))}main{display'),('clip=name;index','clip=name;playing=true;index')]:h=h.replace(a,b)
for key,data in [('timings',clips),('labels',dict(zip(clips,labels))),('cues',{k:v.get('impactIndex',v.get('releaseIndex')) for k,v in meta['clips'].items()})]:
    h=re.sub('const '+key+'=.*','const '+key+'='+json.dumps(data),h)
Path('qa-preview.html').write_text(h,encoding='utf8')
frames=[]
font=ImageFont.truetype('C:/Windows/Fonts/consolab.ttf',15)
sheets={act:Image.open(meta['sheetPattern'].replace('{action}',act)) for act in clips}
for tick in range(64):
    im=Image.new('RGB',(864,230),'#363048')
    draw=ImageDraw.Draw(im)
    for k,act in enumerate(('attack','attack-hook','attack-guillotine','phase-transition')):
        ts=clips[act];t=tick*40%1280;j=0
        while j<len(ts)-1 and t>=ts[j]:
            t-=ts[j];j+=1
        sprite=sheets[act].crop((200*j,186,200*j+200,372))
        im.paste(sprite,(216*k+8,5),sprite)
        draw.text((216*k+108,205),labels[list(clips).index(act)].upper(),font=font,fill='#edc1ff',anchor='mm')
    frames.append(im)
frames[0].save('Vharok.gif',save_all=True,append_images=frames[1:],duration=40,loop=0)

