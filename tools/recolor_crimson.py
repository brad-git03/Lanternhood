"""Recolor the modular Lantern Warden into the Crimson Knight palette.

Only colours change: every sheet keeps its size, 48x48 grid, row order, alpha mask and
pose, so weapon-grips.json stays valid as-is. Originals are never modified.

usage: python -I tools/recolor_crimson.py <repo root>
"""
import colorsys, json, shutil, sys
from pathlib import Path
import numpy as np
from PIL import Image

def hx(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)

# value stops (0..1 brightness of the source pixel) -> target colour
RAMPS = {
    'outline': [(0.0, '0e050a'), (0.10, '1a0812')],
    'armor':   [(0.10, '1c060c'), (0.18, '3a0814'), (0.28, '650b22'), (0.40, '941230'), (0.52, 'bc1a3c'), (0.64, 'e04462')],
    'crest':   [(0.14, '5a0a1e'), (0.28, '9c1232'), (0.42, 'd01c44'), (0.56, 'f0304f'), (0.72, 'ff7f8c')],
    'visor':   [(0.55, '6a34a8'), (0.80, '9a58e6'), (0.92, 'b47cff'), (1.00, 'd8b0ff')],
    'cape':    [(0.08, '120a1a'), (0.18, '271a38'), (0.32, '412c56'), (0.48, '6c5288')],
    'steel':   [(0.10, '1a1520'), (0.35, '2f2938'), (0.55, '4a4258'), (0.70, '6e6480'), (0.80, 'a89cba')],
    'guard':   [(0.10, '3e0715'), (0.55, '9a1233'), (0.80, 'd01e44')],
    'grip':    [(0.10, '1e1018'), (0.70, '3c2232')],
}

def ramp(v, stops):
    xs = np.array([s[0] for s in stops]); cs = np.stack([hx(s[1]) for s in stops])
    v = np.clip(v, xs[0], xs[-1])
    out = np.empty(v.shape + (3,))
    for c in range(3):
        out[..., c] = np.interp(v, xs, cs[:, c])
    return out

def hsv(rgb):
    f = rgb / 255.0
    mx = f.max(-1); mn = f.min(-1)
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    h = np.vectorize(lambda r, g, b: colorsys.rgb_to_hsv(r, g, b)[0] * 360)(f[..., 0], f[..., 1], f[..., 2]) if f.size else f[..., 0]
    return h, s, mx

def classify(rgb):
    h, s, v = hsv(rgb)
    cls = np.full(v.shape, 'armor', object)
    cls[v < 0.10] = 'outline'
    chroma = s >= 0.2
    cls[chroma & (h < 35) & (v >= 0.10)] = 'crest'
    cls[chroma & (h >= 150) & (h < 220)] = 'cape'
    visor = chroma & (((h >= 28) & (h < 65) & (v > 0.55)) | ((h >= 15) & (h < 28) & (v > 0.86)))
    cls[visor] = 'visor'
    return cls, v

def recolor_body(path_in, path_out):
    a = np.asarray(Image.open(path_in).convert('RGBA')).copy()
    m = a[..., 3] > 0
    rgb = a[..., :3][m].astype(float)
    cls, v = classify(rgb)
    out = rgb.copy()
    for name in ('outline', 'armor', 'crest', 'visor', 'cape'):
        sel = cls == name
        if sel.any():
            out[sel] = ramp(v[sel], RAMPS[name])
    a[..., :3][m] = np.clip(np.round(out), 0, 255).astype(np.uint8)
    Image.fromarray(a, 'RGBA').save(path_out)
    return {k: int((cls == k).sum()) for k in ('outline', 'armor', 'crest', 'visor', 'cape')}

def recolor_sword(path_in, path_out):
    a = np.asarray(Image.open(path_in).convert('RGBA')).copy()
    H, W = a.shape[:2]
    xs = np.tile(np.arange(W), (H, 1))
    m = a[..., 3] > 0
    rgb = a[..., :3].astype(float)
    h, s, v = hsv(rgb)
    out = rgb.copy()
    outline = m & (v < 0.16)
    grip = m & ~outline & (xs < 7)
    guard = m & ~outline & (xs >= 7) & (xs <= 9)
    blade = m & ~outline & (xs >= 10)
    out[outline] = ramp(v[outline], RAMPS['outline'])
    out[grip] = ramp(v[grip], RAMPS['grip'])
    out[guard] = ramp(v[guard], RAMPS['guard'])
    out[blade] = ramp(v[blade], RAMPS['steel'])
    a[..., :3] = np.where(m[..., None], np.clip(np.round(out), 0, 255), a[..., :3]).astype(np.uint8)
    Image.fromarray(a, 'RGBA').save(path_out)

if __name__ == '__main__':
    ROOT = Path(sys.argv[1])
    SRC = ROOT / 'assets/characters/lantern-warden/modular'
    DST = ROOT / 'assets/characters/crimson-knight/modular'
    DST.mkdir(parents=True, exist_ok=True)
    for action in ('idle', 'walk', 'attack', 'death'):
        src = SRC / f'lantern-warden-body-{action}-4dir.png'
        dst = DST / f'crimson-knight-body-{action}-4dir.png'
        print(action, recolor_body(src, dst))
    recolor_sword(SRC / 'copper-short-sword.png', DST / 'crimson-steel-sword.png')
    grips = json.loads((SRC / 'weapon-grips.json').read_text())
    grips['bodySheetPattern'] = 'crimson-knight-body-{action}-4dir.png'
    grips['weaponTemplate']['file'] = 'crimson-steel-sword.png'
    (DST / 'weapon-grips.json').write_text(json.dumps(grips, indent=2))
    print('written to', DST)
