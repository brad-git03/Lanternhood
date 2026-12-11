"""Build Steppe Town's ground tileset from existing art.

Writes assets/generated/steppe-town/tileset.png: four rows of four 64 x 32 diamonds.
  row 0  golden savanna grass   (Sunscar Steppe row 0)
  row 1  sandy yard and trail   (Sunscar Steppe row 1)
  row 2  cracked red earth      (Sunscar Steppe row 2)
  row 3  sandstone paving       (Lanternhold cobbles, row 0, warmed to sandstone)

usage: python -I tools/build_steppe_town_assets.py <repo root>
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
STEPPE = ROOT / 'assets/maps/sunscar-steppe/tileset.png'
TOWN = ROOT / 'assets/maps/lanternhold/tileset-detail.png'
OUT = ROOT / 'assets/generated/steppe-town'
W, H = 64, 32
SANDSTONE = (232, 196, 146)


def row(img, r):
    return img.crop((0, r * H, 4 * W, (r + 1) * H))


def sandstone(strip):
    """Recolour grey cobbles by their brightness onto a warm sandstone ramp."""
    out = strip.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            lum = (0.3 * r + 0.59 * g + 0.11 * b) / 255
            k = 0.35 + lum * 0.95
            px[x, y] = tuple(min(255, round(c * k)) for c in SANDSTONE) + (a,)
    return out


def main():
    steppe = Image.open(STEPPE).convert('RGBA')
    town = Image.open(TOWN).convert('RGBA')
    out = Image.new('RGBA', (4 * W, 4 * H), (0, 0, 0, 0))
    for i in range(3):
        out.alpha_composite(row(steppe, i), (0, i * H))
    out.alpha_composite(sandstone(row(town, 0)), (0, 3 * H))
    OUT.mkdir(parents=True, exist_ok=True)
    out.save(OUT / 'tileset.png')
    print('wrote', OUT / 'tileset.png', out.size)


if __name__ == '__main__':
    main()
