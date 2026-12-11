"""Pack native-scale Samurai body and two independently aimed katana overlays."""
import argparse
import json
from math import atan2, cos, degrees, isfinite, pi, radians, sin
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1] / 'assets/characters/samurai'
SOURCE = ROOT / 'source'
OUT = ROOT / 'modular'
OUT.mkdir(parents=True, exist_ok=True)
W, H = 128, 96
GROUND = (64, 66)
FACINGS = ('se', 'sw', 'nw', 'ne')
HANDS = ('main', 'off')
KATANA_WIDTH = 32
RASTER_SCALE = 3
# Source atlas row, height at native scale, and marked pelvis and right/left hand centers.
ART = {
    'guard': ('combat-poses', 0, 36, ((229,(310,310),(128,229)), (651,(742,309),(565,229)))),
    'coil': ('combat-poses', 1, 33, ((216,(245,766),(281,755)), (651,(719,752),(696,722)))),
    'upper': ('combat-poses', 2, 35, ((221,(183,1150),(363,1067)), (640,(565,1157),(796,1055)))),
    'settle': ('combat-poses', 3, 34, ((216,(159,1623),(355,1515)), (649,(560,1618),(775,1503)))),
    'cut-low': ('skill-poses', 0, 36, ((224,(333,375),(126,212)), (655,(766,372),(561,228)))),
    'cut-high': ('skill-poses', 1, 35, ((226,(121,764),(365,676)), (655,(562,763),(801,659)))),
    'wide': ('skill-poses', 2, 35, ((222,(376,1138),(154,1195)), (655,(786,1129),(559,1194)))),
    'dash': ('skill-poses', 3, 32, ((221,(207,1651),(153,1637)), (653,(587,1633),(602,1611)))),
    'walk-a': ('walk-death-poses', 0, 36, ((222,(307,305),(132,228)), (657,(740,305),(566,228)))),
    'walk-b': ('walk-death-poses', 1, 35, ((223,(278,750),(246,761)), (658,(714,754),(686,720)))),
    'kneel': ('walk-death-poses', 2, 32, ((217,(177,1153),(356,1063)), (643,(563,1180),(780,1061)))),
    'fallen': ('walk-death-poses', 3, 19, ((218,None,None), (649,None,None))),
    'walk-c': ('alternate-walk-poses', 0, 36, ((423,(504,318),(316,232)), (1128,(1218,323),(1026,233)))),
    'walk-d': ('alternate-walk-poses', 1, 35, ((425,(503,811),(312,734)), (1127,(1220,815),(1029,735)))),
}
# Each frame uses a body key, a whole-pose offset, and its display time.
MAIN = [('guard',0,0,90),('coil',-2,0,100),('wide',-1,0,60),('cut-low',4,1,55),
        ('cut-low',3,1,72),('wide',1,0,74),('guard',0,0,100)]
OFF = [('guard',0,0,90),('wide',-1,0,100),('coil',-1,0,60),('cut-high',4,-1,55),
       ('upper',3,0,72),('settle',1,0,74),('guard',0,0,100)]
CAST = [('guard',0,0,115),('coil',-1,0,135),('coil',-1,0,350),('dash',-1,0,350),
        ('coil',-1,0,350),('dash',-1,0,350),('coil',-1,0,350)]
