"""Generate Vharok — The Abyssal Reaper pixel-art sprite sheets, VFX, and manifest.

Produces crisp 144x144 4-direction (SE, SW, NW, NE) boss sprite sheets and
dedicated pixel-art VFX strips under assets/monsters/abyssal-reaper/.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "monsters" / "abyssal-reaper"

CELL = 144
GROUND = (72, 132)
DIRECTIONS = ("se", "sw", "nw", "ne")

# Palette (crisp limited pixel-art palette inspired by Baphomet reference + Lanternhood)
OUTLINE = (30, 20, 26, 255)
FUR_HI = (188, 106, 72, 255)
FUR_MID = (150, 74, 49, 255)
FUR_SH = (104, 47, 34, 255)
FUR_DEEP = (68, 28, 24, 255)

MANE_HI = (238, 228, 200, 255)
MANE_MID = (206, 190, 156, 255)
MANE_SH = (152, 136, 108, 255)

HORN_HI = (176, 162, 144, 255)
HORN_MID = (128, 114, 98, 255)
HORN_SH = (84, 72, 64, 255)

HOOF_MID = (74, 58, 62, 255)
HOOF_SH = (46, 34, 38, 255)

EYE_CORE = (255, 64, 88, 255)
EYE_GLOW = (255, 170, 140, 255)

FISSURE = (164, 78, 255, 255)
FISSURE_BRIGHT = (224, 170, 255, 255)

CHAIN_HI = (138, 144, 162, 255)
CHAIN_SH = (76, 80, 96, 255)

SHAFT_HI = (78, 72, 92, 255)
SHAFT_MID = (44, 40, 56, 255)
SHAFT_SH = (24, 20, 32, 255)

BLADE_HI = (196, 186, 218, 255)
BLADE_MID = (126, 116, 152, 255)
BLADE_SH = (74, 66, 98, 255)
BLADE_EDGE = (196, 112, 255, 255)
BLADE_EDGE_BRIGHT = (236, 196, 255, 255)

SHADOW_RGBA = (18, 10, 24, 96)


def add_pixel_outline(img: Image.Image, color=OUTLINE) -> Image.Image:
    """Apply a crisp 1px pixel-art outline around non-transparent pixels."""
    w, h = img.size
    src = img.load()
    out = img.copy()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] == 0:
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] > 200:
                        dst[x, y] = color
                        break
    return out


def draw_thick_line(draw: ImageDraw.ImageDraw, p0, p1, width, fill):
    x0, y0 = p0
    x1, y1 = p1
    steps = max(1, int(math.hypot(x1 - x0, y1 - y0) * 1.5))
    r = width / 2.0
    for i in range(steps + 1):
        t = i / steps
        x = x0 + (x1 - x0) * t
        y = y0 + (y1 - y0) * t
        draw.ellipse((round(x - r), round(y - r), round(x + r), round(y + r)), fill=fill)


def draw_shaded_limb(draw: ImageDraw.ImageDraw, p0, p1, width, col_hi, col_mid, col_sh):
    draw_thick_line(draw, p0, p1, width + 1, col_sh)
    draw_thick_line(draw, (p0[0] - 0.5, p0[1] - 0.5), (p1[0] - 0.5, p1[1] - 0.5), max(1, width - 1), col_mid)
    draw_thick_line(draw, (p0[0] - 1.0, p0[1] - 1.0), (p1[0] - 1.0, p1[1] - 1.0), max(1, width - 3), col_hi)


def draw_scythe(
    img: Image.Image,
    hand_pos: tuple[float, float],
    angle_deg: float,
    glow: float = 0.0,
    scale: float = 1.0,
    facing_left: bool = False,
):
    """Draw Vharok's oversized curved scythe anchored strictly at the grip."""
    draw = ImageDraw.Draw(img)
    rad = math.radians(angle_deg)
    ux, uy = math.cos(rad), math.sin(rad)
    # Normal pointing toward the inner curve of the scythe blade
    nx, ny = -uy, ux
    if facing_left:
        nx, ny = -nx, -ny

    hx, hy = hand_pos
    butt = (hx - ux * 24 * scale, hy - uy * 24 * scale)
    tip = (hx + ux * 38 * scale, hy + uy * 38 * scale)

    # Dark steel shaft
    draw_thick_line(draw, butt, tip, 4.0 * scale, SHAFT_SH)
    draw_thick_line(draw, butt, tip, 2.2 * scale, SHAFT_MID)
    draw_thick_line(draw, (butt[0] - 0.5, butt[1] - 0.5), (tip[0] - 0.5, tip[1] - 0.5), 1.0 * scale, SHAFT_HI)

    # Pommel cap
    draw.ellipse((butt[0] - 3, butt[1] - 3, butt[0] + 3, butt[1] + 3), fill=CHAIN_SH)

    # Socket collar at shaft tip
    collar_pts = [
        (tip[0] - ux * 4 + nx * 4, tip[1] - uy * 4 + ny * 4),
        (tip[0] + ux * 5 + nx * 3, tip[1] + uy * 5 + ny * 3),
        (tip[0] + ux * 4 - nx * 4, tip[1] + uy * 4 - ny * 4),
        (tip[0] - ux * 5 - nx * 3, tip[1] - uy * 5 - ny * 3),
    ]
    draw.polygon(collar_pts, fill=BLADE_SH)

    # Back spike on collar
    spike_tip = (tip[0] + ux * 8 - nx * 10 * scale, tip[1] + uy * 8 - ny * 10 * scale)
    draw.polygon([
        (tip[0] + ux * 3 - nx * 2, tip[1] + uy * 3 - ny * 2),
        spike_tip,
        (tip[0] - ux * 3 - nx * 3, tip[1] - uy * 3 - ny * 3),
    ], fill=BLADE_MID)

    # Oversized curved crescent blade sweeping forward & hooking inward (solid, never clipped)
    outer_curve = []
    inner_curve = []
    segs = 14
    for i in range(segs + 1):
        t = i / segs
        along_n = math.sin(t * math.pi * 0.62) * 40 * scale
        along_u = (math.cos(t * math.pi * 0.78) - 0.78) * 24 * scale + 6 * scale
        thickness = max(1.0, (1.0 - t * 0.88) * 10.5 * scale)
        ox = tip[0] + nx * along_n + ux * along_u
        oy = tip[1] + ny * along_n + uy * along_u
        ix = ox - ux * thickness * 0.9 - nx * thickness * 0.2
        iy = oy - uy * thickness * 0.9 - ny * thickness * 0.2
        outer_curve.append((ox, oy))
        inner_curve.append((ix, iy))

    blade_poly = outer_curve + list(reversed(inner_curve))
    draw.polygon(blade_poly, fill=BLADE_MID)

    # Upper spine highlight
    for i in range(len(outer_curve) - 1):
        draw.line([outer_curve[i], outer_curve[i + 1]], fill=BLADE_HI, width=2)

    # Glowing violet cutting edge along inner crescent
    edge_col = BLADE_EDGE_BRIGHT if glow > 0.55 else BLADE_EDGE
    for i in range(len(inner_curve) - 1):
        draw.line([inner_curve[i], inner_curve[i + 1]], fill=edge_col, width=2 if glow > 0.3 else 1)

    if glow > 0.25:
        for i in range(2, len(inner_curve) - 1, 2):
            px, py = inner_curve[i]
            draw.rectangle((round(px - 1), round(py - 1), round(px + 1), round(py + 1)), fill=FISSURE_BRIGHT)


