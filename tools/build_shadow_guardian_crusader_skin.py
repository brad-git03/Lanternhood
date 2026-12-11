"""Build Shadow Guardian armor on the original Crusader poses."""
import json
from pathlib import Path

from PIL import Image


ASSETS = Path(__file__).resolve().parents[1] / 'assets'
CRUSADER = ASSETS / 'characters' / 'crusader'
SOURCE = ASSETS / 'generated' / 'character-outlines' / 'crusader' / 'modular'
SKIN = CRUSADER / 'skins' / 'shadow-guardian-crusader'
MANIFEST = json.loads((CRUSADER / 'modular' / 'animation-and-equipment.json').read_text())
WIDTH = MANIFEST['frameSize']['width']
HEIGHT = MANIFEST['frameSize']['height']
DIRECTIONS = MANIFEST['directionOrder']

PLATE = ((24, 29, 56), (34, 42, 77), (49, 64, 109), (76, 104, 158), (114, 160, 209))
TRIM = ((30, 45, 83), (35, 65, 112), (53, 109, 169), (90, 184, 229), (143, 224, 245))
TABARD = ((25, 33, 62), (29, 42, 79), (39, 56, 101), (47, 71, 122), (66, 97, 148))
HORN = (' #  ', '#c# ', '#sc#', ' #s#', ' ## ')
HORN_INK = {'#': (19, 24, 46), 's': (50, 77, 127), 'c': (89, 158, 207)}


def warm(pixel):
    r, g, b, a = pixel
    return a and r >= 77 and r - b >= 13 and r - g >= 8


def shade(value, cutoffs):
    return sum(value >= cutoff for cutoff in cutoffs)


def paint_horn(result, source, x, crown, flipped):
    rows = tuple(line[::-1] for line in HORN) if flipped else HORN
    roots = [x + i for i, glyph in enumerate(rows[-1]) if glyph == '#']
    for y in range(crown, min(crown + 12, HEIGHT)):
        if any(0 <= root < WIDTH and source[root, y][3] for root in roots):
            top = y - len(rows) + 1
            break
    else:
        raise ValueError('Could not attach a horn to the helmet.')

    painted = result.load()
    for dy, row in enumerate(rows):
        for dx, glyph in enumerate(row):
            px, py = x + dx, top + dy
            if glyph in HORN_INK and 0 <= px < WIDTH and 0 <= py < HEIGHT:
                painted[px, py] = (*HORN_INK[glyph], painted[px, py][3] or 255)


def costume(frame, direction):
    mirror = direction in ('sw', 'nw')
    if mirror:
        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    left, top, right, bottom = frame.getbbox()
    source = frame.load()
    result = frame.copy()
    painted = result.load()
    crown = [
        x for y in range(top, min(top + 7, bottom))
        for x in range(left, right) if (pixel := source[x, y])[3] and pixel[2] >= 70
    ]
    center = (min(crown) + max(crown)) // 2
    front = direction in ('se', 'sw')
    face = [
        (x, y) for y in range(top + 6, min(top + 17, bottom))
        for x in range(center, right) if warm(source[x, y]) and source[x, y][0] >= 134
    ]
    visor = max(range(top + 7, top + 12), key=lambda y: sum(py == y for _, py in face))
    visor_start = min((x for x, y in face if y == visor), default=center)
    for y in range(top, bottom):
        for x in range(left, right):
            pixel = source[x, y]
            r, g, b, a = pixel
            if not a:
                continue
            depth = y - top
            if warm(pixel):
                tone = shade(r, (105, 143, 181, 221))
                if depth <= 15 and x >= center - 1:
                    lit = front and y == visor and visor_start <= x < visor_start + 5
                    color = TRIM[4] if lit else PLATE[min(tone, 2)]
                else:
                    seam = x + 1 < right and not warm(source[x + 1, y])
                    color = TRIM[min(tone, 3)] if seam else TABARD[tone]
            elif max(r, g, b) >= 37:
                tone = shade(r, (53, 85, 119, 160))
                edge = y + 1 < bottom and max(source[x, y + 1][:3]) <= 34
                color = TRIM[tone] if edge and tone >= 3 else PLATE[tone]
            else:
                color = (17, 21, 39)
            painted[x, y] = (*color, a)

    near = center - 4 if front else center - 7
    paint_horn(result, source, near, top, False)
    paint_horn(result, source, center + 4, top + 1, True)
    return result.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirror else result


def cell(sheet, row, column):
    x, y = WIDTH * column, HEIGHT * row
    return sheet.crop((x, y, x + WIDTH, y + HEIGHT))


def build():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews, timings = [], []
    for clip, spec in MANIFEST['clips'].items():
        with Image.open(SOURCE / f'crusader-body-{clip}-4dir.png') as art:
            base = art.convert('RGBA')
        assert base.size == (WIDTH * spec['framesPerDirection'], HEIGHT * len(DIRECTIONS))
        result = Image.new('RGBA', base.size)
        for column, duration in enumerate(spec['durationMs']):
            strip = Image.new('RGBA', (WIDTH * len(DIRECTIONS), HEIGHT), '#202638')
            for row, direction in enumerate(DIRECTIONS):
                pose = cell(base, row, column)
                dressed = costume(pose, direction)
                assert all(a <= b for a, b in zip(
                    pose.getchannel('A').get_flattened_data(), dressed.getchannel('A').get_flattened_data()
                ))
                result.paste(dressed, (WIDTH * column, HEIGHT * row))
                strip.alpha_composite(dressed, (WIDTH * row, 0))
            previews.append(strip.resize((strip.width * 3, strip.height * 3), Image.Resampling.NEAREST).convert('RGB'))
            timings.append(duration or 900)
        result.save(destination / f'shadow-guardian-crusader-body-{clip}-4dir.png')

    previews[0].save(SKIN / 'shadow-guardian-crusader-preview.png')
    previews[0].save(
        SKIN / 'shadow-guardian-crusader-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {len(MANIFEST["clips"])} armor sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
