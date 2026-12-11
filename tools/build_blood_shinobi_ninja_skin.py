"""Build Blood Shinobi's outfit and red hair on the original Ninja poses."""
import json
from pathlib import Path

from PIL import Image


NINJA = Path(__file__).resolve().parents[1] / 'assets' / 'characters' / 'ninja'
SOURCE = NINJA / 'modular'
SKIN = NINJA / 'skins' / 'blood-shinobi-ninja'
MANIFEST = json.loads((SOURCE / 'animation-and-equipment.json').read_text())
SIZE = MANIFEST['frameSize']['width']
DIRECTIONS = MANIFEST['directionOrder']

CRIMSON = ((45, 22, 33), (79, 26, 40), (125, 31, 46), (172, 46, 57), (216, 67, 66))
CHARCOAL = ((22, 22, 29), (33, 29, 38), (49, 41, 49), (63, 49, 57), (86, 60, 61))
HAIR_ROOT = (86, 20, 38)
HAIR_TIP = (231, 62, 59)


def blue_fabric(pixel):
    r, g, b, a = pixel
    return a and 26 <= r <= 145 and b - r >= 9 and b - g >= 8


def red_binding(pixel):
    r, g, b, a = pixel
    return a and 38 <= r <= 164 and r - g >= 19 and b >= g - 7 and r - b >= 14


def shade(value, cutoffs):
    return sum(value >= cutoff for cutoff in cutoffs)


def hair_pixels(source, bounds):
    left, top, right, bottom = bounds
    limit = min(top + 19, bottom)
    cloth = {
        (x, y) for y in range(top, limit)
        for x in range(left, right)
        if (pixel := source[x, y])[3] and 19 <= pixel[0] <= 145
        and pixel[2] - pixel[0] >= 10 and pixel[2] - pixel[1] >= 9
    }
    hair = {point for point in cloth if point[1] < top + 7 and blue_fabric(source[point])}
    pending = list(hair)
    for x, y in pending:
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                point = (x + dx, y + dy)
                if point in cloth and point not in hair:
                    hair.add(point)
                    pending.append(point)
    return hair


def hair_color(red, x, depth, root, ends):
    left, right = ends
    span = root - left if x < root else right - root
    across = abs(x - root) / max(1, span)
    along = max(0, depth - 4) / 15
    blend = min(1.0, .78 * across + .33 * along)
    lighting = max(-23, min(24, round((red - 48) * 1.05)))
    return tuple(
        max(0, min(255, round(start + (end - start) * blend + lighting * influence)))
        for start, end, influence in zip(HAIR_ROOT, HAIR_TIP, (1.0, .39, .32))
    )


def costume(frame, direction):
    mirrored = direction in ('sw', 'nw')
    if mirrored:
        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    left, top, right, bottom = frame.getbbox()
    source = frame.load()
    result = frame.copy()
    painted = result.load()
    height = bottom - top
    # The front of the hood sits past the original trailing scarf or hair.
    hood_samples = sorted(
        x for y in range(top + 5, min(top + 12, bottom))
        for x in range(left, right) if blue_fabric(source[x, y])
    )
    assert hood_samples
    brow = hood_samples[len(hood_samples) * 2 // 3]
    hood_base = min(16, round(height * .56))
    shoulder = min(19, round(height * .62))
    belt = min(26, round(height * .79))
    front = direction in ('se', 'sw')
    hair = hair_pixels(source, (left, top, right, bottom))
    hair_left = min(x for x, _ in hair)
    hair_right = max(x for x, _ in hair)
    hair_root = brow - 3
    for y in range(top, bottom):
        depth = y - top
        for x in range(left, right):
            pixel = source[x, y]
            r, _, _, a = pixel
            face_wrap = front and depth >= hood_base - 2 and x >= brow + 2
            if (x, y) in hair and not face_wrap:
                color = hair_color(r, x, depth, hair_root, (hair_left, hair_right))
            elif blue_fabric(pixel):
                tone = shade(r, (35, 44, 53, 62))
                in_hood = depth <= hood_base and x >= brow - 5
                sash = shoulder <= depth <= belt and abs(x - brow + (depth - shoulder) // 2) <= 4
                calf_binding = bottom - 6 <= y <= bottom - 4 and r >= 41
                if (in_hood and not face_wrap) or sash or calf_binding:
                    seam = y + 1 < bottom and source[x, y + 1][3] and max(source[x, y + 1][:3]) <= 30
                    color = CRIMSON[min(tone + (seam and tone >= 2), 4)]
                else:
                    color = CHARCOAL[tone]
            elif red_binding(pixel) and depth >= shoulder:
                color = CRIMSON[shade(r, (56, 76, 104, 132))]
            else:
                continue
            painted[x, y] = (*color, a)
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
            with Image.open(SOURCE / f'ninja-{layer}-{clip}-4dir.png') as art:
                base = art.convert('RGBA')
            assert base.size == (SIZE * spec['framesPerDirection'], SIZE * len(DIRECTIONS))
            result = Image.new('RGBA', base.size)
            for row, direction in enumerate(DIRECTIONS):
                for column in range(spec['framesPerDirection']):
                    pose = cell(base, row, column)
                    dressed = costume(pose, direction)
                    assert pose.tobytes() != dressed.tobytes(), (layer, clip, direction, column)
                    result.paste(dressed, (SIZE * column, SIZE * row))
            assert base.getchannel('A').tobytes() == result.getchannel('A').tobytes()
            result.save(destination / f'blood-shinobi-ninja-{layer}-{clip}-4dir.png')

            if layer == 'body':
                for column, duration in enumerate(spec['durationMs']):
                    strip = Image.new('RGBA', (SIZE * len(DIRECTIONS), SIZE), '#28252e')
                    for row in range(len(DIRECTIONS)):
                        strip.alpha_composite(cell(result, row, column), (SIZE * row, 0))
                    previews.append(
                        strip.resize((strip.width * 4, strip.height * 4), Image.Resampling.NEAREST).convert('RGB')
                    )
                    timings.append(duration or 900)

    previews[0].save(SKIN / 'blood-shinobi-ninja-preview.png')
    previews[0].save(
        SKIN / 'blood-shinobi-ninja-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {2 * len(MANIFEST["clips"])} clothing sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
