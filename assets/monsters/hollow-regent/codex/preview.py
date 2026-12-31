from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json,re
meta=json.loads(Path('hollow-regent-animation.json').read_text())
clips={k:v['durationMs'] for k,v in meta['clips'].items()}
labels=['Idle','March','Royal Cleave','Sovereign Thrust','Crown-Breaker','Decree','Death']
h=Path('../../kharok/codex/qa-preview.html').read_text(encoding='utf8')
h=h.replace('Kharok','Hollow Regent').replace('Hollow Regent-Codex.blend','Hollow-Regent.blend').replace('kharok-','hollow-regent-').replace('the Sunscarred Colossus','Crypt Sovereign').replace('#f9b566','#87ecf8').replace('#ffbc68','#82e5ee').replace('<a id="sheet">','<a href="concept-3d.png">Concept</a><a href="detail.png">3D render</a><a id="sheet">')
h=re.sub('const timings=.*','const timings='+json.dumps(clips)+'\nconst labels='+json.dumps(dict(zip(clips,labels)))+'\nconst cues='+json.dumps({k:v.get('impactIndex',v.get('releaseIndex')) for k,v in meta['clips'].items()}),h)
h=re.sub(' const cue=.*',""" const cue=index===cues[clip]?(clip==='cast'?' · Release':' · Impact'):clip==='death'&&index===9?' · Hold':''""",h)
h=h.replace("i===4&&['attack','cast'].includes(name)","i===cues[name]").replace('name[0].toUpperCase()+name.slice(1)','labels[name]').replace("choose('idle');","choose('attack');")
Path('qa-preview.html').write_text(h,encoding='utf8')
frames=[]
font=ImageFont.truetype('C:/Windows/Fonts/consolab.ttf',15)
sheets={act:Image.open(meta['sheetPattern'].replace('{action}',act)) for act in clips}
for tick in range(64):
    im=Image.new('RGB',(864,244),'#201d2b')
    draw=ImageDraw.Draw(im)
    for k,act in enumerate(('attack','attack-thrust','attack-slam','cast')):
        ts=clips[act];t=(tick*40)%1280;j=0
        while j<len(ts)-1 and t>=ts[j]:
            t-=ts[j];j+=1
        sprite=sheets[act].crop((96*j,0,96*j+96,96)).resize((192,192),0)
        im.paste(sprite,(216*k+12,4),sprite)
        draw.text((216*k+108,216),labels[list(clips).index(act)].upper(),font=font,fill='#97e7ee',anchor='mm')
    frames.append(im)
frames[0].save('Hollow-Regent.gif',save_all=True,append_images=frames[1:],duration=40,loop=0)

