"""Build Rogue v2 (96x96) modular 4-direction sheets, weapon overlays, Ivory skin, and preview GIF."""
from __future__ import annotations

import json
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1]
ROGUE = ROOT / "assets" / "characters" / "rogue"
SRC = ROGUE / "source" / "v2"
MODULAR = ROGUE / "modular"
WEAPONS_DIR = ROGUE / "weapons"

CELL = 96
ANCHOR = (48, 70)
DIRECTIONS = ("se", "sw", "nw", "ne")

# Source layout: (filename_suffix, row_index, frame_count)
RAW_CLIPS = {
    "idle": ("idle-rising-slash", 0, 6),
    "walk": ("walk-xcut", 0, 6),
    "twin-strike": ("twin-combo", 0, 8),
    "backstab": ("backstab-fan", 0, 8),
    "fan-of-knives": ("backstab-fan", 1, 8),
    "shadow-evade": ("evade-death", 0, 6),
    "death": ("evade-death", 1, 6),
    "sonic-slash": ("sonic-slash", 0, 8),
}

CLIP_SPECS = {
    "idle": {
        "framesPerDirection": 6,
        "durationMs": [150, 120, 140, 120, 130, 130],
        "playback": "loop",
    },
    "walk": {
        "framesPerDirection": 6,
        "durationMs": [80, 75, 80, 80, 75, 80],
        "playback": "loop",
    },
    "death": {
        "framesPerDirection": 6,
        "durationMs": [85, 95, 100, 105, 110, 0],
        "playback": "hold-last",
    },
    "attack": {
        "framesPerDirection": 6,
        "durationMs": [50, 50, 55, 55, 50, 55],
        "playback": "once",
        "impactIndex": 2,
        "impactSlot": "main",
    },
    "attack-off": {
        "framesPerDirection": 6,
        "durationMs": [50, 50, 55, 55, 50, 55],
        "playback": "once",
        "impactIndex": 2,
        "impactSlot": "offhand",
    },
    "twin-strike": {
        "framesPerDirection": 8,
        "durationMs": [45, 45, 55, 45, 45, 55, 50, 55],
        "playback": "once",
        "impactIndex": 2,
        "impactIndices": [2, 5],
        "impactSlots": ["main", "offhand"],
    },
    "backstab": {
        "framesPerDirection": 8,
        "durationMs": [55, 55, 55, 65, 60, 50, 50, 55],
        "playback": "once",
        "impactIndex": 3,
        "impactSlot": "main",
    },
    "fan-of-knives": {
        "framesPerDirection": 8,
        "durationMs": [55, 55, 50, 50, 50, 65, 55, 55],
        "playback": "once",
        "impactIndex": 2,
        "impactIndices": [2, 3, 4],
        "impactSlots": ["main", "offhand", "main"],
    },
    "shadow-evade": {
        "framesPerDirection": 6,
        "durationMs": [50, 55, 65, 55, 50, 50],
        "playback": "once",
        "impactIndex": 1,
        "impactSlot": "main",
    },
    "sonic-slash": {
        "framesPerDirection": 8,
        "durationMs": [55, 50, 50, 55, 50, 55, 80, 65],
        "playback": "once",
        "impactIndex": 1,
        "impactIndices": [1, 2, 3, 4, 5, 6],
        "impactSlots": ["main", "offhand", "main", "offhand", "main", "offhand"],
    },
}

# Standalone attack (Hit 1 lunge) and attack-off (Hit 2 cross-finish) slice cleanly from twin-strike.
ATTACK_SEQ = [0, 1, 2, 3, 6, 7]
ATTACK_OFF_SEQ = [3, 4, 5, 5, 6, 7]

