"""Pack Dragoon's generated pose art and winged halberd into registered sprite layers."""
import json
from math import hypot
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1] / 'assets/characters/dragoon'
SOURCE = ROOT / 'source'
POSE_SOURCE = SOURCE / 'wizard-style'
OUT = ROOT / 'modular'
CELL = (112, 96)
GROUND = (56, 72)
FACINGS = ('se', 'sw', 'nw', 'ne')

# Each source pose records column, row, native height, pelvis x and both wrist centers.
# Pose coordinates use the source atlas, before cropping and nearest-neighbour packing.
FRONT = {
    'ready': ('combat-poses', 0, 0, 36, 228, (189, 326), (319, 312)),
    'windup': ('combat-poses', 0, 1, 33, 224, (116, 672), (273, 765)),
    'thrust': ('combat-poses', 0, 2, 31, 233, (258, 1178), (341, 1197)),
    'lift': ('combat-poses', 0, 3, 34, 220, (143, 1462), (351, 1491)),
    'sweep': ('skill-death-poses', 0, 0, 36, 226, (240, 334), (336, 268)),
    'dive': ('skill-death-poses', 0, 1, 31, 183, (148, 579), (313, 812)),
    'kneel': ('skill-death-poses', 0, 2, 30, 209, (182, 1194), (313, 1273)),
    'fallen': ('skill-death-poses', 0, 3, 20, 197, None, None),
    'walk-a': ('walk-poses', 0, 0, 36, 225, (209, 330), (324, 284)),
    'walk-b': ('walk-poses', 0, 1, 36, 221, (218, 759), (315, 716)),
    'walk-c': ('walk-poses', 0, 2, 35, 226, (245, 1184), (318, 1166)),
    'walk-d': ('walk-poses', 0, 3, 36, 222, (217, 1605), (319, 1567)),
}
BACK = {
    'ready': ('combat-poses', 1, 0, 36, 651, (560, 311), (731, 314)),
    'windup': ('combat-poses', 1, 1, 33, 660, (550, 689), (748, 760)),
    'thrust': ('combat-poses', 1, 2, 31, 651, (703, 1145), (774, 1107)),
    'lift': ('combat-poses', 1, 3, 34, 636, (527, 1481), (741, 1477)),
    'sweep': ('skill-death-poses', 1, 0, 36, 658, (563, 318), (779, 246)),
    'dive': ('skill-death-poses', 1, 1, 31, 632, (578, 578), (765, 815)),
    'kneel': ('skill-death-poses', 1, 2, 30, 651, (563, 1168), (747, 1274)),
    'fallen': ('skill-death-poses', 1, 3, 20, 665, None, None),
    'walk-a': ('walk-poses', 1, 0, 36, 653, (680, 319), (737, 274)),
    'walk-b': ('walk-poses', 1, 1, 36, 650, (688, 743), (743, 704)),
    'walk-c': ('walk-poses', 1, 2, 35, 654, (676, 1183), (754, 1136)),
    'walk-d': ('walk-poses', 1, 3, 36, 646, (687, 1594), (742, 1554)),
}

# Native crop of the original cap in each pose. Retain hands outside these boxes.
HELM_BOXES = (
    {
        'ready': (4, 0, 25, 17), 'windup': (4, 0, 25, 17), 'thrust': (6, 0, 28, 16),
        'lift': (6, 0, 26, 18), 'sweep': (4, 0, 27, 18), 'dive': (11, 0, 32, 18),
        'kneel': (6, 0, 28, 17), 'fallen': (12, 0, 33, 16), 'walk-a': (4, 0, 26, 18),
        'walk-b': (3, 0, 25, 18), 'walk-c': (5, 0, 27, 18), 'walk-d': (4, 0, 26, 17),
    },
    {
        'ready': (0, 0, 21, 16), 'windup': (3, 0, 24, 17), 'thrust': (2, 0, 24, 16),
        'lift': (3, 0, 24, 17), 'sweep': (0, 0, 23, 17), 'dive': (9, 0, 30, 17),
        'kneel': (7, 0, 28, 18), 'fallen': (13, 0, 35, 16), 'walk-a': (0, 0, 22, 17),
        'walk-b': (0, 0, 22, 17), 'walk-c': (0, 0, 23, 17), 'walk-d': (0, 0, 22, 17),
    },
)


