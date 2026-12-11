"""Build Jester the Clown on the original Bard animation poses."""
import json
from pathlib import Path

from PIL import Image, ImageDraw


ASSETS = Path(__file__).resolve().parents[1] / 'assets'
BARD = ASSETS / 'characters' / 'bard'
SOURCE = ASSETS / 'generated' / 'character-outlines' / 'bard' / 'modular'
SKIN = BARD / 'skins' / 'jester-bard'
MANIFEST = json.loads((BARD / 'modular' / 'animation-and-equipment.json').read_text())
SIZE = MANIFEST['frameSize']['width']
DIRECTIONS = MANIFEST['rowOrder']

OUTLINE = (24, 18, 27)
RED = ((57, 22, 34), (88, 27, 40), (132, 38, 47), (183, 53, 53), (223, 74, 58))
CHARCOAL = ((30, 25, 34), (40, 33, 46), (56, 46, 57), (72, 57, 66), (95, 73, 78))
IVORY = ((76, 59, 66), (111, 87, 88), (155, 125, 115), (212, 182, 153), (242, 221, 185))
GOLD = ((83, 47, 36), (128, 74, 40), (180, 111, 49), (220, 153, 67), (248, 199, 100))


def red_cloth(pixel):
    r, g, b, a = pixel
    return a and 40 <= r <= 162 and r - g >= 16 and b >= g - 8 and r - b >= 10


def dark_cloth(pixel):
    r, g, b, a = pixel
    return a and 38 <= r <= 124 and 6 <= r - g <= 27 and 0 <= g - b <= 23


def shade(value, cutoffs):
    return sum(value >= cutoff for cutoff in cutoffs)


def jester_cap():
    hat = Image.new('RGBA', (21, 14))
    draw = ImageDraw.Draw(hat)
    draw.polygon(
        ((1, 8), (2, 5), (5, 3), (8, 3), (11, 5), (13, 3), (16, 2),
         (18, 3), (20, 5), (20, 8), (18, 8), (17, 6), (16, 6),
         (15, 8), (16, 10), (15, 11), (13, 11), (11, 12), (8, 13),
         (6, 12), (5, 10), (6, 8), (6, 6), (4, 6), (3, 9)),
        fill=RED[3], outline=OUTLINE,
    )
    draw.polygon(((11, 6), (15, 3), (17, 3), (19, 5), (19, 7), (17, 5),
                  (16, 5), (14, 8), (15, 10), (12, 11), (10, 10)), fill=CHARCOAL[3])
    draw.line(((3, 5), (6, 4), (8, 4), (10, 6)), fill=RED[4])
    draw.line(((6, 10), (8, 12), (10, 11), (12, 10), (15, 10)), fill=GOLD[2])
    draw.point((8, 11), fill=GOLD[3])
    for x, y in ((2, 9), (19, 8)):
        draw.ellipse((x - 1, y - 1, x + 1, y + 1), fill=GOLD[2], outline=OUTLINE)
        draw.point((x, y), fill=GOLD[4])
        draw.point((x, y + 1), fill=GOLD[2])
    return hat


CAP = jester_cap()


def slumped_cap():
    tilted = Image.new('RGBA', (CAP.width + 2, CAP.height))
    for y in range(CAP.height):
        offset = (CAP.height - 1 - y) // 6
        tilted.paste(CAP.crop((0, y, CAP.width, y + 1)), (offset, y))
    return tilted


FALLEN_CAP = slumped_cap()


