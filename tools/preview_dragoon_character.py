"""Verify Dragoon's registered PNG layers and preview the existing PIXELFX on their cues."""
from pathlib import Path
import json
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1] / 'assets/characters/dragoon'
KIT = ROOT / 'modular'
META = json.loads((KIT / 'animation-and-equipment.json').read_text(encoding='utf-8'))
FX = json.loads((KIT / 'skills/effects.json').read_text(encoding='utf-8'))['effects']
W, H = META['frameSize'].values()
GROUND = tuple(META['groundAnchor'].values())
FACINGS = META['rowOrder']
STYLES = {'idle': 'Idle', 'walk': 'Walk', 'attack': 'Basic Thrust', 'cast': 'Cast',
          'skyward-leap': 'Skyward Leap', 'piercing-skewer': 'Piercing Skewer',
          'dragonrend-sweep': 'Dragonrend Sweep', 'death': 'Death'}
layers = {}
for action, clip in META['clips'].items():
    n = clip['framesPerDirection']
    assert len(clip['durationMs']) == n
    for cue in ['impactIndex', 'releaseIndex']:
        if cue in clip:
            assert 0 < clip[cue] < n
    assert all(cue['id'] in FX for cue in clip.get('effects', ()))
    layers[action] = {}
    for layer in ('body', 'weapon'):
        with Image.open(KIT / META[layer + 'SheetPattern'].format(action=action)) as sheet:
            assert sheet.mode == 'RGBA' and sheet.size == (W * n, H * 4)
            cropped = {}
            for row, direction in enumerate(FACINGS):
                assert len(clip['sockets'][direction]) == n
                cropped[direction] = [sheet.crop((i*W,row*H,(i+1)*W,(row+1)*H)) for i in range(n)]
                for index, frame in enumerate(cropped[direction]):
                    l,t,r,b = frame.getbbox()
                    assert l > 0 and t > 0 and r < W and b < H
                    if layer == 'weapon' and not clip['sockets'][direction][index]['weaponDropped']:
                        for socket in ('rearGrip','forwardGrip'):
                            assert frame.getpixel(tuple(clip['sockets'][direction][index][socket].values()))[3]
            layers[action][layer] = cropped

for action, clip in META['clips'].items():
    for direction in FACINGS:
        for index, sockets in enumerate(clip['sockets'][direction]):
            frame = layers[action]['body'][direction][index]
            alpha = frame.getchannel('A')
            for grip in ('rearGrip', 'forwardGrip'):
                if position := sockets[grip]:
                    x, y = position.values()
                    assert alpha.crop((x-2,y-2,x+3,y+3)).getbbox(), (action, direction, index, grip)
for direction in ('nw', 'ne'):
    for action in ('idle', 'walk', 'attack'):
        for socket in META['clips'][action]['sockets'][direction]:
            assert socket['shaftOccludedByTorso']
    for socket in META['clips']['walk']['sockets'][direction]:
        axis = socket['shaftAxis']
        assert (axis['x'] > 0) == (direction == 'ne') and axis['y'] < 0
for direction in FACINGS:
    l, t, r, b = layers['idle']['body'][direction][0].getbbox()
    assert b - t == META['visibleIdleHeightPx']
    attack = META['clips']['attack']
    axis = attack['sockets'][direction][attack['impactIndex']]['shaftAxis']
    x, y = axis['x'], axis['y']
    assert (x > 0) == (direction in ('se', 'ne')) and (y > 0) == (direction in ('se', 'sw'))
    assert abs(abs(y / x) - 0.5) < 0.16
    leap = META['clips']['skyward-leap']['sockets'][direction]
    for frame in leap[3:6]:
        assert frame['shaftAxis']['y'] > abs(frame['shaftAxis']['x'])

fx_sheets = {name: Image.open(KIT / 'skills' / entry['file']).convert('RGBA') for name, entry in FX.items()}
try:
    label_font = ImageFont.truetype('segoeuib.ttf', 13)
