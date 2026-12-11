"""Render the current equipped character kit as a four-direction GIF."""

import argparse
from bisect import bisect_right
from io import BytesIO
from itertools import accumulate
import json
import math

from PIL import Image, ImageDraw

from generate_weapon_sheets import ROOT, norm_grip, place_weapon

SUPPORTED = ("rogue", "wizard", "priest")
ROGUE_HITS = {"attack": "slash", "backstab": "backstab", "twin-strike": "twin-strike"}
CASTER_SKILLS = {
    "wizard": ("firebolt", "storm-rain", "arcane-ward"),
    "priest": ("mend", "radiant-bolt", "sanctuary"),
}
TILE_WIDTH, TILE_HEIGHT = 64, 32


def project(ground, gx, gy):
    return (round(ground[0] + (gx - gy) * TILE_WIDTH / 2),
            round(ground[1] + (gx + gy) * TILE_HEIGHT / 2))


def diamond(center):
    x, y = center
    w, h = TILE_WIDTH // 2, TILE_HEIGHT // 2
    return [(x - w, y), (x, y - h), (x + w, y), (x, y + h)]


def draw_grid(scene, anchor):
    draw = ImageDraw.Draw(scene)
    for gx in range(-9, 10):
        for gy in range(-9, 10):
            draw.polygon(diamond(project(anchor, gx, gy)), outline="#313c4f")


def effect_frames(sprite, spec, prefix="skills/"):
    size = spec.get("frameSize") or {"width": spec["frameWidth"], "height": spec["frameHeight"]}
    width, height = size["width"], size["height"]
    sheet = sprite(prefix + spec["file"])
    columns = sheet.width // width
    frames = []
    for index in range(spec["frameCount"]):
        x, y = index % columns * width, index // columns * height
        frames.append(sheet.crop((x, y, x + width, y + height)))
    origin = tuple(spec["origin"][axis] for axis in ("x", "y"))
    return frames, origin, [spec["frameMs"]] * len(frames)


def atlas_frames(sprite, spec):
    sheet = sprite("skills/" + spec["image"])
    row = spec["rows"][0]
    clips = row["frames"]
    frames = [sheet.crop((p["x"], p["y"], p["x"] + p["w"], p["y"] + p["h"])) for p in clips]
    return frames, (row["origin"]["x"], row["origin"]["y"]), [p["durationMs"] for p in clips]


def effect_length(effect):
    return sum(effect[2])


def blit(scene, effect, age, position, flip=False, loop=False, scale=1):
    if age < 0 or (not loop and age >= effect_length(effect)):
        return
    frames, (ox, oy), durations = effect
    frame = frames[bisect_right(list(accumulate(durations)), age % sum(durations))]
    if flip:
        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        ox = frame.width - 1 - ox
    if scale != 1:
        frame = frame.resize((round(frame.width * scale), round(frame.height * scale)), Image.Resampling.NEAREST)
    x, y = position
    scene.alpha_composite(frame, (round(x - ox * scale), round(y - oy * scale)))


def cue(definition, index):
    return sum(definition["durationMs"][:index])


def spell_origin(kit, facing, release_index, origin):
    grip = kit["frames"][facing]["cast"][release_index]
    weapon = kit["weapon"]
    x = weapon["spellOrigin"]["x"] - weapon["cuffPivot"]["x"]
    y = weapon["spellOrigin"]["y"] - weapon["cuffPivot"]["y"]
    if grip.get("flipX"):
        x = -x
    angle = math.radians(grip["angleDegrees"])
    return (origin[0] + grip["x"] + x * math.cos(angle) - y * math.sin(angle),
            origin[1] + grip["y"] + x * math.sin(angle) + y * math.cos(angle))


def show_rogue_fx(scene, effects, action, definition, time, ground, target, left):
    if action in ROGUE_HITS:
        for index in definition.get("impactIndices", [definition["impactIndex"]]):
            blit(scene, effects[ROGUE_HITS[action]], time - cue(definition, index), (target[0], target[1] - 15), left)
    elif action == "fan-of-knives":
        blit(scene, effects[action], time - cue(definition, definition["impactIndex"]), ground, scale=.55)
    elif action == "evasion":
        blit(scene, effects[action], time - 160, (ground[0], ground[1] - 4))


