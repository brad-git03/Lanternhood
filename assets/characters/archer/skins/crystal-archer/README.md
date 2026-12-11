# Crystal Archer

An original winter scout outfit with a sapphire hood and short cloak, frosted silver shoulder trim, and a cyan clasp.

The `modular/` folder contains eight transparent replacement sheets, one body and one cuff sheet for each of the four clips in the original [Archer animation manifest](../../archer-modular-animation.json). They use 48 × 48 cells, SE, SW, NW, NE row order, and the original ground anchor at (24, 45). The existing bow layers, arrow sockets, animation timing, and skill effects are shared with the base outfit. The preview shows the outfit without the bow.

Rebuild the sprites and previews with `python -B tools/build_crystal_archer_skin.py`.

## Concept art

The built-in ImageGen tool used the two attached images for material and color guidance, and the game's [Archer sprite preview](../../archer-modular-preview.png) for the original character.

> Design Crystal Archer, an original outfit for The Last Lantern's hooded Archer. Images 1 and 2 are material and palette references only: sapphire fabric, frosted silver edges, small cyan crystal glints. Image 3 defines the original game character's compact proportions, round hood, short cloak, familiar face, and isometric southeast angle. Create an original winter scout outfit with a deep sapphire hood, narrow ice-silver hood piping, compact faceted frosted shoulder pieces, a small cyan crystal clasp, layered indigo tunic, and dark blue practical boots. Keep the head shape and existing character identity while wearing this outfit. One centered whole-body sprite with an empty-handed standing pose, true transparent background. Hard square pixel clusters in the spirit of a ~35-pixel native sprite enlarged with nearest-neighbor. No bow, arrow, glowing aura, floor, lettering, insignia or existing franchise character design.
