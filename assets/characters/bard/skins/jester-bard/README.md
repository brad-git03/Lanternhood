# Jester the Clown · Bard

An original costume with a two-point bell cap, ivory ruff, and vermilion-and-charcoal motley with gold trim.

The `modular/` folder contains twelve transparent sheets, one body and one cuff sheet for each clip in the [original animation manifest](../../modular/animation-and-equipment.json). The sheets keep the 48 × 48 cells, (24, 45) ground anchor, and SE, SW, NW, NE row order. The new cap replaces the feathered hat within each existing frame. Use the original lute overlays, grip data, animation timing, and effects. The preview shows the clothing without an instrument.

Rebuild the sprites and previews with `python -B tools/build_jester_bard_skin.py`. The build reads the outlined Bard body and cuff sheets loaded by the game.

## Concept art

The built-in ImageGen tool used the attached image for the costume themes and the game's [Bard idle sprites](../../modular/bard-body-idle-4dir.png) for the original character.

> Design the original Jester the Clown clothing skin for the Bard in The Last Lantern. The first image supplies the palette and broad costume ideas only: vermilion and charcoal motley, gold bells, pointed collar. The second is the game's original Bard sprite and defines the compact human proportions, full-body southeast diagonal stance and face. Invent your own bright court jester outfit: a short two-point red-and-charcoal cap with two tipped gold bells, ivory zigzag ruff, red and near-black split-panel jacket, small gold seam details, an understated diamond check on one lower panel, and practical curled-toe ankle boots. Keep the Bard's face visible and existing body proportions. Distinct game original, no exact copying of the reference's mask or costume layout. One centered full body, hard square native-feeling pixel clusters, as if a 36px sprite enlarged with nearest-neighbor. Genuinely transparent background, no instrument, weapon, props, lettering, background or ground shadow.
