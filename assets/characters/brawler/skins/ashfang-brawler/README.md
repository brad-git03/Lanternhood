# Ashfang Brawler

An original Brawler skin with two short ash-ivory horns, a charcoal fighting outfit, pale collar trim, and scarlet wraps and sash.

The `modular/` folder contains one body sheet for each of the seven original clips. It uses the same 48 × 48 cells, SE, SW, NW, NE row order, and ground anchor at (24, 45) as the [Brawler animation manifest](../../modular/animation-and-equipment.json). The original bracer layers, timing, and effects can be reused. The new horn pixels are drawn inside each existing animation cell.

Rebuild the sheets and previews with `python -B tools/build_ashfang_brawler_skin.py`. The build reads the same outlined base body sheets used by the game.

## Concept art

The built-in ImageGen tool used the attached reference for its palette and the [original Brawler idle sprites](../../modular/brawler-body-idle-4dir.png) for the pose. A second pass added the short horns.

> Design an original Ashfang Brawler outfit for The Last Lantern. Image 1 supplies only charcoal, scarlet, and pale silver materials and color mood. Image 2, the game's Brawler sprites, defines the character, compact chibi build, short headband and cropped dark hair, two clenched fists, and Southeast isometric pose. Design a distinct pit fighter costume: charcoal sleeveless cross-wrap fighting jacket with a short asymmetrical ash-gray shearling collar, brick-red cloth wrist wraps, broad cinnabar waist sash, and graphite trousers with one red seam and matching simple shoes. Use bold clusters and hard square pixels as if a 36px sprite scaled up; no anti-aliasing. Retain the empty hands and game Brawler identity. One centered full-body sprite, genuine transparent background, no wings, horns, forehead marks, existing franchise imagery, metal claws, weapons, effects, floor, or lettering.

> Edit this original Ashfang Brawler pixel sprite. Add exactly two short blunt ash-ivory horns rooted on the upper sides of the hair. Give the nearer horn a slightly chunkier base, both a subtle outward bend, dulled gray root shading, and crisp square pixel steps. Small enough to read as two separate horns in a 36-pixel character. Keep the same face, hair, headband, hands, outfit, pose, color palette, scale, transparent background, and nothing else. Original fantasy pit fighter.
