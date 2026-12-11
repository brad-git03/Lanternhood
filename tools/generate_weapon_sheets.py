"""Build four-direction weapon sheets for any character class from its single weapon PNG.

Every frame's grip (position, clockwise angle, flipX, behindBody) comes from the class's
own animation data, so new weapon art lands at exactly the same angles and positions.

    python tools/generate_weapon_sheets.py bard                 # rebuild the in-game Bard sheets
    python tools/generate_weapon_sheets.py bard --weapon frost-lute   # a saved named weapon
    python tools/generate_weapon_sheets.py wizard --describe    # class data + saved weapons, as JSON

Classes:
- Bard and Rogue use prebaked hand-gear sheets in game, so their default weapon is rebuilt
  in the kit folder.
- Lantern Warden, Crimson Knight, Wizard, Priest and Miner rotate their weapon PNG at runtime.
  Their default needs no sheets; named weapons still get reference sheets.

Named weapons live in assets/characters/<class>/weapons/<id>/ with a weapon.json, their art
(the same size as the class's default weapon) and their generated sheets. Body and cuff sheets
are never touched.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
CELL = 48
# Bard picking-hand bob per frame index, matching tools/build_rogue_bard_assets.py.
STRUM_BOB = [0, -1, 0, 1, 0, -1, 0]
KITS = {
    "lantern-warden": {"label": "Lantern Warden", "source": "grips"},
    "crimson-knight": {"label": "Crimson Knight", "source": "grips"},
    "wizard": {"label": "Wizard", "source": "manifest"},
    "priest": {"label": "Priest", "source": "manifest"},
    "bard": {"label": "Bard", "source": "manifest"},
    "rogue": {"label": "Rogue", "source": "manifest"},
    "miner": {"label": "Miner", "source": "manifest"},
}
SLOT_LABELS = {"main": "Main hand", "offhand": "Off hand"}


def rel(path: Path) -> str:
    return path.resolve().relative_to(ROOT).as_posix()


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def norm_grip(grip):
    if grip is None:
        return {"x": 24, "y": 38, "angleDegrees": 0, "flipX": False, "visible": False, "behindBody": False}
    return {"x": grip["x"], "y": grip["y"], "angleDegrees": grip["angleDegrees"],
            "flipX": bool(grip.get("flipX")), "visible": grip.get("visible", True) is not False,
            "behindBody": bool(grip.get("behindBody"))}


def image_size(path: Path):
    with Image.open(path) as image:
        return image.size


def kit_folder(kind):
    return ROOT / "assets" / "characters" / kind / "modular"


def weapons_folder(kind):
    return ROOT / "assets" / "characters" / kind / "weapons"


def describe(kind):
    """Normalise a class's weapon data into one shape the generator and the editor share."""
    folder = kit_folder(kind)
    clips, body, grips, slots, strum, outputs = {}, {}, {}, {}, None, None
    if KITS[kind]["source"] == "manifest":
        m = read_json(folder / "animation-and-equipment.json")
        rows = m["rowOrder"]
        prebaked = "weaponOverlaySheetPattern" in m
        for slot, d in (m.get("weapons") or {"main": m["weapon"]}).items():
            origin = d.get("spellOrigin") or d.get("strikeTip")
            width, height = image_size(folder / d["file"])
            slots[slot] = {"label": SLOT_LABELS.get(slot, slot), "file": rel(folder / d["file"]),
                           "width": width, "height": height, "pivot": d["cuffPivot"], "origin": origin}
            frames = m["frames"] if slot == "main" else m["offhandFrames"]
            grips[slot] = {direction: {action: [norm_grip(g) for g in frames[direction][action]]
                                       for action in m["clips"]} for direction in rows}
        for action, clip in m["clips"].items():
            clips[action] = clip["framesPerDirection"]
            body[action] = rel(folder / m["equippedBodySheetPattern"].format(action=action))
        if kind == "bard":
            poses = read_json(ROOT / "assets/characters/bard/source/strum-poses.json")
            strum = {}
            for direction in rows:
                base = "se" if direction in ("se", "sw") else "ne"
                strum[direction] = {action: [bool(p) for p in poses[base][action]] for action in m["clips"]}
        if prebaked:
            outputs = {"combined": m["weaponOverlaySheetPattern"], **m.get("weaponOverlaySlots", {})}
    else:
        g = read_json(folder / "weapon-grips.json")
        rows = g["rowOrder"]
        prebaked = False
        t = g["weaponTemplate"]
        width, height = image_size(folder / t["file"])
        slots["main"] = {"label": "Sword", "file": rel(folder / t["file"]), "width": width, "height": height,
                         "pivot": t["pivot"], "origin": None}
        grips["main"] = {direction: {action: [norm_grip(x) for x in g["frames"][direction][action]]
                                     for action in g["frames"][direction]} for direction in rows}
        for action, frames in g["frames"][rows[0]].items():
            clips[action] = len(frames)
            body[action] = rel(folder / g["bodySheetPattern"].format(action=action))
        skills = folder / "skills" / "skill-animations.json"
        if skills.exists():
            s = read_json(skills)
            for action, clip in s["clips"].items():
                clips[action] = len(clip["durationMs"])
                body[action] = rel(skills.parent / clip["bodySheet"])
                for direction in rows:
                    grips["main"][direction][action] = [norm_grip(f.get("sword")) for f in clip["frames"][direction]]
    return {"id": kind, "label": KITS[kind]["label"], "prebaked": prebaked, "rowOrder": rows, "clips": clips,
            "bodySheets": body, "slots": slots, "grips": grips, "strum": strum, "strumBob": STRUM_BOB,
            "outputs": outputs}


