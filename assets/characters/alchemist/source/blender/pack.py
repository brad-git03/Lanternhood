"""Pack Alchemist Blender atlases with binary alpha, 1px outline, holdout seam guard, and previews."""
import json, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter

WHO = 'alchemist'
W, H = 64, 64
CLIPS = {
    'idle': [180, 160, 175, 160, 175, 160],
    'walk': [72] * 8,
    'attack': [95, 90, 80, 55, 65, 90, 100],
    'cast': [100, 85, 100, 105, 55, 65, 100, 105],
    'miasma-pool': [100, 85, 100, 105, 55, 65, 100, 105],
    'tonic-toss': [100, 85, 100, 105, 55, 65, 105],
    'volatile-flask': [100, 85, 100, 150, 55, 65, 100, 105],
    'death': [75, 85, 110, 95, 120, 0],
}
WEAPONS = [
    'default',
    'cork-and-twine-sling',
    'brass-sling-cradle',
    'alembic-bandolier',
    'copper-coil-launcher',
    'philosophers-crucible',
    'elixir-of-the-last-lantern',
]

def outlined(src, cut):
    alpha = src.getchannel('A').point(lambda x: 255 if x >= 128 else 0)
    src.putalpha(alpha)
    outline = alpha.filter(ImageFilter.MaxFilter(3))
    if cut is not None:
        outline = ImageChops.subtract(outline, cut)
    tile = Image.new('RGBA', src.size, '#140d10')
    tile.putalpha(outline)
    tile.alpha_composite(src)
    return tile, alpha

folder = Path(__file__).resolve().parent
tmp = Path(sys.argv[1])
out = folder / 'out'
out.mkdir(exist_ok=True)

layers = {
    'body': f'{WHO}-body-{{}}-4dir.png',
    'preview': f'{WHO}-preview-{{}}-4dir.png',
    'Weapon_default': f'{WHO}-hand-flask-{{}}-4dir.png',
}
for wid in WEAPONS[1:]:
    layers[f'Weapon_{wid}'] = f'weapons/{wid}/{{}}-4dir.png'

frames, times = [], []
preview_sheets = {}

for action, durs in CLIPS.items():
    src = tmp / action
    data = json.loads((src / 'poses.json').read_text())
    n = len(durs)
    masks = {}
    for key, pattern in layers.items():
        with Image.open(src / f'{key}.png') as atlas:
            assert atlas.mode == 'RGBA' and atlas.size == (n * W, 4 * H), (action, key, atlas.size)
            sheet = Image.new('RGBA', atlas.size)
            for row, d in enumerate(data['rowOrder']):
                for i in range(n):
                    a, b = i * W, row * H
                    raw = atlas.crop((a, b, a + W, b + H))
                    tile, alpha = outlined(raw, masks[row, i] if key.startswith('Weapon_') else None)
                    if key == 'body':
                        masks[row, i] = alpha
                    bounds = tile.getbbox()
                    if not bounds and key.startswith('Weapon_'):
                        continue
                    assert bounds and min(bounds[0], bounds[1], W - bounds[2], H - bounds[3]) >= 1, (
                        WHO, action, key, d, i, bounds
                    )
                    sheet.paste(tile, (a, b))
        target = out / pattern.format(action)
        target.parent.mkdir(exist_ok=True, parents=True)
        sheet.save(target)
        if key == 'body':
            base = sheet
        if key == 'preview':
            preview = sheet
            preview_sheets[action] = sheet
        if key == 'Weapon_default':
            assert Image.alpha_composite(base, sheet).tobytes() == preview.tobytes(), (action, 'composite mismatch')
    (out / f'{action}-poses.json').write_text(json.dumps(data, indent=2) + '\n')
    for i, ms in enumerate(durs):
        grid = Image.new('RGB', (2 * W, 2 * H), '#1e2536')
        for row in range(4):
            tile = preview.crop((W * i, H * row, W * (i + 1), H * (row + 1)))
            grid.paste(tile, (W * (row % 2), H * (row // 2)), tile)
        frames.append(grid.resize((2 * W * 3, 2 * H * 3), Image.Resampling.NEAREST))
        times.append(ms or 900)

frames[0].save(
    out / f'{WHO}-full-kit-preview.gif',
    save_all=True,
    append_images=frames[1:],
    duration=times,
    loop=0,
    optimize=False,
)

# 4x2 static preview sheet (idle f0, walk f2, volatile-flask f3, attack f3)
showcase = Image.new('RGBA', (W * 4, H * 3), '#1e2536')
for row in range(4):
    showcase.alpha_composite(preview_sheets['idle'].crop((0, row * H, W, (row + 1) * H)), (row * W, 0))
    showcase.alpha_composite(preview_sheets['walk'].crop((2 * W, row * H, 3 * W, (row + 1) * H)), (row * W, H))
    showcase.alpha_composite(preview_sheets['volatile-flask'].crop((3 * W, row * H, 4 * W, (row + 1) * H)), (row * W, 2 * H))
showcase.resize((W * 4 * 3, H * 3 * 3), Image.Resampling.NEAREST).save(out / f'{WHO}-preview.png')

# Weapon lineup preview (SE idle frame 0 for all 7 weapons)
wstrip = Image.new('RGBA', (W * len(WEAPONS), H), '#1e2536')
idle_body = Image.open(out / f'{WHO}-body-idle-4dir.png').crop((0, 0, W, H))
for idx, wid in enumerate(WEAPONS):
    wpath = out / (f'{WHO}-hand-flask-idle-4dir.png' if wid == 'default' else f'weapons/{wid}/idle-4dir.png')
    wcell = Image.open(wpath).crop((0, 0, W, H))
    comp = idle_body.copy()
    comp.alpha_composite(wcell)
    wstrip.alpha_composite(comp, (idx * W, 0))
wstrip.resize((W * len(WEAPONS) * 3, H * 3), Image.Resampling.NEAREST).save(out / f'{WHO}-weapons-preview.png')

print(f'Packed {WHO}: {len(CLIPS)} actions, {len(layers) * len(CLIPS)} sheets + previews cleanly.')
