"""Outline and pack Dragonslayer Dragoon renders + preview PNG & GIF."""
import sys
from pathlib import Path
from PIL import Image, ImageFilter

tmp = Path(sys.argv[1])
out = Path(__file__).resolve().parent / 'out'
out.mkdir(exist_ok=True)

clips = {
    'idle': [180, 160, 170, 160, 170, 160],
    'walk': [72] * 8,
    'attack': [95, 110, 60, 55, 75, 75, 100],
    'cast': [100, 95, 90, 70, 90],
    'skyward-leap': [80, 70, 80, 80, 70, 55, 90, 100, 110],
    'piercing-skewer': [100, 115, 90, 55, 75, 75, 80, 100],
    'dragonrend-sweep': [100, 95, 65, 65, 55, 50, 85, 85, 110],
    'death': [70, 90, 100, 95, 95, 0],
}

W, H = 112, 96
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
    packed.save(out / f'dragonslayer-dragoon-body-{name}-4dir.png')
    sheets[name] = packed

preview = Image.new('RGBA', (W * 4, H * 2), '#1e2536')
for row in range(4):
    preview.alpha_composite(sheets['idle'].crop((0, row * H, W, (row + 1) * H)), (row * W, 0))
    preview.alpha_composite(sheets['walk'].crop((2 * W, row * H, 3 * W, (row + 1) * H)), (row * W, H))
preview.resize((W * 4 * 2, H * 2 * 2), Image.Resampling.NEAREST).save(out / 'dragonslayer-dragoon-preview.png')

gif_frames, gif_durs = [], []
for seq in ('idle', 'walk', 'piercing-skewer', 'dragonrend-sweep'):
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
    out / 'dragonslayer-dragoon-animations.gif',
    save_all=True,
    append_images=gif_frames[1:],
    duration=gif_durs,
    loop=0,
    optimize=False,
)
print('Packed all 8 Dragonslayer Dragoon sheets + preview PNG + GIF cleanly.')