def render_vharok_pose(
    facing_back: bool = False,
    body_dx: float = 0.0,
    body_dy: float = 0.0,
    torso_lean: float = 0.0,
    head_dy: float = 0.0,
    left_hoof: tuple[float, float] = (-11, 0),
    right_hoof: tuple[float, float] = (11, 0),
    right_hand: tuple[float, float] = (14, -44),
    left_hand: tuple[float, float] = (-14, -42),
    scythe_angle: float = -62.0,
    scythe_behind: bool = False,
    glow: float = 0.0,
    eye_bright: float = 0.0,
    roar: bool = False,
    collapse: float = 0.0,
    hurt_tint: bool = False,
) -> Image.Image:
    """Render one SE (or NE when facing_back) pose of Vharok at 144x144.

    SW and NW are cleanly mirrored from SE and NE respectively, matching
    Lanternhood's 4-direction boss convention.
    """
    gx, gy = GROUND
    body_layer = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    d = ImageDraw.Draw(body_layer)

    # Apply death collapse interpolation toward lying on ground
    if collapse > 0.0:
        cx = gx + body_dx + collapse * 8
        cy = gy - 4 + collapse * 2
        # Folded corpse silhouette
        if collapse > 0.72:
            # Fallen scythe beside body
            draw_scythe(body_layer, (cx - 10, cy - 10), 165, glow=max(0.0, glow * (1.0 - collapse)), scale=0.92)
            # Collapsed muscular torso & folded legs
            d.ellipse((cx - 26, cy - 22, cx + 22, cy - 2), fill=FUR_SH)
            d.ellipse((cx - 22, cy - 24, cx + 16, cy - 6), fill=FUR_MID)
            # Ash mane draped across shoulder/head
            d.polygon([
                (cx - 8, cy - 26), (cx + 12, cy - 25), (cx + 22, cy - 12),
                (cx + 8, cy - 8), (cx - 6, cy - 14)
            ], fill=MANE_MID)
            d.polygon([
                (cx - 4, cy - 25), (cx + 10, cy - 24), (cx + 16, cy - 16), (cx + 2, cy - 15)
            ], fill=MANE_HI)
            # Head bowed on side + curved horns
            d.ellipse((cx + 10, cy - 18, cx + 26, cy - 6), fill=FUR_MID)
            d.arc((cx + 8, cy - 29, cx + 28, cy - 12), 190, 350, fill=HORN_MID, width=4)
            d.arc((cx + 12, cy - 26, cx + 30, cy - 10), 200, 355, fill=HORN_HI, width=2)
            # Hooves tucked
            d.rectangle((cx - 28, cy - 10, cx - 20, cy - 3), fill=HOOF_SH)
            d.rectangle((cx - 16, cy - 7, cx - 8, cy - 1), fill=HOOF_MID)
            outlined = add_pixel_outline(body_layer)
            return outlined

    # Anchor coordinates
    hip_x = gx + body_dx + torso_lean * 0.4
    hip_y = gy - 42 + body_dy + collapse * 22
    sh_x = hip_x + 3 + torso_lean
    sh_y = hip_y - 26 + collapse * 8
    head_x = sh_x + (5 if not facing_back else -2) + torso_lean * 0.3
    head_y = sh_y - 12 + head_dy + collapse * 5

    rh_pos = (gx + right_hand[0] + body_dx, gy + right_hand[1] + body_dy + collapse * 22)
    lh_pos = (gx + left_hand[0] + body_dx, gy + left_hand[1] + body_dy + collapse * 22)

    if scythe_behind:
        draw_scythe(body_layer, rh_pos, scythe_angle, glow=glow)

    # Digitigrade legs (back leg first, then front leg)
    lhx, lhy = gx + left_hoof[0], gy + left_hoof[1]
    rhx, rhy = gx + right_hoof[0], gy + right_hoof[1]

    # Left leg (back-left)
    l_knee = (hip_x - 10, hip_y + 14)
    l_hock = (lhx - 4, lhy - 15)
    draw_shaded_limb(d, (hip_x - 6, hip_y), l_knee, 11, FUR_MID, FUR_SH, FUR_DEEP)
    draw_shaded_limb(d, l_knee, l_hock, 8, FUR_MID, FUR_SH, FUR_DEEP)
    draw_shaded_limb(d, l_hock, (lhx, lhy - 4), 6, FUR_SH, FUR_SH, FUR_DEEP)
    # Left hoof (cloven)
    d.polygon([(lhx - 5, lhy - 5), (lhx + 5, lhy - 5), (lhx + 6, lhy), (lhx - 6, lhy)], fill=HOOF_SH)
    d.polygon([(lhx - 3, lhy - 4), (lhx + 3, lhy - 4), (lhx + 4, lhy - 1), (lhx - 4, lhy - 1)], fill=HOOF_MID)

    # Right leg (front-right)
    r_knee = (hip_x + 11, hip_y + 14)
    r_hock = (rhx + 2, rhy - 15)
    draw_shaded_limb(d, (hip_x + 6, hip_y), r_knee, 12, FUR_HI, FUR_MID, FUR_SH)
    draw_shaded_limb(d, r_knee, r_hock, 8.5, FUR_HI, FUR_MID, FUR_SH)
    draw_shaded_limb(d, r_hock, (rhx, rhy - 4), 6.5, FUR_MID, FUR_SH, FUR_DEEP)
    # Right hoof
    d.polygon([(rhx - 5, rhy - 5), (rhx + 5, rhy - 5), (rhx + 6, rhy), (rhx - 6, rhy)], fill=HOOF_SH)
    d.polygon([(rhx - 3, rhy - 4), (rhx + 3, rhy - 4), (rhx + 4, rhy - 1), (rhx - 4, rhy - 1)], fill=HOOF_MID)

    # Short tufted goat tail
    tail_x = hip_x - 12 if not facing_back else hip_x + 10
    d.polygon([(tail_x, hip_y - 2), (tail_x - 7, hip_y - 8), (tail_x - 4, hip_y + 3)], fill=FUR_SH)

    # Hunched muscular torso
    torso_poly = [
        (hip_x - 12, hip_y + 3),
        (hip_x + 11, hip_y + 3),
        (sh_x + 15, sh_y + 2),
        (sh_x + 6, sh_y - 10),
        (sh_x - 14, sh_y - 6),
        (sh_x - 16, sh_y + 8),
    ]
    d.polygon(torso_poly, fill=FUR_SH)
    inner_torso = [
        (hip_x - 8, hip_y),
        (hip_x + 8, hip_y),
        (sh_x + 12, sh_y + 1),
        (sh_x + 4, sh_y - 7),
        (sh_x - 10, sh_y - 4),
    ]
    d.polygon(inner_torso, fill=FUR_MID)
    # Chest highlight
    d.ellipse((sh_x - 4, sh_y - 4, sh_x + 11, sh_y + 11), fill=FUR_HI)

    # Violet abyssal fissures across chest/ribs
    fis_col = FISSURE_BRIGHT if glow > 0.45 else FISSURE
    d.line([(sh_x - 2, sh_y + 2), (sh_x + 4, sh_y + 7), (sh_x + 1, sh_y + 13)], fill=fis_col, width=1)
    if glow > 0.2:
        d.line([(sh_x + 6, sh_y + 4), (sh_x + 9, sh_y + 10)], fill=fis_col, width=1)

    # Pale ash shoulder mane (signature Baphomet silhouette)
    mane_pts = [
        (sh_x - 20, sh_y - 4),
        (sh_x - 12, sh_y - 14),
        (sh_x + 4, sh_y - 15),
        (sh_x + 14, sh_y - 8),
        (sh_x + 12, sh_y + 4),
        (sh_x + 2, sh_y + 2),
        (sh_x - 8, sh_y + 9),
        (sh_x - 18, sh_y + 12),
        (sh_x - 23, sh_y + 4),
    ]
    d.polygon(mane_pts, fill=MANE_SH)
    mane_mid = [
        (sh_x - 18, sh_y - 5),
        (sh_x - 10, sh_y - 13),
        (sh_x + 4, sh_y - 13),
        (sh_x + 11, sh_y - 7),
        (sh_x + 6, sh_y - 1),
        (sh_x - 6, sh_y + 5),
        (sh_x - 16, sh_y + 7),
    ]
    d.polygon(mane_mid, fill=MANE_MID)
    mane_hi = [
        (sh_x - 14, sh_y - 8),
        (sh_x - 6, sh_y - 12),
        (sh_x + 4, sh_y - 11),
        (sh_x + 6, sh_y - 6),
        (sh_x - 8, sh_y - 1),
    ]
    d.polygon(mane_hi, fill=MANE_HI)

    # Left arm (support claw + broken wrist chain)
    l_elbow = ((sh_x - 10 + lh_pos[0]) * 0.5 - 4, (sh_y + lh_pos[1]) * 0.5 + 4)
    draw_shaded_limb(d, (sh_x - 10, sh_y + 2), l_elbow, 9, FUR_HI, FUR_MID, FUR_SH)
    draw_shaded_limb(d, l_elbow, lh_pos, 7.5, FUR_HI, FUR_MID, FUR_SH)
    # Broken wrist chain hanging from left wrist
    d.rectangle((lh_pos[0] - 4, lh_pos[1] - 2, lh_pos[0] + 4, lh_pos[1] + 2), fill=CHAIN_SH)
    d.line([(lh_pos[0] - 2, lh_pos[1] + 2), (lh_pos[0] - 4, lh_pos[1] + 9)], fill=CHAIN_HI, width=2)
    d.point((lh_pos[0] - 4, lh_pos[1] + 10), fill=CHAIN_SH)
    # Left clawed hand
    d.ellipse((lh_pos[0] - 4, lh_pos[1] - 4, lh_pos[0] + 4, lh_pos[1] + 4), fill=FUR_MID)

    # Goat head & elongated muzzle
    if not facing_back:
        # Backward-curving heavy ringed horns
        d.arc((head_x - 24, head_y - 26, head_x + 6, head_y + 4), 175, 340, fill=HORN_SH, width=6)
        d.arc((head_x - 22, head_y - 25, head_x + 4, head_y + 2), 185, 330, fill=HORN_MID, width=4)
        d.arc((head_x - 19, head_y - 24, head_x + 2, head_y), 195, 310, fill=HORN_HI, width=2)
        # Front horn
        d.arc((head_x - 16, head_y - 24, head_x + 12, head_y + 6), 185, 355, fill=HORN_SH, width=6)
        d.arc((head_x - 14, head_y - 23, head_x + 10, head_y + 4), 195, 345, fill=HORN_MID, width=4)
        d.arc((head_x - 11, head_y - 22, head_x + 8, head_y + 2), 205, 325, fill=HORN_HI, width=2)

        # Goat ears
        d.polygon([(head_x - 10, head_y - 3), (head_x - 18, head_y + 2), (head_x - 8, head_y + 3)], fill=FUR_SH)

        # Elongated goat skull & muzzle
        d.polygon([
            (head_x - 9, head_y - 8),
            (head_x + 5, head_y - 7),
            (head_x + 12, head_y + 4),
            (head_x + 7, head_y + 11 + (3 if roar else 0)),
            (head_x - 4, head_y + 8),
            (head_x - 10, head_y),
        ], fill=FUR_SH)
        d.polygon([
            (head_x - 6, head_y - 6),
            (head_x + 4, head_y - 5),
            (head_x + 10, head_y + 4),
            (head_x + 5, head_y + 9),
            (head_x - 3, head_y + 6),
        ], fill=FUR_MID)
        d.polygon([
            (head_x - 2, head_y - 5),
            (head_x + 4, head_y - 3),
            (head_x + 8, head_y + 3),
            (head_x + 3, head_y + 4),
        ], fill=FUR_HI)
        # Goat beard tuft
        d.polygon([(head_x + 2, head_y + 9), (head_x + 6, head_y + 16), (head_x - 1, head_y + 12)], fill=MANE_MID)
        # Roar jaw
        if roar:
            d.polygon([(head_x + 4, head_y + 6), (head_x + 11, head_y + 8), (head_x + 7, head_y + 12)], fill=(38, 12, 26, 255))
        # Crimson glowing eyes
        ec = EYE_GLOW if (eye_bright > 0.5 or glow > 0.5) else EYE_CORE
        d.rectangle((head_x + 1, head_y - 2, head_x + 3, head_y), fill=ec)
        d.point((head_x + 5, head_y - 1), fill=ec)
    else:
        # Back-facing head & horns
        d.ellipse((head_x - 9, head_y - 9, head_x + 9, head_y + 7), fill=FUR_SH)
        d.ellipse((head_x - 6, head_y - 7, head_x + 6, head_y + 4), fill=FUR_MID)
        # Horns curving toward viewer's back
        d.arc((head_x - 22, head_y - 24, head_x + 2, head_y + 4), 170, 340, fill=HORN_MID, width=5)
        d.arc((head_x - 2, head_y - 24, head_x + 22, head_y + 4), 200, 370, fill=HORN_MID, width=5)
        d.arc((head_x - 20, head_y - 23, head_x, head_y + 2), 185, 325, fill=HORN_HI, width=2)
        d.arc((head_x, head_y - 23, head_x + 20, head_y + 2), 215, 355, fill=HORN_HI, width=2)

    # Draw scythe in front of body if not behind
    if not scythe_behind:
        draw_scythe(body_layer, rh_pos, scythe_angle, glow=glow)

    # Right arm (primary weapon hand, drawn over shaft grip so hand holds it!)
    r_elbow = ((sh_x + 10 + rh_pos[0]) * 0.5 + 4, (sh_y + rh_pos[1]) * 0.5 + 3)
    draw_shaded_limb(d, (sh_x + 10, sh_y + 1), r_elbow, 9.5, FUR_HI, FUR_MID, FUR_SH)
    draw_shaded_limb(d, r_elbow, rh_pos, 8, FUR_HI, FUR_MID, FUR_SH)
    # Right wrist shackle & chain
    d.rectangle((rh_pos[0] - 4, rh_pos[1] - 2, rh_pos[0] + 4, rh_pos[1] + 2), fill=CHAIN_SH)
    d.line([(rh_pos[0] + 3, rh_pos[1] + 2), (rh_pos[0] + 5, rh_pos[1] + 8)], fill=CHAIN_HI, width=2)
    # Clenched weapon grip fist
    d.ellipse((rh_pos[0] - 4.5, rh_pos[1] - 4.5, rh_pos[0] + 4.5, rh_pos[1] + 4.5), fill=FUR_HI)

    # Crisp 1px pixel outline
    outlined = add_pixel_outline(body_layer, (215, 195, 225, 255) if hurt_tint else OUTLINE)

    # Ground shadow underneath
    final = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    sd = ImageDraw.Draw(final)
    sh_rx = 26 + int(collapse * 10)
    sh_ry = 11 + int(collapse * 2)
    sd.ellipse((gx - sh_rx, gy - sh_ry + 2, gx + sh_rx, gy + sh_ry + 2), fill=SHADOW_RGBA)
    final.alpha_composite(outlined)
    return final


