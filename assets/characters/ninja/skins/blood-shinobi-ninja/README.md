# Blood Shinobi Ninja

An original costume with a crimson sash, charcoal face wrap, and scarlet bindings. The full hairstyle fades from burgundy roots to bright crimson tips.

The `modular/` folder contains ten transparent replacement sheets, one body and one cuff sheet for each clip in the [original animation manifest](../../modular/animation-and-equipment.json). The 48 × 48 cells, SE, SW, NW, NE row order, and ground anchor at (24, 45) match the base kit. The original shuriken overlays, projectile art, clip timing, and skill effects are shared with the default outfit. The animation preview shows the outfit on its own, including Smoke Veil's body poses.

Rebuild the sprites and previews with `python -B tools/build_blood_shinobi_ninja_skin.py`.

## Initial concept

The built-in ImageGen tool used the attached image for the material palette and the game's [Ninja idle sprites](../../modular/ninja-body-idle-4dir.png) for the character.

> Design an original Blood Shinobi clothing skin for The Last Lantern's Ninja. Image 1 is inspiration for layered vermilion wraps, dark fabric, and sharply lit textile seams only. Image 2 defines the game's compact chibi Ninja with a rounded hood, visible eyes, tied scarf, and diagonal southeast stance. Preserve that face, body proportions and clothing silhouette, and invent a court assassin's outfit with a deep scarlet hood, charcoal face wrap, thin muted-red rim around the brow, overlapping burgundy shoulder cloth, an angular scarlet diagonal sash, dark loose trousers and close-fitting wrapped calves. Flat high-contrast pixel clusters as if ~35 native pixels tall enlarged by nearest neighbor, one centered full-body sprite, empty hands. No swords, no shuriken, no weapon art, no sigils, no blood or effects, no floor or shadow, no lettering, true transparent background.
