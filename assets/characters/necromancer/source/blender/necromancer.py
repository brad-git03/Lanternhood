"""Blender 4.5: blender -b --factory-startup -P necromancer.py -- python"""
import sys
from pathlib import Path

SPEC = {
  "id": "necromancer",
  "size": [64, 64, 32, 53],
  "clips": {
    "idle": {
      "framesPerDirection": 6,
      "durationMs": [190, 160, 185, 160, 185, 160],
      "playback": "loop"
    },
    "walk": {
      "framesPerDirection": 8,
      "durationMs": [75, 75, 75, 75, 75, 75, 75, 75],
      "playback": "loop"
    },
    "attack": {
      "framesPerDirection": 6,
      "durationMs": [75, 80, 70, 80, 85, 90],
      "playback": "once",
      "releaseIndex": 2
    },
    "soul-bolt": {
      "framesPerDirection": 6,
      "durationMs": [75, 80, 70, 80, 85, 90],
      "playback": "once",
      "releaseIndex": 2
    },
    "cast": {
      "framesPerDirection": 7,
      "durationMs": [80, 85, 85, 80, 85, 90, 90],
      "playback": "once"
    },
    "soul-curse": {
      "framesPerDirection": 7,
      "durationMs": [80, 85, 85, 80, 85, 90, 90],
      "playback": "once"
    },
    "raise-skeleton": {
      "framesPerDirection": 7,
      "durationMs": [80, 90, 95, 90, 85, 90, 95],
      "playback": "once"
    },
    "army-of-the-dead": {
      "framesPerDirection": 7,
      "durationMs": [80, 90, 95, 90, 85, 90, 95],
      "playback": "once"
    },
    "corpse-explosion": {
      "framesPerDirection": 7,
      "durationMs": [75, 85, 70, 85, 90, 90, 95],
      "playback": "once"
    },
    "bone-prison": {
      "framesPerDirection": 7,
      "durationMs": [80, 85, 85, 85, 85, 90, 90],
      "playback": "once"
    },
    "undead-empowerment": {
      "framesPerDirection": 7,
      "durationMs": [80, 90, 95, 95, 90, 90, 90],
      "playback": "once"
    },
    "spectral-passage": {
      "framesPerDirection": 8,
      "durationMs": [65, 65, 65, 65, 65, 65, 70, 75],
      "playback": "once"
    },
    "death": {
      "framesPerDirection": 7,
      "durationMs": [80, 95, 100, 105, 110, 115, 0],
      "playback": "hold-last"
    }
  },
  "weapons": [
    "default",
    "forgotten-tome",
    "whispering-grimoire",
    "bonebound-codex",
    "codex-of-the-fallen",
    "phantom-scripture",
    "soulkeepers-codex",
    "testament-of-bones",
    "necronomicon-covenant-of-the-abyss"
  ],
  "palette": [
    "ink",
    "purple",
    "silver"
  ],
  "chains": [
    "Hem_L",
    "Hem_R",
    "Hem_Back"
  ],
  "anchor": "Pelvis",
  "length": 5.7,
  "clothwidth": 3.35,
  "cloth": "purple",
  "stance": [
    [-6, 7, 20],
    [8, 5, 13],
    0,
    18,
    12,
    7,
    0
  ],
  "names": [
    "CastHand"
  ],
  "tip": 0,
  "layer": "equipment",
  "colors": [
    "ink cream violet",
    "iron brown steel",
    "purple ink violet",
    "ink cream silver",
    "iron bronze red",
    "teal cyan jade",
    "teal gold jade",
    "iron cream amber",
    "ink purple red"
  ]
}

def head_design(h):
    h.form('Lich cowl','ink',(0,3,-7,8,4),(0,2,1,8.7,6.5),
           (0,0,4,8.6,8.4),(0,1,8,6.6,6.4),(0,4,12.5,4.6,4),
           (0,8,16,2.4,2),(0,14,19,.1,.1),sides=8)
    h.line('Cowl fold','iron',.69,(0,-8,3),(0,-4.8,8),(0,1,13),(0,8,17))
    for s in (-1,1):
        h.form('Ragged cheek fold','ink',(9*s,1,-9,.2,.2),(6.6*s,-2,-3,2,3.6),
               (6*s,-3,2,2.6,3.2),(4*s,-2,6,2.6,3))
        h.line('Hood rim','ink',1.45,(7*s,-4,-3),(6*s,-6,2.8),(0,-8,4.4))
        h.spike('Tattered ridge','ink',(5*s,4,6),(7*s,11,3),2.3)
    h.oval('Skull','cream',(0,-8.7,4.7),(2.35,1.6,2.25))
    h.oval('Jaw','cream',(0,-9,3),(1.38,1,1.2))
    for s in (-1,1):
        h.oval('Socket','Void',(s,-10,4.7),(.71,.51,.82))


SPEC['head_design'] = head_design

if __name__ == '__main__':
    folder = Path(__file__).resolve().parent
    sys.path.insert(0, str(folder.parents[4] / 'tools' / 'lantern_sprites'))
    from build_rig import build
    build(folder, SPEC)
