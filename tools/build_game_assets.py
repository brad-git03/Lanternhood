"""Derive game-scale textures from the high-resolution crypt art.

The crypt backdrop and props are painted at roughly 7-8x the native pixel scale of the
48 x 48 character sheets. The prototype renders the room in a 887 x 444 logical world
(half the backdrop resolution) and draws actors at 2x native, so this script:

* halves the empty room backdrop, and
* crops the grave-iron vein to its opaque bounds and scales it to the same 2x-native
  pixel density as the actors.

Outputs go to assets/generated/. Re-run after editing the source art:

    python tools/build_game_assets.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'generated'
WORLD_SCALE = 0.5            # backdrop pixels -> world pixels
PROP_SCALE = 1 / 7.5         # painted prop pixels -> world pixels (2x native)


def crisp_alpha(img: Image.Image) -> Image.Image:
    r, g, b, a = img.split()
    a = a.point(lambda v: 255 if v >= 128 else 0)
    return Image.merge('RGBA', (r, g, b, a))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    room = Image.open(ROOT / 'assets/crypt/crypt-room-empty.png').convert('RGB')
    size = (round(room.width * WORLD_SCALE), round(room.height * WORLD_SCALE))
    room.resize(size, Image.LANCZOS).save(OUT / 'crypt-room-empty-world.png')

    vein = Image.open(ROOT / 'assets/crypt/props/grave-iron-vein.png').convert('RGBA')
    bbox = vein.getchannel('A').point(lambda v: 255 if v >= 128 else 0).getbbox()
    vein = crisp_alpha(vein.crop(bbox))
    size = (round(vein.width * PROP_SCALE), round(vein.height * PROP_SCALE))
    vein = crisp_alpha(vein.resize(size, Image.BOX))
    vein.save(OUT / 'grave-iron-vein-world.png')
    print('room', room.size, '-> world', (round(room.width * WORLD_SCALE), round(room.height * WORLD_SCALE)))
    print('vein bbox', bbox, '-> world', vein.size)


if __name__ == '__main__':
    main()
