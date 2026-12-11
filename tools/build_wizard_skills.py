"""Build pixel-art spell effects for the Wizard's existing cast clip."""

import json
import math
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw


KIT = Path(__file__).resolve().parents[1] / "assets/characters/wizard/modular"
OUT = KIT / "skills"
WHITE = (232, 252, 255)


def sheet(file, size, *, frames, frame_ms, origin, paint):
    width, height = size
    strip = Image.new("RGBA", (width * frames, height))
    for index in range(frames):
        cell = Image.new("RGBA", size)
        paint(ImageDraw.Draw(cell), index)
        strip.paste(cell, (index * width, 0))
    strip.save(OUT / file)
    return {
        "file": file, "frameSize": {"width": width, "height": height},
        "frameCount": frames, "frameMs": frame_ms, "origin": dict(zip(("x", "y"), origin)),
    }


def firebolt(draw, index):
    tail = (4, 2, 0, 3)[index]
    draw.polygon([(tail, 9), (8, 6), (15, 6), (19, 3), (26, 5), (31, 9),
                  (27, 13), (20, 15), (15, 12), (7, 13)], fill="#653044")
    draw.polygon([(tail + 4, 10), (13, 7), (19, 6), (22, 4), (28, 7),
                  (30, 9), (26, 12), (21, 13), (16, 10)], fill="#ee6745")
    draw.polygon([(12, 9), (20, 7), (23, 6), (28, 9), (23, 12), (20, 10)], fill="#ffb65c")
    draw.polygon([(20, 9), (24, 7), (27, 9), (24, 10)], fill="#fff3bd")
    draw.point((4 + index, 4 + index % 2), fill="#ed8a58")
    draw.point((10 - index, 14), fill="#c55449")


