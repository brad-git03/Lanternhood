"""Pack Alchemist poses, modular brass cradle and held flasks for the 2:1 game."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1] / 'assets/characters/alchemist'
OUT = ROOT / 'modular'
SKILLS = OUT / 'skills'
W, H = 64, 64
FLOOR = (32, 51)
FACINGS = ('se', 'sw', 'nw', 'ne')
SOURCES = {key: Image.open(ROOT / 'source' / name).convert('RGBA') for key, name in {
    'cast': 'cast-poses.png', 'walk': 'walk-death-poses.png', 'transition': 'transition-poses.png',
}.items()}
# The marker pairs are pelvis x and right palm in source atlas coordinates.
POSES = {
    'ready': ('cast', (30, 445), 36, ((222, (319,294)), (641, (748,294)))),
    'draw': ('cast', (460, 890), 35, ((227, (109,659)), (653, (543,668)))),
    'high': ('transition', (30, 505), 36, ((243, (136,186)), (758, (611,207)))),
    'release': ('cast', (900, 1310), 36, ((218, (351,1040)), (646, (795,1032)))),
    'reach': ('transition', (527, 998), 35, ((235, (424,714)), (748, (923,700)))),
    'follow': ('cast', (1350, 1774), 35, ((221, (326,1627)), (652, (772,1624)))),
    'step-a': ('walk', (35, 450), 36, ((223, (302,289)), (651, (724,306)))),
    'pass-a': ('walk', (465, 890), 36, ((221, (286,713)), (656, (734,732)))),
    'step-b': ('walk', (905, 1300), 35, ((215, (295,1145)), (653, (730,1164)))),
    'pass-b': ('transition', (1018, 1505), 36, ((235, (369,1313)), (754, (865,1314)))),
    'kneel': ('walk', (1310, 1608), 25, ((214, None), (648, None))),
    'fallen': ('walk', (1610, 1774), 14, ((214, None), (648, None))),
}
# y offsets are one-pixel settling or breathing motions. x offsets are in-place weight transfers.
IDLE = [('ready',0,0,225),('ready',0,-1,180),('ready',0,-1,195),('ready',0,0,215)]
WALK = [('step-a',0,0,80),('pass-a',0,-1,85),('pass-a',0,0,65),
        ('step-b',0,0,80),('pass-b',0,-1,85),('pass-b',0,0,65)]
ATTACK = [
    ('ready',0,0,95),('draw',-2,0,90),('high',-2,0,80),('release',1,0,55),
    ('reach',1,0,65),('follow',0,1,90),('ready',0,0,100),
]
CAST = [
    ('ready',0,0,100),('draw',-1,0,85),('draw',-2,0,100),('high',-2,0,105),
    ('release',1,0,55),('reach',1,0,65),('follow',0,1,100),('ready',0,0,105),
]
DEATH = [
    ('ready',0,0,75),('follow',-1,1,85),('kneel',-1,0,110),('kneel',0,1,95),
    ('fallen',1,1,120),('fallen',1,1,0),
]
CLIPS = {
    'idle': (IDLE, None, 'basic'),
    'walk': (WALK, None, 'basic'),
    'attack': (ATTACK, 3, 'basic'),
    'cast': (CAST, 4, 'miasma'),
    'miasma-pool': (CAST, 4, 'miasma'),
    'tonic-toss': (CAST[:-2]+[('ready',0,0,105)], 4, 'tonic'),
    'volatile-flask': (CAST[:3]+[('high',-3,0,150)]+CAST[4:], 4, 'volatile'),
    'death': (DEATH, None, 'basic'),
}


def point(xy):
    return None if xy is None else dict(zip(('x','y'), xy, strict=True))


def crop_pose(key, back):
    source, (top,bottom), height, markers = POSES[key]
    im = SOURCES[source]
    col = im.width // 2 if back else 0
    trimmed = im.crop((col,top,im.width if back else im.width//2,bottom))
    threshold = 185 if source == 'transition' else 155
    mask = trimmed.getchannel('A').point(lambda v: 255 if v >= threshold else 0)
    trimmed.putalpha(mask)
    data = mask.tobytes()
    xs = [i for i in range(mask.width) if data[i::mask.width].count(255) >= 10]
    ys = [i for i in range(mask.height) if data[i*mask.width:(i+1)*mask.width].count(255) >= 10]
    box = (min(xs),min(ys),max(xs)+1,max(ys)+1)
    trimmed = trimmed.crop(box)
    width = round(trimmed.width * height / trimmed.height)
    art = trimmed.resize((width,height),Image.Resampling.NEAREST)
    pelvis,palm = markers[back]
    scale = (width/trimmed.width,height/trimmed.height)
    def coord(x,y):
        return round((x-col-box[0])*scale[0]),round((y-top-box[1])*scale[1])
    return art, coord(pelvis,top)[0], coord(*palm) if palm else None


def sheet(rows):
    im = Image.new('RGBA',(len(rows[0])*W,len(rows)*H))
    for j,row in enumerate(rows):
        for i,image in enumerate(row):
            im.paste(image,(i*W,j*H))
    return im


def held_art(kind):
    fx = effect_manifest['effects'][kind+'-flask']
    x,y = fx['origin'].values()
    with Image.open(SKILLS / fx['file']) as im:
        flask = im.crop((x-5,y-10,x+6,y+6)).resize((7,10),Image.Resampling.NEAREST)
    flask.putalpha(flask.getchannel('A').point(lambda alpha: 255 if alpha > 190 else 0))
    art = Image.new('RGBA',(9,13))
    art.alpha_composite(flask,(1,1))
    draw = ImageDraw.Draw(art)
    # The brass sling-cradle's cup and sides run beneath the vial while it is held.
    draw.line([(1,6),(1,9),(3,11),(6,11),(7,9),(7,6)],fill='#211922')
    draw.line([(2,7),(2,9),(4,10),(6,9),(6,7)],fill='#9d623a')
    draw.point((2,7),fill='#e4ae66')
    draw.point((6,7),fill='#d7974e')
    return art


def build_frame(action, facing, index, key, dx, dy, release, kind):
    back = facing >= 2
    mirrored = facing in (1,2)
    art,center,palm = poses[key,back]
    x,y = FLOOR[0]-center+dx,FLOOR[1]+1-art.height+dy
    body = Image.new('RGBA',(W,H))
    body.paste(art,(x,y))
    grip = None if palm is None else (x+palm[0],y+palm[1])
    if action=='idle' and dy:
        # Keep shoe contact on the same plane during a one-pixel breath.
        strip=art.crop((0,art.height-8,art.width,art.height))
        body.paste(strip,(x,FLOOR[1]+1-strip.height))
    weapon = Image.new('RGBA',(W,H))
    # A spent flask leaves on release. The hand returns to a loaded guard on the last pose.
    rearmed = release is not None and index == len(CLIPS[action][0]) - 1
    held = grip is not None and (index < release or rearmed if release is not None else action != 'death' or index == 0)
    if held:
        hx,hy=grip
        weapon.alpha_composite(flasks[kind],(hx-3,hy-8))
        draw=ImageDraw.Draw(weapon)
        # Put the fingers across the cradle so the vial rests inside a closed glove.
        draw.line((hx-1,hy,hx+2,hy),fill='#20191d')
        draw.line((hx-1,hy-1,hx+1,hy-1),fill='#765949')
        draw.point((hx,hy-2),fill='#9e7962')
    if mirrored:
        body,weapon=ImageOps.mirror(body),ImageOps.mirror(weapon)
        if grip is not None:
            grip=(W-1-grip[0],grip[1])
    return body,weapon, {
        'rightPalm':point(grip), 'heldFlask':kind if held else None,
        'spellOrigin':point(grip) if index==release else None,
    }


effect_manifest = json.loads((SKILLS / 'effects.json').read_text(encoding='utf-8'))
poses = {(pose,back):crop_pose(pose,back) for pose in POSES for back in (False,True)}
flasks = {kind:held_art(kind) for kind in ('basic','miasma','tonic','volatile')}
for kind,art in flasks.items():
    art.save(OUT/f'alchemist-stowed-{kind}-flask.png')

manifest = {
    'id':'alchemist', 'name':'Alchemist', 'role':'ranged',
    'frameSize':{'width':W,'height':H}, 'groundAnchor':point(FLOOR), 'rowOrder':FACINGS,
    'bodySheetPattern':'alchemist-body-{action}-4dir.png',
    'weaponSheetPattern':'alchemist-hand-flask-{action}-4dir.png',
    'weapon':{'id':'brass-sling-cradle','heldSpritePattern':'alchemist-stowed-{kind}-flask.png'},
    'effectsManifest':'skills/effects.json',
    'projectileArc':{'type':'parabolic','peakPx':32,'spawnFrom':'spellOrigin','visualInFlight':'corked flask'},
    'skillEffects':{
        'attack':{'projectile':'basic-flask','contact':['basic-splash']},
        'miasma-pool':{'projectile':'miasma-flask','contact':['miasma-shatter','miasma-pool'],'footprintTiles':[3,3],
                       'intendedCombat':['poison damage over time','lower enemy defense']},
        'tonic-toss':{'projectile':'tonic-flask','contact':['tonic-burst'],'target':'lowest-HP ally',
                      'intendedCombat':['heal','cleanse debuffs']},
        'volatile-flask':{'projectile':'volatile-flask','contact':['volatile-impact'],'target':'single enemy',
                          'impactHitOffsetsMs':effect_manifest['effects']['volatile-impact']['hitOffsetsMs'],
                          'intendedCombat':['five INT-based hits with armor-dependent bonus','brief knockback and stagger']},
        'volatile-brew':{'effect':'volatile-brew','trigger':'enemy dies while poisoned or debuffed','radius':'adjacent foes'},
        'alchemical-haste':{'effect':'alchemical-haste','trigger':'every third skill cast','buffs':['cast speed','attack speed']},
    },
    'clips':{},
}

for action,(timeline,release,kind) in CLIPS.items():
    rows=[[build_frame(action, face, i, key, dx,dy,release,kind)
           for i,(key,dx,dy,_) in enumerate(timeline)] for face in range(4)]
    sheet([[f[0] for f in row] for row in rows]).save(OUT/manifest['bodySheetPattern'].format(action=action))
    sheet([[f[1] for f in row] for row in rows]).save(OUT/manifest['weaponSheetPattern'].format(action=action))
    val = {'framesPerDirection':len(timeline),'durationMs':[f[3] for f in timeline],
           'playback':'hold-last' if action=='death' else 'loop' if action in ('idle','walk') else 'once',
           'sockets':{face:[f[2] for f in row] for face,row in zip(FACINGS,rows,strict=True)}}
    if release is not None:
        val['releaseIndex']=release
        val['rearmIndex']=len(timeline)-1
    manifest['clips'][action]=val

(OUT/'animation-and-equipment.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
print('Exported 8 Alchemist animation clips and four held-vial sprites.')
