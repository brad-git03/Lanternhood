"""Generate 24x24 pixel-art UI skill icons for the Reaper in assets/ui/skills/reaper/."""

from __future__ import annotations

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets" / "ui" / "skills" / "reaper"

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


ICONS: dict[str, tuple[list[str], dict[str, tuple[int, int, int]]]] = {
    "scythe-sweep": (
        [
            "....................",
            ".......kkkkk........",
            ".....kkllllssk......",
            "....kllsssssssk.....",
            "...kls...kkkkksk....",
            "...kk......k..ksk...",
            "..........k..r..k...",
            ".........k..rp......",
            "........k..rpw......",
            ".......k..rpw.......",
            "......k..rpw........",
            ".....k..rpw.........",
            "....k..rpw..........",
            "...k..rpw...........",
            "..k..rpw............",
            "..k.rpw.............",
            "...rrw..............",
            "....................",
            "....................",
            "....................",
        ],
        {"k": (34, 30, 44), "s": (118, 126, 152), "l": (212, 222, 240), "r": (158, 42, 74), "p": (218, 86, 128), "w": (246, 214, 234)},
    ),
    "blood-harvest": (
        [
            "....................",
            ".......kkkk.........",
            ".....kklllssk.......",
            "....kllssssssk......",
            "...kls....kksk......",
            "............ksk.....",
            "...rr.......ksk.....",
            "..rppr...rr..k......",
            ".rppppr.rppr........",
            ".rppwwprpppr..rr....",
            "..rppprrppr..rppr...",
            "...rrr..rr..rpwwpr..",
            "....r.......rppppr..",
            "....rr.......rppr...",
            "...rppr.......rr....",
            "..rppwpr............",
            "...rppr.............",
            "....rr..............",
            "....................",
            "....................",
        ],
        {"k": (34, 30, 44), "s": (118, 126, 152), "l": (212, 222, 240), "r": (146, 28, 52), "p": (214, 64, 96), "w": (252, 198, 214)},
    ),
    "executioners-mark": (
        [
            "....................",
            ".........vv.........",
            "........vwwv........",
            ".......vpwwpv.......",
            "..vv...vppppv...vv..",
            ".vppv..vpkkpv..vppv.",
            "..vpv.vppkkppv.vpv..",
            "...vpvppkkkkppvpv...",
            "....vppkrrrrkppv....",
            "....vppkrwwrkppv....",
            "....vppkrrrrkppv....",
            "...vpvppkkkkppvpv...",
            "..vpv.vppkkppv.vpv..",
            ".vppv..vpkkpv..vppv.",
            "..vv...vppppv...vv..",
            ".......vpwwpv.......",
            "........vwwv........",
            ".........vv.........",
            "....................",
            "....................",
        ],
        {"v": (92, 34, 126), "p": (168, 74, 214), "w": (244, 218, 255), "k": (24, 14, 34), "r": (208, 48, 82)},
    ),
    "grim-momentum": (
        [
            "....................",
            ".........w..........",
            "........wpw.........",
            ".......vpppv........",
            "......vpwwwpv.......",
            ".....vppwkwppv......",
            "....vppwk.kwppv.....",
            "...vppwk...kwppv....",
            "..vppwk..w..kwppv...",
            "..vppw..wpw..wppv...",
            "..vppwk..w..kwppv...",
            "...vppwk...kwppv....",
            "....vppwk.kwppv.....",
            ".....vppwkwppv......",
            "......vpwwwpv.......",
            ".......vpppv........",
            "........wpw.........",
            ".........w..........",
            "....................",
            "....................",
        ],
        {"v": (86, 32, 118), "p": (176, 76, 218), "w": (246, 224, 255), "k": (28, 16, 40)},
    ),
}


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for name, (grid, pal) in ICONS.items():
        render_icon(grid, pal).save(OUT_DIR / f"{name}.png")
    print(f"Generated {len(ICONS)} reaper skill icons in {OUT_DIR}")


if __name__ == "__main__":
    main()
