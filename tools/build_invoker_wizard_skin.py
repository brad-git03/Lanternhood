"""Build the Invoker Wizard outfit on the original Wizard animations."""
import json
from pathlib import Path

from PIL import Image


WIZARD = Path(__file__).resolve().parents[1] / 'assets' / 'characters' / 'wizard'
SOURCE = WIZARD / 'modular'
SKIN = WIZARD / 'skins' / 'invoker-wizard'
MANIFEST = json.loads((SOURCE / 'animation-and-equipment.json').read_text())
SIZE = MANIFEST['frameSize']['width']
DIRECTIONS = MANIFEST['rowOrder']

PLUM = ((46, 27, 62), (72, 36, 84), (107, 50, 109), (146, 72, 136))
PEARL = ((81, 65, 91), (127, 108, 127), (194, 176, 161), (239, 220, 179))
GOLD = ((109, 67, 47), (163, 109, 61), (208, 153, 83), (251, 207, 120))


def violet_cloth(pixel):
    r, g, b, a = pixel
    return a and 44 <= r <= 170 and b >= r + 5 and b - g >= 16 and r - g >= 7


def costume(frame, facing):
    bounds = frame.getbbox()
    if bounds is None:
        return frame
    left, top, right, bottom = bounds
    robe_start = min(18, (bottom - top) // 2)
    source = frame.load()
    result = frame.copy()
    painted = result.load()
    for y in range(top, bottom):
        depth = y - top
        for x in range(left, right):
            pixel = source[x, y]
            if not violet_cloth(pixel):
                continue
            r, g, b, a = pixel
            shade = sum(r >= cutoff for cutoff in (67, 91, 113))
            palette = PLUM
            # Warmer violet was used on the original robe's fabric panels.
            # Use those folds to carry the pearl cloth through every pose.
            if depth >= robe_start and b - r <= 26 and r >= 67:
                palette = PEARL
                if y + 1 < bottom and max(source[x, y + 1][:3]) <= 31 and shade >= 2:
                    palette = GOLD
            elif depth < robe_start and shade >= 2 and y + 1 < bottom:
                below = source[x, y + 1]
                neighbor = min(right - 1, max(left, x - facing))
                diagonal = source[neighbor, y + 1]
                if 9 <= depth and below[3] and max(below[:3]) <= 29 and violet_cloth(diagonal):
                    palette = GOLD
            painted[x, y] = (*palette[shade], a)
    return result


def cell(sheet, row, column):
    x, y = SIZE * column, SIZE * row
    return sheet.crop((x, y, x + SIZE, y + SIZE))


def build():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews, timing = [], []
    for clip, spec in MANIFEST['clips'].items():
        for layer in ('body', 'cuff'):
            with Image.open(SOURCE / f'wizard-{layer}-{clip}-4dir.png') as art:
                base = art.convert('RGBA')
            assert base.size == (SIZE * spec['framesPerDirection'], SIZE * len(DIRECTIONS))
            result = Image.new('RGBA', base.size)
            for row, direction in enumerate(DIRECTIONS):
                facing = 1 if direction in ('se', 'ne') else -1
                for column in range(spec['framesPerDirection']):
                    pose = cell(base, row, column)
                    dressed = costume(pose, facing)
                    assert pose.tobytes() != dressed.tobytes(), (clip, layer, row, column)
                    result.paste(dressed, (SIZE * column, SIZE * row))
            assert result.getchannel('A').tobytes() == base.getchannel('A').tobytes()
            result.save(destination / f'invoker-wizard-{layer}-{clip}-4dir.png')

            if layer == 'body':
                for column, duration in enumerate(spec['durationMs']):
                    strip = Image.new('RGBA', (SIZE * len(DIRECTIONS), SIZE), '#262236')
                    for row in range(len(DIRECTIONS)):
                        strip.alpha_composite(cell(result, row, column), (SIZE * row, 0))
                    previews.append(
                        strip.resize((strip.width * 4, strip.height * 4), Image.Resampling.NEAREST).convert('RGB')
                    )
                    timing.append(duration or 900)

    previews[0].save(SKIN / 'invoker-wizard-preview.png')
    previews[0].save(
        SKIN / 'invoker-wizard-animations.gif', save_all=True, append_images=previews[1:],
        duration=timing, loop=0, disposal=2,
    )
    print(f'Built {2 * len(MANIFEST["clips"])} sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
