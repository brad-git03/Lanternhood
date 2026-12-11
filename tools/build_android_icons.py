"""Generate Android mipmap launcher icons and dark splash screens from public/icons/."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"
ICON_SRC = ROOT / "public" / "icons" / "icon-512.png"
MASKABLE_SRC = ROOT / "public" / "icons" / "icon-512-maskable.png"
BG_COLOR = (9, 11, 18, 255)  # #090b12

MIPMAP_SIZES = {
    "mdpi": (48, 108),
    "hdpi": (72, 162),
    "xhdpi": (96, 216),
    "xxhdpi": (144, 324),
    "xxxhdpi": (192, 432),
}

SPLASH_SIZES = {
    "drawable": (480, 320),
    "drawable-land-mdpi": (480, 320),
    "drawable-land-hdpi": (800, 480),
    "drawable-land-xhdpi": (1280, 720),
    "drawable-land-xxhdpi": (1600, 960),
    "drawable-land-xxxhdpi": (1920, 1280),
    "drawable-port-mdpi": (320, 480),
    "drawable-port-hdpi": (480, 800),
    "drawable-port-xhdpi": (720, 1280),
    "drawable-port-xxhdpi": (960, 1600),
    "drawable-port-xxxhdpi": (1280, 1920),
}


def make_round_icon(img: Image.Image) -> Image.Image:
    size = img.size[0]
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, size - 1, size - 1), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def main() -> None:
    icon = Image.open(ICON_SRC).convert("RGBA")
    maskable = Image.open(MASKABLE_SRC).convert("RGBA")

    for density, (launcher_px, fg_px) in MIPMAP_SIZES.items():
        out_dir = RES / f"mipmap-{density}"
        out_dir.mkdir(parents=True, exist_ok=True)

        sq = icon.resize((launcher_px, launcher_px), Image.Resampling.LANCZOS)
        sq.save(out_dir / "ic_launcher.png")
        make_round_icon(sq).save(out_dir / "ic_launcher_round.png")

        # Adaptive foreground: 108dp canvas with safe-zone art centered.
        fg = maskable.resize((fg_px, fg_px), Image.Resampling.LANCZOS)
        fg.save(out_dir / "ic_launcher_foreground.png")

    for folder, (w, h) in SPLASH_SIZES.items():
        out_dir = RES / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        canvas = Image.new("RGBA", (w, h), BG_COLOR)
        logo_px = max(96, int(min(w, h) * 0.36))
        logo = icon.resize((logo_px, logo_px), Image.Resampling.LANCZOS)
        canvas.alpha_composite(logo, ((w - logo_px) // 2, (h - logo_px) // 2))
        canvas.convert("RGB").save(out_dir / "splash.png")

    bg_xml = RES / "values" / "ic_launcher_background.xml"
    bg_xml.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n'
        '    <color name="ic_launcher_background">#090b12</color>\n'
        '</resources>\n',
        encoding="utf-8",
    )
    print("Generated Android launcher icons and splash screens.")


if __name__ == "__main__":
    main()
