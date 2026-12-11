# Dragonslayer Dragoon

Original Dragoon armor with an ember-red horned helm, midnight-blue steel plates, bronze trim, and a split red tabard.

The `modular/` folder contains eight transparent body sheets, one for each clip in the original [animation manifest](../../modular/animation-and-equipment.json). They use 112 × 96 cells, the original anchor at (56, 72), and SE, SW, NW, NE row order. Use the original halberd overlays, grip sockets, timing, and effects. The animated preview shows the armor without a weapon, including the mid-clip turns of Dragonrend Sweep.

Rebuild the sheets and previews with `python -B tools/build_dragonslayer_dragoon_skin.py`.

## Concept art

The built-in ImageGen tool used the attached material reference and the game's [Dragoon turnaround](../../dragoon-turnaround.png).

> Design an original Dragonslayer armor skin for the Dragoon in The Last Lantern. The first image is a materials and palette reference only: blue-black overlapping scales, wine-red horn armor, a little warm gold. The second image is the original game sprite, and defines the compact chibi proportions, southeast diagonal pose, helmet footprint with swept horn silhouette and empty hands. Show a new closed-backed helmet with short swept segmented ember-red horns, a simple angular brow handing onto charcoal cheekplates, a narrow bronze buckle, stacked midnight-blue scale armor, pale steel edging, two asymmetrical red scale pauldrons and a compact split red tabard. Keep the original game Dragoon face and proportions. Invent your own armor geometry and motifs. Single southeast three-quarter full-body sprite. Bold hard-edged pixel clusters, nearest-neighbor enlarged from roughly 36-pixel-tall game art. Genuine transparent background. No weapons, no aura, no text, no floor, no wings, no copying the first image's character.
