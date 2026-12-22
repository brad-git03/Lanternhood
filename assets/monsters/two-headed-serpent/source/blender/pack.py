"""Run after the full Blender render, using Python with Pillow."""
import json
import tempfile
from pathlib import Path
from PIL import Image, ImageFilter

raw = Path(tempfile.gettempdir()) / "lantern-basilisk-frames"
out = Path(__file__).resolve().parent / "out"
meta = json.loads((raw / "poses.json").read_text())
assert meta["rowOrder"] == ["se", "sw", "nw", "ne"]
assert meta["castRelease"]["sourceFrameIndex"] == 8
eye_colors = [(255,156,36), (75,232,255), (255,240,166), (232,255,255)]
sheets = {}
frames = []
times = []
clearances = []
elapsed = 0
for action in ("idle", "walk", "attack", "cast", "death"):
    clip = meta["clips"][action]
    count = clip["framesPerDirection"]
    assert count == len(clip["durationMs"])
    sheet = Image.new("RGBA", (96 * count, 384))
    sheets[action] = sheet
    for i, ms in enumerate(clip["durationMs"]):
        grid = Image.new("RGB", (192,192), "#514755")
        for row in range(4):
            path = raw / f"{action}-{row}-{i}.png"
            im = Image.open(path).convert("RGBA")
            assert im.size == (96,96)
            mask = im.getchannel("A").point(lambda a: 255 if a >= 128 else 0)
            border = mask.filter(ImageFilter.MaxFilter(3))
            left, top, right, bottom = border.getbbox()
            margin = min(left, top, 96-right, 96-bottom)
            assert margin >= 1, (path.name, margin)
            clearances.append(margin)
            sprite = Image.new("RGBA", im.size, "#140d10")
            sprite.putalpha(border)
            im.putalpha(mask)
            sprite.paste(im, mask=mask)
            if action == "idle" and row < 2:
                colors = {rgba[:3] for _,rgba in sprite.getcolors(9216)}
                assert all(c in colors for c in eye_colors), path.name
            sheet.paste(sprite, (96*i, 96*row))
            grid.paste(sprite, (96*(row%2),96*(row//2)), sprite)
        frames.append(grid.resize((576,576), Image.Resampling.NEAREST))
        # GIF stores centiseconds. Round cumulative time to avoid drift.
        elapsed += ms or 1000
        times.append(10*round(elapsed/10)-sum(times))
idle = sheets["idle"].crop((0,0,96,384)).tobytes()
for name, index in [("attack",0), ("attack",8), ("cast",0)]:
    assert sheets[name].crop((96*index,0,96*index+96,384)).tobytes() == idle, name
out.mkdir(exist_ok=True)
for name, sheet in sheets.items():
    sheet.save(out / meta["sheetPattern"].format(action=name))
    print(name, sheet.size)
(out / "serpent-poses.json").write_text(json.dumps(meta,indent=2)+"\n")
frames[0].save(out / "serpent-full-kit-preview.gif", save_all=True,
               append_images=frames[1:], duration=times, loop=0, disposal=2)
print(len(clearances), "frames, minimum clear border", min(clearances))