def build_4dir_sheet(pose_fn, count: int) -> Image.Image:
    """Build a 4-row (SE, SW, NW, NE) horizontal strip sheet."""
    sheet = Image.new("RGBA", (CELL * count, CELL * 4), (0, 0, 0, 0))
    for i in range(count):
        se = pose_fn(i, count, False)
        sw = se.transpose(Image.FLIP_LEFT_RIGHT)
        ne = pose_fn(i, count, True)
        nw = ne.transpose(Image.FLIP_LEFT_RIGHT)
        sheet.paste(se, (i * CELL, 0 * CELL))
        sheet.paste(sw, (i * CELL, 1 * CELL))
        sheet.paste(nw, (i * CELL, 2 * CELL))
        sheet.paste(ne, (i * CELL, 3 * CELL))
    return sheet


# --- Clip pose generators ---

def pose_idle(i: int, n: int, back: bool) -> Image.Image:
    t = i / n
    breath = math.sin(t * math.pi * 2)
    return render_vharok_pose(
        facing_back=back,
        body_dy=-breath * 1.8,
        head_dy=-breath * 1.2,
        right_hand=(14, -44 - breath * 1.5),
        left_hand=(-14, -40 - breath * 1.0),
        scythe_angle=-64 + breath * 2.5,
        eye_bright=0.6 if i in (3, 4) else 0.0,
    )