# Hand-tuned pixel-perfect fist sockets and blade angles for the 8-frame Cult dual-dagger combo.
# Tuple format: (main_x, main_y, main_angle, main_behind, off_x, off_y, off_angle, off_behind)
TWIN_COMBO_POSES = {
    "se": [
        (64, 61, 105.0, False, 35, 58, -110.0, False),  # F0 Deep wind-up
        (64, 56, 92.0, False, 42, 57, -120.0, False),   # F1 Drive-in
        (76, 56, 90.0, False, 41, 58, -125.0, False),   # F2 HIT 1: Horizontal lunge thrust + cocked off-hand
        (53, 56, 40.0, False, 49, 56, -35.0, False),    # F3 Cross-body pivot
        (64, 57, 82.0, False, 59, 58, 102.0, False),    # F4 Sweep acceleration
        (67, 55, 90.0, False, 30, 60, -95.0, False),    # F5 HIT 2: Wide double-blade cross finish
        (56, 55, 30.0, False, 50, 56, 15.0, False),     # F6 Defensive guard recovery
        (56, 59, 125.0, False, 42, 61, -130.0, True),   # F7 Neutral settle
    ],
    "ne": [
        (64, 61, 100.0, True, 33, 59, -110.0, False),   # F0 Deep wind-up
        (65, 54, 88.0, True, 40, 59, -120.0, False),    # F1 Drive-in
        (78, 55, 90.0, False, 38, 59, -125.0, False),   # F2 HIT 1: Horizontal lunge thrust + cocked off-hand
        (57, 57, 45.0, True, 53, 57, -35.0, True),      # F3 Cross-body pivot
        (63, 58, 85.0, False, 58, 59, 105.0, True),     # F4 Sweep acceleration
        (67, 54, 90.0, False, 30, 60, -95.0, False),    # F5 HIT 2: Wide double-blade cross finish
        (56, 54, 30.0, True, 52, 55, 15.0, True),       # F6 Defensive guard recovery
        (57, 60, 125.0, True, 44, 61, -130.0, True),    # F7 Neutral settle
    ],
}

MAIN_PIVOT = (6, 14)
MAIN_TIP = (5, 2)
OFF_PIVOT = (5, 12)
OFF_TIP = (5, 2)


def chroma_key(im: Image.Image) -> Image.Image:
    """Remove flat #00FF00 background with crisp hard alpha."""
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


def load_raw_frames() -> dict[str, dict[str, list[Image.Image]]]:
    """Return frames[clip][dir] = list[Image] for all 4 directions."""
    frames: dict[str, dict[str, list[Image.Image]]] = {}
    for clip, (suffix, row, count) in RAW_CLIPS.items():
        frames[clip] = {}
        for d in ("se", "ne"):
            path = SRC / f"rogue-body-{d}-{suffix}.png"
            sheet = chroma_key(Image.open(path))
            seq = []
            for c in range(count):
                seq.append(sheet.crop((c * CELL, row * CELL, (c + 1) * CELL, (row + 1) * CELL)))
            frames[clip][d] = seq
        frames[clip]["sw"] = [ImageOps.mirror(f) for f in frames[clip]["se"]]
        frames[clip]["nw"] = [ImageOps.mirror(f) for f in frames[clip]["ne"]]

    # Slice standalone attack (Hit 1) and attack-off (Hit 2) from twin-strike
    frames["attack"] = {d: [frames["twin-strike"][d][i].copy() for i in ATTACK_SEQ] for d in DIRECTIONS}
    frames["attack-off"] = {d: [frames["twin-strike"][d][i].copy() for i in ATTACK_OFF_SEQ] for d in DIRECTIONS}
    return frames


