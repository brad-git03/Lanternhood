"""Blender 4.5: blender -b --factory-startup -P reaper.py -- python"""
import sys
from pathlib import Path

SPEC = {
  "id": "reaper",
  "size": [88, 88, 44, 66],
  "clips": {
    "idle": {
      "framesPerDirection": 6,
      "durationMs": [200, 150, 190, 150, 190, 150],
      "playback": "loop"
    },
    "walk": {
      "framesPerDirection": 8,
      "durationMs": [75, 75, 75, 75, 75, 75, 75, 75],
      "playback": "loop"
    },
    "attack": {
      "framesPerDirection": 7,
      "durationMs": [90, 100, 65, 60, 80, 85, 95],
      "playback": "once",
      "impactIndex": 3
    },
    "blood-harvest": {
      "framesPerDirection": 7,
      "durationMs": [85, 95, 65, 65, 85, 90, 95],
      "playback": "once",
      "impactIndex": 3
    },
    "executioners-mark": {
      "framesPerDirection": 7,
      "durationMs": [95, 105, 75, 65, 85, 90, 95],
      "playback": "once",
      "impactIndex": 3
    },
    "cast": {
      "framesPerDirection": 6,
      "durationMs": [90, 100, 110, 110, 95, 95],
      "playback": "once"
    },
    "death": {
      "framesPerDirection": 6,
      "durationMs": [80, 95, 105, 110, 115, 0],
      "playback": "hold-last"
    }
  },
  "weapons": [
    "default",
    "rusted-field-scythe",
    "grave-iron-crescent-scythe",
    "bog-moss-bone-harvester",
    "sunbleached-executioner-scythe",
    "frostveil-pale-reaper",
    "crimson-eclipse-greatscythe"
  ],
  "palette": [
    "ink",
    "wine",
    "silver"
  ],
  "chains": [
    "Cloak_L",
    "Cloak_R",
    "Cloak_Mid"
  ],
  "anchor": "Chest",
  "length": 8,
  "clothwidth": 3.6,
  "cloth": "ink",
  "stance": [
    [-1, 10, 12.5],
    [6, 7, 19],
    -100,
    -12,
    12,
    7,
    0
  ],
  "names": [
    "ScytheGrip",
    "Support",
    "Tip_ScytheBlade"
  ],
  "tip": [0,36,21],
  "layer": "hand-scythe",
  "colors": [
    "wine iron silver",
    "brown bronze steel",
    "iron steel silver",
    "dark cream lime",
    "bronze cream gold",
    "navy ice cyan",
    "ink wine red"
  ]
}

# Local +Y points from the butt to the blade. The cutting bevel sweeps
# along +Z, then turns past the ferrule, away from both hands.
def greatscythe(i, materials, bar, bead, profile, spike):
    wood, trim, edge = materials
    bar(wood, (0,-19,0), (0,31,0), 1.27)
    for y in (-18,-4,4,15,21,27,30):
        bead(trim, (0,y,0), (1.74,1.16,1.74))
    profile(trim, [(26,-2),(32,-2),(36,2),(38,7),(39,12),(38,17),(36,21),
                   (34,13),(32,9),(29,6),(24,4)], 1.45)
    profile(edge, [(26,3),(31,4),(35,7),(37,12),(36,21),(33,14),
                   (30,10),(26,7),(23,6)], 1.6)
    bead(edge, (0,30,1), (2.2,2.15,2.25))
    for j in range(i % 4):
        spike(edge, (0,31+j,1+3*j), (0,36+j,3*j-2), 1.46)
    if i in (2,4,6):
        spike(trim, (0,30,0), (0,29,-5), 2.16)


# Each key specifies the rear grip (lateral, forward, height), shaft yaw,
# elevation, blade roll, chest twist and forward lean. Positive spacing
# always puts Hand_L closer to the cutting edge than Hand_R.
GUARD = ((-1,10,12.5), -100,-12,39,-113,14)
GRIP_SPAN = 11
SWEEP = [
    ((-2,10,16),-108, -4,-38,-112,12),
    ((-2, 9,18), -94,  6,-55,-104, 7),
    ((-5, 8,17), -21,  0,-21,-69,22),
    ((-4, 7,16),  -7, -8,-24,-68,29),
    ((-5, 7,14),  34, -3,-34,-21,25),
    ((-3, 7,14), 89,  1, 51, 29,17),
    GUARD,
]
HOOK = [
    ((-5,6,18), -14,45,176,-39, 4),
    ((-4,5,19),  -3,60,180,-48,-6),
    ((-3,7,19),   2,32,170,-55,14),
    ((-4,5,15),   0,10,177,-54,32),
    ((-4,3,14),  4, 9,142,-36,34),
    ((-4,8,13), -84, 0, 67,  4,24),
    GUARD,
]


def reap(p, action, i, n):
    from math import cos, sin, tau
    key = GUARD
    t = tau*i/n
    if action == 'idle':
        breath = sin(t)
        key = ((-1,10,12.5+.72*breath),-100,-12-breath,39,-113,14-2*breath)
    elif action == 'walk':
        # Counter the hands' lift with a delayed drop of the heavy blade.
        lag = sin(2*t-tau/8)
        key = ((-1,10+cos(t),14+.74*lag), -100+3*cos(t),
               -20-lag,43+4*sin(t),-109+5*cos(t),22+1.3*sin(2*t))
        p.flare = -12+6*lag
    elif action == 'attack':
        key = SWEEP[i]
        p.stride = (4,5,7,8,7,5,2)[i]
        p.flare = (-25,-40,-24,6,12,-8,-42)[i]
    elif action == 'blood-harvest':
        p.turn = (-180,-111,-68,0,73,111,180)[i]
        key = ((-5,4,17),-16,(5,8,4,-5,-8,-2,5)[i],-68,-62,20)
        p.stride,p.flare = 5,10
    elif action == 'executioners-mark':
        key = HOOK[i]
        p.stride = 6
    elif action == 'cast':
        pulse = (0,2,0,0,1,0)[i]
        key = ((-3,4,17.6),-86,68,137,-100,4-pulse*3)
        p.flare = -34+36*sin(t/2)
    elif action == 'death' and i:
        p.r = (-4,6,max(4,16-i*2.5))
        p.yaw,p.elev = (-107,1) if i < 3 else (-101,0)
        return (47 if i < 3 else 85), 0
    p.r,p.yaw,p.elev,roll,p.twist,p.pitch = key
    return roll, GRIP_SPAN


SPEC['scythe'] = (greatscythe, reap)

if __name__ == '__main__':
    folder = Path(__file__).resolve().parent
    sys.path.insert(0, str(folder.parents[4] / 'tools' / 'lantern_sprites'))
    from build_rig import build
    build(folder, SPEC)