def pose_walk(i: int, n: int, back: bool) -> Image.Image:
    t = i / n
    stride = math.sin(t * math.pi * 2)
    bob = abs(math.cos(t * math.pi * 2)) * 3.0
    l_lift = max(0.0, -math.cos(t * math.pi * 2)) * 5.0
    r_lift = max(0.0, math.cos(t * math.pi * 2)) * 5.0
    return render_vharok_pose(
        facing_back=back,
        body_dy=-bob,
        torso_lean=2.0 + stride * 1.5,
        left_hoof=(-10 + stride * 9, -l_lift),
        right_hoof=(10 - stride * 9, -r_lift),
        right_hand=(14 - stride * 3, -44 - bob),
        left_hand=(-13 + stride * 4, -40 - bob),
        scythe_angle=-68 + stride * 5,
    )


def pose_hurt(i: int, n: int, back: bool) -> Image.Image:
    recoil = [1.0, 0.85, 0.55, 0.25, 0.0][i]
    return render_vharok_pose(
        facing_back=back,
        body_dx=-recoil * 4,
        body_dy=recoil * 3,
        torso_lean=-recoil * 6,
        head_dy=recoil * 3,
        right_hand=(12 - recoil * 4, -42 + recoil * 4),
        left_hand=(-18 - recoil * 3, -44 + recoil * 2),
        scythe_angle=-56 - recoil * 14,
        hurt_tint=(i == 0),
    )


