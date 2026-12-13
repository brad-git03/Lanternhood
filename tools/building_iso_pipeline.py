#!/usr/bin/env python3
"""
The Last Lantern — 2:1 Isometric Building Art Pipeline (Nano Banana 3 Anti-Slop Tool)

Subcommands:
  guide   Generate an exact 2:1 isometric footprint guide PNG for Nano Banana 3.
  process Clean up raw Nano Banana 3 output into a crisp 1:1 (64x32/tile) pixel-art
          sprite with transparent background, quantized palette, 1px dark outline,
          auto-computed groundAnchor, and a 1x + 3x QA 2:1 grid-overlay preview.
"""

from __future__ import annotations

import argparse
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

TILE_W = 64
TILE_H = 32
HALF_W = TILE_W // 2  # 32
HALF_H = TILE_H // 2  # 16


def parse_tiles(spec: str) -> tuple[int, int]:
    parts = spec.lower().split("x")
    if len(parts) != 2:
        raise ValueError(f"Expected WxH tile spec (e.g. 2x2), got: {spec}")
    w, h = int(parts[0]), int(parts[1])
    if w < 1 or h < 1:
        raise ValueError("Tile dimensions must be >= 1")
    return w, h


def iso_project(gx: float, gy: float, origin_x: float, origin_y: float, scale: float = 1.0) -> tuple[float, float]:
    """True 2:1 orthographic isometric projection matching src/sim/iso.ts."""
    sx = origin_x + (gx - gy) * (HALF_W * scale)
    sy = origin_y + (gx + gy) * (HALF_H * scale)
    return sx, sy


def cmd_guide(args: argparse.Namespace) -> None:
    w_tiles, h_tiles = parse_tiles(args.tiles)
    size = args.size
    bg = (255, 0, 255, 255)  # Pure magenta chroma key
    img = Image.new("RGBA", (size, size), bg)
    draw = ImageDraw.Draw(img)

    # Size the WxH diamond to occupy ~62% of canvas width so steep roofs & overhangs fit comfortably
    native_diamond_w = (w_tiles + h_tiles) * HALF_W
    scale = (size * 0.62) / native_diamond_w

    # Position the diamond in the lower half (bottom vertex around 86% of canvas height)
    diamond_h = (w_tiles + h_tiles) * HALF_H * scale
    bottom_y = size * 0.86
    top_y = bottom_y - diamond_h
    # Center horizontally accounting for asymmetric W vs H
    cx_offset = (w_tiles - h_tiles) * HALF_W * scale * 0.5
    origin_x = size * 0.5 - cx_offset
    origin_y = top_y

    # Diamond corners: top(0,0), right(W,0), bottom(W,H), left(0,H)
    p_top = iso_project(0, 0, origin_x, origin_y, scale)
    p_right = iso_project(w_tiles, 0, origin_x, origin_y, scale)
    p_bottom = iso_project(w_tiles, h_tiles, origin_x, origin_y, scale)
    p_left = iso_project(0, h_tiles, origin_x, origin_y, scale)

    # Subtle neutral fill inside footprint so Nano Banana 3 sees the exact base plane
    draw.polygon([p_top, p_right, p_bottom, p_left], fill=(235, 232, 224, 255))

    # Internal 1x1 tile grid lines
    for gx in range(1, w_tiles):
        a = iso_project(gx, 0, origin_x, origin_y, scale)
        b = iso_project(gx, h_tiles, origin_x, origin_y, scale)
        draw.line([a, b], fill=(160, 160, 170, 255), width=2)
    for gy in range(1, h_tiles):
        a = iso_project(0, gy, origin_x, origin_y, scale)
        b = iso_project(w_tiles, gy, origin_x, origin_y, scale)
        draw.line([a, b], fill=(160, 160, 170, 255), width=2)

    # Faint vertical wall guide lines rising from the 4 corners to enforce 90-degree verticals
    wall_h = diamond_h * 0.95
    for pt in (p_left, p_bottom, p_right):
        top_pt = (pt[0], pt[1] - wall_h)
        # Draw dashed vertical line
        steps = 18
        for i in range(0, steps, 2):
            t0 = i / steps
            t1 = min(1.0, (i + 1) / steps)
            y0 = pt[1] + (top_pt[1] - pt[1]) * t0
            y1 = pt[1] + (top_pt[1] - pt[1]) * t1
            draw.line([(pt[0], y0), (pt[0], y1)], fill=(60, 60, 80, 255), width=2)

    # Crisp dark-navy footprint border
    draw.line([p_top, p_right, p_bottom, p_left, p_top], fill=(25, 25, 40, 255), width=4)

    # Highlight the entrance edge in warm amber-orange (SW = front-left, SE = front-right)
    if getattr(args, "facing", "sw") == "se":
        draw.line([p_bottom, p_right], fill=(230, 130, 30, 255), width=6)
    else:
        draw.line([p_left, p_bottom], fill=(230, 130, 30, 255), width=6)

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    print(f"Saved 2:1 isometric footprint guide ({w_tiles}x{h_tiles} tiles, {size}x{size}px) -> {out_path}")


