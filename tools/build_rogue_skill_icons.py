"""Generate 24x24 pixel-art UI skill icons for the Rogue in assets/ui/skills/rogue/."""

from __future__ import annotations

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets" / "ui" / "skills" / "rogue"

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


# 1. Dagger Slash: Steel dagger + rose-crimson slash arc
DAGGER_SLASH_PAL = {
    "k": (46, 52, 66),     # dark steel outline
    "s": (122, 138, 162),  # steel midtone
    "l": (208, 222, 238),  # bright blade edge
    "h": (118, 72, 48),    # leather/brass hilt
    "g": (196, 154, 86),   # gold crossguard
    "r": (172, 66, 92),    # deep rose trail
    "p": (220, 110, 133),  # rose slash
    "w": (237, 223, 236),  # bright frost highlight
}
DAGGER_SLASH_GRID = [
    "....................",
    "...............ll...",
    "..............kllk..",
    ".............kslsk..",
    "............kslsk...",
    "...........kslsk....",
    "..........kslsk...r.",
    ".........kslsk...rp.",
    "....g...kslsk...rpw.",
    ".....g.kslsk...rpw..",
    ".....gkgslk...rpw...",
    "....khhggk...rpw....",
    "...khhkg....rpw.....",
    "...kk..g...rpw......",
    "..........rpw.......",
    "........rrpw........",
    "......rrppw.........",
    "...rrrppww..........",
    "....................",
    "....................",
]

# 2. Backstab: Hooded crimson thrust piercing from behind
BACKSTAB_PAL = {
    "k": (44, 48, 62),     # dark outline
    "s": (126, 142, 168),  # steel blade
    "l": (214, 228, 242),  # bright steel
    "h": (128, 74, 52),    # grip
    "g": (196, 154, 86),   # gold crossguard
    "r": (154, 44, 74),    # deep crimson
    "p": (220, 110, 133),  # rose thrust
    "w": (244, 228, 240),  # impact flash
    "b": (122, 46, 58),    # burgundy cloak accent
}
BACKSTAB_GRID = [
    "....................",
    "...........bb.......",
    "..........bbbb......",
    ".........bbbbbb.....",
    ".........bbkkbb.....",
    "..........kkkk......",
    "...............w....",
    "..............wpw...",
    "..k...r.......w.....",
    ".khhkrrppp..kllk....",
    ".kggkrrrrpppwlssk...",
    ".khhkrrppp..kllk....",
    "..k...r.......w.....",
    "..............wpw...",
    "...............w....",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
]

# 3. Twin Strike: Dual crossed daggers with twin crimson sparks
TWIN_STRIKE_PAL = {
    "k": (44, 50, 64),     # dark outline
    "s": (124, 140, 164),  # steel midtone
    "l": (212, 226, 240),  # bright edge
    "h": (118, 72, 48),    # hilt
    "g": (196, 154, 86),   # gold guard
    "p": (220, 110, 133),  # rose flash
    "w": (244, 228, 240),  # white sparkle
}
TWIN_STRIKE_GRID = [
    "....................",
    "..ll............ll..",
    "..kllk........kllk..",
    "...kslk......klsk...",
    "....kslk....klsk....",
    ".....kslk..klsk.....",
    "..w...kslkklsk...w..",
    ".wpw...kslssk...wpw.",
    "..w.....kllk.....w..",
    ".......klsslk.......",
    "......klskkslk......",
    ".....klsk..kslk.....",
    "....gklk....klkg....",
    "....ggk......kgg....",
    "...khhg......ghhk...",
    "..khhk........khhk..",
    "...kk..........kk...",
    "....................",
    "....................",
    "....................",
]

# 4. Evasion: Violet shadow ring with four-point sparkles
EVASION_PAL = {
    "d": (98, 56, 122),    # deep violet
    "v": (187, 127, 194),  # bright violet ring
    "m": (220, 174, 228),  # soft lavender
    "w": (244, 232, 248),  # sparkle white
    "b": (128, 50, 66),    # burgundy silhouette core
}
EVASION_GRID = [
    "....................",
    "....................",
    ".........w..........",
    "........wmw.........",
    ".........w....bb....",
    ".............bbbb...",
    "......ddvvvvddbb....",
    "....dvvvvvvvvvd.....",
    "...dvm.......mvd....",
    "..dvm....w....mvd...",
    "..dv....wmw....vd...",
    "..dvm....w....mvd...",
    "...dvm.......mvd....",
    "....dvvvvvvvvvd.....",
    "..w...ddvvvvdd......",
    ".wmw................",
    "..w..........w......",
    "............wmw.....",
    ".............w......",
    "....................",
]


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    icons = {
        "dagger-slash.png": (DAGGER_SLASH_GRID, DAGGER_SLASH_PAL),
        "backstab.png": (BACKSTAB_GRID, BACKSTAB_PAL),
        "twin-strike.png": (TWIN_STRIKE_GRID, TWIN_STRIKE_PAL),
        "evasion.png": (EVASION_GRID, EVASION_PAL),
    }
    for name, (grid, pal) in icons.items():
        render_icon(grid, pal).save(OUT_DIR / name)
    print(f"Generated {len(icons)} rogue skill icons in {OUT_DIR}")


if __name__ == "__main__":
    main()
