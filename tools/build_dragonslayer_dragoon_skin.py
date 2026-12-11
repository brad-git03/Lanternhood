"""Build Dragonslayer armor on the original Dragoon pose sheets."""
import json
from pathlib import Path

from PIL import Image


DRAGOON = Path(__file__).resolve().parents[1] / 'assets' / 'characters' / 'dragoon'
SOURCE = DRAGOON / 'modular'
SKIN = DRAGOON / 'skins' / 'dragonslayer-dragoon'
MANIFEST = json.loads((SOURCE / 'animation-and-equipment.json').read_text())
WIDTH = MANIFEST['frameSize']['width']
HEIGHT = MANIFEST['frameSize']['height']
DIRECTIONS = MANIFEST['rowOrder']

EMBER = ((48, 23, 38), (92, 30, 49), (150, 48, 65), (199, 77, 80), (233, 117, 102))
STEEL = ((36, 41, 57), (54, 64, 86), (80, 98, 123), (119, 138, 161), (166, 180, 193))
BRONZE = ((71, 44, 41), (119, 74, 49), (166, 108, 61), (200, 147, 81), (228, 174, 109))


def blue_cloth(pixel):
    r, g, b, a = pixel
    return a and b - r >= 24 and b - g >= 19


def metal(pixel):
    r, g, b, a = pixel
    return a and 38 <= r <= 225 and b >= r - 5 and g <= r + 6 and b - g <= 42


def shade(value, cutoffs):
    return sum(value >= cutoff for cutoff in cutoffs)


def costume(frame, facing):
    left_facing = facing in ('sw', 'nw')
    if left_facing:
        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    left, top, right, bottom = frame.getbbox()
    source = frame.load()
    result = frame.copy()
    painted = result.load()
    helm_colors = [
        x for y in range(top, min(top + 11, bottom))
        for x in range(left, right) if blue_cloth(source[x, y])
    ]
    helm_center = sorted(helm_colors)[len(helm_colors) // 2] if helm_colors else (left + right) // 2
    rear = facing in ('nw', 'ne')
    for y in range(top, bottom):
        depth = y - top
        for x in range(left, right):
            pixel = source[x, y]
            r, g, b, a = pixel
            if not a:
                continue
            horn = depth <= 11 and (x <= helm_center - 4 or (rear and x >= helm_center + 4))
            if blue_cloth(pixel):
                tone = shade(b, (63, 100, 143, 167))
                if 11 < depth < 21:
                    color = STEEL[min(tone, 3)]
                elif depth <= 11:
                    color = EMBER[max(tone - 1, 0)]
                else:
                    color = EMBER[tone]
            elif metal(pixel):
                tone = shade(r, (60, 101, 151, 183))
                if horn:
                    color = EMBER[tone]
                elif 15 < depth < 24 and r >= 149 and y + 1 < bottom and max(source[x, y + 1][:3]) < 34:
                    color = BRONZE[tone]
                else:
                    color = STEEL[tone]
            elif r - g >= 30 and b - g >= 8 and r - b >= 23:
                color = EMBER[shade(r, (65, 95, 131, 167))]
            else:
                continue
            painted[x, y] = (*color, a)
    return result.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if left_facing else result


def cell(sheet, row, column):
    x, y = WIDTH * column, HEIGHT * row
    return sheet.crop((x, y, x + WIDTH, y + HEIGHT))


def build():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews, timings = [], []
    for clip, spec in MANIFEST['clips'].items():
        with Image.open(SOURCE / f'dragoon-body-{clip}-4dir.png') as art:
            base = art.convert('RGBA')
        assert base.size == (WIDTH * spec['framesPerDirection'], HEIGHT * len(DIRECTIONS))
        result = Image.new('RGBA', base.size)
        for column, duration in enumerate(spec['durationMs']):
            strip = Image.new('RGBA', (72 * len(DIRECTIONS), 80), '#262739')
            for row, direction in enumerate(DIRECTIONS):
                pose = cell(base, row, column)
                # Dragonrend Sweep rotates the visible pose within a row.
                facing = spec['sockets'][direction][column]['artFacing']
                dressed = costume(pose, facing)
                assert pose.tobytes() != dressed.tobytes(), (clip, direction, column)
                result.paste(dressed, (WIDTH * column, HEIGHT * row))
                left, top, right, bottom = dressed.getbbox()
                assert left >= 20 and top >= 6 and right <= 92 and bottom <= 86
                strip.alpha_composite(dressed.crop((20, 6, 92, 86)), (72 * row, 0))
            previews.append(strip.resize((strip.width * 3, strip.height * 3), Image.Resampling.NEAREST).convert('RGB'))
            timings.append(duration or 900)
        assert base.getchannel('A').tobytes() == result.getchannel('A').tobytes()
        result.save(destination / f'dragonslayer-dragoon-body-{clip}-4dir.png')

    previews[0].save(SKIN / 'dragonslayer-dragoon-preview.png')
    previews[0].save(
        SKIN / 'dragonslayer-dragoon-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {len(MANIFEST["clips"])} armor sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
