"""Blender 4.5: blender -b --factory-startup -P ninja.py -- python"""
import sys
from pathlib import Path

SPEC = {
  "id": "ninja",
  "size": [48, 48, 24, 45],
  "clips": {
    "idle": {
      "framesPerDirection": 6,
      "durationMs": [180, 135, 175, 135, 175, 135],
      "playback": "loop"
    },
    "walk": {
      "framesPerDirection": 8,
      "durationMs": [65, 65, 65, 65, 65, 65, 65, 65],
      "playback": "loop"
    },
    "attack": {
      "framesPerDirection": 8,
      "durationMs": [65, 70, 55, 50, 65, 70, 75, 80],
      "playback": "once",
      "releaseIndex": 3
    },
    "smoke-veil": {
      "framesPerDirection": 7,
      "durationMs": [65, 75, 85, 85, 75, 70, 75],
      "playback": "once"
    },
    "death": {
      "framesPerDirection": 7,
      "durationMs": [70, 85, 95, 105, 110, 115, 0],
      "playback": "hold-last"
    }
  },
  "weapons": [
    "default",
    "iron-wind-shuriken",
    "gloomspore-kunai-star",
    "frost-edge-throwing-glaive",
    "eclipse-shadow-kunai",
    "crimson-crescent-star"
  ],
  "palette": [
    "ink",
    "steel",
    "navy"
  ],
  "chains": [
    "Scarf"
  ],
  "anchor": "Chest",
  "length": 7,
  "clothwidth": 1.62,
  "cloth": "wine",
  "stance": [
    [-9, 4, 15],
    [5, 8, 21],
    -34,
    22,
    12,
    16,
    0
  ],
  "names": [
    "ThrowHand"
  ],
  "tip": 5,
  "layer": "hand-shuriken",
  "colors": [
    "iron steel silver",
    "ink iron silver",
    "purple lime jade",
    "ice silver cyan",
    "ink purple violet",
    "wine red cream"
  ]
}

if __name__ == '__main__':
    folder = Path(__file__).resolve().parent
    sys.path.insert(0, str(folder.parents[4] / 'tools' / 'lantern_sprites'))
    from build_rig import build
    build(folder, SPEC)
