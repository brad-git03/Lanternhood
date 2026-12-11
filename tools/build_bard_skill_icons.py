"""Generate 24x24 pixel-art UI skill icons for the Bard in assets/ui/skills/bard/."""

from __future__ import annotations

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets" / "ui" / "skills" / "bard"

OUTER_FRAME = (141, 103, 70)
INNER_FRAME = (12, 16, 24)
BG = (12, 16, 23)


def render_icon(grid: list[str], palette: dict[str, tuple[int, int, int]]) -> Image.Image:
    assert len(grid) == 20, f"Expected 20 rows, got {len(grid)}"
    img = Image.new("RGB", (24, 24), BG)
    px = img.load()

    # Standard 24x24 skill icon frame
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


# 1. Sound Wave: Golden/amber note core with cyan-teal sonic arcs
SOUND_WAVE_PAL = {
    "c": (45, 138, 148),   # deep teal
    "t": (95, 211, 214),   # bright cyan-teal
    "w": (196, 248, 246),  # pale cyan highlight
    "o": (168, 106, 44),   # dark amber
    "g": (244, 200, 106),  # warm gold
    "y": (255, 242, 184),  # bright cream-gold
}
SOUND_WAVE_GRID = [
    "....................",
    "....................",
    "...........cc.......",
    "............ct......",
    ".............tw.....",
    "......cc......tw....",
    ".......ct......tw...",
    "........tw......tw..",
    "..oo.....tw.....tw..",
    ".oyyg.ggggtw....tw..",
    ".oggoyyyyywt....tw..",
    "..oo......tw....tw..",
    "........tw......tw..",
    ".......ct......tw...",
    "......cc......tw....",
    ".............tw.....",
    "............ct......",
    "...........cc.......",
    "....................",
    "....................",
]

# 2. Battle Song: Bright golden beamed musical note over a cyan/gold sonic ring
BATTLE_SONG_PAL = {
    "o": (146, 88, 36),    # dark gold/amber outline
    "g": (242, 188, 84),   # rich gold
    "y": (255, 240, 172),  # bright gold highlight
    "c": (52, 152, 164),   # deep cyan ring
    "t": (106, 224, 224),  # bright cyan ring
    "w": (220, 252, 250),  # sparkle white-cyan
}
BATTLE_SONG_GRID = [
    "....................",
    ".......ooooooo......",
    "......oyyyyyyyo.....",
    "......ogggggggo.....",
    "..w...ogooooggo.....",
    ".wtw..ogo..oggo.....",
    "..w...ogo..oggo..w..",
    ".....oogo..oggo.wtw.",
    "....oyygo.oogg...w..",
    "....ogggooyyg.......",
    ".....ooo.ogggo......",
    "..........ooo.......",
    "....ccc........ccc..",
    "..ctw..gggggggg..tc.",
    ".ct................t",
    ".ct.......w........t",
    "..ct....ggggg.....tc",
    "....cccc..w...cccc..",
    "....................",
    "....................",
]

# 3. Discord: Jagged violet/magenta dissonant note & cracked sonic waves
DISCORD_PAL = {
    "d": (92, 38, 128),    # deep violet
    "p": (176, 86, 218),   # vivid purple
    "m": (224, 148, 248),  # bright magenta-lavender
    "w": (248, 226, 255),  # pale flash
    "k": (36, 18, 52),     # dark shadow
}
DISCORD_GRID = [
    "....................",
    "....................",
    "............dd......",
    "......dd.....dp.....",
    ".......dp.....pm....",
    "..dd....pm.....mw...",
    "...dp....mw.....mw..",
    "....pm...mw....pm...",
    "....mw..pm....dp....",
    "..pppmwpp....pm.....",
    ".pwwwwp.....mw......",
    "..pppmwpp....pm.....",
    "....mw..pm....dp....",
    "....pm...mw....pm...",
    "...dp....mw.....mw..",
    "..dd....pm.....mw...",
    ".......dp.....pm....",
    "......dd.....dp.....",
    "............dd......",
    "....................",
]

# 4. Inspiring Aura: Cyan & gold protective aura ring with central golden crest
INSPIRING_AURA_PAL = {
    "c": (48, 148, 162),   # deep cyan
    "t": (98, 218, 220),   # bright cyan
    "w": (214, 252, 250),  # pale cyan-white
    "o": (160, 102, 42),   # amber outline
    "g": (244, 198, 96),   # gold
    "y": (255, 242, 182),  # bright gold
}
INSPIRING_AURA_GRID = [
    "....................",
    ".........y..........",
    "........ygy.........",
    ".....ccccycccc......",
    "...ccttt...tttcc....",
    "..ct...oooooo...tc..",
    ".ct...oyyyyyyo...tc.",
    ".c...y.oggggo.y...c.",
    "ygy..t..oggo..t..ygy",
    ".y...t..oggo..t...y.",
    ".ct...t..oo..t...tc.",
    "..ct..tc....ct..tc..",
    "...cc..tggggt..cc...",
    "....cccc.yy.cccc....",
    "........ygy.........",
    ".........y..........",
    "....................",
    "....................",
    "....................",
    "....................",
]


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    specs = [
        ("sound-wave.png", SOUND_WAVE_GRID, SOUND_WAVE_PAL),
        ("battle-song.png", BATTLE_SONG_GRID, BATTLE_SONG_PAL),
        ("discord.png", DISCORD_GRID, DISCORD_PAL),
        ("inspiring-aura.png", INSPIRING_AURA_GRID, INSPIRING_AURA_PAL),
    ]
    for filename, grid, pal in specs:
        img = render_icon(grid, pal)
        out_path = OUT_DIR / filename
        img.save(out_path)
        print(f"Wrote {out_path.relative_to(ROOT)} ({img.size[0]}x{img.size[1]})")


if __name__ == "__main__":
    main()
