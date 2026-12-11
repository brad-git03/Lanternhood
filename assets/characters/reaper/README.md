# Reaper · Hexblade

Reaper is a female dark-fantasy melee character with a 1.5-tile reach and STR, AGI and LUCK as her design attributes. The weapon is the Crescent War-Scythe. The body has a near-black outer contour, dark crimson brigandine, bandaged forearms and a violet-red eye slit.

The sheets are transparent PNGs. Each cell is 88 × 88 px and uses the ground anchor `(44,66)`. The standing character is roughly 36 px tall at native resolution. The wider cell gives the long scythe room to clear the body during swings. Rows are SE, SW, NW and NE. SE and NE are the authored views. SW and NW mirror them.

Use the **body** sheet for the weaponless version. For the equipped version, layer the matching **hand-scythe** cell over the **cuff** cell at the same origin. The overlay includes both gripping hands where visible. The standalone scythe and two per-frame grip sockets are also supplied. On death, the scythe drops and the final pose holds. All frame indices are zero-based.

| Clip | Frames per facing | Timing cue |
| --- | --- | --- |
| Idle | 4 | Loop |
| Walk | 6 | Loop |
| Scythe Sweep | 7 | Frame 3 |
| Blood Harvest | 7 | Frame 3 |
| Executioner's Mark | 7 | Frame 3 |
| Cast | 6 | Frame 3 |
| Death | 6 | Hold frame 5 |

Scythe Sweep is a primary hit with narrow cleave. Blood Harvest is a wide cleave that heals per target based on damage dealt. Executioner's Mark applies bonus damage to a target below half HP. Grim Momentum refunds some active skill cooldown on critical hits. The kit manifest records these design hooks, the clip definitions and the FX anchors. Damage coefficients, healing fraction and cooldown lengths are open for balancing when the class is added to the combat roster.

The separate FX sheets were exported from PIXELFX with its stock actor disabled. They use sword slash, scythe reap, curse, heavy cleave, spell charge and cursed in a crimson-violet palette. Use the dimensions, frame counts, playback, triggers and pivots in `modular/skills/effects.json`. For SW and NW, mirror the directional swings and their horizontal pivots. The source license is included in the kit.

Rebuild the pack from this workspace with `python -B tools/build_reaper_assets.py`. Open `reaper-animation-preview.gif` to see equipped and weaponless poses in motion.

`reaper-walk-preview.gif` shows the equipped walk travelling along the four 2:1 diagonals. The support foot moves backward relative to the hips while the other leg lifts and advances.

## Art prompts

The built-in ImageGen tool used the Wizard's idle atlas as the style reference for the first Reaper sheet. The prompt called for a compact chibi body with hard square pixel edges, a near-black contour, solid color clusters, dark crimson-and-obsidian brigandine, wrapped forearms, a short tattered cape and a violet-red eye slit. The animation prompts used that first Reaper sheet as the character reference and called for isolated transparent frames, with SE across the top and NE across the bottom.

- Idle guard shows four small shifts of weight with the rear fist high and the forward fist low.
- Walk uses Gunner's six authored lower-body poses and exact timing in all four facings. The build registers the boots at the same offset from Reaper's ground anchor, shades them with Reaper's palette, and layers her coat and scythe grips on top. The original painted sheets are in `source/backup-walk-original/`, and `previews/reaper-walk.html` compares them with the current walk.
- Scythe Sweep shows a low windup, torso coil, step into a horizontal sweep, follow-through and return to guard.
- Blood Harvest uses a deeper coil and a wider, lower full-body sweep.
- Executioner's Mark raises both hands overhead, drives them sharply down and recovers.
- Cast gathers both hands in front of the body and extends them into a brief channel.
- Death shows a flinch, stagger, knee drop, forward fall and settled prone pose.
- The separate weapon prompt called for a straight obsidian shaft, crimson wrapping and a broad iron crescent with a thin steel edge and a violet rivet.
