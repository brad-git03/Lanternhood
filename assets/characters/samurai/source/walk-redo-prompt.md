# Samurai walk redo · ChatGPT image prompt (Option B)

Attach these images to the ChatGPT message, in this order:

1. `assets/characters/wizard/modular/wizard-cuff-walk-4dir.png` (style and scale reference)
2. `assets/characters/gunner/modular/gunner-body-walk-4dir.png` (stride and foot placement reference)
3. `assets/characters/samurai/samurai-turnaround.png` (character design reference)

---

Create a production walk-cycle source sheet for the male Samurai hero in my game "The Last Lantern".

REFERENCES (attached)
- Image 1, the Wizard sheet: exact art style and scale. Authentic chibi pixel art with a near-black 1px outline. Native sprite about 36px tall. Big head and tiny limbs. Two or three clean shaded clusters per material. Hard square pixels, with no anti-aliasing, blur or soft gradients.
- Image 2, the Gunner walk: copy its stride mechanics, cadence and foot placement exactly. Do not copy its character design.
- Image 3, the Samurai turnaround: the character to draw. Keep his exact design and palette. He wears a weathered wide dark iron kasa hat with a thin crimson band, and his decisive eyes peek from its shadow. He has dark hair, a crimson and obsidian lacquered do chestplate with one larger pauldron, dark indigo pleated hakama, white-grey forearm wraps and a short tattered charcoal-red waist sash.

LAYOUT
- Exactly 6 columns by 2 rows, giving 12 full-body poses. Every pose is at the same scale and on the same ground line, with wide transparent gutters between them. No labels, divider lines or grid.
- Row 1: SE, front three-quarter, walking toward the bottom-right of the screen, with his eyes visible under the hat.
- Row 2: NE, rear three-quarter, walking toward the top-right of the screen. It shows the back of the hat, the sash and the boot heels, with his face hidden.
- The columns are the 6 walk frames in playback order. The cycle loops seamlessly from frame 6 back to frame 1.

THE SIX FRAMES (the same beats in both rows)
1. Right-foot contact. The right leg is forward and the left leg back, both feet on the ground. The stride runs along the 2:1 isometric floor diagonal, not sideways across the screen.
2. Down. The weight sinks onto the right foot, and the whole body, hat included, is 1 pixel lower. The left foot lifts off its toe.
3. Passing. The right foot stays planted in exactly the same spot. The left boot swings forward under the hips, and the body is 1 pixel higher than frame 1.
4. Left-foot contact. This is a true mirror of the leg pose in frame 1: left leg forward, right leg back. It must clearly look like the other leg.
5. Down. The weight sinks onto the left foot, 1 pixel lower.
6. Passing. The left foot stays planted, and the right boot swings forward under the hips.

MOTION RULES
- The planted foot never slides between frames 1→3 and 4→6.
- All 6 frames are clearly distinct. Never repeat a pose.
- Keep the head, hat and torso the same size and shape in every frame. Only the vertical bob changes (0, −1, +1 px).
- The torso stays square to the walking direction with a very slight forward lean. Don't twist the upper body or change its silhouette between frames.
- The arms swing gently opposite to the legs. Keep both hands as clearly readable round gloved fists, loosely closed around invisible sword grips:
  - Main (front) hand: low and slightly forward near the front hip.
  - Off (rear) hand: low behind the rear hip. It must never rise above the chest or cross the face or hat.
- The waist sash and coat tails trail one frame behind the body: they swing back on contact frames and settle on passing frames. The hat brim stays rigid.
- In the NE row, the legs and boots must stay readable below the coat, with heels visible on the back foot.

DO NOT DRAW
- No swords, scabbards or other weapons. The katanas are separate layers added by the game engine, so the hands stay empty but closed in a grip.
- No floor, cast shadows, motion lines, dust, particles, effects, text, icons or extra props.

OUTPUT
- A true transparent PNG background, not a checkerboard or solid colour.
- The magnified pixel-art look must downscale cleanly to a native sprite about 36px tall.