def detect_hands(frame: Image.Image, direction: str, clip: str = "") -> tuple[tuple[int, int] | None, tuple[int, int] | None]:
    """Detect front (lead/rightmost in SE/NE) and back (trailing/leftmost) bare hand clusters."""
    bbox = frame.getbbox()
    if not bbox:
        return None, None
    left, top, right, bottom = bbox
    cx_body = (left + right) / 2.0
    px = frame.load()

    skin_pts = []
    for y in range(top, bottom):
        for x in range(left, right):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r >= 170 and g >= 110 and b >= 70 and (r - b) >= 35 and (r - g) <= 90:
                skin_pts.append((x, y))

    # Connected-ish clusters within radius 3
    clusters: list[list[tuple[int, int]]] = []
    for x, y in skin_pts:
        merged = False
        for cl in clusters:
            if any(abs(x - ox) <= 3 and abs(y - oy) <= 3 for ox, oy in cl):
                cl.append((x, y))
                merged = True
                break
        if not merged:
            clusters.append([(x, y)])

    candidates = []
    for cl in clusters:
        n = len(cl)
        cx = sum(p[0] for p in cl) / n
        cy = sum(p[1] for p in cl) / n
        # Ignore 1px metal/boot glints near feet
        if n <= 1 and cy >= bottom - 5:
            continue
        # Ignore face cluster on SE (skin cluster in upper head zone under hood)
        if direction == "se" and (top + 4 <= cy <= top + 18) and (n >= 5 or (clip == "walk" and cx >= cx_body - 2)):
            continue
        # Ignore small gold belt buckle right on torso centerline
        if n <= 2 and abs(cx - cx_body) <= 3 and (top + 14 <= cy <= bottom - 8):
            continue
        candidates.append((round(cx), round(cy), n))

    if not candidates:
        return None, None

    # Sort by X: for SE/NE (facing right), rightmost is front/lead hand, leftmost is back/off hand
    candidates.sort(key=lambda item: item[0])
    if len(candidates) == 1:
        front = (candidates[0][0], candidates[0][1])
        return front, None
    back = (candidates[0][0], candidates[0][1])
    front = (candidates[-1][0], candidates[-1][1])
    return front, back


def clip_dagger_angles(clip: str, idx: int, direction: str) -> tuple[float, float, bool, bool, bool, bool]:
    """Return (main_angle, off_angle, main_vis, off_vis, main_behind, off_behind) for SE/NE."""
    is_ne = direction == "ne"
    if clip == "death":
        if idx == 0:
            return (135, -130, True, True, is_ne, True)
        return (0, 0, False, False, False, False)
    if clip == "idle":
        # Reverse-grip ready stance
        return (130, -135, True, True, is_ne, True)
    if clip == "walk":
        # Trailing blades behind hips in assassin sprint
        return (-120, -135, True, True, is_ne, True)
    if clip == "attack":
        # Rising diagonal slash
        angles = [
            (145, -135, is_ne, True),
            (110, -140, is_ne, True),
            (42, -135, is_ne, True),
            (32, -130, is_ne, True),
            (85, -135, is_ne, True),
            (130, -135, is_ne, True),
        ]
        ma, oa, mb, ob = angles[idx]
        return (ma, oa, True, True, mb, ob)
    if clip == "attack-off":
        # Spinning X-cut
        angles = [
            (135, -135, is_ne, True),
            (105, -110, is_ne, True),
            (48, -115, is_ne, False),
            (62, -100, is_ne, False),
            (110, -130, is_ne, True),
            (130, -135, is_ne, True),
        ]
        ma, oa, mb, ob = angles[idx]
        return (ma, oa, True, True, mb, ob)
    if clip == "backstab":
        if idx in (0, 1):
            return (145, -145, True, True, is_ne, True)
        if idx == 2:
            # High overhead reverse-grip windup
            return (-25, 25, True, True, False, True)
        if idx in (3, 4):
            # Downward twin plunge
            return (155, 165, True, True, is_ne, False)
        return (130, -135, True, True, is_ne, True)
    if clip == "fan-of-knives":
        if idx in (0, 7):
            return (135, -135, True, True, is_ne, True)
        if idx == 1:
            return (95, -95, True, True, is_ne, True)
        if idx in (2, 3, 4):
            # Spinning wide horizontal blades
            return (88, -88, True, True, idx == 3, idx == 3)
        return (140, -140, True, True, is_ne, True)
    if clip == "shadow-evade":
        if idx in (1, 2):
            # Mid-backflip tuck: hide daggers cleanly or angle along flip
            return (-145, 145, True, False, True, True)
        return (135, -135, True, True, is_ne, True)
    if clip == "sonic-slash":
        angles = [
            (145, -145, is_ne, True),
            (118, -125, is_ne, True),
            (-40, 125, False, True),
            (60, -60, is_ne, False),
            (92, -135, is_ne, True),
            (-20, 20, False, True),
            (85, -85, False, False),
            (130, -135, is_ne, True),
        ]
        ma, oa, mb, ob = angles[idx]
        return (ma, oa, True, True, mb, ob)
    return (130, -135, True, True, is_ne, True)


