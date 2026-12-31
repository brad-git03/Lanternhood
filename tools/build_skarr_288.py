"""Pack Skarr's 8-frame Minorous-matched 2x4 halves into jitter-free, foot-locked 288x288 4-dir sheets + GIF."""
import shutil
from collections import deque
from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
BRAIN = Path(r'C:\Users\kazen\.gemini\antigravity\brain\363be0e1-a4cb-49c1-a3f2-2c5fafb737c6')
SRC_DIR = ROOT / 'assets' / 'monsters' / 'skarr' / 'source' / 'minorous-ref-8f'
OUT_DIR = ROOT / 'assets' / 'monsters' / 'skarr' / 'source' / 'v3-288-8f'

# Each clip lists one or more (file_path, cols) source sheets + exact per-frame durationMs.
CLIPS = {
    'idle': (
        [
            (BRAIN / 'skarr_idle_a_pixelart_v2_1798252250809.jpg', 4),
            (BRAIN / 'skarr_idle_b_sheet_pixelart_v2_1798252246657.jpg', 4),
        ],
        [150, 150, 150, 150, 150, 150, 150, 150],
    ),
    'walk': (
        [
            (BRAIN / '.user_uploaded' / 'media_1798254903503_9b1b8fff.jpg', 4),
            (BRAIN / '.user_uploaded' / 'media_1798254903504_2d363c73.jpg', 4),
        ],
        [105, 95, 105, 105, 105, 95, 105, 105],
    ),
    'attack': (
        [
            (BRAIN / 'skarr_attack_a_1798252253370.jpg', 4),
            (BRAIN / 'skarr_attack_b_2x4_1798252254956.jpg', 4),
        ],
        # Total duration = 900 ms (matches original 825 ms cadence), impactIndex = 4
        [100, 100, 115, 85, 75, 145, 140, 110],
    ),
    'cast': (
        [
            (BRAIN / 'skarr_cast_part_a_v2_1798252298151.jpg', 4),
            (BRAIN / 'skarr_cast_part_b_2x4_1798252270214.jpg', 4),
        ],
        # releaseIndex = 4
        [95, 110, 125, 75, 75, 140, 130, 110],
    ),
    'death': (
        [
            (BRAIN / 'skarr_death_sheet_v2_1798220569734.jpg', 7),
        ],
        [95, 105, 115, 125, 130, 135, 0],
    ),
}

CELL = 288
ANCHOR_X, ANCHOR_Y = 144, 270
OUTLINE_RGB = (20, 13, 16)  # #140d10 crisp native 1px outer outline


def remove_bg_clean(im: Image.Image, tol=30) -> Image.Image:
    """Flood-fill + enclosed warm-beige pocket removal, preserving all cool ice/slate highlights."""
    rgba = im.convert('RGBA')
    w, h = rgba.size
    px = rgba.load()

    corners = [px[2, 2][:3], px[w - 3, 2][:3], px[2, h - 3][:3], px[w - 3, h - 3][:3]]
    bg_r = sum(c[0] for c in corners) // 4
    bg_g = sum(c[1] for c in corners) // 4
    bg_b = sum(c[2] for c in corners) // 4

    def is_bg(r, g, b):
        return (abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b)) <= tol * 3

    visited = bytearray(w * h)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg(*px[x, y][:3]):
                visited[y * w + x] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y * w + x] and is_bg(*px[x, y][:3]):
                visited[y * w + x] = 1
                q.append((x, y))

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

    # Clear enclosed warm-beige background pockets (between arms, shaft, legs)
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if (abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b)) <= 66 and r > 185 and g > 175 and b > 160 and r >= b + 4:
                px[x, y] = (0, 0, 0, 0)

    # Strip 1px warm beige JPEG anti-alias halo bordering transparent pixels
    fringe = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if (px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or
                    px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0):
                if (abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b)) < 155 and (r + g + b) > 360 and r >= b + 2:
                    fringe.append((x, y))
    for x, y in fringe:
        px[x, y] = (0, 0, 0, 0)

    return rgba


