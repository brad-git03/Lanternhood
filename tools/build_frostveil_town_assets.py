"""Build Frostveil Town's ground tileset from the Frostveil art.

Writes assets/generated/frostveil-town/tileset.png: five rows of four 64 x 32 diamonds.
  row 0  deep snowfield          (Frostveil tundra row 0)
  row 1  packed frost trail      (Frostveil tundra row 1)
  row 2  frosted permafrost      (Frostveil tundra row 2)
  row 3  frost-dusted cobblestone (Frostveil town row 0)
  row 4  cleared flagstone       (Frostveil town row 1)

usage: python -I tools/build_frostveil_town_assets.py <repo root>
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
TUNDRA = ROOT / 'assets/maps/frostveil-tundra/tileset.png'
TOWN = ROOT / 'assets/maps/frostveil-town/tileset.png'
OUT = ROOT / 'assets/generated/frostveil-town'
W, H = 64, 32


def main():
    tundra = Image.open(TUNDRA).convert('RGBA')
    town = Image.open(TOWN).convert('RGBA')
    out = Image.new('RGBA', (4 * W, 5 * H), (0, 0, 0, 0))
    out.alpha_composite(tundra.crop((0, 0, 4 * W, 3 * H)), (0, 0))
    out.alpha_composite(town.crop((0, 0, 4 * W, 2 * H)), (0, 3 * H))
    OUT.mkdir(parents=True, exist_ok=True)
    out.save(OUT / 'tileset.png')
    print('wrote', OUT / 'tileset.png', out.size)


if __name__ == '__main__':
    main()
