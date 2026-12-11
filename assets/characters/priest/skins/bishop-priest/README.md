# Bishop Priest

An original Priest outfit with an ivory veil, a blue diagonal inset, and gold-edged blue robes.

The `modular/` folder contains eight transparent replacement sheets, one body and one cuff sheet for each of the four clips in the [original animation manifest](../../modular/animation-and-equipment.json). They keep the 48 × 48 cells, the ground anchor at (24, 45), and SE, SW, NW, NE row order. Use the original wand, grip pivot, spell sockets, animation timing, and effects. The preview shows the outfit without the wand.

Rebuild the sprites and previews with `python -B tools/build_bishop_priest_skin.py`.

## Concept art

The built-in ImageGen tool used the attachment for the palette and the game's [Priest idle sprites](../../modular/priest-body-idle-4dir.png) for the original character.

> Create Bishop, an original clothing skin for the Priest in The Last Lantern. Image 1 is only a palette and materials reference for sky-blue cloth, ivory and warm gilt. Image 2 is the original in-game Priest sprite with a rounded cowl and compact diagonal pose. Keep that exact chibi character identity, face, hood outline proportions and short stepped body, and invent a small winter-chapel cleric outfit: a pearl-ivory cowl with a diagonal cornflower-blue inset and thin golden piping, crossed blue robe panels, ivory sleeves, bright blue draped tails with a soft gold hem, and a small oval gilt clasp. Single complete sprite facing southeast, empty hands, bold hard-edge limited pixel clusters as if native 35px tall then nearest-neighbor enlarged. True transparent background. No staff, no weapon, no floor, no magic, no lettering, and avoid copying the reference's costume construction or character.
