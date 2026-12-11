# Invoker Wizard

An original Wizard outfit with a plum cowl, pearl robe panels, and gold edging. The attached image served as a palette reference.

The `modular/` folder has eight transparent replacement sheets, one body and one cuff sheet for each of the four original clips. Use the existing [animation manifest](../../modular/animation-and-equipment.json) for the 48 × 48 grid, SE, SW, NW, NE row order, ground anchor at (24, 45), clip timing, and wand sockets. The wand and spell art come from the original kit. The animation preview shows the weaponless costume in all four directions.

Rebuild the sprite sheets and previews with `python -B tools/build_invoker_wizard_skin.py`.

## Concept art

The built-in ImageGen tool used the attached palette reference and the game's [Wizard idle sprites](../../modular/wizard-body-idle-4dir.png).

> Create a single transparent pixel-art outfit concept for the original Wizard in The Last Lantern. The first image is a palette reference only: pearl ivory, brushed gold, and wine-plum. Match the second reference, the game's existing Wizard sprite, for its compact proportions, side-swept rounded cowl, empty hands and southeast diagonal pose. Invent a distinct outfit for a court spellcaster: a soft plum cowl with one warm gold seam, an ivory short mantle fastened by one amber clasp, plum sleeves with gold cuffs, pearl pleated outer robe panels over a dusky violet underlayer, and existing boots. Keep the original Wizard's face and cowl silhouette. Use small hard-edged pixel clusters like a 36-pixel-tall gameplay sprite scaled up with nearest-neighbor. Avoid the first image's character identity, flared crown collar, pointed shoulder armor, orb motif, floating magic, weapon, background, floor and text. One centered full-body sprite, genuinely transparent background.
