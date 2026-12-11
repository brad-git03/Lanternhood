"""Build the Warden's modular skill sheets from the original Warden kit."""

import json
import math
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw


KIT = Path(__file__).resolve().parents[1] / "assets/characters/lantern-warden/modular"
OUTPUT = KIT / "skills"
CELL = 48
FX_SIZE = (80, 72)
BODY_OFFSET = (16, 12)
AMBER = "#fff0bd"
COPPER = "#df8650"
SLATE = "#78b2b5"


# Each source pose is adjusted around the waist so the boots stay planted.
# East and west directions share motion using the same convention as the kit.
CLIPS = {
    "tempered-strike": {
        "name": "Tempered Strike",
        "durationMs": [90, 120, 210, 80, 100, 140, 100],
        "cue": {"type": "impact", "index": 4},
        "poses": [
            ("idle", 0, 0, 0), ("attack", 1, -1, 1),
            ("attack", 1, -2, -2), ("attack", 1, 1, -1),
            ("attack", 2, 1, 1), ("attack", 3, 1, 0), ("idle", 0, 0, 0),
        ],
    },
    "lantern-guard": {
        "name": "Lantern Guard",
        "durationMs": [70, 90, 200, 100, 140, 90],
        "cue": {"type": "guard-ready", "index": 2},
        "previewBlockIndex": 3,
        "poses": [
            ("idle", 0, 0, 0), ("idle", 0, 0, 1), ("idle", 0, 1, 1),
            ("idle", 0, -1, 2), ("idle", 0, 0, 1), ("idle", 0, 0, 0),
        ],
    },
    "sweeping-cut": {
        "name": "Sweeping Cut",
        "durationMs": [80, 120, 90, 85, 95, 130, 95],
        "cue": {"type": "impact", "index": 3},
        "poses": [
            ("idle", 0, 0, 0), ("idle", 0, -2, 1), ("attack", 1, -1, 2),
            ("attack", 2, 1, 1), ("attack", 3, 1, 0),
            ("attack", 3, 0, 0), ("idle", 0, 0, 0),
        ],
    },
}


def shift_at_height(y, dx, dy):
    weight = min(1, max(0, (42 - y) / 10))
    return round(dx * weight), round(dy * weight)


def pose(sheet, row, index, dx, dy):
    cell = sheet.crop((CELL * index, CELL * row, CELL * (index + 1), CELL * (row + 1)))
    result = Image.new("RGBA", (CELL, CELL))
    # Draw from the boots upward so a compressed row retains the armor above it.
    for y in reversed(range(CELL)):
        offset_x, offset_y = shift_at_height(y, dx, dy)
        if 0 <= y + offset_y < CELL:
            result.alpha_composite(cell.crop((0, y, CELL, y + 1)), (offset_x, y + offset_y))
    return result


def shield_sprite():
    shield = Image.new("RGBA", (16, 20))
    draw = ImageDraw.Draw(shield)
    draw.polygon([(1, 5), (6, 1), (13, 2), (15, 5), (14, 12), (11, 16), (6, 19), (2, 16), (0, 11)], fill="#211e23")
    draw.polygon([(2, 5), (6, 2), (12, 3), (14, 5), (13, 11), (10, 15), (6, 17), (3, 15), (1, 10)], fill="#a46140")
    draw.line([(2, 6), (6, 3), (11, 4), (13, 5)], fill="#dda26a")
    draw.polygon([(3, 6), (7, 4), (12, 6), (11, 11), (9, 14), (6, 15), (3, 13), (2, 9)], fill="#394449")
    draw.polygon([(3, 7), (7, 5), (10, 6), (8, 11), (4, 13)], fill="#56656b")
    draw.line([(6, 8), (7, 7), (9, 7), (9, 12), (6, 12), (6, 8)], fill="#2b2227")
    draw.rectangle((7, 9, 8, 11), fill="#d78d4d")
    draw.point((7, 9), fill=AMBER)
    draw.point((3, 6), fill="#f0c38c")
    draw.point((11, 5), fill="#f0c38c")
    return shield


def sword_tip(grip):
    angle = math.radians(grip["angleDegrees"])
    return grip["x"] + 18 * math.cos(angle), grip["y"] + 18 * math.sin(angle)


def spark(draw, x, y, color):
    draw.line([(x - 2, y), (x + 2, y)], fill=color)
    draw.line([(x, y - 2), (x, y + 2)], fill=color)
    draw.point((x, y), fill=AMBER)


def crescent(draw, start, bend, end, width, edge, core):
    outer, inner, bright = [], [], []
    for step in range(21):
        t = step / 20
        s = 1 - t
        x = s * s * start[0] + 2 * s * t * bend[0] + t * t * end[0]
        y = s * s * start[1] + 2 * s * t * bend[1] + t * t * end[1]
        taper = math.sin(math.pi * t) * width
        outer.append((round(x), round(y)))
        inner.append((round(x), round(y - taper)))
        bright.append((round(x), round(y - taper * 0.35)))
    draw.polygon(outer + inner[::-1], fill=edge)
    draw.line(bright[5:], fill=core)