def show_caster_fx(scene, effects, spec, action, definition, time, ground, target, initial, left):
    shield = action in ("arcane-ward", "sanctuary")
    age = time - (160 if shield else cue(definition, definition["releaseIndex"]))
    if age < 0:
        return
    if shield:
        if action == "sanctuary":
            blit(scene, effects["field"], age, ground)
        if age < spec["holdMs"]:
            image = effects["barrier" if action == "arcane-ward" else "shield"]
            blit(scene, image, age, ground, loop=True, scale=.65)
        return
    if action == "storm-rain":
        span = spec["warningMs"] + spec["fallMs"] + 2 * spec["volleyIntervalMs"] + 170
        if age < span:
            blit(scene, effects["circle"], age, target, loop=True, scale=.87)
        for volley, offsets in enumerate(spec["volleys"]):
            for u, v, delay in offsets:
                fall = age - spec["warningMs"] - volley * spec["volleyIntervalMs"] - delay
                x, y = project(target, u, v)
                if 0 <= fall < spec["fallMs"]:
                    height = spec["fallHeightPx"] * (1 - fall / spec["fallMs"])
                    blit(scene, effects["hail"], fall, (x + height * .25, y - height), loop=True)
                else:
                    blit(scene, effects["impact"], fall - spec["fallMs"], (x, y), scale=.65)
        return

    travel = spec.get("travelMs", 260)
    aimed = (target[0], target[1] - 14)
    if age < travel:
        phase = age / travel
        position = tuple(start + (end - start) * phase for start, end in zip(initial, aimed))
        blit(scene, effects.get("projectile") or effects["mote"], age, position, left, loop=True)
    elif action == "mend":
        blit(scene, effects["heal"], age - travel, target, scale=.8)
    elif "impact" in effects:
        blit(scene, effects["impact"], age - travel, aimed)
    if action == "radiant-bolt":
        cross = spec["targetMark"]
        blit(scene, effects["targetMark"], age + cross["startIndex"] * cross["frameMs"],
             (target[0], target[1] - cross["heightAboveGroundPx"] * .55))


