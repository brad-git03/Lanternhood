"""Convert large UI loading-screen and World Map PNGs to WebP alongside the PNG sources."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TARGETS = [
    *sorted((ROOT / "assets" / "ui" / "loading" / "maps").glob("*.png")),
    ROOT / "assets" / "ui" / "world-map" / "world-1.png",
]


def main() -> None:
    total_before = 0
    total_after = 0
    for src in TARGETS:
        if not src.exists():
            continue
        dst = src.with_suffix(".webp")
        with Image.open(src) as img:
            img.save(dst, format="WEBP", quality=86, method=6)
        before = src.stat().st_size
        after = dst.stat().st_size
        total_before += before
        total_after += after
        pct = (1 - after / before) * 100
        print(f"{src.name:28s} {before/1048576:5.2f} MB -> {after/1048576:5.2f} MB ({pct:4.1f}% smaller)")
    print(f"TOTAL: {total_before/1048576:.2f} MB -> {total_after/1048576:.2f} MB ({(1 - total_after/total_before)*100:.1f}% smaller)")


if __name__ == "__main__":
    main()
