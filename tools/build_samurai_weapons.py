"""Bake the alternate Samurai weapons against the current four-direction kit."""
import argparse
import json
import math
from pathlib import Path
import random

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SAMURAI = ROOT / "assets/characters/samurai"
ITEMS = ROOT / "assets/ui/items"
STYLES = {
    "lacquered-practice-katana": (30, 29),
    "folded-iron-uchigatana": (32, 30),
    "twin-edge-wakizashi-blade": (32, 23),
    "sunscar-tempered-tachi": (37, 32),
    "rime-edged-nodachi": (42, 33),
    "crimson-iaido-muramasa": (35, 32),
}
HANDS = ("main", "offhand")
SCALE = 3


def rgba(path):
    with Image.open(path) as image:
        return image.convert("RGBA")


def opaque(image, threshold=112):
    image.putalpha(image.getchannel("A").point(lambda value: 255 if value >= threshold else 0))
    return image


def alpha_trim(image):
    return image.crop(image.getchannel("A").getbbox())


def point(xy):
    return dict(zip(("x", "y"), xy, strict=True))


def pair(value):
    return value["x"], value["y"]


def geometry(image):
    grip_x = 4
    grip_rows = [y for y in range(image.height) if image.getpixel((grip_x, y))[3]]
    tip_x = image.getchannel("A").getbbox()[2] - 1
    tip_rows = [y for y in range(image.height) if image.getpixel((tip_x, y))[3]]
    return {"gripPivot": point((grip_x, grip_rows[(len(grip_rows) - 1) // 2])),
            "activeOrigin": point((tip_x, tip_rows[len(tip_rows) // 2]))}


def draw_on_pose(sword, pivot, rotation, grip, body, hand, masked, flipped, dropped):
    width, height = body.size
    tx, ty = grip
    px, py = pivot
    c, s = math.cos(rotation), math.sin(rotation)
    side = -1 if flipped else 1
    # Mirror the perpendicular axis around the grip in the same facings as the base kit.
    coefficients = (c, s, SCALE * (px - c * tx - s * ty),
                    -side * s, side * c, SCALE * (py + side * (s * tx - c * ty)))
    image = sword.transform((width * SCALE, height * SCALE), Image.Transform.AFFINE, coefficients,
                            resample=Image.Resampling.NEAREST)
    layer = opaque(image.resize(body.size, Image.Resampling.BOX))
    if masked:
        layer.paste((0, 0, 0, 0), mask=body.getchannel("A"))
    if not dropped:
        draw = ImageDraw.Draw(layer)
        draw.rectangle((tx - 1, ty - 2, tx + 1, ty + 1), fill="#211b26")
        draw.line((tx - 1, ty - 1, tx + 1, ty - 1), fill="#665a5a" if hand == "main" else "#595565")
        draw.point((tx, ty - 2), fill="#a28a81")
    return layer


def anchor(socket, template, rotation, flipped):
    if socket["grip"]:
        return pair(socket["grip"])
    x, y = pair(socket["tip"])
    px, py = pair(template["pivot"])
    tip_x, tip_y = pair(template["tip"])
    dx, dy = tip_x - px, (tip_y - py) * (-1 if flipped else 1)
    return (x - round(dx * math.cos(rotation) - dy * math.sin(rotation)),
            y - round(dx * math.sin(rotation) + dy * math.cos(rotation)))


def item_icon(art, crossed):
    canvas = Image.new("RGBA", (32, 32))
    designs = [(art["main"], 40, 35, (16, 16))]
    if crossed:
        designs = [(art["offhand"], -46, 26, (16, 17)), (art["main"], 41, 35, (16, 16))]
    for sword, angle, length, center in designs:
        size = (length * SCALE, round(sword.height * length * SCALE / sword.width))
        large = sword.resize(size, Image.Resampling.NEAREST)
        turn = large.rotate(angle, resample=Image.Resampling.NEAREST, expand=True)
        icon = alpha_trim(opaque(turn.resize((round(turn.width / SCALE), round(turn.height / SCALE)),
                                             Image.Resampling.BOX)))
        bordered = Image.new("RGBA", (icon.width + 2, icon.height + 2))
        bordered.alpha_composite(icon, (1, 1))
        outline = Image.new("RGBA", bordered.size, "#0b0810")
        outline.putalpha(bordered.getchannel("A").filter(ImageFilter.MaxFilter(3)))
        outline.alpha_composite(bordered)
        canvas.alpha_composite(outline, (center[0] - outline.width // 2, center[1] - outline.height // 2))
    return canvas


def frost_triple(time, size, hit_offsets):
    frame = Image.new("RGBA", size)
    draw = ImageDraw.Draw(frame)
    # Three cuts on distinct diagonals, progressively scattering frost about the area.
    cuts = (
        ((8, 49), (58, 40), (137, 21)),
        ((13, 20), (68, 36), (137, 57)),
        ((5, 43), (73, 35), (140, 45)),
    )
    for n, (hit, (left, middle, right)) in enumerate(zip(hit_offsets, cuts, strict=True)):
        age = time - hit
        if age < 0:
            continue
        x, y = middle
        if age < 120:
            depth = 7 if age < 35 else 3
            draw.polygon((left, (x - 12, y - depth), right, (x + 8, y + depth)), fill="#173752")
            draw.polygon((left, (x - 11, y - depth + 2), right, (x + 9, y + depth - 1)), fill="#76dbfd")
            highlight = "#f3ffff" if age < 65 else "#a6defb"
            draw.line((left, middle, right), fill=highlight, width=2 if age < 35 else 1)
            if age < 65:
                draw.line(((x - 7, y + 9), (x + 4, y - 9)), fill=highlight)
        rng = random.Random(275 + n)
        for grain in range(21):
            spawn = rng.randrange(20)
            drift = rng.choice((-1, 1))
            speed = rng.uniform(.018, .09)
            life = rng.randrange(115, 270)
            px = rng.randrange(25, 118)
            py = rng.randrange(27, 52)
            if not spawn <= age < life:
                continue
            px += round(drift * age * speed)
            py += round(age * .065) - rng.randrange(4)
            tone = "#dff9ff" if age < 110 else "#84cdec" if age < 195 else "#426d9c"
            draw.point((px, py), fill=tone)
            if grain % 3 == 0 and age < 155:
                draw.polygon(((px - 2, py), (px, py - 2), (px + 2, py), (px, py + 2)), fill=tone)
                draw.point((px, py), fill="#fff")
    return frame


def crimson_cut(time, size, hit_offsets):
    frame = Image.new("RGBA", size)
    draw = ImageDraw.Draw(frame)
    cy = 39
    for n, hit in enumerate(hit_offsets):
        age = time - hit
        if not 0 <= age < 115:
            continue
        left, right = (18, 182) if age < 35 else (5, 195)
        y = cy + (-4, 4, 0)[n]
        thickness = 8 if age < 35 else 4
        draw.polygon(((left, y + 3), (56, y - thickness - 3), (113, y - thickness),
                      (right, y - 4), (right - 19, y + 2), (102, y + thickness + 3),
                      (48, y + thickness)), fill="#140c16")
        draw.polygon(((left + 2, y + 1), (70, y - thickness), (right, y - 4),
                      (right - 27, y + 1), (67, y + thickness - 1)), fill="#59102a")
        draw.polygon(((left + 4, y + 2), (65, y - 2), (right - 5, y - 4), (130, y), (68, y + 2)),
                     fill="#d91d46")
        draw.line(((left + 15, y + 1), (85, y - 1), (right - 24, y - 3)),
                  fill="#ffd2ca" if age < 35 else "#fb5e67", width=2 if n == 2 and age < 35 else 1)
        for offset in (12, 21, 33, 49):
            draw.line((left + offset, y - 4, left + offset - 6, y - 7 - n), fill="#090810")
    rng = random.Random(303)
    for n in range(39):
        spawn = hit_offsets[n % 3]
        age = time - spawn
        x = rng.randrange(34, 161)
        y = rng.randrange(25, 53)
        vx, vy = rng.uniform(-.085, .085), rng.uniform(-.075, .08)
        life = rng.randrange(105, 225)
        if not 0 <= age < life:
            continue
        x += round(vx * age)
        y += round(vy * age)
        tone = "#ff4158" if age < 110 else "#a32142" if age < 170 else "#581631"
        draw.point((x, y), fill=tone)
        if n % 3 == 0 and age < 175:
            draw.polygon(((x - 2, y + 1), (x - 1, y - 1), (x + 1, y - 2), (x + 2, y), (x, y + 2)), fill=tone)
            if age < 110:
                draw.point((x, y), fill="#ffa1a6")
    return frame


def slash_effect(folder, weapon_id, kit):
    ice = weapon_id == "rime-edged-nodachi"
    skill = "triple-slash" if ice else "crimson-iaido"
    render, (width, height), origin = (frost_triple, (146, 86), (73, 49)) if ice else (crimson_cut, (200, 82), (100, 39))
    clip = kit["clips"][skill]
    first = clip["impactIndices"][0]
    hit_offsets = tuple(sum(clip["durationMs"][first:index]) for index in clip["impactIndices"])
    # Split the timeline at each hit so changes in authored clip timing keep the atlas in sync.
    step = (35, 65) if ice else (35,)
    span = hit_offsets[-1] + (260 if ice else 210)
    tail = range(hit_offsets[-1] + 100, span, 40) if ice else (hit_offsets[-1] + 90, hit_offsets[-1] + 145)
    times = sorted({0, span, *hit_offsets, *(hit + offset for hit in hit_offsets for offset in step),
                    *tail})
    timing = [end - start for start, end in zip(times, times[1:])]
    strip = Image.new("RGBA", (width * len(timing), height))
    for index, time in enumerate(times[:-1]):
        frame = render(time, (width, height), hit_offsets)
        strip.paste(frame, (index * width, 0))
    name = f"{weapon_id}-{skill}"
    strip.save(folder / (name + ".png"))
    metadata = {"frameSize": {"width": width, "height": height}, "columns": len(timing), "playback": "once",
                "facing": "right", "hitOffsetsMs": hit_offsets, "rows": [{"origin": point(origin), "frames": [
                    {"x": i * width, "y": 0, "w": width, "h": height, "durationMs": ms}
                    for i, ms in enumerate(timing)]}]}
    write_json(folder / (name + ".json"), metadata)
    return {skill: {"file": name + ".png", "metadata": name + ".json", "playback": "once"}}


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


def build(weapon_id, kit, items):
    folder = SAMURAI / "weapons" / weapon_id
    files = dict(zip(HANDS, (weapon_id + ".png", weapon_id + "-offhand.png"), strict=True))
    art = {hand: rgba(folder / file) for hand, file in files.items()}
    specs = {hand: geometry(sword) for hand, sword in art.items()}
    high_res = {hand: sword.resize((sword.width * SCALE, sword.height * SCALE), Image.Resampling.NEAREST)
                for hand, sword in art.items()}
    width, height = (kit["frameSize"][axis] for axis in ("width", "height"))
    overlays = {}
    for action, clip in kit["clips"].items():
        body = rgba(SAMURAI / "modular" / kit["bodySheetPattern"].format(action=action))
        layers = {hand: Image.new("RGBA", body.size) for hand in HANDS}
        for row, facing in enumerate(kit["rowOrder"]):
            for index, sockets in enumerate(clip["sockets"][facing]):
                x, y = index * width, row * height
                cell = body.crop((x, y, x + width, y + height))
                mirrored = sockets["artFacing"] in ("sw", "nw")
                for hand in HANDS:
                    slot = "off" if hand == "offhand" else hand
                    socket = sockets[slot]
                    rotation = math.radians(socket["rotationDeg"])
                    dropped = socket["weaponDropped"]
                    grip = anchor(socket, kit["weapon"][slot], rotation, mirrored)
                    masked = sockets["artFacing"] in ("nw", "ne") and not dropped and socket["depth"] != "front"
                    layer = draw_on_pose(high_res[hand], pair(specs[hand]["gripPivot"]), rotation, grip,
                                         cell, hand, masked, mirrored, dropped)
                    if not layer.getbbox():
                        raise ValueError(f"Empty layer for {weapon_id} {action} {facing} {index} {hand}")
                    layers[hand].paste(layer, (x, y))
        names = {hand: f"{action}-{hand}-4dir.png" for hand in HANDS}
        for hand, layer in layers.items():
            layer.save(folder / names[hand])
        overlays[action] = {"framesPerDirection": clip["framesPerDirection"],
                            "durationMs": clip["durationMs"], "playback": clip["playback"], "files": names}
    effects = {}
    if weapon_id in ("rime-edged-nodachi", "crimson-iaido-muramasa"):
        effects = slash_effect(folder, weapon_id, kit)
    write_json(folder / "weapon.json", {
        "id": weapon_id, "name": items[weapon_id]["name"], "class": "samurai", "art": files,
        "frameSize": kit["frameSize"], "rowOrder": kit["rowOrder"], "groundAnchor": kit["groundAnchor"],
        "sockets": specs, "overlays": overlays, "effects": effects,
    })
    item_icon(art, crossed=weapon_id == "twin-edge-wakizashi-blade").save(ITEMS / (weapon_id + ".png"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--effects-only", action="store_true", help="rebuild only the two weapon VFX and their metadata")
    args = parser.parse_args()
    kit = json.loads((SAMURAI / "modular/animation-and-equipment.json").read_bytes())
    if args.effects_only:
        for weapon_id in tuple(STYLES)[-2:]:
            folder = SAMURAI / "weapons" / weapon_id
            path = folder / "weapon.json"
            weapon = json.loads(path.read_bytes())
            weapon["effects"] = slash_effect(folder, weapon_id, kit)
            write_json(path, weapon)
        return
    items = json.loads((ROOT / "src/sim/equipment.config.json").read_bytes())
    for weapon_id in STYLES:
        build(weapon_id, kit, items)
        print(weapon_id)


if __name__ == "__main__":
    main()
