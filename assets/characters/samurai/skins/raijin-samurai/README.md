# Raijin Samurai

A Samurai clothing skin with midnight-indigo robes, a cobalt sash, and an electric-blue lightning stitch along the woven hat. The game-size sheets adapt the ImageGen concept to the original Samurai poses.

The `modular/` directory contains ten transparent body sheets, one for each clip in the original [animation manifest](../../modular/animation-and-equipment.json). Each uses 128 × 96 cells, the original ground anchor at (64, 66), and SE, SW, NW, NE row order. Use the original timing and socket data, main and off-hand katana layers, and effects. The animation preview shows the body in all four directions.

Rebuild the sheets and preview with `python -B tools/build_raijin_samurai_skin.py`.

## Concept art

The built-in ImageGen tool used the attached illustration and the [Samurai turnaround](../../samurai-turnaround.png).

> Design an original Raijin Samurai clothing skin for The Last Lantern as a single transparent pixel art costume concept. Image 1 is inspiration for midnight indigo fabric and the thin electric-blue lightning accents. Image 2 shows the game Samurai's compact chibi proportions and diagonal SE pose. Preserve the broad conical woven hat, compact stance, ankle-length silhouette, and empty hands from the top row of the game turnaround. Dress the Samurai in layered midnight-blue robes, slate blue hat ribs, one jagged cyan lightning stitch along the front hat brim, wrapped forearms, a folded cobalt sash and angular blue seam accents on the shoulders and lower hem. Small bright cyan thread details, crisp square clusters and near-black outlines. Use a single southeast three-quarter isometric full-body view, as if drawn at 36 pixels tall then scaled up with nearest-neighbor. No weapons, no floating electricity, no aura, no background or text, no floor. Genuinely transparent background.