CLIPS = {
    'idle': [('guard',0,0,220),('guard',0,-1,200),('guard',0,-1,200),('guard',0,0,220)],
    'walk': [('walk-a',0,0,82),('walk-b',0,-1,75),('walk-b',0,0,62),
             ('walk-c',0,0,82),('walk-d',0,-1,75),('walk-d',0,0,62)],
    'attack': MAIN + OFF[1:],
    'attack-main': MAIN,
    'attack-off': OFF,
    'triple-slash': [('guard',0,0,80),('wide',-1,0,85),('cut-low',1,0,55),('wide',1,0,45),
                     ('cut-high',0,-1,55),('wide',0,0,45),('cut-low',1,0,55),('upper',0,0,82),('guard',0,0,110)],
    'death-mark': [('guard',0,0,95),('coil',-2,0,115),('wide',-1,0,70),('cut-high',1,0,70),
                   ('upper',1,0,90),('settle',0,0,90),('guard',0,0,90)],
    'cast': CAST,
    'crimson-iaido': [('coil',-1,0,40),('dash',2,-3,60),('cut-low',5,0,90),('cut-high',5,-1,90),
                      ('wide',5,0,64),('settle',2,0,105),('guard',0,0,115)],
    'death': [('guard',0,0,70),('coil',-1,1,85),('kneel',0,0,110),('kneel',0,2,110),
              ('fallen',1,0,115),('fallen',1,0,0)],
}
CUES = {
    'attack': {'impactIndices':[3,9],'impactHands':['main','off']},
    'attack-main': {'impactIndex':3,'impactHand':'main'},
    'attack-off': {'impactIndex':3,'impactHand':'off'},
    'triple-slash': {'impactIndices':[2,4,6],'impactHands':['main','off','main'],'spinFacingOffsets':[0,0,0,1,2,3,0,0,0]},
    'death-mark': {'releaseIndex':3,'releaseHand':'off'},
    'cast': {'nominalLengthMs':2000,'castSpeedScales':True,'chargePoseRange':[2,6],'pairedReleaseClip':'crimson-iaido'},
    'crimson-iaido': {'dashIndex':1,'impactIndices':[2,3,4],'impactHands':['main','off','both'],'finisherIndex':4,'finisherDelayMs':45},
}
# Angles are relative to an east-facing source pose. The west rows mirror on the body anchor.
FRONT_ANGLES = {
    'guard':(-.34,-1.93),'walk-a':(-.32,-1.94),'walk-b':(-.32,-1.98),'walk-c':(-.32,-1.95),'walk-d':(-.32,-1.99),
    'coil':(2.94,-2.93),'wide':(.36,-2.55),'dash':(3.0,-2.89),
    'cut-low':(.48,-2.25),'cut-high':(2.81,-.50),'upper':(2.81,-.35),'settle':(2.9,-.18),
    'kneel':(.40,-.4),
}
BACK_ANGLES = {
    'guard':(-.63,-.88),'walk-a':(-.61,-.89),'walk-b':(-.65,-.94),'walk-c':(-.61,-.9),'walk-d':(-.66,-.93),
    'coil':(2.93,-2.9),'wide':(-.39,-2.47),'dash':(3.06,-2.91),
    'cut-low':(-.53,-2.20),'cut-high':(2.90,-.81),'upper':(2.8,-.56),'settle':(2.95,-.44),
    'kneel':(.40,-.4),
}

# The striking blade travels through the windup, contact and follow-through.
# The guard blade resets separately so the two slashes read as distinct beats.
ATTACK_ANGLES = {
    'attack-main': (
        [(.34,-2.22),(-1.55,-2.22),(-.78,-2.28),(.48,-2.25),(.64,-2.24),(.54,-2.24),(.34,-2.22)],
        [(-.54,-2.27),(-1.97,-2.27),(-1.16,-2.25),(-.53,-2.2),(-.21,-2.22),(-.38,-2.24),(-.54,-2.27)],
    ),
    'attack-off': (
        [(.34,-2.22),(.58,-2.0),(2.58,-1.24),(2.81,-.5),(2.54,-.28),(2.26,-1.09),(.34,-2.22)],
        [(-.54,-2.27),(.42,-2.13),(2.58,-1.48),(2.9,-.81),(2.6,-.59),(2.26,-1.1),(-.54,-2.27)],
    ),
}


def read_alignment(path):
    if path is None:
        return {}
    document = json.loads(path.read_text(encoding='utf-8-sig'))
    if not isinstance(document,dict) or document.get('version') != 1 or document.get('character') != 'samurai':
        raise ValueError('Expected a Samurai alignment export (version 1).')
    entries = document.get('frames')
    if not isinstance(entries,list):
        raise ValueError('The alignment export needs a frames array.')
    result = {}
    for entry in entries:
        if not isinstance(entry,dict):
            raise ValueError('Invalid Samurai placement entry.')
        clip, facing, index, hand = (entry.get(key) for key in ('clip','facing','frame','hand'))
        if not isinstance(clip,str) or clip not in CLIPS or facing not in FACINGS or hand not in HANDS:
            raise ValueError(f'Invalid Samurai clip, facing or hand: {clip}, {facing}, {hand}.')
        if type(index) is not int or not 0 <= index < len(CLIPS[clip]) or clip=='death' and index>=2:
            raise ValueError(f'Invalid attached frame: {clip} {index}.')
        x,y,angle = (entry.get(name) for name in ('x','y','rotationDeg'))
        if (type(x) is not int or type(y) is not int or not 2 <= x < W-2 or not 2 <= y < H-2
            or type(angle) not in (int,float) or not isfinite(angle) or not -360 <= angle <= 360
            or entry.get('depth') not in ('auto','front')):
            raise ValueError(f'Invalid Samurai placement: {clip} {facing} frame {index+1}.')
        key = (clip,facing,index,hand)
        if key in result:
            raise ValueError(f'Duplicate Samurai placement: {key}.')
        result[key] = entry
    return result


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--alignment',type=Path,help='JSON exported from the Samurai alignment editor')
parser.add_argument('--check',action='store_true',help='Validate and render placements without writing files')
args = parser.parse_args()
default_alignment = SOURCE / 'samurai-alignment.json'
ALIGNMENT = read_alignment(args.alignment or (default_alignment if default_alignment.exists() else None))


