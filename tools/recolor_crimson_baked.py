"""Recolor the sword-in-hand Lantern Warden reference sheets, ZIPs and GIFs to the Crimson Knight palette.

The baked copper sword is found by shape (tools/baked_sword_mask.py) and recolored to dark
steel; everything else uses the same material ramps as tools/recolor_crimson.py.
Grids, sizes, alpha, frame order, GIF timing and ZIP layouts are kept; originals are untouched.

usage: python tools/recolor_crimson_baked.py <repo root>
"""
import io, sys, zipfile
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(sys.argv[1])
sys.path.insert(0, str(ROOT / 'tools'))
sys.argv = [sys.argv[0], str(ROOT)]
import recolor_crimson as rc
from baked_sword_mask import sword_mask_sheet

SRC = ROOT / 'assets/characters/lantern-warden'
DST = ROOT / 'assets/characters/crimson-knight'
ACTIONS = {'idle': 1, 'walk': 4, 'attack': 5, 'death': 5}
DIRS = ['se', 'sw', 'nw', 'ne']

def recolor_sheet(a):
    a = a.copy()
    m = a[..., 3] > 0
    sword = sword_mask_sheet(a) & m
    body = m & ~sword
    rgb = a[..., :3].astype(float)
    cls, v = rc.classify(rgb[body])
    out = rgb[body].copy()
    for name in ('outline', 'armor', 'crest', 'visor', 'cape'):
        sel = cls == name
        if sel.any():
            out[sel] = rc.ramp(v[sel], rc.RAMPS[name])
    a[..., :3][body] = np.clip(np.round(out), 0, 255).astype(np.uint8)
    h, s, vv = rc.hsv(rgb[sword])
    a[..., :3][sword] = np.clip(np.round(rc.ramp(vv, rc.RAMPS['steel'])), 0, 255).astype(np.uint8)
    return a

