"""Build crisp transparent pixel-art UI scroll & ribbon assets from the reference sheets."""
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "ui" / "scroll"

SCROLL_SRC = Path(
    r"C:/Users/kazen/.gemini/antigravity/brain/afd1389c-f29b-4c04-b7c3-d31cbd41ddbf/.user_uploaded/media_1795932840221_2f080982.jpg"
)
RIBBON_SRC = Path(
    r"C:/Users/kazen/.gemini/antigravity/brain/afd1389c-f29b-4c04-b7c3-d31cbd41ddbf/.user_uploaded/media_1795933047714_feb0c84f.jpg"
)


def flood_remove_bg(rgba: np.ndarray, is_bg) -> np.ndarray:
    """Flood-fill background pixels from all 4 borders to alpha=0."""
    h, w, _ = rgba.shape
    vis = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    def try_push(y: int, x: int) -> None:
        if 0 <= y < h and 0 <= x < w and not vis[y, x] and is_bg(rgba[y, x]):
            vis[y, x] = True
            q.append((y, x))

    for x in range(w):
        try_push(0, x)
        try_push(h - 1, x)
    for y in range(h):
        try_push(y, 0)
        try_push(y, w - 1)

    while q:
        cy, cx = q.popleft()
        rgba[cy, cx, 3] = 0
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            try_push(cy + dy, cx + dx)

    return rgba


def trim_alpha(img: Image.Image) -> Image.Image:
    bbox = img.getbbox()
    return img.crop(bbox) if bbox else img


def save_nearest(img: Image.Image, path: Path, scale: float = 1.0) -> None:
    if scale != 1.0:
        w = max(1, round(img.width * scale))
        h = max(1, round(img.height * scale))
        img = img.resize((w, h), Image.Resampling.NEAREST)
    img.save(path)


def build_scroll() -> None:
    im = Image.open(SCROLL_SRC).convert("RGBA")
    arr = np.array(im)
    # Remove outer black JPEG background while preserving dark pixel outlines.
    arr = flood_remove_bg(arr, lambda px: int(max(px[0], px[1], px[2])) < 44)
    clean = Image.fromarray(arr, "RGBA")

    # Top roller: y=27..136, Bottom roller: y=916..1005, Body: y=142..910
    top_roller = trim_alpha(clean.crop((0, 27, clean.width, 136)))
    bot_roller = trim_alpha(clean.crop((0, 916, clean.width, 1008)))
    body = trim_alpha(clean.crop((40, 142, clean.width - 40, 910)))

    # Downscale by 0.25x nearest so native pixel grid is ~190px wide and crisp at 2x/3x.
    s = 0.25
    save_nearest(body, OUT / "parchment-body.png", s)

    # Split rollers into left cap (finial + ring), stretchable wood rod middle, right cap.
    for name, roller in (("top", top_roller), ("bot", bot_roller)):
        rw, rh = roller.size
        cap_w = 112  # includes gold finial + collar + start of wood
        left_cap = roller.crop((0, 0, cap_w, rh))
        mid_rod = roller.crop((cap_w + 40, 0, rw - cap_w - 40, rh))
        right_cap = roller.crop((rw - cap_w, 0, rw, rh))
        save_nearest(left_cap, OUT / f"roller-{name}-left.png", s)
        save_nearest(mid_rod, OUT / f"roller-{name}-mid.png", s)
        save_nearest(right_cap, OUT / f"roller-{name}-right.png", s)


def build_ribbons() -> None:
    im = Image.open(RIBBON_SRC).convert("RGBA")
    crops = {
        "title-ribbon.png": (776, 12, 1015, 89),
        "title-ribbon-flat.png": (782, 100, 1011, 155),
        "button-frame.png": (786, 386, 881, 445),
    }
    for filename, box in crops.items():
        sub = im.crop(box)
        arr = np.array(sub)
        arr = flood_remove_bg(arr, lambda px: int(min(px[0], px[1], px[2])) > 212)
        out = trim_alpha(Image.fromarray(arr, "RGBA"))
        out.save(OUT / filename)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    build_scroll()
    build_ribbons()
    print(f"Wrote scroll UI assets to {OUT}")


if __name__ == "__main__":
    main()
