# The Last Lantern · Animation frame direction

This sheet is the frame plan for creating or redrawing character animations. It gives every clip's layout, frame count, per-frame timing, and what each frame should show. The Dragoon, Samurai and Alchemist are covered clip by clip. Use the same template for any new character.

Numbers come from each kit's `animation-and-equipment.json` and `skills/effects.json`. Those manifests are the source of truth: if you change a frame count, timing or cue there, update this sheet too. The cue frames (impact, release, dash, rearm) are what the simulation uses. The pose descriptions are the intended art direction around those cues.

## Rules for every sheet

- **Rows are directions**, top to bottom: **SE, SW, NW, NE**. SE is down-right, SW down-left, NW up-left and NE up-right on screen.
- **Columns are frames** in playback order, numbered from 0. Every row has the same frame count.
- Cells are transparent with zero margin and spacing. Sheet size is `frames × cellWidth` by `4 × cellHeight`.
- The **ground anchor** (the point between the feet) is at the same pixel in every cell. Keep the planted foot on it and never move the body to fit a weapon.
- **Layers** are separate PNGs with the same grid: the unarmed body, plus the hand-and-weapon overlay. Frame *N* of the body pairs with frame *N* of the overlay.
- SW and NW may mirror SE and NE, but the grip data must mirror with them.
- **Playback.** `loop` repeats. `once` plays and returns to idle or walk. `hold-last` stops on the final frame, which has a duration of 0.
- **Cue frames.** On the impact frame the hit lands. On the release frame the projectile leaves the hand. On the rearm frame the weapon is back in hand. Put the strongest pose (fullest extension, widest silhouette) on the cue frame, and keep the frames before it as anticipation.
- **Walks** follow the Gunner reference: six steps with a planted foot that stays fixed while the other boot passes under the hips.

### Phase pattern for an attack or skill

| Phase | Typical frames | What to draw |
| --- | --- | --- |
| Anticipation | 0–1 | Weight shifts back and the weapon draws away from the target. Use slower frames (90–120 ms). |
| Windup | up to the cue | The body coils and the silhouette tightens. |
| **Cue** (impact or release) | the cue frame | Full extension: the weapon tip or the flask leaves the hand. Use a short frame (45–60 ms) so the hit feels sharp. |
| Follow-through | cue + 1 to 2 | Momentum carries past the target. Hair, cape and plume trail behind. |
| Recovery | last 1–2 | Settle back into the guard pose so the clip blends into idle (100–110 ms). |

## Dragoon

Cells are **112 × 96** with the ground anchor at **(56, 72)**. The body sheets are `dragoon-body-{action}-4dir.png` and the overlays are `dragoon-hand-halberd-{action}-4dir.png`. The halberd is two-handed. Each frame records the rear grip, the forward grip and the spear tip.

| Clip | Frames | Sheet size | Timing (ms per frame) | Total | Playback | Cue |
| --- | ---: | --- | --- | ---: | --- | --- |
| idle | 4 | 448 × 384 | 210, 190, 180, 220 | 800 | loop | — |
| walk | 6 | 672 × 384 | 80, 75, 65, 80, 75, 65 | 440 | loop | — |
| attack | 7 | 784 × 384 | 95, 110, 60, 55, 75, 75, 100 | 570 | once | impact 3 |
| cast | 5 | 560 × 384 | 100, 95, 90, 70, 90 | 445 | once | release 3 |
| skyward-leap | 9 | 1008 × 384 | 80, 70, 80, 80, 70, 55, 90, 100, 110 | 735 | once | impact 6 |
| piercing-skewer | 8 | 896 × 384 | 100, 115, 90, 55, 75, 75, 80, 100 | 690 | once | impact 3 |
| dragonrend-sweep | 9 | 1008 × 384 | 100, 95, 65, 65, 55, 50, 85, 85, 110 | 710 | once | impact 6 |
| death | 6 | 672 × 384 | 70, 90, 100, 95, 95, 0 | 450 | hold-last | — |

**What goes in each frame**

- **idle (4):**
  - 0: guard stance, halberd upright.
  - 1: breathe in, plume lifts.
  - 2: top of the breath.
  - 3: settle back to frame 0.
- **walk (6):**
  - 0: contact, left foot forward.
  - 1: down, weight onto the left foot.
  - 2: passing, the right boot under the hips.
  - 3: contact, right foot forward.
  - 4: down.
  - 5: passing.
  - The halberd bobs with the step.
