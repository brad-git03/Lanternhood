"""Generate a multi-resolution Windows .ico icon for Electron builds from public/icons/icon-512.png."""

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_ICON = ROOT / "public/icons/icon-512.png"
OUT_ICON = ROOT / "build/icon.ico"
ICO_SIZES = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]


def main() -> None:
    if not SRC_ICON.exists():
        raise FileNotFoundError(
            f"Missing source icon {SRC_ICON}. Run `npm run icons` first."
        )
    OUT_ICON.parent.mkdir(parents=True, exist_ok=True)
    img = Image.open(SRC_ICON).convert("RGBA")
    img.save(OUT_ICON, format="ICO", sizes=ICO_SIZES)
    print(f"Generated Windows icon at {OUT_ICON}")


if __name__ == "__main__":
    main()
