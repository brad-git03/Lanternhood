"""Preview the Aegis Sage's modular body, book and effects at game scale."""
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1] / 'assets/characters/aegis-sage'
OUT = ROOT / 'modular'
META = json.loads((OUT / 'animation-and-equipment.json').read_text(encoding='utf-8'))
FX_META = json.loads((OUT / META['effectsManifest']).read_text(encoding='utf-8'))['effects']
ANC = tuple(META['groundAnchor'].values())
DIRS = META['rowOrder']
VECTOR = {'se': (1, .5), 'sw': (-1, .5), 'nw': (-1, -.5), 'ne': (1, -.5)}
COLS = ('Idle', 'Walk', 'Gold dart', 'Ward cast', 'Burst cast', 'Death')
CELL = (200, 142)


def read(path):
    with Image.open(path) as image:
        return image.convert('RGBA')


def frames(image, size, columns, first, count):
    w, h = size
    result = []
    for i in range(first, first + count):
        x, y = i % columns * w, i // columns * h
        result.append(image.crop((x, y, x + w, y + h)))
    return result


def load_assets():
    body = {}
    book = {}
    size = tuple(META['frameSize'].values())
    for action, clip in META['clips'].items():
        count = clip['framesPerDirection']
        assert len(clip['durationMs']) == count
        for dest, name in ((body, 'body'), (book, 'grimoire')):
            art = read(OUT / META[name + 'SheetPattern'].format(action=action))
            assert art.size == (size[0]*count, size[1]*len(DIRS))
            dest[action] = {facing: frames(art, size, count, row*count, count)
                            for row, facing in enumerate(DIRS)}
    effects = {}
    for key, spec in FX_META.items():
        size = tuple(spec['frameSize'].values())
        count, columns = spec['frames'], spec['columns']
        art = read(OUT / 'effects' / spec['file'])
        assert art.size == (size[0]*columns, size[1]*math.ceil(count/columns))
        effects[key] = frames(art, size, columns, 0, count)
        assert effects[key][0].getbbox(), key
        if spec['playback'] == 'once':
            assert effects[key][-1].getbbox() is None, key
    for facing in DIRS:
        for layer in (body, book):
            assert layer['cast-windup'][facing][-1].tobytes() == layer['cast-release'][facing][0].tobytes()
        for action in ('attack', 'cast-release'):
            clip = META['clips'][action]
            socket = clip['sockets'][facing][2]
            assert clip['releaseIndex'] == 2 and socket['spellOrigin'] == socket['rightPalm']
            x, y = socket['spellOrigin'].values()
            assert body[action][facing][2].crop((x-2, y-2, x+3, y+3)).getbbox(), (action, facing)
        assert META['clips']['death']['sockets'][facing][-1]['grimoire']['state'] == 'landed'
    return body, book, effects


BODY, BOOK, FX = load_assets()


def frame_number(durations, elapsed, playback):
    if playback == 'loop':
        elapsed %= sum(durations)
    for i, duration in enumerate(durations):
        if elapsed < duration:
            return i
        elapsed -= duration
    return len(durations) - 1


def lookup(action, facing, elapsed):
    clip = META['clips'][action]
    n = frame_number(clip['durationMs'], elapsed, clip['playback'])
    body, book = BODY[action][facing][n], BOOK[action][facing][n]
    socket = clip['sockets'][facing][n]
    return (Image.alpha_composite(body, book) if socket['grimoire']['aboveBody']
            else Image.alpha_composite(book, body)), socket


