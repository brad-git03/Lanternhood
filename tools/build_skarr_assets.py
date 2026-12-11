"""Build Skarr's boss kit, using the authored PixelFX sheets in its manifest."""

import json
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw

from build_kharok_assets import boss_preview, facing_points, font, iso, make_body, pack, save_gif
from build_ninja_assets import DIRECTIONS, ROOT

KIT = ROOT / "assets/monsters/skarr"
CELL = 144
GROUND = (72, 135)
MANIFEST = "skarr-animation.json"


def frost_glow(frame, amount):
    shifted = frame.copy()
    pixels = shifted.load()
    for y in range(frame.height):
        for x in range(frame.width):
            r, g, b, a = pixels[x, y]
            if a and b > 130 and g > r + 26 and b > r + 40:
                pixels[x, y] = (
                    max(8, min(255, r + amount // 2)),
                    max(15, min(255, g + amount)),
                    max(22, min(255, b + amount)),
                    a,
                )
    return shifted


def read_sheet(path, width, height, columns, rows=1):
    with Image.open(path) as atlas:
        if atlas.size != (width * columns, height * rows):
            raise ValueError(f"{path.name} does not match the manifest's {columns} × {rows} frame grid")
        return [
            [
                atlas.crop((
                    column * width, row * height,
                    (column + 1) * width, (row + 1) * height,
                )).convert("RGBA")
                for column in range(columns)
            ]
            for row in range(rows)
        ]


def shatter_preview(kit, frames, manifest):
    skill = manifest["skills"]["glacial-shatter"]
    telegraph, eruption = skill["telegraphFx"], skill["eruptionFx"]
    area = skill["area"]
    width, height = area["widthTiles"], area["heightTiles"]
    images, timing = [], []
    sequence = [
        (name, frame, duration)
        for name in (telegraph, eruption)
        for frame, duration in zip(frames[name], manifest["effects"][name]["durationMs"], strict=True)
    ]
    sequence.append((None, None, 440))
    for name, frame, duration in sequence:
        screen = Image.new("RGBA", (382, 258), "#131e30")
        draw = ImageDraw.Draw(screen)
        draw.text((16, 8), "GLACIAL SHATTER", font=font(20), fill="#e6f7fb")
        label = "Warning" if name == telegraph else "Eruption" if name == eruption else ""
        draw.text((16, 36), f"{width} × {height} tiles" + (f"  ·  {label}" if label else ""),
                  font=font(14), fill="#a9c8dd")
        x, y = 191, 168
        for u in range(width):
            for v in range(height):
                px, py = iso(u - (width - 1) / 2, v - (height - 1) / 2, y)
                px += x - 96
                draw.polygon([(px - 32, py), (px, py - 16), (px + 32, py), (px, py + 16)], outline="#33465c")
        if frame:
            anchor = manifest["effects"][name]["groundAnchor"]
            screen.alpha_composite(frame, (x - anchor["x"], y - anchor["y"]))
        images.append(screen.convert("RGB"))
        timing.append(duration)
    file = f"{kit.name}-glacial-shatter-effects-preview.gif"
    save_gif(kit / file, images, timing, images)
    return file


def refresh_previews(kit=KIT):
    manifest = json.loads((kit / MANIFEST).read_text(encoding="utf-8-sig"))
    clips, effects = manifest["clips"], manifest["effects"]
    sheet_files = {name: manifest["sheetPattern"].format(action=name) for name in clips}
    sheets = {
        name: read_sheet(kit / file, CELL, CELL, clips[name]["framesPerDirection"], len(DIRECTIONS))
        for name, file in sheet_files.items()
    }
    sprites = {
        name: read_sheet(kit / effect["file"], effect["frameSize"]["width"],
                         effect["frameSize"]["height"], effect["frames"])[0]
        for name, effect in effects.items()
    }
    boss_preview(sheets, sprites, effects, clips, kit=kit, skill_id="glacial-shatter",
                 skill_name="Glacial Shatter", attack_name="Great-Maul Slam",
                 skill_target_offset=9, ground=GROUND)
    preview = shatter_preview(kit, sprites, manifest)
    files = [*sheet_files.values(), MANIFEST, f"{kit.name}-preview.gif", preview,
             *(effect["file"] for effect in effects.values())]
    with ZipFile(kit / f"{kit.name}-kit.zip", "w", ZIP_DEFLATED) as archive:
        for file in files:
            archive.write(kit / file, f"skarr/{file}")


def main():
    spec = json.loads((KIT / "source/poses.json").read_text(encoding="utf-8-sig"))
    manifest = json.loads((KIT / MANIFEST).read_text(encoding="utf-8-sig"))
    sheets = make_body(spec, KIT, frost_glow, cell=CELL, ground=GROUND)
    clips = manifest["clips"]
    clips["attack"]["impactOrigins"] = facing_points(*spec["slamOrigins"], cell=CELL)
    feet = [facing_points(*points, cell=CELL) for points in spec["footfallOrigins"]]
    clips["walk"]["footfallOrigins"] = {
        direction: {"0": feet[0][direction], "3": feet[1][direction]}
        for direction in DIRECTIONS
    }
    for action, rows in sheets.items():
        pack(rows).save(KIT / manifest["sheetPattern"].format(action=action))
    (KIT / MANIFEST).write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    refresh_previews()


if __name__ == "__main__":
    main()