def find_row_split(im: Image.Image) -> int:
    w, h = im.size
    apx = im.getchannel('A').load()
    y0, y1 = int(h * 0.38), int(h * 0.62)
    best_y, best_cnt = h // 2, 10**9
    for y in range(y0, y1):
        cnt = sum(1 for x in range(w) if apx[x, y] > 0)
        if cnt < best_cnt:
            best_cnt = cnt
            best_y = y
            if cnt == 0:
                break
    return best_y


def drop_tiny_specks(im: Image.Image, min_pixels: int = 24) -> Image.Image:
    w, h = im.size
    px = im.load()
    visited = bytearray(w * h)
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if visited[idx] or px[x, y][3] == 0:
                continue
            comp = []
            q = deque([(x, y)])
            visited[idx] = 1
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        ni = ny * w + nx
                        if not visited[ni] and px[nx, ny][3] > 0:
                            visited[ni] = 1
                            q.append((nx, ny))
            if len(comp) < min_pixels:
                for cx, cy in comp:
                    px[cx, cy] = (0, 0, 0, 0)
    return im


def split_row_sprites(row_im: Image.Image, expected_cols: int):
    w, h = row_im.size
    apx = row_im.getchannel('A').load()
    col_has = [any(apx[x, y] > 0 for y in range(h)) for x in range(w)]
    spans = []
    in_span = False
    start = 0
    for x, occ in enumerate(col_has):
        if occ and not in_span:
            start = x
            in_span = True
        elif not occ and in_span:
            if x - start > 14:
                spans.append((start, x))
            in_span = False
    if in_span and w - start > 14:
        spans.append((start, w))

    if len(spans) != expected_cols:
        step = w / expected_cols
        spans = [(int(round(i * step)), int(round((i + 1) * step))) for i in range(expected_cols)]

    sprites = []
    for x0, x1 in spans:
        crop = drop_tiny_specks(row_im.crop((x0, 0, x1, h)).copy())
        bbox = crop.getbbox()
        assert bbox is not None, (x0, x1)
        sprites.append(crop.crop(bbox))
    return sprites


def foot_centroid_x(im: Image.Image) -> float:
    """Compute horizontal center of Skarr's planted boots/lower legs (bottom 22% of sprite)
    so swinging the heavy maul to the left or right NEVER shifts his body sideways!"""
    w, h = im.size
    apx = im.getchannel('A').load()
    y_start = int(h * 0.78)
    sx, cnt = 0, 0
    for y in range(y_start, h):
        for x in range(w):
            if apx[x, y] >= 128:
                sx += x
                cnt += 1
    return (sx / cnt) if cnt > 0 else (w * 0.5)


def build_master_palette(ref_sprite: Image.Image, colors: int = 48) -> Image.Image:
    """Extract a shared 48-color adaptive palette from Skarr's idle frame 0 for zero color flicker."""
    rgb = Image.new('RGB', ref_sprite.size, OUTLINE_RGB)
    rgb.paste(ref_sprite, mask=ref_sprite.getchannel('A'))
    return rgb.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


