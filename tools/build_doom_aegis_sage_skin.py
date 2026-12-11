"""Build Doom's green hair and robes on the original Aegis Sage poses."""
import json
from pathlib import Path

from PIL import Image


SAGE = Path(__file__).resolve().parents[1] / 'assets' / 'characters' / 'aegis-sage'
SOURCE = SAGE / 'modular'
SKIN = SAGE / 'skins' / 'doom-aegis-sage'
MANIFEST = json.loads((SOURCE / 'animation-and-equipment.json').read_text())
SIZE = MANIFEST['frameSize']['width']
DIRECTIONS = MANIFEST['rowOrder']

CLOAK = ((16, 33, 30), (22, 53, 41), (31, 76, 53), (42, 103, 68), (69, 141, 89))
JADE = ((27, 52, 46), (42, 83, 64), (71, 116, 87), (99, 151, 115), (143, 190, 146))
HAIR = ((20, 38, 29), (32, 60, 40), (45, 86, 51), (65, 115, 62), (89, 147, 75))


def cloth(pixel):
    r, g, b, a = pixel
    return a and 28 <= r <= 164 and b >= r - 5 and b - g >= 5


def warm(pixel):
    r, g, b, a = pixel
    return a and r >= 112 and r - g >= 15 and g - b >= 8


def shade(value, cutoffs):
    return sum(value >= cutoff for cutoff in cutoffs)


def costume(frame, direction):
    mirrored = direction in ('sw', 'nw')
    if mirrored:
        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    left, top, right, bottom = frame.getbbox()
    source = frame.load()
    result = frame.copy()
    painted = result.load()
    head = sorted(
        x for y in range(top, min(top + 7, bottom))
        for x in range(left, right) if cloth(source[x, y])
    )
    assert head
    center = head[len(head) // 2]
    jaw_y = min(top + 15, bottom - 1)
    if direction in ('se', 'sw'):
        cheek_y = max(
            range(top + 7, min(top + 17, bottom)),
            key=lambda y: sum(
                (pixel := source[x, y])[0] >= 169 and warm(pixel)
                for x in range(max(left, center - 3), min(right, center + 8))
            ),
        )
        jaw_y = min(cheek_y + 2, top + 17)

    for y in range(top, bottom):
        for x in range(left, right):
            pixel = source[x, y]
            r, g, b, a = pixel
            if not a:
                continue
            if cloth(pixel):
                palette = HAIR if y <= jaw_y and center - 11 <= x <= center + 9 else CLOAK
                painted[x, y] = (*palette[shade(r, (40, 56, 75, 92))], a)
            elif y > jaw_y and warm(pixel) and b <= 104:
                painted[x, y] = (*JADE[shade(g, (74, 101, 126, 151))], a)

    return result.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirrored else result


def cell(sheet, row, column):
    x, y = SIZE * column, SIZE * row
    return sheet.crop((x, y, x + SIZE, y + SIZE))


def build():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews, timings = [], []
    for clip, spec in MANIFEST['clips'].items():
        with Image.open(SOURCE / f'aegis-sage-body-{clip}-4dir.png') as art:
            base = art.convert('RGBA')
        assert base.size == (SIZE * spec['framesPerDirection'], SIZE * len(DIRECTIONS))
        result = Image.new('RGBA', base.size)
        for column, duration in enumerate(spec['durationMs']):
            strip = Image.new('RGBA', (SIZE * len(DIRECTIONS), SIZE), '#242a31')
            for row, direction in enumerate(DIRECTIONS):
                pose = cell(base, row, column)
                dressed = costume(pose, direction)
                assert pose.tobytes() != dressed.tobytes(), (clip, row, column)
                result.paste(dressed, (SIZE * column, SIZE * row))
                strip.alpha_composite(dressed, (SIZE * row, 0))
            previews.append(strip.resize((strip.width * 3, strip.height * 3), Image.Resampling.NEAREST).convert('RGB'))
            timings.append(duration or 900)
        assert base.getchannel('A').tobytes() == result.getchannel('A').tobytes()
        result.save(destination / f'doom-aegis-sage-body-{clip}-4dir.png')

    previews[0].save(SKIN / 'doom-aegis-sage-preview.png')
    previews[0].save(
        SKIN / 'doom-aegis-sage-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {len(MANIFEST["clips"])} clothing sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