def pose_attack_slash(i: int, n: int, back: bool) -> Image.Image:
    # 10 frames: F1-3 windup back-right, F4-5 accelerate, F6 impact sweep R->L, F7-8 follow-through, F9-10 recover
    lean_arr = [1, -4, -7, -2, 4, 10, 8, 5, 2, 0]
    ang_arr = [-68, -110, -138, -95, -25, 38, 62, 50, -15, -60]
    rh_arr = [(16, -46), (22, -52), (26, -54), (20, -48), (12, -42), (-6, -42), (-14, -44), (-10, -44), (6, -44), (14, -44)]
    lh_arr = [(-10, -42), (4, -44), (10, -46), (4, -44), (-4, -40), (-16, -40), (-20, -42), (-18, -42), (-14, -40), (-14, -40)]
    glow = 0.9 if i in (4, 5, 6) else 0.35 if i in (2, 3) else 0.0
    return render_vharok_pose(
        facing_back=back,
        torso_lean=lean_arr[i],
        body_dy=2 if i in (4, 5, 6) else 0,
        right_hand=rh_arr[i],
        left_hand=lh_arr[i],
        scythe_angle=ang_arr[i],
        glow=glow,
    )


def pose_attack_hook(i: int, n: int, back: bool) -> Image.Image:
    # 12 frames: F1-4 lower left, F5-7 drive upward L->R, F8 impact chest height, F9-12 high R -> idle
    lean_arr = [-2, -4, -6, -6, -2, 3, 7, 9, 6, 3, 1, 0]
    ang_arr = [70, 95, 118, 125, 80, 25, -20, -58, -95, -108, -82, -64]
    rh_arr = [(-4, -34), (-12, -28), (-16, -24), (-16, -26), (-8, -32), (4, -40), (14, -48), (20, -56), (22, -62), (20, -58), (16, -50), (14, -44)]
    lh_arr = [(-16, -34), (-20, -30), (-22, -28), (-20, -30), (-14, -36), (-6, -42), (0, -46), (4, -50), (2, -52), (-4, -48), (-10, -44), (-14, -40)]
    glow = 0.95 if i in (6, 7, 8) else 0.3 if i in (4, 5) else 0.0
    return render_vharok_pose(
        facing_back=back,
        torso_lean=lean_arr[i],
        body_dy=4 if i in (2, 3, 4) else -2 if i in (7, 8, 9) else 0,
        right_hand=rh_arr[i],
        left_hand=lh_arr[i],
        scythe_angle=ang_arr[i],
        glow=glow,
    )


def pose_cast(i: int, n: int, back: bool) -> Image.Image:
    # 12 frames: overhead raise + channel + release slam/sweep (impact at index 7)
    lean_arr = [0, -2, -4, -6, -7, -7, -2, 8, 7, 5, 2, 0]
    ang_arr = [-72, -105, -135, -155, -162, -158, -105, 8, 18, 12, -28, -64]
    rh_arr = [(14, -48), (12, -60), (6, -70), (2, -74), (2, -76), (2, -74), (8, -60), (8, -36), (6, -34), (8, -36), (10, -40), (14, -44)]
    lh_arr = [(-6, -46), (-4, -56), (-4, -66), (-4, -70), (-4, -72), (-4, -70), (0, -58), (-2, -38), (-4, -38), (-6, -38), (-10, -40), (-14, -40)]
    glow = 1.0 if 3 <= i <= 8 else 0.45 if i in (1, 2, 9) else 0.1
    return render_vharok_pose(
        facing_back=back,
        torso_lean=lean_arr[i],
        body_dy=-2 if 2 <= i <= 5 else 3 if 7 <= i <= 9 else 0,
        right_hand=rh_arr[i],
        left_hand=lh_arr[i],
        scythe_angle=ang_arr[i],
        glow=glow,
        roar=(3 <= i <= 7),
        eye_bright=1.0 if 2 <= i <= 8 else 0.0,
    )


