"""Pack the Fencer's ImageGen pose and equipment sources for the animation viewer."""
import json
import math
from itertools import groupby
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / 'assets/characters/fencer'
SOURCE = ROOT / 'source'
OUT = ROOT / 'modular'
SIZE = 96
GROUND = (48, 70)
FACES = ('se', 'sw', 'nw', 'ne')
BODY = ('guard', 'draw', 'thrust', 'salute', 'flourish')
WALK = ('step-a', 'pass-a', 'step-b', 'pass-b', 'knee', 'fallen')
SKILL = ('coil', 'lunge', 'parry', 'counter', 'en-garde', 'rapid')
HEIGHT = dict.fromkeys(BODY + WALK + SKILL, 36) | {
    'knee': 25, 'fallen': 15, 'coil': 30, 'lunge': 33, 'parry': 34,
}

# Each entry names a key pose, duration, blade angle, and the body's vertical weight shift.
CLIPS = {
    'idle': ('loop', [('guard', 220, 'aim', 0), ('guard', 180, 'guard-high', 1),
                     ('guard', 200, 'aim', 2), ('guard', 210, 'guard-low', 1)]),
    'walk': ('loop', [('step-a', 82, 52, 0), ('pass-a', 79, 58, -1), ('pass-a', 75, 51, 1),
                     ('step-b', 82, 49, 0), ('pass-b', 79, 54, -1), ('pass-b', 75, 47, 1)]),
    'attack': ('once', [('guard', 80, 'aim', 0), ('draw', 95, -8, -1),
                        ('thrust', 60, 'aim', 0), ('thrust', 65, 'guard-low', 1),
                        ('draw', 80, 6, 0), ('guard', 90, 'aim', 0)]),
    'cast': ('once', [('guard', 85, 'aim', 0), ('salute', 105, -87, 0), ('salute', 110, -80, 1),
                      ('flourish', 70, 45, 0), ('flourish', 92, 59, -1), ('guard', 105, 'aim', 0)]),
    'piercing-lunge': ('once', [('guard', 75, 'aim', 0), ('draw', 75, 2, -1),
                               ('coil', 90, 4, -2), ('coil', 45, 'aim', -3),
                               ('rapid', 50, 'aim', -1), ('lunge', 55, 'aim', 0),
                               ('thrust', 75, 'aim', -1), ('counter', 85, 'guard-low', -2),
                               ('guard', 85, 'aim', 0)]),
    'riposte': ('once', [('guard', 88, 'aim', 0), ('parry', 95, -62, 0), ('parry', 110, -51, 1),
                         ('parry', 95, -65, 0), ('draw', 85, 2, -1), ('counter', 65, 'aim', 0),
                         ('guard', 110, 'aim', 0)]),
    'en-garde': ('once', [('guard', 100, 'aim', 0), ('en-garde', 115, -86, 0),
                          ('en-garde', 125, -90, 1), ('salute', 140, -88, 0),
                          ('salute', 100, -73, 0), ('guard', 100, 'aim', 0)]),
    'thousandfold-thrust': ('once', [
        ('draw',120,-12,0), ('coil',130,4,0), ('rapid',100,'aim',0),
        ('thrust',135,'guard-high',0), ('rapid',130,'guard-low',-1),
        ('counter',135,'aim',0), ('rapid',130,'guard-high',0),
        ('thrust',135,'guard-low',-1), ('counter',135,'aim',1),
        ('coil',300,3,0), ('lunge',150,'aim',0), ('flourish',400,54,0),
    ]),
    'death': ('hold-last', [('guard', 85,'aim',0), ('draw',100,44,-2), ('coil',100,61,-4),
                           ('knee',115,35,0), ('knee',110,25,-2),
                           ('fallen',115,12,1), ('fallen',0,8,0)]),
}
CUES = {
    'attack': {'impactIndex': 2, 'impactSlot': 'main'}, 'cast': {'releaseIndex': 3},
    'piercing-lunge': {'impactIndex': 5, 'moveStartIndex': 3,
                       'motion': {'axis': 'facing', 'applyTo': 'actor-root',
                                  'keyframes': [{'atMs': 240, 'progress': 0},
                                                {'atMs': 285, 'progress': .52},
                                                {'atMs': 335, 'progress': 1}]} },
    'riposte': {'blockIndex': 2, 'impactIndex': 5, 'counterImpactIndex': 5},
    'en-garde': {'releaseIndex': 2},
    'thousandfold-thrust': {'impactIndex': 10, 'hitOffsetsMs': list(range(350, 1150, 100))+[1450],
                           'maxProcHitsPerCast': 1},
}