def build_pose_table(raw_frames: dict[str, dict[str, list[Image.Image]]]):
    """Build main and offhand pose metadata for all clips and all 4 directions."""
    main_frames: dict[str, dict[str, list[dict]]] = {d: {} for d in DIRECTIONS}
    off_frames: dict[str, dict[str, list[dict]]] = {d: {} for d in DIRECTIONS}

    for clip, spec in CLIP_SPECS.items():
        if clip in ("attack", "attack-off"):
            continue
        n = spec["framesPerDirection"]
        for d in ("se", "ne"):
            m_list, o_list = [], []
            if clip == "twin-strike":
                for mx, my, ma, mb, ox, oy, oa, ob in TWIN_COMBO_POSES[d]:
                    m_list.append(make_pose(mx, my, ma, False, True, mb, MAIN_PIVOT, MAIN_TIP))
                    o_list.append(make_pose(ox, oy, oa, False, True, ob, OFF_PIVOT, OFF_TIP))
            else:
                for i in range(n):
                    frame = raw_frames[clip][d][i]
                    bbox = frame.getbbox() or (38, 36, 58, 70)
                    bx = (bbox[0] + bbox[2]) // 2
                    by = (bbox[1] + bbox[3]) // 2
                    front, back = detect_hands(frame, d, clip)
                    ma, oa, mv, ov, mb, ob = clip_dagger_angles(clip, i, d)

                    if clip == "walk":
                        # In assassin sprint, both hands trail behind hips
                        if back is None:
                            back = (max(12, bx - 7), by + 4)
                        front = (back[0] + 2, back[1] + 2)
                    else:
                        if front is None:
                            front = (min(CELL - 12, bx + 7), by + 4)
                        if back is None:
                            back = (max(12, bx - 7), by + 5)

                    m_pose = make_pose(front[0], front[1], ma, False, mv, mb, MAIN_PIVOT, MAIN_TIP)
                    o_pose = make_pose(back[0], back[1], oa, False, ov, ob, OFF_PIVOT, OFF_TIP)
                    m_list.append(m_pose)
                    o_list.append(o_pose)

            main_frames[d][clip] = m_list
            off_frames[d][clip] = o_list

            mirror_d = "sw" if d == "se" else "nw"
            main_frames[mirror_d][clip] = [mirror_pose(p, MAIN_PIVOT, MAIN_TIP) for p in m_list]
            off_frames[mirror_d][clip] = [mirror_pose(p, OFF_PIVOT, OFF_TIP) for p in o_list]

    # Slice attack and attack-off poses directly from twin-strike
    for d in DIRECTIONS:
        main_frames[d]["attack"] = [dict(main_frames[d]["twin-strike"][i]) for i in ATTACK_SEQ]
        off_frames[d]["attack"] = [dict(off_frames[d]["twin-strike"][i]) for i in ATTACK_SEQ]
        main_frames[d]["attack-off"] = [dict(main_frames[d]["twin-strike"][i]) for i in ATTACK_OFF_SEQ]
        off_frames[d]["attack-off"] = [dict(off_frames[d]["twin-strike"][i]) for i in ATTACK_OFF_SEQ]

    return main_frames, off_frames


def compute_tip(x: int, y: int, angle_deg: float, flip_x: bool, pivot: tuple[int, int], tip: tuple[int, int]) -> dict:
    dx = tip[0] - pivot[0]
    dy = tip[1] - pivot[1]
    if flip_x:
        dx = -dx
    rad = math.radians(angle_deg)
    rx = dx * math.cos(rad) - dy * math.sin(rad)
    ry = dx * math.sin(rad) + dy * math.cos(rad)
    return {"x": round(x + rx), "y": round(y + ry)}


