"""Build the Lich Reaper clothing sheets from the original Reaper poses."""
import json
from pathlib import Path

from PIL import Image

REAPER = Path(__file__).resolve().parents[1] / 'assets' / 'characters' / 'reaper'
SOURCE = REAPER / 'modular'
SKIN = REAPER / 'skins' / 'lich-reaper'
MANIFEST = json.loads((SOURCE / 'animation-and-equipment.json').read_text())
SIZE = MANIFEST['frameSize']['width']
DIRECTIONS = MANIFEST['rowOrder']


def hood(pixel):
    r, g, b, a = pixel
    return a and 48 <= r <= 120 and r - 8 <= b <= r + 4 and r - g >= 18 and b - g >= 15


def crimson(pixel):
    r, g, b, a = pixel
    return a and r >= 44 and r - b >= 19 and b - g >= 7 and r > g * 1.65


def cloth(pixel):
    r, _, _, a = pixel
    if crimson(pixel):
        for limit, rgb in (
            (128, (186, 85, 239)), (104, (143, 53, 193)),
            (74, (94, 37, 139)), (44, (54, 26, 87)),
        ):
            if r >= limit:
                return (*rgb, a)
    if hood(pixel):
        for limit, rgb in (
            (99, (128, 68, 167)), (74, (76, 42, 111)), (48, (43, 26, 72)),
        ):
            if r >= limit:
                return (*rgb, a)
    return pixel


def dark_seam(pixel):
    return pixel[3] and max(pixel[:3]) < 34


def costume(frame, facing):
    result = frame.copy()
    result.putdata([cloth(pixel) for pixel in frame.get_flattened_data()])
    bounds = frame.getbbox()
    if bounds is None:
        return result

    original, painted = frame.load(), result.load()
    top = bounds[1]
    crown = [
        x for y in range(top, min(top + 8, SIZE - 1))
        for x in range(1, SIZE - 1) if hood(original[x, y])
    ]
    if not crown:
        return result

    twice_center = min(crown) + max(crown)
    for y in range(top, min(top + 23, SIZE - 1)):
        for x in range(1, SIZE - 1):
            pixel = original[x, y]
            r, g, b, a = pixel
            toward_face = facing * (2 * x - twice_center)
            if hood(pixel):
                # Draw the crest and bone edging within the original cowl.
                if y <= top + 4 and -2 <= toward_face - (y - top) <= 1:
                    painted[x, y] = (182, 82, 247, a)
                elif top + 4 <= y < top + 16 and toward_face >= 0 and r >= 72:
                    if dark_seam(original[x, y + 1]):
                        painted[x, y] = (197, 153, 211, a) if r >= 89 else (143, 100, 165, a)
            elif y >= top + 13 and crimson(pixel) and r >= 127 and r - b >= 46:
                # Pick out the upper armored seams as bone-colored trim.
                if dark_seam(original[x, y - 1]):
                    painted[x, y] = (223, 181, 222, a)
    return result


def cell(sheet, row, column):
    x, y = SIZE * column, SIZE * row
    return sheet.crop((x, y, x + SIZE, y + SIZE))


def build_sheet(sheet):
    result = Image.new('RGBA', sheet.size)
    for row, direction in enumerate(DIRECTIONS):
        facing = 1 if direction in ('se', 'ne') else -1
        for column in range(sheet.width // SIZE):
            frame = costume(cell(sheet, row, column), facing)
            result.paste(frame, (SIZE * column, SIZE * row))
    assert result.getchannel('A').tobytes() == sheet.getchannel('A').tobytes()
    assert result.tobytes() != sheet.tobytes()
    return result


def preview_frame(layers, column):
    panel = Image.new('RGBA', (SIZE * len(DIRECTIONS), SIZE * 2), '#232031')
    for row in range(len(DIRECTIONS)):
        x = row * SIZE
        panel.alpha_composite(cell(layers['body'], row, column), (x, 0))
        equipped = cell(layers['cuff'], row, column)
        equipped.alpha_composite(cell(layers['hand-scythe'], row, column))
        panel.alpha_composite(equipped, (x, SIZE))
    return panel.resize((panel.width * 2, panel.height * 2), Image.Resampling.NEAREST).convert('RGB')


def main():
    destination = SKIN / 'modular'
    destination.mkdir(parents=True, exist_ok=True)
    previews = []
    timing = []
    for clip, spec in MANIFEST['clips'].items():
        layers = {}
        for layer in ('body', 'cuff', 'hand-scythe'):
            with Image.open(SOURCE / f'reaper-{layer}-{clip}-4dir.png') as src:
                sheet = src.convert('RGBA')
            assert sheet.size == (spec['framesPerDirection'] * SIZE, len(DIRECTIONS) * SIZE)
            if layer != 'hand-scythe':
                sheet = build_sheet(sheet)
                sheet.save(destination / f'lich-reaper-{layer}-{clip}-4dir.png')
            layers[layer] = sheet
        for column, duration in enumerate(spec['durationMs']):
            previews.append(preview_frame(layers, column))
            timing.append(duration or 900)

    previews[0].save(SKIN / 'lich-reaper-preview.png')
    previews[0].save(
        SKIN / 'lich-reaper-animations.gif', save_all=True, append_images=previews[1:],
        duration=timing, loop=0, disposal=2,
    )
    print(f'Built {len(MANIFEST["clips"]) * 2} clothing sheets and previewed {len(previews)} frame columns.')


if __name__ == '__main__':
    main()