def sheet_names(desc, weapon_id):
    """Combined sheet file per action (relative to ROOT), or None when nothing is generated."""
    if weapon_id == "default":
        if not desc["prebaked"]:
            return None
        folder = kit_folder(desc["id"])
        return {a: rel(folder / desc["outputs"]["combined"].format(action=a)) for a in desc["clips"]}
    folder = weapons_folder(desc["id"]) / weapon_id
    pattern = desc["outputs"]["combined"] if desc["prebaked"] else f"{weapon_id}-{{action}}-4dir.png"
    return {a: rel(folder / pattern.format(action=a)) for a in desc["clips"]}


def list_weapons(desc):
    weapons = [{"id": "default", "name": "Default", "art": {s: v["file"] for s, v in desc["slots"].items()},
                "sheets": sheet_names(desc, "default")}]
    folder = weapons_folder(desc["id"])
    if folder.exists():
        for meta_path in sorted(folder.glob("*/weapon.json")):
            meta = read_json(meta_path)
            weapon_id = meta_path.parent.name
            weapons.append({"id": weapon_id, "name": meta.get("name", weapon_id), "updatedAt": meta.get("updatedAt"),
                            "art": {s: rel(meta_path.parent / f) for s, f in meta["art"].items()},
                            "sheets": sheet_names(desc, weapon_id)})
    in_game = "default"
    marker = folder / "in-game.json"
    if marker.exists():
        in_game = read_json(marker).get("id", "default")
    return weapons, in_game


# ---------- rendering ----------
def canvas(width=CELL, height=CELL):
    return Image.new("RGBA", (width, height))


def draw_grip(draw, x, y):
    draw.point((x - 1, y + 1), fill="#563640")
    draw.line((x - 1, y, x + 1, y), fill="#ad765e")
    draw.line((x, y, x + 1, y), fill="#e3b899")
    draw.point((x, y - 1), fill="#f2c39e")


def xy(point):
    return (point["x"], point["y"])


def transformed_point(point, pivot, grip):
    dx, dy = point[0] - pivot[0], point[1] - pivot[1]
    if grip["flipX"]:
        dx = -dx
    angle = math.radians(grip["angleDegrees"])
    return (grip["x"] + round(dx * math.cos(angle) - dy * math.sin(angle)),
            grip["y"] + round(dx * math.sin(angle) + dy * math.cos(angle)))


def place_weapon(weapon, pivot, grip, cuff, warnings, label, strum_origin=None, strum=0):
    """Rotate the weapon about its pivot onto a 48 x 48 cell, like the original kit builder."""
    if not grip["visible"]:
        return canvas()
    pid_x, pid_y = pivot
    if grip["flipX"]:
        weapon = weapon.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        pid_x = weapon.width - 1 - pid_x
    pad = max(80, 2 * (max(weapon.size) + 8))
    center = pad // 2
    padded = canvas(pad, pad)
    padded.alpha_composite(weapon, (center - pid_x, center - pid_y))
    rotated = padded.rotate(-grip["angleDegrees"], Image.Resampling.NEAREST,
                            center=(center + 0.5, center + 0.5))
    offset_x, offset_y = grip["x"] - center, grip["y"] - center
    box = rotated.getbbox()
    if box:
        left, top, right, bottom = box
        if left + offset_x < 0 or top + offset_y < 0 or right + offset_x > CELL or bottom + offset_y > CELL:
            warnings.append(f"{label}: weapon pokes outside the 48 x 48 cell and is clipped")
    output = canvas()
    output.alpha_composite(rotated.crop((-offset_x, -offset_y, -offset_x + CELL, -offset_y + CELL)))
    if strum_origin is not None:
        point = (strum_origin[0], strum_origin[1] + strum)
        draw_grip(ImageDraw.Draw(output), *transformed_point(point, pivot, grip))
    if grip["behindBody"]:
        visible = ImageChops.multiply(output.getchannel("A"), ImageChops.invert(cuff.getchannel("A")))
        output.putalpha(visible)
    return output


