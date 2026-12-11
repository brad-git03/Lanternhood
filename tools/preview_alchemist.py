"""Validate the Alchemist asset kit and render an animation and effects preview."""
import json
from math import sin, pi
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parents[1]/'assets/characters/alchemist'
OUT=ROOT/'modular'
META=json.loads((OUT/'animation-and-equipment.json').read_text())
EFFECTS=json.loads((OUT/'skills/effects.json').read_text())['effects']
W,H=META['frameSize'].values()
ANCHOR=tuple(META['groundAnchor'].values())
FACES=META['rowOrder']
ASSETS=ROOT.parents[1]
with Image.open(ASSETS/'monsters/crypt-skeleton/crypt-skeleton-idle-4dir.png') as atlas:
    skeletons=[atlas.crop((0,48*i,48,48*(i+1))).convert('RGBA') for i in range(4)]
with Image.open(ASSETS/'characters/wizard/modular/wizard-cuff-idle-4dir.png') as atlas:
    wizards=[atlas.crop((0,48*i,48,48*(i+1))).convert('RGBA') for i in range(4)]
LAYERS={}
for action,clip in META['clips'].items():
    n=clip['framesPerDirection']
    release=clip.get('releaseIndex')
    assert len(clip['durationMs'])==n
    action_layers={}
    for layer in ('body','weapon'):
        with Image.open(OUT/META[layer+'SheetPattern'].format(action=action)) as sheet:
            assert sheet.mode=='RGBA' and sheet.size==(W*n,H*len(FACES)),action
            action_layers[layer]={}
            for j,facing in enumerate(FACES):
                frames=[sheet.crop((i*W,j*H,(i+1)*W,(j+1)*H)) for i in range(n)]
                action_layers[layer][facing]=frames
                sockets=clip['sockets'][facing]
                if release is not None:
                    assert not sockets[release]['heldFlask']
                    assert sockets[clip['rearmIndex']]['heldFlask']
                for i,frame in enumerate(frames):
                    bbox=frame.getbbox()
                    if layer=='body' or sockets[i]['heldFlask']:
                        assert bbox and bbox[0]>0 and bbox[1]>0 and bbox[2]<W and bbox[3]<H,(action,facing,i,layer,bbox)
                    if layer=='weapon':
                        assert bool(bbox)==bool(sockets[i]['heldFlask'])
                        if bbox:
                            assert frame.getpixel(tuple(sockets[i]['rightPalm'].values()))[3],(action,facing,i)
                    assert bool(sockets[i]['spellOrigin'])==(release is not None and i==release)
    LAYERS[action]=action_layers

for facing in FACES:
    frame=LAYERS['idle']['body'][facing][0]
    _,top,_,bottom=frame.getbbox()
    assert bottom-top==36,(facing,frame.getbbox())