- **attack · Basic Thrust (7):**
  - 0: ready guard.
  - 1: draw the halberd back, rear arm cocked.
  - 2: step in and drive forward.
  - **3: full thrust, spear tip at maximum reach.** The basic-thrust effect starts here.
  - 4: hold the extension.
  - 5: pull back.
  - 6: return to guard.
- **cast (5):**
  - 0: plant the feet.
  - 1: raise the halberd.
  - 2: gather.
  - **3: release pose, arm forward.**
  - 4: recover.
- **skyward-leap (9):**
  - 0: crouch low.
  - 1: spring upward. The takeoff streak starts at the launch tile.
  - 2: rising, legs tucked.
  - 3: apex, spear turned down. The descent comet starts here and follows the spear tip until frame 6.
  - 4: diving down.
  - 5: dive just before ground contact.
  - **6: landing strike, spear driven into the ground.** The landing dust and ring play here.
  - 7: rise from the crouch.
  - 8: guard.
- **piercing-skewer (8):**
  - 0: wide stance.
  - 1: deep draw-back with a long anticipation.
  - 2: lunge.
  - **3: maximum line thrust.** The skewer streak plays, with a spark on each target it touches.
  - 4–5: the thrust carries through.
  - 6: retract.
  - 7: guard.
- **dragonrend-sweep (9):**
  - 0: plant the feet.
  - 1: wind the halberd behind the body.
  - 2: start the spin. The back and front sweep layers start here.
  - 3–5: spin around. Each frame turns the body through the facings, as recorded per frame in the manifest.
  - **6: full sweep contact, blade at its widest arc.**
  - 7: momentum carries on.
  - 8: guard.
- **death (6):**
  - 0: hit recoil.
  - 1: stagger.
  - 2: knees buckle.
  - 3: falling.
  - 4: hit the ground.
  - 5: rest on the ground with the halberd on the floor. This frame holds.

**Effect sheets** (`skills/effects.json`, 8 columns, grouped by direction in SE, SW, NW, NE order unless marked *all*)

| Effect | Cell | Frames | ms/frame | Starts on body frame | Layer |
| --- | --- | ---: | ---: | --- | --- |
| basic-thrust | 270 × 168 | 18 (3 rows per direction) | 35 | attack 3 | front |
| piercing-skewer | 304 × 186 | 18 (3 rows per direction) | 35 | skewer 3 | front |
| piercing-hit-spark | 178 × 140 | 16 (2 rows per direction) | 32 | each target contact | front |
| skyward-takeoff | 86 × 106 | 11 (2 rows per direction) | 32 | leap 1 | behind |
| skyward-descent | 132 × 116 | 11 (2 rows per direction) | 32 | leap 3 → 6 | front |
| skyward-landing-dust | 224 × 124 | 33 (5 rows, *all*) | 50 | leap 6 | front |
| skyward-landing-ring | 128 × 72 | 14 (2 rows, *all*) | 40 | leap 6 | front |
| dragonrend-sweep-back / -front | 118 × 72 | 23 (3 rows per direction) | 26 | sweep 2 | behind / front |
| tailwind-stride | 118 × 70 | 20 (3 rows per direction), loop | 25 | after a movement skill, 2 s | behind |
| impale-glint | 40 × 34 | 11 (2 rows, *all*) | 30 | qualifying crit | front |

For an effect laid out in direction rows, frame *k* for a facing sits at `directionIndex × rowsPerDirection × 8 + k`.

## Samurai

Cells are **128 × 96** with the ground anchor at **(64, 66)**. There are three layers per clip:
- the body (`samurai-body-{action}-4dir.png`)
- the main-hand katana (`samurai-main-hand-katana-{action}-4dir.png`)
- the off-hand katana (`samurai-off-hand-katana-{action}-4dir.png`)

Each frame records both grips, both blade tips and which hand draws on top.

| Clip | Frames | Sheet size | Timing (ms per frame) | Total | Playback | Cue |
| --- | ---: | --- | --- | ---: | --- | --- |
| idle | 4 | 512 × 384 | 220, 200, 200, 220 | 840 | loop | — |
| walk | 6 | 768 × 384 | 82, 75, 62, 82, 75, 62 | 438 | loop | — |
| attack-main | 7 | 896 × 384 | 90, 100, 60, 55, 72, 74, 100 | 551 | once | impact 3 (main) |
| attack-off | 7 | 896 × 384 | 90, 100, 60, 55, 72, 74, 100 | 551 | once | impact 3 (off) |
| attack (preview of both) | 13 | 1664 × 384 | attack-main + attack-off frames 1–6 | 1012 | once | impacts 3, 9 |
| triple-slash | 9 | 1152 × 384 | 80, 85, 55, 45, 55, 45, 55, 82, 110 | 612 | once | impacts 2, 4, 6 |
| death-mark | 7 | 896 × 384 | 95, 115, 70, 70, 90, 90, 90 | 620 | once | release 3 (off) |
| cast (Iaido charge) | 7 | 896 × 384 | 115, 135, 350, 350, 350, 350, 350 | 2000 | once | charge pose 2–6 |
| crimson-iaido | 7 | 896 × 384 | 40, 60, 90, 90, 64, 105, 115 | 564 | once | dash 1, impacts 2, 3, 4 |
| death | 6 | 768 × 384 | 70, 85, 110, 110, 115, 0 | 490 | hold-last | — |

