"""Fit the named Reaper scythes to her two-handed rig and bake their skill effects."""
import json
import math
import random

from PIL import Image, ImageDraw, ImageFilter

from build_reaper_assets import mount
from build_samurai_weapons import ROOT, alpha_trim, opaque, pair, point, rgba, write_json

REAPER = ROOT / "assets/characters/reaper"
WEAPONS = (
    "rusted-field-scythe", "grave-iron-crescent-scythe", "bog-moss-bone-harvester",
    "sunbleached-executioner-scythe", "frostveil-pale-reaper", "crimson-eclipse-greatscythe",
)


def scythe_pivot(weapon):
    # Keep the hand anchor at the original rig's height and center it on the shaft.
    section = weapon.getchannel("A").crop((0, 18, weapon.width, 19)).getbbox()
    if section is None:
        raise ValueError("The scythe shaft must cross the lead grip row")
    return (section[0] + section[2] - 1) // 2, 18


def equip(weapon, pivot, grip, body, original, facing):
    dropped = grip.get("dropped", False)
    anchor = pair(grip["dropAnchor" if dropped else "leadGrip"])
    flip = facing not in ("sw", "nw") if dropped else grip["flipX"]
    gear = mount(weapon, pivot, anchor, grip["angleDegrees"], flip)
    if dropped:
        gear.paste((0, 0, 0, 0), mask=body.getchannel("A"))
        return gear
    for x, y in (anchor, pair(grip["lowerGrip"])):
        for py in range(y - 2, y + 3):
            for px in range(x - 2, x + 3):
                # The existing rig stamps these pale glove pixels above the scythe.
                r, g, b, a = original.getpixel((px, py))
                if a and r >= 120 and g >= 89 and b >= 87:
                    gear.putpixel((px, py), (r, g, b, a))
    return gear


