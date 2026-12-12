"""Pack Vharok's independently drawn pixel-art cels into the live raid kit.

Run with python -B tools/build_vharok_turnaround.py (requires Pillow).
Each view uses a fixed scale, with every cel registered to a ground pivot.
"""
from pathlib import Path
import json

from PIL import Image, ImageDraw


KIT = Path(__file__).resolve().parents[1] / 'assets/monsters/abyssal-reaper'
PREFIX = 'abyssal-reaper'
SIZE = (200, 186)
GROUND = (100, 156)
ROWS = ('se', 'sw', 'nw', 'ne')
CLOCK_ORDER = {'nw': '11', 'sw': '7', 'se': '5', 'ne': '1'}
MOTION = ('idle', 'inhale', 'exhale', 'stride', 'pass', 'plant')
ACTION = ('guard', 'wind', 'contact', 'follow', 'recoil', 'kneel')

# Ground registrations in the source atlases. The body stays at the same
# pixel scale through anticipation, contact, and recovery.
MOTION_PIVOTS = {
    'se': ((262, 455), (747, 455), (1230, 455), (252, 960), (751, 961), (1227, 960)),
    'ne': ((253, 450), (752, 450), (1253, 450), (246, 946), (737, 946), (1237, 952)),
}
ACTION_PIVOTS = {
    'se': ((282, 485), (724, 479), (1210, 449), (219, 931), (765, 949), (1259, 945)),
    'ne': ((227, 468), (710, 455), (1186, 456), (164, 972), (761, 969), (1240, 961)),
}

# Windup lengths match the simulation's existing cue times. Holds and pose
# changes supply the rhythm of each clip.
CLIPS = {
    'idle': ('loop', None, [('idle', 270), ('inhale', 210), ('exhale', 320)]),
    'walk': ('loop', None, [('stride', 148), ('pass', 174), ('plant', 174), ('exhale', 176)]),
    'hurt': ('once', None, [('recoil', 90), ('idle', 85)]),
    'attack': ('once', 4, [
        ('idle', 50), ('guard', 82), ('wind', 198), ('arc', 90),
        ('contact', 90), ('follow', 103), ('recover', 127), ('idle', 90),
    ]),
    'attack-hook': ('once', 3, [
        ('guard', 95), ('contact', 135), ('follow', 190),
        ('arc', 80), ('wind', 95), ('recover', 110), ('idle', 125),
    ]),
    'cast': ('once', 4, [
        ('idle', 100), ('guard', 140), ('recoil', 180), ('wind', 240),
        ('contact', 95), ('follow', 100), ('guard', 105), ('idle', 100),
    ]),
    'phase-transition': ('once', None, [
        ('idle', 180), ('recoil', 200), ('follow', 280), ('wind', 250),
        ('contact', 170), ('follow', 180), ('guard', 320), ('idle', 420),
    ]),
    'death': ('hold-last', None, [
        ('idle', 110), ('recoil', 210), ('kneel', 320), ('slump', 180),
        ('land', 140), ('fallen', 1200), ('fallen', 0),
    ]),
}


def crisp(image, cutoff):
    image = image.convert('RGBA')
    image.putalpha(image.getchannel('A').point(lambda alpha: 255 if alpha >= cutoff else 0))
    return image


def register(image, region, pivot, scale, mirror=False):
    """Crop and uniformly sample a source drawing without deforming it."""
    cell = crisp(image.crop(region), 105)
    bounds = cell.getbbox()
    if not bounds:
        raise ValueError(f'Empty source cel {region}')
    x0, y0 = region[:2]
    left, top, right, bottom = bounds
    sampled = cell.crop(bounds).resize((round((right - left) * scale), round((bottom - top) * scale)),
                                       Image.Resampling.BOX)
    sampled = crisp(sampled, 112)
    dx = round((x0 + left - pivot[0]) * scale)
    dy = round((y0 + top - pivot[1]) * scale)
    if mirror:
        sampled = sampled.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        dx = -dx - sampled.width
    x, y = (GROUND[0] + dx, GROUND[1] + dy)
    if x < 2 or y < 2 or x + sampled.width > SIZE[0] - 2 or y + sampled.height > SIZE[1] - 2:
        raise ValueError(f'Cel {region} with pivot {pivot} overflows the frame: {(x, y, sampled.size)}')
    out = Image.new('RGBA', SIZE)
    out.paste(sampled, (x, y))
    return out


def atlas(style, view, names, pivots, scale):
    source = Image.open(KIT / f'source/vharok-cels-{style}-{view}.png')
    row_split = 524 if style == 'action' else 512
    cels = {}
    for index, (name, pivot) in enumerate(zip(names, pivots, strict=True)):
        row, column = divmod(index, 3)
        region = (column * 512, row_split if row else 0, (column + 1) * 512, 1024 if row else row_split)
        cels[name] = register(source, region, pivot, scale)
    return cels


def dropped_weapon():
    source = crisp(Image.open(KIT / 'source/vharok-scythe.png'), 118)
    weapon = source.crop(source.getbbox())
    return crisp(weapon.resize((round(weapon.width * .07), round(weapon.height * .07)),
                               Image.Resampling.BOX), 112)