def remove_backdrop(rgba: np.ndarray, tolerance: float = 58.0) -> np.ndarray:
    """Edge-connected flood-fill backdrop removal + magenta fringe cleanup."""
    h, w, _ = rgba.shape
    rgb = rgba[:, :, :3].astype(np.float32)

    # Sample the 4 corners (5x5 patches) to find the median background color
    patches = [
        rgb[0:5, 0:5].reshape(-1, 3),
        rgb[0:5, w - 5 : w].reshape(-1, 3),
        rgb[h - 5 : h, 0:5].reshape(-1, 3),
        rgb[h - 5 : h, w - 5 : w].reshape(-1, 3),
    ]
    bg_color = np.median(np.vstack(patches), axis=0)
    is_magenta_bg = (bg_color[0] > 180 and bg_color[2] > 180 and bg_color[1] < 90)

    # Color distance to detected background
    dist = np.linalg.norm(rgb - bg_color, axis=2)

    # Also treat strongly magenta pixels near edges as background if magenta chroma-key was used
    if is_magenta_bg:
        magenta_score = np.minimum(rgb[:, :, 0], rgb[:, :, 2]) - rgb[:, :, 1]
        bg_candidate = (dist <= tolerance) | (magenta_score > 95)
    else:
        bg_candidate = dist <= tolerance

    # Edge-connected flood fill from all 4 borders
    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if bg_candidate[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if bg_candidate[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and bg_candidate[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    out = rgba.copy()
    out[visited, 3] = 0

    # For magenta chroma-key, also key out enclosed interior magenta holes (e.g., under well arches, stall counters)
    if is_magenta_bg:
        interior_magenta = (
            (rgb[:, :, 0] > 110)
            & (rgb[:, :, 2] > 110)
            & (rgb[:, :, 1] < 105)
            & ((np.minimum(rgb[:, :, 0], rgb[:, :, 2]) - rgb[:, :, 1]) > 55)
        )
        out[interior_magenta, 3] = 0

        # 2-pass 1px anti-fringe cleanup on all magenta chroma borders (outer + interior holes)
        for _ in range(2):
            opaque = out[:, :, 3] > 0
            pad = np.pad(opaque, 1, mode="constant", constant_values=False)
            eroded = pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:]
            border = opaque & ~eroded
            magenta_fringe = border & ((np.minimum(rgb[:, :, 0], rgb[:, :, 2]) - rgb[:, :, 1]) > 30)
            out[magenta_fringe, 3] = 0

    # Remove tiny disconnected floating islands (< 24 raw pixels)
    opaque = out[:, :, 3] > 0
    seen = np.zeros((h, w), dtype=bool)
    for y in range(h):
        for x in range(w):
            if opaque[y, x] and not seen[y, x]:
                comp = []
                stack = [(y, x)]
                seen[y, x] = True
                while stack:
                    cy, cx = stack.pop()
                    comp.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and opaque[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True
                            stack.append((ny, nx))
                if len(comp) < 24:
                    for cy, cx in comp:
                        out[cy, cx, 3] = 0

    return out


def crisp_block_downscale(rgba: np.ndarray, target_w: int, target_h: int) -> np.ndarray:
    """
    Anti-mixel crisp pixel-grid downscale:
    For each target pixel cell, uses an alpha majority threshold (>= 45% opaque)
    and selects the representative pixel closest to the cell's median color (zero
    anti-aliasing, zero semi-transparent edge halo, preserves crisp pixel clusters).
    """
    src_h, src_w, _ = rgba.shape
    out = np.zeros((target_h, target_w, 4), dtype=np.uint8)

    y_edges = np.linspace(0, src_h, target_h + 1)
    x_edges = np.linspace(0, src_w, target_w + 1)

    for ty in range(target_h):
        y0 = int(round(y_edges[ty]))
        y1 = max(y0 + 1, int(round(y_edges[ty + 1])))
        for tx in range(target_w):
            x0 = int(round(x_edges[tx]))
            x1 = max(x0 + 1, int(round(x_edges[tx + 1])))
            cell = rgba[y0:y1, x0:x1]
            alpha = cell[:, :, 3]
            opaque_mask = alpha >= 128
            if opaque_mask.mean() < 0.45:
                continue
            pts = cell[opaque_mask][:, :3]
            # Pick the actual source pixel nearest to the median RGB (preserves crisp palette hues)
            med = np.median(pts, axis=0)
            idx = int(np.argmin(np.sum((pts.astype(np.float32) - med) ** 2, axis=1)))
            out[ty, tx, :3] = pts[idx]
            out[ty, tx, 3] = 255
    return out


def quantize_opaque(rgba: np.ndarray, max_colors: int) -> np.ndarray:
    """Quantize opaque pixels to a clean pixel-art palette with zero dithering."""
    if max_colors <= 0:
        return rgba
    h, w, _ = rgba.shape
    alpha = rgba[:, :, 3]
    opaque_mask = alpha >= 128
    if not np.any(opaque_mask):
        return rgba

    # Pack opaque pixels into a 1D-ish RGB strip so transparent pixels never pollute the palette
    opaque_rgb = rgba[opaque_mask][:, :3]
    n = len(opaque_rgb)
    strip_w = min(n, 256)
    strip_h = (n + strip_w - 1) // strip_w
    padded = np.zeros((strip_h * strip_w, 3), dtype=np.uint8)
    padded[:n] = opaque_rgb
    if n < len(padded):
        padded[n:] = opaque_rgb[0]
    strip_img = Image.fromarray(padded.reshape(strip_h, strip_w, 3), mode="RGB")
    quant_img = strip_img.quantize(colors=max_colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    quant_rgb = np.array(quant_img.convert("RGB")).reshape(-1, 3)[:n]

    out = rgba.copy()
    out[opaque_mask, :3] = quant_rgb
    out[opaque_mask, 3] = 255
    out[~opaque_mask, 3] = 0
    return out


def add_crisp_outline(rgba: np.ndarray, color: tuple[int, int, int] = (28, 21, 25)) -> np.ndarray:
    """Add a clean 1px dark-tinted silhouette outline where the outer edge isn't already dark."""
    out = rgba.copy()
    opaque = out[:, :, 3] >= 128
    h, w = opaque.shape

    # Compute luma of existing opaque pixels
    rgb = out[:, :, :3].astype(np.float32)
    luma = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]

    # Only add an external outline pixel if a 4-neighbor is opaque AND reasonably bright (not already a dark outline)
    need_outline = np.zeros((h, w), dtype=bool)
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        ny0, ny1 = max(0, -dy), min(h, h - dy)
        nx0, nx1 = max(0, -dx), min(w, w - dx)
        sy0, sy1 = max(0, dy), min(h, h + dy)
        sx0, sx1 = max(0, dx), min(w, w + dx)
        neighbor_opaque = opaque[sy0:sy1, sx0:sx1]
        neighbor_bright = luma[sy0:sy1, sx0:sx1] > 52
        need_outline[ny0:ny1, nx0:nx1] |= (~opaque[ny0:ny1, nx0:nx1]) & neighbor_opaque & neighbor_bright

    out[need_outline, :3] = color
    out[need_outline, 3] = 255
    return out


def render_qa_sheet(
    sprite: Image.Image,
    w_tiles: int,
    h_tiles: int,
    anchor_x: int,
    anchor_y: int,
) -> Image.Image:
    """Create a 1x + 3x QA preview compositing the sprite on an exact 64x32 2:1 isometric grid."""
    grid_pad_tiles = 2
    grid_w = w_tiles + grid_pad_tiles * 2
    grid_h = h_tiles + grid_pad_tiles * 2

    panel_w = max((grid_w + grid_h) * HALF_W + 64, sprite.width + 80)
    panel_h = max((grid_w + grid_h) * HALF_H + sprite.height + 40, sprite.height + 120)

    panel = Image.new("RGBA", (panel_w, panel_h), (38, 42, 48, 255))
    draw = ImageDraw.Draw(panel)

    # Center the WxH building diamond in the lower half of the QA panel
    diamond_h = (w_tiles + h_tiles) * HALF_H
    cx_offset = (w_tiles - h_tiles) * HALF_W * 0.5
    building_origin_x = panel_w * 0.5 - cx_offset
    building_origin_y = panel_h - diamond_h - 48 - grid_pad_tiles * HALF_H

    # Draw surrounding isometric grass-tone tiles
    for gx in range(-grid_pad_tiles, w_tiles + grid_pad_tiles):
        for gy in range(-grid_pad_tiles, h_tiles + grid_pad_tiles):
            p0 = iso_project(gx, gy, building_origin_x, building_origin_y)
            p1 = iso_project(gx + 1, gy, building_origin_x, building_origin_y)
            p2 = iso_project(gx + 1, gy + 1, building_origin_x, building_origin_y)
            p3 = iso_project(gx, gy + 1, building_origin_x, building_origin_y)
            in_fp = (0 <= gx < w_tiles) and (0 <= gy < h_tiles)
            fill = (68, 92, 74, 255) if not in_fp else (48, 112, 128, 255)
            outline = (90, 118, 96, 255) if not in_fp else (110, 220, 240, 255)
            draw.polygon([p0, p1, p2, p3], fill=fill, outline=outline)

    # Highlight the exact WxH footprint diamond outline & front-left road edge
    fp_top = iso_project(0, 0, building_origin_x, building_origin_y)
    fp_right = iso_project(w_tiles, 0, building_origin_x, building_origin_y)
    fp_bottom = iso_project(w_tiles, h_tiles, building_origin_x, building_origin_y)
    fp_left = iso_project(0, h_tiles, building_origin_x, building_origin_y)
    draw.line([fp_top, fp_right, fp_bottom, fp_left, fp_top], fill=(120, 245, 255, 255), width=1)
    draw.line([fp_left, fp_bottom], fill=(255, 190, 60, 255), width=2)

    # Building center anchor on the tile grid
    world_anchor_x, world_anchor_y = iso_project(w_tiles * 0.5, h_tiles * 0.5, building_origin_x, building_origin_y)
    paste_x = int(round(world_anchor_x - anchor_x))
    paste_y = int(round(world_anchor_y - anchor_y))
    panel.alpha_composite(sprite, (paste_x, paste_y))

    # Draw subtle translucent footprint guide lines OVER the bottom edge to verify flush 2:1 alignment
    overlay = Image.new("RGBA", (panel_w, panel_h), (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)
    odraw.line([fp_left, fp_bottom, fp_right], fill=(255, 220, 80, 140), width=1)
    # Small crosshair at groundAnchor
    ax, ay = int(round(world_anchor_x)), int(round(world_anchor_y))
    odraw.line([(ax - 4, ay), (ax + 4, ay)], fill=(255, 80, 80, 180), width=1)
    odraw.line([(ax, ay - 4), (ax, ay + 4)], fill=(255, 80, 80, 180), width=1)
    panel = Image.alpha_composite(panel, overlay)

    # Build combined 1x (left) + 3x nearest-neighbor zoom (right) QA sheet
    zoom = 3
    zoomed = panel.resize((panel_w * zoom, panel_h * zoom), resample=Image.Resampling.NEAREST)
    sheet_w = panel_w + 16 + zoomed.width
    sheet_h = zoomed.height
    sheet = Image.new("RGBA", (sheet_w, sheet_h), (24, 26, 30, 255))
    sheet.paste(panel, (0, (sheet_h - panel_h) // 2))
    sheet.paste(zoomed, (panel_w + 16, 0))
    return sheet


def cmd_process(args: argparse.Namespace) -> None:
    w_tiles, h_tiles = parse_tiles(args.tiles)
    src_img = Image.open(args.input).convert("RGBA")
    rgba = np.array(src_img)

    # 1. Backdrop removal
    clean = remove_backdrop(rgba, tolerance=args.tolerance)

    # Crop tightly around opaque pixels
    ys, xs = np.where(clean[:, :, 3] >= 128)
    if len(xs) == 0:
        raise RuntimeError("No opaque pixels left after backdrop removal! Try lowering --tolerance.")
    cropped = clean[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    crop_h, crop_w, _ = cropped.shape

    # 2. Target native 1:1 width (pixelsPerWorldPixel = 1, 64x32 per tile)
    native_diamond_w = (w_tiles + h_tiles) * HALF_W
    target_w = int(round(native_diamond_w * args.width_scale))
    target_h = max(1, int(round(crop_h * (target_w / crop_w))))

    snapped = crisp_block_downscale(cropped, target_w, target_h)

    # 3. Palette quantization
    snapped = quantize_opaque(snapped, args.colors)

    # 4. Pad canvas & optional 1px dark outline
    pad = args.pad
    canvas = np.zeros((target_h + pad * 2, target_w + pad * 2, 4), dtype=np.uint8)
    canvas[pad : pad + target_h, pad : pad + target_w] = snapped

    if not args.no_outline:
        canvas = add_crisp_outline(canvas)

    # Compute exact groundAnchor (center of the WxH isometric base diamond)
    ys2, xs2 = np.where(canvas[:, :, 3] >= 128)
    bottom_y = int(ys2.max())
    center_x = int(round((xs2.min() + xs2.max()) * 0.5))
    diamond_h = (w_tiles + h_tiles) * HALF_H
    anchor_x = center_x
    anchor_y = bottom_y - (diamond_h // 2) + args.anchor_y_offset

    out_img = Image.fromarray(canvas, mode="RGBA")
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_img.save(out_path)

    meta = {
        "pixelsPerWorldPixel": 1,
        "frameSize": {"width": out_img.width, "height": out_img.height},
        "groundAnchor": {"x": anchor_x, "y": anchor_y},
        "footprint": {
            "widthTiles": w_tiles,
            "heightTiles": h_tiles,
            "origin": "minimum-grid-corner",
            "centerOffset": {"gx": w_tiles * 0.5, "gy": h_tiles * 0.5},
            "referenceTilePixels": {"width": TILE_W, "height": TILE_H},
        },
    }
    print(f"Saved crisp 1:1 sprite -> {out_path}")
    print(json.dumps(meta, indent=2))

    if args.qa_out:
        qa_img = render_qa_sheet(out_img, w_tiles, h_tiles, anchor_x, anchor_y)
        qa_path = Path(args.qa_out)
        qa_path.parent.mkdir(parents=True, exist_ok=True)
        qa_img.save(qa_path)
        print(f"Saved QA 2:1 grid overlay (1x + 3x zoom) -> {qa_path}")


def cmd_idle(args: argparse.Namespace) -> None:
    """Build a crisp multi-frame *-idle.png strip with subtle warm lantern/window pulse."""
    base = Image.open(args.input).convert("RGBA")
    arr = np.array(base)
    h, w, _ = arr.shape
    frames = args.frames
    # Subtle warm brightness multipliers for glowing amber/yellow window & lantern pixels
    if frames == 4:
        gains = [1.00, 1.07, 0.94, 1.04]
    elif frames == 5:
        gains = [1.00, 1.07, 0.95, 1.04, 0.97]
    else:
        gains = [1.0 + 0.06 * np.sin(2 * np.pi * i / frames) for i in range(frames)]

    rgb = arr[:, :, :3].astype(np.float32)
    alpha = arr[:, :, 3]
    # Detect warm glowing amber/yellow pixels (high R, medium-high G, lower B)
    warm_glow = (
        (alpha >= 128)
        & (rgb[:, :, 0] >= 185)
        & (rgb[:, :, 1] >= 120)
        & ((rgb[:, :, 0] - rgb[:, :, 2]) >= 65)
    )

    strip = Image.new("RGBA", (w * frames, h), (0, 0, 0, 0))
    for i, gain in enumerate(gains):
        f = arr.copy()
        if gain != 1.0:
            mod = rgb.copy()
            mod[warm_glow, 0] = np.clip(mod[warm_glow, 0] * gain, 0, 255)
            mod[warm_glow, 1] = np.clip(mod[warm_glow, 1] * (0.5 + 0.5 * gain), 0, 255)
            f[:, :, :3] = mod.astype(np.uint8)
        strip.paste(Image.fromarray(f, mode="RGBA"), (i * w, 0))

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    strip.save(out_path)
    print(f"Saved {frames}-frame idle strip ({w*frames}x{h}) -> {out_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="2:1 Isometric Building Art Pipeline for Nano Banana 3")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_guide = sub.add_parser("guide", help="Generate a 2:1 isometric diamond footprint guide PNG")
    p_guide.add_argument("--tiles", required=True, help="Tile footprint WxH (e.g. 2x2, 3x2, 4x4)")
    p_guide.add_argument("--facing", choices=["sw", "se"], default="sw", help="Front entrance edge: sw (front-left) or se (front-right)")
    p_guide.add_argument("--size", type=int, default=1024, help="Square guide image size in px (default: 1024)")
    p_guide.add_argument("--out", required=True, help="Output guide PNG path")
    p_guide.set_defaults(func=cmd_guide)

    p_proc = sub.add_parser("process", help="Post-process raw Nano Banana 3 output into crisp 1:1 pixel art")
    p_proc.add_argument("--input", required=True, help="Raw Nano Banana 3 PNG path")
    p_proc.add_argument("--tiles", required=True, help="Tile footprint WxH (e.g. 2x2)")
    p_proc.add_argument("--out", required=True, help="Output transparent 1:1 pixel-art PNG path")
    p_proc.add_argument("--qa-out", default="", help="Optional QA 2:1 grid-overlay PNG path")
    p_proc.add_argument("--colors", type=int, default=48, help="Max quantized colors (default: 48, 0 to disable)")
    p_proc.add_argument("--width-scale", type=float, default=1.10, help="Sprite width / diamond width for roof overhangs (default: 1.10)")
    p_proc.add_argument("--tolerance", type=float, default=58.0, help="Backdrop color removal tolerance (default: 58)")
    p_proc.add_argument("--pad", type=int, default=6, help="Transparent padding around sprite in px (default: 6)")
    p_proc.add_argument("--anchor-y-offset", type=int, default=0, help="Manual Y nudge for groundAnchor in px")
    p_proc.add_argument("--no-outline", action="store_true", help="Skip adding 1px dark silhouette outline")
    p_proc.set_defaults(func=cmd_process)

    p_idle = sub.add_parser("idle", help="Create a crisp multi-frame idle strip with warm lantern/window pulse")
    p_idle.add_argument("--input", required=True, help="Static 1:1 transparent PNG path")
    p_idle.add_argument("--frames", type=int, default=4, help="Number of frames (default: 4)")
    p_idle.add_argument("--out", required=True, help="Output *-idle.png strip path")
    p_idle.set_defaults(func=cmd_idle)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
