# Ivory Rogue

An original Rogue outfit with a rounded ivory hood, pale tunic panels, a burgundy scarf and wine-red trim. The reference informed the color palette.

The `modular/` directory contains twelve transparent replacement sheets, one body and one cuff sheet for each of the six clips in the original [animation manifest](../../modular/animation-and-equipment.json). They use the original 48 × 48 frame size, ground anchor at (24, 45), and SE, SW, NW, NE row order. The equipped preview layers the original dagger art over the new cuffs. The upper row shows the weaponless body.

Rebuild the sheets and previews with `python -B tools/build_ivory_rogue_skin.py`.

## Concept art

The built-in ImageGen tool used the attached palette reference and the original [Rogue idle sprites](../../modular/rogue-body-idle-4dir.png).

> Create a transparent pixel art costume concept for The Last Lantern's original Rogue game sprite (second reference). Design a distinct original ivory-and-red fantasy street scout, using the first image only for the broad ivory and crimson color pairing. Retain the game's compact southeast diagonal pose and character proportions. Short rounded bone-linen cowl with broad hem, compact ivory shoulder mantle split at both sides, burgundy scarf with short ends, wine-colored waist sash, pale asymmetrical short outer tunic over dark slate trousers and plain leather boots. Fastened with a simple bronze pin. Crisp hard-square limited pixel clusters at about 36 native pixels tall, nearest-neighbor enlarged, same friendly isometric fantasy sprite style as the second image. One centered whole-body sprite, empty hands. Avoid recognizable existing franchise costume geometry or insignia, distinctive pointed assassin hood, broad red cape, hidden blades, weapons, lettering, background and cast shadow. Transparent.