def add_dropped_weapon(body, weapon, frame):
    # The discarded prop only translates and rotates as it falls.
    angles = {'kneel': -4, 'slump': -22, 'land': -38, 'fallen': -38}
    bottoms = {'kneel': 157, 'slump': 174, 'land': 177, 'fallen': 177}
    offsets = {'kneel': 10, 'slump': 16, 'land': 21, 'fallen': 21}
    pole = weapon.rotate(angles[frame], expand=True, resample=Image.Resampling.NEAREST)
    pole = pole.crop(pole.getbbox())
    out = body.copy()
    out.alpha_composite(pole, (GROUND[0] + offsets[frame] - pole.width // 2,
                               bottoms[frame] - pole.height))
    return out


def load_cels():
    cels = {}
    sweep = Image.open(KIT / 'source/vharok-cels-sweep.png')
    collapse = Image.open(KIT / 'source/vharok-cels-collapse.png')
    corpse = Image.open(KIT / 'source/vharok-fallen.png')
    pole = dropped_weapon()
    for view in ('se', 'ne'):
        body = atlas('motion', view, MOTION, MOTION_PIVOTS[view], .261)
        body.update(atlas('action', view, ACTION, ACTION_PIVOTS[view], .251))
        if view == 'se':
            body['arc'] = register(sweep, (0, 0, 656, 599), (263, 510), .228)
            body['recover'] = register(sweep, (656, 0, 1312, 599), (920, 520), .228)
            body['slump'] = register(collapse, (0, 0, 631, 623), (397, 502), .216)
            body['land'] = register(collapse, (631, 0, 1263, 623), (1035, 502), .210)
            body['fallen'] = register(corpse, (0, 0, 631, 623), (406, 489), .205)
        else:
            body['arc'] = register(sweep, (0, 599, 656, 1199), (241, 1120), .228)
            body['recover'] = register(sweep, (656, 599, 1312, 1199), (922, 1125), .228)
            body['slump'] = register(collapse, (0, 623, 631, 1246), (289, 1104), .216, mirror=True)
            body['land'] = register(collapse, (631, 623, 1263, 1246), (945, 1104), .210)
            body['fallen'] = register(corpse, (631, 623, 1263, 1246), (947, 1119), .205)
        for frame in ('kneel', 'slump', 'land', 'fallen'):
            body[frame] = add_dropped_weapon(body[frame], pole, frame)
        cels[view] = body
    # Use matching left counterparts for the front and rear animation sets.
    for left, right in (('sw', 'se'), ('nw', 'ne')):
        cels[left] = {name: frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                      for name, frame in cels[right].items()}
    return cels


def save_preview(cels):
    frames, times = [], []
    order = ('idle', 'attack', 'death', 'walk', 'hurt', 'attack-hook', 'cast', 'phase-transition')
    for action in order:
        playback, impact, poses = CLIPS[action]
        for index, (pose, ms) in enumerate(poses):
            width, height = SIZE
            frame = Image.new('RGB', (width * len(ROWS), height + 44), '#262332')
            draw = ImageDraw.Draw(frame)
            label = f'VHAROK / {action.upper()}'
            if index == impact:
                label += '  /  IMPACT'
            draw.text((14, 8), label, fill='#efe5f5')
            for column, (view, clock) in enumerate(CLOCK_ORDER.items()):
                cel = cels[view][pose]
                frame.paste(cel, (column * width, 21), cel)
                draw.text((column * width + 74, height + 26), f"{clock} O'CLOCK", fill='#a7d9da')
            frames.append(frame)
            times.append(ms or 1000)
        if playback == 'loop':
            frames.extend(frames[-len(poses):])
            times.extend(times[-len(poses):])
    frames[0].save(KIT / f'{PREFIX}-preview.gif', save_all=True, append_images=frames[1:],
                   duration=times, loop=0, disposal=2)


def build():
    manifest_path = KIT / f'{PREFIX}-animation.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    manifest['frameSize'] = dict(zip(('width', 'height'), SIZE))
    manifest['groundAnchor'] = dict(zip(('x', 'y'), GROUND))
    manifest['rowOrder'] = list(ROWS)
    cels = load_cels()
    width, height = SIZE
    for action, (playback, impact, poses) in CLIPS.items():
        sheet = Image.new('RGBA', (width * len(poses), height * len(ROWS)))
        for row, view in enumerate(ROWS):
            for index, (pose, _) in enumerate(poses):
                cel = cels[view][pose]
                left, top, right, bottom = cel.getbbox()
                if min(left, top, width - right, height - bottom) < 2:
                    raise ValueError(f'{action} {view} {pose} needs a larger frame')
                sheet.paste(cel, (index * width, row * height))
        sheet.save(KIT / f'{PREFIX}-{action}-4dir.png', optimize=True)
        clip = {'framesPerDirection': len(poses), 'durationMs': [ms for _, ms in poses], 'playback': playback}
        if impact is not None:
            clip['impactIndex'] = impact
        manifest['clips'][action] = clip
    manifest_path.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    save_preview(cels)


if __name__ == '__main__':
    build()