def main():
    (DST / 'four-directions').mkdir(parents=True, exist_ok=True)
    pairs = {}
    new_sheets = {}
    for act, n in ACTIONS.items():
        src = np.asarray(Image.open(SRC / f'four-directions/lantern-warden-{act}-4dir.png').convert('RGBA'))
        new = recolor_sheet(src)
        new_sheets[act] = new
        Image.fromarray(new, 'RGBA').save(DST / f'four-directions/crimson-knight-{act}-4dir.png')
        # SE reference sheet == row 0 of the 4-direction sheet (verified identical in the source)
        se_src = np.asarray(Image.open(SRC / f'lantern-warden-{act}-se.png').convert('RGBA'))
        assert np.array_equal(se_src, src[:48]), act
        Image.fromarray(new[:48], 'RGBA').save(DST / f'crimson-knight-{act}-se.png')
        m = src[..., 3] > 0
        for o, c in zip(map(tuple, src[m][:, :3]), map(tuple, new[m][:, :3])):
            pairs.setdefault(o, {}).setdefault(c, 0)
            pairs[o][c] += 1
    # colour lookup for the GIF previews (they are upscaled, palette-quantised copies of the sheets)
    keys = np.array(list(pairs.keys()), float)
    vals = np.array([max(d, key=d.get) for d in pairs.values()], float)

    def gif_sword_mask(f):
        """Blade pixels in an upscaled GIF frame: tan seed blobs -> PCA line -> warm/grey pixels near it."""
        from collections import deque
        h, sat, v = rc.hsv(f)
        warm = ((h < 40) | (h > 340)) & (sat >= 0.2)
        seeds = warm & (sat < 0.56) & (v > 0.58)
        H, W = seeds.shape
        grown = seeds.copy()
        for _ in range(3):
            g = grown.copy(); g[1:] |= grown[:-1]; g[:-1] |= grown[1:]; g[:, 1:] |= grown[:, :-1]; g[:, :-1] |= grown[:, 1:]; grown = g
        lab = -np.ones((H, W), int); comps = []
        for y0, x0 in zip(*np.nonzero(grown)):
            if lab[y0, x0] >= 0: continue
            q = deque([(y0, x0)]); lab[y0, x0] = len(comps); pts = []
            while q:
                y, x = q.popleft(); pts.append((y, x))
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        ny, nx = y + dy, x + dx
                        if 0 <= ny < H and 0 <= nx < W and grown[ny, nx] and lab[ny, nx] < 0:
                            lab[ny, nx] = len(comps); q.append((ny, nx))
            comps.append(pts)
        mask = np.zeros((H, W), bool)
        YY, XX = np.mgrid[0:H, 0:W]
        grey = (sat < 0.2) & (v > 0.30)
        for k, pts in enumerate(comps):
            sel = seeds & (lab == k)
            ys, xs = np.nonzero(sel)
            if len(xs) < 12: continue
            P = np.stack([xs, ys], 1).astype(float); c = P.mean(0)
            ev, evec = np.linalg.eigh(np.cov((P - c).T)); d = evec[:, 1]
            if ev[1] < 4 * max(ev[0], 1e-6): continue          # not elongated: not a blade
            proj = (P - c) @ d; lo, hi = proj.min() - 9, proj.max() + 9
            rel = np.stack([XX - c[0], YY - c[1]], -1)
            t = rel @ d; perp = np.abs(rel @ np.array([-d[1], d[0]]))
            mask |= (t >= lo) & (t <= hi) & (perp <= 5) & (warm | grey)
        return mask

    def map_gif(src_path, dst_path):
        im = Image.open(src_path)
        frames, durs = [], []
        for i in range(im.n_frames):
            im.seek(i)
            durs.append(im.info.get('duration', 100))
            f = np.asarray(im.convert('RGB')).astype(float)
            bg = f[0, 0]
            h, sat, v = rc.hsv(f)
            isbg = np.all(np.abs(f - bg) < 1, -1)
            text = (sat < 0.12) & (v > 0.72)
            near = text.copy()
            for _ in range(2):
                g = near.copy(); g[1:] |= near[:-1]; g[:-1] |= near[1:]; g[:, 1:] |= near[:, :-1]; g[:, :-1] |= near[:, 1:]; near = g
            text |= near                                      # label text + its anti-aliased edge, left as-is
            # sprites have near-black outlines; labels (grey text on slate) never go below the bg value
            sprite_rows = np.nonzero(((v < 0.2) & ~isbg).any(1))[0]
            if len(sprite_rows):
                text[sprite_rows.max() + 1:, :] = True          # label band under the sprites: untouched
            sword = gif_sword_mask(f) & ~isbg & ~text
            todo = ~isbg & ~text & ~sword
            out = f.copy()
            flat = f[todo]
            uniq, inv = np.unique(flat, axis=0, return_inverse=True)
            dd = ((uniq[:, None, :] - keys[None, :, :]) ** 2).sum(-1)
            out[todo] = vals[dd.argmin(1)][inv.ravel()]
            out[sword] = rc.ramp(v[sword], rc.RAMPS['steel'])
            frames.append(Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8), 'RGB'))
        # one shared palette, no dithering (Pillow's default dither sprinkles specks into the labels)
        mosaic = Image.new('RGB', (frames[0].width, frames[0].height * len(frames)))
        for k, fr in enumerate(frames):
            mosaic.paste(fr, (0, k * fr.height))
        pal = mosaic.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        qf = [fr.quantize(palette=pal, dither=Image.Dither.NONE) for fr in frames]
        qf[0].save(dst_path, save_all=True, append_images=qf[1:], duration=durs,
                   loop=im.info.get('loop', 0), disposal=1, optimize=False)

    map_gif(SRC / 'lantern-warden-preview.gif', DST / 'crimson-knight-preview.gif')
    map_gif(SRC / 'four-directions/lantern-warden-four-directions.gif', DST / 'four-directions/crimson-knight-four-directions.gif')

    def cell(act, row, idx):
        buf = io.BytesIO()
        Image.fromarray(new_sheets[act][row * 48:(row + 1) * 48, idx * 48:(idx + 1) * 48], 'RGBA').save(buf, 'PNG')
        return buf.getvalue()

    # ZIPs: same internal layout as the Warden ZIPs
    for src_zip, dst_zip, per_dir in ((SRC / 'lantern-warden-frames-se.zip', DST / 'crimson-knight-frames-se.zip', False),
                                      (SRC / 'four-directions/lantern-warden-four-directions.zip',
                                       DST / 'four-directions/crimson-knight-four-directions.zip', True)):
        names = zipfile.ZipFile(src_zip).namelist()
        with zipfile.ZipFile(dst_zip, 'w', zipfile.ZIP_DEFLATED) as z:
            for nm in names:
                parts = nm.split('/')
                d, act, fn = (parts if per_dir else ['se'] + parts)
                idx = int(fn.split('-')[1].split('.')[0]) - 1
                z.writestr(nm, cell(act, DIRS.index(d), idx))
    print('written to', DST)

if __name__ == '__main__':
    main()
