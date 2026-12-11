"""Build the Valkyrie costume on the original Alchemist body poses."""
import json
from pathlib import Path

from PIL import Image


ALCHEMIST = Path(__file__).resolve().parents[1] / 'assets' / 'characters' / 'alchemist'
SOURCE = ALCHEMIST / 'modular'
SKIN = ALCHEMIST / 'skins' / 'valkyrie-alchemist'
MANIFEST = json.loads((SOURCE / 'animation-and-equipment.json').read_text())
SIZE = MANIFEST['frameSize']['width']
DIRECTIONS = MANIFEST['rowOrder']

VIOLET = ((39, 31, 61), (60, 45, 91), (83, 63, 126), (110, 85, 159), (144, 117, 194))
SILVER = ((37, 39, 54), (69, 70, 94), (109, 114, 149), (162, 171, 192), (217, 223, 227))
BRASS = ((73, 50, 38), (106, 75, 48), (146, 110, 65), (183, 143, 85), (220, 179, 114))

NEAR_WING = ('##     ', '#h#    ', ' #h##  ', ' #Shs# ', '  #hSs#', '  #sSh#', '   #s##', '    ## ')
FAR_WING = ('##   ', '#s#  ', ' #h# ', ' #Sh#', '  #s#', '   ##')
WING_INK = {'#': (26, 25, 41), 's': SILVER[2], 'S': SILVER[3], 'h': SILVER[4]}


def olive(pixel):
    r, g, b, a = pixel
    return a and 34 <= r <= 163 and g >= r - 12 and g - b >= 10 and r - b >= 15


def leather(pixel):
    r, g, b, a = pixel
    return a and 40 <= r <= 184 and r - g >= 10 and r - b >= 12 and g - b <= 39


def shade(value, cutoffs):
    return sum(value >= cutoff for cutoff in cutoffs)


def paint_wing(result, source, rows, x, crown_top, flipped):
    if flipped:
        rows = tuple(row[::-1] for row in rows)
    root_columns = [x + dx for dx, ink in enumerate(rows[-1]) if ink == '#']
    for root in range(crown_top + 5, min(crown_top + 13, SIZE)):
        if any(0 <= column < SIZE and olive(source[column, root]) for column in root_columns):
            break
    else:
        raise ValueError('Could not align the Valkyrie ornament to the cowl.')

    painted = result.load()
    top = root - len(rows) + 1
    for dy, row in enumerate(rows):
        for dx, ink in enumerate(row):
            px, py = x + dx, top + dy
            if ink in WING_INK and 0 <= px < SIZE and 0 <= py < SIZE:
                painted[px, py] = (*WING_INK[ink], painted[px, py][3] or 255)


def costume(frame, direction):
    mirror = direction in ('sw', 'nw')
    if mirror:
        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    left, top, right, bottom = frame.getbbox()
    source = frame.load()
    result = frame.copy()
    painted = result.load()
    hood = sorted(
        x for y in range(top, min(top + 7, bottom))
        for x in range(left, right) if olive(source[x, y])
    )
    assert hood
    center = hood[len(hood) // 2]
    shoulder = min(17, round((bottom - top) * .56))
    greave = bottom - 6
    front = direction in ('se', 'sw')
    for y in range(top, bottom):
        depth = y - top
        for x in range(left, right):
            pixel = source[x, y]
            r, g, _, a = pixel
            if olive(pixel):
                tone = shade(g, (47, 62, 78, 94))
                seam = y + 1 < bottom and source[x, y + 1][3] and max(source[x, y + 1][:3]) <= 26
                brow = 5 <= depth <= 13 and x >= center - 1 and front
                plate = shoulder <= depth <= shoulder + 4 and center - 8 <= x <= center + 2
                color = SILVER[min(tone + 1, 4)] if plate or (brow and seam and tone >= 2) else VIOLET[tone]
            elif depth >= shoulder + 2 and leather(pixel):
                tone = shade(r, (69, 93, 121, 155))
                if y >= greave or (depth <= shoulder + 7 and abs(x - center) >= 4 and r < 134):
                    color = SILVER[tone]
                elif depth <= shoulder + 8 and r >= 156 and r - g >= 28:
                    color = BRASS[tone]
                else:
                    color = VIOLET[tone]
            else:
                continue
            painted[x, y] = (*color, a)

    paint_wing(result, source, NEAR_WING, center - (10 if front else 11), top, False)
    paint_wing(result, source, FAR_WING, center + (4 if front else 5), top, True)
    return result.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirror else result


def cell(sheet, row, column):
    x, y = SIZE * column, SIZE * row
    return sheet.crop((x, y, x + SIZE, y + SIZE))


def build():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews, timings = [], []
    for clip, spec in MANIFEST['clips'].items():
        with Image.open(SOURCE / f'alchemist-body-{clip}-4dir.png') as art:
            base = art.convert('RGBA')
        assert base.size == (SIZE * spec['framesPerDirection'], SIZE * len(DIRECTIONS))
        result = Image.new('RGBA', base.size)
        for column, duration in enumerate(spec['durationMs']):
            strip = Image.new('RGBA', (SIZE * len(DIRECTIONS), SIZE), '#282738')
            for row, direction in enumerate(DIRECTIONS):
                pose = cell(base, row, column)
                dressed = costume(pose, direction)
                assert all(a <= b for a, b in zip(
                    pose.getchannel('A').get_flattened_data(), dressed.getchannel('A').get_flattened_data()
                ))
                result.paste(dressed, (SIZE * column, SIZE * row))
                strip.alpha_composite(dressed, (SIZE * row, 0))
            previews.append(strip.resize((strip.width * 3, strip.height * 3), Image.Resampling.NEAREST).convert('RGB'))
            timings.append(duration or 900)
        result.save(destination / f'valkyrie-alchemist-body-{clip}-4dir.png')

    previews[0].save(SKIN / 'valkyrie-alchemist-preview.png')
    previews[0].save(
        SKIN / 'valkyrie-alchemist-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {len(MANIFEST["clips"])} clothing sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
