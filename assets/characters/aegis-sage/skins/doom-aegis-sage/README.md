# Doom · Aegis Sage

The Aegis Sage's original face and hairstyle with green hair and layered robes with jade trim.

The `modular/` folder contains seven transparent body sheets, one for each clip in the [original animation manifest](../../modular/animation-and-equipment.json). They keep the 64 × 64 cells, ground anchor at (32, 51), and SE, SW, NW, NE row order. Use the original grimoire overlays, sockets, effects, and clip timing. The animation preview shows the costume on its own.

Rebuild the sprites and previews with `python -B tools/build_doom_aegis_sage_skin.py`.

## Initial concept

The built-in ImageGen tool used the attached image for its material palette and the game's [Aegis Sage sprite preview](../../aegis-sage-preview.png) for the character. The initial concept shows the earlier hood-and-mask treatment. The current sprite preview shows the green-haired design.

> Create an original dark-fantasy outfit named Doom for The Last Lantern's Aegis Sage. Image 1 provides only the green-and-metal color idea. Do not depict the reference character or reproduce its mask geometry. Image 2 is the game's original Sage and defines the compact chibi build, southeast diagonal standing pose, short cape footprint and clenched casting hands. Design a deep pine-green high cowl with a scalloped edge and understated emerald embroidery, a compact angular slate visor with a single bright mint horizontal eye slit and leaf-shaped lower plate, layered dark forest-green caster robes and aged blackened-bronze fittings. Short robe panels and pale jade seam at the shoulders give clear readable shapes. Single full-body weaponless sprite, no book, no effects, no smoke, no props, no lettering, no aura or floor. Bold hard-edged pixel clusters like native 35-pixel game art enlarged with nearest-neighbor. True transparent background.
