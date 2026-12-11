"""Cartoonize a four-direction monster kit toward the approved cartoon Mycelion style.

Usage: python -B tools/cartoonize_monster.py frostback-brute [--size 64]

With --size, frames are resampled to that square size first and written to
that folder with a scaled copy of the manifest (frame size, ground anchor,
impact origins). Effect sheets keep their own size.

Reads assets/monsters/<id>/<id>-{action}-4dir.png and writes the restyled sheets,
a side-by-side comparison and an animated four-direction preview to
art-drafts/<id>-cartoon/<size>px/, outside the game's assets. The frame grid, sheet sizes and ground anchor are
unchanged, so the sheets drop into the existing manifest. In-game sheets are untouched.

Style steps, per frame:
1. Segment each opaque pixel into a material (fur, ice armour, dark hide/claws).
2. Map its brightness onto 3-4 stepped tones from a curated, higher-contrast palette.
3. Majority-filter tones inside each material to merge noise into large clusters.
4. Add stepped top-light highlights and underside shadows per material region.
5. Draw dark seams between materials and a bold 1 px outer outline.
"""
import colorsys
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]

OUTLINE = (17, 18, 34, 255)

# Per material: tones dark -> light, plus the HSV rule that claims a pixel.
MATERIALS = {
    "frostback-brute": {
        "order": ["dark", "ice", "fur"],
        "palettes": {
            "fur": [(120, 126, 160), (178, 184, 212), (228, 229, 240), (255, 252, 244)],
            "ice": [(38, 74, 148), (64, 128, 210), (118, 188, 242), (208, 240, 255)],
            "dark": [(40, 42, 68), (64, 70, 102), (100, 110, 146)],
        },
        "seam": {"ice": 0, "dark": 0, "fur": 1},
    },
}


def classify(rgb):
    h, s, v = colorsys.rgb_to_hsv(*(c / 255 for c in rgb))
    if v < 0.42:
        return "dark"
    if 0.5 <= h <= 0.75 and (s >= 0.16 or (s >= 0.09 and v < 0.8)):
        return "ice"
    return "fur"


def luma(rgb):
    r, g, b = rgb
    return 0.299 * r + 0.587 * g + 0.114 * b


CUT_QUANTILES = {3: (0.3, 0.7), 4: (0.12, 0.38, 0.72)}


def thresholds(values, steps):
    values = sorted(values)
    return [values[int(len(values) * q)] for q in CUT_QUANTILES[steps]]


def tone_of(value, cuts):
    return sum(value >= c for c in cuts)


