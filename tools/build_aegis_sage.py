"""Compile the Aegis Sage's editable body and book poses into a modular art kit."""
import json
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1] / 'assets/characters/aegis-sage'
SOURCE = ROOT / 'source'
OUT = ROOT / 'modular'
SIZE = 64
GROUND = (32, 51)
FACING = ('se', 'sw', 'nw', 'ne')
# Positive screen x is the character's left on both front views. Negative on the rear.
LEFT = {'se': (1, -1), 'sw': (1, 1), 'nw': (-1, 1), 'ne': (-1, -1)}
FORWARD = {'se': 1, 'sw': -1, 'nw': -1, 'ne': 1}


@dataclass(frozen=True)
class Beat:
    pose: str
    ms: int
    breath: int = 0
    lean: int = 0
    book: str = 'closed'
    reach: int = 0
    lift: int = 0
    tilt: int = 0
    light: int = 0


HELD = Beat('gather', 110, -1, -1, 'open', 9, 3, -2)
CLIPS = {
    'idle': ('loop', [
        Beat('ready', 235), Beat('ready', 205, 1, lift=1, tilt=4),
        Beat('ready', 210, 2, lift=2, tilt=1), Beat('ready', 230, 1, lift=1, tilt=-3),
    ]),
    'walk': ('loop', [
        Beat('step-a', 82), Beat('pass-a', 75, -1, lift=-1, tilt=-3),
        Beat('pass-a', 72, 1, lift=1, tilt=-4), Beat('step-b', 82, lift=2),
        Beat('pass-b', 75, -1, lift=1, tilt=4), Beat('pass-b', 72, 1, tilt=2),
    ]),
    'attack': ('once', [
        Beat('ready', 90), Beat('draw', 105, lean=-1, reach=1, tilt=9, light=1),
        Beat('flick', 55, lean=1, reach=3, tilt=12, light=2),
        Beat('flick', 70, lean=2, reach=2, lift=1, tilt=6, light=1),
        Beat('draw', 92, lean=1, lift=1, tilt=-4), Beat('ready', 95),
    ]),
    'cast-windup': ('once', [
        Beat('ready', 100), Beat('draw', 95, -1, -1, reach=3, lift=1, tilt=-5),
        Beat('gather', 90, -2, -2, 'ajar', 6, 2, -6),
        Beat('gather', 100, -2, -1, 'open', 8, 3, -4), HELD,
    ]),
    'cast-hold': ('loop', [
        HELD, Beat('gather', 110, -1, -1, 'open', 9, 4, 1),
        Beat('gather', 110, -2, -1, 'open', 9, 3, 2), HELD,
    ]),
    'cast-release': ('once', [
        HELD, Beat('gather', 78, 0, 0, 'open', 9, 4, 4),
        Beat('push', 60, 0, 2, 'open', 8, 4, 7, 2),
        Beat('push', 85, -1, 1, 'open', 6, 2, 4, 1),
        Beat('draw', 90, 0, 1, 'ajar', 3, 1, -6),
        Beat('draw', 88, 0, 0, 'closed', 1, -1, -4), Beat('ready', 130),
    ]),
    'death': ('hold-last', [
        Beat('ready', 85), Beat('ready', 100, -3, -1, tilt=5),
        Beat('knee', 115, lift=-2, tilt=12), Beat('knee', 105, -2, 1, lift=-9, tilt=21),
        Beat('fallen', 115, lift=-20, tilt=35), Beat('fallen', 100, book='landed', tilt=4),
        Beat('fallen', 0, book='landed'),
    ]),
}
HEIGHTS = {
    'ready': 36, 'draw': 36, 'flick': 36, 'gather': 34, 'push': 36,
    'step-a': 36, 'pass-a': 36, 'step-b': 36, 'pass-b': 36, 'knee': 25, 'fallen': 15,
}
CAST_POSES = ('ready', 'draw', 'flick', 'gather', 'push')
MOTION_POSES = ('step-a', 'pass-a', 'step-b', 'pass-b', 'knee', 'fallen')
RELEASES = {'attack': 2, 'cast-release': 2}
FX_VARIANTS = {
    'basic': {'clip': 'attack', 'projectile': 'gold-dart', 'impact': 'gold-dart-impact'},
    'ward': {'clip': 'cast-release', 'projectile': 'ward-ring', 'impact': 'ward-shield'},
    'burst': {'clip': 'cast-release', 'projectile': 'burst-bolt', 'impact': 'burst-fracture'},
}
# Frame-local hand markers are measured against the silhouette, before pose deformation.
PALMS = {
    'se': {'flick': (.88,.52), 'gather': (.12,.50), 'push': (.88,.50)},
    'sw': {'flick': (.12,.52), 'gather': (.90,.44), 'push': (.12,.50)},
    'nw': {'flick': (.12,.49), 'gather': (.88,.43), 'push': (.12,.48)},
    'ne': {'flick': (.89,.50), 'gather': (.89,.45), 'push': (.89,.48)},
}


