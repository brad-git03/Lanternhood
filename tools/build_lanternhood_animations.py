"""Build the four-facing modular caster and Skeleton Warrior sprite sheets."""
import json
import math
from dataclasses import dataclass
from itertools import groupby
from pathlib import Path

from PIL import Image, ImageEnhance, ImageOps

from lanternhood_animation_spec import CLASSES

ROOT = Path(__file__).resolve().parents[1] / 'assets/characters'
SIZE = 64
ANCHOR = (32, 53)
DIRS = ('se', 'sw', 'nw', 'ne')
BASE_KEYS = ('step-a', 'pass', 'step-b', 'draw', 'release', 'fallen')
RITUAL_KEYS = ('lift', 'plant', 'retreat')
GEAR = {'druid':'livingwood-staff','necromancer':'soulbound-grimoire','cryomancer':'frostbound-staff'}


@dataclass(frozen=True)
class Beat:
    pose: str
    time: int
    angle: int = 0
    bob: int = 0
    lean: int = 0


MOTION = {
    'idle': [Beat('idle',240,15),Beat('idle',210,11,1),Beat('idle',220,14,2),Beat('idle',235,17,1)],
    'walk': [Beat('step-a',80,15),Beat('pass',76,20,1),Beat('pass',76,24,0,1),
             Beat('step-b',80,17),Beat('pass-b',76,21,1),Beat('pass-b',76,23,0,1)],
    'attack': [Beat('idle',85),Beat('draw',105,-17,1),Beat('release',62,58,0,1),
               Beat('release',75,71,0,1),Beat('draw',85,15,-1),Beat('idle',90)],
    'cast': [Beat('idle',100),Beat('draw',100,-12,1),Beat('draw',110,-7,2),
             Beat('release',65,51,0,1),Beat('release',80,64,-1),Beat('draw',85,9),Beat('idle',105)],
    'ground': [Beat('idle',100),Beat('lift',100,-18,1),Beat('lift',110,-6,1),
               Beat('plant',70,5,0,1),Beat('plant',95,7,-1),Beat('draw',85,0),Beat('idle',100)],
    'lift': [Beat('idle',105),Beat('draw',95,-10),Beat('lift',115,-21,1),
             Beat('lift',68,-6,1,1),Beat('lift',90,5,0),Beat('draw',95,10),Beat('idle',110)],
    'retreat': [Beat('idle',50),Beat('retreat',50,35,-1),Beat('retreat',50,61,0),
                Beat('retreat',50,75,1,-1),Beat('retreat',50,77,0,-1),Beat('retreat',50,65,-1,-1),
                Beat('plant',50,22,-1),Beat('idle',50)],
    'death': [Beat('idle',90),Beat('draw',90,16,-2),Beat('plant',100,32,-2),
              Beat('plant',95,56,-6),Beat('fallen',110,72,2),Beat('fallen',95,85,1),Beat('fallen',0,82)],
}

# Approximate glove centers in the authored silhouettes, front then rear.
HAND = {'idle':((.82,.63),(.86,.62)), 'step-a':((.86,.57),(.87,.60)),
        'pass':((.88,.59),(.87,.60)), 'step-b':((.86,.58),(.86,.60)),
        'pass-b':((.88,.59),(.87,.60)), 'draw':((.28,.51),(.88,.43)),
        'release':((.93,.51),(.93,.48)), 'lift':((.90,.34),(.90,.32)),
        'plant':((.78,.67),(.84,.68)), 'retreat':((.74,.63),(.80,.61)),
        'fallen':((.72,.82),(.68,.84))}
HEIGHT = {'plant':31,'retreat':34,'fallen':15}
CAST_MS = {'raise-skeleton':600,'army-of-the-dead':800,'absolute-zero':800}


def point(p):
    return {'x':p[0],'y':p[1]}


def rgba(path):
    with Image.open(path) as image:
        return image.convert('RGBA')


def crop(image):
    image.putalpha(image.getchannel('A').point(lambda a:255 if a>=165 else 0))
    bounds=image.getbbox()
    if not bounds:
        raise ValueError('Empty source pose')
    return image.crop(bounds)