def alignment_for(clip, facing, index, hand):
    entry = ALIGNMENT.get((clip, facing, index, hand))
    if entry is not None:
        return entry
    transition = len(MAIN) - 1
    if clip == 'attack-main':
        return ALIGNMENT.get(('attack', facing, index, hand))
    if clip == 'attack-off':
        return ALIGNMENT.get(('attack', facing, transition + index, hand))
    if clip == 'attack':
        subclip = 'attack-main' if index <= transition else 'attack-off'
        subindex = index if index <= transition else index - transition
        return ALIGNMENT.get((subclip, facing, subindex, hand))
    return None


def rgba(name):
    with Image.open(SOURCE/(name+'.png')) as im:
        return im.convert('RGBA')

def solid(im):
    im.putalpha(im.getchannel('A').point(lambda a:255 if a>=158 else 0))
    return im

def point(pair):
    return dict(zip(('x','y'),pair,strict=True))

def pose(key, back):
    name,row,height,pins=ART[key]
    original=atlases[name]
    rows=2 if name=='alternate-walk-poses' else 4
    x=round(original.width/2) if back else 0
    y=round(row*original.height/rows)
    im=solid(original.crop((x,y,original.width if back else round(original.width/2),round((row+1)*original.height/rows))))
    mask=im.getchannel('A')
    pixels=mask.tobytes()
    xs=[i for i in range(mask.width) if pixels[i::mask.width].count(255)>=10]
    ys=[i for i in range(mask.height) if pixels[i*mask.width:(i+1)*mask.width].count(255)>=10]
    left,top,right,bottom=min(xs),min(ys),max(xs)+1,max(ys)+1
    im=im.crop((left,top,right,bottom))
    width=round(im.width*height/im.height)
    scale=(width/im.width,height/im.height)
    center,main,off=pins[back]
    local=[None if g is None else (round((g[0]-x-left)*scale[0]),round((g[1]-y-top)*scale[1])) for g in (main,off)]
    return im.resize((width,height),Image.Resampling.NEAREST), round((center-x-left)*scale[0]),local

def pack(rows):
    atlas=Image.new('RGBA',(W*len(rows[0]),H*len(rows)))
    for y,row in enumerate(rows):
        for x,cell in enumerate(row):
            atlas.paste(cell,(x*W,y*H))
    return atlas

def katana_layer(sword,grip,angle,body,hand,hidden=False,dropped=False):
    tx,ty=grip
    px,py=pivots[hand]
    co,si=cos(angle),sin(angle)
    # Resolve thin, rotated edges by pixel coverage. Export binary alpha so the
    # steel stays crisp with nearest-neighbour sampling in Phaser.
    scale=RASTER_SCALE
    rotated=sword.transform((W*scale,H*scale),Image.Transform.AFFINE,(
        co,si,scale*(px-co*tx-si*ty),-si,co,scale*(py+si*tx-co*ty),
    ),resample=Image.Resampling.NEAREST)
    art=rotated.resize((W,H),Image.Resampling.BOX)
    art.putalpha(art.getchannel('A').point(lambda value: 255 if value >= 112 else 0))
    if hidden:
        art.paste((0,0,0,0),mask=body.getchannel('A'))
    if not dropped:
        draw=ImageDraw.Draw(art)
        draw.rectangle((tx-1,ty-2,tx+1,ty+1),fill='#211b26')
        draw.line((tx-1,ty-1,tx+1,ty-1),fill='#665a5a' if hand=='main' else '#595565')
        draw.point((tx,ty-2),fill='#a28a81')
    a,b=tips[hand]
    return art,(round(tx+(a-px)*co-(b-py)*si),round(ty+(a-px)*si+(b-py)*co))