def costume(frame, direction, fallen):
    mirrored = direction in ('sw', 'nw')
    if mirrored:
        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    left, top, right, bottom = frame.getbbox()
    source = frame.load()
    result = frame.copy()
    painted = result.load()
    hat_shading = sorted(
        x for y in range(top + 2, min(top + 8, bottom))
        for x in range(left, right) if red_cloth(source[x, y])
    )
    assert hat_shading
    head = hat_shading[len(hat_shading) // 2]
    neckline = top + min(17, round((bottom - top) * .73))
    for y in range(neckline - 1, bottom):
        for x in range(left, right):
            pixel = source[x, y]
            r, g, b, a = pixel
            if red_cloth(pixel) or dark_cloth(pixel):
                tone = shade(r, (53, 74, 96, 120))
                offset = x - head
                if neckline <= y <= neckline + 3 and abs(offset) <= 6:
                    color = IVORY[min(tone + (y - neckline) % 2 + 1, 4)]
                elif neckline + 5 <= y <= bottom - 4:
                    # Use diagonal checks on the flared coat panel below the ruff.
                    check = ((offset + y - neckline) // 3 + (offset - y + neckline) // 3) % 2
                    color = RED[tone] if offset <= -3 or (offset <= 3 and check) else CHARCOAL[tone]
                else:
                    color = RED[tone] if offset < 1 else CHARCOAL[tone]
            elif y >= neckline + 3 and a and r >= 127 and r - g >= 27 and g - b >= 20 and b <= 104:
                color = GOLD[shade(r, (136, 158, 181, 211))]
            else:
                continue
            painted[x, y] = (*color, a)

    # Remove the old brim's overhang and fit the new band onto the original head.
    # The band dips toward the near ear and rises on the far side of the face.
    if fallen:
        head_colors = [x for x in hat_shading if x >= right - 14]
        head = head_colors[len(head_colors) // 2]
    band_y = top + 12
    erase_left = max(left, head - 11) if fallen else left
    result.paste((0, 0, 0, 0), (erase_left, 0, SIZE, top + 10))
    if fallen:
        result.paste((0, 0, 0, 0), (left, 0, erase_left, top + 5))
    for y in range(top + 10, min(band_y + 2, neckline)):
        for x in range(erase_left, right):
            r, g, b, a = source[x, y]
            face = r >= 135 and r - g >= 14 and g - b >= 10
            if a and not face and not head - 5 <= x <= head + 5:
                painted[x, y] = (0, 0, 0, 0)
    cap = FALLEN_CAP if fallen else CAP
    cap_left = min(head - 10, SIZE - cap.width - 1)
    result.alpha_composite(cap, (cap_left, band_y - cap.height + 1))
    return result.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirrored else result


def cell(sheet, row, column):
    x, y = SIZE * column, SIZE * row
    return sheet.crop((x, y, x + SIZE, y + SIZE))


def build():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews, timings = [], []
    for clip, spec in MANIFEST['clips'].items():
        for layer in ('body', 'cuff'):
            with Image.open(SOURCE / f'bard-{layer}-{clip}-4dir.png') as art:
                base = art.convert('RGBA')
            assert base.size == (SIZE * spec['framesPerDirection'], SIZE * len(DIRECTIONS))
            result = Image.new('RGBA', base.size)
            for row, direction in enumerate(DIRECTIONS):
                for column in range(spec['framesPerDirection']):
                    pose = cell(base, row, column)
                    fallen = clip == 'death' and column >= 3
                    dressed = costume(pose, direction, fallen)
                    result.paste(dressed, (SIZE * column, SIZE * row))
            result.save(destination / f'jester-bard-{layer}-{clip}-4dir.png')

            if layer == 'body':
                for column, duration in enumerate(spec['durationMs']):
                    strip = Image.new('RGBA', (SIZE * len(DIRECTIONS), SIZE), '#2a2533')
                    for row in range(len(DIRECTIONS)):
                        strip.alpha_composite(cell(result, row, column), (SIZE * row, 0))
                    previews.append(
                        strip.resize((strip.width * 4, strip.height * 4), Image.Resampling.NEAREST).convert('RGB')
                    )
                    timings.append(duration or 900)

    previews[0].save(SKIN / 'jester-bard-preview.png')
    previews[0].save(
        SKIN / 'jester-bard-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {2 * len(MANIFEST["clips"])} clothing sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
