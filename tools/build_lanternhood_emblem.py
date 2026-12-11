"""Build the stacked "Lanternhood" emblem logo as native pixel art.

A hanging iron-and-copper lantern glows inside a slate crypt archway, with the
LANTERNHOOD wordmark in amber below and the Warden's teal cape as a ribbon.

Writes assets/ui/logo/lanternhood-emblem.png (native) and
lanternhood-emblem@4x.png (nearest-neighbour upscale).

    python -B tools/build_lanternhood_emblem.py
"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "ui" / "logo"

W, H = 192, 132
CX = W // 2

# Palette: crypt slate, iron, copper, amber glow, teal cape, umber outline.
OUTLINE = (36, 28, 26, 255)
SHADOW = (18, 14, 16, 255)
SLATE = [(44, 52, 68), (60, 70, 90), (82, 94, 116), (110, 124, 148)]
IRON = [(40, 44, 54), (66, 72, 86), (104, 112, 128), (150, 158, 172)]
COPPER = [(92, 46, 24), (146, 76, 36), (196, 112, 52), (232, 160, 88)]
GLOW = [(120, 60, 20), (196, 104, 32), (242, 160, 56), (255, 214, 120), (255, 246, 210)]
TEAL = [(16, 52, 58), (28, 86, 92), (46, 124, 126), (92, 170, 164)]
TEXT = [(255, 240, 190), (255, 222, 140), (246, 184, 78), (222, 140, 52), (176, 96, 36)]

BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]

GLYPHS = {
    "L": ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
    "A": [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    "N": ["#...#", "##..#", "#.#.#", "#.#.#", "#..##", "#...#", "#...#"],
    "T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
    "E": ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
    "R": ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
    "H": ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    "O": [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    "D": ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
}


class Canvas:
    def __init__(self, w: int, h: int):
        self.w, self.h = w, h
        self.px: dict[tuple[int, int], tuple[int, int, int, int]] = {}

    def set(self, x: int, y: int, c) -> None:
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[(x, y)] = c if len(c) == 4 else (*c, 255)

    def rect(self, x0, y0, x1, y1, c) -> None:
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, c)

    def outline(self, mask: set, color=OUTLINE) -> None:
        """Draw a 1px outline around a mask of filled cells (8-neighbour)."""
        for (x, y) in list(mask):
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    p = (x + dx, y + dy)
                    if p not in mask:
                        self.set(*p, color)

    def image(self) -> Image.Image:
        im = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        for (x, y), c in self.px.items():
            im.putpixel((x, y), c)
        return im


def arch(cv: Canvas) -> None:
    """Crypt archway: stone blocks around a dark opening with an amber halo."""
    top, bottom, half = 6, 92, 40
    inner = half - 9

    def inside(x, y, r):
        # Rounded arch: semicircle of radius r on top of a straight jamb.
        spring = top + half
        if y >= spring:
            return abs(x - CX) <= r
        return (x - CX) ** 2 + (y - spring) ** 2 <= r * r

    stone, hole = set(), set()
    for y in range(top, bottom + 1):
        for x in range(CX - half, CX + half + 1):
            if inside(x, y, half):
                (hole if inside(x, y, inner) else stone).add((x, y))

    cv.outline(stone | hole)
    # Opening: dark crypt with a dithered radial glow from the lantern.
    gx, gy = CX, 52
    for (x, y) in hole:
        d = math.hypot((x - gx) * 0.9, y - gy) / 36
        t = BAYER[y % 4][x % 4] / 16
        if d + t * 0.22 < 0.42:
            c = GLOW[1]
        elif d + t * 0.22 < 0.62:
            c = (88, 52, 30)
        elif d + t * 0.22 < 0.82:
            c = (40, 34, 40)
        else:
            c = (22, 22, 32)
        cv.set(x, y, c)
    # Stone blocks: shade by angle (top-left lit) with mortar seams.
    spring = top + half
    for (x, y) in stone:
        if y < spring:
            ang = math.atan2(y - spring, x - CX)
            seam = int((ang + math.pi) / (math.pi / 9)) != int((math.atan2(y - spring, x - CX + 0.9) + math.pi) / (math.pi / 9))
            r = math.hypot(x - CX, y - spring)
            ring = abs(r - (inner + half) / 2) < 0.5
            shade = 3 if ang < -2.2 else 2 if ang < -1.2 else 1
        else:
            seam = (y - spring) % 9 == 0 or (abs(x - CX) == (inner + half) // 2 and ((y - spring) // 9) % 2)
            ring = False
            shade = 2 if x < CX else 1
        if seam or ring:
            cv.set(x, y, SLATE[0])
        else:
            edge = (x - 1, y - 1) not in stone and (x, y) not in hole
            cv.set(x, y, SLATE[min(3, shade + (1 if edge else 0))])
    # Keystone with a copper lantern stamp, like the Grave Mark.
    ks = set()
    for y in range(top - 3, top + 9):
        w = 5 if y < top + 6 else 4
        for x in range(CX - w, CX + w + 1):
            ks.add((x, y))
    cv.outline(ks)
    for (x, y) in ks:
        cv.set(x, y, SLATE[3] if y < top + 1 else SLATE[2] if x < CX else SLATE[1])
    for (x, y) in [(CX, top - 1), (CX - 1, top), (CX + 1, top), (CX - 1, top + 1), (CX + 1, top + 1), (CX - 1, top + 2), (CX + 1, top + 2), (CX, top + 3), (CX, top + 1), (CX, top + 2)]:
        cv.set(x, y, COPPER[2])
    cv.set(CX, top + 1, GLOW[3])
    cv.set(CX, top + 2, GLOW[2])


def lantern(cv: Canvas) -> None:
    """Hanging lantern: chain, ring, iron cap, amber glass with flame, base."""
    # Chain from keystone.
    for y in range(16, 26):
        cv.set(CX, y, IRON[2] if y % 2 else IRON[1])
        cv.set(CX + 1, y, OUTLINE)
        cv.set(CX - 1, y, OUTLINE)
    # Ring.
    for (dx, dy) in [(-1, 0), (1, 0), (-2, 1), (2, 1), (-2, 2), (2, 2), (-1, 3), (1, 3), (0, 0), (0, 3)]:
        cv.set(CX + dx, 25 + dy, COPPER[2] if dy < 2 else COPPER[1])
    cv.set(CX - 1, 26, COPPER[3])

    body = set()
    # Cap: stepped roof.
    cap_rows = [(29, 3), (30, 5), (31, 7), (32, 9), (33, 11), (34, 11)]
    for y, hw in cap_rows:
        for x in range(CX - hw, CX + hw + 1):
            body.add((x, y))
    # Glass box.
    for y in range(35, 55):
        for x in range(CX - 9, CX + 10):
            body.add((x, y))
    # Base: two-step plate and a drip finial.
    for y, hw in [(55, 11), (56, 11), (57, 8), (58, 5), (59, 2), (60, 1)]:
        for x in range(CX - hw, CX + hw + 1):
            body.add((x, y))
    cv.outline(body)

    for y, hw in cap_rows:
        for x in range(CX - hw, CX + hw + 1):
            c = COPPER[3] if x < CX - hw + 2 else COPPER[2] if x < CX else COPPER[1]
            if y >= 33:
                c = IRON[3] if x < CX - 6 else IRON[2] if x < CX + 4 else IRON[1]
            cv.set(x, y, c)
    # Glass with flame gradient.
    fx, fy = CX, 46
    for y in range(35, 55):
        for x in range(CX - 9, CX + 10):
            d = math.hypot((x - fx) * 1.3, (y - fy) * 0.8)
            t = BAYER[y % 4][x % 4] / 16 * 1.6
            v = d + t
            c = GLOW[4] if v < 2.6 else GLOW[3] if v < 5.2 else GLOW[2] if v < 8.4 else GLOW[1] if v < 11.5 else GLOW[0]
            cv.set(x, y, c)
    # Flame silhouette (teardrop) over the glow.
    flame = {
        38: [0], 39: [0], 40: [-1, 0], 41: [-1, 0, 1], 42: [-1, 0, 1], 43: [-2, -1, 0, 1, 2],
        44: [-2, -1, 0, 1, 2], 45: [-2, -1, 0, 1, 2], 46: [-2, -1, 0, 1, 2], 47: [-1, 0, 1], 48: [-1, 0, 1],
    }
    for y, xs in flame.items():
        for dx in xs:
            core = abs(dx) <= (0 if y < 44 else 1) and y > 40
            cv.set(CX + dx, y, (255, 255, 240) if core else (255, 196, 80) if abs(dx) < 2 else (238, 110, 40))
    # Wick and holder.
    cv.rect(CX - 1, 49, CX + 1, 50, COPPER[0])
    cv.rect(CX - 3, 51, CX + 3, 52, IRON[1])
    # Iron frame: posts, middle bars, cross bar.
    for y in range(35, 55):
        for x, c in [(CX - 9, IRON[3]), (CX - 8, IRON[2]), (CX + 8, IRON[1]), (CX + 9, IRON[0])]:
            cv.set(x, y, c)
        if y % 2 == 0:
            cv.set(CX - 4, y, (*GLOW[0],))
            cv.set(CX + 4, y, (*GLOW[0],))
    for x in range(CX - 9, CX + 10):
        cv.set(x, 35, IRON[2])
        cv.set(x, 54, IRON[1])
    # Glass highlight streak.
    for y in range(37, 44):
        cv.set(CX - 6, y, GLOW[4])
    # Base plate.
    for y, hw in [(55, 11), (56, 11), (57, 8), (58, 5), (59, 2), (60, 1)]:
        for x in range(CX - hw, CX + hw + 1):
            c = COPPER[3] if y == 55 and x < CX else COPPER[2] if x < CX else COPPER[1]
            if y >= 57:
                c = COPPER[1] if x < CX else COPPER[0]
            cv.set(x, y, c)
    # Little light rays escaping the arch.
    for (x, y) in [(CX - 15, 40), (CX - 17, 39), (CX + 15, 40), (CX + 17, 39), (CX - 14, 52), (CX + 14, 52),
                   (CX - 16, 53), (CX + 16, 53), (CX, 66), (CX, 68)]:
        cv.set(x, y, GLOW[3])


def ribbon(cv: Canvas, y0: int, y1: int, x0: int, x1: int) -> None:
    """Teal cape-cloth banner behind the wordmark, with forked tails."""
    mask = set()
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            mask.add((x, y))
    tails = set()
    for side in (-1, 1):
        ex = x0 if side < 0 else x1
        for i in range(1, 15):
            for y in range(y0 + 4, y1 + 5):
                notch = abs(y - (y0 + y1 + 9) / 2) < (i - 6) * 0.9 and i > 7
                if not notch:
                    tails.add((ex + side * i, y))
    cv.outline(mask | tails)
    for (x, y) in tails:
        cv.set(x, y, TEAL[0] if y < y0 + 6 else TEAL[1])
    for (x, y) in mask:
        c = TEAL[3] if y == y0 + 1 else TEAL[2] if y < (y0 + y1) // 2 else TEAL[1]
        if y == y1 - 1:
            c = TEAL[0]
        cv.set(x, y, c)
    # Fold shadow where the banner meets its tails.
    for y in range(y0 + 4, y1 + 1):
        cv.set(x0, y, TEAL[0])
        cv.set(x1, y, TEAL[0])


def wordmark(cv: Canvas, text: str, top: int, scale: int = 2, gap: int = 2) -> None:
    gw = 5 * scale
    total = len(text) * gw + (len(text) - 1) * gap
    x0 = CX - total // 2
    mask = {}
    for i, ch in enumerate(text):
        g = GLYPHS[ch]
        ox = x0 + i * (gw + gap)
        for gy, row in enumerate(g):
            for gx, bit in enumerate(row):
                if bit == "#":
                    for sy in range(scale):
                        for sx in range(scale):
                            mask[(ox + gx * scale + sx, top + gy * scale + sy)] = gy * scale + sy
    # Drop shadow, then outline, then fill.
    for (x, y) in mask:
        for dy in (2, 3):
            if (x, y + dy) not in mask:
                cv.set(x, y + dy, SHADOW)
                cv.set(x + 1, y + dy, SHADOW)
    cv.outline(set(mask))
    rows = 7 * scale
    for (x, y), r in mask.items():
        t = r / (rows - 1)
        idx = 0 if r == 0 else 1 if t < 0.3 else 2 if t < 0.55 else 3 if t < 0.8 else 4
        # Dither the band edges for a stepped, hand-placed look.
        if 0 < idx < 4 and BAYER[y % 4][x % 4] > 12 and t in (0.3, 0.55, 0.8):
            idx += 1
        cv.set(x, y, TEXT[idx])
    # Pixel glints on letter tops.
    for (x, y), r in mask.items():
        if r == 0 and (x - 1, y) not in mask:
            cv.set(x, y, (255, 255, 236))


def build() -> Image.Image:
    cv = Canvas(W, H)
    arch(cv)
    lantern(cv)
    ribbon(cv, 94, 120, 18, W - 19)
    wordmark(cv, "LANTERNHOOD", 98)
    return cv.image()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    im = build()
    im.save(OUT / "lanternhood-emblem.png")
    im.resize((W * 4, H * 4), Image.NEAREST).save(OUT / "lanternhood-emblem@4x.png")
    print("wrote", OUT / "lanternhood-emblem.png", im.size)


if __name__ == "__main__":
    main()
