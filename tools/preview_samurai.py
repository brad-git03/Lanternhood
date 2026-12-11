"""Verify Samurai sheet registration and preview the character and PIXELFX together."""
import json
from math import atan2, degrees, hypot
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parents[1]/'assets/characters/samurai'
OUT=ROOT/'modular'
META=json.loads((OUT/'animation-and-equipment.json').read_text(encoding='utf-8'))
FX=json.loads((OUT/'skills/effects.json').read_text(encoding='utf-8'))['effects']
W,H=META['frameSize'].values()
GX,GY=META['groundAnchor'].values()
FACINGS=META['rowOrder']
HANDS=tuple(META['weapon'])
NAMES={'idle':'Idle','walk':'Walk','attack':'Twin Katana Slash','triple-slash':'Triple Slash',
       'death-mark':'Death Mark','cast':'Crimson Iaido Charge','crimson-iaido':'Crimson Iaido','death':'Death'}
LAYERS={}
PATTERNS={'body':META['bodySheetPattern'],**META['handWeaponSheetPatterns']}
for clip,definition in META['clips'].items():
    n=definition['framesPerDirection']
    assert len(definition['durationMs'])==n
    LAYERS[clip]={}
    for layer,pattern in PATTERNS.items():
        with Image.open(OUT/pattern.format(action=clip)) as sheet:
            assert sheet.mode=='RGBA' and sheet.size==(n*W,len(FACINGS)*H)
            LAYERS[clip][layer]={}
            for row,facing in enumerate(FACINGS):
                frames=[sheet.crop((i*W,row*H,(i+1)*W,(row+1)*H)) for i in range(n)]
                LAYERS[clip][layer][facing]=frames
                for i,frame in enumerate(frames):
                    left,top,right,bottom=frame.getbbox()
                    assert 0<left<right<W and 0<top<bottom<H,(clip,layer,row,i)
                    if layer in HANDS:
                        socket=definition['sockets'][facing][i][layer]['grip']
                        if socket:
                            x,y=socket.values()
                            assert frame.getpixel((x,y))[3],(clip,layer,facing,i)
                            body=LAYERS[clip]['body'][facing][i]
                            assert body.crop((x-2,y-2,x+3,y+3)).getbbox(),(clip,layer,facing,i,'body grip')
for facing in FACINGS:
    _,t,_,b=LAYERS['idle']['body'][facing][0].getbbox()
    assert b-t==META['visibleIdleHeightPx']==36

# Guard directions use the rendered tip, so these checks include raster snapping.
for hand,weapon in META['weapon'].items():
    with Image.open(OUT/weapon['file']) as blade:
        assert blade.width==32,(hand,blade.size)
for clip in ('idle','walk'):
    for facing,frames in META['clips'][clip]['sockets'].items():
        toward=1 if facing in ('se','ne') else -1
        rear=facing in ('nw','ne')
        for frame in frames:
            for hand in HANDS:
                entry=frame[hand]
                if entry.get('placementOverride'):
                    continue
                dx=(entry['tip']['x']-entry['grip']['x'])*toward
                dy=entry['tip']['y']-entry['grip']['y']
                pitch=degrees(atan2(-dy,abs(dx)))
                if rear:
                    assert dx>0 and dy<0,(clip,facing,hand,entry)
                elif hand=='main':
                    assert dx>0 and 15<=pitch<=25,(clip,facing,hand,pitch)
                else:
                    assert dx<0 and 60<=pitch<=75,(clip,facing,hand,pitch)

def start(definition,i):
    return sum(definition['durationMs'][:i])

for clip,effect in [('triple-slash','triple-slash-rings'),('crimson-iaido','iaido-z-slashes')]:
    spec=META['clips'][clip]
    times=[start(spec,i) for i in spec['impactIndices']]
    assert [t-times[0] for t in times]==FX[effect]['hitOffsetsMs']
assert META['clips']['attack']['impactHands']==['main','off']
assert sum(META['clips']['cast']['durationMs'])==2000
assert FX['iaido-kanji']['text']=='殺' and FX['iaido-kanji']['afterLastHit']
assert FX['iaido-afterimage']['positions']==[.18,.44,.7]
assert FX['triple-slash-rings']['groundFootprintPx']==[128,64]