def render_preview(folder, character, pending=None):
    pending = pending or {}

    def read(path):
        return pending[path] if path in pending else path.read_bytes()

    def sprite(filename):
        with Image.open(BytesIO(read(folder / filename))) as image:
            return image.convert("RGBA")

    kit = json.loads(read(folder / "animation-and-equipment.json"))
    width, height = (kit["frameSize"][axis] for axis in ("width", "height"))
    x_anchor, y_anchor = (kit["groundAnchor"][axis] for axis in ("x", "y"))
    directions = kit["rowOrder"]
    gap, header = 1, 28
    panel_size = (302, 196)
    panel_width, panel_height = panel_size
    canvas_size = (2 * panel_width + gap, 2 * panel_height + gap + header)
    base_range = json.loads((ROOT / "src/sim/char_status.config.json").read_bytes())[character]["base"]["range"]
    combat = json.loads((ROOT / "src/sim/skills.combat.config.json").read_bytes())
    combat_specs = {key.removeprefix(f"{character}-"): value for key, value in combat.items()
                    if key.startswith(f"{character}-")}
    overlay_pattern = kit.get("weaponOverlaySheetPattern")
    weapon = kit["weapon"]
    skill_specs = json.loads(read(folder / "skills/skill-effects.json"))
    scenes = {clip: clip for clip in kit["clips"] if clip != "death"}
    if character == "rogue":
        effects = {name: effect_frames(sprite, spec) for name, spec in skill_specs["effects"].items()}
        fan = json.loads(read(folder / "skills/fan-of-knives.json"))
        effects["fan-of-knives"] = atlas_frames(sprite, fan)
        scenes.update({"fan-of-knives": "attack", "evasion": "idle"})
    else:
        effects = {
            name: {part: effect_frames(sprite, spec) for part, spec in skill_specs[name].items()
                   if isinstance(spec, dict) and "file" in spec}
            for name in CASTER_SKILLS[character]
        }
        effects["cast"] = {"projectile": effect_frames(sprite, kit["projectile"], prefix="")}
        if character == "priest":
            field = json.loads(read(folder / "skills/holy-healing-field.json"))
            effects["sanctuary"]["field"] = effect_frames(
                sprite, {**field, "file": field["image"], "frameMs": 1000 // field["fps"]})
        scenes.update({name: "idle" if name in ("arcane-ward", "sanctuary") else "cast"
                       for name in CASTER_SKILLS[character]})
    scenes["death"] = "death"
    with Image.open(ROOT / "assets/monsters/crypt-skeleton/crypt-skeleton-idle-4dir.png") as image:
        enemies = [image.crop((0, row * 48, 48, (row + 1) * 48)).convert("RGBA")
                   for row in range(len(directions))]
    if character == "priest":
        idle = sprite(kit["bodySheetPattern"].format(action="idle"))
        allies = [idle.crop((0, row * height, width, (row + 1) * height)) for row in range(len(directions))]
    if overlay_pattern is None:
        wand = sprite(weapon["file"])
        pivot = tuple(weapon["cuffPivot"][axis] for axis in ("x", "y"))

    frames, durations = [], []
    for action, clip in scenes.items():
        definition = kit["clips"][clip]
        body = sprite(kit["equippedBodySheetPattern"].format(action=clip))
        bare = sprite(kit["bodySheetPattern"].format(action=clip))
        overlay = sprite(overlay_pattern.format(action=clip)) if overlay_pattern else None
        timings = [max(10, round((duration or 760) / 10) * 10) for duration in definition["durationMs"]]
        cues = list(accumulate(timings))
        end = cues[-1]
        if character == "rogue":
            if action in ROGUE_HITS or action == "fan-of-knives":
                hit_cues = definition.get("impactIndices", [definition["impactIndex"]])
                effect = effects[ROGUE_HITS.get(action, action)]
                end = max(end, cue(definition, hit_cues[-1]) + effect_length(effect) + 140)
            elif action == "evasion":
                end = max(end, 160 + effect_length(effects[action]) + 140)
        elif action in effects:
            spec = skill_specs.get(action, {})
            if action in ("arcane-ward", "sanctuary"):
                field = effects[action].get("field")
                end = max(end, 160 + max(spec["holdMs"], effect_length(field) if field else 0) + 120)
            elif action == "storm-rain":
                end = cue(definition, definition["releaseIndex"]) + spec["warningMs"] + spec["fallMs"] + 2 * spec["volleyIntervalMs"] + 480
            else:
                burst = effects[action].get("impact") or effects[action].get("heal")
                end = max(end, cue(definition, definition["releaseIndex"]) + spec.get("travelMs", 260)
                          + (effect_length(burst) if burst else 0) + 120)
        end = math.ceil(end / 10) * 10
        boundaries = {0, end, *cues}
        if action in effects or action in ROGUE_HITS:
            boundaries.update(range(0, end, 40))
        timeline = sorted(boundaries)
        for time, after in zip(timeline, timeline[1:]):
            index = min(len(cues) - 1, bisect_right(cues, time))
            page = Image.new("RGBA", canvas_size, "#171e2b")
            draw = ImageDraw.Draw(page)
            label = skill_specs.get(action, {}).get("name", action.replace("-", " ").title())
            draw.text((9, 5), label, fill="#f1f5fa", font_size=15)
            for panel_index, facing in enumerate(("se", "ne", "sw", "nw")):
                row = directions.index(facing)
                left = (panel_index % 2) * (panel_width + gap)
                top = header + (panel_index // 2) * (panel_height + gap)
                scene = Image.new("RGBA", panel_size, "#21293a")
                flipped = facing in ("sw", "nw")
                dx = -1 if flipped else 1
                dy = -1 if facing in ("nw", "ne") else 1
                ranged = action in ("cast", "firebolt", "radiant-bolt")
                has_target = action in ROGUE_HITS or ranged or action in ("fan-of-knives", "mend", "storm-rain")
                reach = combat_specs.get(action, {}).get("range") or base_range
                if action == "fan-of-knives":
                    reach = 1
                elif action in ("mend", "storm-rain"):
                    reach = 2
                gx = panel_width // 2 - (round(dx * reach * TILE_WIDTH / 4) if has_target and action != "fan-of-knives" else 0)
                gy = 131 - (round(dy * reach * TILE_HEIGHT / 4) if has_target else 0)
                axis = (reach * dx, 0) if dx == dy else (0, reach * dy)
                target = project((gx, gy), *axis)
                draw_grid(scene, (gx, gy))
                x, y = index * width, row * height
                box = (x, y, x + width, y + height)
                grip = norm_grip(kit["frames"][facing][clip][index])
                pose = (body if grip["visible"] else bare).crop(box)
                if grip["visible"]:
                    gear = overlay.crop(box) if overlay else place_weapon(wand, pivot, grip, pose, [], facing)
                    pose.alpha_composite(gear)
                origin = gx - x_anchor, gy - y_anchor
                sprites = [(gy, pose, origin)]
                if has_target:
                    target_sprite = allies[row] if action == "mend" else enemies[(row + 2) % len(directions)]
                    sprites.append((target[1], target_sprite, (target[0] - 24, target[1] - 45)))
                for _, image, position in sorted(sprites, key=lambda entry: entry[0]):
                    scene.alpha_composite(image, position)
                if character == "rogue":
                    show_rogue_fx(scene, effects, action, definition, time, (gx, gy), target, flipped)
                elif action in effects:
                    launch = spell_origin(kit, facing, definition.get("releaseIndex", 0), origin)
                    show_caster_fx(scene, effects[action], skill_specs.get(action, {}), action,
                                   definition, time, (gx, gy), target, launch, flipped)
                page.alpha_composite(scene, (left, top))
                draw.text((left + 8, top + 6), facing.upper(), fill="#c2cfe0")
            frames.append(page.convert("RGB"))
            durations.append(after - time)
    output = BytesIO()
    frames[0].save(output, format="GIF", save_all=True, append_images=frames[1:], duration=durations, loop=0, disposal=2)
    return output.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("character", choices=SUPPORTED)
    args = parser.parse_args()
    root = ROOT / "assets" / "characters" / args.character
    output = root / f"{args.character}-alignment-preview.gif"
    output.write_bytes(render_preview(root / "modular", args.character))
    print(output.relative_to(ROOT))


if __name__ == "__main__":
    main()
