"""Monster expansion pipeline: prompt/reference packs + high-frame pixel sheet packer.

Supports Nano Banana (primary) and Astra GPT 6.3 (drop-in fallback) via
structured prompt packs, then deterministically cleans, normalizes, mirrors
(SE -> SW, NE -> NW), packs, and builds a side-by-side HTML QA preview.

Usage:
  python tools/monster_pipeline.py list
  python tools/monster_pipeline.py prepare field-boar
  python tools/monster_pipeline.py prepare --biome fields
  python tools/monster_pipeline.py pack field-boar [--quantize 28] [--outline]
"""

from __future__ import annotations

import argparse
import json
import math
import shutil
from collections import deque
from pathlib import Path
from statistics import median
from typing import Any

from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parent.parent
ROSTER_PATH = ROOT / "tools" / "monster_expansion_roster.json"
MONSTERS_DIR = ROOT / "assets" / "monsters"
ACTIONS = ("idle", "walk", "attack", "death")
REF_SKELETON = MONSTERS_DIR / "crypt-skeleton" / "crypt-skeleton-attack-4dir.png"
REF_EARTHLIAR = MONSTERS_DIR / "earthliar" / "earthliar-attack-4dir.png"


def load_roster() -> dict[str, Any]:
    return json.loads(ROSTER_PATH.read_text(encoding="utf-8"))


def get_actions(monster: dict[str, Any]) -> tuple[str, ...]:
    return tuple(monster.get("actions", ACTIONS))


def get_cell_size(roster: dict[str, Any], monster: dict[str, Any]) -> int:
    if "cellSize" in monster:
        return int(monster["cellSize"])
    footprint = float(monster.get("footprint", 1))
    return round(int(roster["defaults"]["cellSize"]) * footprint)


def get_manifest_name(monster_id: str, monster: dict[str, Any]) -> str:
    return str(monster.get("manifestName", f"{monster_id}-animation.json"))


def get_sheet_pattern(monster_id: str, monster: dict[str, Any]) -> str:
    return str(monster.get("sheetPattern", f"{monster_id}-{{action}}-4dir.png"))


def get_clip_config(roster: dict[str, Any], monster: dict[str, Any], action: str) -> dict[str, Any]:
    pool = roster["defaults"]["bossClips"] if monster.get("isBoss") else roster["defaults"]["clips"]
    base = dict(pool[action])
    overrides = monster.get("clips", {}).get(action, {})
    base.update(overrides)
    return base


def build_style_reference_sheet(dest: Path) -> None:
    """Create a 4x nearest-neighbor reference collage of Crypt Skeleton & Earthliar."""
    scale = 4
    pad = 16
    cell = 48 * scale

    skel = Image.open(REF_SKELETON).convert("RGBA")
    liar = Image.open(REF_EARTHLIAR).convert("RGBA")

    # Grab SE (row 0, col 0 & 2) and NE (row 3, col 0 & 2) from both references
    samples: list[tuple[str, Image.Image]] = [
        ("Crypt Skeleton SE (idle/ready)", skel.crop((0, 0, 48, 48))),
        ("Crypt Skeleton SE (impact)", skel.crop((96, 0, 144, 48))),
        ("Crypt Skeleton NE (back)", skel.crop((0, 144, 48, 192))),
        ("Earthliar SE (idle/ready)", liar.crop((0, 0, 48, 48))),
        ("Earthliar SE (impact)", liar.crop((96, 0, 144, 48))),
        ("Earthliar NE (back)", liar.crop((0, 144, 48, 192))),
    ]

    cols = 3
    rows = 2
    header_h = 24
    w = pad + cols * (cell + pad)
    h = pad + rows * (cell + header_h + pad)
    sheet = Image.new("RGBA", (w, h), (34, 30, 36, 255))
    draw = ImageDraw.Draw(sheet)

    for idx, (label, crop) in enumerate(samples):
        r, c = divmod(idx, cols)
        x = pad + c * (cell + pad)
        y = pad + r * (cell + header_h + pad)
        # Checkerboard cell background so outlines pop clearly
        draw.rectangle((x, y + header_h, x + cell - 1, y + header_h + cell - 1), fill=(58, 52, 62, 255), outline=(92, 84, 98, 255))
        draw.text((x + 4, y + 4), label, fill=(235, 228, 214, 255))
        zoomed = crop.resize((cell, cell), Image.Resampling.NEAREST)
        sheet.alpha_composite(zoomed, (x, y + header_h))

    dest.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(dest)


def shared_style_block(monster: dict[str, Any]) -> str:
    return (
        f"STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):\n"
        f"- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.\n"
        f"- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.\n"
        f"- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.\n"
        f"- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.\n"
        f"- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.\n\n"
        f"CREATURE DESIGN — {monster['name']} ({monster['biomeName']}, {monster['role']}):\n"
        f"- Silhouette: {monster['silhouette']}.\n"
        f"- Palette: {monster['palette']}.\n"
    )


