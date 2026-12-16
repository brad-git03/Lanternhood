#!/usr/bin/env python3
"""Process the 12-asset Lanternhold town kit (2 cottage variants, 8 props, 2 ground tile rows).

Outputs:
  - assets/buildings/cottage-townhouse/{cottage-townhouse.png, -idle.png, -animation.json}
  - assets/buildings/cottage-thatch/{cottage-thatch.png, -idle.png, -animation.json}
  - assets/maps/lanternhold/props-detail/<prop>.png (and 0.5x in props/)
  - assets/maps/lanternhold/tileset-detail.png (expanded to 256x160, 5 rows) & tileset.png (128x80)
  - art-drafts/qa-lanternhold-kit.png (visual QA sheet)
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from building_iso_pipeline import (
    add_crisp_outline,
    crisp_block_downscale,
    quantize_opaque,
    remove_backdrop,
)

ARTIFACTS = Path(r"C:\Users\kazen\.gemini\antigravity\brain\ea570689-8021-4fd6-b94c-09d2b689477b")

BUILDINGS = [
    ("cottage-townhouse", "Timber Townhouse", ARTIFACTS / "cottage_townhouse_1797342156490.jpg"),
    ("cottage-thatch", "Thatch Cottage", ARTIFACTS / "cottage_thatch_1797342156044.jpg"),
]

# (id, src_path, target_w, max_h, colors, outline)
PROPS = [
    ("plaza-fountain", ARTIFACTS / "plaza_fountain_1797342155219.jpg", 124, 128, 44, True),
    ("lantern-post", ARTIFACTS / "lantern_post_1797342158005.jpg", 38, 78, 36, True),
    ("wooden-bench", ARTIFACTS / "wooden_bench_1797342159233.jpg", 54, 48, 32, True),
    ("notice-board", ARTIFACTS / "notice_board_1797342174217.jpg", 56, 68, 36, True),
    ("crates-barrels", ARTIFACTS / "crates_barrels_1797342184840.jpg", 54, 52, 36, True),
    ("flower-bed", ARTIFACTS / "flower_bed_1797342174417.jpg", 60, 36, 36, True),
    ("signpost", ARTIFACTS / "lanternhold_signpost_1797342211126.jpg", 46, 66, 32, True),
    ("hay-log-pile", ARTIFACTS / "lanternhold_hay_firewood_prop_1797342223147.jpg", 56, 48, 36, True),
]


def clean_magenta_fringe(rgba: np.ndarray) -> np.ndarray:
    """Despill residual magenta halo pixels around edges after backdrop removal."""
    out = rgba.copy()
    r = out[:, :, 0].astype(np.int16)
    g = out[:, :, 1].astype(np.int16)
    b = out[:, :, 2].astype(np.int16)
    a = out[:, :, 3]
    # Pixels that are strongly magenta (high R and B, low G) get transparented if semi/edge
    magenta_score = np.minimum(r, b) - g
    kill = (a > 0) & (magenta_score > 75)
    out[kill] = (0, 0, 0, 0)
    # Mild magenta spill on surviving pixels: clamp R and B slightly toward G
    spill = (out[:, :, 3] > 0) & (magenta_score > 30)
    if np.any(spill):
        out[spill, 0] = np.clip(r[spill] - (magenta_score[spill] - 25) // 2, 0, 255).astype(np.uint8)
        out[spill, 2] = np.clip(b[spill] - (magenta_score[spill] - 25) // 2, 0, 255).astype(np.uint8)
    return out


def process_sprite(src_path: Path, target_w: int, max_h: int, colors: int, outline: bool) -> Image.Image:
    im = Image.open(src_path).convert("RGBA")
    rgba = np.array(im)
    clean = remove_backdrop(rgba, tolerance=62.0)
    clean = clean_magenta_fringe(clean)

    ys, xs = np.where(clean[:, :, 3] >= 128)
    if len(xs) == 0:
        raise RuntimeError(f"No opaque pixels left in {src_path}")
    cropped = clean[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    ch, cw, _ = cropped.shape

    pad = 2
    avail_w = target_w - pad * 2
    avail_h = max_h - pad * 2
    scale = min(avail_w / cw, avail_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))

    snapped = crisp_block_downscale(cropped, nw, nh)
    snapped = clean_magenta_fringe(snapped)
    snapped = quantize_opaque(snapped, colors)

    canvas = np.zeros((nh + pad * 2, nw + pad * 2, 4), dtype=np.uint8)
    canvas[pad : pad + nh, pad : pad + nw] = snapped
    if outline:
        canvas = add_crisp_outline(canvas)
    return Image.fromarray(canvas, mode="RGBA")


def build_cottages() -> list[tuple[str, Image.Image]]:
    out_qa: list[tuple[str, Image.Image]] = []
    # Match cottage.png canvas (153x176) and groundAnchor (76, 138)
    cw, ch = 153, 176
    for bid, name, src in BUILDINGS:
        sprite = process_sprite(src, target_w=148, max_h=172, colors=48, outline=True)
        canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        # Bottom-align near y=170 (matching cottage.png's visual base ~172) and center horizontally
        ox = (cw - sprite.width) // 2
        oy = min(ch - sprite.height, max(0, 172 - sprite.height))
        canvas.paste(sprite, (ox, oy), sprite)

        bdir = ROOT / "assets/buildings" / bid
        bdir.mkdir(parents=True, exist_ok=True)
        canvas.save(bdir / f"{bid}.png")
        canvas.save(bdir / f"{bid}-idle.png")
        manifest = {
            "id": bid,
            "name": name,
            "pixelsPerWorldPixel": 1,
            "frameSize": {"width": cw, "height": ch},
            "groundAnchor": {"x": 76, "y": 138},
            "footprint": {
                "widthTiles": 1,
                "heightTiles": 1,
                "origin": "minimum-grid-corner",
                "centerOffset": {"gx": 0.5, "gy": 0.5},
                "cells": [{"gx": 0, "gy": 0}],
                "referenceTilePixels": {"width": 64, "height": 32},
            },
            "idle": {
                "file": f"{bid}-idle.png",
                "framesPerRow": 1,
                "durationMs": [1000],
                "playback": "loop",
                "animatedElements": [],
            },
        }
        (bdir / f"{bid}-animation.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print(f"Building {bid}: {canvas.size}")
        out_qa.append((bid, canvas))
    return out_qa


def build_props() -> list[tuple[str, Image.Image]]:
    out_qa: list[tuple[str, Image.Image]] = []
    detail_dir = ROOT / "assets/maps/lanternhold/props-detail"
    low_dir = ROOT / "assets/maps/lanternhold/props"
    detail_dir.mkdir(parents=True, exist_ok=True)
    low_dir.mkdir(parents=True, exist_ok=True)
    for pid, src, tw, mh, colors, outline in PROPS:
        img = process_sprite(src, target_w=tw, max_h=mh, colors=colors, outline=outline)
        img.save(detail_dir / f"{pid}.png")
        low = img.resize((max(1, img.width // 2), max(1, img.height // 2)), Image.Resampling.NEAREST)
        low.save(low_dir / f"{pid}.png")
        print(f"Prop {pid}: {img.size}")
        out_qa.append((pid, img))
    return out_qa


def expand_tileset() -> Image.Image:
    ts_detail_path = ROOT / "assets/maps/lanternhold/tileset-detail.png"
    ts_low_path = ROOT / "assets/maps/lanternhold/tileset.png"
    flagstone_path = ROOT / "assets/maps/lanternhold/materials/flagstone.png"

    orig = Image.open(ts_detail_path).convert("RGBA")
    # Preserve the first 3 rows (256x96) even if re-run
    base_rows = orig.crop((0, 0, 256, 96))
    tw, th = 64, 32

    # Exact diamond alpha mask from row 0, col 0
    diamond_mask = np.array(base_rows.crop((0, 0, tw, th)))[:, :, 3] > 0

    expanded = Image.new("RGBA", (256, 160), (0, 0, 0, 0))
    expanded.paste(base_rows, (0, 0))

    # Row 3: Plaza Flagstone (sampled from lanternhold/materials/flagstone.png rotated 45° for 2:1 iso alignment)
    flag_mat = Image.open(flagstone_path).convert("RGBA")
    # Tile 2x2 then rotate 45° so mortar lines align cleanly with isometric diamond edges
    tiled = Image.new("RGBA", (flag_mat.width * 2, flag_mat.height * 2))
    for ty in range(2):
        for tx in range(2):
            tiled.paste(flag_mat, (tx * flag_mat.width, ty * flag_mat.height))
    rot = tiled.rotate(45, resample=Image.Resampling.BILINEAR)
    # Crop a clean interior 160x160 square from the rotated sheet
    cx, cy = rot.width // 2, rot.height // 2
    flag_rot = rot.crop((cx - 80, cy - 80, cx + 80, cy + 80)).resize((128, 128), Image.Resampling.NEAREST)
    flag_arr = np.array(flag_rot).astype(np.float32)
    # Slightly brighten & warm up flagstone so it clearly contrasts with darker road cobble
    flag_arr[:, :, 0] = np.clip(flag_arr[:, :, 0] * 1.18 + 14, 0, 255)
    flag_arr[:, :, 1] = np.clip(flag_arr[:, :, 1] * 1.15 + 10, 0, 255)
    flag_arr[:, :, 2] = np.clip(flag_arr[:, :, 2] * 1.06 + 4, 0, 255)
    flag_warm = flag_arr.astype(np.uint8)

    offsets = [(0, 0), (32, 16), (64, 32), (16, 48)]
    for col, (ox, oy) in enumerate(offsets):
        tile = np.zeros((th, tw, 4), dtype=np.uint8)
        for y in range(th):
            for x in range(tw):
                if diamond_mask[y, x]:
                    # Isometric perspective squash: sample y*2 from flat texture
                    sx = (x + ox) % 128
                    sy = (y * 2 + oy) % 128
                    tile[y, x] = flag_warm[sy, sx]
                    tile[y, x, 3] = 255
        # Subtle diamond border highlight/grout for civic plaza crispness
        for y in range(th):
            for x in range(tw):
                if diamond_mask[y, x]:
                    edge_top = (y > 0 and not diamond_mask[y - 1, x]) or (x > 0 and not diamond_mask[y, x - 1])
                    if edge_top and (x + y) % 4 == 0:
                        tile[y, x, :3] = np.clip(tile[y, x, :3].astype(np.int16) - 18, 0, 255).astype(np.uint8)
        expanded.paste(Image.fromarray(tile, "RGBA"), (col * tw, 3 * th))

    # Row 4: Wildflower Meadow (built directly on Row 1 grass variants so edges blend 100% seamlessly)
    flower_palettes = [
        # (petal, center, stem)
        ((232, 92, 84, 255), (255, 224, 128, 255), (48, 82, 42, 255)),   # crimson blossom
        ((246, 206, 88, 255), (255, 245, 190, 255), (52, 88, 44, 255)),  # golden buttercup
        ((126, 178, 236, 255), (235, 245, 255, 255), (44, 78, 46, 255)), # sky-blue wildflower
        ((244, 236, 212, 255), (242, 194, 76, 255), (54, 86, 44, 255)),  # cream daisy
    ]
    # Deterministic flower cluster spots per variant (well inside the 64x32 diamond)
    variant_spots = [
        [(20, 14, 0), (34, 10, 1), (42, 17, 2), (28, 21, 3), (37, 23, 1)],
        [(24, 11, 1), (38, 13, 3), (18, 17, 2), (32, 19, 0), (44, 18, 1)],
        [(29, 9, 2), (21, 16, 3), (36, 15, 0), (45, 16, 3), (26, 22, 1)],
        [(23, 12, 3), (35, 11, 0), (41, 19, 1), (19, 18, 1), (31, 22, 2)],
    ]
    for col in range(4):
        grass_tile = base_rows.crop((col * tw, 1 * th, (col + 1) * tw, 2 * th)).copy()
        px = grass_tile.load()
        # Slightly freshen interior grass blades
        arr = np.array(grass_tile).astype(np.int16)
        arr[:, :, 1] = np.clip(arr[:, :, 1] + 5, 0, 255)
        grass_tile = Image.fromarray(arr.astype(np.uint8), "RGBA").copy()
        px = grass_tile.load()
        for fx, fy, p_idx in variant_spots[col]:
            petal, center, stem = flower_palettes[p_idx]
            # Tiny dark-green tuft/stem below
            for dx, dy in [(-1, 1), (0, 1), (1, 1), (0, 2)]:
                if 0 <= fx + dx < tw and 0 <= fy + dy < th and diamond_mask[fy + dy, fx + dx]:
                    px[fx + dx, fy + dy] = stem
            # 3-4px flower cluster
            for dx, dy in [(-1, 0), (1, 0), (0, -1)]:
                if 0 <= fx + dx < tw and 0 <= fy + dy < th and diamond_mask[fy + dy, fx + dx]:
                    px[fx + dx, fy + dy] = petal
            if diamond_mask[fy, fx]:
                px[fx, fy] = center
        expanded.paste(grass_tile, (col * tw, 4 * th))

    expanded.save(ts_detail_path)
    low = expanded.resize((128, 80), Image.Resampling.NEAREST)
    low.save(ts_low_path)
    print(f"Tileset expanded: {expanded.size} (detail) & {low.size} (low)")
    return expanded


def write_qa_sheet(items: list[tuple[str, Image.Image]], tileset: Image.Image) -> None:
    qa = Image.new("RGBA", (920, 440), (34, 42, 38, 255))
    draw = ImageDraw.Draw(qa)
    x, y = 16, 16
    row_h = 0
    for name, img in items:
        if x + max(img.width, 90) + 16 > qa.width:
            x = 16
            y += row_h + 28
            row_h = 0
        qa.paste(img, (x, y), img)
        draw.text((x, y + img.height + 2), name, fill=(240, 232, 200, 255))
        x += max(img.width, 90) + 18
        row_h = max(row_h, img.height)
    qa.paste(tileset, (640, 250), tileset)
    draw.text((640, 414), "tileset-detail (5 rows)", fill=(240, 232, 200, 255))
    out = ROOT / "art-drafts/qa-lanternhold-kit.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    qa.save(out)
    print(f"QA sheet saved: {out}")


def main() -> None:
    items = build_cottages() + build_props()
    ts = expand_tileset()
    write_qa_sheet(items, ts)


if __name__ == "__main__":
    main()
