"""Bake Dragoon's alternate polearms onto her existing two-handed poses."""
import argparse
import json
import math
import random

from PIL import Image, ImageDraw

from build_samurai_weapons import ROOT, item_icon, opaque, pair, point, rgba, write_json

DRAGOON = ROOT / "assets/characters/dragoon"
WEAPONS = (
    "ash-shafted-partisan", "iron-tipped-pike", "steppe-wind-halberd",
    "mire-scale-glaive", "glacial-dragon-lance", "skyrend-sovereign-halberd",
)
LIFT_FRAMES = {"cast": (3, 4), "skyward-leap": (1, 2)}


def shaft_row(weapon):
    return max(range(weapon.height),
               key=lambda y: sum(weapon.getpixel((x, y))[3] for x in range(4, weapon.width * 3 // 5)))


def grip_cap(layer, reference, at):
    x, y = at
    # Keep the original gauntlet and its saved lighting when replacing the shaft.
    cap = reference.crop((x - 2, y - 2, x + 3, y + 3))
    mask = Image.new("L", (5, 5))
    ImageDraw.Draw(mask).polygon(((0, 1), (1, 0), (3, 0), (4, 1), (4, 3), (3, 4), (1, 4), (0, 3)), fill=255)
    cap.paste((0, 0, 0, 0), mask=mask.point(lambda a: 255 - a))
    layer.alpha_composite(cap, (x - 2, y - 2))


def mounted(weapon, shaft_y, socket, body, reference, lift):
    dropped = socket["weaponDropped"]
    if dropped:
        tx, ty = pair(socket["spearTip"])
        dx, dy = pair(socket["shaftAxis"])
        lead = tx - dx, ty - dy
        width_scale = min(1.05, max(.77, math.hypot(dx, dy) / 25))
        pivot = 35
    else:
        lead = pair(socket["forwardGrip"])
        rear = pair(socket["rearGrip"])
        dx, dy = lead[0] - rear[0], lead[1] - rear[1]
        width_scale = min(1.05, max(.77, .90 + (math.hypot(dx, dy) - 11) * .009))
        pivot = socket["forwardGripShaftX"]
    norm = math.hypot(dx, dy)
    ux, uy = dx / norm, dy / norm
    tx, ty = lead
    normal = -1 if socket["artFacing"] in ("sw", "nw") else 1
    scale = 3
    a, b = ux / width_scale, uy / width_scale
    transform = (a, b, scale * (pivot - a * tx - b * ty),
                 -uy * normal, ux * normal, scale * (shaft_y + normal * (uy * tx - ux * ty)))
    layer = weapon.transform((body.width * scale, body.height * scale), Image.Transform.AFFINE, transform,
                             resample=Image.Resampling.NEAREST)
    layer = opaque(layer.resize(body.size, Image.Resampling.BOX))
    if socket["shaftOccludedByTorso"]:
        layer.paste((0, 0, 0, 0), mask=body.getchannel("A"))
    if lift:
        left, right = sorted((rear[0], lead[0]))
        top = body.getbbox()[1]
        box = (left + 2, top, right - 1, min(body.height, top + 16))
        if box[2] > box[0]:
            layer.paste((0, 0, 0, 0), box, body.getchannel("A").crop(box))
    if not dropped:
        for hand in (rear, lead):
            grip_cap(layer, reference, hand)
    bounds = layer.getbbox()
    if not bounds or not (0 < bounds[0] < bounds[2] < body.width and 0 < bounds[1] < bounds[3] < body.height):
        raise ValueError(f"Weapon touches the cell boundary at {bounds}")
    return layer


def frost_cone(index, size):
    image = Image.new("RGBA", size)
    draw = ImageDraw.Draw(image)
    origin_x, center = 10, 34
    reach = (38, 76, 115, 128, 128, 126)[index]
    fade = (2, 1, 0, 0, 1, 2)[index]
    palette = ("#195078", "#3195ba", "#7fe6fc", "#e3ffff")
    spiral = []
    for x in range(0, reach, 2):
        spread = 3 + 18 * (x / 128)
        y = round(math.sin(x / 13 - index * 1.19) * spread)
        spiral.append((x + origin_x, center + y))
    if index < 5:
        draw.polygon(((origin_x, center), (origin_x + reach * .64, center - 9),
                      (origin_x + reach, center - 18), (origin_x + reach - 9, center),
                      (origin_x + reach - 17, center + 17), (origin_x + 12, center + 3)), fill=palette[0])
        draw.line(spiral, fill=palette[1], width=4 - fade)
        draw.line(spiral[3:], fill=palette[2 if fade < 2 else 1], width=2)
        draw.line([(x, 2 * center - y) for x, y in spiral[5:]], fill=palette[2], width=1)
        draw.line(((origin_x + 1, center), (origin_x + reach - 17, center - 1)), fill=palette[3], width=1)
    randomizer = random.Random(29)
    for _ in range(24):
        x = randomizer.randint(12, 116)
        offset = randomizer.randint(-17, 17)
        lifetime = randomizer.randint(1, 5)
        if x < reach and index <= lifetime:
            y = center + round(offset * x / 105) + (index - 2)
            draw.point((x + index * 2, y), fill=palette[2 if lifetime >= index + 2 else 1])
            if lifetime >= 4 and index < 5:
                draw.line((x + index * 2 - 2, y + 1, x + index * 2, y + 1), fill=palette[3])
    return image


def thunder_crater(index, size):
    image = Image.new("RGBA", size)
    draw = ImageDraw.Draw(image)
    gx, gy = 82, 76
    radius = (18, 35, 56, 73, 77, 74, 66, 58)[index]
    gold, bright, blue, deep = "#ef9f36", "#fff0aa", "#64e6ff", "#133467"
    ring = [(round(gx + math.cos(i * math.tau / 40) * radius),
             round(gy + math.sin(i * math.tau / 40) * radius * .40)) for i in range(40)]
    if index < 6:
        draw.polygon(ring, fill="#151c34" if index > 2 else "#203763", outline=deep)
        draw.line(ring + ring[:1], fill=blue if index < 4 else "#3a6895", width=2 if index < 3 else 1)
    for side in (-1, 1):
        wing = ((0, 0), (15, -16), (27, -14), (51, -44), (48, -25), (70, -37),
                (57, -14), (78, -23), (56, -2), (29, 5), (36, -7), (18, 2))
        extension = (.42, .66, .88, 1, .98, .90, .77, .63)[index]
        vertices = [(round(gx + side * x * extension), round(gy + y * extension - index * 2)) for x, y in wing]
        if index < 6:
            draw.polygon(vertices, fill=deep, outline=blue if index < 4 else "#ae803f")
            draw.line(vertices[:7], fill=gold if index < 4 else "#c08434", width=2 if index < 4 else 1)
            draw.line((vertices[0], vertices[2], vertices[3]), fill=bright if index < 4 else gold)
        crack = [(gx, gy), (gx + side * (radius // 3), gy + 3), (gx + side * (radius // 2), gy - 4),
                 (gx + side * (radius - 2), gy - 1)]
        draw.line(crack, fill=gold if index < 4 else "#81572b", width=2 if index < 2 else 1)
    randomizer = random.Random(829)
    for _ in range(26):
        x = randomizer.randint(-70, 70)
        y = randomizer.randint(-43, 21)
        life = randomizer.randint(1, 7)
        if index <= life and abs(x) < radius:
            px, py = gx + x, gy + y - index * 2
            draw.point((px, py), fill=gold if life >= 5 else blue)
            if index < 4 and life > 2:
                draw.point((px + 1, py - 1), fill=bright)
    return image


def frost_shatter(index, size):
    image = Image.new("RGBA", size)
    draw = ImageDraw.Draw(image)
    cx, cy = 36, 27
    if index < 3:
        flash = (5, 11, 6)[index]
        draw.polygon(((cx - flash - 6, cy), (cx - 3, cy - 2), (cx, cy - flash),
                      (cx + 3, cy - 2), (cx + flash + 6, cy), (cx + 3, cy + 2),
                      (cx, cy + flash), (cx - 3, cy + 2)), fill="#cbfaff", outline="#6ccbff")
    for n, (vx, vy) in enumerate(((24, -15), (13, -21), (-9, -22), (-23, -15), (20, 9), (-19, 11), (3, 18))):
        x = cx + round(vx * (.28 + index * .14))
        y = cy + round(vy * (.20 + index * .12)) + (index * index // 5)
        tip = (x + vx // 5, y + vy // 5)
        if index < 5 and (index < 4 or n % 2 == 0):
            points = ((x - vy // 8, y + vx // 8), tip, (x + vy // 8, y - vx // 8),
                      (x - vx // 6, y - vy // 6))
            draw.polygon(points, fill="#397ca9", outline="#98e7ff")
            draw.line((points[-1], tip), fill="#f2ffff")
        draw.point((max(1, min(size[0] - 2, x + vx // 4)), max(1, min(size[1] - 2, y + vy // 4))),
                   fill="#6bc2e2" if index < 4 else "#426e92")
    return image


def electric_particles(draw, index, origin, *, plume=False):
    randomizer = random.Random(89 if plume else 571)
    cx, cy = origin
    for num in range(25):
        vx = randomizer.uniform(-1, 1)
        vy = randomizer.uniform(.4, 1)
        life = randomizer.randint(2, 7)
        if index > life:
            continue
        x = round(cx + vx * (11 + index * (7 if plume else 5)))
        y = round(cy - vy * (8 + index * 10) + (index**2 // 3 if plume else 0))
        draw.point((x, y), fill=("#eea94c", "#53caff", "#ffd68a")[num % 3])
        if index < 5 and num % 4 == 0:
            draw.line(((x, y), (x - 2, y + 2), (x - 2, y + 4)), fill="#dbfaff")


def skyward_takeoff(index, size):
    image = Image.new("RGBA", size)
    draw = ImageDraw.Draw(image)
    cx, cy = 64, 80
    radius = (13, 25, 39, 49, 54, 59)[index]
    if index < 5:
        draw.ellipse((cx-radius, cy-radius//4, cx+radius, cy+radius//4), outline="#3e88d6")
        for side in (-1, 1):
            height = (27, 47, 59, 65, 47)[index]
            lightning = ((cx, cy), (cx + side*radius//2, cy-8), (cx + side*radius//3, cy-20),
                         (cx + side*(radius-2), cy-height+8), (cx + side*(radius-10), cy-height))
            draw.line(lightning, fill="#286abd", width=5)
            draw.line(lightning, fill="#6be2fa", width=3)
            draw.line(lightning, fill="#ffe3a0")
    electric_particles(draw, index, (cx, cy))
    return image


def skyward_descent(index, size):
    image = Image.new("RGBA", size)
    draw = ImageDraw.Draw(image)
    x, y = 71, 82
    reach = (43, 53, 65, 70, 63, 51)[index]
    shades = ("#193968", "#2f81c4", "#65daff", "#ea9c3d", "#fff2af")
    draw.polygon(((x+8,y+2),(x-17,y-5),(x-46,y-reach+5),(x-56,y-reach-6),
                  (x-19,y-reach+13),(x-5,y-17)), fill=shades[0], outline=shades[1])
    draw.polygon(((x+10,y+2),(x-10,y-3),(x-29,y-reach//2),(x-44,y-reach),(x-13,y-27)),
                 fill=shades[3], outline=shades[2])
    draw.line(((x-31,y-reach+7),(x-25,y-32),(x-8,y-13),(x+7,y-1)), fill=shades[4], width=2)
    for side in (-1,1):
        shift = 2 * index
        wing = ((x-5,y-8),(x+side*12,y-23),(x+side*(35+shift),y-47),
                (x+side*25,y-28),(x+side*37,y-34),(x+side*19,y-14),(x+side*4,y-12))
        draw.polygon(wing, fill=shades[0], outline=shades[2])
        draw.line(wing[:3], fill=shades[3], width=2)
    electric_particles(draw, index, (x-15, y-15))
    return image


def skyward_dust(index, size):
    image = Image.new("RGBA", size)
    draw = ImageDraw.Draw(image)
    cx, cy = 70, 73
    randomizer = random.Random(45)
    for n in range(15):
        dx = randomizer.uniform(-1,1)
        rise = randomizer.uniform(.3,1)
        lifetime = randomizer.randint(3,7)
        if index > lifetime:
            continue
        x = cx + round(dx*(14 + index*7))
        y = cy - round(rise * (6 + index*8))
        r = max(2, 3 + min(3, index) - max(0, index - 4))
        cloud = ((x-r,y+2),(x-r-2,y-2),(x-r//2,y-r),(x+r//2,y-r-1),(x+r+2,y),(x+r,y+2))
        draw.polygon(cloud, fill=("#173e66", "#234d76", "#785a42")[n % 3],
                     outline="#498fb1" if index < 5 else "#2e6582")
        if index < 5:
            draw.line(cloud[1:4], fill="#64cced")
            if n % 3 == 0:
                draw.line(((x-4,y+2),(x+1,y),(x-1,y-3),(x+4,y-6)), fill="#ffd890")
    electric_particles(draw,index,(cx,cy),plume=True)
    return image


FROST_EFFECTS = (
    ("piercing-skewer", frost_cone, (146, 70), (10, 34), (40, 45, 50, 55, 65, 75), "right"),
    ("piercing-hit-spark", frost_shatter, (72, 62), (36, 27), (35, 40, 50, 55, 65, 70), "all"),
)
LIGHTNING_EFFECTS = (
    ("skyward-takeoff", skyward_takeoff, (128, 100), (64, 80), (35, 35, 40, 45, 45, 55), "all"),
    ("skyward-descent", skyward_descent, (142, 96), (71, 82), (35, 35, 35, 35, 40, 40), "right"),
    ("skyward-landing-dust", skyward_dust, (140, 90), (70, 73), (30, 35, 40, 50, 55, 60, 70, 75), "all"),
    ("skyward-landing-ring", thunder_crater, (164, 116), (82, 76), (35, 40, 45, 55, 65, 70, 85, 90), "all"),
)


def write_effect(folder, weapon_id, effect):
    key, render, size, origin, durations, facing = effect
    name = f"{weapon_id}-{key}"
    width, height = size
    strip = Image.new("RGBA", (width * len(durations), height))
    for index in range(len(durations)):
        frame = render(index, size)
        strip.paste(frame, (index * width, 0))
    strip.save(folder / f"{name}.png")
    write_json(folder / f"{name}.json", {
        "frameSize": {"width": width, "height": height}, "columns": len(durations), "playback": "once",
        "facing": facing,
        "rows": [{"origin": point(origin), "frames": [
            {"x": index * width, "y": 0, "w": width, "h": height, "durationMs": duration}
            for index, duration in enumerate(durations)]}],
    })
    return {"file": f"{name}.png", "metadata": f"{name}.json", "playback": "once"}


def write_effect_set(folder, weapon_id):
    specs = FROST_EFFECTS if weapon_id == WEAPONS[-2] else LIGHTNING_EFFECTS
    return {spec[0]: write_effect(folder, weapon_id, spec) for spec in specs}


def build(weapon_id, kit, name):
    folder = DRAGOON / "weapons" / weapon_id
    art_path = f"{weapon_id}.png"
    art = rgba(folder / art_path)
    center = shaft_row(art)
    high_res = art.resize((art.width * 3, art.height * 3), Image.Resampling.NEAREST)
    width, height = (kit["frameSize"][axis] for axis in ("width", "height"))
    overlays = {}
    for action, clip in kit["clips"].items():
        body = rgba(DRAGOON / "modular" / kit["bodySheetPattern"].format(action=action))
        original = rgba(DRAGOON / "modular" / kit["weaponSheetPattern"].format(action=action))
        overlay = Image.new("RGBA", body.size)
        for row, facing in enumerate(kit["rowOrder"]):
            for index, socket in enumerate(clip["sockets"][facing]):
                x, y = index * width, row * height
                box = (x, y, x + width, y + height)
                try:
                    cell = mounted(high_res, center, socket, body.crop(box), original.crop(box),
                                   index in LIFT_FRAMES.get(action, ()))
                except ValueError as error:
                    raise ValueError(f"{name}, {action}, {facing}, frame {index}: {error}") from error
                overlay.paste(cell, (x, y))
        filename = f"{action}-main-4dir.png"
        overlay.save(folder / filename)
        overlays[action] = {"framesPerDirection": clip["framesPerDirection"], "durationMs": clip["durationMs"],
                            "playback": clip["playback"], "files": {"main": filename}}
    effects = {}
    if weapon_id in WEAPONS[-2:]:
        effects = write_effect_set(folder, weapon_id)
    write_json(folder / "weapon.json", {
        "id": weapon_id, "class": "dragoon", "name": name, "art": {"main": art_path},
        "frameSize": kit["frameSize"], "groundAnchor": kit["groundAnchor"], "rowOrder": kit["rowOrder"],
        "sockets": {"main": {"gripPivot": {"x": 39, "y": center}, "activeOrigin": {"x": art.width - 1, "y": center}}},
        "overlays": overlays, "effects": effects,
    })
    item_icon({"main": art}, crossed=False).save(ROOT / "assets/ui/items" / art_path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--effects-only", action="store_true", help="rebuild only the weapon VFX and their manifest entries")
    args = parser.parse_args()
    if args.effects_only:
        for item in WEAPONS[-2:]:
            folder = DRAGOON / "weapons" / item
            weapon_path = folder / "weapon.json"
            weapon = json.loads(weapon_path.read_bytes())
            weapon["effects"] = write_effect_set(folder, item)
            write_json(weapon_path, weapon)
        raise SystemExit()
    manifest = json.loads((DRAGOON / "modular/animation-and-equipment.json").read_bytes())
    items = json.loads((ROOT / "src/sim/equipment.config.json").read_bytes())
    for item in WEAPONS:
        build(item, manifest, items[item]["name"])
        print(item)