FX_FRAMES={}
for fx,info in FX.items():
    fw,fh=info['frameSize'].values()
    cols=info['columns']
    FX_FRAMES[fx]={}
    with Image.open(OUT/'skills'/info['file']) as atlas:
        assert atlas.mode=='RGBA' and max(atlas.size)<=4096
        assert atlas.size==(fw*cols,fh*info['rowsPerDirection']*len(info['rowOrder']))
        for j,d in enumerate(info['rowOrder']):
            result=[]
            for i in range(info['frames']):
                x=i%cols*fw
                y=(j*info['rowsPerDirection']+i//cols)*fh
                image=atlas.crop((x,y,x+fw,y+fh))
                bounds=image.getchannel('A').point(lambda a:255 if a>=50 else 0).getbbox()
                if bounds:
                    assert bounds[0]>0 and bounds[1]>0 and bounds[2]<fw and bounds[3]<fh,(fx,i,d,bounds)
                result.append(image)
            if info['playback']=='once':
                assert not result[-1].getbbox(),fx
            FX_FRAMES[fx][d]=result

try:
    FONT=ImageFont.truetype('segoeuib.ttf',14)
except OSError:
    FONT=ImageFont.load_default(size=14)
with Image.open(ROOT.parents[1]/'monsters/crypt-skeleton/crypt-skeleton-idle-4dir.png') as skeleton:
    ENEMIES=[skeleton.crop((0,j*48,48,(j+1)*48)).convert('RGBA') for j in range(4)]
CARD=(302,196)

def blit(canvas,fx,t,where,facing):
    if t<0:return
    entry=FX[fx]
    sequence=FX_FRAMES[fx].get(facing) or FX_FRAMES[fx]['all']
    i=t//entry['durationMs'][0]
    if entry['playback']=='loop':
        i%=len(sequence)
    if i<len(sequence):
        ox,oy=entry['origin'].values()
        canvas.alpha_composite(sequence[i],(round(where[0])-ox,round(where[1])-oy))

def fx_line(canvas,t,source,target,facing):
    spec=FX['iaido-target-line']
    frame=FX_FRAMES['iaido-target-line']['all'][(t//spec['durationMs'][0])%spec['frames']]
    dx,dy=target[0]-source[0],target[1]-source[1]
    frame=frame.resize((round(hypot(dx,dy)),frame.height),Image.Resampling.NEAREST)
    frame=frame.rotate(-degrees(atan2(dy,dx)),resample=Image.Resampling.NEAREST,expand=True)
    canvas.alpha_composite(frame,(round((source[0]+target[0]-frame.width)/2),round((source[1]+target[1]-frame.height)/2)))

def choose_frame(spec,t):
    elapsed=t%sum(spec['durationMs']) if spec['playback']=='loop' else t
    for index,d in enumerate(spec['durationMs']):
        if elapsed<d:
            return index
        elapsed-=d
    return len(spec['durationMs'])-1

def grid(im,center,radius=2):
    d=ImageDraw.Draw(im)
    ox,oy=center
    for u in range(-radius,radius+1):
        for v in range(-radius,radius+1):
            x,y=ox+(u-v)*32,oy+(u+v)*16
            d.line([(x-32,y),(x,y-16),(x+32,y),(x,y+16),(x-32,y)],fill='#313c4f')

def actor(im,action,facing,index,pos,equipped=True):
    x,y=pos[0]-GX,pos[1]-GY
    im.alpha_composite(LAYERS[action]['body'][facing][index],(x,y))
    s=META['clips'][action]['sockets'][facing][index]
    if equipped:
        for hand in s['drawOrder']:
            im.alpha_composite(LAYERS[action][hand][facing][index],(x,y))
    return x,y,s

def scene(action,facing,t):
    im=Image.new('RGBA',CARD,'#21293a')
    d=ImageDraw.Draw(im)
    sx=-1 if facing in ('sw','nw') else 1
    sy=-1 if facing in ('nw','ne') else 1
    ox=108 if sx>0 else 193
    oy=123 if sy>0 else 142
    if action in ('idle','walk','death','triple-slash','passives'):
        ox,oy=151,132
    distance=90 if action in ('cast','crimson-iaido') else 46
    target=(ox+sx*distance,oy+sy*distance//2)
    hit=(target[0],target[1]-19)
    grid(im,(ox,oy),3)
    anim='idle' if action=='passives' else action
    spec=META['clips'][anim]
    index=choose_frame(spec,t)
    enemies=[target] if action in ('attack','death-mark','cast','crimson-iaido','passives') else []
    if action=='triple-slash':
        enemies=[(ox+37*sx,oy+14*sy),(ox-24*sx,oy-16*sy)]
    if action in ('death-mark','passives'):
        mark_time=t-start(spec,spec['releaseIndex']) if action=='death-mark' else t
        blit(im,'death-mark-seal',mark_time,target,facing)
    if action=='cast':
        blit(im,'iaido-charge-vortex',t,(ox,oy),facing)
        fx_line(im,t,(ox,oy),(target[0],target[1]),facing)
    px,py=ox,oy
    if action=='crimson-iaido':
        finisher_age=t-start(spec,spec['finisherIndex'])-spec['finisherDelayMs']
        blit(im,'iaido-ground-flash',finisher_age,target,facing)
        dash_time=start(spec,spec['dashIndex'])
        end=(target[0]-sx*22,target[1]-sy*11)
        if t>=dash_time:
            travel=min(1,(t-dash_time+24)/60)
            px=round(ox+(end[0]-ox)*travel)
            py=round(oy+(end[1]-oy)*travel)
            for i,k in enumerate(FX['iaido-afterimage']['positions']):
                if k<=travel:
                    blit(im,'iaido-afterimage',t-dash_time-16*i,
                         (ox+(end[0]-ox)*k,oy+(end[1]-oy)*k),facing)
    for pos in enemies:
        row=(FACINGS.index(facing)+2)%4
        im.alpha_composite(ENEMIES[row],(pos[0]-24,pos[1]-45))
    bx,by,sockets=actor(im,anim,facing,index,(px,py))
    if action=='attack':
        for cue,hand in zip(spec['impactIndices'],spec['impactHands'],strict=True):
            blit(im,'basic-slash-'+hand,t-start(spec,cue),hit,facing)
    if action=='triple-slash':
        blit(im,'triple-slash-rings',t-start(spec,spec['impactIndices'][0]),(ox,oy),facing)
        for cue in spec['impactIndices']:
            for pos in enemies:
                blit(im,'triple-cross-hit',t-start(spec,cue),(pos[0],pos[1]-18),facing)
    if action=='death-mark':
        blit(im,'death-mark-skull',mark_time,hit,facing)
    if action=='cast' and t>=start(spec,spec['chargePoseRange'][0]):
        for h in HANDS:
            point=sockets[h]['tip']
            blit(im,'iaido-blade-glint',t,(bx+point['x'],by+point['y']),facing)
    if action=='crimson-iaido':
        blit(im,'iaido-z-slashes',t-start(spec,spec['impactIndices'][0]),hit,facing)
        blit(im,'iaido-kanji',finisher_age,(target[0],target[1]-51),facing)
    if action=='passives':
        blit(im,'death-mark-skull',t,hit,facing)
        blit(im,'heartseeker-cut',t-320,hit,facing)
        for h in HANDS:
            point=sockets[h]['grip']
            blit(im,'rhythm-wrist-ribbons',round(t*1.55),(bx+point['x'],by+point['y']),facing)
    d.text((8,7),facing.upper(),font=FONT,fill='#abbdd4')
    return im.convert('RGB')

def banner(title,parts):
    w,h=parts[0].size
    im=Image.new('RGB',(w*len(parts),h+28),'#171e2b')
    ImageDraw.Draw(im).text((9,5),title,font=FONT,fill='#f1f5fa')
    for i,part in enumerate(parts):
        im.paste(part,(i*w,28))
    return im

turnaround=Image.new('RGB',(624,252),'#171e2b')
for row in range(2):
    row_parts=[]
    for face in FACINGS:
        im=Image.new('RGBA',(156,98),'#21293a')
        grid(im,(78,73),1)
        actor(im,'idle',face,0,(78,73),bool(row))
        ImageDraw.Draw(im).text((7,6),face.upper(),font=FONT,fill='#bac8da')
        row_parts.append(im.convert('RGB'))
    turnaround.paste(banner('Equipped · two independent grips' if row else 'Unarmed',row_parts),(0,row*126))
turnaround.resize((1248,504),Image.Resampling.NEAREST).save(ROOT/'samurai-turnaround.png')

pictures=[]
scenes=[*NAMES,'passives']
for action in scenes:
    span=sum(META['clips'][action]['durationMs']) if action in NAMES else 800
    tail=860 if action=='crimson-iaido' else 430 if action in ('idle','walk') else 570
    for t in range(0,span+tail,40):
        pictures.append(banner(NAMES.get(action,'Duelist’s Rhythm and Heartseeker'),
                         [scene(action,'se',t),scene(action,'ne',t)]))
pictures[0].save(ROOT/'samurai-animation-preview.gif',save_all=True,append_images=pictures[1:],duration=40,loop=0,optimize=True)

show=[('triple-slash',370),('death-mark',490),('cast',735),('crimson-iaido',420)]
review=Image.new('RGB',(CARD[0]*2,(CARD[1]+28)*2),'#171e2b')
for i,(name,t) in enumerate(show):
    review.paste(banner(NAMES[name],[scene(name,'se',t)]),((i%2)*CARD[0],(i//2)*(CARD[1]+28)))
review.save(ROOT/'samurai-effects-preview.png')

with ZipFile(ROOT/'samurai-sprite-kit.zip','w',ZIP_DEFLATED) as archive:
    for file in sorted(OUT.rglob('*')):
        if file.is_file():
            archive.write(file,file.relative_to(ROOT))
with ZipFile(ROOT/'samurai-sprite-kit.zip') as archive:
    assert archive.testzip() is None
    print('Verified',len(archive.namelist()),'kit files.')
print('Verified four 36 px idle silhouettes, 30 registered pose sheets, both grips, 3-hit cues, 2,000 ms charge and PIXELFX bounds.')