**What goes in each frame**

- **idle (4):** a twin-blade stance. In SE and SW the main blade points forward and slightly up, and the off blade rises behind the shoulder. In NW and NE both blades point forward. The four frames are a breathing loop.
- **walk (6):** the same six-step gait as the Dragoon, with both blades held steady.
- **attack-main / attack-off (7 each):**
  - 0: ready.
  - 1: draw the striking blade back.
  - 2: step in.
  - **3: slash contact.** The basic-slash effect for that hand plays here.
  - 4–5: follow-through across the body.
  - 6: return to ready.
  - In combat, a resolved hit switches the next basic attack to the other hand.
- **triple-slash (9):**
  - 0: crouch.
  - 1: wind up.
  - **2: hit 1, main hand.**
  - 3: spin, body turned one facing.
  - **4: hit 2, off hand**, body turned two facings.
  - 5: spin, body turned three facings.
  - **6: hit 3, main hand**, back to the original facing.
  - 7: settle.
  - 8: ready.
  - Per frame, the body art turns away from the locked facing by `spinFacingOffsets` = 0, 0, 0, 1, 2, 3, 0, 0, 0 steps.
- **death-mark (7):**
  - 0: ready.
  - 1: raise the off-hand blade.
  - 2: point it at the target.
  - **3: release the mark from the off hand.** The seal and skull appear on the target.
  - 4–6: lower the blade and return to ready.
- **cast · Iaido charge (7):**
  - 0: drop into the iaido stance.
  - 1: hand on the hilt.
  - 2–6: hold the charge pose, 350 ms each, with a small tremble or glint between frames. This range stretches with cast speed. The vortex, blade glint and target line loop under and over it.
- **crimson-iaido (7):**
  - 0: explode out of the stance.
  - **1: dash**, body blurred forward. Afterimages are left along the path.
  - **2: slash 1, main hand.**
  - **3: slash 2, off hand.**
  - **4: slash 3, both blades.** This is the finisher: the ground flash and the 殺 kanji appear 45 ms later.
  - 5: sheathing follow-through.
  - 6: still pose.
- **death (6):** recoil, stagger, kneel, fall, ground, then hold with both swords on the ground.

**Effect sheets** (8 columns, except iaido-afterimage, which has 7)

| Effect | Cell | Frames | ms/frame | Trigger |
| --- | --- | ---: | ---: | --- |
| basic-slash-main / -off | 92 × 80 | 14 (2 rows per direction) | 25 | basic hit, mirrored west |
| triple-slash-rings | 146 × 86 | 23 (3 rows per direction) | 25 | triple-slash start, 2 × 2 tile ring |
| triple-cross-hit | 64 × 54 | 9 (*all*) | 25 | each Triple Slash hit |
| death-mark-seal / -skull | 62 × 40 / 46 × 46 | 25 (*all*), loop | 40 | 5.5 s on the target |
| iaido-charge-vortex, iaido-blade-glint, iaido-target-line | 84 × 74, 40 × 36, 52 × 16 | 25 (*all*), loop | 40 | during the charge |
| iaido-afterimage | 120 × 94 | 7 (1 row per direction) | 30 | dash frame, 3 points along the path |
| iaido-z-slashes | 100 × 80 | 14 (2 rows per direction) | 30 | the three slashes, 90 ms apart |
| iaido-ground-flash / iaido-kanji | 100 × 58 / 148 × 144 | 11 / 33 (*all*) | 25 | 45 ms after the last hit |
| rhythm-wrist-ribbons | 32 × 26 | 25 (*all*), loop | 40 | Duelist's Rhythm, up to 5 stacks |
| heartseeker-cut | 105 × 66 | 17 (*all*) | 25 | crit on a marked target |

## Alchemist

Cells are **64 × 64** with the ground anchor at **(32, 51)**. The body sheets are `alchemist-body-{action}-4dir.png` and the overlays are `alchemist-hand-flask-{action}-4dir.png`. The held flask disappears on the release frame and comes back on the rearm frame. Each frame records the `spellOrigin` the flask launches from.

