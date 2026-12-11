"""Build Priest spell effects and Archer equipment and skill effects."""

import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw


CHARACTERS = Path(__file__).resolve().parents[1] / "assets/characters"
PRIEST = CHARACTERS / "priest/modular"
ARCHER = CHARACTERS / "archer"
GOLD = "#f3c875"
IVORY = "#fff5c8"
MINT = "#a0f0c7"
TEAL = "#73d9d4"


def sheet(kit, file, size, count, frame_ms, anchor, paint):
    width, height = size
    strip = Image.new("RGBA", (width * count, height))
    for frame in range(count):
        cell = Image.new("RGBA", size)
        paint(ImageDraw.Draw(cell), frame)
        strip.paste(cell, (width * frame, 0))
    strip.save(kit / "skills" / file)
    return {
        "file": file, "frameSize": {"width": width, "height": height}, "frameCount": count,
        "frameMs": frame_ms, "origin": {"x": anchor[0], "y": anchor[1]},
    }


def cross(draw, x, y, radius, color):
    draw.line((x - radius, y, x + radius, y), fill=color)
    draw.line((x, y - radius, x, y + radius), fill=color)


def mote(draw, frame):
    x = 13
    y = 8
    glow = (184, 236, 179, 130)
    draw.ellipse((x - 6, y - 5, x + 5, y + 5), fill=glow)
    draw.line((2 + frame, y + 2, 9, y), fill=TEAL)
    cross(draw, x, y, 4, IVORY)
    draw.point((3, y - 2 - frame % 2), fill=MINT)