def effect(skill, frame, direction, grip, shield):
    layer = Image.new("RGBA", FX_SIZE)
    draw = ImageDraw.Draw(layer)
    right = direction in ("se", "ne")
    front = direction in ("se", "sw")
    ox, oy = BODY_OFFSET
    x, y = sword_tip(grip)
    x, y = round(x) + ox, round(y) + oy
    if skill == "tempered-strike":
        if frame in (2, 3):
            spark(draw, x, y, COPPER)
            draw.point((x + 4, y - 3), fill=COPPER)
        elif frame == 4:
            sign = 1 if right else -1
            rise = 32 if front else 24
            crescent(draw, (x - 23 * sign, y - rise), (x + 4 * sign, y - rise * 0.62),
                     (x, y), 7, COPPER, AMBER)
            spark(draw, x, y, AMBER)
        elif frame == 5:
            draw.point((x - 2, y + 3), fill=COPPER)
            draw.point((x + 4, y + 2), fill=AMBER)
    elif skill == "lantern-guard":
        if frame == 3:
            x = shield["x"] + ox + (4 if right else -4)
            y = shield["y"] + oy - 4
            draw.line([(x - 5, y), (x + 5, y)], fill=COPPER)
            draw.line([(x, y - 5), (x, y + 5)], fill=COPPER)
            spark(draw, x, y, AMBER)
            draw.point((x + 6, y - 4), fill=COPPER)
            draw.point((x - 5, y + 4), fill=COPPER)
    elif frame in (3, 4):
        sign = 1 if right else -1
        if frame == 3:
            crescent(draw, (40 - 22 * sign, y - (8 if front else 1)),
                     (x - 6 * sign, y + 10), (x + 3 * sign, y - 1), 6, SLATE, "#f5e6bc")
        else:
            crescent(draw, (x - 23 * sign, y + 1), (x - 6 * sign, y + 5),
                     (x + 4 * sign, y - 1), 2, "#416e78", SLATE)
    return layer


def attachments(skill, index, direction, source, dx, dy):
    sword = source.copy()
    offset_x, offset_y = shift_at_height(sword["y"], dx, dy)
    sword["x"] += offset_x
    sword["y"] += offset_y
    right = direction in ("se", "ne")
    front = direction in ("se", "sw")
    if skill == "tempered-strike" and index in (2, 3):
        angle = (-103 if front else -112) if index == 2 else -72
        # These angles are authored in the sword hand's local side.
        sword["angleDegrees"] = angle if direction in ("se", "nw") else 180 - angle
    if skill == "sweeping-cut" and 0 < index < 6:
        angles = [165, 175, 10, 3, 18] if front else [165, 175, 10, 4, 20]
        angle = angles[index - 1]
        sword["angleDegrees"] = angle if right else 180 - angle

    shield = None
    if skill == "lantern-guard" and 0 < index < 5:
        front_x = [35, 34, 36, 34][index - 1]
        back_x = [35, 33, 35, 34][index - 1]
        x = (front_x if front else back_x)
        shield = {
            "x": x if right else CELL - 1 - x,
            "y": [36, 30, 31, 36][index - 1] - (3 if not front else 0),
            "flipX": not right,
            "behindBody": not front,
        }
    return {"sword": sword, "shield": shield}


def build():
    OUTPUT.mkdir(exist_ok=True)
    kit = json.loads((KIT / "weapon-grips.json").read_text())
    rows = kit["rowOrder"]
    sheets = {
        action: Image.open(KIT / kit["bodySheetPattern"].format(action=action)).convert("RGBA")
        for action in ("idle", "attack")
    }
    shield_sprite().save(OUTPUT / "copper-lantern-shield.png")
    manifest = {
        "frameSize": kit["frameSize"],
        "rowOrder": rows,
        "groundAnchor": {"x": 24, "y": 45},
        "effectFrameSize": {"width": FX_SIZE[0], "height": FX_SIZE[1]},
        "effectOffset": {"x": -BODY_OFFSET[0], "y": -BODY_OFFSET[1]},
        "sword": {**kit["weaponTemplate"], "file": "../" + kit["weaponTemplate"]["file"]},
        "shield": {"file": "copper-lantern-shield.png", "pivot": {"x": 8, "y": 10}},
        "coordinates": kit["coordinates"] + " Effect sheets draw above both body and equipment.",
        "clips": {},
    }
    for skill, clip in CLIPS.items():
        count = len(clip["poses"])
        body = Image.new("RGBA", (CELL * count, CELL * len(rows)))
        fx = Image.new("RGBA", (FX_SIZE[0] * count, FX_SIZE[1] * len(rows)))
        frames = {}
        for row, direction in enumerate(rows):
            sign = 1 if direction in ("se", "ne") else -1
            frames[direction] = []
            for index, (action, source_index, dx, dy) in enumerate(clip["poses"]):
                source = kit["frames"][direction][action][source_index]
                equipment = attachments(skill, index, direction, source, dx * sign, dy)
                frames[direction].append(equipment)
                body.paste(pose(sheets[action], row, source_index, dx * sign, dy),
                           (index * CELL, row * CELL))
                fx.paste(effect(skill, index, direction, equipment["sword"], equipment["shield"]),
                         (index * FX_SIZE[0], row * FX_SIZE[1]))
        body_file = f"lantern-warden-body-{skill}-4dir.png"
        effect_file = f"lantern-warden-fx-{skill}-4dir.png"
        body.save(OUTPUT / body_file)
        fx.save(OUTPUT / effect_file)
        manifest["clips"][skill] = {
            **{key: value for key, value in clip.items() if key != "poses"},
            "bodySheet": body_file,
            "effectSheet": effect_file,
            "frames": frames,
        }
    (OUTPUT / "skill-animations.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    archive = KIT / "lantern-warden-modular-kit.zip"
    with ZipFile(archive) as original:
        base_files = [(entry, original.read(entry)) for entry in original.infolist()
                      if not entry.filename.startswith("skills/")]
    updated = archive.with_suffix(".tmp")
    with ZipFile(updated, "w", ZIP_DEFLATED) as bundle:
        for entry, content in base_files:
            bundle.writestr(entry, content)
        for file in sorted(OUTPUT.iterdir()):
            bundle.write(file, file.relative_to(KIT).as_posix())
    updated.replace(archive)


if __name__ == "__main__":
    build()
