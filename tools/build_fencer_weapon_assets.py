"""Build Fencer weapon overlays and skill variants from the inventory icons and kit."""
import argparse
import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

from build_fencer import FACES, OUT, ROOT, SIZE, gear_for


ASSETS = ROOT.parents[1]
ITEMS = ASSETS / 'ui/items'
ULTIMATE = ASSETS / 'fx/ultimates/fencer-thousandfold-thrust'
WEAPONS = {
    'practice-foil': 'Practice Foil',
    'silvered-smallsword': 'Silvered Smallsword',
    'duelists-swept-rapier': "Duelist's Swept Rapier",
    'sunscar-estoc': 'Sunscar Estoc',
    'rimefrost-epee': 'Rimefrost Épée',
    'thousandfold-starpoint': 'Thousandfold Starpoint',
}
NEAREST = Image.Resampling.NEAREST
OUTLINE = (12, 10, 18, 255)


def write_json(path, content):
    path.write_text(json.dumps(content, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def read_image(path):
    return Image.open(path).convert('RGBA')


def make_icon(path):
    art = read_image(path)
    art.putalpha(art.getchannel('A').point(lambda alpha: 255 if alpha >= 170 else 0))
    art = art.crop(art.getbbox())
    art.thumbnail((28, 28), NEAREST)
    mask = art.getchannel('A')
    padding = Image.new('L', (32, 32))
    origin = ((32 - art.width) // 2, (32 - art.height) // 2)
    padding.paste(mask, origin)
    outline = Image.new('RGBA', (32, 32), OUTLINE)
    outline.putalpha(padding.filter(ImageFilter.MaxFilter(3)))
    outline.alpha_composite(art, origin)
    return outline


def weapon_sprites(icon, glove):
    # Align the point of the diagonal inventory drawing with the kit's right-facing blade.
    large = icon.resize((128, 128), NEAREST)
    flat = large.rotate(-45, resample=NEAREST, expand=True)
    flat = flat.crop(flat.getbbox())
    blade_columns = range(flat.width * 3 // 5, flat.width * 9 // 10)
    shaft = [y for x in blade_columns for y in range(flat.height) if flat.getpixel((x, y))[3]]
    shaft_y = sorted(shaft)[len(shaft) // 2]
    # The kit has an 11-pixel-tall overlay and a pivot at (6, 5).
    radius = max(shaft_y, flat.height - 1 - shaft_y)
    aligned = Image.new('RGBA', (flat.width, radius * 2 + 1))
    aligned.alpha_composite(flat, (0, radius - shaft_y))
    sword = aligned.resize((44, 11), Image.Resampling.BOX)
    sword.putalpha(sword.getchannel('A').point(lambda alpha: 255 if alpha >= 112 else 0))
    held = sword.copy()
    held.alpha_composite(glove, (3, 2))
    return sword, held


def make_overlays(folder, sword, held, kit):
    overlays = {}
    for action, clip in kit['clips'].items():
        count = clip['framesPerDirection']
        sheet = Image.new('RGBA', (SIZE * count, SIZE * len(FACES)))
        for row, facing in enumerate(kit['rowOrder']):
            for col, socket in enumerate(kit['frames'][facing][action]):
                grip = socket['grip']
                hand = socket['rightPalm']
                detached = action == 'death' and (grip['x'], grip['y']) != (hand['x'], hand['y'])
                gear = sword if detached else held
                overlay, _ = gear_for(gear, (grip['x'], grip['y']), (6, 5), (43, 5),
                                      socket['angleDegrees'], socket['flipY'])
                sheet.paste(overlay, (col * SIZE, row * SIZE))
        filename = f'{action}-4dir.png'
        sheet.save(folder / filename)
        overlays[action] = filename
    return overlays


def snowflake(draw, cx, cy, radius, angle, opacity):
    color = (173, 233, 255, opacity)
    for ray in range(6):
        turn = angle + ray * math.tau / 6
        x, y = math.cos(turn), math.sin(turn)
        tip = (round(cx + x * radius), round(cy + y * radius))
        draw.line(((cx, cy), tip), fill=color)
        if radius >= 4:
            for side in (-1, 1):
                draw.line((tip, (round(cx + (x * .50 + side * y * .32) * radius),
                                 round(cy + (y * .50 - side * x * .32) * radius))), fill=color)
    draw.point((cx, cy), fill=(247, 253, 255, opacity))


def snow_strip(folder, name, directions):
    width, height, count = 128, 80, 10
    cx, cy = width // 2, height // 2
    atlas = Image.new('RGBA', (width * count, height * len(directions)))
    for row, direction in enumerate(directions):
        rng = random.Random(1054 + row)
        particles = [(rng.uniform(-1, 1), rng.uniform(-1, 1), rng.randrange(1, 5),
                      rng.randrange(3), rng.uniform(0, math.tau)) for _ in range(15)]
        for col in range(count):
            frame = Image.new('RGBA', (width, height))
            draw = ImageDraw.Draw(frame)
            for i, (along, across, radius, delay, spin) in enumerate(particles):
                if col < delay:
                    continue
                age = (col - delay) / (count - delay - 1)
                opacity = round(247 * (1 - age ** 1.6))
                if direction is None:
                    x = cx + math.cos(spin) * (5 + age * 26)
                    y = cy + math.sin(spin) * (5 + age * 22)
                else:
                    sx = 1 if direction in ('se', 'ne') else -1
                    sy = 1 if direction in ('se', 'sw') else -1
                    distance = along * 32 + 17 * age
                    x = cx + sx * distance + across * (5 + 9 * age)
                    y = cy + sy * distance * .48 + across * (8 + 11 * age) - 6 * age
                snowflake(draw, round(x), round(y), radius, spin + (.9 if i % 2 else -.9) * age, opacity)
            atlas.paste(frame, (col * width, row * height))
    atlas.save(folder / f'{name}.png')
    write_json(folder / f'{name}.json', {
        'frameSize': {'width': width, 'height': height}, 'columns': count,
        'rows': [{'direction': direction, 'origin': {'x': cx, 'y': cy},
                  'frames': [{'durationMs': 45}] * count} for direction in directions],
    })
    return {'file': f'{name}.png', 'metadata': f'{name}.json'}


def blade_clusters(frame):
    # The authored PIXELFX sword strips carry each blade's bright core in warm gold.
    points = {(i % frame.width, i // frame.width) for i, (r, g, _, a) in enumerate(frame.getdata())
              if r >= 220 and g >= 128 and a >= 180}
    while points:
        root = min(points)
        points.remove(root)
        cluster = [root]
        for x, y in cluster:
            for dx, dy in ((-1, -1), (0, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (0, 1), (1, 1)):
                p = (x + dx, y + dy)
                if p in points:
                    points.remove(p)
                    cluster.append(p)
        if len(cluster) >= 8:
            yield cluster


def lightning_strip(strip):
    art = read_image(ULTIMATE / strip['file'])
    w, h = strip['frameSize']['width'], strip['frameSize']['height']
    for row, direction in enumerate(strip['directionOrder']):
        slope = .48 if direction in ('nw', 'se') else -.48
        for col in range(strip['frames']):
            x, y = col * w, row * h
            frame = art.crop((x, y, x + w, y + h))
            arcs = Image.new('RGBA', frame.size)
            draw = ImageDraw.Draw(arcs)
            rng = random.Random(row * 191 + col)
            for blade in blade_clusters(frame):
                low, high = min(p[0] for p in blade), max(p[0] for p in blade)
                if high - low < 7:
                    continue
                intercept = sorted(py - slope * px for px, py in blade)[len(blade) // 2]
                step = 4 + rng.randrange(3)
                xs = [low, *range(low + step, high, step), high]
                path = [(px, round(slope * px + intercept + (rng.choice((-3, -2, 2, 3)) if i % 2 else 0)))
                        for i, px in enumerate(xs)]
                draw.line(path, fill=(28, 102, 237, 220), width=3)
                draw.line(path, fill=(102, 210, 255, 255))
                for i in range(1, len(path), 3):
                    px, py = path[i]
                    branch = (px + rng.choice((-5, 5)), py + rng.choice((-5, 5)))
                    draw.line(((px, py), branch), fill=(82, 170, 255, 225))
                    draw.point((px, py), fill=(228, 252, 255, 255))
            frame.alpha_composite(arcs)
            art.paste(frame, (x, y))
    art.save(ULTIMATE / f"starpoint-{strip['file']}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--concepts', nargs=len(WEAPONS), type=Path, metavar='PNG',
                        help='optional diagonal concept PNGs, in equipment catalog order')
    args = parser.parse_args()
    kit = json.loads((OUT / 'animation-and-equipment.json').read_text(encoding='utf-8'))
    glove = read_image(OUT / 'fencer-rapier-with-grip.png').crop((3, 2, 8, 9))
    if args.concepts:
        for weapon_id, path in zip(WEAPONS, args.concepts):
            make_icon(path).save(ITEMS / f'{weapon_id}.png')
    for weapon_id, name in WEAPONS.items():
        folder = ROOT / 'weapons' / weapon_id
        folder.mkdir(parents=True, exist_ok=True)
        sword, held = weapon_sprites(read_image(ITEMS / f'{weapon_id}.png'), glove)
        visual = {'id': weapon_id, 'name': name, 'class': 'fencer', 'frameSize': kit['frameSize'],
                  'overlays': make_overlays(folder, sword, held, kit)}
        if weapon_id == 'rimefrost-epee':
            visual['effects'] = {
                'lunge-snowflakes': snow_strip(folder, 'lunge-snowflakes', FACES),
                'lunge-frost-impact': snow_strip(folder, 'lunge-frost-impact', (None,)),
            }
        write_json(folder / 'weapon.json', visual)
    effects = json.loads((ULTIMATE / 'effects.json').read_text(encoding='utf-8'))['effects']
    for key in ('sword-barrage', 'final-thrust'):
        lightning_strip(effects[key])


if __name__ == '__main__':
    main()