# Fist pivots measured as fractions of the trimmed source silhouette, front then rear.
EAST = {
    'guard': ((.91,.52),(.91,.51)), 'draw': ((.14,.58),(.83,.65)),
    'thrust': ((.95,.47),(.94,.46)), 'salute': ((.18,.43),(.87,.36)),
    'flourish': ((.12,.62),(.90,.63)),
    'step-a': ((.92,.67),(.91,.66)), 'pass-a': ((.92,.65),(.90,.64)),
    'step-b': ((.93,.57),(.91,.59)), 'pass-b': ((.93,.67),(.90,.68)),
    'knee': ((.85,.86),(.88,.85)), 'fallen': ((.83,.80),(.86,.80)),
    'coil': ((.13,.56),(.15,.66)), 'lunge': ((.95,.49),(.95,.49)),
    'parry': ((.13,.35),(.92,.34)), 'counter': ((.94,.49),(.94,.49)),
    'en-garde': ((.78,.38),(.88,.35)), 'rapid': ((.93,.52),(.93,.52)),
}
WEST = {
    'guard': ((.09,.53),(.09,.53)), 'draw': ((.88,.67),(.90,.64)),
    'thrust': ((.07,.47),(.07,.48)), 'salute': ((.86,.45),(.12,.34)),
    'flourish': ((.90,.61),(.10,.61)),
    'coil': ((.87,.55),(.90,.54)), 'lunge': ((.05,.50),(.05,.50)),
    'parry': ((.89,.31),(.15,.34)), 'counter': ((.07,.50),(.07,.51)),
    'en-garde': ((.21,.37),(.16,.36)), 'rapid': ((.07,.53),(.07,.52)),
    'knee': ((.10,.87),(.13,.88)), 'fallen': ((.23,.88),(.20,.86)),
}


def point(xy):
    return dict(zip(('x', 'y'), xy, strict=True))


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')


def load(file):
    with Image.open(file) as image:
        return image.convert('RGBA')