def render(desc, art):
    """art: slot -> RGBA image. Returns ({action: {"combined": sheet, slot: sheet}}, warnings)."""
    rows, slots, warnings, sheets = desc["rowOrder"], list(desc["slots"]), [], {}
    for action, count in desc["clips"].items():
        body = Image.open(ROOT / desc["bodySheets"][action]).convert("RGBA")
        out = {name: canvas(count * CELL, CELL * len(rows)) for name in ["combined", *slots]}
        for r, direction in enumerate(rows):
            for i in range(count):
                cuff = body.crop((i * CELL, r * CELL, (i + 1) * CELL, (r + 1) * CELL))
                layers = {}
                for slot in slots:
                    grip = desc["grips"][slot][direction][action][i]
                    info = desc["slots"][slot]
                    strum_origin, bob = None, 0
                    if desc["strum"] and grip["visible"] and desc["strum"][direction][action][i]:
                        strum_origin, bob = xy(info["origin"]), STRUM_BOB[i] if action != "idle" else 0
                    layers[slot] = place_weapon(art[slot], xy(info["pivot"]), grip, cuff, warnings,
                                                f"{direction} {action} frame {i + 1} ({slot})", strum_origin, bob)
                combined = canvas()
                order = sorted(reversed(slots), key=lambda slot: not desc["grips"][slot][direction][action][i]["behindBody"])
                for slot in order:
                    combined = Image.alpha_composite(combined, layers[slot])
                out["combined"].paste(combined, (i * CELL, r * CELL))
                for slot in slots:
                    out[slot].paste(layers[slot], (i * CELL, r * CELL))
        sheets[action] = out
    if not desc["prebaked"]:
        # Runtime classes draw the weapon unclipped in game; only the reference sheets crop it.
        warnings = []
    return sheets, warnings


def generate(kind, weapon_id="default", out_dir=None):
    desc = describe(kind)
    weapons, _ = list_weapons(desc)
    weapon = next((w for w in weapons if w["id"] == weapon_id), None)
    if weapon is None:
        sys.exit(f"No saved weapon '{weapon_id}' for {kind}")
    names = sheet_names(desc, weapon_id)
    if names is None:
        return [], [], f"{desc['label']} rotates its weapon at runtime, so the default needs no sheets."
    art = {}
    for slot, info in desc["slots"].items():
        image = Image.open(ROOT / weapon["art"][slot]).convert("RGBA")
        if image.size != (info["width"], info["height"]):
            sys.exit(f"{weapon['art'][slot]} is {image.width} x {image.height}; it must stay "
                     f"{info['width']} x {info['height']} so the grip point lines up.")
        art[slot] = image
    sheets, warnings = render(desc, art)
    written = []
    for action, path in names.items():
        target = Path(out_dir) / Path(path).name if out_dir else ROOT / path
        target.parent.mkdir(parents=True, exist_ok=True)
        targets = {"combined": target}
        if desc["prebaked"]:  # per-slot sheets (Rogue) sit beside the combined one
            for slot, pattern in desc["outputs"].items():
                if slot != "combined":
                    targets[slot] = target.parent / pattern.format(action=action)
        for name, file in targets.items():
            sheets[action][name].save(file)
            written.append(rel(file) if not out_dir else file.name)
    if kind == "bard" and out_dir is None:
        from build_character_outlines import GEAR, build_character

        build_character(kind, GEAR[kind])
    return written, warnings, None


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("kit", choices=list(KITS))
    parser.add_argument("--weapon", default="default", help="saved weapon id (folder name); default: in-game art")
    parser.add_argument("--describe", action="store_true", help="print class data and saved weapons as JSON")
    parser.add_argument("--out", help="write sheets here instead (for comparison)")
    parser.add_argument("--json", action="store_true", help="print a JSON summary")
    args = parser.parse_args()
    if args.describe:
        desc = describe(args.kit)
        weapons, in_game = list_weapons(desc)
        print(json.dumps({"kit": desc, "weapons": weapons, "inGame": in_game}))
        return
    written, warnings, note = generate(args.kit, args.weapon, args.out)
    if args.json:
        print(json.dumps({"kit": args.kit, "weapon": args.weapon, "written": written, "warnings": warnings, "note": note}))
    else:
        for line in warnings:
            print("warning:", line)
        print(note or f"{args.kit}/{args.weapon}: wrote {len(written)} sheets")


if __name__ == "__main__":
    main()
