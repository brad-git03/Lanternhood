#!/usr/bin/env python3
"""
Batch-rename, process, install, and manifest-update the 21 Sunscar Steppe &
Frostveil Tundra isometric map props using building_iso_pipeline's anti-slop core.
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

# Reuse crisp anti-slop functions from building_iso_pipeline.py
sys.path.insert(0, str(Path(__file__).parent))
from building_iso_pipeline import (
    add_crisp_outline,
    crisp_block_downscale,
    quantize_opaque,
    remove_backdrop,
)

SRC_DIR = Path(r"C:\Users\kazen\Downloads\2DGAME-EFFECTS")

# (src_filename, map_dir, subfolder, asset_id, target_w, max_h, colors, add_outline, anchor_bottom_offset)
# If target_w and max_h are both set with fit_exact=True (water lakes), fits inside exact canvas centered.
JOBS = [
    # ---- Frostveil Tundra (12/12) ----
    ("Gemini_Generated_Image_220a6j220a6j220a (4).jpeg", "frostveil-tundra", "flora", "snow-laden-pine", 128, 196, 40, True, 20, False),
    ("Gemini_Generated_Image_220a6j220a6j220a (3).jpeg", "frostveil-tundra", "flora", "frost-bitten-dead-tree", 128, 176, 36, True, 20, False),
    ("Gemini_Generated_Image_220a6j220a6j220a (2).jpeg", "frostveil-tundra", "flora", "dense-pine-grove", 256, 280, 44, True, 44, False),
    ("Gemini_Generated_Image_220a6j220a6j220a (1).jpeg", "frostveil-tundra", "flora", "snow-capped-scrub", 120, 88, 36, True, 24, False),
    ("Gemini_Generated_Image_220a6j220a6j220a.jpeg", "frostveil-tundra", "flora", "frost-rimed-fallen-log", 192, 120, 40, True, 36, False),
    ("Gemini_Generated_Image_e2xk4te2xk4te2xk (6).jpeg", "frostveil-tundra", "landmarks", "frost-carved-archway", 192, 192, 44, True, 46, False),
    ("Gemini_Generated_Image_e2xk4te2xk4te2xk (5).jpeg", "frostveil-tundra", "landmarks", "frozen-stone-ruin", 128, 120, 40, True, 30, False),
    ("Gemini_Generated_Image_e2xk4te2xk4te2xk (4).jpeg", "frostveil-tundra", "landmarks", "snow-capped-boulder-a", 120, 100, 36, True, 28, False),
    ("Gemini_Generated_Image_e2xk4te2xk4te2xk (3).jpeg", "frostveil-tundra", "landmarks", "snow-capped-boulder-b", 124, 92, 36, True, 28, False),
    ("Gemini_Generated_Image_e2xk4te2xk4te2xk (2).jpeg", "frostveil-tundra", "landmarks", "trail-brazier", 104, 128, 44, True, 28, False),
    ("Gemini_Generated_Image_e2xk4te2xk4te2xk (1).jpeg", "frostveil-tundra", "landmarks", "stone-cairn", 92, 108, 36, True, 24, False),
    ("Gemini_Generated_Image_e2xk4te2xk4te2xk.jpeg", "frostveil-tundra", "water", "frozen-ice-lake", 768, 400, 48, False, 0, True),
    # ---- Sunscar Steppe (9/11) ----
    ("Gemini_Generated_Image_hea1n6hea1n6hea1 (1).jpeg", "sunscar-steppe", "flora", "tall-savanna-grass", 32, 36, 28, True, 6, False),
    ("Gemini_Generated_Image_hea1n6hea1n6hea1.jpeg", "sunscar-steppe", "flora", "deadwood-stump", 44, 42, 32, True, 9, False),
    ("dry-thornbush.jpeg", "sunscar-steppe", "flora", "dry-thornbush", 44, 40, 32, True, 9, False),
    ("Gemini_Generated_Image_4zoc1u4zoc1u4zoc (4).jpeg", "sunscar-steppe", "landmarks", "ancient-sandstone-archway", 68, 72, 36, True, 18, False),
    ("Gemini_Generated_Image_4zoc1u4zoc1u4zoc (3).jpeg", "sunscar-steppe", "landmarks", "weathered-sandstone-ruin", 44, 46, 36, True, 11, False),
    ("Gemini_Generated_Image_4zoc1u4zoc1u4zoc (2).jpeg", "sunscar-steppe", "landmarks", "sandstone-boulders-a", 48, 46, 32, True, 11, False),
    ("Gemini_Generated_Image_4zoc1u4zoc1u4zoc (1).jpeg", "sunscar-steppe", "landmarks", "sandstone-boulders-b", 52, 42, 32, True, 11, False),
    ("Gemini_Generated_Image_4zoc1u4zoc1u4zoc.jpeg", "sunscar-steppe", "landmarks", "stone-cairn", 36, 44, 32, True, 9, False),
    ("Gemini_Generated_Image_nk2vf5nk2vf5nk2v.jpeg", "sunscar-steppe", "water", "desert-oasis-pond", 352, 176, 48, False, 0, True),
]


def process_one(
    src_path: Path,
    target_w: int,
    max_h: int,
    colors: int,
    outline: bool,
    fit_exact: bool,
) -> Image.Image:
    im = Image.open(src_path).convert("RGBA")
    rgba = np.array(im)
    clean = remove_backdrop(rgba, tolerance=58.0)

    ys, xs = np.where(clean[:, :, 3] >= 128)
    if len(xs) == 0:
        raise RuntimeError(f"No opaque pixels left in {src_path}")
    cropped = clean[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    ch, cw, _ = cropped.shape

    if fit_exact:
        # Scale proportionally to fit inside (target_w, max_h), centered on exact canvas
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

    # Fit within target_w and max_h while preserving exact aspect ratio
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
    manifest_updates: dict[Path, dict[str, tuple[int, int, int, int]]] = {}
    qa_tiles: list[tuple[str, str, Image.Image]] = []

    for src_name, map_dir, sub, asset_id, tw, mh, colors, outline, anchor_off, fit_exact in JOBS:
        src_path = SRC_DIR / src_name
        if not src_path.exists():
            raise FileNotFoundError(f"Missing: {src_path}")

        # 1. Copy & rename raw file into art-drafts/raw/<map_dir>/<asset_id>.jpg
        raw_dest = Path("art-drafts/raw") / map_dir / f"{asset_id}.jpg"
        raw_dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_path, raw_dest)

        # 2. Process into crisp 1:1 sprite
        out_img = process_one(raw_dest, tw, mh, colors, outline, fit_exact)
        dest_png = Path("assets/maps") / map_dir / sub / f"{asset_id}.png"
        dest_png.parent.mkdir(parents=True, exist_ok=True)
        out_img.save(dest_png)

        ax = out_img.width // 2
        ay = out_img.height - anchor_off if not fit_exact else out_img.height // 2
        print(f"OK {map_dir}/{sub}/{asset_id}.png  size={out_img.width}x{out_img.height}  anchor=({ax},{ay})")

        if sub in ("flora", "landmarks"):
            mpath = Path("assets/maps") / map_dir / sub / f"{sub}.json"
            manifest_updates.setdefault(mpath, {})[asset_id] = (out_img.width, out_img.height, ax, ay)

        qa_tiles.append((map_dir, asset_id, out_img))

    # 3. Update flora.json and landmarks.json manifests cleanly
    for mpath, updates in manifest_updates.items():
        data = json.loads(mpath.read_text(encoding="utf-8"))
        for asset_id, (w, h, ax, ay) in updates.items():
            if asset_id in data:
                data[asset_id]["frameSize"] = {"width": w, "height": h}
                data[asset_id]["groundAnchor"] = {"x": ax, "y": ay}
        mpath.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        print(f"Updated manifest -> {mpath}")

    # 4. Build QA contact sheet of all 21 processed transparent PNGs on biome-tinted backgrounds
    cols, rows = 7, 3
    cw, ch = 220, 240
    sheet = Image.new("RGBA", (cols * cw, rows * ch), (28, 30, 36, 255))
    draw = ImageDraw.Draw(sheet)
    for idx, (map_dir, asset_id, im) in enumerate(qa_tiles):
        r, c = divmod(idx, cols)
        bg_col = (210, 224, 240, 255) if map_dir == "frostveil-tundra" else (186, 152, 86, 255)
        draw.rectangle([c * cw + 2, r * ch + 26, (c + 1) * cw - 3, (r + 1) * ch - 3], fill=bg_col)
        draw.rectangle([c * cw, r * ch, (c + 1) * cw - 1, r * ch + 24], fill=(18, 20, 26, 255))
        draw.text((c * cw + 6, r * ch + 6), f"{idx+1:02d} {asset_id[:22]} ({im.width}x{im.height})", fill=(255, 230, 120, 255))

        # Fit or zoom 2x for small props so pixels are clearly visible
        disp = im
        if im.width <= 72 and im.height <= 72:
            disp = im.resize((im.width * 2, im.height * 2), Image.Resampling.NEAREST)
        elif im.width > cw - 16 or im.height > ch - 36:
            scale = min((cw - 16) / im.width, (ch - 36) / im.height)
            disp = im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.Resampling.NEAREST)

        px = c * cw + (cw - disp.width) // 2
        py = r * ch + 26 + ((ch - 28) - disp.height) // 2
        sheet.alpha_composite(disp, (px, py))

    qa_path = Path("art-drafts/qa/processed-21-qa.png")
    qa_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(qa_path)
    print(f"Saved processed QA sheet -> {qa_path}")


if __name__ == "__main__":
    main()