def frame(clip,facing,index,key,dx,dy):
    spin=CUES.get(clip,{}).get('spinFacingOffsets')
    art_facing=(facing+(spin[index] if spin else 0))%4
    back=art_facing>=2
    flip=art_facing in (1,2)
    base,hips,local_grips=poses[key,back]
    x,y=GROUND[0]-hips+dx,GROUND[1]+1-base.height+dy
    body=Image.new('RGBA',(W,H))
    body.paste(base,(x,y))
    if clip=='idle' and dy:
        boots=base.crop((0,base.height-8,base.width,base.height))
        body.paste(boots,(x,GROUND[1]+1-boots.height))
    grips=[] if key=='fallen' else [(x+g[0],y+g[1]) for g in local_grips]
    dropped=clip=='death' and index>=2
    angles=(BACK_ANGLES if back else FRONT_ANGLES).get(key)
    attack_clip = clip
    attack_index = index
    if clip == 'attack':
        attack_clip = 'attack-main' if index < len(MAIN) else 'attack-off'
        if attack_clip == 'attack-off':
            attack_index -= len(MAIN) - 1
    if key != 'guard' and attack_clip in ATTACK_ANGLES:
        angles=ATTACK_ANGLES[attack_clip][back][attack_index]
    if dropped:
        grips=[(GROUND[0]-16,GROUND[1]+3),(GROUND[0]+16,GROUND[1]+6)]
        angles=(.13,2.99)
    if clip=='cast' and index>=2:
        angles=(angles[0]+(.08 if index%2 else 0), angles[1]-(.065 if index%2 else 0))
    swords={}
    sockets={'artFacing':FACINGS[art_facing]}
    for hand,grip,angle in zip(HANDS,grips,angles,strict=True):
        override=alignment_for(clip,FACINGS[facing],index,hand)
        hidden=back and not dropped and not (override and override['depth']=='front')
        if override:
            x,y=override['x'],override['y']
            grip=(W-1-x if flip else x,y)
            screen_angle=radians(override['rotationDeg'])
            angle=pi-screen_angle if flip else screen_angle
        layer,tip=katana_layer(blades[hand],grip,angle,body,hand,hidden=hidden,dropped=dropped)
        if flip:
            layer=ImageOps.mirror(layer)
            grip=(W-1-grip[0],grip[1])
            tip=(W-1-tip[0],tip[1])
        swords[hand]=layer
        sockets[hand]={'grip':None if dropped else point(grip),'tip':point(tip),'weaponDropped':dropped,
                       'angleRadians':round(atan2(tip[1]-grip[1],tip[0]-grip[0]),4),
                       'rotationDeg':round(degrees(pi-angle if flip else angle),4),
                       'depth':'front' if override and override['depth']=='front' else 'auto',
                       'placementOverride': override is not None}
    if flip:
        body=ImageOps.mirror(body)
    order=('off','main') if key not in ('cut-high','upper','settle') else ('main','off')
    sockets['drawOrder']=order
    assert all((box:=image.getbbox()) and box[0]>0 and box[1]>0 and box[2]<W and box[3]<H
               for image in (body,*swords.values())),(clip,FACINGS[facing],index)
    return body,swords,sockets

