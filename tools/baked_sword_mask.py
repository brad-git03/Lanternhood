"""Find the baked-in sword in 48x48 cells: light-tan seeds -> PCA line -> pixels near that line."""
import colorsys
import numpy as np

def hsv_img(a):
    f = a[..., :3].astype(float) / 255
    mx = f.max(-1); mn = f.min(-1)
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    h = np.zeros_like(mx)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    d = np.maximum(mx - mn, 1e-6)
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, s, mx

def sword_mask_cell(cell):
    al = cell[..., 3] > 0
    h, s, v = hsv_img(cell)
    warm = al & ((h < 40) | (h > 340)) & (s >= 0.2)
    seeds = warm & (s < 0.56) & (v > 0.58)
    ys, xs = np.nonzero(seeds)
    m = np.zeros(al.shape, bool)
    if len(xs) < 4:
        return m
    pts = np.stack([xs, ys], 1).astype(float); c = pts.mean(0)
    ev, evec = np.linalg.eigh(np.cov((pts - c).T)); d = evec[:, 1]
    proj = (pts - c) @ d
    lo, hi = proj.min() - 3, proj.max() + 3
    YY, XX = np.mgrid[0:al.shape[0], 0:al.shape[1]]
    rel = np.stack([XX - c[0], YY - c[1]], -1)
    t = rel @ d; perp = np.abs(rel @ np.array([-d[1], d[0]]))
    near = (t >= lo) & (t <= hi) & (perp <= 1.6)
    grayish = al & (s < 0.2) & (v > 0.30)          # steel fuller line inside the blade
    m = near & (warm | grayish)
    return m

def sword_mask_sheet(a, cell=48):
    H, W = a.shape[:2]
    m = np.zeros((H, W), bool)
    for y in range(0, H, cell):
        for x in range(0, W, cell):
            m[y:y + cell, x:x + cell] = sword_mask_cell(a[y:y + cell, x:x + cell])
    return m