def scythe_icon(art):
    large = art.resize((art.width * 3, art.height * 3), Image.Resampling.NEAREST)
    turned = alpha_trim(large.rotate(-31, Image.Resampling.NEAREST, expand=True))
    scale = 28 / max(turned.size)
    small = alpha_trim(opaque(turned.resize(tuple(round(v * scale) for v in turned.size),
                                            Image.Resampling.BOX)))
    bordered = Image.new("RGBA", (small.width + 2, small.height + 2))
    bordered.alpha_composite(small, (1, 1))
    outline = Image.new("RGBA", bordered.size, "#0b0810")
    outline.putalpha(bordered.getchannel("A").filter(ImageFilter.MaxFilter(3)))
    outline.alpha_composite(bordered)
    icon = Image.new("RGBA", (32, 32))
    icon.alpha_composite(outline, ((32 - outline.width) // 2, (32 - outline.height) // 2))
    return icon


def crescent(draw, origin, phase, radius, thickness, palette):
    # A tapered horizontal crescent on the isometric ground plane.
    cx, cy = origin
    span = (1.4, 2.15, 3.0, 3.4, 3.25, 2.7)[phase]
    start = .35 - phase * .28
    outer, inner = [], []
    for step in range(37):
        at = step / 36
        angle = start + at * span
        taper = math.sin(at * math.pi) ** .72
        a = radius - thickness * taper
        outer.append((round(cx + radius * math.cos(angle)), round(cy + radius * .40 * math.sin(angle))))
        inner.append((round(cx + a * math.cos(angle)), round(cy + a * .40 * math.sin(angle))))
    draw.polygon(outer + inner[::-1], fill=palette[0], outline=palette[1])
    draw.line(outer[3:-3], fill=palette[2], width=2 if phase < 4 else 1)
    if phase < 4:
        draw.line(inner[7:-5], fill=palette[3])


def soul_wisps(draw, origin, phase, radius, ice):
    rng = random.Random(257 if ice else 219)
    colors = ("#215776", "#75cde9", "#dffbff") if ice else ("#4e1a35", "#b6284a", "#ff5266")
    cx, cy = origin
    for index in range(27):
        at = rng.uniform(.08, math.pi - .08)
        r = rng.uniform(.30, .92) * radius
        speed = rng.uniform(3.2, 7.5)
        life = rng.randrange(3, 11)
        born = 0 if index < 8 else 1 + index % 3
        age = phase - born
        if not 0 <= age < life:
            continue
        x = round(cx + math.cos(at) * r + math.sin(.8 * age + at * 3) * min(age, 4))
        y = round(cy + math.sin(at) * r * .29 - age * speed)
        color = colors[2 if age < 3 else 1 if age < 6 else 0]
        draw.point((x, y), fill=color)
        if index % 5 == 0 and age < life - 1:
            draw.polygon(((x, y - 4), (x + 2, y - 1), (x + 2, y + 1),
                          (x + 1, y + 3), (x - 2, y + 4), (x - 1, y + 1), (x - 2, y)),
                         fill=colors[1], outline=color)
            draw.point((x, y), fill=colors[2])


def weapon_effect(folder, weapon_id):
    ice = weapon_id == "frostveil-pale-reaper"
    skill = "blood-harvest" if ice else "crimson-eclipse"
    size = (184, 116) if ice else (244, 146)
    width, height = size
    origin = (width // 2, height - 35)
    timing = (35, 40, 45, 55, 60, 65, 70, 75, 80, 85)
    shades = ("#13364d", "#46a9d2", "#dbfcff", "#86d4f3") if ice else ("#120b1c", "#9c173a", "#ff4a61", "#f59999")
    strip = Image.new("RGBA", (width * len(timing), height))
    for i in range(len(timing)):
        frame = Image.new("RGBA", size)
        draw = ImageDraw.Draw(frame)
        radius = round((width / 2 - 9) * (.70, .83, .94, 1, .98, .93)[min(i, 5)])
        if not ice and 0 < i < 6:
            # Dark eclipse disc and red corona frame the larger crescent.
            x, y = origin[0], origin[1] - 40
            r = (27, 32, 37, 39, 40, 39)[i]
            draw.ellipse((x-r, y-r, x+r, y+r), outline="#61152f", width=2)
            draw.ellipse((x-r+1, y-r+1, x+r-1, y+r-1), fill=(23, 7, 22, 175), outline="#e83b55")
            draw.arc((x-r-2, y-r-2, x+r+2, y+r+2), 194, 337, fill="#ff726f")
        if i <= 5:
            thick = ((12, 22, 25, 19, 10, 4) if ice else (21, 35, 40, 37, 21, 8))[i]
            crescent(draw, origin, i, radius, thick, shades)
        soul_wisps(draw, origin, i, radius, ice)
        strip.paste(frame, (width * i, 0))
    name = weapon_id + "-" + skill
    strip.save(folder / (name + ".png"))
    write_json(folder / (name + ".json"), {
        "frameSize": {"width": width, "height": height}, "columns": len(timing),
        "playback": "once", "facing": "right", "rows": [{"origin": point(origin), "frames": [
            {"x": i * width, "y": 0, "w": width, "h": height, "durationMs": ms} for i, ms in enumerate(timing)]}],
    })
    return {skill: {"file": name + ".png", "metadata": name + ".json", "playback": "once"}}


def build(weapon_id, kit, name):
    folder = REAPER / "weapons" / weapon_id
    filename = weapon_id + ".png"
    art = rgba(folder / filename)
    pivot = scythe_pivot(art)
    width, height = (kit["frameSize"][axis] for axis in ("width", "height"))
    overlays = {}
    for action, clip in kit["clips"].items():
        bare = rgba(REAPER / "modular" / kit["bodySheetPattern"].format(action=action))
        cuff = rgba(REAPER / "modular" / kit["equippedBodySheetPattern"].format(action=action))
        overlay = Image.new("RGBA", cuff.size)
        for row, facing in enumerate(kit["rowOrder"]):
            for index, grip in enumerate(kit["frames"][facing][action]):
                x, y = index * width, row * height
                box = (x, y, x + width, y + height)
                try:
                    layer = equip(art, pivot, grip, cuff.crop(box), bare.crop(box), facing)
                    if not layer.getbbox():
                        raise ValueError("Empty layer")
                except (AssertionError, ValueError) as error:
                    raise ValueError(f"{name} {action} {facing} frame {index}: {error}") from error
                overlay.paste(layer, (x, y))
        sheet = f"{action}-main-4dir.png"
        overlay.save(folder / sheet)
        overlays[action] = {**clip, "files": {"main": sheet}}
    effects = weapon_effect(folder, weapon_id) if weapon_id in WEAPONS[-2:] else {}
    write_json(folder / "weapon.json", {
        "id": weapon_id, "class": "reaper", "name": name, "art": {"main": filename},
        "frameSize": kit["frameSize"], "rowOrder": kit["rowOrder"], "groundAnchor": kit["groundAnchor"],
        "sockets": {"main": {"gripPivot": point(pivot)}}, "overlays": overlays, "effects": effects,
    })
    scythe_icon(art).save(ROOT / "assets/ui/items" / filename)


if __name__ == "__main__":
    manifest = json.loads((REAPER / "modular/animation-and-equipment.json").read_bytes())
    items = json.loads((ROOT / "src/sim/equipment.config.json").read_bytes())
    for item in WEAPONS:
        build(item, manifest, items[item]["name"])
        print(item)
