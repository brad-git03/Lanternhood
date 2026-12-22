"""Blender 4.5: blender -b --factory-startup -P priest.py -- python"""
import sys
from pathlib import Path

SPEC = {
  "id": "priest",
  "size": [48, 48, 24, 45],
  "clips": {
    "idle": {
      "framesPerDirection": 6,
      "durationMs": [210, 160, 200, 160, 200, 160],
      "playback": "loop"
    },
    "walk": {
      "framesPerDirection": 8,
      "durationMs": [82, 82, 82, 82, 82, 82, 82, 82],
      "playback": "loop"
    },
    "cast": {
      "framesPerDirection": 5,
      "durationMs": [110, 115, 100, 105, 100],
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
    "silver-ringed-crosier",
    "mirebloom-staff-wand",
    "sunpetal-scepter",
    "frost-glass-sanctuary-rod",
    "seraphic-dawn-staff"
  ],
  "palette": [
    "cream",
    "gold",
    "brown"
  ],
  "chains": [
    "Veil"
  ],
  "anchor": "Head",
  "length": 8,
  "clothwidth": 5.3,
  "cloth": "cream",
  "stance": [
    [-9, 4, 16],
    [2, 7, 19],
    0,
    88,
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
    "cream gold amber",
    "brown silver cream",
    "cream green jade",
    "bronze gold amber",
    "steel ice cyan",
    "cream gold cyan"
  ]
}

def head_design(h):
    h.form('Ivory wimple','silver',(0,3,-7,7,4),(0,2,2,7.7,6),
           (0,0,5,8,7),(0,0,9,4,3),(0,-1,12,.2,.2),sides=8)
    h.form('Folded coif','cream',(0,-2,1,7.5,5.3),(0,-2,4,9,6.3),
           (0,-2,8,5,3.8),(0,-2,10,.3,.3),sides=8)
    for s in (-1,1):
        h.form('Veil lappet','silver',(11*s,2,-10,.4,.5),(9*s,1,-7,3.4,4),
               (7*s,-2,-2,2,3),(8*s,-2,3,2.7,4),(5*s,-1,6,2.5,3))
        h.line('Gilt hem','gold',.65,(11*s,2,-10),(8*s,-2.8,-7),
               (6*s,-4.8,-2),(6*s,-5.5,2),(0,-7.8,2.6))
        h.form('Wing fold','silver',(7*s,-1,1,2,2),(9*s,0,4,4,3),
               (13*s,1,7,3.6,1.8),(16*s,2,10,.25,.2),sides=6)
        h.line('Wing piping','gold',.68,(6*s,-4,4),(11*s,-2,5),(16*s,2,10))
        h.spike('Veil pleat','cream',(7*s,1,1),(13*s,6,-8),3.4)
        h.line('Tiara','gold',.86,(0,-8,2),(4*s,-7.2,4),(5*s,-5.8,6))
    h.line('Clerical crest','gold',1.03,(0,-8,1.5),(0,-7.7,10.5))
    h.line('Cross','gold',.86,(-2.6,-8,6),(2.6,-8,6))


SPEC['head_design'] = head_design

if __name__ == '__main__':
    folder = Path(__file__).resolve().parent
    sys.path.insert(0, str(folder.parents[4] / 'tools' / 'lantern_sprites'))
    from build_rig import build
    build(folder, SPEC)
