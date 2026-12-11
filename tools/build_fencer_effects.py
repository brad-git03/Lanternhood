"""Register the Fencer's ImageGen effect strips and skill icons at native size."""
import json
from pathlib import Path

from PIL import Image

from build_fencer import CLIPS, ROOT, SOURCE, OUT, isolate, load, point, write_json

DEST = OUT / 'skills'
ICONS = (
    'duelists-precision', 'masterful-parry', 'exploit-weakness',
    'piercing-lunge', 'riposte', 'en-garde', 'thousandfold-thrust',
)
# Frames, native size, frame milliseconds, attach point, playback.
SPEC = {
    'precision': (6, (32,32), 44, 'bladeTip', 'once'),
    'parry': (8, (64,48), 44, 'chest', 'once'),
    'exposed': (7, (28,28), 48, 'target-head', 'hold-last'),
    'lunge-trail': (6, (96,24), 35, 'grip', 'once'),
    'lunge-impact': (6, (48,48), 44, 'target', 'once'),
    'riposte': (8, (64,64), 48, 'grip', 'once'),
    'en-garde-aura': (8, (80,40), 66, 'ground', 'loop-tail'),
    'en-garde-blade': (8, (24,48), 62, 'grip', 'once'),
    'charge-tip': (6, (32,32), 42, 'bladeTip', 'once'),
    'initiation-ring': (6, (64,64), 40, 'chest', 'once'),
    'needle-thrust': (4, (80,16), 25, 'target', 'once'),
    'finishing-thrust': (8, (128,32), 42, 'grip', 'once'),
    'final-starburst': (10, (128,112), 35, 'behind-target', 'once'),
    'recovery-wisps': (6, (48,32), 65, 'bladeTip', 'once'),
}
HORIZONTAL = {'lunge-trail', 'needle-thrust', 'finishing-thrust'}

# Some source strips omit the empty last pose or vary the spacing. These values
# identify visible source cels, independently of the requested playback count.
SOURCE_CELS = {}
ALPHA = {'lunge-trail': 164, 'finishing-thrust': 228}


def gaps(mask):
    width, height = mask.size
    active = [bool(mask.crop((x,0,x+1,height)).getbbox()) for x in range(width)]
    return [(x,y) for x in range(1,width) if active[x-1] and not active[x]
            for y in [next((i for i in range(x,width) if active[i]),width)]
            if y < width]


def split_strip(art, count):
    bounds = art.getbbox()
    if not bounds:
        raise ValueError('Transparent source strip')
    x0, y0, x1, y1 = bounds
    art = art.crop(bounds)
    width = x1-x0
    # Large transparent gutters separate cels. Prefer those near expected cuts
    # over small holes inside a spark or an outline.
    cuts = [0]
    pitch = width/count
    whitespace = gaps(art.getchannel('A'))
    for i in range(1,count):
        expected = pitch*i
        candidates = [(l+r)//2 for l,r in whitespace
                      if abs((l+r)/2-expected) < pitch*.40 and r-l >= pitch*.03]
        cuts.append(min(candidates, key=lambda x:abs(x-expected)) if candidates else round(expected))
    cuts.append(width)
    cells = []
    for a,b in zip(cuts,cuts[1:]):
        cell = art.crop((a,0,b,y1-y0))
        box = cell.getbbox()
        if box:
            cells.append(cell.crop(box))
    return cells


def attenuate(sprite, opacity):
    sprite = sprite.copy()
    sprite.putalpha(sprite.getchannel('A').point(lambda n: round(n*opacity)))
    return sprite