def make_pose(x, y, angle, flip_x, visible, behind, pivot, tip) -> dict:
    pose = {
        "x": int(x),
        "y": int(y),
        "angleDegrees": round(angle, 1),
        "flipX": bool(flip_x),
        "visible": bool(visible),
        "behindBody": bool(behind),
    }
    if visible:
        pose["bladeTip"] = compute_tip(x, y, angle, flip_x, pivot, tip)
    return pose


def mirror_pose(pose: dict, pivot: tuple[int, int], tip: tuple[int, int]) -> dict:
    mx = (CELL - 1) - pose["x"]
    ma = -pose["angleDegrees"]
    mf = not pose["flipX"]
    return make_pose(mx, pose["y"], ma, mf, pose["visible"], pose["behindBody"], pivot, tip)


def render_weapon_on_cell(
    weapon_img: Image.Image,
    pivot: tuple[int, int],
    pose: dict,
    body_frame: Image.Image,
) -> Image.Image:
    """Place rotated/flipped weapon onto a 96x96 cell, applying body occlusion if behindBody."""
    cell = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    if not pose["visible"]:
        return cell

    spr = ImageOps.mirror(weapon_img) if pose["flipX"] else weapon_img
    px = (weapon_img.width - 1 - pivot[0]) if pose["flipX"] else pivot[0]
    py = pivot[1]

    # Put pivot at center of a 48x48 work canvas, rotate clockwise by angleDegrees
    work = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    work.alpha_composite(spr, (24 - px, 24 - py))
    rotated = work.rotate(-pose["angleDegrees"], resample=Image.Resampling.NEAREST, center=(24, 24))

    cell.alpha_composite(rotated, (pose["x"] - 24, pose["y"] - 24))
    if pose["behindBody"]:
        # Mask out pixels covered by opaque body pixels
        cpx = cell.load()
        bpx = body_frame.load()
        for y in range(CELL):
            for x in range(CELL):
                if bpx[x, y][3] > 0:
                    cpx[x, y] = (0, 0, 0, 0)
    return cell


def build_gear_sheets(
    raw_frames: dict[str, dict[str, list[Image.Image]]],
    main_poses: dict[str, dict[str, list[dict]]],
    off_poses: dict[str, dict[str, list[dict]]],
    main_img: Image.Image,
    off_img: Image.Image,
    out_dir: Path,
    file_patterns: dict[str, str],
) -> None:
    """Render combined, main, and offhand 4-dir sheets for every clip."""
    for clip, spec in CLIP_SPECS.items():
        n = spec["framesPerDirection"]
        w, h = CELL * n, CELL * len(DIRECTIONS)
        combined_sheet = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        main_sheet = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        off_sheet = Image.new("RGBA", (w, h), (0, 0, 0, 0))

        for r, d in enumerate(DIRECTIONS):
            for i in range(n):
                body = raw_frames[clip][d][i]
                mp = main_poses[d][clip][i]
                op = off_poses[d][clip][i]
                m_cell = render_weapon_on_cell(main_img, MAIN_PIVOT, mp, body)
                o_cell = render_weapon_on_cell(off_img, OFF_PIVOT, op, body)

                main_sheet.alpha_composite(m_cell, (i * CELL, r * CELL))
                off_sheet.alpha_composite(o_cell, (i * CELL, r * CELL))

                c_cell = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
                if op["behindBody"] and not mp["behindBody"]:
                    c_cell.alpha_composite(o_cell)
                    c_cell.alpha_composite(m_cell)
                else:
                    c_cell.alpha_composite(m_cell)
                    c_cell.alpha_composite(o_cell)
                combined_sheet.alpha_composite(c_cell, (i * CELL, r * CELL))

        combined_sheet.save(out_dir / file_patterns["combined"].format(action=clip))
        main_sheet.save(out_dir / file_patterns["main"].format(action=clip))
        off_sheet.save(out_dir / file_patterns["offhand"].format(action=clip))


