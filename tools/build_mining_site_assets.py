"""Build game-ready Mining Site isometric assets from raw generated sheets.

Reads the 5 source sheets in `assets/maps/mining-site/raw/` and writes:
- `assets/maps/mining-site/tileset.png` (256x96, 4x3 of 64x32 isometric diamonds)
- `assets/maps/mining-site/storage-cart/` (empty/low/mid/full PNGs, 4-frame sheet, manifest)
- `assets/maps/mining-site/crystals/` (cyan & purple full/chipped/root PNGs, stage strips, manifest)
- `assets/maps/mining-site/props/` (4 cavern props + manifest)
"""

from __future__ import annotations

import json
from collections import deque
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets" / "maps" / "mining-site"
RAW_DIR = OUT_DIR / "raw"
REF_TILESET = ROOT / "assets" / "maps" / "frostveil-tundra" / "tileset.png"


def remove_white_bg(img: Image.Image, threshold: int = 238, soft: int = 212) -> Image.Image:
    """Flood-fill remove exterior near-white background while keeping interior white highlights."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_bg(r: int, g: int, b: int) -> bool:
        return r >= threshold and g >= threshold and b >= threshold and max(r, g, b) - min(r, g, b) <= 18

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def seed(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, _ = px[x, y]
        if is_bg(r, g, b):
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    r, g, b, _ = px[nx, ny]
                    if is_bg(r, g, b):
                        visited[idx] = 1
                        q.append((nx, ny))

    # Defringe 1px border of bright white JPEG halo touching transparent background.
    to_clear: list[tuple[int, int]] = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r >= soft and g >= soft and b >= soft and max(r, g, b) - min(r, g, b) <= 22:
                if (
                    px[x - 1, y][3] == 0
                    or px[x + 1, y][3] == 0
                    or px[x, y - 1][3] == 0
                    or px[x, y + 1][3] == 0
                ):
                    to_clear.append((x, y))
    for x, y in to_clear:
        px[x, y] = (0, 0, 0, 0)

    return rgba


def trim_alpha(img: Image.Image) -> Image.Image:
    bbox = img.getbbox()
    return img.crop(bbox) if bbox else img


def fit_to_canvas(
    sprite: Image.Image,
    canvas_w: int,
    canvas_h: int,
    max_w: int,
    max_h: int,
    bottom_pad: int = 4,
) -> Image.Image:
    """Scale sprite cleanly to fit within (max_w, max_h) and bottom-center on (canvas_w, canvas_h)."""
    sw, sh = sprite.size
    scale = min(max_w / sw, max_h / sh)
    nw = max(1, round(sw * scale))
    nh = max(1, round(sh * scale))
    resized = sprite.resize((nw, nh), Image.Resampling.LANCZOS)
    # Crisp alpha cutoff so pixel art stays clean without hazy edges.
    px = resized.load()
    for y in range(nh):
        for x in range(nw):
            r, g, b, a = px[x, y]
            px[x, y] = (r, g, b, 255 if a >= 128 else 0)
    canvas = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    ox = (canvas_w - nw) // 2
    oy = canvas_h - bottom_pad - nh
    canvas.paste(resized, (ox, oy), resized)
    return canvas


def build_tileset() -> None:
    raw = Image.open(RAW_DIR / "tileset-raw.jpg")
    w, h = raw.size
    ref = Image.open(REF_TILESET).convert("RGBA")
    # Extract exact 64x32 isometric diamond alpha mask from reference tileset tile (0,0).
    ref_tile = ref.crop((0, 0, 64, 32))
    mask_px = ref_tile.load()

    out = Image.new("RGBA", (256, 96), (0, 0, 0, 0))
    cell_w = w / 4
    cell_h = h / 3

    for row in range(3):
        for col in range(4):
            cell = raw.crop(
                (round(col * cell_w), round(row * cell_h), round((col + 1) * cell_w), round((row + 1) * cell_h))
            )
            clean = trim_alpha(remove_white_bg(cell, threshold=235, soft=205))
            # Slightly inset by 2px before scaling to avoid any edge white artifacts, then apply exact diamond mask.
            cw, ch = clean.size
            inset = clean.crop((2, 2, max(3, cw - 2), max(3, ch - 2)))
            tile = inset.resize((64, 32), Image.Resampling.LANCZOS)
            tpx = tile.load()
            for y in range(32):
                for x in range(64):
                    if mask_px[x, y][3] == 0:
                        tpx[x, y] = (0, 0, 0, 0)
                    else:
                        r, g, b, a = tpx[x, y]
                        tpx[x, y] = (r, g, b, 255)
            out.paste(tile, (col * 64, row * 32))

    out.save(OUT_DIR / "tileset.png")
    print("Wrote", OUT_DIR / "tileset.png", out.size)


def build_storage_cart() -> None:
    raw = Image.open(RAW_DIR / "storage-cart-states.jpg")
    w, h = raw.size
    hw, hh = w // 2, h // 2
    # 2x2 quadrants: empty, low, mid, full
    names = ["empty", "low", "mid", "full"]
    quads = [
        raw.crop((0, 0, hw, hh)),
        raw.crop((hw, 0, w, hh)),
        raw.crop((0, hh, hw, h)),
        raw.crop((hw, hh, w, h)),
    ]
    cleaned = [remove_white_bg(q, threshold=240, soft=220) for q in quads]

    # Trim each quadrant individually, scale uniformly using the largest (full) cart,
    # and bottom-center every state on the exact same ground baseline so wheels never jump!
    trimmed = [trim_alpha(c) for c in cleaned]
    max_sw = max(t.size[0] for t in trimmed)
    max_sh = max(t.size[1] for t in trimmed)

    # 2.5 x 2.5 isometric tiles at 64x32 -> width ~160px, height ~156px
    frame_w, frame_h = 160, 156
    scale = min(152 / max_sw, 146 / max_sh)
    cart_dir = OUT_DIR / "storage-cart"
    cart_dir.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGBA", (frame_w * 4, frame_h), (0, 0, 0, 0))

    for idx, (name, t) in enumerate(zip(names, trimmed)):
        nw = max(1, round(t.size[0] * scale))
        nh = max(1, round(t.size[1] * scale))
        resized = t.resize((nw, nh), Image.Resampling.LANCZOS)
        px = resized.load()
        for y in range(nh):
            for x in range(nw):
                r, g, b, a = px[x, y]
                px[x, y] = (r, g, b, 255 if a >= 128 else 0)
        frame = Image.new("RGBA", (frame_w, frame_h), (0, 0, 0, 0))
        ox = (frame_w - nw) // 2
        oy = frame_h - 6 - nh
        frame.paste(resized, (ox, oy), resized)
        frame.save(cart_dir / f"storage-cart-{name}.png")
        sheet.paste(frame, (idx * frame_w, 0))

    sheet.save(cart_dir / "storage-cart-sheet.png")
    manifest = {
        "sheet": "storage-cart-sheet.png",
        "frameSize": {"width": frame_w, "height": frame_h},
        "footprint": [2.5, 2.5],
        "groundAnchor": {"x": frame_w // 2, "y": frame_h - 32},
        "states": names,
        "frames": {n: f"storage-cart-{n}.png" for n in names},
    }
    (cart_dir / "storage-cart.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print("Wrote", cart_dir / "storage-cart-sheet.png", sheet.size)


def is_crystal_pixel(r: int, g: int, b: int, a: int, color: str) -> bool:
    """Detect crystal facet pixels (excluding dark outlines and slate rock base)."""
    if a < 128:
        return False
    # Exclude dark outlines & low-saturation grey/blue-slate rock
    sat = max(r, g, b) - min(r, g, b)
    lum = (r + g + b) / 3
    if lum < 75:
        return False
    if color == "cyan":
        # Slate rock is low-saturation blue-grey; cyan crystals have strong cyan/aqua saturation.
        return sat >= 55 and g >= r + 35 and b >= r + 45
    # purple amethyst
    return sat >= 32 and b >= g + 16 and r >= g + 8


def draw_sparkle(px, w: int, h: int, cx: int, cy: int, radius: int, core: tuple[int, int, int], halo: tuple[int, int, int]) -> None:
    """Stamp a crisp 4-point pixel-art star sparkle."""
    if 0 <= cx < w and 0 <= cy < h:
        px[cx, cy] = (*core, 255)
    for d in range(1, radius + 1):
        col = core if d == 1 else halo
        for nx, ny in ((cx - d, cy), (cx + d, cy), (cx, cy - d), (cx, cy + d)):
            if 0 <= nx < w and 0 <= ny < h:
                px[nx, ny] = (*col, 255)


def make_shimmer_row(stage_img: Image.Image, color: str, stage: str) -> list[Image.Image]:
    """Build 6 shimmer frames (frame 0 = base, frames 1..5 = diagonal glint sweep + pixel sparkle)."""
    w, h = stage_img.size
    base_px = stage_img.load()
    crystal_coords = [
        (x, y)
        for y in range(h)
        for x in range(w)
        if is_crystal_pixel(*base_px[x, y], color)
    ]
    if not crystal_coords:
        return [stage_img.copy() for _ in range(6)]

    # Diagonal coordinate u = x + y across crystal pixels for a clean top-left -> bottom-right glint sweep.
    us = [x + y for x, y in crystal_coords]
    u_min, u_max = min(us), max(us)
    u_span = max(1, u_max - u_min)

    # Pick sparkle anchor near the highest bright crystal tip.
    top_pts = sorted(crystal_coords, key=lambda p: (p[1], abs(p[0] - w // 2)))
    sparkle_x, sparkle_y = top_pts[min(3, len(top_pts) - 1)]
    # Secondary smaller sparkle on the right/lower facet for full & chipped stages.
    right_pts = sorted(crystal_coords, key=lambda p: (-p[0], p[1]))
    sparkle2_x, sparkle2_y = right_pts[min(4, len(right_pts) - 1)]

    tint = (210, 252, 255) if color == "cyan" else (246, 224, 255)
    core = (255, 255, 255)

    frames: list[Image.Image] = [stage_img.copy()]
    for step in range(5):
        fr = stage_img.copy()
        px = fr.load()
        t = (step + 0.5) / 5.0
        band_center = u_min + t * u_span
        band_half = max(2.6, u_span * 0.10)

        for x, y in crystal_coords:
            dist = abs((x + y) - band_center)
            if dist <= band_half:
                r, g, b, a = px[x, y]
                strength = 1.0 - (dist / band_half)
                # Core of the glint goes crisp bright white-tinted; outer edge subtly brightens.
                blend = 0.82 if strength > 0.55 else 0.42
                nr = min(255, round(r + (255 - r) * blend))
                ng = min(255, round(g + (255 - g) * blend))
                nb = min(255, round(b + (255 - b) * blend))
                px[x, y] = (nr, ng, nb, a)

        # Peak pixel-art star sparkles during mid-sweep.
        if step == 1:
            draw_sparkle(px, w, h, sparkle_x, sparkle_y, 2, core, tint)
        elif step == 2:
            draw_sparkle(px, w, h, sparkle_x, sparkle_y, 3 if stage != "root" else 2, core, tint)
        elif step == 3:
            draw_sparkle(px, w, h, sparkle_x, sparkle_y, 1, core, tint)
            if stage != "root":
                draw_sparkle(px, w, h, sparkle2_x, sparkle2_y, 2, core, tint)
        elif step == 4 and stage != "root":
            draw_sparkle(px, w, h, sparkle2_x, sparkle2_y, 1, core, tint)

        frames.append(fr)

    return frames


def build_crystals() -> None:
    crys_dir = OUT_DIR / "crystals"
    crys_dir.mkdir(parents=True, exist_ok=True)
    frame_w, frame_h = 64, 64
    stages = ["full", "chipped", "root"]
    shimmer_frames = 6

    for color in ("cyan", "purple"):
        raw = Image.open(RAW_DIR / f"{color}-crystal-stages.jpg")
        w, h = raw.size
        third = w // 3
        crops = [
            raw.crop((0, 0, third, h)),
            raw.crop((third, 0, third * 2, h)),
            raw.crop((third * 2, 0, w, h)),
        ]
        cleaned = [remove_white_bg(c, threshold=242, soft=225) for c in crops]

        # Align all 3 stages to the full stage's scale and bottom baseline so the rock base never jumps!
        bboxes = [c.getbbox() for c in cleaned]
        full_box = bboxes[0]
        full_w = full_box[2] - full_box[0]
        full_h = full_box[3] - full_box[1]
        scale = min(56 / full_w, 58 / full_h)

        strip = Image.new("RGBA", (frame_w * 3, frame_h), (0, 0, 0, 0))
        shimmer = Image.new("RGBA", (frame_w * shimmer_frames, frame_h * len(stages)), (0, 0, 0, 0))
        for idx, (stage, c, box) in enumerate(zip(stages, cleaned, bboxes)):
            trimmed = c.crop(box)
            nw = max(1, round(trimmed.size[0] * scale))
            nh = max(1, round(trimmed.size[1] * scale))
            resized = trimmed.resize((nw, nh), Image.Resampling.LANCZOS)
            px = resized.load()
            for y in range(nh):
                for x in range(nw):
                    r, g, b, a = px[x, y]
                    px[x, y] = (r, g, b, 255 if a >= 128 else 0)
            canvas = Image.new("RGBA", (frame_w, frame_h), (0, 0, 0, 0))
            ox = (frame_w - nw) // 2
            oy = frame_h - 4 - nh
            canvas.paste(resized, (ox, oy), resized)
            canvas.save(crys_dir / f"{color}-crystal-{stage}.png")
            strip.paste(canvas, (idx * frame_w, 0))

            row_frames = make_shimmer_row(canvas, color, stage)
            for col, fr in enumerate(row_frames):
                shimmer.paste(fr, (col * frame_w, idx * frame_h))

        strip.save(crys_dir / f"{color}-crystal-stages.png")
        shimmer.save(crys_dir / f"{color}-crystal-shimmer.png")
        print("Wrote", crys_dir / f"{color}-crystal-stages.png", strip.size)
        print("Wrote", crys_dir / f"{color}-crystal-shimmer.png", shimmer.size)

    manifest = {
        "frameSize": {"width": frame_w, "height": frame_h},
        "groundAnchor": {"x": 32, "y": 54},
        "colors": ["cyan", "purple"],
        "rowOrder": stages,
        "stages": stages,
        "sheetPattern": "{color}-crystal-shimmer.png",
        "stagesPattern": "{color}-crystal-stages.png",
        "staticPattern": "{color}-crystal-{stage}.png",
        "shimmer": {
            "framesPerState": shimmer_frames,
            "durationMs": [720, 85, 85, 85, 85, 85],
            "playback": "loop",
            "frameOrder": "left to right within the active state row",
        },
    }
    (crys_dir / "crystals.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


def build_props() -> None:
    raw = Image.open(RAW_DIR / "cavern-props.jpg")
    w, h = raw.size
    hw, hh = w // 2, h // 2
    specs = [
        ("cavern-stalagmite", (0, 0, hw, hh), (104, 112), (96, 104), [2, 2], 78),
        ("mining-lantern-post", (hw, 0, w, hh), (64, 96), (56, 88), [1, 1], 84),
        ("mine-tool-crate", (0, hh, hw, h), (96, 84), (88, 76), [2, 2], 62),
        ("raid-gate-arch", (hw, hh, w, h), (184, 192), (176, 184), [4, 2], 146),
    ]
    props_dir = OUT_DIR / "props"
    props_dir.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, object] = {}

    for name, box, (cw, ch), (mw, mh), footprint, anchor_y in specs:
        clean = trim_alpha(remove_white_bg(raw.crop(box), threshold=240, soft=220))
        frame = fit_to_canvas(clean, cw, ch, max_w=mw, max_h=mh, bottom_pad=4)
        frame.save(props_dir / f"{name}.png")
        manifest[name] = {
            "image": f"{name}.png",
            "frameSize": {"width": cw, "height": ch},
            "footprint": footprint,
            "groundAnchor": {"x": cw // 2, "y": anchor_y},
        }
        print("Wrote", props_dir / f"{name}.png", frame.size)

    (props_dir / "props.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    build_tileset()
    build_storage_cart()
    build_crystals()
    build_props()


if __name__ == "__main__":
    main()