# Key drawings retain the same native body scale. These offsets move each whole pose.
# Times are milliseconds. FX start exactly on their named animation cues.
CLIPS = {
    'idle': [('ready', 0, 0, 210), ('ready', 0, -1, 190), ('ready', 0, -1, 180), ('ready', 0, 0, 220)],
    'walk': [('walk-a', 0, 0, 80), ('walk-b', 0, -1, 75), ('walk-b', 0, -1, 65),
             ('walk-c', 0, 0, 80), ('walk-d', 0, -1, 75), ('walk-d', 0, -1, 65)],
    'attack': [('ready', 0, 0, 95), ('windup', -3, 1, 110), ('windup', -2, 1, 60),
               ('thrust', 5, 1, 55), ('thrust', 4, 1, 75), ('windup', 0, 0, 75), ('ready', 0, 0, 100)],
    'cast': [('ready', 0, 0, 100), ('windup', -2, 1, 95), ('windup', -1, 1, 90),
             ('lift', 1, -3, 70), ('lift', 1, -5, 90)],
    'skyward-leap': [('windup', -2, 0, 80), ('lift', 0, -8, 70), ('lift', 2, -18, 80),
                     ('dive', 3, -27, 80), ('dive', 6, -16, 70), ('dive', 8, -5, 55),
                     ('kneel', 7, 1, 90), ('windup', 3, 1, 100), ('ready', 0, 0, 110)],
    'piercing-skewer': [('ready', 0, 0, 100), ('windup', -3, 0, 115), ('windup', -4, 0, 90),
                        ('thrust', 6, 1, 55), ('thrust', 8, 1, 75), ('thrust', 6, 1, 75),
                        ('windup', 2, 0, 80), ('ready', 0, 0, 100)],
    'dragonrend-sweep': [('ready', 0, 0, 100), ('windup', -2, 0, 95), ('sweep', -1, 0, 65),
                        ('sweep', 0, -1, 65), ('sweep', 1, 0, 55), ('sweep', 1, 0, 50),
                        ('sweep', 1, 0, 85), ('windup', 0, 0, 85), ('ready', 0, 0, 110)],
    'death': [('ready', 0, 0, 70), ('windup', -2, 1, 90), ('kneel', -2, 0, 100),
              ('kneel', 1, 2, 95), ('fallen', 3, 0, 95), ('fallen', 4, 0, 0)],
}
SWEEP_TURN = {2: 0, 3: 1, 4: 2, 5: 3, 6: 0}
CUES = {
    'attack': {'impactIndex': 3, 'effects': [{'id': 'basic-thrust', 'startIndex': 3}]},
    'cast': {'releaseIndex': 3},
    'skyward-leap': {'impactIndex': 6, 'effects': [
        {'id': 'skyward-takeoff', 'startIndex': 1},
        {'id': 'skyward-descent', 'startIndex': 3, 'endIndex': 6},
        {'id': 'skyward-landing-dust', 'startIndex': 6},
        {'id': 'skyward-landing-ring', 'startIndex': 6},
    ]},
    'piercing-skewer': {'impactIndex': 3, 'effects': [
        {'id': 'piercing-skewer', 'startIndex': 3}, {'id': 'piercing-hit-spark', 'trigger': 'each-target-contact'},
    ]},
    'dragonrend-sweep': {'impactIndex': 6, 'effects': [
        {'id': 'dragonrend-sweep-back', 'startIndex': 2},
        {'id': 'dragonrend-sweep-front', 'startIndex': 2},
    ]},
}


def point(pair):
    return None if pair is None else dict(zip(('x', 'y'), pair, strict=True))


def open_rgba(name, folder=SOURCE):
    with Image.open(folder / f'{name}.png') as image:
        return image.convert('RGBA')


def pixel_alpha(image):
    image.putalpha(image.getchannel('A').point(lambda alpha: 255 if alpha >= 160 else 0))
    return image