atlases={name:rgba(name) for name in {entry[0] for entry in ART.values()}}
poses={(k,b):pose(k,b) for k in ART for b in (False,True)}
raw=rgba('twin-katanas')
blades={}
pivots={}
tips={}
for i,hand in enumerate(HANDS):
    part=solid(raw.crop((0,i*raw.height//2,raw.width,(i+1)*raw.height//2)))
    native=part.crop(part.getbbox()).resize((43,9),Image.Resampling.NEAREST)
    part=Image.new('RGBA',(KATANA_WIDTH,native.height))
    # Preserve the grip and tsuba at native scale, shorten the cutting edge only.
    blade_start=11
    part.paste(native.crop((0,0,blade_start,native.height)),(0,0))
    edge=native.crop((blade_start,0,native.width,native.height))
    part.paste(edge.resize((KATANA_WIDTH-blade_start,native.height),Image.Resampling.NEAREST),(blade_start,0))
    hilt=[y for y in range(part.height) if part.getpixel((4,y))[3]]
    pivots[hand]=(4,round(sum(hilt)/len(hilt)))
    tips[hand]=max(((x,y) for x in range(part.width) for y in range(part.height) if part.getpixel((x,y))[3]),key=lambda xy:xy[0])
    blades[hand]=part.resize((part.width*RASTER_SCALE,part.height*RASTER_SCALE),Image.Resampling.NEAREST)

manifest={
    'id':'samurai','name':'Samurai','role':'melee','rangeTiles':1.5,'groundAnchor':point(GROUND),
    'frameSize':{'width':W,'height':H}, 'visibleIdleHeightPx':36,'rowOrder':FACINGS,
    'bodySheetPattern':'samurai-body-{action}-4dir.png',
    'handWeaponSheetPatterns':{h:f'samurai-{h}-hand-katana-{{action}}-4dir.png' for h in HANDS},
    'weapon':{h:{'file':f'{h}-long-katana.png','pivot':point(pivots[h]),'tip':point(tips[h])} for h in HANDS},
    'alternateBasic':{'clips':['attack-main','attack-off'],'switchAfter':'resolved basic strike','combinedPreview':'attack'},
    'effectsManifest':'skills/effects.json',
    'skills':{
        'triple-slash':{'effects':['triple-slash-rings','triple-cross-hit'],'hitOffsetsMs':[0,100,200],'footprintTiles':[2,2]},
        'death-mark':{'effects':['death-mark-seal','death-mark-skull'],'durationMs':5500,'intendedCombat':'armor reduction, physical damage amplification'},
        'crimson-iaido':{'chargeEffects':['iaido-charge-vortex','iaido-blade-glint','iaido-target-line'],
                         'releaseEffects':['iaido-afterimage','iaido-z-slashes','iaido-ground-flash','iaido-kanji'],
                         'chargeMs':2000,'hitOffsetsMs':[0,90,180],'bonusAgainstDeathMarked':True},
        'duelists-rhythm':{'effect':'rhythm-wrist-ribbons','maxStacks':5,'trigger':'each basic or skill hit','intendedCombat':'attack speed and crit chance'},
        'heartseeker':{'effect':'heartseeker-cut','effectTrigger':'critical hit on Death-Marked enemy','lowHpThreshold':.5,
                       'intendedCombat':'bonus critical damage and partial armor ignore against marked or low-HP enemies'},
    },
    'clips':{},
}
prepared = {
    clip: [[frame(clip, facing, i, *entry[:3]) for i,entry in enumerate(timeline)] for facing in range(4)]
    for clip,timeline in CLIPS.items()
}
if not args.check:
    for hand,blade in blades.items():
        native=blade.resize((KATANA_WIDTH,blade.height//RASTER_SCALE),Image.Resampling.NEAREST)
        native.save(OUT/f'{hand}-long-katana.png')
dash_silhouette={}
for clip,timeline in CLIPS.items():
    rows = prepared[clip]
    if not args.check:
        pack([[f[0] for f in row] for row in rows]).save(OUT/manifest['bodySheetPattern'].format(action=clip))
        for hand,pattern in manifest['handWeaponSheetPatterns'].items():
            pack([[f[1][hand] for f in row] for row in rows]).save(OUT/pattern.format(action=clip))
    manifest['clips'][clip]={
        'framesPerDirection':len(timeline),'durationMs':[f[3] for f in timeline],
        'playback':'loop' if clip in ('idle','walk') else 'hold-last' if clip=='death' else 'once',
        **CUES.get(clip,{}),
        'sockets':{name:[f[2] for f in row] for name,row in zip(FACINGS,rows,strict=True)},
    }
    if clip=='crimson-iaido':
        for name,row in zip(FACINGS,rows,strict=True):
            body,gear,meta=row[CUES[clip]['dashIndex']]
            art=body.copy()
            for hand in meta['drawOrder']:
                art.alpha_composite(gear[hand])
            pixels=art.load()
            dash_silhouette[name]=[]
            for y in range(H):
                for x in range(W):
                    r,g,b,a=pixels[x,y]
                    if a:
                        dash_silhouette[name].append([x-GROUND[0],y-GROUND[1],max(r,g,b)])

if args.check:
    print('Verified', len(ALIGNMENT), 'Samurai placements across', len(CLIPS), 'clips.')
else:
    (OUT/'animation-and-equipment.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
    (SOURCE/'dash-silhouette.json').write_text(json.dumps(dash_silhouette,separators=(',',':'))+'\n',encoding='utf-8')
    print('Packed',len(CLIPS),'Samurai clips with unarmed, main-hand and off-hand sheets.')