def update_weapons(
    raw_frames: dict[str, dict[str, list[Image.Image]]],
    main_poses: dict[str, dict[str, list[dict]]],
    off_poses: dict[str, dict[str, list[dict]]],
) -> None:
    """Rebuild all 5 swappable Rogue weapon overlay sheets at 96x96."""
    for wjson_path in sorted(WEAPONS_DIR.glob("*/weapon.json")):
        wdir = wjson_path.parent
        meta = json.loads(wjson_path.read_text(encoding="utf-8"))
        main_img = Image.open(wdir / meta["art"]["main"]).convert("RGBA")
        off_img = Image.open(wdir / meta["art"]["offhand"]).convert("RGBA")

        # Detect naming convention used by this weapon folder
        sample_ov = meta.get("overlays", {}).get("idle", {})
        if isinstance(sample_ov, dict) and "files" in sample_ov:
            patterns = {
                "combined": "{action}-combined-4dir.png",
                "main": "{action}-main-4dir.png",
                "offhand": "{action}-offhand-4dir.png",
            }
            use_files_dict = True
        else:
            patterns = {
                "combined": "rogue-hand-gear-{action}-4dir.png",
                "main": "rogue-hand-main-dagger-{action}-4dir.png",
                "offhand": "rogue-hand-off-dagger-{action}-4dir.png",
            }
            use_files_dict = False

        build_gear_sheets(raw_frames, main_poses, off_poses, main_img, off_img, wdir, patterns)

        meta["frameSize"] = {"width": CELL, "height": CELL}
        meta["groundAnchor"] = {"x": ANCHOR[0], "y": ANCHOR[1]}
        new_overlays = {}
        for clip, spec in CLIP_SPECS.items():
            if use_files_dict:
                new_overlays[clip] = {
                    "files": {
                        "combined": patterns["combined"].format(action=clip),
                        "main": patterns["main"].format(action=clip),
                        "offhand": patterns["offhand"].format(action=clip),
                    },
                    "framesPerDirection": spec["framesPerDirection"],
                    "durationMs": spec["durationMs"],
                    "playback": spec["playback"],
                }
            else:
                new_overlays[clip] = {
                    "file": patterns["combined"].format(action=clip),
                    "main": patterns["main"].format(action=clip),
                    "offhand": patterns["offhand"].format(action=clip),
                }
        meta["overlays"] = new_overlays
        wjson_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
        print(f"  Updated weapon overlays: {meta['id']}")