def write_prompt_pack(monster_id: str, roster: dict[str, Any]) -> Path:
    monster = roster["monsters"][monster_id]
    monster_dir = MONSTERS_DIR / monster_id
    source_dir = monster_dir / "source"
    pack_dir = monster_dir / "prompt-pack"
    source_dir.mkdir(parents=True, exist_ok=True)
    pack_dir.mkdir(parents=True, exist_ok=True)

    ref_path = pack_dir / "style-reference-sheet.png"
    build_style_reference_sheet(ref_path)

    cell_size = get_cell_size(roster, monster)
    actions = get_actions(monster)
    style_block = shared_style_block(monster)
    if monster.get("isBoss"):
        style_block += (
            f"\nBOSS SCALE & PIXEL DENSITY:\n"
            f"- Native cell size: {cell_size}x{cell_size} pixels per frame (matching this boss's monumental in-game scale).\n"
            f"- Keep the EXACT same crisp 1px dark outline and clean pixel-art cluster shading as style-reference-sheet.png (do NOT make it painterly or blurry).\n"
        )

    # 01 Turnaround prompt
    turnaround_prompt = f"""# 01 · Turnaround Reference — {monster['name']} (`{monster_id}`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Cell size**: `{cell_size}×{cell_size}` per view (`{cell_size * 2}×{cell_size * 2}` total 2×2 grid)  
**Attach**: `style-reference-sheet.png`  
**Save output to**: `assets/monsters/{monster_id}/source/turnaround.png`

---

## Prompt (Copy & Paste)

```text
Create a clean 2x2 pixel-art character turnaround sheet of a fantasy RPG {'boss' if monster.get('isBoss') else 'monster'}: {monster['name']}.
Layout: 2 columns x 2 rows on a uniform grid ({cell_size}x{cell_size} per cell, {cell_size * 2}x{cell_size * 2} total), equal spacing, centered in each cell:
- Top-left: Front-Right 3/4 isometric view (facing SE, looking down-right)
- Top-right: Front-Left 3/4 isometric view (facing SW, looking down-left)
- Bottom-left: Back-Left 3/4 isometric view (facing NW, looking up-left)
- Bottom-right: Back-Right 3/4 isometric view (facing NE, looking up-right)

{style_block}
No text, no labels, no grid lines, no ground cast shadow. Pure flat #FF00FF magenta background.
```
"""
    (pack_dir / "01-turnaround-prompt.md").write_text(turnaround_prompt, encoding="utf-8")

    # Action prompts (2 rows: SE front-right + NE back-right; pipeline mirrors SE->SW & NE->NW)
    is_boss = bool(monster.get("isBoss"))
    atk_frames = get_clip_config(roster, monster, "attack")["frames"] if "attack" in actions else 8
    death_frames = get_clip_config(roster, monster, "death")["frames"] if "death" in actions else 8
    action_beats: dict[str, tuple[str, str, str]] = {
        "idle": (
            "6-frame seamless breathing/idle loop",
            "Frames 1-6: subtle breathing/weight shift (F1 neutral -> F2-F3 slight inhale/rise -> F4 peak -> F5-F6 settle back to neutral, loops seamlessly to F1).",
            "Subtle pixel-crisp motion only; feet/body anchor stays locked in place.",
        ),
        "walk": (
            f"8-frame seamless locomotion cycle ({monster['walkDesc']})",
            monster.get(
                "walkBeats",
                "F1 right contact -> F2 down/squash -> F3 passing -> F4 up/push -> F5 left contact -> F6 down/squash -> F7 passing -> F8 up/push (loops seamlessly to F1).",
            ),
            "Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.",
        ),
        "attack": (
            f"{atk_frames}-frame crisp combat attack ({monster['attackDesc']})",
            (
                "F1 ready stance -> F2 anticipation windup -> F3 deep windup -> F4 coiled apex windup -> F5 IMPACT STRIKE (heavy snap forward, optional crisp pixel-art motion smear) -> F6 heavy follow-through -> F7 hold follow-through -> F8 recoil -> F9 recover -> F10 return to ready stance."
                if atk_frames >= 10
                else "F1 ready stance -> F2 anticipation windup -> F3 coiled peak windup -> F4 IMPACT STRIKE (fast snap forward, optional tiny 2-3px pixel-art motion smear) -> F5 follow-through -> F6 recoil -> F7 recover -> F8 return to ready stance."
            ),
            "Frame 5 (index 4) MUST be the clear peak hit/impact pose." if atk_frames >= 10 else "Frame 4 (index 3) MUST be the clear peak hit/impact pose.",
        ),
        "cast": (
            f"8-frame boss skill cast ({monster.get('castDesc', monster['attackDesc'])})",
            "F1 ready stance -> F2 gather/channel start -> F3 rising elemental charge -> F4 peak charge windup -> F5 SKILL RELEASE (commanding release pose, optional subtle pixel glow) -> F6 lingering release hold -> F7 recoil/settle -> F8 return to ready stance.",
            "Frame 5 (index 4) MUST be the clear skill release pose (separate in-game FX overlays trigger on this frame).",
        ),
        "hurt": (
            f"4-frame hit recoil ({monster.get('hurtDesc', 'flinches back from heavy blow and recovers stance')})",
            "F1 impact flinch -> F2 staggered back -> F3 catching balance -> F4 steady return to ready stance.",
            "Keep body anchored near center so hit recoil reads punchy without drifting out of cell.",
        ),
        "death": (
            f"{death_frames}-frame defeat/collapse sequence ({monster['deathDesc']})",
            (
                "F1 heavy hit recoil -> F2 stagger back -> F3 losing balance -> F4 knees/body buckling -> F5 falling -> F6 heavy ground impact -> F7 dust/settle bounce -> F8 slackening -> F9 final collapse -> F10 final resting defeated pose on the ground."
                if death_frames >= 10
                else "F1 hit recoil -> F2 stagger back -> F3 losing balance -> F4 falling -> F5 ground impact -> F6 small settle/bounce -> F7 slackening -> F8 final resting defeated pose on the ground."
            ),
            f"Final frame (Frame {death_frames}) stays flat and still as the held corpse pose.",
        ),
    }

    source_lines = []
    for idx, action in enumerate(actions, start=2):
        clip = get_clip_config(roster, monster, action)
        frames = clip["frames"]
        summary, beats, note = action_beats[action]
        sheet_w = cell_size * frames
        sheet_h = cell_size * 2
        source_lines.append(f"               assets/monsters/{monster_id}/source/{action}.png ({frames} cols x 2 rows = {sheet_w}x{sheet_h})")
        prompt_text = f"""# {idx:02d} · {action.capitalize()} Sheet ({frames} frames × 2 rows) — {monster['name']} (`{monster_id}`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `{sheet_w}×{sheet_h}` (`{frames}` cols × `2` rows of `{cell_size}×{cell_size}` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/{monster_id}/source/turnaround.png`  
**Save output to**: `assets/monsters/{monster_id}/source/{action}.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for {monster['name']} performing its {action.upper()} animation: {summary}.

EXACT GRID LAYOUT ({frames} columns x 2 rows = {sheet_w}x{sheet_h} pixels, {cell_size}x{cell_size} per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): {frames} frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): {frames} frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame {frames}):
{beats}
IMPORTANT: {note}

{style_block}
Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
"""
        (pack_dir / f"{idx:02d}-{action}-prompt.md").write_text(prompt_text, encoding="utf-8")

    readme = f"""MONSTER PROMPT PACK: {monster['name']} ({monster_id})
Biome: {monster['biomeName']} ({monster['biome']}) | Cell: {cell_size}x{cell_size}

1. Generate assets using Nano Banana (or Astra GPT 6.3 as fallback):
   - Step A: Run 01-turnaround-prompt.md with style-reference-sheet.png attached.
             Save as: assets/monsters/{monster_id}/source/turnaround.png ({cell_size*2}x{cell_size*2})
   - Step B: Run the action prompts with BOTH style-reference-sheet.png and
             source/turnaround.png attached. Save as:
{chr(10).join(source_lines)}

2. Pack & normalize into crisp game-ready 4-dir sheets + QA preview:
   python tools/monster_pipeline.py pack {monster_id}
   {'(Existing legacy boss sheets & manifest will be auto-backed up to backup-legacy/ first!)' if is_boss else ''}

3. Open assets/monsters/{monster_id}/qa-preview.html in your browser to inspect
   all clips side-by-side against Crypt Skeleton and Earthliar!
"""
    (pack_dir / "README.txt").write_text(readme, encoding="utf-8")
    return pack_dir


