"""Build 4-direction transparent backwear spritesheets and Rogue v2 composite preview GIF."""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1]
BACKWEAR_DIR = ROOT / "assets" / "characters" / "backwear"
ROGUE_MODULAR = ROOT / "assets" / "characters" / "rogue" / "modular"

CELL = 96
DIRECTIONS = ("se", "sw", "nw", "ne")
WING_ANCHOR = (48, 52)
WING_DURATIONS = [110, 95, 100, 90, 105, 100]


def chroma_key(im: Image.Image) -> Image.Image:
    rgba = im.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0 or (g >= 240 and r <= 20 and b <= 20):
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (r, g, b, 255)
    return rgba


def build_raven_wings() -> tuple[Path, dict[str, list[Image.Image]]]:
    raven_dir = BACKWEAR_DIR / "raven"
    src = chroma_key(Image.open(raven_dir / "raven.png"))
    cols = src.width // CELL
    assert cols == 6 and src.height == CELL * 2, f"Expected 576x192, got {src.size}"

    frames: dict[str, list[Image.Image]] = {
        "se": [src.crop((c * CELL, 0, (c + 1) * CELL, CELL)) for c in range(cols)],
        "ne": [src.crop((c * CELL, CELL, (c + 1) * CELL, CELL * 2)) for c in range(cols)],
    }
    frames["sw"] = [ImageOps.mirror(f) for f in frames["se"]]
    frames["nw"] = [ImageOps.mirror(f) for f in frames["ne"]]

    sheet = Image.new("RGBA", (CELL * cols, CELL * len(DIRECTIONS)), (0, 0, 0, 0))
    for r, d in enumerate(DIRECTIONS):
        for c in range(cols):
            sheet.alpha_composite(frames[d][c], (c * CELL, r * CELL))
    out_sheet = raven_dir / "raven-4dir.png"
    sheet.save(out_sheet)

    manifest = {
        "id": "raven-wings",
        "name": "Raven Wings",
        "slot": "backwear",
        "sheet": "raven-4dir.png",
        "frameSize": {"width": CELL, "height": CELL},
        "anchor": {"x": WING_ANCHOR[0], "y": WING_ANCHOR[1]},
        "rowOrder": list(DIRECTIONS),
        "framesPerDirection": cols,
        "durationMs": WING_DURATIONS,
        "playback": "loop",
        "behindDirections": ["se", "sw"],
        "frontDirections": ["ne", "nw"],
    }
    (raven_dir / "raven.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {out_sheet} and raven.json")
    return raven_dir, frames


def torso_back_anchor(body_cell: Image.Image, direction: str) -> tuple[int, int]:
    """Compute the upper-back attachment point of a character frame."""
    bbox = body_cell.getbbox()
    if not bbox:
        return WING_ANCHOR
    left, top, right, bottom = bbox
    cx = round((left + right) / 2)
    # Upper back sits ~54% down from top of hood/head (right at the shoulder blades below the hood)
    cy = round(top + (bottom - top) * 0.54)
    # Slight perspective tuck behind the shoulders
    dx = -2 if direction in ("se", "ne") else 2
    return (cx + dx, cy)


def build_rogue_preview_gif(raven_dir: Path, wing_frames: dict[str, list[Image.Image]]) -> Path:
    manifest = json.loads((ROGUE_MODULAR / "animation-and-equipment.json").read_text(encoding="utf-8"))
    clips = [
        ("IDLE", "idle", 2),
        ("WALK (SPRINT)", "walk", 2),
        ("DUAL-DAGGER COMBO", "twin-strike", 2),
        ("BACKSTAB", "backstab", 1),
        ("FAN OF KNIVES", "fan-of-knives", 1),
    ]

    scale = 3
    header_h = 26
    pad = 12
    panel_w = CELL * 2 * scale + pad * 3
    panel_h = header_h + CELL * scale + pad * 2

    out_frames: list[Image.Image] = []
    out_durs: list[int] = []
    wing_idx = 0

    for label, clip, loops in clips:
        spec = manifest["clips"][clip]
        n = spec["framesPerDirection"]
        body_sheet = Image.open(ROGUE_MODULAR / f"rogue-body-{clip}-4dir.png").convert("RGBA")
        gear_sheet = Image.open(ROGUE_MODULAR / f"rogue-hand-gear-{clip}-4dir.png").convert("RGBA")

        for _ in range(loops):
            for i in range(n):
                panel = Image.new("RGBA", (panel_w, panel_h), (22, 25, 38, 255))
                draw = ImageDraw.Draw(panel)
                fy = header_h + pad + 70 * scale
                draw.line([(pad, fy), (panel_w - pad, fy)], fill=(52, 58, 86, 255), width=1)
                draw.text((pad, 7), f"ROGUE v2 + RAVEN WINGS  |  {label}  [{i + 1}/{n}]", fill=(235, 224, 200, 255))

                w_frame_idx = wing_idx % 6
                wing_idx += 1

                for col_idx, d in enumerate(("se", "ne")):
                    row_idx = DIRECTIONS.index(d)
                    body = body_sheet.crop((i * CELL, row_idx * CELL, (i + 1) * CELL, (row_idx + 1) * CELL))
                    gear = gear_sheet.crop((i * CELL, row_idx * CELL, (i + 1) * CELL, (row_idx + 1) * CELL))
                    wing = wing_frames[d][w_frame_idx]

                    bx, by = torso_back_anchor(body, d)
                    dx = bx - WING_ANCHOR[0]
                    dy = by - WING_ANCHOR[1]

                    comp = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
                    # SE: wings behind body; NE: wings in front of body's back
                    if d in ("se", "sw"):
                        comp.alpha_composite(wing, (dx, dy))
                        comp.alpha_composite(body)
                        comp.alpha_composite(gear)
                    else:
                        comp.alpha_composite(body)
                        comp.alpha_composite(gear)
                        comp.alpha_composite(wing, (dx, dy))

                    zoomed = comp.resize((CELL * scale, CELL * scale), Image.Resampling.NEAREST)
                    ox = pad + col_idx * (CELL * scale + pad)
                    oy = header_h + pad
                    panel.alpha_composite(zoomed, (ox, oy))
                    draw.text((ox + 6, oy + CELL * scale - 14), d.upper(), fill=(140, 150, 185, 255))

                out_frames.append(panel.convert("RGB"))
                dur = spec["durationMs"][i]
                out_durs.append(dur if dur > 0 else 600)

    gif_path = raven_dir / "rogue-raven-wings-preview.gif"
    out_frames[0].save(
        gif_path,
        save_all=True,
        append_images=out_frames[1:],
        duration=out_durs,
        loop=0,
        disposal=2,
    )
    print(f"Wrote composite preview GIF: {gif_path} ({len(out_frames)} frames)")
    return gif_path


if __name__ == "__main__":
    raven_dir, wing_frames = build_raven_wings()
    build_rogue_preview_gif(raven_dir, wing_frames)