def burst(draw, index, *, icy):
    colors = ("#255073", "#6cc6f0", "#e3faff") if icy else ("#763748", "#f8834c", "#ffe8ac")
    dark, mid, light = colors
    x, y = 16, 12
    if index < 3:
        radius = (3, 6, 8)[index]
        draw.ellipse((x - radius, y - radius // 2, x + radius, y + radius // 2), outline=dark)
        draw.line((x - radius + 2, y + radius // 2, x + radius - 2, y + radius // 2), fill=mid)
    for dx, dy in ((-2, -2), (2, -1), (1, -2), (-2, 0), (2, 1), (-1, 1)):
        radius = index + 1
        px, py = x + dx * radius, y + dy * radius
        draw.line([(px - dx, py - dy), (px, py)], fill=(light, light, mid, mid, dark)[index])
        if index == 1:
            draw.point((px + dx, py + dy), fill=light)


def hail(draw, index):
    draw.polygon([(9, 1 + index), (8, 11), (4, 16), (4, 11)], fill=(94, 187, 251, 118))
    draw.line((9, 5 + index, 5, 15), fill=(126, 213, 255, 196))
    draw.polygon([(3, 17), (5, 14), (8, 14), (10, 17), (8, 21), (4, 21), (2, 19)], fill="#32658f")
    draw.polygon([(4, 16), (8, 15), (9, 17), (7, 19), (3, 19)], fill="#89cdf3")
    draw.line((4, 17, 7, 16), fill="#e8faff")


def storm_circle(draw, index):
    x, y = 110, 59
    # A 3×3 tile diamond on the crypt projection spans 213×111 world pixels.
    ground = [(x, y - 55), (x + 106, y), (x, y + 55), (x - 106, y)]
    accent = (107, 216, 255, (135, 186, 230, 190)[index])
    faint = (56, 153, 233, (45, 62, 93, 63)[index])
    draw.polygon(ground, fill=(41, 114, 185, 27 + index * 5), outline=faint)
    draw.ellipse((x - 83, y - 43, x + 83, y + 43), outline=faint, width=3)
    draw.ellipse((x - 78, y - 40, x + 78, y + 40), outline=accent)
    draw.ellipse((x - 66, y - 34, x + 66, y + 34), outline=faint)
    for rune in range(12):
        a = rune * math.tau / 12
        px = round(x + 72 * math.cos(a))
        py = round(y + 37 * math.sin(a))
        color = (*WHITE, 240) if (rune + index) % 4 == 0 else accent
        draw.line([(px - 3, py), (px, py - 2), (px + 3, py), (px, py + 2), (px - 3, py)], fill=color)
    draw.line([(x-24,y+10), (x-8,y-15), (x+3,y-4), (x+21,y-13), (x+8,y+13), (x-2,y+5), (x-24,y+10)],
              fill=accent)
    for px, py in ground:
        draw.line((px - 3, py, px + 3, py), fill=accent)
        draw.line((px, py - 2, px, py + 2), fill=accent)


def ward(draw, index):
    edge = (143, 161, 255, (180, 235, 195, 145)[index])
    hull = [(36, 4), (58, 15), (67, 39), (61, 63), (36, 83), (11, 63), (5, 39), (14, 15)]
    draw.polygon(hull, fill=(103, 103, 229, 25), outline=(91, 112, 242, 112), width=3)
    draw.line(hull + [hull[0]], fill=edge)
    for a, b in ((0, 1), (2, 3), (4, 5), (6, 7)):
        x, y = hull[(a + (index % 2))]
        tx, ty = hull[b if index % 2 == 0 else (b + 1) % len(hull)]
        draw.line([(x, y), ((x * 2 + tx) // 3, (y * 2 + ty) // 3)], fill=(*WHITE, 220))
    draw.arc((12, 64, 60, 80), 4, 175, fill=edge, width=2)


def build():
    OUT.mkdir(exist_ok=True)
    kit = json.loads((KIT / "animation-and-equipment.json").read_text())

    def make_burst(file, icy):
        return sheet(file, (32, 25), frames=5, frame_ms=55, origin=(16, 12),
                     paint=lambda draw, index: burst(draw, index, icy=icy))

    effects = {
        "caster": {"action": "cast", "releaseIndex": kit["clips"]["cast"]["releaseIndex"]},
        "firebolt": {
            "name": "Firebolt",
            "projectile": sheet("wizard-firebolt.png", (32, 18), frames=4, frame_ms=65, origin=(23, 9), paint=firebolt),
            "impact": make_burst("wizard-firebolt-impact.png", False),
        },
        "storm-rain": {
            "name": "Storm Rain", "areaTiles": {"width": 3, "height": 3},
            "warningMs": 450, "fallMs": 260, "fallHeightPx": 99, "windPx": 35,
            "volleyIntervalMs": 290,
            "volleys": [
                [[-1.06, -0.80, 0], [0.91, 0.18, 30], [-0.14, 1.13, 60],
                 [-0.76, -1.19, 105], [-0.36, 0.96, 135], [1.22, -0.21, 150]],
                [[1.12, 1.07, 15], [-1.06, 0.30, 35], [0.23, -1.14, 60],
                 [-1.31, -0.17, 90], [0.79, 0.78, 125], [-0.21, -0.82, 155]],
                [[1.08, -1.12, 0], [0.07, -0.12, 40], [-0.82, 0.94, 70],
                 [0.76, -0.92, 105], [-1.20, 1.24, 128], [0.34, 0.19, 160]],
            ],
            "circle": sheet("wizard-storm-circle.png", (221, 119), frames=4, frame_ms=100,
                            origin=(110, 59), paint=storm_circle),
            "hail": sheet("wizard-storm-hail.png", (12, 23), frames=3, frame_ms=65,
                          origin=(6, 20), paint=hail),
            "impact": make_burst("wizard-storm-impact.png", True),
        },
        "arcane-ward": {
            "name": "Arcane Ward", "holdMs": 950,
            "barrier": sheet("wizard-arcane-ward.png", (73, 88), frames=4, frame_ms=100,
                             origin=(36, 83), paint=ward),
        },
    }
    (OUT / "skill-effects.json").write_text(json.dumps(effects, indent=2) + "\n", encoding="utf-8")

    archive = KIT / "wizard-modular-kit.zip"
    with ZipFile(archive) as original:
        base = [(entry, original.read(entry)) for entry in original.infolist()
                if not entry.filename.startswith("skills/")]
    temporary = archive.with_suffix(".tmp")
    with ZipFile(temporary, "w", ZIP_DEFLATED) as bundle:
        for entry, data in base:
            bundle.writestr(entry, data)
        for file in sorted(OUT.iterdir()):
            bundle.write(file, file.relative_to(KIT).as_posix())
    temporary.replace(archive)


if __name__ == "__main__":
    build()
