"""Build a 1024 x 576 Lanternhood cover banner (e.g. a YouTube cover).

The Lanternhood emblem (tools/build_lanternhood_emblem.py) is drawn at 3x over a
dark crypt-slate backdrop: a dithered amber glow behind the lantern, drifting
ember motes and a vignette, painted at 4x pixel scale.

Writes assets/ui/logo/lanternhood-banner-1024x576.png.

    python -B tools/build_lanternhood_banner.py
"""
from __future__ import annotations

import math
import random
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_lanternhood_emblem import BAYER, OUT, build  # noqa: E402

BW, BH = 1024, 576
BG_SCALE = 4  # backdrop pixel size
LOGO_SCALE = 3  # emblem pixel size

NIGHT = [(12, 12, 20), (18, 18, 30), (24, 26, 40), (32, 36, 52), (44, 40, 50), (70, 46, 36), (110, 62, 30)]


def backdrop() -> Image.Image:
    w, h = BW // BG_SCALE, BH // BG_SCALE
    im = Image.new("RGB", (w, h))
    gx, gy = w / 2, h * 0.36  # glow centre sits behind the lantern
    for y in range(h):
        for x in range(w):
            # Vertical slate gradient, lit towards the centre glow, darker at the edges.
            base = 1.6 + (y / h) * 1.2
            d = math.hypot((x - gx) / (w * 0.42), (y - gy) / (h * 0.62))
            glow = max(0.0, 1.0 - d) ** 1.6 * 5.2
            vign = max(0.0, math.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)) - 0.75) * 3.0
            v = base + glow - vign + BAYER[y % 4][x % 4] / 16 - 0.5
            im.putpixel((x, y), NIGHT[max(0, min(len(NIGHT) - 1, int(v)))])
    # Crypt floor: a band of slate flagstones with mortar lines along the bottom.
    floor_top = int(h * 0.86)
    for y in range(floor_top, h):
        for x in range(w):
            seam = y == floor_top or (y - floor_top) % 6 == 0 or (x + (y - floor_top) // 6 * 7) % 14 == 0
            lit = max(0.0, 1.0 - abs(x - gx) / (w * 0.45))
            lit += (BAYER[y % 4][x % 4] / 16 - 0.5) * 0.35
            c = (26, 28, 40) if seam else (46, 48, 62) if lit > 0.6 else (38, 40, 54) if lit > 0.3 else (30, 32, 44)
            im.putpixel((x, y), c)
    # Ember motes rising from the lantern, seeded so the banner is reproducible.
    rnd = random.Random(7)
    for _ in range(70):
        x = int(rnd.gauss(gx, w * 0.22))
        y = int(rnd.uniform(h * 0.08, h * 0.84))
        if 0 <= x < w and 0 <= y < h:
            bright = rnd.random()
            im.putpixel((x, y), (255, 222, 140) if bright > 0.7 else (232, 150, 60) if bright > 0.3 else (150, 84, 36))
    # Faint cold stars high in the dark corners.
    for _ in range(40):
        x, y = rnd.randrange(w), rnd.randrange(int(h * 0.5))
        if abs(x - gx) > w * 0.28:
            im.putpixel((x, y), (120, 132, 160) if rnd.random() > 0.3 else (70, 80, 104))
    return im.resize((BW, BH), Image.NEAREST)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    banner = backdrop().convert("RGBA")
    emblem = build()
    big = emblem.resize((emblem.width * LOGO_SCALE, emblem.height * LOGO_SCALE), Image.NEAREST)
    x = (BW - big.width) // 2
    y = (BH - big.height) // 2 - 8
    banner.alpha_composite(big, (x, y))
    path = OUT / "lanternhood-banner-1024x576.png"
    banner.convert("RGB").save(path)
    print("wrote", path, banner.size)


if __name__ == "__main__":
    main()
