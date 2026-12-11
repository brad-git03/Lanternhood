"""Build the Ivory Rogue costume on the original Rogue animation cells."""
import json
from pathlib import Path

from PIL import Image


ROGUE = Path(__file__).resolve().parents[1] / 'assets' / 'characters' / 'rogue'
SOURCE = ROGUE / 'modular'
SKIN = ROGUE / 'skins' / 'ivory-rogue'
MANIFEST = json.loads((SOURCE / 'animation-and-equipment.json').read_text())
SIZE = MANIFEST['frameSize']['width']
DIRECTIONS = MANIFEST['rowOrder']

LINEN = ((65, 57, 61), (113, 104, 104), (163, 152, 147), (209, 195, 175), (245, 232, 204))
WINE = ((57, 23, 38), (89, 32, 46), (130, 42, 56), (170, 55, 66), (204, 73, 76))


def is_dyed(pixel):
    r, g, b, a = pixel
    return a and 35 <= r <= 170 and r - g >= 16 and b >= g - 5 and r - b >= 11


def shade(pixel):
    r = pixel[0]
    return sum(r >= cutoff for cutoff in (57, 83, 109, 134))


def costume(frame):
    bounds = frame.getbbox()
    if bounds is None:
        return frame
    left, top, right, bottom = bounds
    source = frame.load()
    crown = [
        x for y in range(top, min(top + 7, bottom))
        for x in range(left, right) if is_dyed(source[x, y])
    ]
    if not crown:
        return frame

    center = (min(crown) + max(crown)) // 2
    result = frame.copy()
    painted = result.load()
    for y in range(top, bottom):
        for x in range(left, right):
            pixel = source[x, y]
            if not is_dyed(pixel):
                continue
            depth = y - top
            tone = shade(pixel)
            # Keep the rounded hood and short outer panels pale. The collar,
            # waist folds and trailing scarf supply the wine-colored accents.
            if depth < 13 and abs(x - center) <= 9:
                palette = LINEN
            elif (16 <= depth < 20 or 24 <= depth < 30) and tone >= 1:
                palette = LINEN
            else:
                palette = WINE
            painted[x, y] = (*palette[tone], pixel[3])
    return result


def cell(sheet, row, index):
    x, y = index * SIZE, row * SIZE
    return sheet.crop((x, y, x + SIZE, y + SIZE))


def build():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews, timings = [], []
    for clip, spec in MANIFEST['clips'].items():
        layers = {}
        for layer in ('body', 'cuff', 'hand-gear'):
            with Image.open(SOURCE / f'rogue-{layer}-{clip}-4dir.png') as art:
                base = art.convert('RGBA')
            assert base.size == (SIZE * spec['framesPerDirection'], SIZE * len(DIRECTIONS))
            if layer == 'hand-gear':
                layers[layer] = base
                continue
            result = Image.new('RGBA', base.size)
            for row in range(len(DIRECTIONS)):
                for index in range(spec['framesPerDirection']):
                    pose = cell(base, row, index)
                    costume_pose = costume(pose)
                    assert pose.tobytes() != costume_pose.tobytes(), (layer, clip, row, index)
                    result.paste(costume_pose, (index * SIZE, row * SIZE))
            assert base.getchannel('A').tobytes() == result.getchannel('A').tobytes()
            result.save(destination / f'ivory-rogue-{layer}-{clip}-4dir.png')
            layers[layer] = result

        for index, duration in enumerate(spec['durationMs']):
            panel = Image.new('RGBA', (SIZE * len(DIRECTIONS), SIZE * 2), '#202536')
            for row in range(len(DIRECTIONS)):
                x = row * SIZE
                panel.alpha_composite(cell(layers['body'], row, index), (x, 0))
                equipped = cell(layers['cuff'], row, index)
                equipped.alpha_composite(cell(layers['hand-gear'], row, index))
                panel.alpha_composite(equipped, (x, SIZE))
            previews.append(panel.resize((panel.width * 3, panel.height * 3), Image.Resampling.NEAREST).convert('RGB'))
            timings.append(duration or 900)

    previews[0].save(SKIN / 'ivory-rogue-preview.png')
    previews[0].save(
        SKIN / 'ivory-rogue-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {2 * len(MANIFEST["clips"])} body and cuff sheets across {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
