"""Generate pixel-art PWA icons for The Last Lantern from the Warden sprite."""

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SPRITE_PATH = ROOT / "assets/characters/lantern-warden/four-directions/lantern-warden-idle-4dir.png"
OUT_DIR = ROOT / "public/icons"

BG_COLOR = (9, 11, 18, 255)      # #090b12
BORDER_COLOR = (239, 200, 131, 255)  # #efc883 (--amber)


def extract_front_frame(path: Path) -> Image.Image:
    sheet = Image.open(path).convert("RGBA")
    # 4-dir sheet is 48x192 (four 48x48 frames stacked vertically; row 0 is south/front)
    frame = sheet.crop((0, 0, 48, 48))
    bbox = frame.getbbox()
    if bbox:
        frame = frame.crop(bbox)
    return frame


def make_icon(sprite: Image.Image, size: int, padding_ratio: float, with_border: bool = False) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), BG_COLOR)
    inner = int(round(size * (1.0 - 2.0 * padding_ratio)))
    scale = max(1, min(inner // sprite.width, inner // sprite.height))
    scaled = sprite.resize((sprite.width * scale, sprite.height * scale), Image.Resampling.NEAREST)
    x = (size - scaled.width) // 2
    y = (size - scaled.height) // 2
    canvas.alpha_composite(scaled, (x, y))

    if with_border:
        draw = ImageDraw.Draw(canvas)
        pad = max(2, size // 32)
        stroke = max(2, size // 64)
        draw.rectangle([pad, pad, size - 1 - pad, size - 1 - pad], outline=BORDER_COLOR, width=stroke)

    return canvas


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    sprite = extract_front_frame(SPRITE_PATH)

    make_icon(sprite, 32, 0.08).save(OUT_DIR / "favicon-32.png")
    make_icon(sprite, 180, 0.12, with_border=True).save(OUT_DIR / "apple-touch-icon.png")
    make_icon(sprite, 192, 0.12, with_border=True).save(OUT_DIR / "icon-192.png")
    make_icon(sprite, 512, 0.12, with_border=True).save(OUT_DIR / "icon-512.png")
    # Maskable icon uses 22% padding so the sprite stays inside the circular/squircle safe zone
    make_icon(sprite, 512, 0.22, with_border=False).save(OUT_DIR / "icon-512-maskable.png")

    print(f"Generated PWA icons in {OUT_DIR}")


if __name__ == "__main__":
    main()