FX={}
for id,entry in EFFECTS.items():
    w,h=entry['frameSize'].values()
    cols=entry['columns']
    with Image.open(OUT/'skills'/entry['file']) as art:
        assert art.mode=='RGBA' and art.width==w*cols and art.height==h*((entry['frames']+cols-1)//cols)
        frames=[]
        for i in range(entry['frames']):
            x=i%cols*w
            y=i//cols*h
            frame=art.crop((x,y,x+w,y+h))
            bbox=frame.getchannel('A').point(lambda p:255 if p>32 else 0).getbbox()
            if bbox:
                assert bbox[0]>0 and bbox[1]>0 and bbox[2]<w and bbox[3]<h,(id,i,bbox)
            frames.append(frame)
        if entry['playback']=='once':
            assert not frames[-1].getbbox(),id
        FX[id]=frames
impact=EFFECTS['volatile-impact']
assert len(set(impact['hitFrames']))==5
assert META['skillEffects']['volatile-flask']['impactHitOffsetsMs']==impact['hitOffsetsMs']
assert EFFECTS['miasma-pool']['groundFootprintPx']=={'width':192,'height':96}

try:
    FONT=ImageFont.truetype('segoeuib.ttf',14)
except OSError:
    FONT=ImageFont.load_default(size=14)

def render_fx(im,id,elapsed,pos,angle=0,scale=1):
    spec=EFFECTS[id]
    index=elapsed//spec['durationMs'][0]
    if spec['playback']=='loop':
        index%=len(FX[id])
    if index>=len(FX[id]) or index<0:
        return
    effect=FX[id][index]
    ox,oy=spec['origin'].values()
    if angle or scale!=1:
        # Center and optionally turn a flask about its liquid chamber.
        size=max(effect.size)*2
        centered=Image.new('RGBA',(size,size))
        centered.alpha_composite(effect,(size//2-ox,size//2-oy))
        effect=centered.rotate(angle,resample=Image.Resampling.NEAREST)
        if scale!=1:
            effect=effect.resize((round(size*scale),round(size*scale)),Image.Resampling.NEAREST)
        ox,oy=effect.width//2,effect.height//2
    im.alpha_composite(effect,(round(pos[0]-ox),round(pos[1]-oy)))


def phase(action,elapsed):
    clip=META['clips'][action]
    times=clip['durationMs']
    local_time=elapsed%sum(times) if clip['playback']=='loop' else elapsed
    for i,ms in enumerate(times):
        if local_time<ms:
            return i
        local_time-=ms
    return len(times)-1


def scene(action,facing,t,size=(322,202),phase_mark='',gear=True):
    im=Image.new('RGBA',size,'#202734')
    d=ImageDraw.Draw(im)
    west=facing in ('sw','nw')
    north=facing in ('nw','ne')
    ax=226 if west and size[0]>200 else 96 if size[0]>200 else size[0]//2
    ay=96 if not north else 134
    if size[0]<200:
        ay=70
    target=(ax+(-96 if west else 96), ay+(-48 if north else 48))
    ctr=target if action not in ('idle','walk','death') else (ax,ay)
    for gx in range(-2,3):
        for gy in range(-2,3):
            x=ctr[0]+(gx-gy)*32
            y=ctr[1]+(gx+gy)*16
            d.line([(x-32,y),(x,y-16),(x+32,y),(x,y+16),(x-32,y)],fill='#364455')
    d.text((10,8),facing.upper(),fill='#abc5da',font=FONT)
    if phase_mark:
        d.text((46,8),phase_mark,fill='#dbe5f1',font=FONT)

    bx,by=ax-ANCHOR[0],ay-ANCHOR[1]
    frame=phase(action,t)
    clip=META['clips'][action]
    charged='releaseIndex' in clip
    release=clip.get('releaseIndex')
    label='miasma-pool' if action=='cast' else action
    effects=META['skillEffects'].get(label)
    travel=360 if action != 'volatile-flask' else 285
    dt=t-sum(clip['durationMs'][:release]) if charged else -1
    target_tip=target[0],target[1]-12
    hit_age=dt-travel
    if charged and gear:
        if 'miasma-pool' in effects['contact'] and 0<=hit_age<1200:
            render_fx(im,'miasma-pool',hit_age,target)
        target_row=(FACES.index(facing)+2)%4
        target_art=(wizards if label=='tonic-toss' else skeletons)[target_row]
        im.alpha_composite(target_art,(target[0]-24,target[1]-45))
        if hit_age>=0:
            for fx in effects['contact']:
                if fx=='miasma-pool':
                    continue
                effect_point=target if fx in ('miasma-shatter','tonic-burst') else target_tip
                render_fx(im,fx,hit_age,effect_point)
    im.alpha_composite(LAYERS[action]['body'][facing][frame],(bx,by))
    if gear:
        im.alpha_composite(LAYERS[action]['weapon'][facing][frame],(bx,by))
    if charged and 0<=dt<travel and gear:
        g=clip['sockets'][facing][release]['spellOrigin']
        start=(bx+g['x'],by+g['y'])
        u=dt/travel
        x=start[0]+(target_tip[0]-start[0])*u
        y=start[1]+(target_tip[1]-start[1])*u-32*4*u*(1-u)
        render_fx(im,effects['projectile'],dt,(x,y),angle=round(((-140 if west else 140)*u)/6)*6,scale=0.66)
    return im.convert('RGB')


titles={'idle':'Idle','walk':'Walk','attack':'Basic Flask Lob','cast':'Cast','miasma-pool':'Miasma Pool',
        'tonic-toss':'Tonic Toss','volatile-flask':'Volatile Flask','death':'Death'}

def banner(title,cards):
    w,h=cards[0].size
    im=Image.new('RGB',(w*len(cards),h+32),'#171f2b')
    ImageDraw.Draw(im).text((12,7),title,fill='#edf6fc',font=FONT)
    for i,img in enumerate(cards):
        im.paste(img,(w*i,32))
    return im

turn=Image.new('RGB',(576,232),'#171f2b')
for row in range(2):
    im=banner('Unarmed body' if row==0 else 'Equipped with brass sling-cradle',
              [scene('idle',f,0,size=(144,100),gear=bool(row)) for f in FACES])
    turn.paste(im.crop((0,0,576,116)),(0,116*row))
turn.resize((1152,464),Image.Resampling.NEAREST).save(ROOT/'alchemist-turnaround.png')

previews=[]
combat_stills=[]
for action,clip in META['clips'].items():
    hold=640 if action in ('idle','walk','death') else 1100
    if action=='miasma-pool':
        hold+=400
    sequence=range(0,sum(clip['durationMs'])+hold,40)
    for t in sequence:
        previews.append(banner(titles[action],[scene(action,f,t) for f in ('se','ne')]))
    if action in ('miasma-pool','tonic-toss','volatile-flask'):
        release=sum(clip['durationMs'][:clip['releaseIndex']])
        impact_time=285 if action=='volatile-flask' else 360
        combat_stills.append(banner(titles[action],[scene(action,'se',release+110,phase_mark='Throw'),
            scene(action,'ne',release+impact_time+(132 if action=='volatile-flask' else 100),phase_mark='Impact')]))

for dt in range(0,960,40):
    palms=[]
    for effect in ('volatile-brew','alchemical-haste'):
        canvas=scene('idle','se',dt).convert('RGBA')
        render_fx(canvas,effect,dt,(175,120) if effect=='volatile-brew' else (96,96))
        ImageDraw.Draw(canvas).text((48,8),'Volatile Brew' if effect=='volatile-brew' else 'Alchemical Haste',font=FONT,fill='#e9f4fa')
        palms.append(canvas.convert('RGB'))
    previews.append(banner('Passive effects',palms))

previews[0].save(ROOT/'alchemist-animation-preview.gif',save_all=True,append_images=previews[1:],duration=40,loop=0,optimize=True)
stills=Image.new('RGB',(combat_stills[0].width,sum(i.height for i in combat_stills)))
for j,img in enumerate(combat_stills):
    stills.paste(img,(0,j*img.height))
stills.save(ROOT/'alchemist-skill-preview.png')

with ZipFile(ROOT/'alchemist-sprite-kit.zip','w',ZIP_DEFLATED) as archive:
    for path in sorted(OUT.rglob('*')):
        if path.is_file():
            archive.write(path,path.relative_to(ROOT))
with ZipFile(ROOT/'alchemist-sprite-kit.zip') as archive:
    assert archive.testzip() is None
    print('Verified',len(archive.namelist()),'kit files with 36-pixel idle, one release per throw and five Volatile impact cues.')
