"""Draw the Aegis Sage's nine skill icons at their native 24-pixel size."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/ui/skills/aegis-sage'
FRAME = '#6b533b'
INK = '#0b0e14'
BG = '#0e1218'

OCHRE = '#845135'
AMBER = '#c58442'
GOLD = '#ffd779'
IVORY = '#fff3cc'
INDIGO = '#252f56'
BLUE = '#465788'
TEAL = '#397a9e'
CYAN = '#78d6ed'
ICE = '#d9fbff'
PLUM = '#412c55'
VIOLET = '#835cae'
LILAC = '#c9a9f8'


def spark(draw, x, y, radius, color, center):
    draw.polygon([(x, y-radius), (x+1, y-1), (x+radius, y), (x+1, y+1),
                  (x, y+radius), (x-1, y+1), (x-radius, y), (x-1, y-1)], fill=color)
    draw.point((x, y), fill=center)


def person(draw, x, y, hood, light):
    draw.polygon([(x-2, y-3), (x+2, y-3), (x+3, y), (x+1, y+1),
                  (x+3, y+2), (x+4, y+5), (x-4, y+5), (x-3, y+2),
                  (x-1, y+1), (x-3, y)], fill=hood, outline=INK)
    draw.line((x-1, y-1, x+1, y-1), fill=light)
    draw.point((x, y+3), fill=light)


def gold_dart(draw):
    draw.polygon([(3, 18), (10, 12), (8, 12), (16, 7), (14, 7),
                  (21, 4), (19, 11), (16, 14), (16, 12), (9, 17)],
                 fill=OCHRE, outline=INK)
    draw.polygon([(5, 17), (12, 11), (11, 10), (20, 5), (17, 12),
                  (15, 12), (12, 15)], fill=AMBER)
    draw.line([(7, 16), (13, 12), (19, 6)], fill=GOLD, width=2)
    draw.line((13, 12, 19, 6), fill=IVORY)
    draw.line((3, 20, 9, 18), fill=AMBER)
    draw.point([(4, 14), (7, 11), (13, 19), (17, 15)], fill=GOLD)


def arcane_downpour(draw):
    draw.ellipse((3, 15, 20, 21), fill=INDIGO, outline=TEAL)
    draw.arc((3, 15, 20, 21), 10, 170, fill=CYAN)
    draw.arc((6, 17, 17, 20), 180, 355, fill=BLUE)
    for x, y in [(6, 4), (11, 3), (18, 4), (4, 9), (13, 8), (19, 10)]:
        draw.polygon([(x+2, y), (x+1, y+5), (x-2, y+8), (x-1, y+4)],
                     fill=TEAL, outline=INK)
        draw.line((x+1, y+2, x-1, y+6), fill=CYAN)
        draw.point((x-1, y+6), fill=ICE)
    spark(draw, 11, 17, 2, CYAN, ICE)
    spark(draw, 17, 18, 2, CYAN, ICE)


def runic_imprisonment(draw):
    draw.polygon([(4, 15), (11, 11), (19, 14), (21, 17), (12, 21), (3, 18)],
                 fill=PLUM, outline=INK)
    person(draw, 11, 12, BLUE, IVORY)
    draw.line([(5, 17), (5, 8), (11, 4), (17, 7), (19, 15)], fill=VIOLET, width=2)
    draw.line([(5, 9), (11, 5), (16, 8), (16, 14)], fill=LILAC)
    draw.line([(8, 16), (8, 8), (11, 6), (13, 8), (13, 17)], fill=VIOLET)
    draw.line([(4, 17), (12, 19), (19, 16)], fill=GOLD)
    draw.polygon([(18, 10), (21, 8), (21, 12)], fill=LILAC)
    draw.point([(4, 13), (11, 5), (12, 19), (19, 18), (20, 14)], fill=IVORY)


def grimoire(draw, y):
    draw.polygon([(3, y-2), (7, y-4), (12, y-2), (17, y-4), (20, y-2),
                  (21, y+3), (17, y+5), (12, y+4), (7, y+5), (2, y+3)],
                 fill=INDIGO, outline=INK)
    draw.line([(3, y+3), (7, y+4), (12, y+3), (17, y+4), (20, y+3)], fill=AMBER)
    draw.polygon([(4, y-2), (7, y-3), (11, y-1), (11, y+2), (7, y+1), (3, y+2)], fill=GOLD)
    draw.polygon([(13, y-1), (17, y-3), (19, y-2), (20, y+2), (17, y+1), (13, y+2)], fill=GOLD)
    draw.line([(5, y-2), (7, y-2), (10, y-1)], fill=IVORY)
    draw.line([(14, y-1), (17, y-2), (18, y-2)], fill=IVORY)
    draw.line((12, y-1, 12, y+3), fill=OCHRE)


def arcane_enlightenment(draw):
    draw.polygon([(7, 16), (11, 6), (12, 3), (15, 9), (17, 16)],
                 fill=INDIGO, outline=INK)
    draw.line((10, 14, 12, 7), fill=TEAL, width=2)
    draw.line((12, 14, 12, 6), fill=CYAN)
    grimoire(draw, 16)
    spark(draw, 12, 8, 5, CYAN, ICE)
    draw.point([(5, 9), (7, 5), (17, 5), (19, 11)], fill=LILAC)


def aegis_ward(draw):
    draw.line((3, 10, 9, 10), fill=OCHRE, width=2)
    draw.line((3, 15, 10, 15), fill=AMBER)
    draw.polygon([(6, 7), (13, 4), (20, 7), (19, 13), (17, 17), (13, 20),
                  (9, 17), (7, 13)], fill=AMBER, outline=INK)
    draw.polygon([(8, 8), (13, 6), (18, 8), (17, 14), (13, 18), (9, 14)],
                 fill=BLUE, outline=GOLD)
    draw.line([(8, 8), (13, 6), (17, 8)], fill=IVORY)
    person(draw, 13, 11, INDIGO, IVORY)
    spark(draw, 19, 6, 2, GOLD, IVORY)
    draw.point([(4, 7), (5, 17)], fill=GOLD)


def arcane_wisdom(draw):
    grimoire(draw, 17)
    draw.arc((3, 4, 20, 17), 190, 350, fill=BLUE)
    for x, y in [(6, 9), (11, 7)]:
        draw.polygon([(x, y-2), (x+2, y), (x, y+2), (x-2, y)], fill=TEAL)
        draw.point((x, y), fill=CYAN)
    draw.polygon([(17, 3), (21, 8), (17, 13), (13, 8)], fill=OCHRE, outline=INK)
    spark(draw, 17, 8, 4, GOLD, IVORY)
    draw.point((17, 7), fill=IVORY)


def mystic_resistance(draw):
    draw.polygon([(3, 10), (8, 8), (11, 10), (10, 12), (7, 13), (3, 12)],
                 fill=VIOLET, outline=INK)
    draw.line((4, 11, 9, 10), fill=LILAC)
    draw.arc((7, 3, 21, 20), 105, 254, fill=TEAL, width=3)
    draw.arc((8, 4, 20, 19), 113, 245, fill=CYAN)
    person(draw, 15, 12, BLUE, ICE)
    draw.line([(9, 10), (11, 6), (12, 4)], fill=CYAN)
    draw.line([(9, 13), (10, 17), (12, 20)], fill=CYAN)
    spark(draw, 9, 11, 3, CYAN, ICE)
    draw.point([(4, 7), (5, 16), (7, 19), (19, 7)], fill=LILAC)


def aether_recovery(draw):
    draw.polygon([(4, 12), (6, 9), (10, 9), (13, 12), (13, 15),
                  (11, 16), (11, 19), (6, 19), (6, 16), (4, 15)],
                 fill=BLUE, outline=INK)
    draw.line([(5, 12), (7, 10), (9, 10), (11, 12)], fill=LILAC)
    draw.point([(6, 13), (10, 13), (8, 15)], fill=INK)
    draw.line([(9, 18), (14, 17), (18, 14), (18, 11)], fill=TEAL, width=2)
    draw.line([(12, 18), (16, 16), (18, 14)], fill=CYAN)
    draw.polygon([(17, 3), (21, 9), (21, 11), (18, 14), (15, 14), (13, 11),
                  (13, 9)], fill=TEAL, outline=INK)
    draw.polygon([(17, 5), (19, 9), (18, 12), (15, 12), (14, 10)], fill=CYAN)
    draw.line([(17, 6), (15, 9), (15, 10)], fill=ICE)
    draw.point([(5, 7), (10, 6), (20, 16)], fill=CYAN)


def arcane_barrier(draw):
    draw.polygon([(3, 15), (4, 9), (7, 6), (11, 4), (16, 5), (20, 9), (21, 15),
                  (12, 21)], fill=INDIGO, outline=INK)
    draw.line([(3, 15), (5, 9), (8, 6), (12, 5), (16, 6), (19, 9), (21, 15)],
              fill=VIOLET, width=2)
    draw.line([(4, 13), (6, 9), (9, 7), (12, 6), (16, 7), (18, 9), (20, 13)],
              fill=LILAC)
    draw.line([(4, 15), (12, 20), (20, 15)], fill=LILAC)
    draw.line([(6, 16), (12, 12), (18, 16), (12, 19), (6, 16)], fill=VIOLET)
    person(draw, 9, 12, BLUE, ICE)
    person(draw, 15, 12, BLUE, ICE)
    draw.line([(7, 17), (12, 20), (18, 16)], fill=LILAC)
    spark(draw, 12, 5, 2, LILAC, ICE)
    draw.point([(3, 9), (20, 7), (21, 13), (12, 20)], fill=ICE)


ICONS = [
    ('gold-dart', 'Gold Dart', gold_dart),
    ('arcane-downpour', 'Arcane Downpour', arcane_downpour),
    ('runic-imprisonment', 'Runic Imprisonment', runic_imprisonment),
    ('arcane-enlightenment', 'Arcane Enlightenment', arcane_enlightenment),
    ('aegis-ward', 'Aegis Ward', aegis_ward),
    ('arcane-wisdom', 'Arcane Wisdom', arcane_wisdom),
    ('mystic-resistance', 'Mystic Resistance', mystic_resistance),
    ('aether-recovery', 'Aether Recovery', aether_recovery),
    ('arcane-barrier', 'Arcane Barrier', arcane_barrier),
]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    preview = Image.new('RGB', (480, 382), '#171b24')
    labels = ImageDraw.Draw(preview)
    title = ImageFont.load_default(size=15)
    label = ImageFont.load_default(size=12)
    labels.text((18, 10), 'The Last Lantern · Aegis Sage', font=title, fill=GOLD)

    for index, (filename, name, paint) in enumerate(ICONS):
        icon = Image.new('RGB', (24, 24), BG)
        draw = ImageDraw.Draw(icon)
        paint(draw)
        draw.rectangle((0, 0, 23, 23), outline=FRAME)
        draw.rectangle((1, 1, 22, 22), outline=INK)
        icon.save(OUT / f'{filename}.png', optimize=True)

        x = 80 + index % 3 * 160
        y = 36 + index // 3 * 114
        preview.paste(icon.resize((96, 96), Image.Resampling.NEAREST), (x - 48, y))
        labels.text((x, y + 98), name, font=label, fill=IVORY, anchor='mt')

    preview.save(ROOT / 'art-drafts/aegis-sage-skill-icons.png', optimize=True)


if __name__ == '__main__':
    main()