def process_frame(frame, cfg, cuts):
    w, h = frame.size
    px = frame.load()
    mat = [[None] * w for _ in range(h)]
    tone = [[0] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            p = px[x, y]
            if p[3] >= 128:
                m = classify(p[:3])
                mat[y][x] = m
                tone[y][x] = tone_of(luma(p[:3]), cuts[m])

    # Merge stray single pixels into neighbouring materials (2 passes).
    for _ in range(3):
        new = [row[:] for row in mat]
        for y in range(h):
            for x in range(w):
                if mat[y][x] is None:
                    continue
                counts = {}
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if (dx or dy) and 0 <= x + dx < w and 0 <= y + dy < h:
                            n = mat[y + dy][x + dx]
                            if n:
                                counts[n] = counts.get(n, 0) + 1
                best = max(counts, key=counts.get) if counts else mat[y][x]
                if mat[y][x] == "dark" and best == "fur":
                    continue  # facial features read as dark specks inside fur
                if counts.get(mat[y][x], 0) <= 2 and counts.get(best, 0) >= 5:
                    new[y][x] = best
        mat = new

    # Majority tone filter inside a material -> large pixel clusters.
    for _ in range(2):
        new = [row[:] for row in tone]
        for y in range(h):
            for x in range(w):
                m = mat[y][x]
                if m is None:
                    continue
                counts = {}
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if 0 <= x + dx < w and 0 <= y + dy < h and mat[y + dy][x + dx] == m:
                            t = tone[y + dy][x + dx]
                            counts[t] = counts.get(t, 0) + 1
                best = max(counts, key=lambda t: (counts[t], t == tone[y][x]))
                if counts[best] >= 4:
                    new[y][x] = best
        tone = new

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    o = out.load()
    pal = cfg["palettes"]
    for y in range(h):
        for x in range(w):
            m = mat[y][x]
            if m is None:
                continue
            top = len(pal[m]) - 1
            t = min(tone[y][x], top)
            up = mat[y - 1][x] if y > 0 else None
            down = mat[y + 1][x] if y < h - 1 else None
            # Stepped top light and underside shadow per region.
            if up != m:
                t = min(top, t + 1)
            elif down != m and down is not None:
                t = max(0, t - 1)
            if down is None and t > 0:
                t -= 1
            # Seam: the farther material (lower in "order" priority) gets a dark edge.
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h:
                    n = mat[ny][nx]
                    if n and n != m and cfg["order"].index(m) < cfg["order"].index(n) and m != "dark":
                        t = cfg["seam"][m]
            o[x, y] = pal[m][t] + (255,)

    # Bold 1 px outer outline (4-neighbour) plus darkened inner rim on dark parts.
    final = out.copy()
    f = final.load()
    for y in range(h):
        for x in range(w):
            if mat[y][x] is not None:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and mat[ny][nx] is not None:
                    f[x, y] = OUTLINE
                    break
    return final


def scale_frames(sheet, fw, fh, size):
    """Resample every frame to size x size (4x nearest, then area average)."""
    if size == fw:
        return sheet
    cols, rows = sheet.width // fw, sheet.height // fh
    out = Image.new("RGBA", (cols * size, rows * size), (0, 0, 0, 0))
    for r in range(rows):
        for c in range(cols):
            cell = sheet.crop((c * fw, r * fh, (c + 1) * fw, (r + 1) * fh))
            cell = cell.resize((fw * 4, fh * 4), Image.NEAREST).resize((size, size), Image.BOX)
            out.paste(cell, (c * size, r * size))
    return out


def scaled_manifest(manifest, fw, size, out_name):
    k = size / fw
    pt = lambda p: {"x": round(p["x"] * k), "y": round(p["y"] * k)}
    m = json.loads(json.dumps(manifest))
    m["frameSize"] = {"width": size, "height": size}
    m["groundAnchor"] = pt(m["groundAnchor"])
    for clip in m["clips"].values():
        if "impactOrigins" in clip:
            clip["impactOrigins"] = {d: pt(o) for d, o in clip["impactOrigins"].items()}
    m["style"] = f"cartoon, resampled from {fw} px frames"
    return m


def main(monster, size=None):
    cfg = MATERIALS[monster]
    src = ROOT / "assets" / "monsters" / monster
    manifest_path = next(src.glob("*-animation.json"))
    manifest = json.loads(manifest_path.read_text())
    fw, fh = manifest["frameSize"]["width"], manifest["frameSize"]["height"]
    size = size or fw
    out_dir = ROOT / "art-drafts" / f"{monster}-cartoon" / f"{size}px"
    out_dir.mkdir(parents=True, exist_ok=True)

    originals = {a: Image.open(src / f"{monster}-{a}-4dir.png").convert("RGBA") for a in manifest["clips"]}
    sheets = {a: scale_frames(img, fw, fh, size) for a, img in originals.items()}

    # Global luminance cuts per material so every frame steps identically.
    samples = {m: [] for m in cfg["palettes"]}
    for sheet in sheets.values():
        for p in sheet.getdata():
            if p[3] >= 128:
                samples[classify(p[:3])].append(luma(p[:3]))
    cuts = {m: thresholds(v, len(cfg["palettes"][m])) for m, v in samples.items()}

    results = {}
    for action, sheet in sheets.items():
        res = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
        for row in range(sheet.height // size):
            for col in range(sheet.width // size):
                box = (col * size, row * size, (col + 1) * size, (row + 1) * size)
                res.paste(process_frame(sheet.crop(box), cfg, cuts), box[:2])
        res.save(out_dir / f"{monster}-{action}-4dir.png")
        results[action] = res
        print("wrote", out_dir / f"{monster}-{action}-4dir.png", res.size)

    if size != fw:
        (out_dir / manifest_path.name).write_text(json.dumps(scaled_manifest(manifest, fw, size, out_dir), indent=2) + "\n")

    # Comparison at true relative size: original (top) vs cartoon (bottom), x4,
    # both bottom-aligned on the ground anchor row.
    zoom = 4
    cw, ch = max(fw, size) * zoom, max(fh, size) * zoom
    cmp_img = Image.new("RGBA", (cw * 4, ch * 2), (40, 44, 60, 255))
    for r in range(4):
        for i, (img, s) in enumerate(((originals["idle"], fw), (results["idle"], size))):
            cell = img.crop((0, r * s, s, (r + 1) * s)).resize((s * zoom, s * zoom), Image.NEAREST)
            cmp_img.alpha_composite(cell, (r * cw + (cw - s * zoom) // 2, i * ch + ch - s * zoom))
    cmp_img.save(out_dir / "comparison-idle-x4.png")

    # Animated preview: SE, SW, NW, NE side by side; idle, walk, attack, death, x3.
    zoom = 3
    frames, durations = [], []
    for action in ("idle", "walk", "attack", "death"):
        for i, ms in enumerate(manifest["clips"][action]["durationMs"]):
            canvas = Image.new("RGBA", (size * 4 * zoom, size * zoom), (40, 44, 60, 255))
            for r in range(4):
                cell = results[action].crop((i * size, r * size, (i + 1) * size, (r + 1) * size))
                canvas.alpha_composite(cell.resize((size * zoom, size * zoom), Image.NEAREST), (r * size * zoom, 0))
            frames.append(canvas.convert("RGB"))
            durations.append(ms if ms else 600)
    frames[0].save(out_dir / "preview-4dir.gif", save_all=True, append_images=frames[1:], duration=durations, loop=0)
    print("wrote previews to", out_dir)


if __name__ == "__main__":
    args = sys.argv[1:]
    size = None
    if "--size" in args:
        i = args.index("--size")
        size = int(args[i + 1])
        del args[i : i + 2]
    main(args[0] if args else "frostback-brute", size)
