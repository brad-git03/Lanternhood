"""Compile Vharok's Nano Banana 3 generated pixel-art sheets into Lanternhood's
144x144 4-direction (SE, SW, NW, NE) transparent PNG sprite sheets, manifest, and preview GIF.
"""

from __future__ import annotations

import json
import math
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance

ROOT = Path(__file__).resolve().parents[1]
KIT = ROOT / "assets" / "monsters" / "abyssal-reaper"
SRC = KIT / "source"

CELL = 144
GROUND = (72, 132)
DIRECTIONS = ("se", "sw", "nw", "ne")
SHADOW_RGBA = (18, 10, 24, 96)


def is_magenta_bg(r: int, g: int, b: int) -> bool:
    """Detect #FF00FF chroma-key background (tolerant to JPEG compression)."""
    return r >= 165 and b >= 165 and g <= 115 and (r - g) >= 75 and (b - g) >= 75


def is_magenta_fringe(r: int, g: int, b: int) -> bool:
    """Detect pinkish JPEG halo pixels right next to transparent background."""
    return r >= 120 and b >= 120 and (r - g) >= 42 and (b - g) >= 42 and abs(r - b) <= 65


def strip_magenta(img: Image.Image) -> Image.Image:
    """Remove flat magenta chroma-key background & JPEG halo cleanly."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # 1. Remove all strong magenta background pixels (including enclosed pockets between legs/arms)
    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_magenta_bg(r, g, b):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if not visited[y][x] and is_magenta_bg(r, g, b):
                visited[y][x] = True
                q.append((x, y))

    # Also seed any interior pure-magenta pockets (brighter threshold so violet blade edge stays intact!)
    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            if not visited[y][x] and r >= 215 and b >= 215 and g <= 55:
                visited[y][x] = True
                q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_magenta_bg(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # 2. Two-pass fringe cleanup on pixels bordering transparency
    for _ in range(2):
        to_clear = []
        to_darken = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                touches_bg = False
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        touches_bg = True
                        break
                if touches_bg and is_magenta_fringe(r, g, b):
                    if r > 175 and b > 175 and g < 115:
                        to_clear.append((x, y))
                    else:
                        # Despill dark outline halo to warm charcoal
                        to_darken.append((x, y, (max(20, min(55, g)), max(14, min(40, g)), max(22, min(58, g)), 255)))
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)
        for x, y, col in to_darken:
            px[x, y] = col

    return rgba


def split_4x2(path: Path) -> list[Image.Image]:
    """Slice a 4-column x 2-row generated sheet into 8 cleaned RGBA frames."""
    sheet = Image.open(path).convert("RGBA")
    cw = sheet.width // 4
    ch = sheet.height // 2
    frames = []
    for row in range(2):
        for col in range(4):
            cell = sheet.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch))
            frames.append(strip_magenta(cell))
    return frames


def fit_to_cell(
    img: Image.Image,
    target_h: int = 114,
    dx: int = 0,
    dy: int = 0,
    fixed_scale: float | None = None,
    shadow: bool = True,
    shadow_rx: int = 28,
) -> Image.Image:
    """Scale a cleaned RGBA sprite crisply into a 144x144 cell anchored at GROUND."""
    bbox = img.getbbox()
    if not bbox:
        return Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    cropped = img.crop(bbox)
    bw, bh = cropped.size
    scale = fixed_scale if fixed_scale is not None else min(target_h / max(1, bh), 132 / max(1, bw))
    nw = max(1, int(round(bw * scale)))
    nh = max(1, int(round(bh * scale)))
    if nw > CELL - 4:
        s2 = (CELL - 4) / nw
        nw, nh = int(round(nw * s2)), int(round(nh * s2))
    if nh > CELL - 4:
        s2 = (CELL - 4) / nh
        nw, nh = int(round(nw * s2)), int(round(nh * s2))

    # Crisp pixel downscale (BOX preserves clean lines, then alpha threshold keeps hard pixel edges)
    resized = cropped.resize((nw, nh), Image.Resampling.BOX)
    rpx = resized.load()
    for y in range(nh):
        for x in range(nw):
            r, g, b, a = rpx[x, y]
            if a < 128:
                rpx[x, y] = (0, 0, 0, 0)
            else:
                rpx[x, y] = (r, g, b, 255)

    out = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    if shadow:
        sd = ImageDraw.Draw(out)
        gx, gy = GROUND
        sd.ellipse((gx - shadow_rx, gy - 9, gx + shadow_rx, gy + 9), fill=SHADOW_RGBA)

    paste_x = GROUND[0] - nw // 2 + dx
    paste_y = GROUND[1] - nh + dy
    paste_x = max(2, min(CELL - nw - 2, paste_x))
    paste_y = max(2, min(CELL - nh - 2, paste_y))
    out.alpha_composite(resized, (paste_x, paste_y))
    return out


def boost_violet(img: Image.Image, strength: float = 0.4) -> Image.Image:
    """Subtly brighten glowing violet fissures & crimson eyes for phase/idle pulse."""
    out = img.copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Violet edge/fissure pixels
            if b > 130 and r > 90 and b > g + 35:
                px[x, y] = (
                    min(255, int(r + 55 * strength)),
                    min(255, int(g + 45 * strength)),
                    min(255, int(b + 55 * strength)),
                    a,
                )
            # Crimson eye pixels
            elif r > 175 and g < 65 and b < 65:
                px[x, y] = (255, min(255, int(g + 80 * strength)), min(255, int(b + 50 * strength)), a)
    return out


def make_breathing_8(base_frame: Image.Image) -> list[Image.Image]:
    """Create a smooth 8-frame breathing idle loop from a master 144x144 sprite."""
    frames = []
    for i in range(8):
        phase = math.sin((i / 8.0) * math.pi * 2)
        # Subtle 1-2px upper body breathing expansion + violet pulse at breath apex
        f = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
        # Keep hooves/bottom 28px planted on ground, shift upper torso by 0..2px
        split_y = GROUND[1] - 26
        lower = base_frame.crop((0, split_y, CELL, CELL))
        upper = base_frame.crop((0, 0, CELL, split_y))
        shift_y = -int(round(max(0.0, phase) * 2))
        f.alpha_composite(lower, (0, split_y))
        f.alpha_composite(upper, (0, max(0, shift_y)))
        if i in (2, 3, 4):
            f = boost_violet(f, 0.35 if i == 3 else 0.18)
        frames.append(f)
    return frames


def make_walk_ne_8(ne_master: Image.Image) -> list[Image.Image]:
    """Create an 8-frame heavy stride walk for NE back-facing view from NE master."""
    frames = []
    for i in range(8):
        phase = (i / 8.0) * math.pi * 2
        bob = -int(round(abs(math.sin(phase)) * 3))
        sway = int(round(math.sin(phase) * 2))
        f = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
        f.alpha_composite(ne_master, (max(-4, min(4, sway)), max(-4, min(4, bob))))
        frames.append(f)
    return frames


def make_hurt_5(base_frame: Image.Image) -> list[Image.Image]:
    """5-frame recoil hurt reaction from master sprite."""
    offsets = [(-4, 2), (-3, 2), (-2, 1), (-1, 0), (0, 0)]
    frames = []
    for i, (ox, oy) in enumerate(offsets):
        f = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
        f.alpha_composite(base_frame, (ox, oy))
        if i == 0:
            f = ImageEnhance.Brightness(f).enhance(1.22)
        frames.append(f)
    return frames


def pack_4dir(se_frames: list[Image.Image], ne_frames: list[Image.Image]) -> Image.Image:
    """Pack SE, SW (mirrored SE), NW (mirrored NE), NE into a 4-row spritesheet."""
    n = len(se_frames)
    sheet = Image.new("RGBA", (CELL * n, CELL * 4), (0, 0, 0, 0))
    for i in range(n):
        se = se_frames[i]
        sw = se.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        ne = ne_frames[i]
        nw = ne.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        sheet.paste(se, (i * CELL, 0 * CELL))
        sheet.paste(sw, (i * CELL, 1 * CELL))
        sheet.paste(nw, (i * CELL, 2 * CELL))
        sheet.paste(ne, (i * CELL, 3 * CELL))
    return sheet


def build_preview_gif(kit_dir: Path, manifest: dict) -> Path:
    """Render a crisp 2x animated showcase GIF of all 8-frame Nano Banana clips + VFX."""
    w, h = 420, 348
    frames: list[Image.Image] = []
    durations: list[int] = []

    def crop_row(sheet_name: str, row: int, count: int, fw: int = CELL, fh: int = CELL) -> list[Image.Image]:
        sheet = Image.open(kit_dir / sheet_name).convert("RGBA")
        return [sheet.crop((i * fw, row * fh, (i + 1) * fw, (row + 1) * fh)) for i in range(count)]

    def make_bg(label: str, sub: str) -> Image.Image:
        bg = Image.new("RGBA", (w, h), (16, 12, 22, 255))
        d = ImageDraw.Draw(bg)
        cx, cy = w // 2, 252
        for gx in range(-2, 3):
            for gy in range(-2, 3):
                px = cx + (gx - gy) * 36
                py = cy + (gx + gy) * 18
                d.polygon([(px, py - 18), (px + 36, py), (px, py + 18), (px - 36, py)],
                          fill=(27, 21, 36, 255), outline=(49, 39, 64, 255))
        d.rectangle((0, 0, w, 46), fill=(10, 8, 16, 255))
        d.line([(0, 46), (w, 46)], fill=(142, 68, 220, 255), width=2)
        d.text((14, 8), "VHAROK — THE ABYSSAL REAPER (NANO BANANA 3)", fill=(242, 228, 255, 255))
        d.text((14, 26), f"{label}  ·  {sub}", fill=(196, 146, 248, 255))
        return bg

    def add_clip(action: str, label: str, sub: str, row: int = 0, fx_name: str | None = None, fx_start: int = 0):
        meta = manifest["clips"][action]
        count = meta["framesPerDirection"]
        durs = meta["durationMs"]
        imgs = crop_row(f"abyssal-reaper-{action}-4dir.png", row, count)
        fx_imgs = None
        fx_anchor = (0, 0)
        if fx_name:
            fm = manifest["effects"][fx_name]
            fx_imgs = crop_row(fm["file"], 0, fm["frames"], fm["frameSize"]["width"], fm["frameSize"]["height"])
            fx_anchor = (fm["groundAnchor"]["x"], fm["groundAnchor"]["y"])
        for i, im in enumerate(imgs):
            canvas = make_bg(label, sub)
            if fx_imgs and fx_start <= i < fx_start + len(fx_imgs):
                fi = fx_imgs[i - fx_start]
                canvas.alpha_composite(fi, (w // 2 - fx_anchor[0], 260 - fx_anchor[1]))
            sp = im.resize((CELL * 2, CELL * 2), Image.Resampling.NEAREST)
            canvas.alpha_composite(sp, (w // 2 - GROUND[0] * 2, 274 - GROUND[1] * 2))
            frames.append(canvas.convert("P", palette=Image.Palette.ADAPTIVE))
            durations.append(durs[i] if durs[i] > 0 else 750)

    add_clip("idle", "IDLE (SE)", "8 frames · smooth loop", row=0)
    add_clip("idle", "IDLE (NE BACK)", "8 frames · rear 3/4 view", row=3)
    add_clip("walk", "WALK", "8 frames · heavy stride", row=0)
    add_clip("attack", "BASIC A · REAPER SLASH", "8 frames · 1.0x ATK", row=0, fx_name="slash", fx_start=4)
    add_clip("attack-hook", "BASIC B · HOOK CLEAVE", "8 frames · 1.0x ATK", row=0, fx_name="cleave", fx_start=3)
    add_clip("cast", "CAST · EARTHBREAKER / ECLIPSE", "8 frames · overhead slam", row=0, fx_name="shockwave", fx_start=5)
    add_clip("phase-transition", "PHASE 2 · ABYSS UNBOUND", "8 frames · +15% ATK/MATK", row=0, fx_name="phase-aura", fx_start=3)
    add_clip("death", "DEATH · FALL OF THE REAPER", "8 frames · hold corpse", row=0)

    gif_path = kit_dir / "abyssal-reaper-preview.gif"
    frames[0].save(
        gif_path,
        save_all=True,
        append_images=frames[1:],
        duration=durations,
        loop=0,
        optimize=False,
    )
    return gif_path


def main() -> None:
    # Load & clean master SE and NE sprites
    se_raw = strip_magenta(Image.open(SRC / "vharok-master-se.jpg"))
    ne_raw = strip_magenta(Image.open(SRC / "vharok-master-ne.jpg"))
    se_master = fit_to_cell(se_raw, target_h=116)
    ne_master = fit_to_cell(ne_raw, target_h=116)

    # Slice and normalize the 4x2 (8-frame) action sheets using consistent scale per sheet
    walk_raw = split_4x2(SRC / "vharok-walk-se.jpg")
    walk_scale = 116 / max(1, (walk_raw[0].getbbox()[3] - walk_raw[0].getbbox()[1]))
    walk_se = [fit_to_cell(f, fixed_scale=walk_scale) for f in walk_raw]
    walk_ne = make_walk_ne_8(ne_master)

    attack_raw = split_4x2(SRC / "vharok-attack-se.jpg")
    atk_scale = 114 / max(1, (attack_raw[0].getbbox()[3] - attack_raw[0].getbbox()[1]))
    attack_se = [fit_to_cell(f, fixed_scale=atk_scale) for f in attack_raw]

    cast_raw = split_4x2(SRC / "vharok-cast-se.jpg")
    cast_scale = 112 / max(1, (cast_raw[0].getbbox()[3] - cast_raw[0].getbbox()[1]))
    cast_se = [fit_to_cell(f, fixed_scale=cast_scale) for f in cast_raw]

    death_raw = split_4x2(SRC / "vharok-death-se.jpg")
    death_scale = 112 / max(1, (death_raw[0].getbbox()[3] - death_raw[0].getbbox()[1]))
    death_se = [
        fit_to_cell(f, fixed_scale=death_scale, shadow_rx=28 + i * 2)
        for i, f in enumerate(death_raw)
    ]

    # Idle (8 frames SE & NE)
    idle_se = make_breathing_8(se_master)
    idle_ne = make_breathing_8(ne_master)

    # Hurt (5 frames SE & NE)
    hurt_se = make_hurt_5(se_master)
    hurt_ne = make_hurt_5(ne_master)

    # Hook Cleave (8 frames: low-left sweep up to high-right using slash + cast poses)
    hook_se = [
        attack_se[0],
        attack_se[5],
        attack_se[4],
        attack_se[3],
        cast_se[1],
        attack_se[2],
        attack_se[6],
        attack_se[7],
    ]

    # Phase Transition — Abyss Unbound (8 frames: stagger -> bow -> rise -> fissures ignite -> ROAR -> recover)
    phase_se = [
        death_se[0],
        death_se[1],
        cast_se[1],
        boost_violet(cast_se[2], 0.45),
        boost_violet(cast_se[3], 0.85),
        boost_violet(cast_se[3], 1.0),
        boost_violet(cast_se[2], 0.5),
        boost_violet(se_master, 0.3),
    ]

    # Save 4-direction sheets
    pack_4dir(idle_se, idle_ne).save(KIT / "abyssal-reaper-idle-4dir.png")
    pack_4dir(walk_se, walk_ne).save(KIT / "abyssal-reaper-walk-4dir.png")
    pack_4dir(hurt_se, hurt_ne).save(KIT / "abyssal-reaper-hurt-4dir.png")
    pack_4dir(attack_se, attack_se).save(KIT / "abyssal-reaper-attack-4dir.png")
    pack_4dir(hook_se, hook_se).save(KIT / "abyssal-reaper-attack-hook-4dir.png")
    pack_4dir(cast_se, cast_se).save(KIT / "abyssal-reaper-cast-4dir.png")
    pack_4dir(phase_se, phase_se).save(KIT / "abyssal-reaper-phase-transition-4dir.png")
    pack_4dir(death_se, death_se).save(KIT / "abyssal-reaper-death-4dir.png")

    # Update manifest to exact 8-frame timings (keeping existing effects metadata intact)
    manifest_path = KIT / "abyssal-reaper-animation.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["clips"] = {
        "idle": {
            "framesPerDirection": 8,
            "durationMs": [100] * 8,
            "playback": "loop",
        },
        "walk": {
            "framesPerDirection": 8,
            "durationMs": [84] * 8,
            "playback": "loop",
        },
        "hurt": {
            "framesPerDirection": 5,
            "durationMs": [84] * 5,
            "playback": "once",
        },
        "attack": {
            "framesPerDirection": 8,
            "durationMs": [100, 100, 110, 110, 105, 105, 100, 100],
            "playback": "once",
            "impactIndex": 4,
        },
        "attack-hook": {
            "framesPerDirection": 8,
            "durationMs": [110, 115, 120, 125, 125, 135, 135, 135],
            "playback": "once",
            "impactIndex": 4,
        },
        "cast": {
            "framesPerDirection": 8,
            "durationMs": [125, 125, 135, 145, 130, 140, 130, 130],
            "playback": "once",
            "impactIndex": 5,
        },
        "phase-transition": {
            "framesPerDirection": 8,
            "durationMs": [220, 240, 240, 260, 280, 280, 240, 240],
            "playback": "once",
        },
        "death": {
            "framesPerDirection": 8,
            "durationMs": [260, 280, 300, 320, 320, 340, 340, 0],
            "playback": "hold-last",
        },
    }
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    gif = build_preview_gif(KIT, manifest)
    print(f"Compiled Nano Banana 3 Vharok 8-frame sheets + preview GIF -> {gif}")


if __name__ == "__main__":
    main()
