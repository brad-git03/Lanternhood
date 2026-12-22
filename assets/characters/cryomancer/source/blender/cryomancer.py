"""Blender 4.5: blender -b --factory-startup -P cryomancer.py -- python"""
import sys
from pathlib import Path

SPEC = {
  "id": "cryomancer",
  "size": [64, 64, 32, 53],
  "clips": {
    "idle": {
      "framesPerDirection": 6,
      "durationMs": [190, 155, 185, 155, 185, 155],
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
    "ice-shard": {
      "framesPerDirection": 6,
      "durationMs": [75, 80, 70, 80, 85, 90],
      "playback": "once",
      "releaseIndex": 2
    },
    "frost-lance": {
      "framesPerDirection": 7,
      "durationMs": [80, 90, 80, 70, 85, 90, 95],
      "playback": "once",
      "releaseIndex": 3
    },
    "frozen-ground": {
      "framesPerDirection": 7,
      "durationMs": [80, 90, 85, 80, 85, 90, 95],
      "playback": "once"
    },
    "glacial-burst": {
      "framesPerDirection": 7,
      "durationMs": [80, 90, 85, 80, 85, 90, 95],
      "playback": "once"
    },
    "ice-prison": {
      "framesPerDirection": 7,
      "durationMs": [80, 85, 90, 90, 85, 90, 90],
      "playback": "once"
    },
    "cast": {
      "framesPerDirection": 7,
      "durationMs": [80, 85, 90, 90, 85, 90, 90],
      "playback": "once"
    },
    "frozen-heart": {
      "framesPerDirection": 7,
      "durationMs": [85, 90, 100, 100, 90, 90, 90],
      "playback": "once"
    },
    "absolute-zero": {
      "framesPerDirection": 7,
      "durationMs": [90, 100, 110, 90, 95, 95, 100],
      "playback": "once"
    },
    "frost-slide": {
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
    "frostwood-staff",
    "winter-rod",
    "icicle-scepter",
    "glacial-scepter",
    "shard-of-permafrost",
    "snowveil",
    "winters-fang",
    "borealis-heart-of-eternal-winter"
  ],
  "palette": [
    "blue",
    "ice",
    "silver"
  ],
  "chains": [
    "Cape_L",
    "Cape_R"
  ],
  "anchor": "Chest",
  "length": 7,
  "clothwidth": 3.8,
  "cloth": "navy",
  "stance": [
    [-9, 4, 16],
    [4, 6, 18],
    0,
    86,
    12,
    7,
    0
  ],
  "names": [
    "Staff",
    "Tip_FrostCrystal"
  ],
  "tip": 16,
  "layer": "equipment",
  "colors": [
    "steel ice cyan",
    "cream silver ice",
    "iron steel cyan",
    "navy silver ice",
    "blue navy cyan",
    "steel cyan silver",
    "ice silver cyan",
    "navy ice silver",
    "teal violet cyan"
  ]
}

def head_design(h):
    h.form('Silver hair','silver',(0,4,-7,5,4),(0,2,1,7.6,6.2),
           (0,0,5,7.7,7.3),(0,0,8,4,4))
    for s in (-1,1):
        h.spike('Swept bang','silver',(s,-4.8,5.5),(6*s,-6.4,-.3),3.2)
        h.spike('Sidelock','silver',(6*s,-3,3),(8*s,-4,-9),2.64)
        for j in range(3):
            x=(6-2*j)*s
            h.form('Frost lock','steel' if j==1 else 'silver',
                   ((12-4*j)*s,8+3*j,-6-3*j,.1,.1),
                   (x*1.3,5+2*j,-3,2.8,3),(x,4,4,3,3.2),sides=6)
        h.line('Circlet','ice',1,(0,-7.6,2),(6*s,-5,3.5),(7*s,1,4))
    for i in range(-2,3):
        x=3.35*i
        y=-5.5+1.1*i*i
        h.form('Faceted frost crown','cyan' if i%2==0 else 'ice',
               (x,y,2,.8,.9),(x,y,5,2.35,2.45),
               (x*1.52,y,8.5,1.48,1.5),(x*2.36,-2,19-3.1*abs(i),.1,.1),sides=5)
    h.oval('Sapphire','ice',(0,-8,3.6),(1.48,1,2.25))


SPEC['head_design'] = head_design

if __name__ == '__main__':
    folder = Path(__file__).resolve().parent
    sys.path.insert(0, str(folder.parents[4] / 'tools' / 'lantern_sprites'))
    from build_rig import build
    build(folder, SPEC)
