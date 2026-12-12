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
ACTION = ('wind', 'contact', 'follow', 'channel', 'release', 'recoil')

# Ground registrations in the source atlases. The body stays at the same
# pixel scale through anticipation, contact, and recovery.
MOTION_PIVOTS = {
    'se': ((254, 476), (767, 476), (1279, 476), (249, 991), (761, 991), (1270, 994)),
    'ne': ((226, 485), (734, 485), (1234, 486), (231, 990), (739, 992), (1242, 993)),
}
ACTION_PIVOTS = {
    'se': ((232, 444), (700, 440), (1212, 440), (232, 985), (702, 985), (1234, 986)),
    'ne': ((213, 452), (666, 441), (1175, 443), (216, 981), (682, 982), (1238, 981)),
}
DEATH_CELS = ('stagger', 'fall', 'fallen')
DEATH_PIVOTS = {
    'se': ((386, 683), (1014, 682), (1785, 678)),
    'ne': ((334, 679), (1002, 680), (1735, 672)),
}
REAR_ACTION_REGIONS = ((0, 0, 457, 490), (457, 0, 988, 490), (988, 0, 1536, 490),
                       (0, 490, 450, 1024), (450, 490, 1024, 1024), (1024, 490, 1536, 1024))

# Windup lengths match the simulation's existing cue times. Holds and pose
# changes supply the rhythm of each clip.
CLIPS = {
    'idle': ('loop', None, [('idle', 190), ('inhale', 150), ('exhale', 180), ('inhale', 150), ('idle', 130)]),
    'walk': ('loop', None, [('stride', 148), ('pass', 174), ('plant', 174), ('exhale', 176)]),
    'hurt': ('once', None, [('recoil', 90), ('idle', 85)]),
    'attack': ('once', 4, [
        ('idle', 60), ('recover', 80), ('wind', 210), ('arc', 70),
        ('contact', 110), ('follow', 120), ('recover', 110), ('idle', 70),
    ]),
    'attack-hook': ('once', 3, [
        ('idle', 80), ('follow', 190), ('contact', 150),
        ('arc', 78), ('wind', 94), ('recover', 138), ('idle', 100),
    ]),
    'cast': ('once', 4, [
        ('idle', 70), ('recover', 100), ('wind', 150), ('channel', 340),
        ('release', 112), ('recover', 128), ('idle', 160),
    ]),
    'phase-transition': ('once', None, [
        ('idle', 140), ('recoil', 180), ('wind', 200), ('channel', 460),
        ('release', 160), ('follow', 240), ('recover', 220), ('idle', 400),
    ]),
    'death': ('hold-last', None, [
        ('idle', 112), ('recoil', 208), ('stagger', 220), ('fall', 176),
        ('fallen', 1444), ('fallen', 0),
    ]),
}


def crisp(image, cutoff):
    image = image.convert('RGBA')
    image.putalpha(image.getchannel('A').point(lambda alpha: 255 if alpha >= cutoff else 0))
    return image


def register(image, region, pivot, scale):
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
    x, y = (GROUND[0] + dx, GROUND[1] + dy)
    if x < 2 or y < 2 or x + sampled.width > SIZE[0] - 2 or y + sampled.height > SIZE[1] - 2:
        raise ValueError(f'Cel {region} with pivot {pivot} overflows the frame: {(x, y, sampled.size)}')
    out = Image.new('RGBA', SIZE)
    out.paste(sampled, (x, y))
    return out


def atlas(style, view, names, pivots, scale, regions=None):
    source = Image.open(KIT / f'source/vharok-cels-{style}-{view}.png')
    if regions is None:
        row_split = source.height // 2
        regions = [(column * source.width // 3, row_split if row else 0,
                    (column + 1) * source.width // 3, source.height if row else row_split)
                   for row in range(2) for column in range(3)]
    return {name: register(source, region, pivot, scale)
            for name, region, pivot in zip(names, regions, pivots, strict=True)}


def dropped_weapon():
    source = crisp(Image.open(KIT / 'source/vharok-scythe.png'), 118)
    weapon = source.crop(source.getbbox())
    return crisp(weapon.resize((round(weapon.width * .08), round(weapon.height * .08)),
                               Image.Resampling.BOX), 112)


def add_dropped_weapon(body, weapon, frame, behind):
    # The discarded prop only translates and rotates as it falls.
    angles = {'stagger': -4, 'fall': -21, 'fallen': -38}
    bottoms = {'stagger': 154, 'fall': 170, 'fallen': 177}
    offsets = {'stagger': 14, 'fall': 24, 'fallen': 31}
    pole = weapon.rotate(angles[frame], expand=True, resample=Image.Resampling.NEAREST)
    pole = pole.crop(pole.getbbox())
    prop = Image.new('RGBA', SIZE)
    prop.paste(pole, (GROUND[0] + offsets[frame] - pole.width // 2, bottoms[frame] - pole.height))
    return Image.alpha_composite(prop, body) if behind else Image.alpha_composite(body, prop)


def load_cels():
    cels = {}
    sweep = Image.open(KIT / 'source/vharok-cels-sweep.png')
    pole = dropped_weapon()
    death_regions = ((0, 0, 665, 724), (665, 0, 1365, 724), (1365, 0, 2172, 724))
    for view in ('se', 'ne'):
        body = atlas('motion', view, MOTION, MOTION_PIVOTS[view], .261)
        regions = REAR_ACTION_REGIONS if view == 'ne' else None
        body.update(atlas('action', view, ACTION, ACTION_PIVOTS[view], .265, regions))
        body.update(atlas('death', view, DEATH_CELS, DEATH_PIVOTS[view], .148, death_regions))
        if view == 'se':
            body['arc'] = register(sweep, (0, 0, 768, 512), (318, 452), .232)
            body['recover'] = register(sweep, (768, 0, 1536, 512), (1076, 453), .232)
        else:
            body['arc'] = register(sweep, (0, 512, 768, 1024), (319, 973), .232)
            body['recover'] = register(sweep, (768, 512, 1536, 1024), (1078, 975), .232)
        for frame in DEATH_CELS:
            body[frame] = add_dropped_weapon(body[frame], pole, frame, behind=view == 'ne')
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