def synthesize_opposite_leg_step(sprite: Image.Image, waist_ratio: float = 0.73, mask_hammer_left: bool = False) -> Image.Image:
    """Create the exact opposite-leg walk half by mirroring ONLY the symmetric lower legs
    around the hip/foot centerline, keeping the upper body and great-maul completely untouched."""
    w, h = sprite.size
    cut_y = int(round(h * waist_ratio))
    # Use bottom 22% (pure legs/boots, zero hammer interference) for exact hip centerline
    cx = int(round(foot_centroid_x(sprite)))

    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    # Upper body + full maul above cut_y stays 100% intact
    out.paste(sprite.crop((0, 0, w, cut_y)), (0, 0))

    # Extract ONLY the leg region below cut_y (exclude any low-hanging hammer ice tip on far left in SE)
    lower = sprite.crop((0, cut_y, w, h)).copy()
    if mask_hammer_left:
        # Preserve any original hammer tip pixels below cut_y on the far left (x < cx - 0.26*w)
        # while excluding them from the mirrored legs
        lpx = lower.load()
        ham_limit = max(0, int(cx - w * 0.25))
        for y in range(lower.height):
            for x in range(ham_limit):
                r, g, b, a = lpx[x, y]
                if a > 0:
                    out.putpixel((x, cut_y + y), (r, g, b, a))
                    lpx[x, y] = (0, 0, 0, 0)

    lower_mir = lower.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    shift_x = cx - (w - 1 - cx)
    out.alpha_composite(lower_mir, (shift_x, cut_y))
    # Cleanly blend upper waist/tasset overlap on top
    seam = sprite.crop((0, max(0, cut_y - 4), w, min(h, cut_y + 2)))
    out.alpha_composite(seam, (0, max(0, cut_y - 4)))
    return out


def place_jitter_free(
    sprite: Image.Image,
    scale: float,
    master_pal: Image.Image,
    is_fallen: bool = False,
    y_bob: int = 0,
) -> Image.Image:
    """Scale directly to native 288x288 (no 2x outline jump), lock shared palette, apply crisp 1px outline,
    and anchor horizontally by Skarr's planted foot centroid!"""
    tw = max(1, int(round(sprite.width * scale)))
    th = max(1, int(round(sprite.height * scale)))
    max_w, max_h = 276, 264
    if tw > max_w or th > max_h:
        f = min(max_w / tw, max_h / th)
        tw = max(1, int(round(tw * f)))
        th = max(1, int(round(th * f)))

    resized = sprite.resize((tw, th), Image.Resampling.LANCZOS)
    # Clean binary alpha directly at native 288x288
    alpha = resized.getchannel('A').point(lambda x: 255 if x >= 128 else 0)

    # Quantize RGB to shared master palette with ZERO dithering so shading never shimmers
    rgb = Image.new('RGB', resized.size, OUTLINE_RGB)
    rgb.paste(resized, mask=alpha)
    quant_rgb = rgb.quantize(palette=master_pal, dither=Image.Dither.NONE).convert('RGBA')
    quant_rgb.putalpha(alpha)

    # Native 1px crisp #140d10 outer outline (no 2x double-jump!)
    pad = Image.new('RGBA', (tw + 2, th + 2), (0, 0, 0, 0))
    pad.paste(quant_rgb, (1, 1))
    pa = pad.getchannel('A')
    outline = pa.filter(ImageFilter.MaxFilter(3))
    outlined = Image.new('RGBA', pad.size, OUTLINE_RGB + (255,))
    outlined.putalpha(outline)
    outlined.alpha_composite(pad)

    canvas = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
    if is_fallen:
        px = ANCHOR_X - outlined.width // 2
        py = ANCHOR_Y - int(round(outlined.height * 0.72))
    else:
        fx = foot_centroid_x(outlined)
        px = int(round(ANCHOR_X - fx))
        py = ANCHOR_Y - outlined.height + y_bob
    px = max(2, min(CELL - outlined.width - 2, px))
    py = max(2, min(CELL - outlined.height - 2, py))
    canvas.alpha_composite(outlined, (px, py))
    return canvas


