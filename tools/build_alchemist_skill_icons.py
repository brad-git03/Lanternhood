"""Build the Alchemist's 24 x 24 skill icons from its own flask and effect art.

Each icon uses the shared skill-icon frame (1 px umber border on a dark field) with a
representative effect frame behind the matching stowed flask. Run from the repo root:
    python -B tools/build_alchemist_skill_icons.py
"""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
KIT = ROOT / 'assets/characters/alchemist/modular'
OUT = ROOT / 'assets/ui/skills/alchemist'
BORDER = (107, 83, 59)
FIELD = (13, 15, 24)
SIZE = 24
INNER = 20

FX = json.loads((KIT / 'skills/effects.json').read_text())['effects']


def fx_frame(name: str, index: int, window: int | None = None, lift: int = 0) -> Image.Image:
    """One effect frame, cropped to its art or to a square window around its origin."""
    meta = FX[name]
    sheet = Image.open(KIT / 'skills' / meta['file']).convert('RGBA')
    w, h = meta['frameSize']['width'], meta['frameSize']['height']
    col, row = index % meta['columns'], index // meta['columns']
    frame = sheet.crop((col * w, row * h, col * w + w, row * h + h))
    if window is None:
        return frame.crop(frame.getbbox())
    ox, oy = meta['origin']['x'], meta['origin']['y'] - lift
    half = window // 2
    return frame.crop((ox - half, oy - half, ox + half, oy + half))


def fit(img: Image.Image, box: int) -> Image.Image:
    scale = min(box / img.width, box / img.height)
    if scale >= 1:
        k = max(1, int(scale))
        return img.resize((img.width * k, img.height * k), Image.NEAREST)
    size = (max(1, round(img.width * scale)), max(1, round(img.height * scale)))
    small = img.resize(size, Image.BOX)
    # Keep pixel-art edges: snap partial alpha to on/off.
    alpha = small.getchannel('A').point(lambda a: 255 if a >= 48 else 0)
    small.putalpha(alpha)
    return small


def flask(kind: str, k: int = 1) -> Image.Image:
    img = Image.open(KIT / f'alchemist-stowed-{kind}-flask.png').convert('RGBA')
    return img.resize((img.width * k, img.height * k), Image.NEAREST)


def icon(layers: list[tuple[Image.Image, tuple[float, float]]]) -> Image.Image:
    canvas = Image.new('RGBA', (SIZE, SIZE), FIELD + (255,))
    for layer, (cx, cy) in layers:
        x = round(cx * SIZE - layer.width / 2)
        y = round(cy * SIZE - layer.height / 2)
        canvas.alpha_composite(layer, (x, y))
    out = canvas.convert('RGB')
    px = out.load()
    for i in range(SIZE):
        px[i, 0] = px[i, SIZE - 1] = px[0, i] = px[SIZE - 1, i] = BORDER
    return out


ICONS = {
    'flask-toss': [(fit(fx_frame('basic-splash', 2, 40, 6), INNER), (0.5, 0.5)), (flask('basic'), (0.5, 0.55))],
    'miasma-pool': [(fit(fx_frame('miasma-pool', 14), 22), (0.5, 0.62)), (flask('miasma'), (0.5, 0.38))],
    'tonic-toss': [(fit(fx_frame('tonic-burst', 4, 40, 10), INNER), (0.5, 0.5)), (flask('tonic'), (0.5, 0.5))],
    'volatile-flask': [(fit(fx_frame('volatile-impact', 13, 40, 4), INNER), (0.5, 0.5)), (flask('volatile'), (0.5, 0.5))],
    'volatile-brew': [(fit(fx_frame('miasma-shatter', 11, 44, 10), 22), (0.5, 0.5)), (fit(fx_frame('volatile-brew', 4, 44, 8), 22), (0.5, 0.5)), (flask('volatile'), (0.5, 0.5))],
    'alchemical-haste': [(fit(fx_frame('alchemical-haste', 7, 44, 10), 22), (0.5, 0.5)), (flask('tonic'), (0.5, 0.55))],
}

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, layers in ICONS.items():
        icon(layers).save(OUT / f'{name}.png')
        print('wrote', (OUT / f'{name}.png').relative_to(ROOT))
