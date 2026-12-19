#!/usr/bin/env python3
"""
Batch-process, quantize, alpha-mask, and manifest-update the 13 Gloamroot Forest
map assets (1 ground tileset, 5 flora props, 6 landmarks, and 1 water pool)
from raw Nano Banana outputs placed in `art-drafts/raw/gloamroot-forest/`.

Expected raw filenames in `art-drafts/raw/gloamroot-forest/`:
  - gloamroot-tileset.{png,jpg,jpeg,webp}
  - giant-gloamwood-tree.{png,jpg,jpeg,webp}
  - dusk-pine.{png,jpg,jpeg,webp}
  - twisted-deadwood-tree.{png,jpg,jpeg,webp}
  - briar-scrub.{png,jpg,jpeg,webp}
  - mossy-hollow-log.{png,jpg,jpeg,webp}
  - stag-rune-archway.{png,jpg,jpeg,webp}
  - bone-totem-shrine.{png,jpg,jpeg,webp}
  - gloam-boulder-a.{png,jpg,jpeg,webp}
  - gloam-boulder-b.{png,jpg,jpeg,webp}
  - amber-lantern-post.{png,jpg,jpeg,webp}
  - crumbling-moss-ruin.{png,jpg,jpeg,webp}
  - shadow-mirror-pool.{png,jpg,jpeg,webp}
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).parent))
from building_iso_pipeline import (
    HALF_H,
    HALF_W,
    TILE_H,
    TILE_W,
    add_crisp_outline,
    crisp_block_downscale,
    quantize_opaque,
    remove_backdrop,
)

RAW_DIR = Path("art-drafts/raw/gloamroot-forest")
OUT_ROOT = Path("assets/maps/gloamroot-forest")

# (subfolder, asset_id, target_w, max_h, colors, add_outline, anchor_bottom_offset, fit_exact)
JOBS = [
    # Flora (5)
    ("flora", "giant-gloamwood-tree", 256, 320, 48, True, 60, False),
    ("flora", "dusk-pine", 128, 176, 40, True, 24, False),
    ("flora", "twisted-deadwood-tree", 128, 164, 36, True, 24, False),
    ("flora", "briar-scrub", 56, 52, 32, True, 10, False),
    ("flora", "mossy-hollow-log", 112, 64, 36, True, 20, False),
    # Landmarks (6)
    ("landmarks", "stag-rune-archway", 192, 192, 44, True, 46, False),
    ("landmarks", "bone-totem-shrine", 104, 132, 40, True, 24, False),
    ("landmarks", "gloam-boulder-a", 108, 88, 36, True, 22, False),
    ("landmarks", "gloam-boulder-b", 112, 74, 36, True, 22, False),
    ("landmarks", "amber-lantern-post", 48, 72, 36, True, 12, False),
    ("landmarks", "crumbling-moss-ruin", 112, 100, 40, True, 22, False),
    # Water (1)
    ("water", "shadow-mirror-pool", 352, 176, 48, False, 0, True),
]


def find_raw(asset_id: str) -> Path | None:
    """Locate a raw image file matching `<asset_id>.{png,jpg,jpeg,webp}`."""
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = RAW_DIR / f"{asset_id}{ext}"
        if p.exists():
            return p
    return None


def make_diamond_mask() -> np.ndarray:
    """Exact 64×32 2:1 isometric diamond alpha mask (row-symmetric, crisp edges)."""
    mask = np.zeros((TILE_H, TILE_W), dtype=bool)
    for y in range(TILE_H):
        dy = abs(y + 0.5 - HALF_H) / HALF_H
        for x in range(TILE_W):
            dx = abs(x + 0.5 - HALF_W) / HALF_W
            if dx + dy <= 1.0:
                mask[y, x] = True
    return mask


def process_tileset(src_path: Path, dest_path: Path, colors: int = 48) -> None:
    """Convert a 4×3 raw isometric tileset sheet into a clean 256×96 diamond-masked PNG."""
    im = Image.open(src_path).convert("RGBA")
    rgba = np.array(im)
    clean = remove_backdrop(rgba, tolerance=58.0)

    ys, xs = np.where(clean[:, :, 3] >= 128)
    if len(xs) == 0:
        raise RuntimeError(f"No opaque pixels found in {src_path}")
    cropped = clean[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    ch, cw, _ = cropped.shape

    cell_w_in = cw / 4.0
    cell_h_in = ch / 3.0
    diamond = make_diamond_mask()
    sheet = np.zeros((TILE_H * 3, TILE_W * 4, 4), dtype=np.uint8)

    for row in range(3):
        for col in range(4):
            y0 = int(round(row * cell_h_in))
            y1 = int(round((row + 1) * cell_h_in))
            x0 = int(round(col * cell_w_in))
            x1 = int(round((col + 1) * cell_w_in))
            cell = cropped[y0:y1, x0:x1]
            cys, cxs = np.where(cell[:, :, 3] >= 128)
            if len(cxs) > 0:
                cell = cell[cys.min() : cys.max() + 1, cxs.min() : cxs.max() + 1]
            tile = crisp_block_downscale(cell, TILE_W, TILE_H)
            # Fill any masked interior gaps near corners from nearest opaque pixel
            tile[~diamond] = 0
            tile[diamond, 3] = 255
            sheet[row * TILE_H : (row + 1) * TILE_H, col * TILE_W : (col + 1) * TILE_W] = tile

    sheet = quantize_opaque(sheet, colors)
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(sheet, mode="RGBA").save(dest_path)
    print(f"OK gloamroot-tileset.png  size={TILE_W * 4}x{TILE_H * 3}")


def process_prop(
    src_path: Path,
    target_w: int,
    max_h: int,
    colors: int,
    outline: bool,
    fit_exact: bool,
) -> Image.Image:
    """Strip chroma backdrop, crisp-downscale, quantize, and optionally outline one prop."""
    im = Image.open(src_path).convert("RGBA")
    rgba = np.array(im)
    clean = remove_backdrop(rgba, tolerance=58.0)

    ys, xs = np.where(clean[:, :, 3] >= 128)
    if len(xs) == 0:
        raise RuntimeError(f"No opaque pixels left in {src_path}")
    cropped = clean[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    ch, cw, _ = cropped.shape

    if fit_exact:
        scale = min(target_w / cw, max_h / ch)
        nw = max(1, int(round(cw * scale)))
        nh = max(1, int(round(ch * scale)))
        snapped = crisp_block_downscale(cropped, nw, nh)
        snapped = quantize_opaque(snapped, colors)
        canvas = np.zeros((max_h, target_w, 4), dtype=np.uint8)
        ox = (target_w - nw) // 2
        oy = (max_h - nh) // 2
        canvas[oy : oy + nh, ox : ox + nw] = snapped
        return Image.fromarray(canvas, mode="RGBA")

    pad = 2
    avail_w = target_w - pad * 2
    avail_h = max_h - pad * 2
    scale = min(avail_w / cw, avail_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))

    snapped = crisp_block_downscale(cropped, nw, nh)
    snapped = quantize_opaque(snapped, colors)

    canvas = np.zeros((nh + pad * 2, nw + pad * 2, 4), dtype=np.uint8)
    canvas[pad : pad + nh, pad : pad + nw] = snapped
    if outline:
        canvas = add_crisp_outline(canvas)
    return Image.fromarray(canvas, mode="RGBA")


def main() -> None:
    if not RAW_DIR.exists():
        print(f"Create {RAW_DIR} and drop the raw Nano Banana outputs there first.")
        sys.exit(1)

    tileset_raw = find_raw("gloamroot-tileset")
    if tileset_raw:
        process_tileset(tileset_raw, OUT_ROOT / "gloamroot-tileset.png")
    else:
        print("SKIP gloamroot-tileset (not found in art-drafts/raw/gloamroot-forest/)")

    manifest_updates: dict[Path, dict[str, tuple[int, int, int, int]]] = {}
    qa_tiles: list[tuple[str, Image.Image]] = []

    for sub, asset_id, tw, mh, colors, outline, anchor_off, fit_exact in JOBS:
        src_path = find_raw(asset_id)
        if not src_path:
            print(f"SKIP {asset_id} (not found)")
            continue

        out_img = process_prop(src_path, tw, mh, colors, outline, fit_exact)
        dest_png = OUT_ROOT / sub / f"{asset_id}.png"
        dest_png.parent.mkdir(parents=True, exist_ok=True)
        out_img.save(dest_png)

        ax = out_img.width // 2
        ay = out_img.height - anchor_off if not fit_exact else out_img.height // 2
        print(f"OK {sub}/{asset_id}.png  size={out_img.width}x{out_img.height}  anchor=({ax},{ay})")

        if sub in ("flora", "landmarks"):
            mpath = OUT_ROOT / sub / f"{sub}.json"
            manifest_updates.setdefault(mpath, {})[asset_id] = (out_img.width, out_img.height, ax, ay)
        qa_tiles.append((asset_id, out_img))

    for mpath, updates in manifest_updates.items():
        if not mpath.exists():
            continue
        data = json.loads(mpath.read_text(encoding="utf-8"))
        for asset_id, (w, h, ax, ay) in updates.items():
            if asset_id in data:
                data[asset_id]["frameSize"] = {"width": w, "height": h}
                data[asset_id]["groundAnchor"] = {"x": ax, "y": ay}
        mpath.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        print(f"Updated manifest -> {mpath}")

    if qa_tiles:
        cols = 4
        rows = (len(qa_tiles) + cols - 1) // cols
        cw, ch = 260, 280
        sheet = Image.new("RGBA", (cols * cw, rows * ch), (20, 24, 22, 255))
        draw = ImageDraw.Draw(sheet)
        for idx, (asset_id, im) in enumerate(qa_tiles):
            r, c = divmod(idx, cols)
            draw.rectangle([c * cw + 2, r * ch + 26, (c + 1) * cw - 3, (r + 1) * ch - 3], fill=(42, 54, 42, 255))
            draw.rectangle([c * cw, r * ch, (c + 1) * cw - 1, r * ch + 24], fill=(14, 16, 18, 255))
            draw.text((c * cw + 6, r * ch + 6), f"{asset_id[:24]} ({im.width}x{im.height})", fill=(246, 185, 77, 255))
            disp = im
            max_w, max_h = cw - 16, ch - 36
            if disp.width > max_w or disp.height > max_h:
                s = min(max_w / disp.width, max_h / disp.height)
                disp = disp.resize((max(1, int(disp.width * s)), max(1, int(disp.height * s))), Image.Resampling.NEAREST)
            px = c * cw + (cw - disp.width) // 2
            py = r * ch + 28 + (max_h - disp.height) // 2
            sheet.alpha_composite(disp, (px, py))
        qa_out = Path("art-drafts/qa-gloamroot-props.png")
        qa_out.parent.mkdir(parents=True, exist_ok=True)
        sheet.save(qa_out)
        print(f"Saved QA sheet -> {qa_out}")


if __name__ == "__main__":
    main()