def load(name):
    with Image.open(SOURCE / (name + '.png')) as image:
        return image.convert('RGBA')


def isolate(atlas, column, row, rows, columns=2):
    width, height = atlas.size
    pose = atlas.crop((column * width // columns, row * height // rows,
                       (column + 1) * width // columns, (row + 1) * height // rows))
    mask = pose.getchannel('A').point(lambda alpha: 255 if alpha >= 175 else 0)
    pose.putalpha(mask)
    # Ignore isolated edge pixels from the source mesh before normalizing proportions.
    cut = mask.getbbox()
    if not cut:
        raise ValueError(f'Empty source cell {column}, {row}')
    return pose.crop(cut)


def normalize(pose, height):
    return pose.resize((round(pose.width * height / pose.height), height), Image.Resampling.NEAREST)


def load_poses():
    cast_east, cast_west, motion = (load(name) for name in
        ('cast-east-poses', 'cast-west-poses', 'walk-death-poses'))
    all_poses = {}
    for facing in FACING:
        west = FORWARD[facing] < 0
        back = int(facing in ('ne', 'nw'))
        poses = {}
        for i, key in enumerate(CAST_POSES):
            poses[key] = normalize(isolate(cast_west if west else cast_east, back, i, 5), HEIGHTS[key])
        for i, key in enumerate(MOTION_POSES):
            art = normalize(isolate(motion, back, i, 6), HEIGHTS[key])
            poses[key] = ImageOps.mirror(art) if west else art
        all_poses[facing] = poses
    return all_poses


def load_books():
    atlas = load('grimoire-poses')
    return {key: normalize(isolate(atlas, i % 2, i // 2, 2), height)
            for i, (key, height) in enumerate((('front', 14), ('rear', 14), ('open', 14), ('landed', 11)))}


def breathe(image, n, point):
    """Keep the last rows stationary and move the shoulders before the robe hem."""
    lower = max(1, image.height // 5)
    cut = image.height - lower
    upper = image.crop((0, 0, image.width, cut))
    body = Image.new('RGBA', (image.width, image.height + n))
    body.paste(upper.resize((image.width, cut + n), Image.Resampling.NEAREST), (0, 0))
    body.paste(image.crop((0, cut, image.width, image.height)), (0, cut + n))
    if point:
        x, y = point
        point = (x, round(y * (cut + n) / cut) if y < cut else y + n)
    return body, point


def body_frame(poses, facing, beat):
    art = poses[beat.pose]
    marker = PALMS[facing].get(beat.pose)
    palm = tuple(round(v * (size - 1)) for v, size in zip(marker, art.size)) if marker else None
    art, palm = breathe(art, beat.breath, palm)
    # The torso stays on its original axis even when a hand reaches beyond the body.
    extension = {'flick': 2, 'push': 3, 'fallen': 4}.get(beat.pose, 0)
    x = GROUND[0] - art.width // 2 + FORWARD[facing] * (beat.lean + extension)
    y = GROUND[1] - art.height
    body = Image.new('RGBA', (SIZE, SIZE))
    body.paste(art, (x, y))
    return body, (x + palm[0], y + palm[1]) if palm else None


def book_frame(books, facing, beat):
    side, depth = LEFT[facing]
    rotation = beat.tilt * side
    form = beat.book
    closed = 'front' if facing in ('se', 'sw') else 'rear'
    if form == 'landed':
        art = books['landed']
        x, y = GROUND[0] + side*21, GROUND[1] - 4 + depth*2
    elif form in ('open', 'ajar'):
        art = books['open']
        if form == 'ajar':
            art = art.resize((round(art.width * .72), art.height), Image.Resampling.NEAREST)
        x, y = GROUND[0] + side*(19 - beat.reach), 24 + depth - beat.lift
    else:
        art = books[closed]
        if facing in ('sw', 'nw'):
            art = ImageOps.mirror(art)
        x, y = GROUND[0] + side*(18 - beat.reach), 27 + 2*depth - beat.lift
    if beat.light:
        art = art.copy()
        ink = ImageDraw.Draw(art)
        px = art.width // 2 + (side if form == 'closed' else 0)
        py = art.height // 2
        ink.line((px-1, py, px+1, py), fill='#ffe4a0')
        ink.point((px, py), fill='#f2fbff')
        if beat.light == 2:
            ink.line((px, py-1, px, py+1), fill='#f2fbff')
    art = art.rotate(rotation, resample=Image.Resampling.NEAREST, expand=True)
    book = Image.new('RGBA', (SIZE, SIZE))
    book.paste(art, (x - art.width//2, y - art.height//2))
    return book, (x, y), depth > 0


def point(xy):
    return {'x': xy[0], 'y': xy[1]} if xy else None


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')


def pack():
    poses, books = load_poses(), load_books()
    meta = {
        'id': 'aegis-sage', 'name': 'Aegis Sage', 'role': 'mage',
        'frameSize': {'width': SIZE, 'height': SIZE},
        'groundAnchor': point(GROUND), 'rowOrder': list(FACING),
        'bodySheetPattern': 'aegis-sage-body-{action}-4dir.png',
        'grimoireSheetPattern': 'aegis-sage-grimoire-{action}-4dir.png',
        'effectsManifest': 'effects/effects.json',
        'effectVariants': FX_VARIANTS,
        'castFlow': {'windup': 'cast-windup', 'optionalHold': 'cast-hold', 'release': 'cast-release',
                     'channelEffect': 'cast-channel-seal', 'releaseEffect': 'cast-release-flash'},
        'coordinates': 'Frame-local pixels from top left. Body and grimoire cells share the same ground anchor.',
        'clips': {},
    }
    frames = {}
    for key, (playback, beats) in CLIPS.items():
        count = len(beats)
        sheets = [Image.new('RGBA', (SIZE * count, SIZE * len(FACING))) for _ in range(2)]
        sockets = {facing: [] for facing in FACING}
        frames[key] = {facing: [] for facing in FACING}
        for row, facing in enumerate(FACING):
            for col, beat in enumerate(beats):
                body, palm = body_frame(poses[facing], facing, beat)
                book, book_center, front = book_frame(books, facing, beat)
                for sheet, layer in zip(sheets, (body, book)):
                    x1, y1, x2, y2 = layer.getbbox()
                    assert 0 < x1 < x2 < SIZE and 0 < y1 < y2 < SIZE, (key, facing, col, layer.getbbox())
                    sheet.paste(layer, (col * SIZE, row * SIZE))
                spell = palm if RELEASES.get(key) == col else None
                seal = None
                if beat.book in ('ajar', 'open') and palm:
                    seal = tuple(round((a + b) / 2) for a, b in zip(palm, book_center))
                sockets[facing].append({
                    'rightPalm': point(palm), 'spellOrigin': point(spell), 'channelSeal': point(seal),
                    'grimoire': {'center': point(book_center), 'state': beat.book,
                                 'aboveBody': front},
                })
                layers = (body, book) if front else (book, body)
                frames[key][facing].append(Image.alpha_composite(*layers))
        clip = {'framesPerDirection': count, 'durationMs': [beat.ms for beat in beats],
                'playback': playback, 'sockets': sockets}
        if key in RELEASES:
            clip['releaseIndex'] = RELEASES[key]
        for sheet, layer in zip(sheets, ('body', 'grimoire')):
            sheet.save(OUT / meta[layer + 'SheetPattern'].format(action=key))
        meta['clips'][key] = clip
    for facing in FACING:
        assert frames['cast-windup'][facing][-1].tobytes() == frames['cast-release'][facing][0].tobytes()
        assert frames['cast-hold'][facing][0].tobytes() == frames['cast-hold'][facing][-1].tobytes()
    write_json(OUT / 'animation-and-equipment.json', meta)
    return meta, frames


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    pack()
