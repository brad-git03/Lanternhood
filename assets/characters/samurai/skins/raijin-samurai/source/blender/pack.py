"""Outline and pack Raijin Samurai Blender renders + generate preview strip & GIF."""
import sys
from pathlib import Path
from PIL import Image, ImageFilter

tmp = Path(sys.argv[1])
out = Path(__file__).resolve().parent / 'out'
out.mkdir(exist_ok=True)

clips = {
    'idle': [180, 160, 170, 160, 170, 160],
    'walk': [72] * 8,
    'attack-main': [90, 100, 60, 55, 72, 74, 100],
    'attack-off': [90, 100, 60, 55, 72, 74, 100],
    'triple-slash': [80, 85, 55, 45, 55, 45, 55, 82, 110],
    'death-mark': [95, 115, 70, 70, 90, 90, 90],
    'cast': [115, 135, 350, 350, 350, 350, 350],
    'crimson-iaido': [40, 60, 90, 90, 64, 105, 115],
    'death': [70, 85, 110, 110, 115, 0],
}

W, H = 128, 96
sheets = {}

for name, durs in clips.items():
    n = len(durs)
    with Image.open(tmp / f'{name}.png') as src:
        raw = src.convert('RGBA')
    assert raw.size == (n * W, 4 * H), (name, raw.size)
    packed = Image.new('RGBA', raw.size)
    for row in range(4):
        for i in range(n):
            cell = raw.crop((i * W, row * H, (i + 1) * W, (row + 1) * H))
            alpha = cell.getchannel('A').point(lambda a: 255 if a >= 128 else 0)
            cell.putalpha(alpha)
            tile = Image.new('RGBA', (W, H), '#140d10')
            tile.putalpha(alpha.filter(ImageFilter.MaxFilter(3)))
            tile.alpha_composite(cell)
            bbox = tile.getbbox()
            assert bbox is not None, (name, row, i, 'empty')
            l, t, r, b = bbox
            assert min(l, t, W - r, H - b) > 0, (name, row, i, 'clipped', bbox)
            packed.paste(tile, (i * W, row * H))
    packed.save(out / f'raijin-samurai-body-{name}-4dir.png')
    sheets[name] = packed

# 1. Generate 4-direction showcase preview PNG (matching original raijin-samurai-preview.png style)
# Show idle frame 0 across SE, SW, NW, NE + walk frame 2 across SE, SW, NW, NE (2 rows, 3x nearest)
preview = Image.new('RGBA', (W * 4, H * 2), '#1e2536')
for row in range(4):
    idle_cell = sheets['idle'].crop((0, row * H, W, (row + 1) * H))
    walk_cell = sheets['walk'].crop((2 * W, row * H, 3 * W, (row + 1) * H))
    preview.alpha_composite(idle_cell, (row * W, 0))
    preview.alpha_composite(walk_cell, (row * W, H))
preview.resize((W * 4 * 2, H * 2 * 2), Image.Resampling.NEAREST).save(out / 'raijin-samurai-preview.png')

# 2. Generate 2x2 animated GIF cycling idle -> walk -> attack-main -> triple-slash -> crimson-iaido
gif_frames = []
gif_durs = []
for seq in ('idle', 'walk', 'attack-main', 'triple-slash', 'crimson-iaido'):
    durs = clips[seq]
    sh = sheets[seq]
    for i, ms in enumerate(durs):
        grid = Image.new('RGB', (W * 2, H * 2), '#1e2536')
        for row in range(4):
            tile = sh.crop((i * W, row * H, (i + 1) * W, (row + 1) * H))
            grid.paste(tile, ((row % 2) * W, (row // 2) * H), tile)
        gif_frames.append(grid.resize((W * 4, H * 4), Image.Resampling.NEAREST))
        gif_durs.append(max(50, ms))

gif_frames[0].save(
    out / 'raijin-samurai-animations.gif',
    save_all=True,
    append_images=gif_frames[1:],
    duration=gif_durs,
    loop=0,
    optimize=False,
)
print('Packed all 9 Raijin Samurai sheets + preview PNG + animated GIF cleanly.')