def color_dist(c1: tuple[int, int, int], c2: tuple[int, int, int]) -> float:
    return math.sqrt((c1[0] - c2[0]) ** 2 + (c1[1] - c2[1]) ** 2 + (c1[2] - c2[2]) ** 2)


def remove_background(im: Image.Image, tol: float = 42.0) -> Image.Image:
    """Remove solid chroma-key background via edge flood-fill, or harden existing alpha."""
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # If corners already have transparency, just apply hard binary alpha
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    if any(c[3] < 128 for c in corners):
        out = rgba.copy()
        out.putalpha(out.getchannel("A").point(lambda a: 255 if a >= 128 else 0))
        return out

    # Otherwise sample top-left corner as background chroma key and flood-fill from borders
    bg_rgb = (corners[0][0], corners[0][1], corners[0][2])
    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        for y in (0, h - 1):
            if color_dist(px[x, y][:3], bg_rgb) <= tol:
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and color_dist(px[x, y][:3], bg_rgb) <= tol:
                visited[y][x] = True
                q.append((x, y))

    out = rgba.copy()
    opx = out.load()
    while q:
        cx, cy = q.popleft()
        opx[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                if color_dist(px[nx, ny][:3], bg_rgb) <= tol:
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Despill 1px fringe pixels strongly tinted with magenta key
    is_magenta_key = bg_rgb[0] > 180 and bg_rgb[2] > 180 and bg_rgb[1] < 80
    if is_magenta_key:
        for y in range(h):
            for x in range(w):
                r, g, b, a = opx[x, y]
                if a == 0:
                    continue
                if r > 170 and b > 170 and g < 95 and abs(r - b) < 45:
                    opx[x, y] = (0, 0, 0, 0)
    return out


def slice_two_row_sheet(
    path: Path, cols: int, tol: float, preserve_cell_size: int | None = None
) -> tuple[list[Image.Image], list[Image.Image], bool]:
    """Slice a 2-row (SE, NE) x N-col raw sheet.

    If preserve_cell_size is given and the raw sheet is already exact
    (cols * cell_size, 2 * cell_size), preserve every cell 1:1 pixel-for-pixel
    without cropping or rescaling (native pixel-art mode).
    """
    with Image.open(path) as raw:
        cleaned = remove_background(raw, tol=tol)
    w, h = cleaned.size

    if preserve_cell_size is not None and w == cols * preserve_cell_size and h == 2 * preserve_cell_size:
        rows_native: list[list[Image.Image]] = []
        for r in range(2):
            frames: list[Image.Image] = []
            for c in range(cols):
                cell = cleaned.crop((
                    c * preserve_cell_size,
                    r * preserve_cell_size,
                    (c + 1) * preserve_cell_size,
                    (r + 1) * preserve_cell_size,
                ))
                if cell.getbbox() is None:
                    raise ValueError(f"Empty frame in {path.name} at row={r}, col={c}")
                frames.append(cell)
            rows_native.append(frames)
        return rows_native[0], rows_native[1], True

    row_h = h / 2.0
    col_w = w / float(cols)

    rows: list[list[Image.Image]] = []
    for r in range(2):
        top = round(r * row_h)
        bottom = round((r + 1) * row_h)
        frames = []
        for c in range(cols):
            left = round(c * col_w)
            right = round((c + 1) * col_w)
            cell = cleaned.crop((left, top, right, bottom))
            bbox = cell.getbbox()
            if bbox is None:
                raise ValueError(f"Empty frame in {path.name} at row={r}, col={c}")
            frames.append(cell.crop(bbox))
        rows.append(frames)
    return rows[0], rows[1], False


def quantize_rgba(im: Image.Image, colors: int) -> Image.Image:
    """Quantize opaque pixels to a crisp limited palette while preserving binary alpha."""
    alpha = im.getchannel("A")
    rgb = im.convert("RGB").quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGBA")
    rgb.putalpha(alpha)
    return rgb


def enforce_outline(im: Image.Image, ink: tuple[int, int, int, int] = (27, 20, 24, 255)) -> Image.Image:
    """Add a crisp 1px dark outline around opaque silhouette pixels."""
    w, h = im.size
    out = im.copy()
    src = im.load()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] > 0:
                continue
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] > 0:
                    dst[x, y] = ink
                    break
    return out