def build_preview_gif(raw_frames: dict[str, dict[str, list[Image.Image]]]) -> Path:
    """Create a 3x crisp animated showcase GIF cycling through all Rogue v2 clips (SE + NE equipped)."""
    order = [
        ("IDLE", "idle"),
        ("WALK (SPRINT)", "walk"),
        ("BASIC HIT 1: RISING SLASH", "attack"),
        ("BASIC HIT 2: SPINNING X-CUT", "attack-off"),
        ("TWIN-STRIKE COMBO", "twin-strike"),
        ("BACKSTAB: BLINK PLUNGE", "backstab"),
        ("FAN OF KNIVES: 360 SPIN", "fan-of-knives"),
        ("SHADOW EVADE: BACKFLIP", "shadow-evade"),
        ("ULTIMATE: SONIC SLASH", "sonic-slash"),
        ("DEATH", "death"),
    ]

    scale = 3
    header_h = 26
    pad = 12
    panel_w = CELL * 2 * scale + pad * 3
    panel_h = header_h + CELL * scale + pad * 2
    frames_out: list[Image.Image] = []
    durations: list[int] = []

    for label, clip in order:
        spec = CLIP_SPECS[clip]
        n = spec["framesPerDirection"]
        gear_sheet = Image.open(MODULAR / f"rogue-hand-gear-{clip}-4dir.png").convert("RGBA")
        # Repeat short loops twice so they're easy to read
        loops = 2 if clip in ("idle", "walk") else 1
        for _ in range(loops):
            for i in range(n):
                panel = Image.new("RGBA", (panel_w, panel_h), (24, 27, 42, 255))
                draw = ImageDraw.Draw(panel)
                # Subtle floor line at y=70
                fy = header_h + pad + ANCHOR[1] * scale
                draw.line([(pad, fy), (panel_w - pad, fy)], fill=(52, 58, 86, 255), width=1)
                draw.text((pad, 7), f"ROGUE v2  |  {label}  [{i + 1}/{n}]", fill=(235, 224, 200, 255))

                for col_idx, d in enumerate(("se", "ne")):
                    row_idx = DIRECTIONS.index(d)
                    body = raw_frames[clip][d][i].copy()
                    gear = gear_sheet.crop((i * CELL, row_idx * CELL, (i + 1) * CELL, (row_idx + 1) * CELL))
                    body.alpha_composite(gear)
                    zoomed = body.resize((CELL * scale, CELL * scale), Image.Resampling.NEAREST)
                    ox = pad + col_idx * (CELL * scale + pad)
                    oy = header_h + pad
                    panel.alpha_composite(zoomed, (ox, oy))
                    draw.text((ox + 6, oy + CELL * scale - 14), d.upper(), fill=(140, 150, 185, 255))

                frames_out.append(panel.convert("RGB"))
                dur = spec["durationMs"][i]
                durations.append(dur if dur > 0 else 750)

    out_path = ROGUE / "rogue-v2-preview.gif"
    frames_out[0].save(
        out_path,
        save_all=True,
        append_images=frames_out[1:],
        duration=durations,
        loop=0,
        disposal=2,
    )
    print(f"Wrote preview GIF: {out_path} ({len(frames_out)} frames)")
    return out_path


def main() -> None:
    print("Loading Rogue v2 source sheets...")
    raw_frames = load_raw_frames()

    # 1. Save 4-dir body and cuff sheets (body == cuff for weaponless v2)
    for clip, spec in CLIP_SPECS.items():
        n = spec["framesPerDirection"]
        sheet = Image.new("RGBA", (CELL * n, CELL * len(DIRECTIONS)), (0, 0, 0, 0))
        for r, d in enumerate(DIRECTIONS):
            for i in range(n):
                sheet.alpha_composite(raw_frames[clip][d][i], (i * CELL, r * CELL))
        sheet.save(MODULAR / f"rogue-body-{clip}-4dir.png")
        sheet.save(MODULAR / f"rogue-cuff-{clip}-4dir.png")
    print(f"Wrote {len(CLIP_SPECS)} body and cuff 4-dir sheets (96x96).")

    # 2. Detect hands & build base dagger overlays
    main_poses, off_poses = build_pose_table(raw_frames)
    base_main = Image.open(MODULAR / "rogue-dagger-with-grip.png").convert("RGBA")
    base_off = Image.open(MODULAR / "rogue-off-dagger-with-grip.png").convert("RGBA")
    build_gear_sheets(
        raw_frames,
        main_poses,
        off_poses,
        base_main,
        base_off,
        MODULAR,
        {
            "combined": "rogue-hand-gear-{action}-4dir.png",
            "main": "rogue-hand-main-dagger-{action}-4dir.png",
            "offhand": "rogue-hand-off-dagger-{action}-4dir.png",
        },
    )
    print("Wrote base dagger overlay sheets.")

    # 3. Update modular/animation-and-equipment.json
    manifest_path = MODULAR / "animation-and-equipment.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["frameSize"] = {"width": CELL, "height": CELL}
    manifest["groundAnchor"] = {"x": ANCHOR[0], "y": ANCHOR[1]}
    manifest["visibleIdleHeightPx"] = 35
    manifest["clips"] = CLIP_SPECS
    manifest["frames"] = main_poses
    manifest["offhandFrames"] = off_poses
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print("Updated animation-and-equipment.json.")

    # 4. Rebuild all 5 Rogue weapon sets
    update_weapons(raw_frames, main_poses, off_poses)

    # 5. Build showcase preview GIF
    build_preview_gif(raw_frames)


if __name__ == "__main__":
    main()
