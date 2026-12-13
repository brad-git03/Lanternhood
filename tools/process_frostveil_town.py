#!/usr/bin/env python3
"""
Batch-rename, process, animate (5-frame idle strips), install, and manifest-update
all 14 Frostveil Town buildings (10) and props (4).
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).parent))
from building_iso_pipeline import (
    HALF_H,
    HALF_W,
    add_crisp_outline,
    crisp_block_downscale,
    quantize_opaque,
    remove_backdrop,
)

SRC_DIR = Path(r"C:\Users\kazen\Downloads\2DGAME-EFFECTS\FROSTVEIL")

# (src_name, kind: 'buildings'|'props', asset_id, w_tiles, h_tiles, width_scale, colors)
JOBS = [
    # ---- Props (4) ----
    ("Gemini_Generated_Image_oqqahgoqqahgoqqa (1).jpeg", "props", "frostveil-winter-market-stall", 2, 2, 0.96, 48),
    ("Gemini_Generated_Image_oqqahgoqqahgoqqa (2).jpeg", "props", "frostveil-frost-rimmed-stone-well", 2, 2, 0.78, 44),
    ("Gemini_Generated_Image_oqqahgoqqahgoqqa (3).jpeg", "props", "frostveil-town-street-brazier", 2, 2, 0.54, 44),
    ("Gemini_Generated_Image_oqqahgoqqahgoqqa.jpeg", "props", "frostveil-town-gate", 4, 2, 1.00, 48),
    # ---- Buildings (10) ----
    ("Gemini_Generated_Image_v065hjv065hjv065 (1).jpeg", "buildings", "frostveil-town-hall", 5, 4, 1.06, 56),
    ("Gemini_Generated_Image_v065hjv065hjv065 (2).jpeg", "buildings", "frostveil-training-yard", 4, 4, 1.04, 56),
    ("Gemini_Generated_Image_v065hjv065hjv065 (3).jpeg", "buildings", "frostveil-storage-house", 4, 4, 1.04, 52),
    ("Gemini_Generated_Image_v065hjv065hjv065 (4).jpeg", "buildings", "frostveil-workshop", 4, 3, 1.08, 52),
    ("Gemini_Generated_Image_v065hjv065hjv065 (5).jpeg", "buildings", "frostveil-alchemy-house", 4, 3, 1.08, 56),
    ("Gemini_Generated_Image_v065hjv065hjv065 (6).jpeg", "buildings", "frostveil-blacksmith-forgery", 4, 3, 1.08, 56),
    ("Gemini_Generated_Image_v065hjv065hjv065 (7).jpeg", "buildings", "frostveil-tool-shop", 3, 3, 1.08, 56),
    ("Gemini_Generated_Image_v065hjv065hjv065 (8).jpeg", "buildings", "frostveil-watchtower", 3, 3, 0.88, 52),
    ("Gemini_Generated_Image_v065hjv065hjv065 (9).jpeg", "buildings", "frostveil-cottage", 3, 3, 1.08, 52),
    ("Gemini_Generated_Image_v065hjv065hjv065.jpeg", "buildings", "frostveil-guild-hall", 5, 5, 1.04, 56),
]


def make_idle_strip(base_img: Image.Image, frames: int = 5) -> Image.Image:
    """Create a crisp 5-frame idle strip with subtle warm lantern/window/fire/alembic pulse."""
    arr = np.array(base_img)
    h, w, _ = arr.shape
    gains = [1.00, 1.08, 0.94, 1.05, 0.97] if frames == 5 else [1.0] * frames

    rgb = arr[:, :, :3].astype(np.float32)
    alpha = arr[:, :, 3]
    # Warm amber/orange windows, lanterns, braziers, forge
    warm_glow = (
        (alpha >= 128)
        & (rgb[:, :, 0] >= 180)
        & (rgb[:, :, 1] >= 105)
        & ((rgb[:, :, 0] - rgb[:, :, 2]) >= 60)
    )
    # Emerald-cyan alchemy glow
    cyan_glow = (
        (alpha >= 128)
        & (rgb[:, :, 1] >= 165)
        & (rgb[:, :, 2] >= 150)
        & ((rgb[:, :, 1] - rgb[:, :, 0]) >= 35)
    )

    strip = Image.new("RGBA", (w * frames, h), (0, 0, 0, 0))
    for i, gain in enumerate(gains):
        f = arr.copy()
        if gain != 1.0:
            mod = rgb.copy()
            mod[warm_glow, 0] = np.clip(mod[warm_glow, 0] * gain, 0, 255)
            mod[warm_glow, 1] = np.clip(mod[warm_glow, 1] * (0.5 + 0.5 * gain), 0, 255)
            mod[cyan_glow, 1] = np.clip(mod[cyan_glow, 1] * gain, 0, 255)
            mod[cyan_glow, 2] = np.clip(mod[cyan_glow, 2] * gain, 0, 255)
            f[:, :, :3] = mod.astype(np.uint8)
        strip.paste(Image.fromarray(f, mode="RGBA"), (i * w, 0))
    return strip


def main() -> None:
    b_manifest = Path("assets/maps/frostveil-town/buildings/buildings.json")
    p_manifest = Path("assets/maps/frostveil-town/props/props.json")
    b_data = json.loads(b_manifest.read_text(encoding="utf-8"))
    p_data = json.loads(p_manifest.read_text(encoding="utf-8"))

    qa_items: list[tuple[str, Image.Image]] = []

    for src_name, kind, asset_id, w_tiles, h_tiles, w_scale, colors in JOBS:
        src_path = SRC_DIR / src_name
        if not src_path.exists():
            raise FileNotFoundError(f"Missing: {src_path}")

        raw_dest = Path("art-drafts/raw/frostveil-town") / f"{asset_id}.jpg"
        raw_dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_path, raw_dest)

        im = Image.open(raw_dest).convert("RGBA")
        clean = remove_backdrop(np.array(im), tolerance=58.0)
        ys, xs = np.where(clean[:, :, 3] >= 128)
        cropped = clean[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
        ch, cw, _ = cropped.shape

        native_diamond_w = (w_tiles + h_tiles) * HALF_W
        target_w = int(round(native_diamond_w * w_scale))
        target_h = max(1, int(round(ch * (target_w / cw))))

        snapped = quantize_opaque(crisp_block_downscale(cropped, target_w, target_h), colors)
        pad = 4
        canvas = np.zeros((target_h + pad * 2, target_w + pad * 2, 4), dtype=np.uint8)
        canvas[pad : pad + target_h, pad : pad + target_w] = snapped
        canvas = add_crisp_outline(canvas)

        out_img = Image.fromarray(canvas, mode="RGBA")
        ys2, xs2 = np.where(canvas[:, :, 3] >= 128)
        bottom_y = int(ys2.max())
        center_x = int(round((xs2.min() + xs2.max()) * 0.5))
        diamond_h = (w_tiles + h_tiles) * HALF_H
        ax = center_x
        ay = bottom_y - (diamond_h // 2)

        out_dir = Path("assets/maps/frostveil-town") / kind
        out_dir.mkdir(parents=True, exist_ok=True)
        out_png = out_dir / f"{asset_id}.png"
        out_img.save(out_png)

        if kind == "buildings":
            idle_img = make_idle_strip(out_img, frames=5)
            idle_img.save(out_dir / f"{asset_id}-idle.png")
            if asset_id in b_data:
                b_data[asset_id]["frameSize"] = {"width": out_img.width, "height": out_img.height}
                b_data[asset_id]["groundAnchor"] = {"x": ax, "y": ay}
        else:
            if asset_id in p_data:
                p_data[asset_id]["frameSize"] = {"width": out_img.width, "height": out_img.height}
                p_data[asset_id]["groundAnchor"] = {"x": ax, "y": ay}

        print(f"OK {kind}/{asset_id}.png  size={out_img.width}x{out_img.height}  anchor=({ax},{ay})")
        qa_items.append((asset_id.replace("frostveil-", ""), out_img))

    b_manifest.write_text(json.dumps(b_data, indent=2) + "\n", encoding="utf-8")
    p_manifest.write_text(json.dumps(p_data, indent=2) + "\n", encoding="utf-8")
    print("Updated buildings.json and props.json")

    # Render QA contact sheet on Frostveil pale-blue snow ground
    cols, rows = 5, 3
    cw, ch = 260, 270
    sheet = Image.new("RGBA", (cols * cw, rows * ch), (24, 28, 36, 255))
    draw = ImageDraw.Draw(sheet)
    for idx, (label, im) in enumerate(qa_items):
        r, c = divmod(idx, cols)
        draw.rectangle([c * cw + 2, r * ch + 26, (c + 1) * cw - 3, (r + 1) * ch - 3], fill=(214, 228, 244, 255))
        draw.rectangle([c * cw, r * ch, (c + 1) * cw - 1, r * ch + 24], fill=(16, 18, 24, 255))
        draw.text((c * cw + 6, r * ch + 6), f"{idx+1:02d} {label[:19]} ({im.width}x{im.height})", fill=(255, 230, 120, 255))
        disp = im
        if im.width > cw - 16 or im.height > ch - 36:
            sc = min((cw - 16) / im.width, (ch - 36) / im.height)
            disp = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))), Image.Resampling.NEAREST)
        px = c * cw + (cw - disp.width) // 2
        py = r * ch + 26 + ((ch - 28) - disp.height) // 2
        sheet.alpha_composite(disp, (px, py))

    qa_path = Path("art-drafts/qa/frostveil-town-processed-qa.png")
    sheet.save(qa_path)
    print(f"Saved QA sheet -> {qa_path}")


if __name__ == "__main__":
    main()
