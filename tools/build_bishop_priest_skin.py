"""Build the Bishop's vestments on the original Priest animation frames."""
import json
from pathlib import Path

from PIL import Image


PRIEST = Path(__file__).resolve().parents[1] / 'assets' / 'characters' / 'priest'
SOURCE = PRIEST / 'modular'
SKIN = PRIEST / 'skins' / 'bishop-priest'
MANIFEST = json.loads((SOURCE / 'animation-and-equipment.json').read_text())
SIZE = MANIFEST['frameSize']['width']
DIRECTIONS = MANIFEST['rowOrder']

IVORY = ((79, 75, 93), (127, 124, 140), (175, 174, 181), (218, 219, 214), (246, 243, 224))
CHAPEL_BLUE = ((26, 44, 79), (38, 66, 116), (55, 95, 153), (78, 138, 194), (121, 183, 224))
GILT = ((83, 59, 55), (125, 92, 63), (163, 126, 73), (206, 164, 94), (239, 209, 128))


def cream(pixel):
    r, g, b, a = pixel
    return a and r >= 177 and g >= 143 and b >= 125 and 0 <= g - b <= 33 and 0 <= r - g <= 39


def gilt(pixel):
    r, g, b, a = pixel
    return a and r >= 120 and r - g >= 34 and g - b >= 25 and b <= 117


def dark_robe(pixel):
    r, g, b, a = pixel
    return a and 45 <= r <= 168 and r - g >= 11 and r - b >= 10 and b >= g - 18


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
    height = bottom - top
    crown = sorted(
        x for y in range(top, min(top + 7, bottom))
        for x in range(left, right) if cream(source[x, y])
    )
    assert crown
    center = crown[len(crown) // 2]
    veil_end = min(13, round(height * .64))
    robe_start = min(23, round(height * .70))
    front = direction in ('se', 'sw')
    for y in range(top, bottom):
        depth = y - top
        for x in range(left, right):
            pixel = source[x, y]
            r, g, _, a = pixel
            if cream(pixel):
                if depth <= veil_end and (not front or x <= center + 2 or depth < 5):
                    tone = shade(g, (150, 178, 198, 213))
                    inset = 4 <= depth <= veil_end and abs(x - center + (depth - 4) // 2 + 1) <= 2
                    color = CHAPEL_BLUE[min(tone, 3)] if inset else IVORY[tone]
                elif depth >= robe_start and abs(x - center) <= 8:
                    tone = shade(g, (150, 178, 198, 213))
                    color = IVORY[tone] if x <= center - 5 else CHAPEL_BLUE[tone]
                else:
                    continue
            elif gilt(pixel) and (depth <= veil_end or depth >= robe_start - 4):
                color = GILT[shade(r, (146, 176, 197, 221))]
            elif depth >= veil_end + 3 and dark_robe(pixel):
                tone = shade(r, (59, 78, 106, 132))
                color = CHAPEL_BLUE[min(tone + (depth >= robe_start), 4)]
            else:
                continue
            painted[x, y] = (*color, a)
    return result.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirror else result


def cell(sheet, row, column):
    x, y = SIZE * column, SIZE * row
    return sheet.crop((x, y, x + SIZE, y + SIZE))


def build():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews, timings = [], []
    for clip, spec in MANIFEST['clips'].items():
        for layer in ('body', 'cuff'):
            with Image.open(SOURCE / f'priest-{layer}-{clip}-4dir.png') as art:
                base = art.convert('RGBA')
            assert base.size == (SIZE * spec['framesPerDirection'], SIZE * len(DIRECTIONS))
            result = Image.new('RGBA', base.size)
            for row, direction in enumerate(DIRECTIONS):
                for column in range(spec['framesPerDirection']):
                    pose = cell(base, row, column)
                    dressed = costume(pose, direction)
                    assert pose.tobytes() != dressed.tobytes(), (clip, layer, row, column)
                    result.paste(dressed, (SIZE * column, SIZE * row))
            assert base.getchannel('A').tobytes() == result.getchannel('A').tobytes()
            result.save(destination / f'bishop-priest-{layer}-{clip}-4dir.png')

            if layer == 'body':
                for column, duration in enumerate(spec['durationMs']):
                    strip = Image.new('RGBA', (SIZE * len(DIRECTIONS), SIZE), '#292837')
                    for row in range(len(DIRECTIONS)):
                        strip.alpha_composite(cell(result, row, column), (SIZE * row, 0))
                    previews.append(
                        strip.resize((strip.width * 4, strip.height * 4), Image.Resampling.NEAREST).convert('RGB')
                    )
                    timings.append(duration or 900)

    previews[0].save(SKIN / 'bishop-priest-preview.png')
    previews[0].save(
        SKIN / 'bishop-priest-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {2 * len(MANIFEST["clips"])} clothing sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