def pose_rows(image,count):
    mask=image.getchannel('A').point(lambda a:255 if a>=165 else 0)
    active=(mask.crop((0,y,mask.width,y+1)).tobytes().count(255)>8 for y in range(mask.height))
    runs=[]; y=0
    for live,span in groupby(active):
        n=len(list(span))
        if live and n>image.height*.020:
            runs.append((y,y+n))
        y+=n
    if len(runs)!=count:
        raise ValueError(f'Need {count} pose rows, found {runs}')
    cuts=[0]+[(a[1]+b[0])//2 for a,b in zip(runs,runs[1:])]+[image.height]
    return [(a,b) for a,b in zip(cuts,cuts[1:])]


def source_pairs(image, keys):
    mid=image.width//2
    return {key:tuple(crop(image.crop((x0,a,x1,b))) for x0,x1 in ((0,mid),(mid,image.width)))
            for key,(a,b) in zip(keys,pose_rows(image,len(keys)))}


def read_keys(folder):
    main=source_pairs(rgba(folder/'source/animation-keys.png'),BASE_KEYS)
    main.update(source_pairs(rgba(folder/'source/ritual-keys.png'),RITUAL_KEYS))
    # Alternate which boot passes under the center without mirroring the hood.
    alternate=[]
    for passing in main['pass']:
        art=passing.copy()
        y=round(art.height*.83)
        art.paste(ImageOps.mirror(art.crop((0,y,art.width,art.height))),(0,y))
        alternate.append(art)
    main['pass-b']=tuple(alternate)
    reference=rgba(folder/'design-body-4dir.png')
    poses={}
    for row,facing in enumerate(DIRS):
        back=int(facing in ('nw','ne'))
        left=facing in ('sw','nw')
        poses[facing]={
            k:ImageOps.mirror(pair[back]) if left else pair[back]
            for k,pair in main.items()
        }
        poses[facing]['idle']=crop(reference.crop((0,row*64,64,(row+1)*64)))
    return poses


def position(body, height, facing, beat):
    back=int(facing in ('nw','ne'))
    left=facing in ('sw','nw')
    w=max(1,round(body.width*height/body.height))
    art=body.resize((w,height),Image.Resampling.NEAREST)
    fx,fy=HAND[beat.pose][back]
    fx=1-fx if left else fx
    # Stretch only the upper silhouette for small breathing and weight shifts.
    split=height-5
    moved=Image.new('RGBA',(w,height+beat.bob))
    moved.paste(art.crop((0,0,w,split)).resize((w,split+beat.bob),Image.Resampling.NEAREST))
    moved.paste(art.crop((0,split,w,height)),(0,split+beat.bob))
    art=moved
    dx=-1 if left else 1
    x,y=ANCHOR[0]-w//2+dx*beat.lean,ANCHOR[1]-art.height
    frame=Image.new('RGBA',(SIZE,SIZE))
    frame.paste(art,(x,y))
    return frame,(x+round((w-1)*fx),y+round((height-1)*fy)+beat.bob)


def staff_overlay(art,body,palm,facing,beat):
    left=facing in ('sw','nw')
    angle=(-1 if left else 1)*beat.angle
    if beat.pose=='idle' and not beat.angle:
        angle=-15 if left else 15
    if beat.pose=='release':
        # Aimed staffs follow the two diagonal axes rather than pointing to the same screen height.
        angle+=( -1 if left else 1)*(-3 if facing in ('nw','ne') else 48)
    if beat.pose=='fallen':
        palm=(palm[0]+(-5 if left else 5),ANCHOR[1]-3)
    art=ImageOps.mirror(art) if left else art
    px,py=art.width//2,round(art.height*.57)
    rad=math.radians(angle)
    c,s=math.cos(rad),math.sin(rad)
    x,y=palm
    transform=(c,s,px-c*x-s*y,-s,c,py+s*x-c*y)
    layer=art.transform((SIZE,SIZE),Image.Transform.AFFINE,transform,resample=Image.Resampling.NEAREST)
    # Above-body overlay with the glove drawn over the shaft at the attachment.
    if beat.pose!='fallen':
        for dy in range(-1,2):
            for dx in range(-1,2):
                rgba=body.getpixel((x+dx,y+dy))
                if rgba[3]:
                    layer.putpixel((x+dx,y+dy),rgba)
    tip_y=max(1, art.height//7)
    crown=art.crop((0,0,art.width,tip_y+2)).getbbox()
    tip_x=(crown[0]+crown[2]-1)//2
    tip=(round(x+(tip_x-px)*c+(py-tip_y)*s),
         round(y+(tip_x-px)*s-(py-tip_y)*c))
    return layer,palm,tip,angle


def book_overlay(closed,opened,facing,beat,family):
    left=facing in ('sw','nw')
    side=-1 if left else 1
    open_now=beat.pose in ('draw','release','lift','plant') and family not in ('death','retreat')
    art=opened if open_now else closed
    if left:
        art=ImageOps.mirror(art)
    if beat.pose=='fallen':
        x,y=ANCHOR[0]+side*18,ANCHOR[1]-7
        art=art.resize((art.width,max(2,art.height*2//3)),Image.Resampling.NEAREST)
    else:
        x=ANCHOR[0]+side*(16+min(4,max(0,beat.angle//13)) if open_now else 18)
        y=30-(3 if beat.pose=='lift' else 0)-beat.bob
        if family=='death':
            y+=0 if beat.pose=='idle' else 7 if beat.pose=='draw' else 12 if beat.bob>-5 else 16
    angle=-side*(beat.angle//7)
    art=art.rotate(angle,expand=True,resample=Image.Resampling.NEAREST)
    layer=Image.new('RGBA',(SIZE,SIZE))
    layer.paste(art,(x-art.width//2,y-art.height//2))
    return layer,(x,y),(x+side*(art.width//2-2),y-2),angle


def json_file(path,obj):
    path.write_text(json.dumps(obj,indent=2)+'\n',encoding='utf-8')


def compile_class(id,config):
    folder=ROOT/id
    out=folder/'modular'; out.mkdir(parents=True,exist_ok=True)
    poses=read_keys(folder)
    equipment=rgba(folder/'design-equipment.png')
    equipment.save(out/(GEAR[id]+'.png'))
    opened=None
    if id=='necromancer':
        opened=crop(rgba(folder/'source/grimoire-open.png'))
        opened=opened.resize((22,15),Image.Resampling.NEAREST)
        opened.save(out/'soulbound-grimoire-open.png')
    choices={name:name for name in ('idle','walk','attack','cast','death')}
    choices.update({skill:family for skill,(family,_) in config['skills'].items() if family})
    meta={'id':id,'name':id.title(),'role':'mage','frameSize':{'width':SIZE,'height':SIZE},
          'groundAnchor':point(ANCHOR),'rowOrder':list(DIRS),'bodySheetPattern':f'{id}-body-{{action}}-4dir.png',
          'weaponOverlaySheetPattern':f'{id}-equipment-{{action}}-4dir.png',
          'weapon':{'file':GEAR[id]+'.png','cuffPivot':point((equipment.width//2,round(equipment.height*.57))),
                    'headDirection':'up','includesGrippingHand':False},
          'effectsManifest':'skills/skill-effects.json','clips':{},'frames':{facing:{} for facing in DIRS}}
    if opened:
        meta['weapon'].update(openFile='soulbound-grimoire-open.png',floating=True)
    for action,family in choices.items():
        motion=MOTION[family]
        release={'attack':2,'cast':3,'ground':3,'lift':3}.get(family)
        clip={'framesPerDirection':len(motion),'durationMs':[b.time for b in motion],
              'playback':'hold-last' if family=='death' else 'loop' if family in ('idle','walk') else 'once'}
        if release is not None:
            clip['releaseIndex']=release
            if action in CAST_MS:
                original=clip['durationMs'][:release]
                adjusted=[round(ms*CAST_MS[action]/sum(original)) for ms in original]
                adjusted[-1]+=CAST_MS[action]-sum(adjusted)
                clip['durationMs'][:release]=adjusted
        if family=='retreat':
            clip.update(moveStartIndex=2,moveEndIndex=5,moveDistanceTiles=2)
        sheets=[Image.new('RGBA',(SIZE*len(motion),SIZE*4)) for _ in range(2)]
        for row,facing in enumerate(DIRS):
            sockets=[]
            for i,beat in enumerate(motion):
                body,palm=position(poses[facing][beat.pose],HEIGHT.get(beat.pose,36),facing,beat)
                if opened:
                    layer,grip,tip,angle=book_overlay(equipment,opened,facing,beat,family)
                else:
                    layer,grip,tip,angle=staff_overlay(equipment,body,palm,facing,beat)
                if id=='necromancer' and family=='retreat' and 1<=i<=6:
                    opacity=(.78,.55,.43,.43,.58,.8)[i-1]
                    alpha=body.getchannel('A').point(lambda a:round(a*opacity))
                    spectral=ImageOps.colorize(ImageOps.grayscale(body),'#211530','#c89cfa').convert('RGBA')
                    body=Image.blend(body,ImageEnhance.Color(spectral).enhance(1.16),.51)
                    body.putalpha(alpha)
                assert body.getbbox()[3]==ANCHOR[1],(id,action,facing,i)
                x0,y0,x1,y1=layer.getbbox()
                assert 0<x0<x1<SIZE and 0<y0<y1<SIZE,(id,action,facing,i,layer.getbbox())
                for sheet,frame in zip(sheets,(body,layer)):
                    sheet.paste(frame,(i*SIZE,row*SIZE))
                sockets.append({'x':grip[0],'y':grip[1],'angleDegrees':angle,'rightPalm':point(palm),
                                'equipmentTip':point(tip),'socketMode':'floating' if opened else 'held',
                                'spellOrigin':point(tip) if i==release else None})
            meta['frames'][facing][action]=sockets
        for sheet,field in zip(sheets,('bodySheetPattern','weaponOverlaySheetPattern')):
            sheet.save(out/meta[field].format(action=action))
        meta['clips'][action]=clip
    json_file(out/'animation-and-equipment.json',meta)


def summon():
    folder=ROOT/'necromancer'
    out=folder/'summons/skeleton-warrior'; out.mkdir(parents=True,exist_ok=True)
    image=rgba(folder/'source/skeleton-warrior-keys.png')
    names=('idle','step-a','step-b','ready','attack','fallen')
    keys=source_pairs(image,names)
    clips={
        'idle': ('loop',[('idle',230,0),('idle',205,1),('idle',230,0),('idle',205,-1)]),
        'walk': ('loop',[('step-a',86,0),('step-a',81,1),('step-b',86,0),('step-b',81,1)]),
        'attack': ('once',[('idle',105,0),('ready',140,1),('attack',105,0),('attack',80,-1),('idle',95,0)]),
        'death': ('hold-last',[('idle',90,0),('idle',85,-3),('fallen',95,3),('fallen',0,0)]),
    }
    meta={'id':'skeleton-warrior','name':'Skeleton Warrior','frameSize':{'width':SIZE,'height':SIZE},
          'groundAnchor':point(ANCHOR),'rowOrder':list(DIRS),'sheetPattern':'skeleton-warrior-{action}-4dir.png','clips':{}}
    for action,(playback,beats) in clips.items():
        sheet=Image.new('RGBA',(SIZE*len(beats),SIZE*4))
        for row,facing in enumerate(DIRS):
            for i,(key,_,dy) in enumerate(beats):
                art=keys[key][int(facing in ('nw','ne'))]
                height=(13 if key=='fallen' else 29)+dy
                art=art.resize((round(art.width*height/art.height),height),Image.Resampling.NEAREST)
                if facing in ('sw','nw'):
                    art=ImageOps.mirror(art)
                sheet.paste(art,(i*SIZE+ANCHOR[0]-art.width//2,row*SIZE+ANCHOR[1]-height))
        sheet.save(out/meta['sheetPattern'].format(action=action))
        meta['clips'][action]={'framesPerDirection':len(beats),'durationMs':[b[1] for b in beats],'playback':playback,
                               **({'impactIndex':2} if action=='attack' else {})}
    json_file(out/'animation.json',meta)


if __name__=='__main__':
    for id,config in CLASSES.items():
        compile_class(id,config)
    summon()
