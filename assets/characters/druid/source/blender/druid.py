"""Blender 4.5: blender -b --factory-startup -P druid.py -- python"""
import sys
from pathlib import Path

SPEC = {
  "id": "druid",
  "size": [64, 64, 32, 53],
  "clips": {
    "idle": {
      "framesPerDirection": 6,
      "durationMs": [195, 160, 190, 160, 190, 160],
      "playback": "loop"
    },
    "walk": {
      "framesPerDirection": 8,
      "durationMs": [78, 78, 78, 78, 78, 78, 78, 78],
      "playback": "loop"
    },
    "attack": {
      "framesPerDirection": 6,
      "durationMs": [75, 80, 70, 80, 85, 90],
      "playback": "once",
      "releaseIndex": 2
    },
    "nature-bolt": {
      "framesPerDirection": 6,
      "durationMs": [75, 80, 70, 80, 85, 90],
      "playback": "once",
      "releaseIndex": 2
    },
    "entangling-roots": {
      "framesPerDirection": 7,
      "durationMs": [80, 90, 85, 80, 85, 90, 95],
      "playback": "once"
    },
    "rejuvenation": {
      "framesPerDirection": 7,
      "durationMs": [85, 90, 100, 100, 90, 90, 90],
      "playback": "once"
    },
    "bloom": {
      "framesPerDirection": 7,
      "durationMs": [85, 90, 100, 100, 90, 90, 90],
      "playback": "once"
    },
    "natures-blessing": {
      "framesPerDirection": 7,
      "durationMs": [85, 90, 100, 100, 90, 90, 90],
      "playback": "once"
    },
    "barkskin": {
      "framesPerDirection": 7,
      "durationMs": [80, 90, 95, 95, 90, 90, 90],
      "playback": "once"
    },
    "cast": {
      "framesPerDirection": 7,
      "durationMs": [80, 90, 95, 95, 90, 90, 90],
      "playback": "once"
    },
    "garden-of-eden": {
      "framesPerDirection": 7,
      "durationMs": [90, 100, 110, 95, 95, 95, 100],
      "playback": "once"
    },
    "petal-drift": {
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
    "herbalists-rod",
    "vinewood-branch",
    "willow-staff",
    "sylvan-whisper",
    "verdant-blossom",
    "ancient-oak",
    "heart-of-yggdrasil",
    "everbloom-root-of-creation"
  ],
  "palette": [
    "green",
    "gold",
    "brown"
  ],
  "chains": [
    "LeafCape_L",
    "LeafCape_R"
  ],
  "anchor": "Chest",
  "length": 7,
  "clothwidth": 3.56,
  "cloth": "green",
  "stance": [
    [-9, 4, 13],
    [7, 5, 17],
    0,
    88,
    12,
    7,
    0
  ],
  "names": [
    "Staff",
    "Tip_Bloom"
  ],
  "tip": 16,
  "layer": "equipment",
  "colors": [
    "brown green jade",
    "brown bronze lime",
    "dark green lime",
    "cream green jade",
    "steel lime jade",
    "dark pink gold",
    "brown green amber",
    "dark gold jade",
    "gold pink lime"
  ]
}

def head_design(h):
    h.form('Woodland hood','green',(0,3,-6,7,4),(0,2,1,8,6),
           (0,-.3,4,8,8),(0,2,8,6,6),(0,7,10,4,4),(0,15,9,.1,.1),sides=9)
    for s in (-1,1):
        h.spike('Leaf flap','green',(6*s,-2,3),(8*s,-3,-8),3.25)
        for i in range(3):
            x=2+2.25*i
            h.oval('Laurel','green' if i!=1 else 'lime',(x*s,-7+.82*i,4-i),
                   (1.48,1.2,3.53),s*(48-12*i))
        h.line('Antler beam','brown',1.66,(5*s,0,4),(10*s,0,8),(14*s,2,11),(18*s,1,14))
        h.spike('Antler tip','brown',(18*s,1,13),(18*s,-1,16.4),1.92)
        h.line('Fork','brown',1.34,(10*s,0,8),(10*s,1,14))
        h.spike('Brow tine','brown',(10*s,1,13),(8*s,0,20),1.7)
        h.spike('Rear tine','brown',(13*s,2,10),(15*s,9,15),1.55)
        h.oval('Bud','lime',(18*s,2,13),(1.52,1.53,3.12),s*60)
    h.oval('Hood clasp','gold',(0,-8,3.5),(1.43,1.15,1.48))


SPEC['head_design'] = head_design

if __name__ == '__main__':
    folder = Path(__file__).resolve().parent
    sys.path.insert(0, str(folder.parents[4] / 'tools' / 'lantern_sprites'))
    from build_rig import build
    build(folder, SPEC)