def render_cell(
    sprite: Image.Image,
    scale: float,
    cell_size: int,
    anchor: tuple[int, int],
    action: str,
    frame_idx: int,
    total_frames: int,
    hover: bool,
    quantize_colors: int,
    add_outline: bool,
) -> Image.Image:
    w = max(1, round(sprite.width * scale))
    h = max(1, round(sprite.height * scale))
    resized = sprite.resize((w, h), Image.Resampling.BOX if scale < 0.7 else Image.Resampling.NEAREST)
    resized.putalpha(resized.getchannel("A").point(lambda a: 255 if a >= 126 else 0))

    if quantize_colors > 0:
        resized = quantize_rgba(resized, quantize_colors)

    frame = Image.new("RGBA", (cell_size, cell_size), (0, 0, 0, 0))
    ax, ay = anchor

    # Subtle hover bob + ground shadow for flying monsters
    if hover:
        if action == "death":
            t = frame_idx / max(1, total_frames - 1)
            lift = round(6 * max(0.0, 1.0 - t * 1.35))
        else:
            bob = round(math.sin(frame_idx / max(1, total_frames) * math.tau) * 1.5)
            lift = 5 + bob
        if lift > 0:
            d = ImageDraw.Draw(frame)
            sw = max(6, round(cell_size * 0.21))
            d.ellipse((ax - sw, ay - 2, ax + sw, ay + 1), fill=(28, 22, 28, 96))
        ay -= lift

    # Subtle crisp attack lunge nudge (SE facing = +x)
    x_nudge = 0
    if action == "attack" and total_frames >= 6:
        if frame_idx in (1, 2):
            x_nudge = -2
        elif frame_idx == 3:
            x_nudge = 3
        elif frame_idx == 4:
            x_nudge = 2

    x = max(1, min(cell_size - w - 1, ax - w // 2 + x_nudge))
    y = max(1, min(cell_size - h - 1, ay - h))
    frame.alpha_composite(resized, (x, y))

    if add_outline:
        frame = enforce_outline(frame)
    return frame


def pack_4dir_sheet(se_frames: list[Image.Image], ne_frames: list[Image.Image], cell_size: int) -> Image.Image:
    """Pack rows in game rowOrder: [se, sw, nw, ne]."""
    sw_frames = [ImageOps.mirror(f) for f in se_frames]
    nw_frames = [ImageOps.mirror(f) for f in ne_frames]
    rows = [se_frames, sw_frames, nw_frames, ne_frames]
    sheet = Image.new("RGBA", (cell_size * len(se_frames), cell_size * 4), (0, 0, 0, 0))
    for r, row in enumerate(rows):
        for c, f in enumerate(row):
            sheet.alpha_composite(f, (c * cell_size, r * cell_size))
    return sheet


def write_qa_preview(monster_id: str, monster: dict[str, Any], anim_json: dict[str, Any]) -> Path:
    """Write a standalone HTML QA preview comparing the new monster/boss against Crypt Skeleton & Earthliar."""
    preview_path = MONSTERS_DIR / monster_id / "qa-preview.html"
    skel_json = json.loads((MONSTERS_DIR / "crypt-skeleton" / "crypt-skeleton-animation.json").read_text(encoding="utf-8"))
    liar_json = json.loads((MONSTERS_DIR / "earthliar" / "earthliar-animation.json").read_text(encoding="utf-8"))
    actions = list(get_actions(monster))
    active_attr = ' class="active"'
    buttons_html = "\n    ".join(
        f'<button data-action="{act}"{active_attr if idx == 0 else ""}>{act.capitalize()}</button>'
        for idx, act in enumerate(actions)
    )
    default_zoom = 2 if anim_json["frameSize"]["width"] >= 144 else (3 if anim_json["frameSize"]["width"] >= 96 else 4)

    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>QA Preview — {monster['name']} ({monster_id})</title>
<style>
  body {{ margin: 0; padding: 20px; background: #1c191f; color: #ece4d5; font-family: system-ui, sans-serif; }}
  h1 {{ margin: 0 0 8px; font-size: 20px; }}
  .controls {{ display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 18px; }}
  button, select {{ background: #2d2833; color: #ece4d5; border: 1px solid #4e4558; padding: 6px 12px; border-radius: 6px; cursor: pointer; }}
  button.active {{ background: #6b4e2e; border-color: #d4a359; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }}
  .card {{ background: #26222b; border: 1px solid #3f3847; border-radius: 10px; padding: 14px; text-align: center; }}
  .card h2 {{ margin: 0 0 6px; font-size: 15px; }}
  .meta {{ font-size: 12px; color: #b5aa9d; margin-bottom: 10px; }}
  canvas {{ image-rendering: pixelated; background: #3b4a33; border: 1px solid #526646; border-radius: 6px; max-width: 100%; height: auto; }}
</style>
</head>
<body>
  <h1>QA Preview · {monster['name']} vs Crypt Skeleton &amp; Earthliar</h1>
  <div class="controls">
    {buttons_html}
    <label>Dir:
      <select id="dir">
        <option value="0">SE (front-right)</option>
        <option value="1">SW (front-left)</option>
        <option value="2">NW (back-left)</option>
        <option value="3">NE (back-right)</option>
      </select>
    </label>
    <label>Zoom:
      <select id="zoom">
        <option value="1"{' selected' if default_zoom == 1 else ''}>1×</option>
        <option value="2"{' selected' if default_zoom == 2 else ''}>2×</option>
        <option value="3"{' selected' if default_zoom == 3 else ''}>3×</option>
        <option value="4"{' selected' if default_zoom == 4 else ''}>4×</option>
        <option value="6">6×</option>
      </select>
    </label>
    <button id="pause">Pause</button>
  </div>
  <div class="grid" id="grid"></div>
<script>
const ACTORS = [
  {{ title: {json.dumps(monster['name'] + ' (NEW)')}, base: '.', anim: {json.dumps(anim_json)} }},
  {{ title: 'Crypt Skeleton (Ref)', base: '../crypt-skeleton', anim: {json.dumps(skel_json)} }},
  {{ title: 'Earthliar (Ref)', base: '../earthliar', anim: {json.dumps(liar_json)} }},
];
let action = 'idle', dir = 0, zoom = {default_zoom}, paused = false, elapsed = 0, last = performance.now();
const grid = document.getElementById('grid');
const views = ACTORS.map((a) => {{
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `<h2>${{a.title}}</h2><div class="meta"></div><canvas></canvas>`;
  grid.appendChild(card);
  const imgs = {{}};
  for (const act of Object.keys(a.anim.clips)) {{
    const img = new Image();
    img.src = `${{a.base}}/${{a.anim.sheetPattern.replace('{{action}}', act)}}`;
    imgs[act] = img;
  }}
  return {{ ...a, meta: card.querySelector('.meta'), canvas: card.querySelector('canvas'), imgs }};
}});

function frameIndex(clip, ms) {{
  const n = clip.framesPerDirection;
  if (n <= 1) return 0;
  const total = clip.durationMs.reduce((s, d) => s + d, 0);
  let t = clip.playback === 'loop' && total > 0 ? ms % total : ms;
  for (let i = 0; i < n; i++) {{
    const d = clip.durationMs[i];
    if (d <= 0 || t < d) return i;
    t -= d;
  }}
  return n - 1;
}}

function tick(now) {{
  const dt = now - last; last = now;
  if (!paused) elapsed += dt;
  for (const v of views) {{
    const actKey = v.anim.clips[action] ? action : (action === 'cast' ? 'attack' : 'idle');
    const clip = v.anim.clips[actKey];
    const fw = v.anim.frameSize.width, fh = v.anim.frameSize.height;
    v.canvas.width = fw * zoom; v.canvas.height = fh * zoom;
    const ctx = v.canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, v.canvas.width, v.canvas.height);
    const f = frameIndex(clip, elapsed);
    const img = v.imgs[actKey];
    if (img && img.complete && img.naturalWidth > 0) {{
      ctx.drawImage(img, f * fw, dir * fh, fw, fh, 0, 0, fw * zoom, fh * zoom);
    }}
    v.meta.textContent = `${{fw}}×${{fh}} · ${{actKey}} · ${{clip.framesPerDirection}}f · frame ${{f + 1}}/${{clip.framesPerDirection}}`;
  }}
  requestAnimationFrame(tick);
}}

document.querySelectorAll('button[data-action]').forEach((b) => b.onclick = () => {{
  document.querySelectorAll('button[data-action]').forEach((x) => x.classList.remove('active'));
  b.classList.add('active'); action = b.dataset.action; elapsed = 0;
}});
document.getElementById('dir').onchange = (e) => {{ dir = Number(e.target.value); }};
document.getElementById('zoom').onchange = (e) => {{ zoom = Number(e.target.value); }};
document.getElementById('pause').onclick = (e) => {{ paused = !paused; e.target.textContent = paused ? 'Resume' : 'Pause'; }};
requestAnimationFrame(tick);
</script>
</body>
</html>
"""
    preview_path.write_text(html, encoding="utf-8")
    return preview_path


def backup_legacy_boss(monster_dir: Path, manifest_path: Path, sheet_pattern: str, actions: tuple[str, ...]) -> None:
    """Back up legacy boss sheets & manifest once into backup-legacy/ before overwriting."""
    backup_dir = monster_dir / "backup-legacy"
    if backup_dir.exists():
        return
    files_to_save: list[Path] = []
    if manifest_path.exists():
        files_to_save.append(manifest_path)
    for act in actions:
        p = monster_dir / sheet_pattern.format(action=act)
        if p.exists():
            files_to_save.append(p)
    if not files_to_save:
        return
    backup_dir.mkdir(parents=True, exist_ok=True)
    for f in files_to_save:
        shutil.copy2(f, backup_dir / f.name)
    print(f"  Backed up {len(files_to_save)} legacy files to {backup_dir.name}/")


def pack_monster(monster_id: str, roster: dict[str, Any], tol: float, quantize_colors: int, add_outline: bool) -> None:
    monster = roster["monsters"][monster_id]
    monster_dir = MONSTERS_DIR / monster_id
    source_dir = monster_dir / "source"
    actions = get_actions(monster)
    sheet_pattern = get_sheet_pattern(monster_id, monster)
    manifest_path = monster_dir / get_manifest_name(monster_id, monster)

    footprint = float(monster.get("footprint", 1))
    cell_size = get_cell_size(roster, monster)
    anchor_cfg = monster.get("groundAnchor") or roster["defaults"]["groundAnchor"]
    anchor = (
        round(anchor_cfg["x"] * (1 if "groundAnchor" in monster else footprint)),
        round(anchor_cfg["y"] * (1 if "groundAnchor" in monster else footprint)),
    )

    # Auto-backup legacy boss assets before overwriting in-place
    if monster.get("isBoss"):
        backup_legacy_boss(monster_dir, manifest_path, sheet_pattern, actions)

    # 1. Read & slice all raw action sheets (auto-detect native 1:1 pixel-art cells)
    sliced: dict[str, tuple[list[Image.Image], list[Image.Image]]] = {}
    native_flags: dict[str, bool] = {}
    for action in actions:
        clip = get_clip_config(roster, monster, action)
        src_path = source_dir / f"{action}.png"
        if not src_path.exists():
            raise FileNotFoundError(f"Missing raw sheet: {src_path}")
        se_raw, ne_raw, is_native = slice_two_row_sheet(src_path, clip["frames"], tol=tol, preserve_cell_size=cell_size)
        sliced[action] = (se_raw, ne_raw)
        native_flags[action] = is_native

    all_native = all(native_flags.values())

    # 2. Compute one consistent scale across all clips (skipped in native 1:1 mode)
    scale = 1.0
    if not all_native:
        idle_frames = sliced["idle"][0] + sliced["idle"][1]
        all_frames = [f for pair in sliced.values() for row in pair for f in row]
        target_h = float(monster.get("targetHeight", round(cell_size * 0.72)))
        target_w = float(monster.get("targetWidth", round(cell_size * 0.78)))
        max_w = cell_size - 4
        max_h = cell_size - (10 if monster.get("hover") else 6)

        med_h = median(f.height for f in idle_frames)
        med_w = median(f.width for f in idle_frames)
        scale = min(
            target_h / med_h,
            target_w / med_w,
            max_w / max(f.width for f in all_frames),
            max_h / max(f.height for f in all_frames),
        )

    # Load existing boss manifest so we preserve effects, skills, drops, footfallFx, impactFx, etc.
    existing_manifest: dict[str, Any] = {}
    if monster.get("isBoss") and manifest_path.exists():
        existing_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    existing_clips = existing_manifest.get("clips", {})

    # 3. Render & pack each 4-dir sheet
    clips_meta: dict[str, Any] = {}
    for action in actions:
        clip = get_clip_config(roster, monster, action)
        se_raw, ne_raw = sliced[action]
        if native_flags[action]:
            se_cells = [quantize_rgba(f, quantize_colors) if quantize_colors > 0 else f for f in se_raw]
            ne_cells = [quantize_rgba(f, quantize_colors) if quantize_colors > 0 else f for f in ne_raw]
            if add_outline:
                se_cells = [enforce_outline(f) for f in se_cells]
                ne_cells = [enforce_outline(f) for f in ne_cells]
        else:
            se_cells = [
                render_cell(f, scale, cell_size, anchor, action, i, clip["frames"], bool(monster.get("hover")), quantize_colors, add_outline)
                for i, f in enumerate(se_raw)
            ]
            ne_cells = [
                render_cell(f, scale, cell_size, anchor, action, i, clip["frames"], bool(monster.get("hover")), quantize_colors, add_outline)
                for i, f in enumerate(ne_raw)
            ]
        sheet = pack_4dir_sheet(se_cells, ne_cells, cell_size)
        sheet.save(monster_dir / sheet_pattern.format(action=action))

        # Preserve extra boss clip metadata (skillId, isHeavy, impactFx, footfallFx, bodyFx, etc.)
        clip_entry: dict[str, Any] = dict(existing_clips.get(action, {}))
        clip_entry["framesPerDirection"] = clip["frames"]
        clip_entry["durationMs"] = clip["durationMs"]
        clip_entry["playback"] = clip["playback"]
        if "impactIndex" in clip:
            clip_entry["impactIndex"] = clip["impactIndex"]
        if "releaseIndex" in clip and ("releaseIndex" in clip_entry or action == "cast"):
            clip_entry["releaseIndex"] = clip["releaseIndex"]
        # Remap 6-frame footfall indices [0, 3] -> [0, 4] for 8-frame boss walks
        if action == "walk" and clip["frames"] == 8 and clip_entry.get("footfallIndices") == [0, 3]:
            clip_entry["footfallIndices"] = [0, 4]
            if isinstance(clip_entry.get("footfallOrigins"), dict):
                for dkey, origins in clip_entry["footfallOrigins"].items():
                    if isinstance(origins, dict) and "3" in origins and "4" not in origins:
                        origins["4"] = origins.pop("3")
            if isinstance(clip_entry.get("bodyFx"), dict) and clip_entry["bodyFx"].get("cueIndices") == [0, 3]:
                clip_entry["bodyFx"]["cueIndices"] = [0, 4]
        clips_meta[action] = clip_entry

    # 4. Write animation manifest matching src/sim/monsters.ts expectations
    if existing_manifest:
        anim_json = dict(existing_manifest)
        anim_json["frameSize"] = {"width": cell_size, "height": cell_size}
        anim_json["groundAnchor"] = {"x": anchor[0], "y": anchor[1]}
        anim_json["rowOrder"] = roster["defaults"]["rowOrder"]
        anim_json["sheetPattern"] = sheet_pattern
        anim_json["clips"] = clips_meta
    else:
        anim_json = {
            "id": monster_id,
            "name": monster["name"],
            "combatRole": monster["role"],
            "element": monster["element"],
            "frameSize": {"width": cell_size, "height": cell_size},
            "groundAnchor": {"x": anchor[0], "y": anchor[1]},
            "rowOrder": roster["defaults"]["rowOrder"],
            "sheetPattern": sheet_pattern,
            "clips": clips_meta,
        }
        if footprint > 1:
            anim_json["footprint"] = footprint

    manifest_path.write_text(json.dumps(anim_json, indent=2) + "\n", encoding="utf-8")

    # 5. Write QA HTML preview
    preview_path = write_qa_preview(monster_id, monster, anim_json)
    def fmt_path(p: Path) -> str:
        try:
            return str(p.relative_to(ROOT))
        except ValueError:
            return str(p)
    print(f"Packed {monster_id} ({cell_size}x{cell_size}, scale={scale:.3f})")
    print(f"  Manifest: {fmt_path(manifest_path)}")
    print(f"  Preview:  {fmt_path(preview_path)}")


def cmd_list(roster: dict[str, Any]) -> None:
    by_biome: dict[str, list[tuple[str, dict[str, Any]]]] = {}
    for mid, m in roster["monsters"].items():
        by_biome.setdefault(m["biomeName"], []).append((mid, m))

    for biome, entries in by_biome.items():
        print(f"\n=== {biome} ===")
        for mid, m in entries:
            mdir = MONSTERS_DIR / mid
            actions = get_actions(m)
            has_pack = (mdir / "prompt-pack" / "01-turnaround-prompt.md").exists()
            raw_count = sum((mdir / "source" / f"{a}.png").exists() for a in actions)
            if m.get("isBoss"):
                is_packed = (mdir / "backup-legacy").exists()
            else:
                is_packed = (mdir / get_manifest_name(mid, m)).exists()
            status = "PACKED" if is_packed else f"RAW {raw_count}/{len(actions)}" if raw_count else ("PROMPT-PACK" if has_pack else "PLANNED")
            size_tag = f"{get_cell_size(roster, m)}px"
            print(f"  - {mid:<20} {m['name']:<32} [{status:<11}] {size_tag:<5} ({m['role']})")


def main() -> None:
    parser = argparse.ArgumentParser(description="Monster expansion prompt-pack & sprite packer CLI.")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("list", help="List planned expansion monsters and pipeline status.")

    p_prep = sub.add_parser("prepare", help="Generate style-locked prompt & reference packs.")
    p_prep.add_argument("monster_id", nargs="?", help="Monster ID from roster (e.g. field-boar)")
    p_prep.add_argument("--biome", help="Prepare all wild mobs in a biome (e.g. fields)")
    p_prep.add_argument("--bosses", action="store_true", help="Prepare all boss renewal prompt packs")

    p_pack = sub.add_parser("pack", help="Ingest dropped-in source sheets and build 4-dir game assets.")
    p_pack.add_argument("monster_id", help="Monster ID to pack (e.g. field-boar)")
    p_pack.add_argument("--tol", type=float, default=42.0, help="Chroma-key flood-fill color tolerance (default: 42)")
    p_pack.add_argument("--quantize", type=int, default=0, help="Optional max palette colors (e.g. 28)")
    p_pack.add_argument("--outline", action="store_true", help="Enforce a crisp 1px dark outline (#1B1418)")

    args = parser.parse_args()
    roster = load_roster()

    if args.cmd == "list":
        cmd_list(roster)
    elif args.cmd == "prepare":
        targets: list[str] = []
        if args.bosses:
            targets = [mid for mid, m in roster["monsters"].items() if m.get("isBoss")]
        elif args.biome:
            targets = [mid for mid, m in roster["monsters"].items() if m["biome"] == args.biome and not m.get("isBoss")]
            if not targets:
                raise SystemExit(f"No monsters found for biome '{args.biome}'")
        elif args.monster_id:
            if args.monster_id not in roster["monsters"]:
                raise SystemExit(f"Unknown monster_id '{args.monster_id}'")
            targets = [args.monster_id]
        else:
            raise SystemExit("Provide a monster_id, --biome, or --bosses")

        for mid in targets:
            out = write_prompt_pack(mid, roster)
            print(f"Prepared prompt pack: {out.relative_to(ROOT)}")
    elif args.cmd == "pack":
        if args.monster_id not in roster["monsters"]:
            raise SystemExit(f"Unknown monster_id '{args.monster_id}'")
        pack_monster(args.monster_id, roster, tol=args.tol, quantize_colors=args.quantize, add_outline=args.outline)


if __name__ == "__main__":
    main()