def pose_phase_transition(i: int, n: int, back: bool) -> Image.Image:
    # 12 frames: stagger/bow -> plant blade & clutch chest -> arch back & roar -> regrip enraged
    lean_arr = [5, 7, 6, 4, 0, -5, -9, -10, -7, -3, 1, 0]
    dy_arr = [5, 7, 6, 4, 1, -2, -5, -6, -4, -1, 1, 0]
    ang_arr = [-40, -15, -5, -10, -35, -75, -110, -120, -105, -85, -72, -64]
    rh_arr = [(14, -36), (18, -32), (20, -34), (18, -38), (18, -44), (22, -52), (26, -58), (28, -58), (24, -54), (20, -48), (16, -46), (14, -44)]
    lh_arr = [(-8, -38), (-2, -42), (0, -46), (-2, -48), (-10, -52), (-18, -56), (-24, -60), (-26, -58), (-22, -52), (-18, -46), (-16, -42), (-14, -40)]
    glow = 1.0 if i >= 5 else 0.35 + i * 0.1
    return render_vharok_pose(
        facing_back=back,
        torso_lean=lean_arr[i],
        body_dy=dy_arr[i],
        right_hand=rh_arr[i],
        left_hand=lh_arr[i],
        scythe_angle=ang_arr[i],
        glow=glow,
        roar=(5 <= i <= 9),
        eye_bright=1.0 if i >= 4 else 0.2,
    )


def pose_death(i: int, n: int, back: bool) -> Image.Image:
    t = i / (n - 1)
    if t < 0.25:
        p = t / 0.25
        return render_vharok_pose(
            facing_back=back,
            torso_lean=-4 * p,
            body_dy=4 * p,
            right_hand=(14 + 4 * p, -44 + 8 * p),
            left_hand=(-14 - 4 * p, -40 + 4 * p),
            scythe_angle=-64 + 45 * p,
            glow=max(0.0, 0.5 * (1 - p)),
            hurt_tint=(i == 0),
        )
    elif t < 0.68:
        p = (t - 0.25) / 0.43
        return render_vharok_pose(
            facing_back=back,
            torso_lean=8 * p,
            body_dy=4 + 14 * p,
            right_hand=(18 + 6 * p, -36 + 22 * p),
            left_hand=(-18 + 10 * p, -36 + 24 * p),
            scythe_angle=-19 + 115 * p,
            collapse=p * 0.65,
        )
    else:
        p = (t - 0.68) / 0.32
        return render_vharok_pose(
            facing_back=back,
            collapse=0.75 + 0.25 * p,
        )


# --- VFX Strip Generators ---

def build_slash_fx() -> Image.Image:
    w, h, n = 128, 128, 6
    strip = Image.new("RGBA", (w * n, h), (0, 0, 0, 0))
    for i in range(n):
        f = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(f)
        t = i / (n - 1)
        alpha = int(255 * math.sin(min(1.0, t * 1.15) * math.pi))
        start = -50 + i * 26
        end = start + 115
        for width, col in ((10, (112, 42, 188, alpha)), (6, (186, 98, 255, alpha)), (2, (245, 220, 255, alpha))):
            d.arc((16, 22, 112, 106), start, end, fill=col, width=width)
        strip.paste(f, (i * w, 0))
    return strip


