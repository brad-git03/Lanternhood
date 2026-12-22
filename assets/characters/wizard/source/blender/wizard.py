"""Blender 4.5: blender -b --factory-startup -P wizard.py -- python"""
import sys
from pathlib import Path

SPEC = {
  "id": "wizard",
  "size": [48, 48, 24, 45],
  "clips": {
    "idle": {
      "framesPerDirection": 6,
      "durationMs": [200, 150, 190, 150, 190, 150],
      "playback": "loop"
    },
    "walk": {
      "framesPerDirection": 8,
      "durationMs": [78, 78, 78, 78, 78, 78, 78, 78],
      "playback": "loop"
    },
    "cast": {
      "framesPerDirection": 5,
      "durationMs": [100, 110, 90, 100, 100],
      "playback": "once",
      "releaseIndex": 2
    },
    "death": {
      "framesPerDirection": 5,
      "durationMs": [85, 100, 110, 120, 0],
      "playback": "hold-last"
    }
  },
  "weapons": [
    "default",
    "quartz-tipped-focus",
    "mire-amber-spellstaff",
    "cinderheart-rod",
    "glacial-spire-wand",
    "astral-sovereign-scepter"
  ],
  "palette": [
    "blue",
    "gold",
    "ink"
  ],
  "chains": [
    "Robe_L",
    "Robe_R"
  ],
  "anchor": "Pelvis",
  "length": 5,
  "clothwidth": 3.24,
  "cloth": "blue",
  "stance": [
    [-8, 5, 16],
    [5, 6, 17],
    -27,
    61,
    12,
    7,
    0
  ],
  "names": [
    "Wand",
    "Tip_SpellOrigin"
  ],
  "tip": 12,
  "layer": "wand",
  "colors": [
    "brown gold ice",
    "dark steel silver",
    "dark green amber",
    "iron red amber",
    "steel ice cyan",
    "purple gold violet"
  ]
}

if __name__ == '__main__':
    folder = Path(__file__).resolve().parent
    sys.path.insert(0, str(folder.parents[4] / 'tools' / 'lantern_sprites'))
    from build_rig import build
    build(folder, SPEC)
