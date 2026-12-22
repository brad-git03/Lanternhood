"""Blender 4.5: blender -b --factory-startup -P fencer.py -- python"""
import sys
from pathlib import Path

SPEC = {
  "id": "fencer",
  "size": [96, 96, 48, 70],
  "clips": {
    "idle": {
      "framesPerDirection": 6,
      "durationMs": [180, 150, 170, 150, 170, 150],
      "playback": "loop"
    },
    "walk": {
      "framesPerDirection": 8,
      "durationMs": [72, 72, 72, 72, 72, 72, 72, 72],
      "playback": "loop"
    },
    "attack": {
      "framesPerDirection": 6,
      "durationMs": [65, 65, 60, 75, 80, 85],
      "playback": "once",
      "impactIndex": 2
    },
    "piercing-lunge": {
      "framesPerDirection": 9,
      "durationMs": [75, 80, 65, 65, 75, 80, 85, 90, 95],
      "playback": "once",
      "impactIndex": 3
    },
    "riposte": {
      "framesPerDirection": 7,
      "durationMs": [65, 75, 60, 60, 80, 85, 90],
      "playback": "once",
      "impactIndex": 3
    },
    "en-garde": {
      "framesPerDirection": 6,
      "durationMs": [80, 90, 100, 100, 90, 90],
      "playback": "once"
    },
    "thousandfold-thrust": {
      "framesPerDirection": 12,
      "durationMs": [60, 55, 48, 48, 48, 48, 48, 48, 52, 55, 75, 90],
      "playback": "once",
      "impactIndices": [2, 4, 6, 8, 10]
    },
    "cast": {
      "framesPerDirection": 6,
      "durationMs": [80, 90, 95, 95, 85, 85],
      "playback": "once"
    },
    "death": {
      "framesPerDirection": 7,
      "durationMs": [75, 90, 100, 105, 110, 115, 0],
      "playback": "hold-last"
    }
  },
  "weapons": [
    "default",
    "practice-foil",
    "silvered-smallsword",
    "duelists-swept-rapier",
    "sunscar-estoc",
    "rimefrost-epee",
    "thousandfold-starpoint"
  ],
  "palette": [
    "navy",
    "gold",
    "brown"
  ],
  "chains": [
    "Cape"
  ],
  "anchor": "Chest",
  "length": 6,
  "clothwidth": 4,
  "cloth": "wine",
  "stance": [
    [-4, 12, 18],
    [8, -7, 22],
    0,
    5,
    12,
    7,
    47
  ],
  "names": [
    "RapierGrip",
    "Tip_Rapier"
  ],
  "tip": 33,
  "layer": "hand-gear",
  "colors": [
    "iron gold silver",
    "iron steel steel",
    "steel silver silver",
    "navy gold steel",
    "brown bronze gold",
    "navy silver ice",
    "blue gold violet"
  ]
}

if __name__ == '__main__':
    folder = Path(__file__).resolve().parent
    sys.path.insert(0, str(folder.parents[4] / 'tools' / 'lantern_sprites'))
    from build_rig import build
    build(folder, SPEC)
