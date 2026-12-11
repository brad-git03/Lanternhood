"""Generate 24x24 pixel-art UI skill icons for the Merchant in assets/ui/skills/merchant/."""

from __future__ import annotations

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets" / "ui" / "skills" / "merchant"
GREED_SRC = ROOT / "assets" / "characters" / "merchant" / "modular" / "skills" / "greed-is-good-icon.png"

OUTER_FRAME = (141, 103, 70)
INNER_FRAME = (12, 16, 24)
BG = (12, 16, 23)


def render_icon(grid: list[str], palette: dict[str, tuple[int, int, int]]) -> Image.Image:
    assert len(grid) == 20, f"Expected 20 rows, got {len(grid)}"
    img = Image.new("RGB", (24, 24), BG)
    px = img.load()

    for x in range(24):
        px[x, 0] = OUTER_FRAME
        px[x, 23] = OUTER_FRAME
    for y in range(24):
        px[0, y] = OUTER_FRAME
        px[23, y] = OUTER_FRAME
    for x in range(1, 23):
        px[x, 1] = INNER_FRAME
        px[x, 22] = INNER_FRAME
    for y in range(1, 23):
        px[1, y] = INNER_FRAME
        px[22, y] = INNER_FRAME

    for ry, row in enumerate(grid):
        assert len(row) == 20, f"Row {ry} length {len(row)} != 20"
        for rx, ch in enumerate(row):
            if ch != ".":
                px[rx + 2, ry + 2] = palette[ch]

    return img


# 1. Two-Handed Axe Swing: Greataxe blade with slate-white cleave arc
AXE_SWING_PAL = {
    "k": (42, 46, 58),     # dark steel outline
    "s": (118, 134, 158),  # steel head
    "l": (208, 222, 238),  # bright edge
    "w": (112, 70, 44),    # wooden haft
    "g": (204, 158, 82),   # brass collar
    "a": (154, 174, 204),  # slate-blue arc
    "f": (236, 242, 250),  # white arc highlight
}
AXE_SWING_GRID = [
    "....................",
    "..........kkk.......",
    ".........kllsk..aa..",
    "........kllssk...af.",
    "........kllssk....af",
    ".......kklssgk....af",
    ".......kwggk.....af.",
    "......kwwk......af..",
    ".....kwwk......af...",
    "....kwwk......af....",
    "...kwwk......af.....",
    "..kwwk......af......",
    "..kwk......af.......",
    "..kk.....aaf........",
    ".......aaff.........",
    ".....aaaff..........",
    "...aaaff............",
    "....................",
    "....................",
    "....................",
]

# 2. Appraise Weakness: Golden diamond crack reticle
APPRAISE_PAL = {
    "o": (162, 102, 40),   # dark amber
    "g": (244, 194, 86),   # gold diamond
    "y": (255, 240, 168),  # bright crack / glint
    "w": (255, 252, 228),  # center sparkle
}
APPRAISE_GRID = [
    "....................",
    ".........yy.........",
    ".........gg.........",
    "........oyyo........",
    ".......og..go.......",
    "......og.y..go......",
    ".....og..yy..go.....",
    "....og....y...go....",
    "...og....yy....go...",
    ".yygg...wyw....ggyy.",
    ".yygg....y.....ggyy.",
    "...og...yy.....go...",
    "....og..y.....go....",
    ".....og.yy...go.....",
    "......og.y..go......",
    ".......og..go.......",
    "........oyyo........",
    ".........gg.........",
    ".........yy.........",
    "....................",
]

# 3. Coin Burst: Gold coin slamming down with burst shockwave & flying coins
COIN_BURST_PAL = {
    "o": (146, 86, 32),    # dark bronze/gold
    "g": (242, 188, 76),   # gold coin
    "y": (255, 238, 158),  # bright gold
    "w": (255, 250, 218),  # burst flash
}
COIN_BURST_GRID = [
    "....................",
    "..oo............oo..",
    ".oygo..........oygo.",
    "..oo......w.....oo..",
    ".........wyw........",
    ".......ooggGoo......".replace("G", "g"),
    "......oyyyyyygo.....",
    ".....oyggyygggyo....",
    ".....oygyyygggyo....",
    ".....oyggyygggyo....",
    "......ogggggggo.....",
    ".......ooooooo......",
    "..w.......w......w..",
    ".wyw.....wyw....wyw.",
    "..w...ooggGoo....w..".replace("G", "g"),
    "...ooyyyyyyyyyyoo...",
    "..oggggggggggggggo..",
    "...oooooooooooooo...",
    "....................",
    "....................",
]


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    icons = {
        "axe-swing.png": (AXE_SWING_GRID, AXE_SWING_PAL),
        "appraise-weakness.png": (APPRAISE_GRID, APPRAISE_PAL),
        "coin-burst.png": (COIN_BURST_GRID, COIN_BURST_PAL),
    }
    for name, (grid, pal) in icons.items():
        render_icon(grid, pal).save(OUT_DIR / name)
    if GREED_SRC.exists():
        Image.open(GREED_SRC).save(OUT_DIR / "greed-is-good.png")
    print(f"Generated 4 merchant skill icons in {OUT_DIR}")


if __name__ == "__main__":
    main()