def draw_fx(canvas, key, at, elapsed, aim=None):
    if elapsed < 0:
        return
    spec = FX_META[key]
    if spec['playback'] == 'once' and elapsed >= sum(spec['durationMs']):
        return
    n = frame_number(spec['durationMs'], elapsed, spec['playback'])
    sprite = FX[key][n]
    ox, oy = spec['origin'].values()
    if aim and spec.get('rotateToVelocity'):
        diameter = max(sprite.size) * 2
        centered = Image.new('RGBA', (diameter, diameter))
        centered.alpha_composite(sprite, (diameter//2 - ox, diameter//2 - oy))
        sprite = centered.rotate(-math.degrees(math.atan2(aim[1], aim[0])), resample=Image.Resampling.NEAREST)
        ox = oy = diameter // 2
    canvas.alpha_composite(sprite, (round(at[0] - ox), round(at[1] - oy)))


def duration(action):
    return sum(META['clips'][action]['durationMs'])


def panel(col, facing, t):
    panel = Image.new('RGBA', (CELL[0] // 2, CELL[1] // 2), '#263244')
    draw = ImageDraw.Draw(panel)
    dx, dy = VECTOR[facing]
    spell = col in (2, 3, 4)
    ground_x = 50 - (15 * dx if spell else 0)
    ground_y = 54 - (12 * dy if spell else 0)
    for x in range(-72, 151, 16):
        draw.line((x, 55, x+90, 100), fill='#344458')
        draw.line((x, 55, x-90, 100), fill='#344458')
    if col == 0:
        action, local = 'idle', t
    elif col == 1:
        action, local = 'walk', t
        distance = (t % 1200) / 1200 * 32 - 16
        ground_x += dx * distance
        ground_y += dy * distance
    elif col == 2:
        action, local = 'attack', t
    elif col in (3, 4):
        if t < duration('cast-windup'):
            action, local = 'cast-windup', t
        elif t < 775:
            action, local = 'cast-hold', t - duration('cast-windup')
        else:
            action, local = 'cast-release', t - 775
    else:
        action, local = 'death', t
    sprite, socket = lookup(action, facing, local)
    at = (round(ground_x - ANC[0]), round(ground_y - ANC[1]))
    panel.alpha_composite(sprite, at)
    if action in ('cast-windup', 'cast-hold') and socket['channelSeal']:
        seal = tuple(socket['channelSeal'].values())
        draw_fx(panel, 'cast-channel-seal', (at[0]+seal[0], at[1]+seal[1]), local)
    if spell:
        variant = META['effectVariants'][{2: 'basic', 3: 'ward', 4: 'burst'}[col]]
        clip = META['clips'][variant['clip']]
        index = clip['releaseIndex']
        cue = sum(clip['durationMs'][:index]) + (775 if col != 2 else 0)
        palm = clip['sockets'][facing][index]['spellOrigin']
        start = (at[0]+palm['x'], at[1]+palm['y'])
        target = (ground_x + 35*dx, ground_y - 17 + 35*dy)
        if col == 3:
            # A simple ally silhouette tracks the shield's target position.
            target_ground = round(target[0]), round(target[1]+17)
            draw = ImageDraw.Draw(panel)
            x, y = target_ground
            draw.ellipse((x-5, y-30, x+5, y-20), fill='#718393', outline='#1b2230')
            draw.polygon(((x-4,y-21), (x+4,y-21), (x+6,y-4), (x-6,y-4)), fill='#455d73', outline='#1b2230')
        flight = {2: 180, 3: 270, 4: 160}[col]
        age = t - cue
        if 0 <= age < flight:
            u = age / flight
            location = (start[0] + (target[0]-start[0])*u, start[1] + (target[1]-start[1])*u)
            if col > 2:
                draw_fx(panel, 'cast-release-flash', start, age)
            draw_fx(panel, variant['projectile'], location, age, (target[0]-start[0], target[1]-start[1]))
        elif age >= flight:
            if col != 3 or age < 950:
                draw_fx(panel, variant['impact'], target, age-flight)
    return panel.resize(CELL, Image.Resampling.NEAREST)


def font(size):
    try:
        return ImageFont.truetype('segoeui.ttf', size)
    except OSError:
        return ImageFont.load_default()


def preview(times):
    w, h = CELL
    image = Image.new('RGBA', (w * len(COLS), 60 + h * len(DIRS)), '#161e2a')
    draw = ImageDraw.Draw(image)
    draw.text((12, 8), 'Aegis Sage', font=font(20), fill='#f4dca6')
    for col, label in enumerate(COLS):
        draw.text((w*col+10, 39), label, font=font(14), fill='#d4e0ed')
        for row, facing in enumerate(DIRS):
            y = 60 + row*h
            image.alpha_composite(panel(col, facing, times[col]), (w*col, y))
            if col == 0:
                draw.text((w*col+9, y+5), facing.upper(), font=font(13), fill='#c0d2e0')
    return image


if __name__ == '__main__':
    still = preview((0, 240, 360, 1330, 1090, 710))
    still.save(ROOT / 'aegis-sage-preview.png')
    timeline = sorted(set(range(0, 1951, 50)) | {195, 205, 963, 973, 1123, 1233, 1950})
    images = [preview([t]*len(COLS)).convert('RGB') for t in timeline]
    palette = still.convert('RGB').quantize()
    images = [image.quantize(palette=palette, dither=Image.Dither.NONE) for image in images]
    delays = [b-a for a, b in zip(timeline, timeline[1:])] + [600]
    images[0].save(ROOT / 'aegis-sage-animation-preview.gif', save_all=True,
                   append_images=images[1:], duration=delays, loop=0, disposal=1, optimize=True)