except OSError:
    label_font = ImageFont.load_default(size=13)


def frame_at(times, elapsed):
    for i, ms in enumerate(times):
        if elapsed < ms:
            return i
        elapsed -= ms
    return len(times) - 1


def vfx(canvas, name, elapsed, direction, pos):
    spec = FX[name]
    w,h = spec['frameSize'].values()
    cols = spec['columns']
    row = spec['rowOrder'].index(direction if direction in spec['rowOrder'] else 'all')
    local_i = elapsed // spec['durationMs'][0]
    if local_i >= spec['frames']:
        return
    x = local_i % cols * w
    y = (row * spec['rowsPerDirection'] + local_i // cols) * h
    ox,oy = spec['origin'].values()
    canvas.alpha_composite(fx_sheets[name].crop((x,y,x+w,y+h)),(pos[0]-ox,pos[1]-oy))


CARD = (164, 116)
ACTOR = (70, 86)


def card(action, facing, elapsed, show_weapon=True, show_fx=True):
    canvas = Image.new('RGBA', CARD, '#202937')
    draw = ImageDraw.Draw(canvas)
    ax, ay = ACTOR
    for gx in range(-1, 2):
        for gy in range(-1, 2):
            x, y = ax + (gx - gy)*23, ay +(gx + gy)*11
            draw.line((x-23,y,x,y-11,x+23,y,x,y+11,x-23,y), fill='#334155')
    detail = META['clips'][action]
    length = sum(detail['durationMs'])
    t = elapsed % length if detail['playback'] == 'loop' else elapsed
    index = frame_at(detail['durationMs'], t)
    bx, by = ax - GROUND[0], ay - GROUND[1]
    cue_sockets = detail['sockets'][facing]
    sx = 1 if facing in ('se','ne') else -1
    sy = 1 if facing in ('se','sw') else -1
    def play(layer):
        for cue in detail.get('effects', ()):
            if FX[cue['id']]['layer'] != layer:
                continue
            start_index = cue.get('startIndex', detail.get('impactIndex'))
            age = t - sum(detail['durationMs'][:start_index])
            if age < 0 or 'endIndex' in cue and index >= cue['endIndex']:
                continue
            socket = FX[cue['id']]['attachTo']
            cursor = cue_sockets[index if socket == 'airborne-spear-tip' else start_index]
            if socket in ('forward-grip', 'airborne-spear-tip'):
                xy = cursor['forwardGrip' if socket == 'forward-grip' else 'spearTip']
                pos = bx + xy['x'], by + xy['y']
            else:
                pos = ax, ay
            if socket == 'target-hit-point':
                for distance, delay in ((44, 45), (74, 88)):
                    if age >= delay:
                        vfx(canvas, cue['id'], age-delay, facing, (ax + sx*distance, ay - 15 + sy*distance//2))
            else:
                vfx(canvas, cue['id'], age, facing, pos)
    if show_fx:
        play('behind')
    canvas.alpha_composite(layers[action]['body'][facing][index],(bx,by))
    if show_weapon:
        canvas.alpha_composite(layers[action]['weapon'][facing][index],(bx,by))
    if show_fx:
        play('front')
    draw.text((8,5), facing.upper(), fill='#c1d2ea', font=label_font)
    return canvas


def banner(action, elapsed):
    strip = Image.new('RGB', (CARD[0]*2, CARD[1]*2+24), '#171f2b')
    ImageDraw.Draw(strip).text((10,4), STYLES[action], fill='#f3f6ff', font=label_font)
    for row, facing in enumerate(FACINGS):
        strip.paste(card(action, facing, elapsed), (row % 2 * CARD[0], 24 + row // 2 * CARD[1]))
    return strip


turnaround = Image.new('RGB', (CARD[0]*4, CARD[1]*2+48), '#171f2b')
draw = ImageDraw.Draw(turnaround)
for row, equipped in enumerate((False, True)):
    line = row*(CARD[1]+24)
    draw.text((10,line+4), 'Equipped' if equipped else 'Unarmed', fill='#f3f6ff', font=label_font)
    for col, facing in enumerate(FACINGS):
        turnaround.paste(card('idle', facing, 0, equipped, False),(col*CARD[0], line+24))
turnaround.resize((turnaround.width*2,turnaround.height*2), Image.Resampling.NEAREST).save(ROOT / 'dragoon-turnaround.png')

frames = []
for action, clip in META['clips'].items():
    hold = 900 if action in ('death', 'skyward-leap') else 500 if action in ('idle', 'walk') else 420
    for elapsed in range(0, sum(clip['durationMs'])+hold, 40):
        frames.append(banner(action, elapsed))
frames[0].save(ROOT/'dragoon-animation-preview.gif',save_all=True,append_images=frames[1:],duration=40,loop=0,optimize=True)
def comparison():
    samples = []
    for label, folder, sheet_name, size in (
        ('Wizard', 'wizard', 'wizard-body-idle-4dir.png', (48, 48)),
        ('Alchemist', 'alchemist', 'alchemist-body-idle-4dir.png', (64, 64)),
        ('Dragoon', 'dragoon', 'dragoon-body-idle-4dir.png', (W, H)),
    ):
        with Image.open(ROOT.parent / folder / 'modular' / sheet_name) as atlas:
            frame = atlas.crop((0, 0, *size))
            samples.append((label, frame.crop(frame.getbbox())))
    card = Image.new('RGB', (516, 194), '#202937')
    draw = ImageDraw.Draw(card)
    draw.line((16,155,500,155), fill='#42556d')
    for index, (label, sample) in enumerate(samples):
        x = 86 + index * 172
        height = sample.height
        sample = sample.resize((sample.width * 3, height * 3), Image.Resampling.NEAREST)
        card.paste(sample, (x - sample.width // 2, 155 - sample.height), sample)
        draw.text((x, 16), label, fill='#e6f0fc', font=label_font, anchor='mt')
        draw.text((x, 167), f'{height} px', fill='#a2b9ce', font=label_font, anchor='mt')
    card.save(ROOT / 'dragoon-scale-comparison.png')
    return [sample.height for _, sample in samples]


def rear_preview():
    poses = [('idle', 0), ('walk', 0), ('attack', 3), ('cast', 4), ('skyward-leap', 4)]
    width, height = 188, 158
    canvas = Image.new('RGB', (width * len(poses), height * 2), '#263142')
    draw = ImageDraw.Draw(canvas)
    for col, (clip, index) in enumerate(poses):
        for row, facing in enumerate(('nw', 'ne')):
            body = layers[clip]['body'][facing][index]
            gear = layers[clip]['weapon'][facing][index]
            cut = Image.alpha_composite(body, gear).crop((9, 15, 103, 85))
            scaled = cut.resize((width, 140), Image.Resampling.NEAREST)
            canvas.paste(scaled, (col * width, row * height + 18), scaled)
            draw.text((col * width + 6, row * height + 3), f'{STYLES[clip]} · {facing.upper()}',
                      fill='#e8f1f9', font=label_font)
    canvas.save(ROOT / 'dragoon-rear-grip-check.png')


rear_preview()
with ZipFile(ROOT / 'dragoon-sprite-kit.zip', 'w', ZIP_DEFLATED) as archive:
    for path in sorted(KIT.rglob('*')):
        if path.is_file() and not path.name.startswith('dragoon-effects-preview.'):
            archive.write(path, path.relative_to(ROOT))
with ZipFile(ROOT / 'dragoon-sprite-kit.zip') as archive:
    assert archive.testzip() is None

heights = comparison()
assert heights[0] == heights[1] == heights[2], heights
print('Verified 16 registered PNG sheets, four 2:1 thrust directions, both grips, and PIXELFX cues.')
print('Wizard, Alchemist and Dragoon visible idle heights:', heights)
