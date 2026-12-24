"""Shared outline + pack + preview PNG + animated GIF utility for Blender character skins."""
import json, sys
from pathlib import Path
from PIL import Image, ImageFilter

tmp = Path(sys.argv[1])
out = Path(sys.argv[2])
skin_id = sys.argv[3]
W, H = int(sys.argv[4]), int(sys.argv[5])
clips = json.loads(sys.argv[6])
gif_seq = json.loads(sys.argv[7])

out.mkdir(parents=True, exist_ok=True)
sheets = {}

for name, durs in clips.items():
    n = len(durs)
    with Image.open(tmp / f'{name}.png') as src:
        raw = src.convert('RGBA')
    assert raw.size == (n * W, 4 * H), (skin_id, name, raw.size, (n * W, 4 * H))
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
            assert bbox is not None, (skin_id, name, row, i, 'empty')
            l, t, r, b = bbox
            assert min(l, t, W - r, H - b) > 0, (skin_id, name, row, i, 'clipped', bbox)
            packed.paste(tile, (i * W, row * H))
    packed.save(out / f'{skin_id}-body-{name}-4dir.png')
    sheets[name] = packed

scale = 4 if W <= 56 else (3 if W <= 72 else 2)
preview = Image.new('RGBA', (W * 4, H * 2), '#1e2536')
for row in range(4):
    preview.alpha_composite(sheets['idle'].crop((0, row * H, W, (row + 1) * H)), (row * W, 0))
    w_idx = min(2, len(clips['walk']) - 1)
    preview.alpha_composite(sheets['walk'].crop((w_idx * W, row * H, (w_idx + 1) * W, (row + 1) * H)), (row * W, H))
preview.resize((W * 4 * scale, H * 2 * scale), Image.Resampling.NEAREST).save(out / f'{skin_id}-preview.png')

gscale = 3 if W <= 64 else 2
gif_frames, gif_durs = [], []
for seq in gif_seq:
    if seq not in sheets:
        continue
    durs = clips[seq]
    sh = sheets[seq]
    for i, ms in enumerate(durs):
        grid = Image.new('RGB', (W * 2, H * 2), '#1e2536')
        for row in range(4):
            tile = sh.crop((i * W, row * H, (i + 1) * W, (row + 1) * H))
            grid.paste(tile, ((row % 2) * W, (row // 2) * H), tile)
        gif_frames.append(grid.resize((W * 2 * gscale, H * 2 * gscale), Image.Resampling.NEAREST))
        gif_durs.append(max(50, ms))

gif_frames[0].save(
    out / f'{skin_id}-animations.gif',
    save_all=True,
    append_images=gif_frames[1:],
    duration=gif_durs,
    loop=0,
    optimize=False,
)
print(f'Packed {skin_id}: {len(clips)} sheets + preview PNG + GIF cleanly.')