def isolate(image, row, col, rows, cols, cutoff=173):
    w, h = image.size
    art = image.crop((col*w//cols, row*h//rows, (col+1)*w//cols, (row+1)*h//rows))
    art.putalpha(art.getchannel('A').point(lambda a: 255 if a >= cutoff else 0))
    trim = art.getbbox()
    if not trim:
        raise ValueError(f'Empty cell at {row=}, {col=}')
    return art.crop(trim)


def pose_rows(image, expected):
    """Split on transparent horizontal gutters, including short defeat poses."""
    mask = image.getchannel('A').point(lambda a: 255 if a >= 173 else 0)
    active = (mask.crop((0,y,mask.width,y+1)).tobytes().count(255) > 10
              for y in range(mask.height))
    bands = []
    offset = 0
    for ink, span in groupby(active):
        length = len(list(span))
        if ink and length > image.height * .022:
            bands.append((offset,offset+length))
        offset += length
    if len(bands) != expected:
        raise ValueError(f'Expected {expected} pose rows, found {bands}')
    breaks = [0] + [(a[1]+b[0])//2 for a,b in zip(bands,bands[1:])] + [image.height]
    return [image.crop((0,a,image.width,b)) for a,b in zip(breaks,breaks[1:])]


def load_poses():
    poses = {facing: {} for facing in FACES}
    for group, names in (('body', BODY), ('walk', WALK), ('skills', SKILL)):
        sources = {side:pose_rows(load(SOURCE/f'{group}-{side}.png'),len(names))
                   for side in ('east','west')}
        corrected = SOURCE/'walk-west-corrected.png'
        if group == 'walk' and corrected.exists():
            sources['west'][:4] = pose_rows(load(corrected),4)
        for facing in FACES:
            west = facing in ('sw', 'nw')
            suffix = 'west' if west else 'east'
            col = int(facing in ('nw','ne'))
            for name, art in zip(names,sources[suffix]):
                cell = isolate(art, 0, col, 1, 2)
                height = HEIGHT[name]
                cell = cell.resize((round(cell.width*height/cell.height), height), Image.Resampling.NEAREST)
                marker = WEST.get(name, tuple((1-x,y) for x,y in EAST[name])) if west else EAST[name]
                x, y = marker[col]
                poses[facing][name] = cell, (round(x*(cell.width-1)), round(y*(height-1)))
    return poses


def gear_sources():
    atlas = load(SOURCE / 'rapier.png')
    plain = isolate(atlas,0,0,2,1).resize((44,9), Image.Resampling.NEAREST)
    gloved = isolate(atlas,1,0,2,1).resize((44,11), Image.Resampling.NEAREST)
    plain.save(OUT / 'fencer-rapier.png')
    gloved.save(OUT / 'fencer-rapier-with-grip.png')
    return gloved, (6,5), max(
        ((x, y) for y in range(gloved.height) for x in range(gloved.width) if gloved.getpixel((x,y))[3]),
        key=lambda xy: (xy[0], -abs(xy[1]-5)),
    )


def remap_body(pose, palm, shift):
    lower = min(6, pose.height // 4)
    split = pose.height - lower
    result = Image.new('RGBA', (pose.width, pose.height+shift))
    top = pose.crop((0,0,pose.width,split))
    result.paste(top.resize((pose.width,split+shift),Image.Resampling.NEAREST))
    result.paste(pose.crop((0,split,pose.width,pose.height)), (0,split+shift))
    x, y = palm
    return result, (x, round(y*(split+shift)/split) if y < split else y+shift)


def body_for(poses, name, shift, facing, angle):
    pose, palm = remap_body(*poses[facing][name], shift)
    x, y = GROUND[0]-pose.width//2, GROUND[1]-pose.height
    # Keep the hip near the root while reserving room for the full blade.
    tip_delta = round(39 * math.cos(math.radians(angle)))
    x = min(92-max(0,tip_delta)-palm[0], max(3-min(0,tip_delta)-palm[0], x))
    body = Image.new('RGBA',(SIZE,SIZE))
    body.paste(pose, (x,y))
    return body, (x+palm[0], y+palm[1])


def gear_for(gear, grip, pivot, tip, angle, flip):
    a = math.radians(angle)
    c, s = math.cos(a), math.sin(a)
    x, y = grip
    px, py = pivot
    sy = -1 if flip else 1
    # One affine pass keeps the needle blade straight and turns the grip about the fist.
    transform = (c, s, px-c*x-s*y, -sy*s, sy*c, py+sy*s*x-sy*c*y)
    overlay = gear.transform((SIZE,SIZE), Image.Transform.AFFINE, transform, resample=Image.Resampling.NEAREST)
    dx, dy = tip[0]-px, sy*(tip[1]-py)
    p = (round(x+c*dx-s*dy), round(y+s*dx+c*dy))
    return overlay, p


def resolve_angle(key, facing):
    aim = -26 if facing in ('ne','nw') else 26
    choices = {'aim': aim, 'guard-high': aim-8, 'guard-low': aim+7}
    angle = choices[key] if isinstance(key,str) else key
    return (180-angle if facing in ('sw','nw') else angle) % 360


def make_kit():
    OUT.mkdir(parents=True, exist_ok=True)
    poses = load_poses()
    gear, pivot, tip = gear_sources()
    meta = {
        'id':'fencer','name':'Fencer','role':'melee','frameSize':{'width':SIZE,'height':SIZE},
        'groundAnchor':point(GROUND),'rowOrder':list(FACES),
        'bodySheetPattern':'fencer-body-{action}-4dir.png',
        'equippedBodySheetPattern':'fencer-cuff-{action}-4dir.png',
        'weaponOverlaySheetPattern':'fencer-hand-gear-{action}-4dir.png',
        'coordinates':'Frame-local pixels. Grip angles are clockwise from the neutral rapier pointing right.',
        'weapon':{'file':'fencer-rapier-with-grip.png','standalone':'fencer-rapier.png','width':44,'height':11,
                  'cuffPivot':point(pivot),'bladeTip':point(tip),'headDirection':'right','includesGrippingHand':True},
        'effectsManifest':'skills/skill-effects.json',
        'clips':{},'frames':{f:{} for f in FACES},
    }
    for action,(playback,beats) in CLIPS.items():
        count = len(beats)
        sheets = [Image.new('RGBA',(SIZE*count,SIZE*len(FACES))) for _ in range(3)]
        for row,facing in enumerate(FACES):
            sockets = []
            for col,(pose,_,aim,shift) in enumerate(beats):
                angle = resolve_angle(aim,facing)
                body, palm = body_for(poses, pose, shift, facing, angle)
                left = facing in ('sw','nw')
                overlay, blade_tip = gear_for(gear,palm,pivot,tip,angle,left)
                cuff = body.copy()
                x,y = palm
                ImageDraw.Draw(cuff).ellipse((x-2,y-2,x+2,y+2),fill=(0,0,0,0))
                if pose == 'fallen':
                    # The weapon settles nearby. The unarmed hand remains on the body.
                    grip = (max(40,x-9) if left else min(55,x+9), 68)
                    overlay, blade_tip = gear_for(load(OUT/'fencer-rapier.png'),grip,(6,4),(43,4),angle,left)
                    cuff = body.copy()
                else:
                    grip = palm
                for sheet,layer in zip(sheets,(body,cuff,overlay)):
                    bounds = layer.getbbox()
                    assert bounds and 0 < bounds[0] < bounds[2] < SIZE, (action,facing,col,bounds)
                    assert 0 < bounds[1] < bounds[3] < SIZE, (action,facing,col,bounds)
                    sheet.paste(layer,(col*SIZE,row*SIZE))
                socket = {'grip':point(grip) | {'angleDegrees':angle,'flipY':left,'behindBody':False},
                          'angleDegrees':angle,'flipY':left,'behindBody':False,
                          'bladeTip':point(blade_tip),'rightPalm':point(palm)}
                sockets.append(socket)
            meta['frames'][facing][action] = sockets
        for field,sheet in zip(('bodySheetPattern','equippedBodySheetPattern','weaponOverlaySheetPattern'),sheets):
            sheet.save(OUT/meta[field].format(action=action))
        meta['clips'][action] = {'framesPerDirection':count, 'durationMs':[beat[1] for beat in beats],
                                 'playback':playback, **CUES.get(action,{})}
    write_json(OUT/'animation-and-equipment.json',meta)


if __name__ == '__main__':
    make_kit()
