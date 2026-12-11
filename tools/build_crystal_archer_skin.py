"""Build the Crystal Archer costume on the original modular Archer poses."""
import json
from pathlib import Path

from PIL import Image


ARCHER = Path(__file__).resolve().parents[1] / 'assets' / 'characters' / 'archer'
SKIN = ARCHER / 'skins' / 'crystal-archer'
MANIFEST = json.loads((ARCHER / 'archer-modular-animation.json').read_text())
SIZE = MANIFEST['frameSize']['width']
DIRECTIONS = MANIFEST['rowOrder']

SAPPHIRE = ((25, 36, 68), (35, 53, 104), (43, 76, 150), (66, 116, 191), (98, 157, 221))
SILVER = ((45, 64, 96), (65, 96, 139), (111, 160, 192), (170, 214, 231), (215, 239, 245))
LEATHER = ((24, 27, 42), (34, 41, 61), (47, 57, 80), (63, 78, 104), (85, 106, 131))


def cloth(pixel):
    r, g, b, a = pixel
    return a and 38 <= r <= 166 and r - g >= 15 and r - b >= 12 and b >= g - 8


def leather(pixel):
    r, g, b, a = pixel
    return a and 37 <= r <= 121 and 6 <= r - g <= 28 and 0 <= g - b <= 23


def shade(value, cutoffs):
    return sum(value >= cutoff for cutoff in cutoffs)


def costume(frame, direction):
    mirror = direction in ('sw', 'nw')
    if mirror:
        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    left, top, right, bottom = frame.getbbox()
    source = frame.load()
    result = frame.copy()
    painted = result.load()
    front = direction in ('se', 'sw')
    hood = [
        x for y in range(top, min(top + 7, bottom))
        for x in range(left, right) if cloth(source[x, y])
    ]
    center = (min(hood) + max(hood)) // 2 if hood else (left + right) // 2
    shoulder = top + min(17, round((bottom - top) * .52))
    for y in range(top, bottom):
        depth = y - top
        for x in range(left, right):
            pixel = source[x, y]
            r, _, _, a = pixel
            if cloth(pixel):
                tone = shade(r, (57, 82, 107, 134))
                lower = source[x, y + 1] if y + 1 < bottom else (0, 0, 0, 0)
                seam = lower[3] and max(lower[:3]) < 35
                rim = 5 <= depth <= 15 and (x >= center - 1 if front else abs(x - center) >= 3)
                pauldron = shoulder <= y <= shoulder + 4 and center - 5 <= x <= center + 1
                if tone >= 2 and (pauldron or (rim and seam)):
                    color = SILVER[tone]
                elif y >= shoulder + 4 and tone >= 3 and seam:
                    color = SILVER[tone - 1]
                else:
                    color = SAPPHIRE[tone]
            elif y >= shoulder and leather(pixel):
                color = LEATHER[shade(r, (47, 62, 82, 104))]
            else:
                continue
            painted[x, y] = (*color, a)

    if front:
        # Put the clasp on the existing coat pixels, including in crouches.
        targets = [
            (x, y) for y in range(shoulder, min(shoulder + 5, bottom))
            for x in range(max(left, center - 1), min(right, center + 5))
            if cloth(source[x, y]) and source[x, y][0] >= 72
        ]
        if targets:
            x, y = min(targets, key=lambda point: abs(point[0] - center - 3) + abs(point[1] - shoulder - 2))
            painted[x, y] = (116, 225, 240, source[x, y][3])
    return result.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirror else result


def cell(sheet, row, column):
    x, y = SIZE * column, SIZE * row
    return sheet.crop((x, y, x + SIZE, y + SIZE))


def build():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews, timing = [], []
    for clip, spec in MANIFEST['clips'].items():
        for layer in ('body', 'cuff'):
            with Image.open(ARCHER / f'archer-{layer}-{clip}-4dir.png') as sprite:
                base = sprite.convert('RGBA')
            assert base.size == (SIZE * spec['framesPerDirection'], SIZE * len(DIRECTIONS))
            result = Image.new('RGBA', base.size)
            for row, direction in enumerate(DIRECTIONS):
                for column in range(spec['framesPerDirection']):
                    pose = cell(base, row, column)
                    dressed = costume(pose, direction)
                    assert pose.tobytes() != dressed.tobytes(), (clip, layer, direction, column)
                    result.paste(dressed, (SIZE * column, SIZE * row))
            assert result.getchannel('A').tobytes() == base.getchannel('A').tobytes()
            result.save(destination / f'crystal-archer-{layer}-{clip}-4dir.png')

            if layer == 'body':
                for column, duration in enumerate(spec['durationMs']):
                    strip = Image.new('RGBA', (SIZE * len(DIRECTIONS), SIZE), '#22283b')
                    for row in range(len(DIRECTIONS)):
                        strip.alpha_composite(cell(result, row, column), (SIZE * row, 0))
                    previews.append(
                        strip.resize((strip.width * 4, strip.height * 4), Image.Resampling.NEAREST).convert('RGB')
                    )
                    timing.append(duration or 900)

    previews[0].save(SKIN / 'crystal-archer-preview.png')
    previews[0].save(
        SKIN / 'crystal-archer-animations.gif', save_all=True, append_images=previews[1:],
        duration=timing, loop=0, disposal=2,
    )
    print(f'Built {2 * len(MANIFEST["clips"])} clothing sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