| Clip | Frames | Sheet size | Timing (ms per frame) | Total | Playback | Cue |
| --- | ---: | --- | --- | ---: | --- | --- |
| idle | 4 | 256 × 256 | 225, 180, 195, 215 | 815 | loop | — |
| walk | 6 | 384 × 256 | 80, 85, 65, 80, 85, 65 | 460 | loop | — |
| attack (Flask Toss) | 7 | 448 × 256 | 95, 90, 80, 55, 65, 90, 100 | 575 | once | release 3, rearm 6 |
| cast | 8 | 512 × 256 | 100, 85, 100, 105, 55, 65, 100, 105 | 715 | once | release 4, rearm 7 |
| miasma-pool | 8 | 512 × 256 | 100, 85, 100, 105, 55, 65, 100, 105 | 715 | once | release 4, rearm 7 |
| tonic-toss | 7 | 448 × 256 | 100, 85, 100, 105, 55, 65, 105 | 615 | once | release 4, rearm 6 |
| volatile-flask | 8 | 512 × 256 | 100, 85, 100, **150**, 55, 65, 100, 105 | 760 | once | release 4, rearm 7 |
| death | 6 | 384 × 256 | 75, 85, 110, 95, 120, 0 | 485 | hold-last | — |

**What goes in each frame**

- **idle (4):** holding the flask at the hip, a breathing loop. Robe and satchel sway on frames 1–2.
- **walk (6):** the six-step gait, with the flask hand steady.
- **attack · Flask Toss (7):**
  - 0: ready.
  - 1: bring the flask up.
  - 2: overhand windup, flask behind the head.
  - **3: release, arm forward. The flask is gone from the hand.**
  - 4–5: follow-through, empty hand.
  - **6: rearm, a new flask in hand, ready pose.**
- **cast / miasma-pool / volatile-flask (8):**
  - 0: ready.
  - 1: reach to the belt.
  - 2: draw the skill's flask (green Miasma, smoking Volatile).
  - 3: wind up overhead. Volatile holds this frame for 150 ms with a fizzing fuse.
  - **4: release.**
  - 5–6: follow-through, empty hand.
  - **7: rearm and ready.**
- **tonic-toss (7):** the same as above but one frame shorter. Frames 0–3 draw the pink tonic, **4 releases** it with a gentle underhand lob toward an ally, 5 follows through, and **6 rearms**.
- **death (6):** recoil, stagger, fall, then hold on the last frame with the flask dropped.

**Effect sheets** (a single view in 8 columns. The combat view rotates and anchors them, so there are no direction rows.)

| Effect | Cell | Frames | ms/frame | Trigger |
| --- | --- | ---: | ---: | --- |
| basic / miasma / tonic / volatile flask | 56 × 42 | 8, loop | 40 | in flight on a 32 px arc |
| basic-splash | 126 × 86 | 13 | 32 | basic flask contact |
| miasma-shatter | 126 × 96 | 16 | 36 | Miasma contact |
| miasma-pool | 208 × 128 | 25, loop | 40 | 3 × 3 tile pool (192 × 96 ground) |
| tonic-burst | 104 × 112 | 18 | 40 | tonic lands on the ally |
| volatile-impact | 108 × 80 | 25 | 25 | five pulses on frames 1, 5, 9, 13 and 17 (25–425 ms) |
| volatile-brew | 126 × 96 | 13 | 40 | a poisoned enemy dies |
| alchemical-haste | 70 × 74 | 19 | 40 | every third skill cast |

## Template for a new animation

Fill this in before drawing, then put the same numbers in the kit's manifest.

```text
Character: ____________   Cell: ___ × ___   Ground anchor: (__, __)
Layers: body | weapon overlay | off-hand overlay | effects
Rows: SE, SW, NW, NE

Clip: ____________   Frames: __   Playback: loop / once / hold-last
Cue: impact __ / release __ / rearm __ / dash __
| Frame | ms | Pose (what is in the frame)           | Weapon / socket note | Effect starts |
| 0     |    | anticipation …                        |                      |               |
| 1     |    | windup …                              |                      |               |
| N     |    | CUE: full extension / release …       | tip / spellOrigin    | effect name   |
| …     |    | follow-through …                      |                      |               |
| last  |    | recover to guard                      |                      |               |
Total: ____ ms
```

After drawing, check the clip in [the animation viewer](previews/animation-viewer.html) in all four directions. Look for feet drift, a sideways jump at the loop seam, silhouette height changes, and whether west matches the mirrored east.
