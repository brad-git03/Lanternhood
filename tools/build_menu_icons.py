"""Convert black-background menu icon JPEGs into crisp transparent PNGs."""
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ICONS_DIR = ROOT / "assets" / "ui" / "menu-icons"


def flood_remove_black(rgba: np.ndarray, threshold: int = 34) -> np.ndarray:
    h, w, _ = rgba.shape
    vis = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    def try_push(y: int, x: int) -> None:
        if 0 <= y < h and 0 <= x < w and not vis[y, x]:
            px = rgba[y, x]
            if int(max(px[0], px[1], px[2])) < threshold:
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


def main() -> None:
    for src in sorted(ICONS_DIR.glob("*.jpg")):
        im = Image.open(src).convert("RGBA")
        arr = flood_remove_black(np.array(im))
        clean = Image.fromarray(arr, "RGBA")
        bbox = clean.getbbox()
        if bbox:
            clean = clean.crop(bbox)
        # Fit into a crisp 48x48 square canvas preserving aspect ratio
        clean.thumbnail((48, 48), Image.Resampling.NEAREST)
        canvas = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
        ox = (48 - clean.width) // 2
        oy = (48 - clean.height) // 2
        canvas.paste(clean, (ox, oy))
        out = src.with_suffix(".png")
        canvas.save(out)
        print(f"Wrote {out.name} ({canvas.size})")


if __name__ == "__main__":
    main()
