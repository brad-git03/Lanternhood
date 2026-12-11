"""Build Lanternhold's generated water art and cell masks.

Writes assets/generated/town/:
  river-straight.png  Seamless water and banks derived from the bridge artwork.
  river-bridge.png    The bridge, blended into the same water and banks at both ends.
  water-cells.json    For each water piece, the footprint cells whose centre lands on
                      water (blocked) versus bank or bridge (walkable), measured from the art.

The river pieces cover an 8 (gx, along the flow) x 5 (gy) footprint whose top corner sits
at x = 160 in the image. The pond is placed by its centre over a 6 x 6 footprint.

usage: python -I tools/build_town_assets.py <repo root>
"""
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
SRC = ROOT / 'assets/maps/water-features'
OUT = ROOT / 'assets/generated/town'
HW, HH = 32, 16  # half tile in pixels (64 x 32 tiles)


def iso(ox, oy, gx, gy):
    return (ox + (gx - gy) * HW, oy + (gx + gy) * HH)


def is_water(px):
    # Dark teal water: little red, green and blue well above it, blue on top.
    r, g, b, a = px
    return a > 200 and r < 50 and b > r + 35 and g > r + 25 and b >= g


def classify(img, ox, oy, w, h):
    """Cells of a w x h footprint (top corner at ox, oy) whose centre area is water."""
    water = []
    for gx in range(w):
        for gy in range(h):
            cx, cy = iso(ox, oy, gx + 0.5, gy + 0.5)
            samples = [(cx + dx, cy + dy) for dx in (-10, 0, 10) for dy in (-4, 0, 4)]
            hits = sum(1 for x, y in samples
                       if 0 <= x < img.width and 0 <= y < img.height and is_water(img.getpixel((int(x), int(y)))))
            if hits >= 6:
                water.append([gx, gy])
    return water


def blend(a, b, t):
    t = max(0, min(1, t))
    weight = t * t * (3 - 2 * t)
    return tuple(round(start + (end - start) * weight) for start, end in zip(a, b))


def river_pieces(src):
    """Wrap an interior strip along the flow axis, away from the source's cut edges."""
    origin_x = 5 * HW
    straight = Image.new('RGBA', src.size)
    bridge = Image.new('RGBA', src.size)
    source = src.load()
    straight_pixels = straight.load()
    bridge_pixels = bridge.load()
    donor_starts = (5.15, 0.35, 5.35, 0.15)

    def sample(gx, gy):
        x, y = iso(origin_x, 0, gx, gy)
        return source[int(x), int(y)]

    for y in range(src.height):
        for x in range(src.width):
            a = (x + 0.5 - origin_x) / HW
            b = (y + 0.5) / HH
            gx, gy = (a + b) / 2, (b - a) / 2
            if not (0 <= gx < 8 and 0 <= gy < 5):
                continue

            # Use both banks of the source away from the bridge and blend each join.
            phase = (gx + 0.55) % 8
            section = int(phase // 2)
            distance = phase % 2
            water = sample(donor_starts[section] + distance, gy)
            if distance < 0.4:
                previous = sample(donor_starts[section - 1] + 2 + distance, gy)
                water = blend(previous, water, distance / 0.4)
            straight_pixels[x, y] = water

            # Keep the deck and abutments from the source, with identical end strips.
            keep_bridge = min((gx - 0.8) / 1.6, (7.3 - gx) / 1.65)
            bridge_pixels[x, y] = blend(water, source[x, y], keep_bridge)
    return straight, bridge


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    source = Image.open(SRC / 'river-stone-bridge.png').convert('RGBA')
    straight, bridge = river_pieces(source)
    straight.save(OUT / 'river-straight.png')
    bridge.save(OUT / 'river-bridge.png')
    pond = Image.open(SRC / 'woodland-pond.png').convert('RGBA')
    # Pond: centre of the image over the centre of a 6 x 6 footprint.
    pw = 6
    pond_ox = pond.width / 2
    pond_oy = pond.height / 2 - pw * HH
    data = {
        'river': {'footprint': [8, 5], 'topCorner': [160, 0], 'image': [bridge.width, bridge.height],
                  'bridgeWater': classify(bridge, 160, 0, 8, 5),
                  'straightWater': classify(straight, 160, 0, 8, 5)},
        'pond': {'footprint': [pw, pw], 'image': [pond.width, pond.height],
                 'water': classify(pond, pond_ox, pond_oy, pw, pw)},
    }
    (OUT / 'water-cells.json').write_text(json.dumps(data, indent=1), encoding='utf-8')
    for k in ('bridgeWater', 'straightWater'):
        cells = {tuple(c) for c in data['river'][k]}
        print(k)
        for gy in range(5):
            print('  ' + ''.join('~' if (gx, gy) in cells else '.' for gx in range(8)))
    cells = {tuple(c) for c in data['pond']['water']}
    print('pond')
    for gy in range(pw):
        print('  ' + ''.join('~' if (gx, gy) in cells else '.' for gx in range(pw)))


if __name__ == '__main__':
    main()
