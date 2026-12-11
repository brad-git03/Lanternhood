# Valkyrie Alchemist

An original Alchemist outfit with a violet cowl, swept silver feather ornaments, silver shoulder plates, and lavender coat panels.

The `modular/` folder contains eight transparent body sheets, one for every clip in the original [animation manifest](../../modular/animation-and-equipment.json). They use the original 64 × 64 cells, SE, SW, NW, NE row order, and ground anchor at (32, 51). The feather ornaments fit inside the existing frame cells. Use the original held-flask layers, throw sockets, timing, and effects. The animation preview shows the clothing without flasks.

Rebuild the sheets and previews with `python -B tools/build_valkyrie_alchemist_skin.py`.

## Concept art

The built-in ImageGen tool used the attached image for the color and material palette and the game's [Alchemist turnaround](../../alchemist-turnaround.png) for its character and pose.

> Design an original Valkyrie costume for The Last Lantern's Alchemist. The first image is a palette and material reference only, silver armor, cool lavender cloth, understated gold fittings. The second image is the original game Alchemist, which defines compact pixel-art proportions, face, southeast diagonal stance and robe silhouette. Invent a practical alpine field alchemist outfit with a soft violet cowl, a narrow silver brow band and two small outward-swept feather-shaped silver side ornaments, a silver shoulder mantle, pale gauntlet cuffs and greaves, lavender split coat panels, and a single muted brass clasp. The face is visible, hands empty. Keep recognizable original game character and compact stance. One full-body sprite, hard square pixel clusters at about 35 native pixels tall enlarged nearest neighbor, actual transparent background. No copied costume geometry or face mask from the reference, no game interface, no lettering, no weapons, no flasks, no background or aura.
