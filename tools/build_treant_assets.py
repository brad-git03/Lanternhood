"""Export the Treant source poses as four-direction monster sheets."""

import json
from pathlib import Path
from statistics import median
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets/monsters/treant"
SOURCE = OUT / "source"
CELL = 48
ANCHOR = (24, 45)
DIRECTIONS = ("se", "sw", "nw", "ne")
CLIPS = {
    "idle": {"framesPerDirection": 1, "durationMs": [0], "playback": "hold"},
    "walk": {"framesPerDirection": 4, "durationMs": [130, 105, 130, 105], "playback": "loop"},
    "attack": {"framesPerDirection": 5, "durationMs": [110, 145, 65, 140, 100], "playback": "once", "impactIndex": 2},
    "death": {"framesPerDirection": 5, "durationMs": [85, 115, 110, 130, 0], "playback": "hold-last"},
}


def crop_poses(filename, rows, x_edges=None):
    with Image.open(SOURCE / filename) as original:
        image = original.convert("RGBA")
    columns = x_edges or [i * image.width // 5 for i in range(6)]
    poses = []
    for row in range(rows):
        cells = []
        for left, right in zip(columns, columns[1:]):
            cell = image.crop((left, row * image.height // rows, right, (row + 1) * image.height // rows))
            mask = cell.getchannel("A").point(lambda a: 255 if a >= 170 else 0)
            bounds = mask.getbbox()
            if not bounds:
                raise ValueError(f"Missing pose in {filename}, row {row + 1}, column {len(cells) + 1}")
            cell.putalpha(mask)
            cells.append(cell.crop(bounds))
        poses.append(cells)
    return poses


def register_pose(pose, scale, action):
    w, h = round(pose.width * scale), round(pose.height * scale)
    if w > CELL - 2 or h > ANCHOR[1] - 1:
        fit = min((CELL - 2) / w, (ANCHOR[1] - 1) / h)
        w, h = round(w * fit), round(h * fit)
    sprite = pose.resize((w, h), Image.Resampling.NEAREST)
    feet = sprite.getchannel("A").crop((0, round(h * .73), w, h)).getbbox()
    center = w / 2 if action == "death" or not feet else (feet[0] + feet[2]) / 2
    x = max(1, min(CELL - w - 1, round(ANCHOR[0] - center)))
    frame = Image.new("RGBA", (CELL, CELL))
    frame.alpha_composite(sprite, (x, ANCHOR[1] - h))
    return frame


def mirrored(frames):
    return [frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for frame in frames]


def save_preview(artists):
    font = ImageFont.truetype("C:/Windows/Fonts/consola.ttf", 14)
    title = ImageFont.truetype("C:/Windows/Fonts/consolab.ttf", 18)
    sequence, durations = [], []
    labels = {"idle": "Idle", "walk": "Root-step walk", "attack": "Claw swipe", "death": "Collapse"}
    for action, clip in CLIPS.items():
        for index, ms in enumerate(clip["durationMs"]):
            image = Image.new("RGBA", (628, 227), "#242932")
            draw = ImageDraw.Draw(image)
            draw.text((16, 12), "Treant", font=title, fill="#e6d4a9")
            draw.text((610, 14), labels[action], font=font, fill="#cfd5c1", anchor="rt")
            for row, direction in enumerate(DIRECTIONS):
                x = 8 + row * 154
                draw.rectangle((x, 43, x + 149, 188), fill="#343e48")
                draw.line((x + 12, 177, x + 137, 177), fill="#505a5b")
                if action == "attack":
                    side = 1 if direction in ("se", "ne") else -1
                    tx = x + 75 + 56 * side
                    ty = 131 if direction in ("se", "sw") else 117
                    draw.line((tx, ty + 8, tx, 176), fill="#525d66", width=2)
                    draw.rectangle((tx - 5, ty - 10, tx + 5, ty + 10), outline="#727d83")
                cell = artists[action][row][index].resize((144, 144), Image.Resampling.NEAREST)
                image.alpha_composite(cell, (x + 3, 42))
                draw.text((x + 74, 194), direction.upper(), font=font, fill="#b7c3c0", anchor="mt")
            if action == "attack" and index == clip["impactIndex"]:
                draw.text((314, 213), "Impact", font=font, fill="#ebc982", anchor="mt")
            sequence.append(image.convert("RGB"))
            durations.append(ms or (650 if action == "idle" else 750))
    sequence[0].save(OUT / "treant-preview.gif", save_all=True, append_images=sequence[1:],
                     duration=durations, loop=0, disposal=2)


def main():
    move = crop_poses("locomotion.png", 2)
    combat = crop_poses("combat.png", 4)
    move_scale = 35 / median(pose.height for row in move for pose in row)
    combat_scale = 35 / median(pose.height for row in combat[:2] for pose in row)
    poses = {
        "idle": ([move[0][0]], [move[1][0]], move_scale),
        "walk": (move[0][1:], move[1][1:], move_scale),
        "attack": (combat[0], combat[1], combat_scale),
        "death": (combat[2], combat[3], combat_scale),
    }
    artists = {}
    filenames = []
    for action, (front, rear, scale) in poses.items():
        east = [register_pose(frame, scale, action) for frame in front]
        back_east = [register_pose(frame, scale, action) for frame in rear]
        rows = [east, mirrored(east), mirrored(back_east), back_east]
        artists[action] = rows
        combined = Image.new("RGBA", (CELL * len(east), CELL * len(rows)))
        for row, frames in enumerate(rows):
            for i, frame in enumerate(frames):
                combined.paste(frame, (CELL * i, CELL * row))
        filename = OUT / f"treant-{action}-4dir.png"
        combined.save(filename)
        filenames.append(filename)
    manifest = {
        "id": "treant", "name": "Treant", "frameSize": {"width": CELL, "height": CELL},
        "groundAnchor": {"x": ANCHOR[0], "y": ANCHOR[1]}, "rowOrder": list(DIRECTIONS),
        "sheetPattern": "treant-{action}-4dir.png", "clips": CLIPS,
        "basicAttack": {"name": "Branch Claw", "delivery": "melee", "impactIndex": 2},
        "skills": [],
    }
    manifest_path = OUT / "treant-animation.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    save_preview(artists)
    filenames.extend((manifest_path, OUT / "treant-preview.gif"))
    with ZipFile(OUT / "treant-kit.zip", "w", ZIP_DEFLATED) as kit:
        for file in filenames:
            kit.write(file, file.name)
    print("Treant: four directions, idle, walk, one claw attack, and death.")


if __name__ == "__main__":
    main()
