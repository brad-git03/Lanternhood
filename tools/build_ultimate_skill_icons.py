"""Draw the Ultimate skill icons at their native 24-pixel size."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/ui/skills/ultimates'

COPPER = '#946449'
GOLD = '#e9a658'
PALE = '#fff1ba'
STEEL = '#728796'
WHITE = '#eaf8ff'
CYAN = '#83edec'
TEAL = '#358c9b'
RED = '#b13d50'
ORANGE = '#ed7251'
GREEN = '#8dde70'
VIOLET = '#7b80c3'


def spark(draw, x, y, color, center=WHITE):
    draw.line((x - 1, y, x + 1, y), fill=color)
    draw.line((x, y - 1, x, y + 1), fill=color)
    draw.point((x, y), fill=center)


def sonic(draw):
    draw.polygon([(3, 17), (16, 4), (20, 5), (17, 9), (10, 15)], fill=TEAL)
    draw.polygon([(4, 17), (16, 5), (19, 5), (15, 9)], fill=CYAN)
    draw.polygon([(4, 6), (10, 8), (21, 18), (16, 17), (9, 13)], fill='#306278')
    draw.line([(5, 7), (10, 9), (19, 17)], fill=CYAN, width=2)
    draw.line((9, 14, 17, 6), fill=WHITE)
    spark(draw, 12, 12, CYAN)


def acid(draw):
    draw.polygon([(12, 4), (17, 7), (15, 9), (16, 13), (14, 17), (9, 18),
                  (5, 15), (6, 11), (11, 7)], fill='#386745', outline=GREEN)
    draw.line((12, 5, 16, 7), fill=PALE, width=2)
    draw.polygon([(7, 13), (11, 14), (15, 12), (13, 16), (9, 17)], fill=GREEN)
    draw.line((8, 12, 10, 10), fill=WHITE)
    draw.point([(19, 13), (18, 16), (16, 19), (6, 19)], fill='#97eb68')


def fist(draw):
    draw.ellipse((3, 16, 20, 20), outline='#8e5337')
    draw.polygon([(8, 5), (15, 5), (19, 9), (18, 15), (11, 17),
                  (7, 14), (5, 10), (6, 7)], fill=COPPER, outline=GOLD)
    draw.polygon([(7, 7), (15, 6), (17, 9), (12, 13), (7, 11)], fill=GOLD)
    draw.line([(7, 8), (9, 12), (11, 11)], fill=PALE)
    draw.line((11, 7, 13, 10), fill=PALE)
    draw.line((5, 14, 3, 12), fill=GOLD)
    spark(draw, 17, 16, GOLD, PALE)


def axe(draw):
    draw.arc((3, 6, 21, 20), 15, 200, fill=GOLD, width=2)
    draw.arc((3, 6, 21, 20), 240, 336, fill=COPPER, width=2)
    draw.line((7, 17, 16, 5), fill=COPPER, width=3)
    draw.polygon([(11, 6), (18, 4), (20, 7), (18, 10), (13, 11), (14, 8)], fill=GOLD, outline=PALE)
    draw.line((17, 5, 19, 7), fill=WHITE)
    spark(draw, 5, 15, GOLD, PALE)


def storm(draw):
    draw.polygon([(3, 10), (5, 7), (8, 7), (10, 4), (15, 4), (17, 7),
                  (20, 8), (20, 11), (4, 12)], fill='#414771', outline=VIOLET)
    draw.line([(6, 8), (9, 8), (11, 6), (14, 6)], fill='#a9b0ed')
    draw.polygon([(11, 9), (17, 9), (13, 14), (16, 14), (9, 20), (10, 15), (7, 15)], fill=CYAN)
    draw.line([(14, 10), (10, 15), (13, 15), (10, 18)], fill=WHITE)
    draw.point([(4, 15), (6, 17), (18, 17), (19, 14)], fill=VIOLET)


def shuriken(draw):
    draw.polygon([(10, 10), (15, 3), (17, 5), (15, 10), (21, 14), (19, 16),
                  (14, 15), (9, 21), (7, 19), (9, 14), (3, 9), (5, 7)], fill=STEEL, outline=WHITE)
    draw.line([(5, 8), (10, 11), (15, 4)], fill='#c4dce7')
    draw.line([(19, 15), (13, 14), (8, 20)], fill='#465266')
    draw.ellipse((10, 10, 14, 14), fill='#171b2b', outline=CYAN)
    draw.point([(4, 15), (17, 19), (20, 10)], fill=GOLD)


def tree(draw):
    draw.ellipse((3, 16, 20, 20), outline='#45785c')
    draw.polygon([(10, 10), (14, 10), (13, 17), (16, 19), (8, 19), (11, 16)], fill=COPPER)
    draw.line((12, 10, 12, 17), fill=GOLD)
    draw.polygon([(4, 12), (5, 9), (8, 8), (8, 5), (12, 3), (16, 5),
                  (17, 8), (20, 10), (18, 14), (13, 15), (7, 14)], fill='#3c8654', outline=GREEN)
    draw.polygon([(6, 11), (9, 8), (10, 5), (14, 5), (16, 8), (13, 10), (11, 9), (8, 12)], fill=GREEN)
    spark(draw, 12, 7, GREEN, PALE)


def will(draw):
    draw.polygon([(7, 20), (4, 16), (6, 10), (9, 13), (9, 8), (14, 4), (13, 10),
                  (16, 13), (18, 9), (20, 15), (17, 19), (12, 21)], fill='#592438', outline=RED)
    draw.polygon([(8, 19), (6, 16), (9, 13), (10, 16), (14, 11), (16, 17), (18, 15), (16, 20)], fill=ORANGE)
    draw.line((6, 19, 17, 5), fill=WHITE, width=2)
    draw.line((7, 15, 10, 19), fill=GOLD)
    draw.point((18, 4), fill=CYAN)


def devotion(draw):
    draw.polygon([(9, 5), (15, 5), (16, 12), (12, 16), (8, 12)], fill='#9a6840', outline=PALE)
    draw.line((12, 7, 12, 13), fill=WHITE)
    draw.line((10, 9, 14, 9), fill=PALE)
    for oval in [(3, 12, 8, 16), (6, 14, 11, 18), (13, 14, 18, 18), (16, 12, 21, 16)]:
        draw.ellipse(oval, outline=GOLD)
    draw.point([(4, 13), (19, 13)], fill=WHITE)
    spark(draw, 12, 18, GOLD, PALE)


def dragon(draw):
    draw.polygon([(3, 19), (6, 13), (11, 9), (12, 5), (15, 8), (18, 6),
                  (18, 10), (21, 12), (18, 15), (14, 14), (10, 19)], fill=RED, outline=ORANGE)
    draw.polygon([(5, 19), (7, 14), (12, 11), (15, 10), (18, 12), (15, 13), (10, 15)], fill=GOLD)
    draw.point((16, 11), fill=WHITE)
    draw.line((3, 15, 7, 11), fill=COPPER)
    draw.point([(3, 12), (12, 18), (14, 17)], fill=ORANGE)


def reaper(draw):
    draw.polygon([(6, 9), (8, 5), (14, 4), (19, 7), (21, 13), (17, 11),
                  (14, 8), (10, 7)], fill='#74344a', outline=RED)
    draw.line([(9, 6), (14, 5), (19, 9)], fill=ORANGE)
    draw.line((6, 19, 13, 7), fill=STEEL, width=2)
    draw.line((5, 19, 11, 9), fill='#b4b5b6')
    draw.polygon([(16, 11), (19, 16), (19, 18), (16, 20), (13, 18), (13, 16)], fill=RED)
    draw.point([(15, 16), (19, 8), (5, 13)], fill=ORANGE)


def hail(draw):
    draw.polygon([(4, 16), (7, 12), (12, 12), (15, 14), (12, 16), (9, 16), (7, 19), (4, 19)],
                 fill='#57463b', outline=GOLD)
    draw.line((7, 13, 12, 13), fill=PALE)
    draw.line((13, 11, 19, 5), fill=GOLD, width=2)
    draw.line((16, 13, 21, 10), fill=PALE)
    draw.line((16, 16, 21, 16), fill=GOLD)
    spark(draw, 14, 13, GOLD)
    draw.point([(12, 19), (19, 7), (10, 10)], fill=ORANGE)


def spin(draw):
    draw.arc((3, 6, 20, 19), 0, 165, fill=COPPER, width=2)
    draw.arc((3, 6, 20, 19), 185, 340, fill=GOLD, width=2)
    for (x1, y1, x2, y2) in [(6, 11, 11, 5), (14, 9, 20, 11), (17, 13, 13, 19), (9, 16, 4, 14)]:
        draw.line((x1, y1, x2, y2), fill=GOLD, width=2)
        draw.point((x2, y2), fill=PALE)
        draw.point((x1, y1), fill=COPPER)
    spark(draw, 12, 12, GOLD, PALE)


def sharpshoot(draw):
    draw.ellipse((6, 5, 19, 18), outline=COPPER)
    draw.arc((5, 4, 20, 19), 190, 300, fill=GOLD)
    draw.line((13, 3, 13, 7), fill=PALE)
    draw.line((17, 12, 21, 12), fill=GOLD)
    draw.line((4, 20, 17, 7), fill=ORANGE, width=3)
    draw.line((6, 18, 18, 6), fill=PALE)
    draw.polygon([(19, 5), (18, 11), (14, 6)], fill=GOLD)
    spark(draw, 18, 6, PALE)


ICONS = [
    ('archer-sharpshoot', 'Sharpshoot', sharpshoot),
    ('rogue-sonic-slash', 'Sonic Slash', sonic),
    ('alchemist-acid-juggling', 'Acid Juggling', acid),
    ('brawler-final-fist', 'Final Fist', fist),
    ('merchant-power-swing', 'Power Swing', axe),
    ('wizard-thunderstorm', 'Thunderstorm', storm),
    ('ninja-shuriken-overthrow', 'Shuriken Overthrow', shuriken),
    ('priest-renovatio', 'Renovatio', tree),
    ('samurai-samurai-will', 'Samurai Will', will),
    ('crusader-devotion', 'Devotion', devotion),
    ('dragoon-dragon-dash', 'Dragon Dash', dragon),
    ('reaper-grims-reaper', "Grim's Reaper", reaper),
    ('gunner-lead-hail', 'Lead Hail', hail),
    ('warden-sword-spin', 'Sword Spin', spin),
]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    preview = Image.new('RGB', (640, 492), '#14141d')
    labels = ImageDraw.Draw(preview)
    font = ImageFont.load_default()
    for index, (skill_id, name, paint) in enumerate(ICONS):
        icon = Image.new('RGB', (24, 24), '#141923')
        draw = ImageDraw.Draw(icon)
        draw.rectangle((0, 0, 23, 23), outline=COPPER)
        draw.rectangle((1, 1, 22, 22), outline='#30232b')
        draw.point([(1, 1), (22, 1), (1, 22), (22, 22)], fill=GOLD)
        paint(draw)
        icon.save(OUT / f'{skill_id}.png')

        x, y = 80 + (index % 4) * 160, 11 + (index // 4) * 122
        preview.paste(icon.resize((96, 96), Image.Resampling.NEAREST), (x - 48, y))
        labels.text((x, y + 104), name, fill=PALE, font=font, anchor='mt')
    preview.save(ROOT / 'art-drafts/ultimate-skill-icons.png')


if __name__ == '__main__':
    main()