def normalized_pose(spec):
    name, col, row, height, pelvis, rear, lead = spec
    image = atlas_sources[name]
    cols, rows = GRID[name]
    x = round(col * image.width / cols)
    y = round(row * image.height / rows)
    clipped = pixel_alpha(image.crop((x, y, round((col + 1) * image.width / cols), round((row + 1) * image.height / rows))))
    # Find significant rows/columns so a stray generated speck cannot resize a character.
    mask = clipped.getchannel('A')
    min_cols = max(5, clipped.height // 40)
    min_rows = max(5, clipped.width // 40)
    pixels = mask.tobytes()
    valid_x = [i for i in range(mask.width) if sum(pixels[i::mask.width]) >= 255 * min_cols]
    valid_y = [i for i in range(mask.height) if sum(pixels[i * mask.width:(i + 1) * mask.width]) >= 255 * min_rows]
    left, top, right, bottom = min(valid_x), min(valid_y), max(valid_x) + 1, max(valid_y) + 1
    clipped = clipped.crop((left, top, right, bottom))
    target_width = round(clipped.width * height / clipped.height)
    sprite = clipped.resize((target_width, height), Image.Resampling.NEAREST)
    return sprite, round((pelvis - x - left) * target_width / clipped.width), [
        None if g is None else (
            round((g[0] - x - left) * target_width / clipped.width),
            round((g[1] - y - top) * height / clipped.height),
        ) for g in (rear, lead)
    ]


def pack(rows, size=CELL):
    w, h = size
    atlas = Image.new('RGBA', (w * len(rows[0]), h * len(rows)))
    for ri, row in enumerate(rows):
        for ci, cell in enumerate(row):
            atlas.paste(cell, (ci * w, ri * h))
    return atlas


def draw_halberd(layer, rear, lead, gripping=True, forward_grip=39):
    dx, dy = lead[0] - rear[0], lead[1] - rear[1]
    distance = hypot(dx, dy)
    if distance == 0:
        raise ValueError('Halberd grips overlap')
    ux, uy = dx / distance, dy / distance
    # The weapon's length stays stable. Where the mitts hold it can change by pose.
    width_scale = min(1.05, max(0.77, 0.90 + (distance - 11) * 0.009))
    if not gripping:
        forward_grip = 35
    a = ux / width_scale
    b = uy / width_scale
    layer.alpha_composite(weapon.transform(CELL, Image.Transform.AFFINE, (
        a, b, forward_grip - a * lead[0] - b * lead[1],
        -uy, ux, shaft_y + uy * lead[0] - ux * lead[1],
    ), resample=Image.Resampling.NEAREST))
    return (
        round(lead[0] + ux * width_scale * (weapon.width - 1 - forward_grip)),
        round(lead[1] + uy * width_scale * (weapon.width - 1 - forward_grip)),
    )


def hand(layer, body, center, bright):
    # Grip cap drawn over the shaft. Sample the frame's gauntlet so the wrist seam matches.
    x, y = center
    ink = '#171822'
    mid = '#756b80' if bright else '#5c515f'
    light = '#a49bae' if bright else '#827788'
    draw = ImageDraw.Draw(layer)
    draw.polygon([(x-2,y-2),(x+1,y-2),(x+2,y-1),(x+2,y+1),(x+1,y+2),(x-1,y+2),(x-2,y+1)], fill=ink)
    sampled = body.getpixel((x, y))
    if sampled[3] and 63 < max(sampled[:3]) < 185 and abs(sampled[0] - sampled[2]) < 58:
        mid = sampled[:3]
    draw.line((x-1,y,x+1,y), fill=mid)
    draw.line((x-1,y-1,x,y-1), fill=light)
    draw.point((x+1,y+1), fill=mid)


def redirect_wrist(body, old, new):
    """Bend the sleeve out from its elbow while keeping the original gauntlet pixels."""
    x, y = old
    dy = new[1] - y
    area = (x - 6, y - 4, x + 5, y + 4)
    patch = body.crop(area)
    ImageDraw.Draw(body).rectangle((area[0], area[1], area[2] - 1, area[3] - 1), fill=(0, 0, 0, 0))
    for i in range(patch.width):
        travel = min(1, i / 6)
        body.paste(patch.crop((i, 0, i + 1, patch.height)), (area[0] + i, area[1] + round(dy * travel)))


def helm_layer(back, bowed):
    width, height = helm_source.size
    x = width // 2 if back else 0
    y = height // 2 if bowed else 0
    cell = pixel_alpha(helm_source.crop((x, y, x + width // 2, y + height // 2)))
    return cell.crop(cell.getbbox())


def fit_dragon_helm(body, key, back, x, y, grips):
    left, top, right, bottom = HELM_BOXES[back][key]
    w, h = right - left, bottom - top
    bowed = key in ('dive', 'kneel', 'fallen')
    helm = helms[back, bowed].resize((w + 1, h + 1), Image.Resampling.NEAREST)
    if key == 'fallen':
        helm = helm.rotate(-15 if not back else -10, resample=Image.Resampling.NEAREST, expand=True)
        helm = helm.resize((w + 1, h), Image.Resampling.NEAREST)
    width, height = body.size
    erase = Image.new('L', (width, height))
    mask = ImageDraw.Draw(erase)
    mask.polygon([
        (x+left, y+top), (x+right, y+top), (x+right, y+bottom-4),
        (x+right-3, y+bottom-1), (x+left+4, y+bottom-1), (x+left, y+bottom-4),
    ], fill=255)
    # Preserve the raised near gauntlet when it crosses the helm silhouette.
    keep_hands = key in ('lift', 'dive', 'sweep')
    if keep_hands:
        for grip in grips:
            gx,gy = grip
            mask.ellipse((gx-2,gy-2,gx+2,gy+2), fill=0)
    old_body = body.copy()
    body.paste((0,0,0,0), mask=erase)
    body.alpha_composite(helm,(x+left-1, y+top))
    if keep_hands:
        for gx,gy in grips:
            glove = old_body.crop((gx-2,gy-2,gx+3,gy+3))
            body.alpha_composite(glove,(gx-2,gy-2))


def black_contour(body):
    alpha = body.getchannel('A')
    edge = ImageChops.subtract(alpha, alpha.filter(ImageFilter.MinFilter(3)))
    dark = Image.new('RGBA', CELL, '#14131a')
    dark.putalpha(edge.point(lambda a: round(a * 0.83)))
    body.alpha_composite(dark)


def render_frame(action, facing, index, key, dx, dy):
    art_facing = (facing + SWEEP_TURN.get(index, 0)) % 4 if action == 'dragonrend-sweep' else facing
    back = art_facing >= 2
    mirror = art_facing in (1, 2)
    art, hip, local_grips = poses[back][key]
    x = GROUND[0] - hip + dx
    y = GROUND[1] - art.height + 1 + dy
    body = Image.new('RGBA', CELL)
    body.paste(art, (x, y))
    rear, lead = [(None if g is None else (x + g[0], y + g[1])) for g in local_grips]
    fit_dragon_helm(body, key, back, x, y, (rear, lead))
    if key == 'thrust':
        rise = round((lead[0] - rear[0]) / 2)
        new_lead = (lead[0], rear[1] + (-rise if back else rise))
        if new_lead != lead:
            redirect_wrist(body, lead, new_lead)
            lead = new_lead
    if key == 'ready' and lead[1] >= rear[1]:
        # Keep the loaded halberd slightly tip-up even on the rear view.
        new_lead = (lead[0], rear[1] - 2)
        redirect_wrist(body, lead, new_lead)
        lead = new_lead
    if action == 'idle' and dy:
        # Keep planted boots anchored while the upper body breathes.
        base_y = GROUND[1] - art.height + 1
        lower = art.crop((0, art.height - 11, art.width, art.height))
        start = base_y + art.height - 11
        ImageDraw.Draw(body).rectangle((x, start, x + art.width - 1, GROUND[1] + 1), fill=(0,0,0,0))
        body.alpha_composite(lower, (x, start))
    black_contour(body)
    gear = Image.new('RGBA', CELL)
    dropped = action == 'death' and index >= 2
    if dropped:
        ground_y = GROUND[1] + min(5, index)
        rear = (GROUND[0] - 7, ground_y)
        lead = (GROUND[0] + 8, ground_y + (-5 if back else 5))
    ahead_of_body = back and not dropped
    forward_grip = 31 if ahead_of_body and key in ('ready', 'walk-a', 'walk-b', 'walk-c', 'walk-d', 'thrust') else 39
    tip = draw_halberd(gear, rear, lead, not dropped, forward_grip)
    if ahead_of_body:
        # From the rear, the back plate and cape hide the section held in front of the torso.
        gear.paste((0, 0, 0, 0), mask=body.getchannel('A'))
    if key == 'lift' and not dropped:
        # The middle of the shaft passes behind the raised helmet in this pose.
        clear_mask = Image.new('L', CELL)
        left, right = sorted((rear[0], lead[0]))
        for px in range(left + 3, right - 2):
            for py in range(y, y + 15):
                clear_mask.putpixel((px, py), body.getpixel((px, py))[3])
        gear.paste((0, 0, 0, 0), mask=clear_mask)
    if not dropped:
        hand(gear, body, rear, False)
        hand(gear, body, lead, True)
    if mirror:
        body = ImageOps.mirror(body)
        gear = ImageOps.mirror(gear)
        rear, lead, tip = [(CELL[0] - 1 - px, py) for px, py in (rear, lead, tip)]
    sockets = {
        'rearGrip': point(rear) if not dropped else None,
        'forwardGrip': point(lead) if not dropped else None,
        'spearTip': point(tip), 'weaponDropped': dropped,
        'shaftAxis': point((tip[0]-lead[0], tip[1]-lead[1])),
        'artFacing': FACINGS[art_facing],
        'shaftOccludedByTorso': ahead_of_body,
        'forwardGripShaftX': forward_grip if not dropped else None,
    }
    for name, image in [('body', body), ('gear', gear)]:
        assert (box := image.getbbox()) and box[0] > 0 and box[1] > 0 and box[2] < CELL[0] and box[3] < CELL[1], (
            action, FACINGS[facing], index, name, box)
    return body, gear, sockets


GRID = {name: (2,4) for name in ('combat-poses', 'skill-death-poses', 'walk-poses')}
atlas_sources = {name: open_rgba(name, POSE_SOURCE) for name in GRID}
helm_source = open_rgba('dragon-helm', POSE_SOURCE)
helms = {(back, bowed): helm_layer(back, bowed) for back in (False,True) for bowed in (False,True)}
poses = [{k: normalized_pose(v) for k, v in facing.items()} for facing in (FRONT, BACK)]
raw_weapon = pixel_alpha(open_rgba('halberd'))
bbox = raw_weapon.getchannel('A').getbbox()
raw_weapon = raw_weapon.crop(bbox)
weapon = raw_weapon.resize((61, 17), Image.Resampling.NEAREST)
# The source shaft row is the solid centerline running across the haft and spear tip.
shaft_y = max(range(weapon.height), key=lambda y: sum(weapon.getpixel((x, y))[3] for x in range(7, 44)))


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    weapon.save(OUT / 'winged-iron-halberd.png')
    manifest = {
        'id': 'dragoon', 'name': 'Dragoon', 'role': 'melee', 'rangeTiles': 1.8,
        'frameSize': dict(zip(('width','height'), CELL, strict=True)),
        'visibleIdleHeightPx': 36,
        'groundAnchor': point(GROUND), 'rowOrder': FACINGS,
        'bodySheetPattern': 'dragoon-body-{action}-4dir.png',
        'weaponSheetPattern': 'dragoon-hand-halberd-{action}-4dir.png',
        'weapon': {'id': 'winged-iron-halberd', 'file': 'winged-iron-halberd.png', 'shaftCenterY': shaft_y},
        'effectsManifest': 'skills/effects.json',
        'passiveEffects': {
            'tailwind-stride': {'effect': 'tailwind-stride', 'trigger': 'movement-skill', 'activeMs': 2000},
            'impale': {'effect': 'impale-glint', 'trigger': 'qualifying-critical-hit', 'rangeTiles': [1.5, 1.8]},
        },
        'clips': {},
    }
    rendered = {}
    for action, clip in CLIPS.items():
        rows = [[render_frame(action, face, i, k, dx, dy) for i, (k, dx, dy, _) in enumerate(clip)] for face in range(4)]
        body_rows = [[f[0] for f in row] for row in rows]
        gear_rows = [[f[1] for f in row] for row in rows]
        pack(body_rows).save(OUT / manifest['bodySheetPattern'].format(action=action))
        pack(gear_rows).save(OUT / manifest['weaponSheetPattern'].format(action=action))
        rendered[action] = rows
        manifest['clips'][action] = {
            'framesPerDirection': len(clip),
            'playback': 'loop' if action in ('idle', 'walk') else 'hold-last' if action == 'death' else 'once',
            'durationMs': [f[3] for f in clip],
            **CUES.get(action, {}),
            'sockets': {facing: [f[2] for f in row] for facing, row in zip(FACINGS, rows, strict=True)},
        }
    (OUT / 'animation-and-equipment.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    return manifest, rendered


if __name__ == '__main__':
    build()
    print('Packed eight Dragoon clips across four facings.')

