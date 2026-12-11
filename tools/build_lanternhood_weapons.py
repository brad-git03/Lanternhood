"""Build all 24 Lanternhood Weapon Expansion assets (Druid, Necromancer, Cryomancer):
- 32x32 outlined item PNG icons in assets/ui/items/<id>.png
- Native equipped sprites + 4-dir mounted overlay sheets for every class clip in assets/characters/<class>/weapons/<id>/
- weapon.json manifests (including PIXELFX effect links for the 6 Legendary & Mythic weapons)
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
CHARACTERS = ASSETS / "characters"
ITEMS = ASSETS / "ui/items"

sys.path.insert(0, str(ROOT / "tools"))
from build_lanternhood_animations import (
    DIRS, HEIGHT, MOTION, SIZE, book_overlay, position, read_keys, staff_overlay,
)
from lanternhood_animation_spec import CLASSES

OUTLINE = (18, 14, 24, 255)
ICON_OUTLINE = (12, 9, 16, 255)


def hx(s, a=255):
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), a)


def px_put(img, x, y, c):
    if 0 <= x < img.width and 0 <= y < img.height:
        img.putpixel((x, y), hx(c) if isinstance(c, str) else c)


def rect(img, x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            px_put(img, x, y, c)


def add_outline(img, color=OUTLINE):
    w, h = img.size
    out = Image.new("RGBA", (w + 2, h + 2), (0, 0, 0, 0))
    px = img.load()
    opx = out.load()
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 0:
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + 1 + dx, y + 1 + dy
                    if opx[nx, ny][3] == 0:
                        opx[nx, ny] = color
    out.alpha_composite(img, (1, 1))
    bbox = out.getbbox()
    return out.crop(bbox) if bbox else out


def draw_shaft(img, pts, dark, mid, hi, width=2):
    for i, (x, y) in enumerate(pts):
        if width == 2:
            px_put(img, x, y, hi if i % 3 == 0 else mid)
            px_put(img, x + 1, y, dark)
        else:
            px_put(img, x - 1, y, hi if i % 2 == 0 else mid)
            px_put(img, x, y, mid)
            px_put(img, x + 1, y, dark)


# ============================================================================
# DRUID — NATURE STAVES (8)
# ============================================================================
def paint_willow_staff():
    im = Image.new("RGBA", (18, 36), (0, 0, 0, 0))
    dk, md, hi = "#573c28", "#875f3f", "#b88a5e"
    draw_shaft(im, [(8, y) for y in range(13, 33)], dk, md, hi, 2)
    crook = [(8, 12), (7, 11), (6, 10), (5, 9), (5, 8), (5, 7), (6, 6), (7, 5), (8, 5), (9, 5), (10, 6), (11, 7), (11, 8)]
    for i, (x, y) in enumerate(crook):
        px_put(im, x, y, hi if i in (4, 5, 6, 7) else md)
        if y <= 12:
            px_put(im, x + 1, y + (0 if x < 8 else 1), dk)
    px_put(im, 7, 22, md); px_put(im, 10, 17, dk)
    for x, y, c in [
        (9, 8, "#3e7a36"), (10, 9, "#6bc04d"), (9, 9, "#a7e86f"),
        (10, 10, "#59ad42"), (9, 10, "#3e7a36"), (10, 11, "#7bd45c"),
        (4, 10, "#3e7a36"), (3, 11, "#6bc04d"), (4, 11, "#a7e86f"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_vinewood_branch():
    im = Image.new("RGBA", (18, 36), (0, 0, 0, 0))
    dk, md, hi = "#483020", "#734e34", "#9e724d"
    shaft = [
        (9, 32), (9, 31), (8, 30), (8, 29), (8, 28), (9, 27), (9, 26), (9, 25),
        (8, 24), (8, 23), (8, 22), (8, 21), (9, 20), (9, 19), (9, 18), (8, 17),
        (8, 16), (8, 15), (8, 14), (8, 13), (7, 12), (7, 11),
    ]
    draw_shaft(im, shaft, dk, md, hi, 2)
    for x, y, c in [
        (6, 10, md), (5, 9, hi), (5, 8, md), (4, 7, hi), (4, 6, dk),
        (8, 11, dk), (9, 10, md), (10, 9, hi), (11, 8, md), (11, 7, hi), (12, 6, dk),
        (8, 9, md), (8, 8, hi), (7, 7, md), (7, 27, dk), (10, 21, dk),
    ]:
        px_put(im, x, y, c)
    for x, y, c in [
        (7, 29, "#2d6630"), (8, 28, "#58a846"), (10, 27, "#2d6630"),
        (10, 24, "#58a846"), (9, 23, "#96df68"), (7, 22, "#2d6630"),
        (7, 19, "#58a846"), (8, 18, "#96df68"), (10, 17, "#2d6630"),
        (10, 14, "#58a846"), (9, 13, "#96df68"), (7, 12, "#2d6630"),
        (3, 7, "#58a846"), (3, 6, "#96df68"), (12, 7, "#58a846"), (13, 6, "#96df68"),
        (7, 6, "#58a846"), (8, 5, "#96df68"), (6, 20, "#58a846"), (11, 15, "#58a846"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_herbalists_rod():
    im = Image.new("RGBA", (18, 36), (0, 0, 0, 0))
    dk, md, hi = "#755336", "#aa7f55", "#d9ad7c"
    draw_shaft(im, [(8, y) for y in range(13, 33)], dk, md, hi, 2)
    for y in range(18, 23):
        px_put(im, 8, y, "#6b3c28" if y % 2 == 0 else "#4a271a")
        px_put(im, 9, y, "#4a271a")
    for x, y, c in [
        (8, 32, "#c89a42"), (9, 32, "#8c6525"),
        (7, 13, "#8c6525"), (8, 13, "#f2cf6d"), (9, 13, "#c89a42"), (10, 13, "#8c6525"),
        (7, 12, "#c89a42"), (8, 12, "#f2cf6d"), (9, 12, "#c89a42"), (10, 12, "#8c6525"),
        (6, 11, "#8c6525"), (5, 10, "#c89a42"), (5, 9, "#f2cf6d"), (6, 8, "#8c6525"),
        (11, 11, "#8c6525"), (12, 10, "#c89a42"), (12, 9, "#f2cf6d"), (11, 8, "#8c6525"),
    ]:
        px_put(im, x, y, c)
    for x, y, c in [
        (8, 5, "#44c280"), (9, 5, "#1f7850"),
        (7, 6, "#8cf2b8"), (8, 6, "#d4ffea"), (9, 6, "#44c280"), (10, 6, "#1f7850"),
        (6, 7, "#44c280"), (7, 7, "#d4ffea"), (8, 7, "#8cf2b8"), (9, 7, "#44c280"), (10, 7, "#1f7850"), (11, 7, "#165238"),
        (6, 8, "#1f7850"), (7, 8, "#44c280"), (8, 8, "#8cf2b8"), (9, 8, "#44c280"), (10, 8, "#1f7850"), (11, 8, "#165238"),
        (7, 9, "#1f7850"), (8, 9, "#44c280"), (9, 9, "#44c280"), (10, 9, "#165238"),
        (7, 10, "#165238"), (8, 10, "#1f7850"), (9, 10, "#1f7850"), (10, 10, "#165238"),
        (8, 11, "#165238"), (9, 11, "#165238"),
        (6, 13, "#438a3f"), (5, 14, "#74cf5e"), (6, 14, "#438a3f"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_verdant_blossom():
    im = Image.new("RGBA", (18, 36), (0, 0, 0, 0))
    dk, md, hi = "#452d20", "#6e4a33", "#9c6e4c"
    draw_shaft(im, [(8, y) for y in range(14, 33)], dk, md, hi, 2)
    curve = [(8, 13), (7, 12), (6, 11), (5, 10), (4, 9), (4, 8), (4, 7), (5, 6), (6, 5), (7, 4), (8, 4), (9, 4)]
    for i, (x, y) in enumerate(curve):
        px_put(im, x, y, hi if i in (4, 5, 6, 7) else md)
        px_put(im, x + 1, y + 1, dk)
    for x, y, c in [
        (5, 11, "#2f783b"), (4, 12, "#5ec458"), (5, 12, "#9df078"),
        (11, 12, "#2f783b"), (12, 11, "#5ec458"), (11, 11, "#9df078"),
        (7, 21, "#2f783b"), (6, 22, "#5ec458"), (10, 16, "#2f783b"), (11, 15, "#5ec458"),
        (8, 5, "#ffb8d4"), (9, 5, "#e36d9b"), (10, 5, "#a33560"),
        (7, 6, "#ffb8d4"), (8, 6, "#ff9ec4"), (9, 6, "#e36d9b"), (10, 6, "#e36d9b"), (11, 6, "#a33560"),
        (6, 7, "#ff9ec4"), (7, 7, "#ffb8d4"), (8, 7, "#ffe680"), (9, 7, "#f0b43c"), (10, 7, "#e36d9b"), (11, 7, "#e36d9b"), (12, 7, "#a33560"),
        (6, 8, "#e36d9b"), (7, 8, "#ff9ec4"), (8, 8, "#fff4b0"), (9, 8, "#ffe680"), (10, 8, "#e36d9b"), (11, 8, "#a33560"), (12, 8, "#a33560"),
        (7, 9, "#e36d9b"), (8, 9, "#ff9ec4"), (9, 9, "#e36d9b"), (10, 9, "#a33560"), (11, 9, "#a33560"),
        (8, 10, "#a33560"), (9, 10, "#e36d9b"), (10, 10, "#a33560"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_ancient_oak():
    im = Image.new("RGBA", (18, 36), (0, 0, 0, 0))
    dk, md, hi = "#382419", "#5c3d2a", "#875f42"
    draw_shaft(im, [(8, y) for y in range(13, 33)], dk, md, hi, 3)
    for y in (16, 24, 31):
        px_put(im, 7, y, "#8a8f99"); px_put(im, 8, y, "#636873"); px_put(im, 9, y, "#434752")
    for x, y, c in [
        (6, 12, md), (7, 12, hi), (8, 12, md), (9, 12, dk), (10, 12, dk),
        (5, 11, hi), (6, 11, md), (7, 11, dk), (9, 11, md), (10, 11, hi), (11, 11, dk),
        (4, 10, hi), (5, 10, md), (6, 10, dk), (10, 10, md), (11, 10, dk), (12, 10, dk),
        (4, 9, md), (5, 9, hi), (11, 9, md), (12, 9, dk),
        (4, 8, md), (5, 8, dk), (7, 8, md), (8, 8, hi), (9, 8, md), (11, 8, md), (12, 8, dk),
        (5, 7, hi), (6, 7, md), (7, 7, hi), (8, 7, md), (9, 7, dk), (10, 7, md), (11, 7, dk),
        (6, 6, hi), (7, 6, md), (8, 6, dk), (9, 6, md), (10, 6, dk),
        (7, 5, hi), (8, 5, md), (9, 5, dk), (3, 8, hi), (3, 7, md), (13, 8, md), (13, 7, dk),
        (5, 6, "#5d9942"), (6, 5, "#8ec95d"), (7, 4, "#5d9942"), (8, 5, "#8ec95d"),
        (4, 7, "#386630"), (5, 7, "#5d9942"), (10, 6, "#5d9942"), (11, 7, "#386630"),
        (7, 9, "#5d9942"), (8, 9, "#8ec95d"), (9, 9, "#386630"),
        (6, 13, "#386630"), (7, 14, "#5d9942"), (10, 18, "#386630"), (10, 19, "#5d9942"),
        (6, 26, "#386630"), (7, 27, "#5d9942"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_sylvan_whisper():
    im = Image.new("RGBA", (18, 36), (0, 0, 0, 0))
    dk, md, hi = "#5c4533", "#8f6f54", "#c4a382"
    draw_shaft(im, [(8, y) for y in range(15, 33)], dk, md, hi, 2)
    for x, y, c in [
        (7, 14, hi), (8, 14, md), (9, 14, dk), (10, 14, dk), (6, 13, hi), (11, 13, dk),
        (5, 12, hi), (12, 12, dk), (4, 11, hi), (4, 10, md), (4, 9, hi), (4, 8, md),
        (13, 11, dk), (13, 10, md), (13, 9, dk), (13, 8, md),
        (5, 7, hi), (5, 6, md), (12, 7, dk), (12, 6, md), (6, 5, hi), (11, 5, dk),
        (7, 4, hi), (8, 3, hi), (9, 3, md), (10, 4, dk),
        (8, 6, "#d9fff0"), (9, 6, "#54e699"),
        (7, 7, "#9cffcc"), (8, 7, "#ffffff"), (9, 7, "#54e699"), (10, 7, "#1e855b"),
        (6, 8, "#54e699"), (7, 8, "#d9fff0"), (8, 8, "#9cffcc"), (9, 8, "#54e699"), (10, 8, "#1e855b"), (11, 8, "#145c3f"),
        (7, 9, "#54e699"), (8, 9, "#9cffcc"), (9, 9, "#1e855b"), (10, 9, "#145c3f"),
        (7, 10, "#1e855b"), (8, 10, "#54e699"), (9, 10, "#1e855b"), (10, 10, "#145c3f"),
        (8, 11, "#1e855b"), (9, 11, "#145c3f"),
        (3, 9, "#368a4d"), (3, 10, "#6be07d"), (14, 9, "#368a4d"), (14, 8, "#6be07d"),
        (7, 17, "#368a4d"), (8, 18, "#6be07d"), (10, 19, "#368a4d"),
        (10, 23, "#6be07d"), (8, 24, "#368a4d"), (7, 25, "#6be07d"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_heart_of_yggdrasil():
    im = Image.new("RGBA", (20, 36), (0, 0, 0, 0))
    dk, md, hi, rim = "#6b471b", "#b58231", "#f0c35b", "#fff2ab"
    draw_shaft(im, [(9, y) for y in range(15, 33)], dk, md, hi, 2)
    for x, y, c in [
        (8, 32, hi), (9, 32, rim), (10, 32, md), (9, 33, dk),
        (8, 14, hi), (9, 14, rim), (10, 14, md), (11, 14, dk),
        (7, 13, hi), (8, 13, md), (11, 13, md), (12, 13, dk),
        (6, 12, hi), (13, 12, dk),
        (5, 11, rim), (5, 10, hi), (4, 9, rim), (4, 8, hi), (4, 7, md),
        (14, 11, dk), (14, 10, md), (15, 9, md), (15, 8, dk), (15, 7, dk),
        (5, 6, rim), (6, 5, rim), (7, 5, hi), (8, 6, md),
        (14, 6, md), (13, 5, hi), (12, 5, md), (11, 6, dk),
        (6, 4, rim), (13, 4, hi), (9, 4, "#6bffb3"), (10, 4, "#6bffb3"),
        (7, 7, "#8cffc2"), (8, 7, "#e8fff4"), (11, 7, "#3ce087"), (12, 7, "#167a4c"),
        (6, 8, "#3ce087"), (7, 8, "#ffffff"), (8, 8, "#8cffc2"), (9, 8, "#3ce087"), (10, 8, "#3ce087"), (11, 8, "#167a4c"), (12, 8, "#105937"), (13, 8, "#105937"),
        (7, 9, "#3ce087"), (8, 9, "#8cffc2"), (9, 9, "#d9fff0"), (10, 9, "#3ce087"), (11, 9, "#167a4c"), (12, 9, "#105937"),
        (7, 10, "#167a4c"), (8, 10, "#3ce087"), (9, 10, "#8cffc2"), (10, 10, "#3ce087"), (11, 10, "#167a4c"),
        (8, 11, "#167a4c"), (9, 11, "#3ce087"), (10, 11, "#167a4c"),
        (9, 12, "#105937"), (10, 12, "#105937"),
        (3, 8, "#ff9ec4"), (4, 8, "#ffe680"), (3, 9, "#e36d9b"),
        (16, 8, "#ff9ec4"), (15, 8, "#ffe680"), (16, 9, "#e36d9b"),
        (6, 13, "#ff9ec4"), (7, 13, "#ffe680"),
        (8, 16, "#3ce087"), (9, 17, "#9cffcc"), (11, 18, "#3ce087"),
        (11, 21, "#9cffcc"), (9, 22, "#3ce087"), (8, 23, "#9cffcc"),
        (8, 26, "#3ce087"), (10, 27, "#9cffcc"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_everbloom():
    im = Image.new("RGBA", (22, 37), (0, 0, 0, 0))
    dk, md, hi, rim = "#593d20", "#9c6f36", "#e6bc60", "#fff5c2"
    draw_shaft(im, [(10, y) for y in range(15, 33)], dk, md, hi, 2)
    for x, y, c in [
        (8, 31, "#9ef2c8"), (9, 32, "#f7f4dc"), (11, 32, "#9ef2c8"), (12, 31, "#62d49d"),
        (9, 33, "#62d49d"), (10, 34, "#f7f4dc"), (11, 33, "#62d49d"),
        (8, 26, "#f7f4dc"), (9, 25, "#9ef2c8"), (12, 24, "#f7f4dc"),
        (12, 20, "#9ef2c8"), (9, 19, "#f7f4dc"), (8, 18, "#9ef2c8"),
        (9, 14, hi), (10, 14, rim), (11, 14, md), (12, 14, dk),
        (8, 13, hi), (9, 13, md), (12, 13, md), (13, 13, dk),
        (7, 12, rim), (6, 11, hi), (5, 10, rim), (4, 9, hi), (3, 8, md), (4, 7, rim), (5, 6, hi),
        (14, 12, md), (15, 11, hi), (16, 10, md), (17, 9, dk), (18, 8, md), (17, 7, hi), (16, 6, md),
        (7, 10, hi), (6, 9, md), (6, 8, rim), (7, 7, hi),
        (14, 10, md), (15, 9, dk), (15, 8, hi), (14, 7, md),
        (10, 3, "#ffffff"), (11, 3, "#8cffc8"),
        (9, 4, "#c9ffe8"), (10, 4, "#ffffff"), (11, 4, "#54f09d"), (12, 4, "#1b965f"),
        (8, 5, "#54f09d"), (9, 5, "#ffffff"), (10, 5, "#c9ffe8"), (11, 5, "#54f09d"), (12, 5, "#1b965f"), (13, 5, "#126b44"),
        (8, 6, "#1b965f"), (9, 6, "#8cffc8"), (10, 6, "#ffffff"), (11, 6, "#54f09d"), (12, 6, "#1b965f"), (13, 6, "#126b44"),
        (9, 7, "#1b965f"), (10, 7, "#54f09d"), (11, 7, "#1b965f"), (12, 7, "#126b44"),
        (10, 8, "#1b965f"), (11, 8, "#126b44"), (10, 9, "#8cffc8"),
        (4, 6, "#ffe066"), (5, 5, "#fff8c4"), (3, 7, "#ff9ec8"), (4, 8, "#ffe066"),
        (17, 6, "#ffe066"), (16, 5, "#fff8c4"), (18, 7, "#ff9ec8"), (17, 8, "#ffe066"),
        (6, 12, "#ffe066"), (7, 13, "#ff9ec8"), (15, 12, "#ffe066"), (14, 13, "#ff9ec8"),
        (7, 3, "#fff8c4"), (14, 3, "#fff8c4"), (10, 1, "#ff9ec8"), (11, 1, "#ffe066"),
        (5, 11, "#54f09d"), (16, 11, "#54f09d"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


# ============================================================================
# NECROMANCER — GRIMOIRES (8, each returns (closed, open))
# ============================================================================
def paint_book_pair(cover_dk, cover_md, cover_hi, trim, page, ornament_fn, open_fn=None):
    # Closed: ~13x15 after outline
    cl = Image.new("RGBA", (15, 17), (0, 0, 0, 0))
    # Spine on left, cover on right, pages at bottom/right edge
    rect(cl, 2, 2, 11, 13, cover_md)
    rect(cl, 2, 2, 3, 13, cover_dk)
    rect(cl, 4, 2, 11, 3, cover_hi)
    rect(cl, 4, 13, 11, 14, page)
    rect(cl, 11, 4, 12, 13, page)
    # Corner clasps
    for cx, cy in ((3, 2), (10, 2), (3, 12), (10, 12)):
        px_put(cl, cx, cy, trim)
    ornament_fn(cl)

    # Open: ~22x15 after outline (spread pages with spine in center)
    op = Image.new("RGBA", (22, 15), (0, 0, 0, 0))
    rect(op, 1, 3, 19, 12, cover_dk)
    rect(op, 2, 2, 9, 11, page)
    rect(op, 11, 2, 18, 11, page)
    rect(op, 10, 3, 10, 12, cover_md)
    # Subtle rune lines on pages
    for y in (4, 6, 8, 10):
        for x in range(3, 9):
            if (x + y) % 2 == 0:
                px_put(op, x, y, cover_md)
        for x in range(12, 18):
            if (x + y) % 2 == 1:
                px_put(op, x, y, cover_md)
    for cx, cy in ((1, 3), (19, 3), (1, 12), (19, 12)):
        px_put(op, cx, cy, trim)
    if open_fn:
        open_fn(op)
    return add_outline(cl), add_outline(op)


def paint_forgotten_tome():
    def orn(im):
        # Worn leather strap & buckle
        rect(im, 4, 7, 11, 8, "#472c1c")
        px_put(im, 8, 7, "#c9a050"); px_put(im, 8, 8, "#8c682a")
        px_put(im, 6, 4, "#5c3b28"); px_put(im, 9, 10, "#5c3b28")
    return paint_book_pair("#4a2f20", "#734b34", "#9c6d4e", "#a88446", "#d9caa6", orn)


def paint_bonebound_codex():
    def orn(im):
        # Bone rib clasps & central bone cross
        for x in (3, 4, 10, 11):
            px_put(im, x, 5, "#e6dfd0"); px_put(im, x, 10, "#d4cbb8")
        for x, y in ((7, 5), (7, 6), (7, 7), (7, 8), (7, 9), (6, 7), (8, 7)):
            px_put(im, x, y, "#ebe4d5")
    return paint_book_pair("#3c3e4a", "#5d6070", "#828699", "#e6dfd0", "#cfc6b4", orn)


def paint_whispering_grimoire():
    def orn(im):
        # Faded purple runes
        for x, y, c in [(6, 5, "#9c6be0"), (7, 6, "#c79cff"), (8, 5, "#9c6be0"),
                        (7, 7, "#c79cff"), (6, 9, "#7d4bc2"), (8, 9, "#9c6be0"), (7, 10, "#c79cff")]:
            px_put(im, x, y, c)
    def op_fn(im):
        for x, y in ((5, 5), (6, 7), (14, 5), (15, 7)):
            px_put(im, x, y, "#b882ff")
    return paint_book_pair("#211b2e", "#362b4a", "#524270", "#826b9e", "#c9bed9", orn, op_fn)


def paint_soulkeepers_codex():
    def orn(im):
        # Glowing soul crystal in center
        for x, y, c in [(7, 5, "#e8d4ff"), (6, 6, "#c47dff"), (7, 6, "#ffffff"), (8, 6, "#8c3de0"),
                        (6, 7, "#8c3de0"), (7, 7, "#d9a6ff"), (8, 7, "#5e21a8"),
                        (7, 8, "#5e21a8"), (7, 9, "#8c3de0")]:
            px_put(im, x, y, c)
    def op_fn(im):
        for x, y, c in [(10, 4, "#ffffff"), (9, 5, "#c47dff"), (11, 5, "#c47dff"), (10, 6, "#8c3de0")]:
            px_put(im, x, y, c)
    return paint_book_pair("#341b54", "#592d8f", "#8348c7", "#d9c2ff", "#ddd2eb", orn, op_fn)


def paint_testament_of_bones():
    def orn(im):
        # Heavy iron clasps & mini skull crest
        rect(im, 10, 4, 12, 5, "#8790a3"); rect(im, 10, 10, 12, 11, "#8790a3")
        for x, y, c in [(6, 5, "#f0eadc"), (7, 5, "#ffffff"), (8, 5, "#e0d8c8"),
                        (5, 6, "#e0d8c8"), (6, 6, "#2a1e38"), (7, 6, "#f0eadc"), (8, 6, "#2a1e38"), (9, 6, "#cfc5b4"),
                        (6, 7, "#e0d8c8"), (7, 7, "#cfc5b4"), (8, 7, "#e0d8c8"),
                        (6, 8, "#cfc5b4"), (8, 8, "#cfc5b4")]:
            px_put(im, x, y, c)
    return paint_book_pair("#2b2833", "#474354", "#6b667d", "#9ca4b8", "#dbd3c1", orn)


def paint_phantom_scripture():
    def orn(im):
        # Faint spectral flames rising from top edge
        for x, y, c in [(5, 1, "#a66bff"), (7, 0, "#e2c2ff"), (7, 1, "#b87aff"), (9, 1, "#8c42e8"),
                        (6, 6, "#d9b0ff"), (7, 5, "#ffffff"), (8, 6, "#b87aff"), (7, 8, "#8c42e8")]:
            px_put(im, x, y, c)
    def op_fn(im):
        for x, y, c in [(6, 1, "#c78cff"), (10, 0, "#f2dbff"), (10, 1, "#b87aff"), (14, 1, "#c78cff")]:
            px_put(im, x, y, c)
    return paint_book_pair("#2b184a", "#4e2885", "#7a44c4", "#b596e8", "#d6c8eb", orn, op_fn)


def paint_codex_of_the_fallen():
    # Legendary: Floating skull-covered book, silver chains and purple flames
    def orn(im):
        # Silver chains wrapping across cover
        for x, y in ((3, 4), (4, 5), (5, 6), (9, 9), (10, 10), (11, 11), (3, 11), (4, 10), (10, 4), (11, 3)):
            px_put(im, x, y, "#d4dce8")
        # Skull center with purple eye flames
        for x, y, c in [(6, 5, "#f5f2eb"), (7, 5, "#ffffff"), (8, 5, "#ded9cc"),
                        (6, 6, "#d45eff"), (7, 6, "#f5f2eb"), (8, 6, "#d45eff"),
                        (6, 7, "#ded9cc"), (7, 7, "#c4bdb0"), (8, 7, "#ded9cc"),
                        (6, 8, "#c4bdb0"), (8, 8, "#c4bdb0"),
                        # Purple flames
                        (4, 1, "#b542ff"), (7, 0, "#f0b8ff"), (7, 1, "#d45eff"), (10, 1, "#9c2be8")]:
            px_put(im, x, y, c)
    def op_fn(im):
        for x, y, c in [(4, 1, "#d45eff"), (10, 0, "#ffffff"), (10, 1, "#d45eff"), (16, 1, "#b542ff"),
                        (2, 13, "#d4dce8"), (18, 13, "#d4dce8")]:
            px_put(im, x, y, c)
    return paint_book_pair("#1c152b", "#352652", "#5a3e8a", "#dce3f0", "#cfc2e0", orn, op_fn)


def paint_necronomicon():
    # Mythic: Black living grimoire with glowing purple eye, skeletal trim and chains
    def orn(im):
        # Skeletal bone trim along spine & borders
        for y in range(3, 13, 2):
            px_put(im, 2, y, "#e8e2d5"); px_put(im, 11, y, "#c4ccd9")
        # Glowing abyssal purple eye in center
        for x, y, c in [
            (6, 5, "#b338ff"), (7, 5, "#e08aff"), (8, 5, "#b338ff"),
            (5, 6, "#881cd9"), (6, 6, "#f2b8ff"), (7, 6, "#ffffff"), (8, 6, "#f2b8ff"), (9, 6, "#881cd9"),
            (5, 7, "#881cd9"), (6, 7, "#e08aff"), (7, 7, "#240a36"), (8, 7, "#e08aff"), (9, 7, "#881cd9"),
            (6, 8, "#b338ff"), (7, 8, "#e08aff"), (8, 8, "#b338ff"),
            # Spectral magenta flames & chains
            (3, 0, "#d94aff"), (7, 0, "#ffd4ff"), (11, 0, "#d94aff"),
            (2, 14, "#dce3f0"), (12, 14, "#dce3f0"),
        ]:
            px_put(im, x, y, c)
    def op_fn(im):
        # Floating glowing eye above open pages + spectral chains
        for x, y, c in [
            (9, 1, "#e08aff"), (10, 1, "#ffffff"), (11, 1, "#e08aff"),
            (8, 2, "#b338ff"), (10, 2, "#240a36"), (12, 2, "#b338ff"),
            (9, 3, "#e08aff"), (10, 3, "#b338ff"), (11, 3, "#e08aff"),
            (2, 1, "#d94aff"), (18, 1, "#d94aff"), (1, 13, "#dce3f0"), (19, 13, "#dce3f0"),
        ]:
            px_put(im, x, y, c)
    return paint_book_pair("#14101c", "#241b33", "#3f2c59", "#e0d8c8", "#c2b0d9", orn, op_fn)


# ============================================================================
# CRYOMANCER — FROST STAVES (8)
# ============================================================================
def paint_frostwood_staff():
    im = Image.new("RGBA", (18, 36), (0, 0, 0, 0))
    dk, md, hi = "#3f4659", "#69738c", "#98a4bf"
    draw_shaft(im, [(8, y) for y in range(13, 33)], dk, md, hi, 2)
    # Frost-rimmed collar & small natural ice crystal
    for x, y, c in [
        (7, 13, "#5a7d9e"), (8, 13, "#a8d8ff"), (9, 13, "#5a7d9e"), (10, 13, "#36506b"),
        (7, 12, "#7ab8e8"), (10, 12, "#456b8f"),
        (8, 5, "#ffffff"), (9, 6, "#8ce0ff"), (8, 6, "#d9f7ff"), (7, 7, "#8ce0ff"),
        (8, 7, "#ffffff"), (9, 7, "#47b5f0"), (10, 8, "#2a75b8"),
        (7, 8, "#47b5f0"), (8, 8, "#d9f7ff"), (9, 8, "#47b5f0"),
        (7, 9, "#2a75b8"), (8, 9, "#8ce0ff"), (9, 9, "#2a75b8"),
        (8, 10, "#47b5f0"), (9, 10, "#2a75b8"), (8, 11, "#2a75b8"), (9, 11, "#1e5082"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_winter_rod():
    im = Image.new("RGBA", (18, 36), (0, 0, 0, 0))
    dk, md, hi = "#56667d", "#8ea1bd", "#d4e3f5"
    draw_shaft(im, [(8, y) for y in range(11, 32)], dk, md, hi, 2)
    for x, y, c in [
        (8, 32, "#d4e3f5"), (9, 32, "#56667d"),
        (7, 11, "#8ea1bd"), (8, 11, "#ffffff"), (9, 11, "#8ea1bd"), (10, 11, "#56667d"),
        (6, 9, "#d4e3f5"), (7, 10, "#8ea1bd"), (11, 9, "#8ea1bd"), (10, 10, "#56667d"),
        (8, 6, "#ffffff"), (9, 6, "#8ce0ff"),
        (7, 7, "#b8f0ff"), (8, 7, "#ffffff"), (9, 7, "#47b5f0"), (10, 7, "#2a75b8"),
        (7, 8, "#47b5f0"), (8, 8, "#b8f0ff"), (9, 8, "#2a75b8"),
        (8, 9, "#47b5f0"), (9, 9, "#2a75b8"), (8, 10, "#2a75b8"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_icicle_scepter():
    im = Image.new("RGBA", (18, 36), (0, 0, 0, 0))
    dk, md, hi = "#3d506b", "#6e88ad", "#b4cde8"
    draw_shaft(im, [(8, y) for y in range(14, 31)], dk, md, hi, 2)
    # Sharpened icicle spear-tip
    for x, y, c in [
        (7, 14, "#b4cde8"), (10, 14, "#3d506b"),
        (6, 13, "#6e88ad"), (7, 13, "#d9f7ff"), (8, 13, "#ffffff"), (9, 13, "#8ce0ff"), (10, 13, "#3d506b"), (11, 13, "#2a3b52"),
        (7, 12, "#8ce0ff"), (8, 12, "#ffffff"), (9, 12, "#47b5f0"), (10, 12, "#2466a3"),
        (7, 11, "#b8f0ff"), (8, 11, "#ffffff"), (9, 11, "#47b5f0"), (10, 11, "#2466a3"),
        (7, 10, "#8ce0ff"), (8, 10, "#d9f7ff"), (9, 10, "#47b5f0"),
        (8, 9, "#ffffff"), (9, 9, "#47b5f0"), (8, 8, "#ffffff"), (9, 8, "#8ce0ff"),
        (8, 7, "#d9f7ff"), (8, 6, "#ffffff"), (8, 5, "#b8f0ff"),
        (6, 11, "#8ce0ff"), (11, 11, "#2466a3"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_glacial_scepter():
    im = Image.new("RGBA", (18, 36), (0, 0, 0, 0))
    dk, md, hi = "#4d5e78", "#89a0c2", "#dbe8f7"
    draw_shaft(im, [(8, y) for y in range(14, 33)], dk, md, hi, 2)
    # Faceted glacier crystal in silver prongs
    for x, y, c in [
        (6, 13, hi), (7, 13, md), (8, 13, hi), (9, 13, md), (10, 13, dk), (11, 13, dk),
        (5, 11, hi), (5, 12, md), (12, 11, md), (12, 12, dk),
        (8, 3, "#ffffff"), (9, 4, "#8ce0ff"), (8, 4, "#ffffff"), (7, 5, "#b8f0ff"),
        (8, 5, "#ffffff"), (9, 5, "#47b5f0"), (10, 5, "#2368a8"),
        (6, 6, "#8ce0ff"), (7, 6, "#ffffff"), (8, 6, "#d9f7ff"), (9, 6, "#47b5f0"), (10, 6, "#2368a8"), (11, 6, "#174678"),
        (6, 7, "#47b5f0"), (7, 7, "#b8f0ff"), (8, 7, "#ffffff"), (9, 7, "#47b5f0"), (10, 7, "#2368a8"), (11, 7, "#174678"),
        (6, 8, "#2368a8"), (7, 8, "#8ce0ff"), (8, 8, "#b8f0ff"), (9, 8, "#2368a8"), (10, 8, "#174678"),
        (7, 9, "#2368a8"), (8, 9, "#47b5f0"), (9, 9, "#2368a8"), (10, 9, "#174678"),
        (7, 10, "#174678"), (8, 10, "#47b5f0"), (9, 10, "#174678"),
        (8, 11, "#2368a8"), (9, 11, "#174678"), (8, 12, "#174678"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_winters_fang():
    im = Image.new("RGBA", (20, 36), (0, 0, 0, 0))
    dk, md, hi = "#45556e", "#8098bd", "#d9e9fa"
    draw_shaft(im, [(9, y) for y in range(15, 33)], dk, md, hi, 2)
    # Silver crescent frame cradling a sharp frost fang
    for x, y, c in [
        (7, 14, hi), (8, 14, md), (9, 14, hi), (10, 14, md), (11, 14, dk),
        (5, 12, hi), (6, 13, hi), (4, 10, hi), (4, 11, md), (4, 9, hi), (4, 8, md), (5, 7, hi), (6, 6, hi), (7, 5, md),
        (13, 13, dk), (14, 12, dk), (15, 10, dk), (15, 11, md), (15, 9, dk), (14, 7, md), (13, 6, dk),
        # Pointed frost fang in center
        (9, 3, "#ffffff"), (9, 4, "#ffffff"), (10, 4, "#8ce0ff"),
        (8, 5, "#d9f7ff"), (9, 5, "#ffffff"), (10, 5, "#47b5f0"),
        (8, 6, "#8ce0ff"), (9, 6, "#ffffff"), (10, 6, "#47b5f0"), (11, 6, "#2368a8"),
        (8, 7, "#47b5f0"), (9, 7, "#d9f7ff"), (10, 7, "#47b5f0"), (11, 7, "#2368a8"),
        (8, 8, "#2368a8"), (9, 8, "#8ce0ff"), (10, 8, "#2368a8"), (11, 8, "#174678"),
        (9, 9, "#47b5f0"), (10, 9, "#174678"), (9, 10, "#2368a8"), (10, 10, "#174678"), (9, 11, "#174678"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_snowveil():
    im = Image.new("RGBA", (20, 36), (0, 0, 0, 0))
    dk, md, hi = "#546b8a", "#95b2d6", "#e6f4ff"
    draw_shaft(im, [(9, y) for y in range(15, 33)], dk, md, hi, 2)
    # Slender fork + floating snowflake crystal above
    for x, y, c in [
        (8, 14, hi), (9, 14, md), (10, 14, dk),
        (7, 13, hi), (6, 12, hi), (11, 13, dk), (12, 12, dk),
        # 6-point floating snowflake crystal
        (9, 3, "#ffffff"), (9, 4, "#b8f0ff"), (9, 5, "#ffffff"), (9, 6, "#8ce0ff"), (9, 7, "#ffffff"),
        (9, 8, "#b8f0ff"), (9, 9, "#ffffff"), (9, 10, "#47b5f0"), (9, 11, "#8ce0ff"),
        (5, 7, "#ffffff"), (6, 7, "#b8f0ff"), (7, 7, "#8ce0ff"), (8, 7, "#d9f7ff"),
        (10, 7, "#d9f7ff"), (11, 7, "#8ce0ff"), (12, 7, "#b8f0ff"), (13, 7, "#ffffff"),
        (6, 4, "#b8f0ff"), (7, 5, "#8ce0ff"), (8, 6, "#ffffff"),
        (12, 4, "#b8f0ff"), (11, 5, "#8ce0ff"), (10, 6, "#ffffff"),
        (6, 10, "#8ce0ff"), (7, 9, "#47b5f0"), (8, 8, "#b8f0ff"),
        (12, 10, "#8ce0ff"), (11, 9, "#47b5f0"), (10, 8, "#b8f0ff"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_shard_of_permafrost():
    # Legendary: Pointed blue crystal, silver frame and floating ice shards
    im = Image.new("RGBA", (20, 36), (0, 0, 0, 0))
    dk, md, hi = "#3d4e6b", "#839fc7", "#e8f4ff"
    draw_shaft(im, [(9, y) for y in range(15, 33)], dk, md, hi, 2)
    for x, y, c in [
        (8, 32, hi), (9, 33, md), (10, 32, dk),
        # Silver diamond frame
        (7, 14, hi), (8, 14, md), (9, 14, hi), (10, 14, md), (11, 14, dk),
        (6, 13, hi), (5, 12, hi), (5, 11, md), (6, 10, hi),
        (12, 13, dk), (13, 12, md), (13, 11, dk), (12, 10, md),
        # Tall pointed sapphire-cyan permafrost crystal
        (9, 2, "#ffffff"), (9, 3, "#d9f7ff"), (10, 3, "#6be0ff"),
        (8, 4, "#b8f0ff"), (9, 4, "#ffffff"), (10, 4, "#3ba8f0"),
        (8, 5, "#6be0ff"), (9, 5, "#ffffff"), (10, 5, "#3ba8f0"), (11, 5, "#1d5fa8"),
        (7, 6, "#6be0ff"), (8, 6, "#d9f7ff"), (9, 6, "#ffffff"), (10, 6, "#3ba8f0"), (11, 6, "#1d5fa8"),
        (7, 7, "#3ba8f0"), (8, 7, "#b8f0ff"), (9, 7, "#6be0ff"), (10, 7, "#1d5fa8"), (11, 7, "#123c73"),
        (7, 8, "#1d5fa8"), (8, 8, "#6be0ff"), (9, 8, "#3ba8f0"), (10, 8, "#1d5fa8"), (11, 8, "#123c73"),
        (8, 9, "#1d5fa8"), (9, 9, "#3ba8f0"), (10, 9, "#123c73"),
        (8, 10, "#123c73"), (9, 10, "#1d5fa8"), (10, 10, "#123c73"),
        (9, 11, "#123c73"), (9, 12, "#3ba8f0"),
        # Floating ice shards on left & right
        (3, 6, "#ffffff"), (4, 7, "#6be0ff"), (3, 8, "#1d5fa8"),
        (16, 6, "#b8f0ff"), (15, 7, "#3ba8f0"), (16, 8, "#1d5fa8"),
        (4, 13, "#6be0ff"), (15, 13, "#6be0ff"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


def paint_borealis():
    # Mythic: Ornate silver-black frame, luminous floating crystal and aurora particles
    im = Image.new("RGBA", (22, 37), (0, 0, 0, 0))
    dk, md, hi, rim = "#1e2233", "#4c5a7a", "#a3bddb", "#f0f7ff"
    draw_shaft(im, [(10, y) for y in range(15, 34)], dk, md, hi, 2)
    for x, y, c in [
        (9, 33, hi), (10, 34, "#75f0ff"), (11, 33, md),
        # Ornate silver-black winged frame
        (8, 14, hi), (9, 14, rim), (10, 14, md), (11, 14, dk), (12, 14, dk),
        (7, 13, hi), (6, 12, rim), (5, 11, md), (4, 9, rim), (4, 10, hi), (4, 8, md), (5, 7, hi), (6, 6, rim),
        (13, 13, dk), (14, 12, md), (15, 11, dk), (16, 9, md), (16, 10, dk), (16, 8, dk), (15, 7, md), (14, 6, hi),
        (6, 5, "#c47dff"), (14, 5, "#75f0ff"),
        # Luminous floating glacial crystal
        (10, 3, "#ffffff"), (11, 3, "#8ceeff"),
        (9, 4, "#d9fbff"), (10, 4, "#ffffff"), (11, 4, "#54d9ff"), (12, 4, "#2478cc"),
        (8, 5, "#54d9ff"), (9, 5, "#ffffff"), (10, 5, "#d9fbff"), (11, 5, "#54d9ff"), (12, 5, "#2478cc"),
        (8, 6, "#2478cc"), (9, 6, "#8ceeff"), (10, 6, "#ffffff"), (11, 6, "#54d9ff"), (12, 6, "#164d8f"),
        (9, 7, "#2478cc"), (10, 7, "#54d9ff"), (11, 7, "#164d8f"),
        (10, 8, "#2478cc"), (10, 9, "#8ceeff"),
        # Aurora violet + cyan particles
        (3, 5, "#d48cff"), (3, 6, "#75f0ff"), (17, 5, "#75f0ff"), (17, 6, "#d48cff"),
        (8, 1, "#d48cff"), (10, 1, "#ffffff"), (12, 1, "#75f0ff"),
        (5, 13, "#75f0ff"), (15, 13, "#d48cff"),
        (9, 18, "#75f0ff"), (11, 22, "#d48cff"), (9, 26, "#75f0ff"),
    ]:
        px_put(im, x, y, c)
    return add_outline(im)


# ============================================================================
# WEAPON CATALOG
# ============================================================================
WEAPON_SPECS = [
    # Druid (8)
    ("druid", "willow-staff", "Willow Staff", paint_willow_staff, None),
    ("druid", "vinewood-branch", "Vinewood Branch", paint_vinewood_branch, None),
    ("druid", "herbalists-rod", "Herbalist's Rod", paint_herbalists_rod, None),
    ("druid", "verdant-blossom", "Verdant Blossom", paint_verdant_blossom, None),
    ("druid", "ancient-oak", "Ancient Oak", paint_ancient_oak, None),
    ("druid", "sylvan-whisper", "Sylvan Whisper", paint_sylvan_whisper, None),
    ("druid", "heart-of-yggdrasil", "Heart of Yggdrasil", paint_heart_of_yggdrasil, {
        "bloom": ("eternal-blossom.png", "eternal-blossom.json"),
    }),
    ("druid", "everbloom-root-of-creation", "Everbloom, Root of Creation", paint_everbloom, {
        "garden-of-eden": ("sanctuary-of-yggdrasil.png", "sanctuary-of-yggdrasil.json"),
        "sanctuary-seed-orbit": ("sanctuary-seed-orbit.png", "sanctuary-seed-orbit.json"),
    }),
    # Necromancer (8)
    ("necromancer", "forgotten-tome", "Forgotten Tome", paint_forgotten_tome, None),
    ("necromancer", "bonebound-codex", "Bonebound Codex", paint_bonebound_codex, None),
    ("necromancer", "whispering-grimoire", "Whispering Grimoire", paint_whispering_grimoire, None),
    ("necromancer", "soulkeepers-codex", "Soulkeeper's Codex", paint_soulkeepers_codex, None),
    ("necromancer", "testament-of-bones", "Testament of Bones", paint_testament_of_bones, None),
    ("necromancer", "phantom-scripture", "Phantom Scripture", paint_phantom_scripture, None),
    ("necromancer", "codex-of-the-fallen", "Codex of the Fallen", paint_codex_of_the_fallen, {
        "raise-skeleton": ("raise-deathguard.png", "raise-deathguard.json"),
    }),
    ("necromancer", "necronomicon-covenant-of-the-abyss", "Necronomicon, Covenant of the Abyss", paint_necronomicon, {
        "army-of-the-dead": ("legion-of-the-abyss.png", "legion-of-the-abyss.json"),
        "abyssal-cleave": ("abyssal-cleave.png", "abyssal-cleave.json"),
    }),
    # Cryomancer (8)
    ("cryomancer", "frostwood-staff", "Frostwood Staff", paint_frostwood_staff, None),
    ("cryomancer", "winter-rod", "Winter Rod", paint_winter_rod, None),
    ("cryomancer", "icicle-scepter", "Icicle Scepter", paint_icicle_scepter, None),
    ("cryomancer", "glacial-scepter", "Glacial Scepter", paint_glacial_scepter, None),
    ("cryomancer", "winters-fang", "Winter's Fang", paint_winters_fang, None),
    ("cryomancer", "snowveil", "Snowveil", paint_snowveil, None),
    ("cryomancer", "shard-of-permafrost", "Shard of Permafrost", paint_shard_of_permafrost, {
        "glacial-burst": ("glacial-rupture.png", "glacial-rupture.json"),
        "frost-aftershock": ("frost-aftershock.png", "frost-aftershock.json"),
    }),
    ("cryomancer", "borealis-heart-of-eternal-winter", "Borealis, Heart of Eternal Winter", paint_borealis, {
        "absolute-zero": ("eternal-winter.png", "eternal-winter.json"),
        "glacial-collapse": ("glacial-collapse.png", "glacial-collapse.json"),
    }),
]


def make_item_icon(sprite, is_book=False):
    scale = 3
    big = sprite.resize((sprite.width * scale, sprite.height * scale), Image.Resampling.NEAREST)
    angle = -14 if is_book else -38
    rotated = big.rotate(angle, resample=Image.Resampling.NEAREST, expand=True)
    rotated = rotated.crop(rotated.getbbox())
    target = 26 if is_book else 28
    ratio = target / max(rotated.size)
    small = rotated.resize(
        (max(1, round(rotated.width * ratio)), max(1, round(rotated.height * ratio))),
        Image.Resampling.BOX,
    )
    small.putalpha(small.getchannel("A").point(lambda a: 255 if a >= 108 else 0))
    small = small.crop(small.getbbox())
    edged = Image.new("RGBA", (small.width + 2, small.height + 2), (0, 0, 0, 0))
    edged.alpha_composite(small, (1, 1))
    outline = Image.new("RGBA", edged.size, ICON_OUTLINE)
    outline.putalpha(edged.getchannel("A").filter(ImageFilter.MaxFilter(3)))
    outline.alpha_composite(edged)
    icon = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    icon.alpha_composite(outline, ((32 - outline.width) // 2, (32 - outline.height) // 2))
    return icon


def main():
    ITEMS.mkdir(parents=True, exist_ok=True)
    class_poses = {cid: read_keys(CHARACTERS / cid) for cid in ("druid", "necromancer", "cryomancer")}
    class_choices = {}
    for cid in ("druid", "necromancer", "cryomancer"):
        choices = {name: name for name in ("idle", "walk", "attack", "cast", "death")}
        choices.update({skill: family for skill, (family, _) in CLASSES[cid]["skills"].items() if family})
        class_choices[cid] = choices

    for cid, wid, wname, painter, fx_map in WEAPON_SPECS:
        folder = CHARACTERS / cid / "weapons" / wid
        folder.mkdir(parents=True, exist_ok=True)
        art = painter()
        is_book = cid == "necromancer"
        if is_book:
            closed, opened = art
            closed.save(folder / f"{wid}.png")
            opened.save(folder / f"{wid}-open.png")
            icon = make_item_icon(closed, is_book=True)
        else:
            closed = art
            opened = None
            closed.save(folder / f"{wid}.png")
            icon = make_item_icon(closed, is_book=False)

        icon.save(ITEMS / f"{wid}.png")

        overlays = {}
        poses = class_poses[cid]
        for action, family in sorted(class_choices[cid].items()):
            motion = MOTION[family]
            sheet = Image.new("RGBA", (SIZE * len(motion), SIZE * 4))
            for row, facing in enumerate(DIRS):
                for i, beat in enumerate(motion):
                    body, palm = position(poses[facing][beat.pose], HEIGHT.get(beat.pose, 36), facing, beat)
                    if is_book:
                        layer, _, _, _ = book_overlay(closed, opened, facing, beat, family)
                    else:
                        layer, _, _, _ = staff_overlay(closed, body, palm, facing, beat)
                    sheet.paste(layer, (i * SIZE, row * SIZE))
            filename = f"{action}-4dir.png"
            sheet.save(folder / filename)
            overlays[action] = filename

        manifest = {
            "id": wid,
            "class": cid,
            "name": wname,
            "frameSize": {"width": SIZE, "height": SIZE},
            "overlays": overlays,
        }
        if fx_map:
            manifest["effects"] = {
                k: {"file": png, "metadata": meta}
                for k, (png, meta) in fx_map.items()
            }
        (folder / "weapon.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print(f"Built {cid}/{wid}: icon + {len(overlays)} overlay sheets")


if __name__ == "__main__":
    main()