def mend(draw, frame):
    x, y = 27, 54
    r = (9, 14, 19, 22, 24, 25)[frame]
    alpha = (165, 225, 205, 165, 110, 60)[frame]
    draw.ellipse((x - r, y - r // 3, x + r, y + r // 3), outline=(131, 244, 176, alpha))
    draw.arc((x - r + 4, y - r // 3 + 2, x + r - 4, y + r // 3 - 1), 20, 165, fill=(255, 235, 152, alpha))
    for i, (dx, dy) in enumerate(((-12, 30), (10, 22), (-17, 15), (15, 37), (3, 31))):
        if (i + frame) % 5:
            cross(draw, x + dx, y - dy - frame * 2, 1 + (i % 2), (182, 250, 196, alpha))
    start = (52, 33, 17, 8, 6, 3)[frame]
    cross(draw, x, start, 4, (255, 246, 183, alpha))


def sanctuary(draw, frame):
    hull = [(34, 4), (54, 14), (65, 35), (60, 58), (49, 74),
            (34, 84), (19, 74), (8, 58), (3, 35), (14, 14)]
    flash = frame == 3
    alpha = (135, 195, 160, 255, 110)[frame]
    draw.polygon(hull, fill=(241, 196, 107, 61 if flash else 32),
                 outline=(239, 179, 98, alpha), width=3 if flash else 2)
    draw.line(hull[:5], fill=(255, 245, 188, alpha))
    draw.arc((11, 66, 57, 80), 8, 172, fill=(245, 208, 123, alpha))
    draw.line([(30, 22), (34, 17), (38, 22), (34, 27), (30, 22)], fill=(255, 241, 172, alpha))
    if flash:
        for x, y, r in ((55, 21, 6), (65, 30, 4), (48, 11, 2), (61, 46, 3), (71, 19, 2)):
            cross(draw, x, y, r, IVORY)


def radiant(draw, frame):
    draw.polygon([(1 + frame, 10), (12, 7), (17, 4), (25, 7), (31, 10),
                  (25, 13), (17, 16), (12, 12)], fill="#96613c")
    draw.polygon([(4 + frame, 10), (18, 7), (24, 6), (29, 10),
                  (24, 13), (18, 13)], fill=GOLD)
    draw.polygon([(15, 10), (23, 8), (28, 10), (23, 12)], fill=IVORY)
    cross(draw, 21, 10, 3, "#ffffff")
    draw.point((8 - frame, 5 + frame % 2), fill=GOLD)


def radiant_cross(draw, frame):
    opacity = (165, 205, 235, 205, 255, 180, 85)[frame]
    rise = (1, 0, -1, 0, 0, -1, -2)[frame]
    gold = (245, 191, 96, opacity)
    white = (255, 249, 206, opacity)
    glow = (234, 164, 66, opacity // 3)
    draw.ellipse((4, 4 + rise, 28, 28 + rise), outline=glow)
    draw.polygon(
        [(14, 5 + rise), (18, 5 + rise), (18, 11 + rise), (24, 11 + rise),
         (24, 15 + rise), (18, 15 + rise), (18, 27 + rise), (14, 27 + rise),
         (14, 15 + rise), (8, 15 + rise), (8, 11 + rise), (14, 11 + rise)],
        fill=gold, outline=(132, 77, 43, opacity),
    )
    draw.line((16, 6 + rise, 16, 25 + rise), fill=white)
    draw.line((9, 13 + rise, 23, 13 + rise), fill=white)
    if frame == 4:
        cross(draw, 16, 13, 10, white)
        for x, y in ((5, 6), (27, 8), (5, 23), (27, 24)):
            cross(draw, x, y, 2, gold)
    elif frame == 5:
        for point in ((3, 8), (29, 10), (6, 27), (26, 28)):
            draw.point(point, fill=gold)


def burst(draw, frame, bright, mid):
    for dx, dy in ((-3, -3), (2, -3), (4, 1), (-3, 2), (1, -4), (2, 3)):
        x, y = 20 + dx * (frame + 1), 20 + dy * (frame + 1)
        draw.line((x - dx, y - dy, x, y), fill=bright if frame < 2 else mid)
    if frame < 2:
        cross(draw, 20, 20, 5 - frame, bright)


def arrow(draw, frame, *, piercing):
    shaft = "#d1b88d" if piercing else "#af926f"
    bright, accent = (IVORY, GOLD) if piercing else ("#e0fffa", TEAL)
    tail = frame * 2
    if piercing:
        draw.line((tail, 7, 32, 7), fill="#995b37")
        draw.line((4 + tail, 8, 29, 8), fill="#da9050")
        draw.point((3 + frame * 3, 12), fill=GOLD)
    draw.line((7, 7, 31, 7), fill=shaft)
    draw.polygon([(6, 7), (5, 4), (10, 5), (13, 7), (10, 9), (5, 10)], fill=accent)
    draw.polygon([(27, 4), (35, 7), (27, 10), (29, 7)], fill=accent)
    draw.line((29, 7, 34, 7), fill=bright)


def pin(draw, frame):
    x, y = 27, 20
    r = (8, 14, 21, 23, 23)[frame]
    alpha = (210, 225, 197, 145, 70)[frame]
    draw.ellipse((x-r, y-r//3, x+r, y+r//3), outline=(95, 222, 215, alpha))
    for offset in (-1, 1):
        px = x + offset * max(5, r - 3)
        draw.line([(px-3,y-9), (px,y-5), (px+3,y-9)], fill=(157, 250, 225, alpha))


def dust(draw, frame):
    for dx, dy in ((-11, 4), (11, 6), (18, 2), (-5, 7), (4, 8)):
        x = 26 + dx + round(dx * frame / 8)
        y = 15 - dy - frame
        alpha = (150, 135, 110, 70, 35)[frame]
        draw.line((x, y, x + 2, y), fill=(187, 182, 171, alpha))
        if frame < 3:
            draw.point((x-2, y+3), fill=(200, 195, 182, alpha))


def write_kit(kit, manifest, archive_name):
    folder = kit / "skills"
    (folder / "skill-effects.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    archive = kit / archive_name
    with ZipFile(archive) as original:
        entries = [(entry, original.read(entry)) for entry in original.infolist()
                   if not entry.filename.startswith("skills/")]
    updated = archive.with_suffix(".tmp")
    with ZipFile(updated, "w", ZIP_DEFLATED) as bundle:
        for entry, data in entries:
            bundle.writestr(entry, data)
        for file in sorted(folder.iterdir()):
            bundle.write(file, file.relative_to(kit).as_posix())
    updated.replace(archive)


def build_priest():
    (PRIEST / "skills").mkdir(exist_ok=True)
    kit = json.loads((PRIEST / "animation-and-equipment.json").read_text())
    skills = {
        "cast": {"action": "cast", "releaseIndex": kit["clips"]["cast"]["releaseIndex"]},
        "mend": {
            "name": "Mend", "travelMs": 260,
            "mote": sheet(PRIEST, "priest-mend-mote.png", (22, 17), 4, 65, (13, 8), mote),
            "heal": sheet(PRIEST, "priest-mend-heal.png", (55, 65), 6, 95, (27, 54), mend),
        },
        "sanctuary": {
            "name": "Sanctuary", "holdMs": 1000, "previewBlockMs": 540, "blockFlashIndex": 3, "fadeIndex": 4,
            "shield": sheet(PRIEST, "priest-sanctuary.png", (74, 88), 5, 95, (34, 84), sanctuary),
        },
        "radiant-bolt": {
            "name": "Radiant Bolt", "travelMs": 320,
            "projectile": sheet(PRIEST, "priest-radiant-bolt.png", (32, 20), 4, 70, (23, 10), radiant),
            "targetMark": {
                "startIndex": 1, "heightAboveGroundPx": 86, "impactIndex": 4,
                **sheet(PRIEST, "priest-radiant-cross.png", (33, 33), 7, 65, (16, 16), radiant_cross),
            },
            "impact": sheet(PRIEST, "priest-radiant-impact.png", (41, 41), 5, 60, (20, 20),
                            lambda draw, index: burst(draw, index, IVORY, GOLD)),
        },
    }
    write_kit(PRIEST, skills, "priest-modular-kit.zip")


def build_ironwood(kit):
    """Recolor the separate bow limbs while preserving the existing wrist and string."""
    for action in kit["clips"]:
        file = kit["equipment"]["sheetPattern"].format(action=action)
        image = Image.open(ARCHER / file).convert("RGBA")
        pixels = image.load()
        for row, direction in enumerate(kit["rowOrder"]):
            for column, wrist in enumerate(kit["equipment"]["wrist"][direction][action]):
                for y in range(48):
                    for x in range(48):
                        px, py = 48 * column + x, 48 * row + y
                        red, green, blue, alpha = pixels[px, py]
                        near_wrist = abs(x - wrist["x"]) <= 3 and abs(y - wrist["y"]) <= 2
                        if alpha and not near_wrist and red > green * 1.22 and green > blue * 1.15:
                            light = (red + green) // 2
                            pixels[px, py] = (round(light * 0.85), min(255, light + 27), min(255, light + 34), alpha)
        image.save(ARCHER / "skills" / f"archer-hand-ironwood-bow-{action}-4dir.png")


def build_archer():
    (ARCHER / "skills").mkdir(exist_ok=True)
    kit = json.loads((ARCHER / "archer-modular-animation.json").read_text())
    build_ironwood(kit)
    skills = {
        "shot": {
            "action": "attack", "drawIndex": kit["projectile"]["drawIndex"],
            "releaseIndex": kit["projectile"]["launchIndex"], "socketSource": "../archer-modular-animation.json",
            "weaponFrameRange": {"first": 1, "last": kit["projectile"]["launchIndex"]},
        },
        "weapons": {
            "none": {"name": "None"},
            "field-bow": {"name": "Field Bow", "sheetPattern": "../" + kit["equipment"]["sheetPattern"]},
            "ironwood-bow": {"name": "Ironwood Bow", "sheetPattern": "archer-hand-ironwood-bow-{action}-4dir.png"},
        },
        "pinning-shot": {
            "name": "Pinning Shot", "weapon": "field-bow", "travelMs": 250,
            "projectile": sheet(ARCHER, "archer-pinning-arrow.png", (36, 15), 1, 70, (33, 7),
                                lambda draw, index: arrow(draw, index, piercing=False)),
            "nockPivot": {"x": 5, "y": 7},
            "impact": sheet(ARCHER, "archer-pinning-impact.png", (41, 41), 5, 55, (20, 20),
                            lambda draw, index: burst(draw, index, "#dbffef", TEAL)),
            "slow": sheet(ARCHER, "archer-pinning-slow.png", (55, 32), 5, 140, (27, 20), pin),
        },
        "piercing-shot": {
            "name": "Piercing Shot", "weapon": "ironwood-bow", "travelMs": 235,
            "projectile": sheet(ARCHER, "archer-piercing-arrow.png", (36, 15), 3, 40, (33, 7),
                                lambda draw, index: arrow(draw, index, piercing=True)),
            "nockPivot": {"x": 5, "y": 7},
            "trail": {
                "widthPx": 12, "fadeMs": 175,
                "edgeColor": "#924b35", "bodyColor": "#efa85e", "coreColor": "#fff0bc",
            },
            "impact": sheet(ARCHER, "archer-piercing-impact.png", (41, 41), 5, 45, (20, 20),
                            lambda draw, index: burst(draw, index, IVORY, GOLD)),
        },
        "quickstep": {
            "name": "Quickstep", "weapon": "none", "distanceTiles": 1.15,
            "moveStartIndex": 1, "moveEndIndex": 4,
            "poses": [
                {"action": action, "index": index, "ms": ms} for action, index, ms in
                (("idle", 0, 75), ("walk", 1, 65), ("walk", 0, 65),
                 ("walk", 3, 65), ("walk", 2, 95), ("idle", 0, 120))
            ],
            "dust": sheet(ARCHER, "archer-quickstep-dust.png", (53, 24), 5, 62, (26, 15), dust),
        },
    }
    write_kit(ARCHER, skills, "archer-modular-kit.zip")


if __name__ == "__main__":
    build_priest()
    build_archer()
