"""Blender 4.5: blender -b --factory-startup -P crusader.py -- python"""
import sys
from pathlib import Path

SPEC = {
  "id": "crusader",
  "size": [64, 56, 32, 49],
  "clips": {
    "idle": {
      "framesPerDirection": 6,
      "durationMs": [180, 140, 170, 140, 170, 140],
      "playback": "loop"
    },
    "walk": {
      "framesPerDirection": 8,
      "durationMs": [80, 80, 80, 80, 80, 80, 80, 80],
      "playback": "loop"
    },
    "attack": {
      "framesPerDirection": 8,
      "durationMs": [80, 90, 70, 65, 85, 85, 90, 95],
      "playback": "once",
      "impactIndex": 3
    },
    "judgement-smite": {
      "framesPerDirection": 8,
      "durationMs": [90, 110, 120, 70, 80, 95, 95, 100],
      "playback": "once",
      "impactIndex": 4
    },
    "enrage-call": {
      "framesPerDirection": 7,
      "durationMs": [80, 90, 95, 110, 95, 90, 90],
      "playback": "once"
    },
    "bastion-of-faith": {
      "framesPerDirection": 6,
      "durationMs": [80, 95, 160, 120, 95, 90],
      "playback": "once"
    },
    "death": {
      "framesPerDirection": 7,
      "durationMs": [80, 95, 105, 110, 115, 120, 0],
      "playback": "hold-last"
    }
  },
  "weapons": [
    "default",
    "dawnbreaker-mace-aegis",
    "iron-kite-flail",
    "permafrost-morning-star-bulwark",
    "sanctified-tower-shield-mace",
    "sunlit-bastion-warhammer"
  ],
  "palette": [
    "steel",
    "gold",
    "dark"
  ],
  "chains": [
    "Cape"
  ],
  "anchor": "Pelvis",
  "length": 6,
  "clothwidth": 5,
  "cloth": "wine",
  "stance": [
    [-9, 4, 16],
    [6, 9, 17],
    -24,
    33,
    12,
    7,
    0
  ],
  "names": [
    "Mace",
    "Shield",
    "Tip_Mace"
  ],
  "tip": 17,
  "layer": "hand-mace",
  "colors": [
    "steel gold blue",
    "gold cream amber",
    "iron steel red",
    "ice silver cyan",
    "cream gold cyan",
    "bronze gold amber"
  ]
}

if __name__ == '__main__':
    folder = Path(__file__).resolve().parent
    sys.path.insert(0, str(folder.parents[4] / 'tools' / 'lantern_sprites'))
    from build_rig import build
    build(folder, SPEC)
