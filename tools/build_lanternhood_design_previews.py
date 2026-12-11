"""Register class turnaround references at the Wizard's native sprite scale."""
from itertools import groupby
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1] / 'assets/characters'
CLASSES = {
    'druid': ('Livingwood Staff', 33),
    'necromancer': ('Soulbound Grimoire', 15),
    'cryomancer': ('Frostbound Staff', 33),
}
FACING = ('SE', 'SW', 'NW', 'NE')


def bands(mask):
    rows = (mask.crop((0, y, mask.width, y + 1)).tobytes().count(255) >= 5
            for y in range(mask.height))
    runs = []
    offset = 0
    for visible, span in groupby(rows):
        length = len(list(span))
        if visible and length > mask.height * .025:
            runs.append((offset, offset + length))
        offset += length
    if len(runs) != 3:
        raise ValueError(f'Expected three isolated rows, got {runs}')
    return runs


def native(art, height):
    bounds = art.getbbox()
    if not bounds:
        raise ValueError('Missing sprite in source cell')
    art = art.crop(bounds)
    return art.resize((round(art.width * height / art.height), height), Image.Resampling.NEAREST)


def pack(root, gear_height):
    with Image.open(root / 'source' / 'design-turnaround.png') as image:
        art = image.convert('RGBA')
    mask = art.getchannel('A').point(lambda value: 255 if value >= 175 else 0)
    art.putalpha(mask)
    rows = bands(mask)
    mid = art.width // 2
    cells = []
    for top, bottom in rows[:2]:
        for left, right in ((0, mid), (mid, art.width)):
            cells.append(native(art.crop((left, top, right, bottom)), 36))
    sheet = Image.new('RGBA', (64, 4 * 64))
    for row, sprite in enumerate(cells):
        assert 8 <= sprite.width <= 44, (root.name, FACING[row], sprite.size)
        sheet.alpha_composite(sprite, (32 - sprite.width // 2, row * 64 + 51 - sprite.height))
    top, bottom = rows[-1]
    gear = native(art.crop((0, top, art.width, bottom)), gear_height)
    sheet.save(root / 'design-body-4dir.png')
    gear.save(root / 'design-equipment.png')
    return cells, gear


def main():
    canvas = Image.new('RGBA', (830, 520), '#171f2d')
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.truetype('segoeui.ttf', 16)
    big = ImageFont.truetype('segoeui.ttf', 24)
    draw.text((18, 9), 'Lanternhood class expansion', font=big, fill='#ecd5a7')
    for col, label in enumerate((*FACING, 'Equipment')):
        draw.text((140 + col * 136, 48), label, font=font, fill='#bdcbde')
    for row, (id, (gear_name, gear_height)) in enumerate(CLASSES.items()):
        body, gear = pack(ROOT / id, gear_height)
        y = 75 + row * 134
        draw.text((15, y + 53), id.title(), font=font, fill='#ecd5a7')
        for i, sprite in enumerate((*body, gear)):
            x = 118 + i * 136
            draw.rounded_rectangle((x, y, x + 126, y + 126), radius=5, fill='#263345')
            zoom = 2
            art = sprite.resize((sprite.width * zoom, sprite.height * zoom), Image.Resampling.NEAREST)
            canvas.alpha_composite(art, (x + 63 - art.width // 2, y + 99 - art.height))
        draw.text((725, y + 114), gear_name, font=ImageFont.truetype('segoeui.ttf', 13),
                  fill='#aebdd0', anchor='mm')
    with Image.open(ROOT / 'wizard/modular/wizard-body-idle-4dir.png') as wizard:
        ref = wizard.crop((0, 0, 48, 48)).convert('RGBA')
        ref = ref.crop(ref.getbbox())
        assert ref.height == 36
        canvas.alpha_composite(ref, (19, 482))
    draw.text((52, 491), 'Wizard scale reference  /  36 px native standing height',
              font=font, fill='#bdcbde')
    canvas.save(ROOT / 'lanternhood-class-design-preview.png')


if __name__ == '__main__':
    main()
