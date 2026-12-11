from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import json

root = Path('assets/characters/dragoon/modular/skills')
spec = json.loads((root / 'effects.json').read_text())
clips = {}
for name, entry in spec['effects'].items():
    w,h=entry['frameSize'].values()
    columns=entry['columns']; rows=entry['rowsPerDirection']
    with Image.open(root/entry['file']) as art:
        assert art.mode == 'RGBA' and art.size == (w*columns,h*rows*len(entry['rowOrder'])), name
        assert max(art.size) <= 4096, name
        timings = entry['durationMs']
        assert len(timings) == entry['frames'] and all(t > 0 for t in timings), name
        frames={}
        for direction,row in zip(entry['rowOrder'],range(len(entry['rowOrder'])),strict=True):
            frames[direction]=[]
            for i in range(entry['frames']):
                x=(i%columns)*w; y=(row*rows+i//columns)*h
                f=art.crop((x,y,x+w,y+h))
                frames[direction].append(f)
                bbox = f.getchannel('A').point(lambda v: 255 if v >= 34 else 0).getbbox()
                if bbox and (bbox[0]==0 or bbox[1]==0 or bbox[2]==w or bbox[3]==h):
                    raise ValueError(f'{name} {direction} frame {i} touches its cell edge: {bbox}')
            assert any(f.getbbox() for f in frames[direction]), name
            if entry['playback']=='once':
                assert not frames[direction][-1].getbbox(), name
        clips[name]=(frames, entry)

def place(im, name, t, pos, facing):
    frames, entry=clips[name]
    if t<0: return
    i=t//entry['durationMs'][0]
    sequence=frames.get(facing) or frames['all']
    if entry['playback']=='loop': i%=len(sequence)
    if i>=len(sequence): return
    x,y=entry['origin'].values()
    im.alpha_composite(sequence[i],(round(pos[0]-x),round(pos[1]-y)))

def card(label, facing, t):
    im=Image.new('RGBA',(252,174),'#1d2838'); d=ImageDraw.Draw(im)
    d.rectangle((0,0,251,173),outline='#425673')
    d.text((12,8),label,fill='#eff6ff',font=font)
    d.text((221,8),facing.upper(),fill='#a7c7e4',font=small)
    ox,oy=126,107
    for gx in range(-2,3):
        for gy in range(-2,3):
            x=ox+(gx-gy)*24; y=oy+(gx+gy)*12
            d.line([(x-24,y),(x,y-12),(x+24,y),(x,y+12),(x-24,y)],fill='#2b3c51')
    if label=='Basic thrust':
        place(im,'basic-thrust',t,(ox,oy-16),facing)
    elif label=='Piercing Skewer':
        place(im,'piercing-skewer',t,(ox-19,oy-7),facing)
        sign=1 if facing in ('se','ne') else -1
        vertical=1 if facing in ('se','sw') else -1
        for dist,delay in [(42,65),(72,96)]:
            place(im,'piercing-hit-spark',t-delay,(ox-19+sign*dist,oy-7+vertical*dist/2),facing)
    elif label=='Takeoff':
        place(im,'skyward-takeoff',t,(ox,oy+16),facing)
    elif label=='Descent':
        p=min(1,t/320)
        place(im,'skyward-descent',t,(ox-37+74*p,oy-48+65*p*p),facing)
    elif label=='Landing':
        place(im,'skyward-landing-dust',t,(ox,oy+9),facing)
        place(im,'skyward-landing-ring',t,(ox,oy+9),facing)
    elif label=='Skyward Leap':
        place(im,'skyward-takeoff',t,(ox-45,oy+18),facing)
        if 160<=t<460:
            p=(t-160)/300
            place(im,'skyward-descent',t-160,(ox+50*p,oy-62+74*p*p),facing)
        place(im,'skyward-landing-dust',t-450,(ox+50,oy+12),facing)
        place(im,'skyward-landing-ring',t-450,(ox+50,oy+12),facing)
    elif label=='Dragonrend Sweep':
        place(im,'dragonrend-sweep-back',t,(ox,oy),facing)
        place(im,'dragonrend-sweep-front',t,(ox,oy),facing)
    elif label=='Tailwind Stride':
        if t<2000:
            place(im,'tailwind-stride',t,(ox+12,oy),facing)
    else:
        place(im,'impale-glint',t,(ox,oy-12),facing)
    return im

try:
    font=ImageFont.truetype('segoeuib.ttf',13)
    small=ImageFont.truetype('segoeui.ttf',11)
except OSError:
    font=ImageFont.load_default(size=13)
    small=ImageFont.load_default(size=11)
examples=[('Basic thrust','se',100),('Piercing Skewer','ne',100),('Dragonrend Sweep','sw',150),
          ('Takeoff','se',102),('Descent','se',143),('Landing','se',108),
          ('Tailwind Stride','se',130),('Impale','nw',0),('Skyward Leap','se',558)]

def montage(times):
    screen=Image.new('RGBA',(756,522),'#1d2838')
    for i,((title,facing,_),t) in enumerate(zip(examples,times,strict=True)):
        screen.alpha_composite(card(title,facing,t),((i%3)*252,(i//3)*174))
    return screen.convert('RGB')

montage([t for _,_,t in examples]).save(root/'dragoon-effects-preview.png')
frames=[montage([t] * len(examples)) for t in range(0,2500,40)]
frames[0].save(root/'dragoon-effects-preview.gif',save_all=True,append_images=frames[1:],duration=40,loop=0,optimize=True)
print('Checked RGBA sheets, cell grids, playback timing and transparent endings')

