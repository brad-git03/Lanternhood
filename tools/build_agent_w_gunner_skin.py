"""Build Agent-W's coat and hat on the original Gunner animation cells."""
import json
from pathlib import Path

from PIL import Image


ASSETS = Path(__file__).resolve().parents[1] / 'assets'
GUNNER = ASSETS / 'characters' / 'gunner'
SOURCE = ASSETS / 'generated' / 'character-outlines' / 'gunner' / 'modular'
SKIN = GUNNER / 'skins' / 'agent-w-gunner'
MANIFEST = json.loads((GUNNER / 'modular' / 'animation-and-equipment.json').read_text())
WIDTH = MANIFEST['frameSize']['width']
HEIGHT = MANIFEST['frameSize']['height']
DIRECTIONS = MANIFEST['directionOrder']

SCARLET = ((68, 26, 37), (114, 35, 48), (164, 48, 56), (199, 64, 64))
SLATE = ((38, 42, 53), (52, 59, 73), (74, 83, 98), (104, 113, 123))
BRASS = ((100, 66, 44), (139, 97, 56), (182, 136, 75), (225, 181, 106))


def charcoal(pixel):
    r, g, b, a = pixel
    return a and 36 <= r <= 115 and max(r, g, b) - min(r, g, b) <= 26 and b >= r - 7


def stage(value, cutoffs):
    return sum(value >= cutoff for cutoff in cutoffs)


def costume(frame, left_facing):
    if left_facing:
        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    left, top, right, bottom = frame.getbbox()
    source = frame.load()
    result = frame.copy()
    painted = result.load()
    depth = bottom - top
    belt = top + round(depth * .62)
    hem = top + round(depth * .86)
    hat_base = top + round(depth * .30)
    face_pixels = [
        x for y in range(top + depth // 5, min(top + depth // 2, bottom))
        for x in range(left, right)
        if (pixel := source[x, y])[3] and pixel[0] >= 145 and pixel[0] - pixel[2] >= 24
    ]
    center = sorted(face_pixels)[len(face_pixels) // 2] if face_pixels else (left + right) // 2
    panel_edge = center - 7
    for y in range(top, bottom):
        for x in range(left, right):
            pixel = source[x, y]
            r, g, b, a = pixel
            if not a:
                continue
            if y <= hat_base and r - g >= 12 and r - b >= 21:
                tone = stage(r, (92, 133, 177))
                painted[x, y] = (*BRASS[tone], a)
            elif charcoal(pixel):
                tone = stage(r, (49, 68, 91))
                if belt <= y <= hem and x < panel_edge:
                    color = SCARLET[tone]
                elif belt + 1 <= y < hem and x == panel_edge and x > left and charcoal(source[x - 1, y]):
                    color = BRASS[min(tone, 2)]
                elif hat_base + 5 <= y < belt and center - 6 <= x <= center - 2:
                    color = SLATE[min(tone + 1, 3)]
                else:
                    color = SLATE[tone]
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
        with Image.open(SOURCE / f'gunner-body-{clip}-4dir.png') as art:
            base = art.convert('RGBA')
        assert base.size == (WIDTH * spec['framesPerDirection'], HEIGHT * len(DIRECTIONS))
        result = Image.new('RGBA', base.size)
        for column, duration in enumerate(spec['durationMs']):
            strip = Image.new('RGBA', (WIDTH * len(DIRECTIONS), HEIGHT), '#222737')
            for row, direction in enumerate(DIRECTIONS):
                pose = cell(base, row, column)
                dressed = costume(pose, direction in ('sw', 'nw'))
                assert pose.tobytes() != dressed.tobytes(), (clip, row, column)
                result.paste(dressed, (WIDTH * column, HEIGHT * row))
                strip.alpha_composite(dressed, (WIDTH * row, 0))
            previews.append(strip.resize((strip.width * 3, strip.height * 3), Image.Resampling.NEAREST).convert('RGB'))
            timings.append(duration or 900)
        assert base.getchannel('A').tobytes() == result.getchannel('A').tobytes()
        result.save(destination / f'agent-w-gunner-body-{clip}-4dir.png')

    previews[0].save(SKIN / 'agent-w-gunner-preview.png')
    previews[0].save(
        SKIN / 'agent-w-gunner-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {len(MANIFEST["clips"])} clothing sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
