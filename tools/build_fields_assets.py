"""Build Emberstead Fields' ground tileset from existing art.

Writes assets/generated/fields/tileset.png: three rows of four 64 x 32 diamonds.
  row 0  meadow grass  (Lanternhold grass row)
  row 1  trail earth   (Lanternhold earth row)
  row 2  forest floor  (Gloamroot dark grass row)

usage: python -I tools/build_fields_assets.py <repo root>
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
TOWN = ROOT / 'assets/maps/lanternhold/tileset-detail.png'
FOREST = ROOT / 'assets/maps/gloamroot-forest/tileset-detail.png'
OUT = ROOT / 'assets/generated/fields'
W, H = 64, 32


def row(img, r):
    return img.crop((0, r * H, 4 * W, (r + 1) * H))


def main():
    town = Image.open(TOWN).convert('RGBA')
    forest = Image.open(FOREST).convert('RGBA')
    out = Image.new('RGBA', (4 * W, 3 * H), (0, 0, 0, 0))
    for i, strip in enumerate([row(town, 1), row(town, 2), row(forest, 1)]):
        out.alpha_composite(strip, (0, i * H))
    OUT.mkdir(parents=True, exist_ok=True)
    out.save(OUT / 'tileset.png')
    print('wrote', OUT / 'tileset.png', out.size)


if __name__ == '__main__':
    main()
