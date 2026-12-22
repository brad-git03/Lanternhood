"""Blender 4.5: blender -b --factory-startup -P aegis_sage.py -- python"""
import sys
from pathlib import Path

SPEC = {
  "id": "aegis-sage",
  "size": [64, 64, 32, 51],
  "clips": {
    "idle": {
      "framesPerDirection": 6,
      "durationMs": [180, 150, 175, 150, 175, 150],
      "playback": "loop"
    },
    "walk": {
      "framesPerDirection": 8,
      "durationMs": [76, 76, 76, 76, 76, 76, 76, 76],
      "playback": "loop"
    },
    "attack": {
      "framesPerDirection": 6,
      "durationMs": [75, 80, 70, 80, 85, 90],
      "playback": "once",
      "releaseIndex": 2
    },
    "cast-windup": {
      "framesPerDirection": 5,
      "durationMs": [80, 85, 85, 80, 80],
      "playback": "once"
    },
    "cast-hold": {
      "framesPerDirection": 4,
      "durationMs": [110, 110, 110, 110],
      "playback": "loop"
    },
    "cast-release": {
      "framesPerDirection": 7,
      "durationMs": [70, 75, 85, 90, 85, 90, 95],
      "playback": "once",
      "releaseIndex": 2
    },
    "death": {
      "framesPerDirection": 7,
      "durationMs": [75, 90, 100, 105, 110, 115, 0],
      "playback": "hold-last"
    }
  },
  "weapons": [
    "default",
    "vellum-grimoire",
    "copperbound-grimoire",
    "runeward-grimoire",
    "sanctum-grimoire",
    "aetherbound-grimoire",
    "eternal-aegis-grimoire"
  ],
  "palette": [
    "teal",
    "gold",
    "iron"
  ],
  "chains": [
    "Mantle_L",
    "Mantle_R"
  ],
  "anchor": "Pelvis",
  "length": 5.5,
  "clothwidth": 3.4,
  "cloth": "navy",
  "stance": [
    [-5, 7, 19],
    [7, 7, 16],
    0,
    0,
    12,
    7,
    0
  ],
  "names": [
    "SpellOrigin"
  ],
  "tip": 0,
  "layer": "grimoire",
  "colors": [
    "brown gold cyan",
    "cream brown dark",
    "bronze gold amber",
    "blue navy cyan",
    "cream gold amber",
    "purple ice cyan",
    "gold teal jade"
  ]
}

def head_design(h):
    h.form('Slate hair','iron',(0,3,-6,5,3),(0,2,0,7.5,6),
           (0,0,4,7.8,7.3),(0,0,7,4,4))
    for x in (-5,-1,3,6):
        h.spike('Swept fringe','iron',(x,-4.7,4.8),(x-3,-7.4+abs(x)*.22,.1+abs(x)*.22),2.45)
    for s in (-1,1):
        h.spike('Temple lock','iron',(6*s,-2,3),(7*s,-5,-6),2.4)
        h.spike('Windswept tuft','iron',(4*s,4,1),(6*s,14,0),3.1)
        h.spike('Nape','iron',(4*s,4,0),(5*s,8,-7),2.7)
    h.form('Beret band','gold',(0,0,2.2,8.5,8.6),(1,0,4.45,11.8,10.2),tilt=17)
    h.form('Slouched beret','navy',(0,0,4,8.8,8.5),(2,0,5,11.8,10),
           (4,0,6.6,13.6,10.5),(4,0,9.2,10,8),(-1,0,10,3,3),tilt=17)
    h.line('Brim piping','gold',.65,(-8,-4,6),(-5,-8,5),(0,-9.5,3.7),(7,-8.7,2))
    h.oval('Gold pin','gold',(7,-8,2.8),(2.5,1.3,2.4))
    h.oval('Rune','cyan',(7,-9.2,2.8),(1.5,.8,1.5))
    h.line('Tassel cord','gold',.58,(8,-8,3),(12,-6,2),(13,-5,-2))
    h.spike('Tassel','cyan',(13,-5,-5),(13,-5,-1),1.6)


SPEC['head_design'] = head_design

if __name__ == '__main__':
    folder = Path(__file__).resolve().parent
    sys.path.insert(0, str(folder.parents[4] / 'tools' / 'lantern_sprites'))
    from build_rig import build
    build(folder, SPEC)
