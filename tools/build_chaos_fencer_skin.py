"""Build the Chaos Fencer appearance on the original animation poses."""
import json
from pathlib import Path

from PIL import Image


FENCER = Path(__file__).resolve().parents[1] / 'assets' / 'characters' / 'fencer'
SOURCE = FENCER / 'modular'
SKIN = FENCER / 'skins' / 'chaos-fencer'
MANIFEST = json.loads((SOURCE / 'animation-and-equipment.json').read_text())
WIDTH = MANIFEST['frameSize']['width']
HEIGHT = MANIFEST['frameSize']['height']
DIRECTIONS = MANIFEST['rowOrder']

HAIR = ((67, 62, 70), (107, 101, 110), (153, 145, 148), (198, 190, 185), (233, 225, 209))
CAPE = ((54, 25, 31), (96, 39, 35), (139, 55, 40), (176, 76, 53), (207, 104, 70))
SLATE = ((28, 29, 40), (43, 48, 66), (58, 67, 89), (77, 90, 111), (98, 111, 126))
STEEL = ((37, 41, 55), (60, 69, 88), (96, 110, 130), (139, 150, 162), (188, 197, 203))
VIOLET = ((68, 54, 85), (93, 73, 117), (125, 97, 148), (153, 122, 176))


def shade(value, cutoffs):
    return sum(value >= cutoff for cutoff in cutoffs)


def brown(pixel):
    r, g, b, a = pixel
    return a and 33 <= r <= 138 and r - g >= 10 and -6 <= g - b <= 29


def hair_mask(source, bounds):
    left, top, right, bottom = bounds
    crown = {
        (x, y) for y in range(top, min(top + 7, bottom))
        for x in range(left, right) if brown(source[x, y])
    }
    assert crown
    columns = sorted(x for x, _ in crown)
    center = columns[len(columns) // 2]
    # Follow the original hair folds while keeping raised hands outside the mask.
    available = {
        (x, y) for y in range(top, min(top + 14, bottom))
        for x in range(max(left, center - 9), min(right, center + 10))
        if brown(source[x, y])
    }
    hair = crown & available
    pending = list(hair)
    for x, y in pending:
        for point in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if point in available and point not in hair:
                hair.add(point)
                pending.append(point)
    return center, hair


def costume(frame, direction):
    mirror = direction in ('sw', 'nw')
    if mirror:
        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    bounds = frame.getbbox()
    left, top, right, bottom = bounds
    source = frame.load()
    result = frame.copy()
    painted = result.load()
    center, hair = hair_mask(source, bounds)
    height = bottom - top
    shoulder = min(15, round(height * .45))
    belt = min(23, round(height * .68))
    for y in range(top, bottom):
        depth = y - top
        for x in range(left, right):
            r, g, b, a = source[x, y]
            if (x, y) in hair:
                color = HAIR[shade(r, (46, 64, 83, 101))]
            elif depth >= shoulder and a and 34 <= r <= 154 and r - g >= 22 and b >= g - 3:
                color = CAPE[shade(r, (45, 65, 87, 106))]
            elif depth >= belt and a and r >= 125 and max(r, g, b) - min(r, g, b) <= 16:
                color = VIOLET[shade(r, (150, 179, 200))]
            elif depth >= shoulder and a and 28 <= r <= 132 and -7 <= b - r <= 35 and abs(r - g) <= 19:
                pauldron = shoulder <= depth <= shoulder + 4 and center - 9 <= x <= center - 1
                greaves = height >= 29 and bottom - 9 <= y < bottom - 1
                tone = shade(max(r, g, b), (43, 55, 68, 86))
                color = STEEL[min(tone + 1, 4)] if pauldron or greaves else SLATE[tone]
            else:
                continue
            painted[x, y] = (*color, a)
    return result.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirror else result


def cell(sheet, row, column):
    x, y = WIDTH * column, HEIGHT * row
    return sheet.crop((x, y, x + WIDTH, y + HEIGHT))


def read_sheet(layer, clip, columns):
    with Image.open(SOURCE / f'fencer-{layer}-{clip}-4dir.png') as art:
        assert art.size == (WIDTH * columns, HEIGHT * len(DIRECTIONS))
        return art.convert('RGBA')


def build():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews, timings = [], []
    for clip, spec in MANIFEST['clips'].items():
        columns = spec['framesPerDirection']
        layers = {'hand-gear': read_sheet('hand-gear', clip, columns)}
        for layer in ('body', 'cuff'):
            base = read_sheet(layer, clip, columns)
            result = Image.new('RGBA', base.size)
            for row, direction in enumerate(DIRECTIONS):
                for column in range(columns):
                    original = cell(base, row, column)
                    dressed = costume(original, direction)
                    assert original.tobytes() != dressed.tobytes(), (clip, layer, direction, column)
                    result.paste(dressed, (WIDTH * column, HEIGHT * row))
            assert base.getchannel('A').tobytes() == result.getchannel('A').tobytes()
            result.save(destination / f'chaos-fencer-{layer}-{clip}-4dir.png')
            layers[layer] = result

        for column, duration in enumerate(spec['durationMs']):
            strip = Image.new('RGBA', (WIDTH * len(DIRECTIONS), HEIGHT * 2), '#242737')
            for row, direction in enumerate(DIRECTIONS):
                x = WIDTH * row
                strip.alpha_composite(cell(layers['body'], row, column), (x, 0))
                gear = cell(layers['hand-gear'], row, column)
                cuff = cell(layers['cuff'], row, column)
                behind = MANIFEST['frames'][direction][clip][column]['behindBody']
                back, front = (gear, cuff) if behind else (cuff, gear)
                strip.alpha_composite(back, (x, HEIGHT))
                strip.alpha_composite(front, (x, HEIGHT))
            previews.append(strip.resize((strip.width * 2, strip.height * 2), Image.Resampling.NEAREST).convert('RGB'))
            timings.append(duration or 900)

    previews[0].save(SKIN / 'chaos-fencer-preview.png')
    previews[0].save(
        SKIN / 'chaos-fencer-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {2 * len(MANIFEST["clips"])} outfit sheets across {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
