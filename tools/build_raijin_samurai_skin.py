"""Build Raijin Samurai clothing sheets on the original Samurai poses."""
import json
from pathlib import Path

from PIL import Image


SAMURAI = Path(__file__).resolve().parents[1] / 'assets' / 'characters' / 'samurai'
SOURCE = SAMURAI / 'modular'
SKIN = SAMURAI / 'skins' / 'raijin-samurai'
MANIFEST = json.loads((SOURCE / 'animation-and-equipment.json').read_text())
WIDTH = MANIFEST['frameSize']['width']
HEIGHT = MANIFEST['frameSize']['height']
DIRECTIONS = MANIFEST['rowOrder']


def dyed_fabric(pixel):
    r, g, b, a = pixel
    return a and 42 <= r <= 151 and r - g >= 19 and r - b >= 16 and b >= g - 9


def woven_fabric(pixel):
    r, g, b, a = pixel
    return a and 29 <= max(r, g, b) <= 136 and max(r, g, b) - min(r, g, b) <= 24


def costume_color(pixel):
    r, g, b, a = pixel
    if dyed_fabric(pixel):
        if r >= 113:
            return 74, 139, 224, a
        if r >= 84:
            return 45, 86, 165, a
        if r >= 61:
            return 31, 54, 105, a
        return 23, 33, 69, a
    if woven_fabric(pixel):
        tone = max(r, g, b)
        return round(tone * .62), round(tone * .80), round(tone * 1.19), a
    return pixel


def costume(frame, facing):
    result = frame.copy()
    result.putdata([costume_color(pixel) for pixel in frame.get_flattened_data()])
    bounds = frame.getbbox()
    if bounds is None:
        return result

    left, top, right, bottom = bounds
    source, painted = frame.load(), result.load()
    # Locate the broad hat brim above the face from the woven pixel clusters.
    brim_rows = [
        (y, [x for x in range(left, right) if woven_fabric(source[x, y])])
        for y in range(top + 4, min(top + 14, bottom))
    ]
    if not brim_rows:
        return result
    brim_y, weave = max(brim_rows, key=lambda row: len(row[1]))
    if len(weave) < 9:
        return result

    # Stitch three short cyan steps into the visible side of the woven brim.
    center = (weave[0] + weave[-1]) // 2
    for dx, dy, color in (
        (2, 1, (48, 132, 208)), (3, 1, (62, 166, 235)),
        (4, 0, (126, 219, 255)), (5, 0, (75, 186, 252)),
        (5, -1, (104, 214, 255)), (6, -1, (63, 159, 243)),
        (7, -1, (34, 99, 189)),
    ):
        x, y = center + facing * dx, brim_y + dy
        if left <= x < right and top <= y < bottom:
            pixel = source[x, y]
            if woven_fabric(pixel) or dyed_fabric(pixel):
                painted[x, y] = (*color, pixel[3])
    return result


def cell(sheet, row, index):
    x, y = index * WIDTH, row * HEIGHT
    return sheet.crop((x, y, x + WIDTH, y + HEIGHT))


def build():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews, timings = [], []
    for clip, spec in MANIFEST['clips'].items():
        with Image.open(SOURCE / f'samurai-body-{clip}-4dir.png') as art:
            base = art.convert('RGBA')
        assert base.size == (WIDTH * spec['framesPerDirection'], HEIGHT * len(DIRECTIONS))
        variant = Image.new('RGBA', base.size)
        for index, duration in enumerate(spec['durationMs']):
            strip = Image.new('RGB', (base.height // HEIGHT * 64, 64), '#1b2333')
            for row, direction in enumerate(DIRECTIONS):
                source_frame = cell(base, row, index)
                frame = costume(source_frame, 1 if direction in ('se', 'ne') else -1)
                assert source_frame.tobytes() != frame.tobytes(), (clip, direction, index)
                variant.paste(frame, (index * WIDTH, row * HEIGHT))
                art = frame.crop((32, 14, 96, 78))
                strip.paste(art, (row * 64, 0), art)
            previews.append(strip.resize((strip.width * 3, strip.height * 3), Image.Resampling.NEAREST))
            timings.append(duration or 900)
        assert base.getchannel('A').tobytes() == variant.getchannel('A').tobytes()
        variant.save(destination / f'raijin-samurai-body-{clip}-4dir.png')

    previews[0].save(SKIN / 'raijin-samurai-preview.png')
    previews[0].save(
        SKIN / 'raijin-samurai-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {len(MANIFEST["clips"])} clothing sheets across {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