def register_effect(id, count, size, playback):
    raw = load(SOURCE/'effects'/f'{id}.png')
    # Preserve crisp pixels and clear the source's low-alpha space between sprites.
    threshold = ALPHA.get(id, 85)
    raw.putalpha(raw.getchannel('A').point(lambda a: a if a >= threshold else 0))
    source_count = SOURCE_CELS.get(id, count)
    cells = split_strip(raw, source_count)
    if not cells:
        raise ValueError(f'No cells for {id}')
    visible = count-1 if playback == 'once' else count
    width,height = size
    max_w, max_h = max(c.width for c in cells),max(c.height for c in cells)
    bookend = 3 if id in HORIZONTAL else 4
    scale = min((width-2*bookend)/max_w, (height-4)/max_h)
    center = (4,height//2) if id in HORIZONTAL else (width//2,height//2)
    sheet = Image.new('RGBA',(width*count,height))
    for i in range(visible):
        index = round(i*(len(cells)-1)/max(1,visible-1))
        if id == 'riposte':
            index = min(len(cells)-1, (0,1,2,2,2,3,4)[i])
        source = cells[index]
        sprite = source.resize((max(1,round(source.width*scale)),max(1,round(source.height*scale))),
                               Image.Resampling.NEAREST)
        if sprite.getbbox() is None:
            # Keep a sub-pixel seed spark from disappearing during registration.
            brightest = max(source.get_flattened_data(),key=lambda rgba: rgba[3])
            sprite.putpixel((sprite.width//2,sprite.height//2),brightest)
        if id == 'needle-thrust':
            sprite.putdata([(min(r,g+10),g,b,a) for r,g,b,a in sprite.get_flattened_data()])
        if playback == 'once' and i >= visible-2:
            sprite = attenuate(sprite, .64 if i == visible-2 else .30)
        if id == 'exposed' and i == count-1:
            sprite = attenuate(sprite, .60)
        x = center[0] if id in HORIZONTAL else center[0]-sprite.width//2
        sheet.alpha_composite(sprite,(i*width+x,center[1]-sprite.height//2))
    sheet.save(DEST/f'{id}.png')
    return point(center)


def make_icons():
    raw = load(SOURCE/'icons.png')
    folder = ROOT.parents[1]/'ui/skills/fencer'
    folder.mkdir(parents=True,exist_ok=True)
    for i,name in enumerate(ICONS):
        art = isolate(raw,0,i,1,len(ICONS),cutoff=162)
        icon=Image.new('RGBA',(24,24))
        icon.alpha_composite(art.resize((23,23),Image.Resampling.NEAREST))
        icon.save(folder/f'{name}.png')


def make_effects():
    DEST.mkdir(parents=True,exist_ok=True)
    manifest = {'character':'fencer','effects':{},'clips': {}}
    existing_path = DEST / 'skill-effects.json'
    existing = json.loads(existing_path.read_text(encoding='utf-8')) if existing_path.exists() else {}
    preserved = {name: fx for name, fx in existing.get('effects', {}).items() if fx.get('directionOrder')}
    for id,(count,size,step,attach,playback) in SPEC.items():
        if id in preserved:
            continue
        origin = register_effect(id, count, size, playback)
        data = {'file':f'{id}.png','frameSize':{'width':size[0],'height':size[1]},'frames':count,
                'columns':count,'rows':1,'frameCount':count,'playback': 'loop' if playback=='loop-tail' else playback,
                'origin':origin,'attachTo':attach,'durationMs':[step]*count}
        if id in HORIZONTAL:
            data |= {'facing':'right','rotateToVelocity':True}
        if playback == 'loop-tail':
            data['loopRange'] = [4,7]
        if id == 'exposed':
            data |= {'loopRange':[6,6], 'statusDurationMs':5000}
        if id == 'riposte':
            data.update(durationMs=[beat[1] for beat in CLIPS['riposte'][1]]+[48],
                        blockFrame=2, counterFrame=5)
        manifest['effects'][id] = data
    manifest['timeline'] = {
        'attack': [{'effect':'lunge-impact','frame':2,'scale':.55}],
        'piercing-lunge':[{'effect':'lunge-trail','frame':3},{'effect':'lunge-impact','frame':4}],
        'riposte':[{'effect':'riposte','frame':0,'blockFrame':2,'counterFrame':5}],
        'en-garde':[{'effect':'en-garde-aura','frame':2,'holdMs':8000},{'effect':'en-garde-blade','frame':2}],
        'thousandfold-thrust':[
            {'effect':'charge-tip','atMs':0}, {'effect':'initiation-ring','atMs':250},
            {'effect':'needle-thrust','atMs':350,'repeat':8,'intervalMs':100},
            {'effect':'finishing-thrust','atMs':1380}, {'effect':'final-starburst','atMs':1450},
            {'effect':'recovery-wisps','atMs':1600},
        ],
    }
    manifest['effects'].update(preserved)
    for action in ('piercing-lunge', 'thousandfold-thrust'):
        if action in existing.get('timeline', {}) and preserved:
            manifest['timeline'][action] = existing['timeline'][action]
    if 'ultimateEffectsManifest' in existing:
        manifest['ultimateEffectsManifest'] = existing['ultimateEffectsManifest']
    write_json(DEST/'skill-effects.json',manifest)


if __name__ == '__main__':
    make_effects()
    make_icons()
