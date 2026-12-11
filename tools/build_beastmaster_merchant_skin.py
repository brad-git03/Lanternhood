"""Build the Beastmaster Merchant outfit on the original pose sheets."""
import json
from pathlib import Path

from PIL import Image


ASSETS = Path(__file__).resolve().parents[1] / 'assets'
MERCHANT = ASSETS / 'characters' / 'merchant'
SOURCE = ASSETS / 'generated' / 'character-outlines' / 'merchant' / 'modular'
SKIN = MERCHANT / 'skins' / 'beastmaster-merchant'
MANIFEST = json.loads((MERCHANT / 'modular' / 'animation-and-equipment.json').read_text())
SIZE = MANIFEST['frameSize']['width']
DIRECTIONS = MANIFEST['rowOrder']

RUSSET = ((70, 38, 33), (113, 52, 34), (159, 69, 36), (195, 95, 47), (224, 131, 64))
FUR_TIPS = ((101, 61, 43), (155, 98, 61), (200, 143, 87), (232, 178, 112), (247, 202, 142))
PATINA = ((29, 42, 41), (41, 58, 54), (56, 79, 69), (80, 105, 88), (116, 140, 112))


def shade(value, cutoffs):
    return sum(value >= cutoff for cutoff in cutoffs)


def coat(pixel):
    r, g, b, a = pixel
    return a and 36 <= r <= 129 and max(r, g, b) - min(r, g, b) <= 35 and r - g <= 27


def costume(frame, direction):
    mirrored = direction in ('sw', 'nw')
    if mirrored:
        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    left, top, right, bottom = frame.getbbox()
    source = frame.load()
    result = frame.copy()
    painted = result.load()
    height = bottom - top
    front = direction in ('se', 'sw')
    # Brown hair above the neckline gives a stable anchor even when an arm rises.
    hair = [
        x for y in range(top, min(top + 9, bottom))
        for x in range(left, right)
        if (pixel := source[x, y])[3] and 68 <= pixel[0] <= 156 and pixel[0] - pixel[1] >= 17
    ]
    head_x = sorted(hair)[len(hair) // 2] if hair else (left + right) // 2
    low_pose = height < 26
    shoulder_x = head_x - (7 if low_pose else 3 if front else 2)
    neckline = top + (round(height * .46) if low_pose else 13)

    for y in range(neckline, bottom):
        for x in range(left, right):
            pixel = source[x, y]
            if not coat(pixel):
                continue
            r, g, b, a = pixel
            tone = shade(r, (48, 64, 80, 100))
            offset = x - shoulder_x
            if -7 <= offset <= 6 and y <= neckline + 6 - abs(offset) // 4:
                # Follow the original shoulder and pick individual light tufts along its hem.
                light_tip = y >= neckline + 3 and (offset + y - neckline) % 4 < 2
                color = (FUR_TIPS if light_tip else RUSSET)[min(tone + 1, 4)]
            elif y >= neckline + 3 and (b >= r - 7 or y >= bottom - 5):
                color = PATINA[tone]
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
    sheet_count = 0
    for clip, spec in MANIFEST['clips'].items():
        if spec.get('bodyAction'):
            # Coin Burst displays the same body and equipment sheets as Attack.
            continue
        for layer in ('body', 'cuff'):
            with Image.open(SOURCE / f'merchant-{layer}-{clip}-4dir.png') as art:
                base = art.convert('RGBA')
            assert base.size == (SIZE * spec['framesPerDirection'], SIZE * len(DIRECTIONS))
            result = Image.new('RGBA', base.size)
            for column, duration in enumerate(spec['durationMs']):
                strip = Image.new('RGBA', (SIZE * len(DIRECTIONS), SIZE), '#2b2832')
                for row, direction in enumerate(DIRECTIONS):
                    pose = cell(base, row, column)
                    dressed = costume(pose, direction)
                    assert pose.tobytes() != dressed.tobytes(), (clip, layer, direction, column)
                    result.paste(dressed, (SIZE * column, SIZE * row))
                    if layer == 'body':
                        strip.alpha_composite(dressed, (SIZE * row, 0))
                if layer == 'body':
                    previews.append(strip.resize((strip.width * 3, strip.height * 3), Image.Resampling.NEAREST).convert('RGB'))
                    timings.append(duration or 900)
            assert base.getchannel('A').tobytes() == result.getchannel('A').tobytes()
            result.save(destination / f'beastmaster-merchant-{layer}-{clip}-4dir.png')
            sheet_count += 1

    previews[0].save(SKIN / 'beastmaster-merchant-preview.png')
    previews[0].save(
        SKIN / 'beastmaster-merchant-animations.gif', save_all=True, append_images=previews[1:],
        duration=timings, loop=0, disposal=2,
    )
    print(f'Built {sheet_count} clothing sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    build()