def save_gif(path, frames, times):
    cycles = 2 if sum(times) % 10 else 1
    elapsed = 0
    delays = []
    for ms in times * cycles:
        delays.append(10 * ((elapsed + ms + 5) // 10 - (elapsed + 5) // 10))
        elapsed += ms
    frames[0].save(
        path,
        save_all=True,
        append_images=(frames * cycles)[1:],
        duration=delays,
        loop=0,
        optimize=False,
    )


def main():
    SRC_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    extracted = {}
    for action, (parts, times) in CLIPS.items():
        se_all, ne_all = [], []
        for idx, (src_path, cols) in enumerate(parts):
            shutil.copy2(src_path, SRC_DIR / f'skarr-{action}-part{idx}.jpg')
            im = remove_bg_clean(Image.open(src_path))
            w, h = im.size
            split_y = find_row_split(im)
            se_sp = split_row_sprites(im.crop((0, 0, w, split_y)), cols)
            ne_sp = split_row_sprites(im.crop((0, split_y, w, h)), cols)
            se_all.extend(se_sp)
            ne_all.extend(ne_sp)
        extracted[action] = (se_all, ne_all, times)
        print(f'{action}: {len(se_all)} SE + {len(ne_all)} NE (SE heights={[s.height for s in se_all]})')

    # Master shared palette from idle SE frame 0
    master_pal = build_master_palette(extracted['idle'][0][0], colors=48)

    # Consistent standing height = 196 px in 288x288 (leaves ~74 px headroom for overhead hammer)
    target_h = 196.0
    gif_frames, gif_times = [], []

    for action, (se_sprites, ne_sprites, times) in extracted.items():
        # Calibrate each 4-frame part's standing scale cleanly so Part A and Part B match identically!
        n = len(se_sprites)
        # Use standing reference height per half (Part A uses frame 0; Part B uses its standing frame 3 for attack/cast or 0 for idle/walk)
        if action in ('attack', 'cast'):
            scale_a = target_h / se_sprites[0].height
            scale_b = target_h / se_sprites[7].height
            scales = [scale_a] * 4 + [scale_b] * 4
        elif action in ('idle', 'walk'):
            scale_a = target_h / (sum(s.height for s in se_sprites[:4]) / 4.0)
            scale_b = target_h / (sum(s.height for s in se_sprites[4:]) / 4.0)
            scales = [scale_a] * 4 + [scale_b] * 4
        else:
            scale_d = target_h / se_sprites[0].height
            scales = [scale_d] * n

        walk_bobs = [0, -3, -5, -2, 0, -3, -5, -2]
        sheet = Image.new('RGBA', (CELL * n, CELL * 4), (0, 0, 0, 0))
        for i in range(n):
            is_fallen = (action == 'death' and i >= 4)
            yb = walk_bobs[i] if action == 'walk' else 0
            tile_se = place_jitter_free(se_sprites[i], scales[i], master_pal, is_fallen=is_fallen, y_bob=yb)
            tile_sw = tile_se.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            tile_ne = place_jitter_free(ne_sprites[i], scales[i], master_pal, is_fallen=is_fallen, y_bob=yb)
            tile_nw = tile_ne.transpose(Image.Transpose.FLIP_LEFT_RIGHT)

            for row, tile in enumerate((tile_se, tile_sw, tile_nw, tile_ne)):
                bbox = tile.getbbox()
                assert bbox is not None, (action, row, i)
                margin = min(bbox[0], bbox[1], CELL - bbox[2], CELL - bbox[3])
                assert margin >= 1, f'CLIP {action} row {row} f{i}: {bbox}'
                sheet.paste(tile, (i * CELL, row * CELL))

        out_path = OUT_DIR / f'skarr-{action}-4dir.png'
        sheet.save(out_path)
        print(f'Saved {out_path.name}: {sheet.size}')

        for i, ms in enumerate(times):
            grid = Image.new('RGB', (CELL * 2, CELL * 2), '#292737')
            for row in range(4):
                tile = sheet.crop((CELL * i, CELL * row, CELL * (i + 1), CELL * (row + 1)))
                grid.paste(tile, (CELL * (row % 2), CELL * (row // 2)), tile)
            gif_frames.append(grid)
            gif_times.append(ms or 900)

    gif_path = OUT_DIR / 'skarr-full-kit-preview.gif'
    save_gif(gif_path, gif_frames, gif_times)
    print(f'Saved jitter-free 8-frame GIF: {gif_path} ({gif_path.stat().st_size} bytes)')


if __name__ == '__main__':
    main()