def build_cleave_fx() -> Image.Image:
    w, h, n = 192, 144, 8
    strip = Image.new("RGBA", (w * n, h), (0, 0, 0, 0))
    for i in range(n):
        f = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(f)
        t = i / (n - 1)
        alpha = int(245 * (1.0 - max(0.0, (t - 0.55) / 0.45)))
        rx = int(34 + t * 58)
        ry = int(18 + t * 32)
        cx, cy = w // 2, int(h * 0.62)
        for pad, col in ((8, (88, 28, 152, alpha // 2)), (4, (166, 72, 255, alpha)), (1, (240, 206, 255, alpha))):
            d.arc((cx - rx - pad, cy - ry - pad, cx + rx + pad, cy + ry + pad), 195, 345, fill=col, width=6)
        strip.paste(f, (i * w, 0))
    return strip


def build_shockwave_fx() -> Image.Image:
    w, h, n = 256, 144, 8
    strip = Image.new("RGBA", (w * n, h), (0, 0, 0, 0))
    for i in range(n):
        f = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(f)
        t = i / (n - 1)
        alpha = int(240 * (1.0 - t * 0.85))
        rx = int(28 + t * 94)
        ry = int(14 + t * 47)
        cx, cy = w // 2, int(h * 0.62)
        d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), outline=(110, 44, 186, alpha), width=6)
        d.ellipse((cx - rx + 4, cy - ry + 2, cx + rx - 4, cy + ry - 2), outline=(216, 154, 255, alpha), width=2)
        # Radial ground cracks & flying rock pixels
        for k in range(8):
            ang = k * math.pi / 4 + 0.2
            px = cx + math.cos(ang) * rx * 0.85
            py = cy + math.sin(ang) * ry * 0.85 - (1.0 - abs(t - 0.35)) * 14
            d.rectangle((round(px - 3), round(py - 3), round(px + 3), round(py + 3)), fill=(96, 82, 108, alpha))
        strip.paste(f, (i * w, 0))
    return strip


def build_phantom_fx() -> Image.Image:
    w, h, n = 160, 96, 6
    strip = Image.new("RGBA", (w * n, h), (0, 0, 0, 0))
    for i in range(n):
        f = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(f)
        t = i / (n - 1)
        alpha = int(245 * (1.0 - t * 0.7))
        cx = int(24 + t * 112)
        cy = h // 2
        d.polygon([
            (cx + 22, cy),
            (cx - 10, cy - 26),
            (cx - 26, cy - 12),
            (cx - 8, cy),
            (cx - 26, cy + 12),
            (cx - 10, cy + 26),
        ], fill=(156, 68, 255, alpha))
        d.polygon([
            (cx + 16, cy),
            (cx - 6, cy - 16),
            (cx - 14, cy),
            (cx - 6, cy + 16),
        ], fill=(238, 204, 255, alpha))
        strip.paste(f, (i * w, 0))
    return strip


def build_chains_fx() -> Image.Image:
    w, h, n = 96, 96, 6
    strip = Image.new("RGBA", (w * n, h), (0, 0, 0, 0))
    for i in range(n):
        f = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(f)
        t = min(1.0, i / 3.0)
        alpha = 240 if i < 5 else 150
        cx, cy = w // 2, 74
        # Ground rune ring
        d.ellipse((cx - 24, cy - 11, cx + 24, cy + 11), outline=(168, 76, 255, alpha), width=2)
        # Rising shadow chain links wrapping ankles
        rise = int(t * 28)
        for side in (-1, 1):
            for step in range(4):
                lx = cx + side * (16 - step * 3)
                ly = cy - int(rise * (step + 1) / 4)
                d.ellipse((lx - 4, ly - 3, lx + 4, ly + 3), outline=(64, 54, 86, alpha), width=2)
                d.point((lx, ly - 2), fill=(196, 128, 255, alpha))
        strip.paste(f, (i * w, 0))
    return strip


def build_soul_ring_fx() -> Image.Image:
    w, h, n = 192, 128, 8
    strip = Image.new("RGBA", (w * n, h), (0, 0, 0, 0))
    for i in range(n):
        f = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(f)
        t = i / (n - 1)
        alpha = int(235 * (1.0 - max(0.0, (t - 0.6) / 0.4)))
        cx, cy = w // 2, int(h * 0.62)
        # Annulus ring flames (hollow safe center!)
        d.ellipse((cx - 84, cy - 42, cx + 84, cy + 42), outline=(136, 48, 224, alpha), width=8)
        d.ellipse((cx - 72, cy - 36, cx + 72, cy + 36), outline=(224, 156, 255, alpha), width=2)
        for k in range(10):
            ang = k * (math.pi * 2 / 10) + t * 0.6
            r_mul = 0.82 - t * 0.35 if i >= 4 else 0.85
            wx = cx + math.cos(ang) * 76 * r_mul
            wy = cy + math.sin(ang) * 38 * r_mul - math.sin(t * math.pi) * 20
            d.ellipse((wx - 4, wy - 7, wx + 4, wy + 5), fill=(192, 92, 255, alpha))
            d.ellipse((wx - 2, wy - 4, wx + 2, wy + 2), fill=(248, 224, 255, alpha))
        strip.paste(f, (i * w, 0))
    return strip


def build_eclipse_pillar_fx() -> Image.Image:
    w, h, n = 96, 144, 8
    strip = Image.new("RGBA", (w * n, h), (0, 0, 0, 0))
    for i in range(n):
        f = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(f)
        t = i / (n - 1)
        alpha = int(250 * (1.0 - max(0.0, (t - 0.65) / 0.35)))
        cx, gy = w // 2, 124
        bw = int(22 * (1.0 - t * 0.45))
        bh = int(112 * min(1.0, (i + 1) / 2.5))
        d.ellipse((cx - 24, gy - 11, cx + 24, gy + 11), fill=(96, 30, 168, alpha // 2), outline=(202, 118, 255, alpha), width=2)
        d.rectangle((cx - bw, gy - bh, cx + bw, gy), fill=(116, 38, 198, int(alpha * 0.85)))
        d.rectangle((cx - max(2, bw // 2), gy - bh, cx + max(2, bw // 2), gy), fill=(214, 142, 255, alpha))
        d.rectangle((cx - max(1, bw // 4), gy - bh + 4, cx + max(1, bw // 4), gy - 2), fill=(250, 232, 255, alpha))
        strip.paste(f, (i * w, 0))
    return strip


def build_phase_aura_fx() -> Image.Image:
    w, h, n = 224, 128, 8
    strip = Image.new("RGBA", (w * n, h), (0, 0, 0, 0))
    for i in range(n):
        f = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(f)
        t = i / (n - 1)
        alpha = int(240 * (1.0 - t * 0.85))
        cx, cy = w // 2, int(h * 0.64)
        rx = int(24 + t * 84)
        ry = int(12 + t * 42)
        d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), outline=(176, 36, 98, alpha), width=5)
        d.ellipse((cx - rx + 5, cy - ry + 3, cx + rx - 5, cy + ry - 3), outline=(156, 68, 255, alpha), width=3)
        strip.paste(f, (i * w, 0))
    return strip


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    sheets = {
        "idle": (pose_idle, 8),
        "walk": (pose_walk, 8),
        "hurt": (pose_hurt, 5),
        "attack": (pose_attack_slash, 10),
        "attack-hook": (pose_attack_hook, 12),
        "cast": (pose_cast, 12),
        "phase-transition": (pose_phase_transition, 12),
        "death": (pose_death, 15),
    }

    for action, (fn, count) in sheets.items():
        img = build_4dir_sheet(fn, count)
        img.save(OUT / f"abyssal-reaper-{action}-4dir.png")

    fx_builders = {
        "slash": (build_slash_fx, 128, 128, 6, 70, (64, 88)),
        "cleave": (build_cleave_fx, 192, 144, 8, 65, (96, 92)),
        "shockwave": (build_shockwave_fx, 256, 144, 8, 70, (128, 90)),
        "phantom": (build_phantom_fx, 160, 96, 6, 65, (80, 56)),
        "chains": (build_chains_fx, 96, 96, 6, 80, (48, 74)),
        "soul-ring": (build_soul_ring_fx, 192, 128, 8, 75, (96, 80)),
        "eclipse-pillar": (build_eclipse_pillar_fx, 96, 144, 8, 75, (48, 124)),
        "phase-aura": (build_phase_aura_fx, 224, 128, 8, 80, (112, 82)),
    }

    effects_meta = {}
    for name, (fn, fw, fh, count, fms, anchor) in fx_builders.items():
        fname = f"abyssal-reaper-{name}.png"
        fn().save(OUT / fname)
        effects_meta[name] = {
            "file": fname,
            "frameSize": {"width": fw, "height": fh},
            "frames": count,
            "durationMs": [fms] * count,
            "groundAnchor": {"x": anchor[0], "y": anchor[1]},
        }

    manifest = {
        "id": "abyssal-reaper",
        "name": "Vharok, the Abyssal Reaper",
        "footprintTiles": 2,
        "frameSize": {"width": CELL, "height": CELL},
        "groundAnchor": {"x": GROUND[0], "y": GROUND[1]},
        "rowOrder": list(DIRECTIONS),
        "sheetPattern": "abyssal-reaper-{action}-4dir.png",
        "clips": {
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
                "framesPerDirection": 10,
                "durationMs": [83, 83, 83, 83, 88, 83, 83, 83, 83, 78],
                "playback": "once",
                "impactIndex": 5,
            },
            "attack-hook": {
                "framesPerDirection": 12,
                "durationMs": [83, 83, 83, 83, 83, 83, 82, 84, 84, 84, 84, 84],
                "playback": "once",
                "impactIndex": 7,
            },
            "cast": {
                "framesPerDirection": 12,
                "durationMs": [90, 90, 90, 90, 90, 90, 90, 100, 100, 100, 90, 90],
                "playback": "once",
                "impactIndex": 7,
            },
            "phase-transition": {
                "framesPerDirection": 12,
                "durationMs": [167] * 12,
                "playback": "once",
            },
            "death": {
                "framesPerDirection": 15,
                "durationMs": [165] * 14 + [0],
                "playback": "hold-last",
            },
        },
        "effects": effects_meta,
    }

    (OUT / "abyssal-reaper-animation.json").write_text(
        json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
    )
    build_preview_gif(OUT, manifest)
    print(f"Generated Vharok kit + preview GIF in {OUT}")


def build_preview_gif(kit_dir: Path, manifest: dict) -> Path:
    """Render a 2x-scaled animated showcase GIF of Vharok's clips and signature VFX."""
    w, h = 420, 340
    frames: list[Image.Image] = []
    durations: list[int] = []

    def crop_row(sheet_name: str, row: int, count: int, fw: int = CELL, fh: int = CELL) -> list[Image.Image]:
        sheet = Image.open(kit_dir / sheet_name).convert("RGBA")
        return [sheet.crop((i * fw, row * fh, (i + 1) * fw, (row + 1) * fh)) for i in range(count)]

    def make_bg(label: str, sub: str) -> Image.Image:
        bg = Image.new("RGBA", (w, h), (18, 13, 24, 255))
        d = ImageDraw.Draw(bg)
        # Subtle isometric floor tiles
        cx, cy = w // 2, 245
        for gx in range(-2, 3):
            for gy in range(-2, 3):
                px = cx + (gx - gy) * 36
                py = cy + (gx + gy) * 18
                d.polygon([(px, py - 18), (px + 36, py), (px, py + 18), (px - 36, py)],
                          fill=(28, 22, 36, 255), outline=(48, 38, 62, 255))
        # Header bar
        d.rectangle((0, 0, w, 46), fill=(12, 9, 18, 255))
        d.line([(0, 46), (w, 46)], fill=(122, 58, 196, 255), width=2)
        d.text((14, 8), "VHAROK — THE ABYSSAL REAPER", fill=(238, 224, 255, 255))
        d.text((14, 26), f"{label}  ·  {sub}", fill=(186, 138, 240, 255))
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
                fi2 = fi.resize((fi.width, fi.height), Image.NEAREST)
                canvas.alpha_composite(fi2, (w // 2 - fx_anchor[0], 256 - fx_anchor[1]))
            # 2x crisp nearest-neighbor boss sprite
            sp = im.resize((CELL * 2, CELL * 2), Image.NEAREST)
            canvas.alpha_composite(sp, (w // 2 - GROUND[0] * 2, 268 - GROUND[1] * 2))
            frames.append(canvas.convert("P", palette=Image.ADAPTIVE))
            dur = durs[i] if durs[i] > 0 else 700
            durations.append(dur)

    add_clip("idle", "IDLE", "SE · 8 frames", row=0)
    add_clip("walk", "WALK", "SE · 8 frames", row=0)
    add_clip("attack", "BASIC A · REAPER SLASH", "1.0x ATK · 10 frames", row=0, fx_name="slash", fx_start=5)
    add_clip("attack-hook", "BASIC B · HOOK CLEAVE", "1.0x ATK · 12 frames", row=0, fx_name="cleave", fx_start=7)
    add_clip("cast", "S2 · EARTHBREAKER / ULTIMATE", "Shockwave · 12 frames", row=0, fx_name="shockwave", fx_start=7)
    add_clip("phase-transition", "PHASE 2 · ABYSS UNBOUND", "50% HP · +15% ATK/MATK", row=0, fx_name="phase-aura", fx_start=5)
    add_clip("death", "DEATH · FALL OF THE REAPER", "15 frames · hold corpse", row=0)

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


if __name__ == "__main__":
    main()
