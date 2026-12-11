"""Build the Ashfang Brawler outfit on the game's original Brawler poses."""
import json
from pathlib import Path

from PIL import Image


ASSETS = Path(__file__).resolve().parents[1] / 'assets'
BRAWLER = ASSETS / 'characters' / 'brawler'
SOURCE = ASSETS / 'generated' / 'character-outlines' / 'brawler' / 'modular'
SKIN = BRAWLER / 'skins' / 'ashfang-brawler'
MANIFEST = json.loads((BRAWLER / 'modular' / 'animation-and-equipment.json').read_text())
SIZE = MANIFEST['frameSize']['width']
DIRECTIONS = MANIFEST['directionOrder']

SCARLET = ((81, 24, 34), (131, 34, 43), (186, 48, 50), (221, 76, 66))
ASH = ((46, 44, 58), (106, 100, 119), (163, 153, 171), (212, 200, 196))

# Each glyph includes a dark contour, ash-colored highlights and a shadowed base.
NEAR_HORN = (' ## ', '#h# ', '#hh#', '#sh#', ' ## ')
FAR_HORN = ('## ', '#s#', '#s#', ' ##')
HORN_INK = {'#': (24, 19, 26), 'h': (204, 181, 180), 's': (134, 109, 125)}


def paint_horn(frame, source, rows, left, crown_top, flipped, root_depth=0):
    if flipped:
        rows = tuple(line[::-1] for line in rows)
    root_columns = [left + dx for dx, glyph in enumerate(rows[-1]) if glyph == '#']
    roots = [
        y for y in range(crown_top, min(crown_top + 12, SIZE))
        if any(0 <= x < SIZE and source[x, y][3] for x in root_columns)
    ]
    if not roots:
        raise ValueError('Horn root did not intersect the head.')
    # A deeper root overlaps the front-facing hair, so the horn reads as
    # emerging from the temple rather than from the rear of the crown.
    root = roots[0]
    while root - roots[0] < root_depth and root + 1 in roots:
        root += 1
    top = root - len(rows) + 1
    pixels = frame.load()
    for dy, line in enumerate(rows):
        for dx, glyph in enumerate(line):
            x, y = left + dx, top + dy
            if glyph in HORN_INK and 0 <= x < SIZE and 0 <= y < SIZE:
                pixels[x, y] = (*HORN_INK[glyph], pixels[x, y][3] or 255)


def costume(frame, facing, back):
    mirror_front = not back and facing < 0
    if mirror_front:
        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    left, top, right, bottom = frame.getbbox()
    source = frame.load()
    result = frame.copy()
    painted = result.load()
    head_shading = [
        x for y in range(top, min(top + 7, bottom))
        for x in range(left, right)
        if (pixel := source[x, y])[3] and pixel[2] - pixel[1] >= 7 and pixel[0] >= 32
    ]
    center = (min(head_shading) + max(head_shading)) // 2 if head_shading else (left + right) // 2
    for y in range(top, bottom):
        depth = y - top
        for x in range(left, right):
            r, g, b, a = source[x, y]
            if not a:
                continue
            red_cloth = r - g >= 25 and b >= g - 5
            near_gray = max(r, g, b) - min(r, g, b) <= 27
            torso = abs(x - center) <= 5
            if red_cloth:
                shade = sum(r >= cutoff for cutoff in (69, 101, 131))
                painted[x, y] = (*SCARLET[shade], a)
            elif near_gray and 23 <= depth <= 26 and torso and r >= 44:
                shade = sum(r >= cutoff for cutoff in (69, 105, 160))
                painted[x, y] = (*SCARLET[shade], a)
            elif near_gray and 15 <= depth <= 19 and torso and 47 <= r <= 143:
                shade = 1 + (r >= 66) + (r >= 96)
                painted[x, y] = (*ASH[shade], a)
            elif near_gray and 17 <= depth <= 23 and not torso and r >= 110:
                shade = 1 + (r >= 142) + (r >= 178)
                painted[x, y] = (*SCARLET[shade], a)
            elif near_gray and depth >= 24 and 36 <= r <= 91:
                painted[x, y] = (round(r * .86), round(g * .88), round(b * 1.08), a)
    if back:
        paint_horn(result, source, FAR_HORN, center - 4 * facing - 1, top, facing > 0)
        paint_horn(result, source, NEAR_HORN, center + 6 * facing - 2, top, facing < 0)
    else:
        paint_horn(result, source, FAR_HORN, center + 6, top, False, root_depth=1)
        paint_horn(result, source, NEAR_HORN, center - 4, top, True, root_depth=2)
    return result.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirror_front else result


def cell(sheet, row, column):
    x, y = SIZE * column, SIZE * row
    return sheet.crop((x, y, x + SIZE, y + SIZE))


def build():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews, timings = [], []
    for clip, spec in MANIFEST['clips'].items():
        with Image.open(SOURCE / f'brawler-body-{clip}-4dir.png') as art:
            base = art.convert('RGBA')
        assert base.size == (SIZE * spec['framesPerDirection'], SIZE * len(DIRECTIONS))
        result = Image.new('RGBA', base.size)
        for column, duration in enumerate(spec['durationMs']):
            strip = Image.new('RGBA', (SIZE * len(DIRECTIONS), SIZE), '#282330')
            for row, direction in enumerate(DIRECTIONS):
                pose = cell(base, row, column)
                facing = 1 if direction in ('se', 'ne') else -1
                dressed = costume(pose, facing, direction in ('nw', 'ne'))
                assert all(a <= b for a, b in zip(
                    pose.getchannel('A').get_flattened_data(), dressed.getchannel('A').get_flattened_data()
                ))
                result.paste(dressed, (SIZE * column, SIZE * row))
                strip.alpha_composite(dressed, (SIZE * row, 0))
            previews.append(strip.resize((strip.width * 4, strip.height * 4), Image.Resampling.NEAREST).convert('RGB'))
            timings.append(duration or 900)
        result.save(destination / f'ashfang-brawler-body-{clip}-4dir.png')

    previews[0].save(SKIN / 'ashfang-brawler-preview.png')
    previews[0].save(
        SKIN / 'ashfang-brawler-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {len(MANIFEST["clips"])} sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
