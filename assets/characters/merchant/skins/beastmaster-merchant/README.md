# Beastmaster Merchant

An original traveling outfitter costume with a russet fur mantle, cream-colored tips, patina-green trim, and brown leather.

The `modular/` folder contains ten transparent replacement sheets. It has one body and one cuff sheet for idle, walk, attack, Appraise Weakness, and death. Coin Burst uses the attack sheets, as specified in the [original animation manifest](../../modular/animation-and-equipment.json). The replacements use 64 × 64 cells, SE, SW, NW, NE row order, and the original ground anchor at (32, 54). Use the existing weapon overlays, grip data, effects, and animation timing. The animation preview shows the costume without the greataxe.

Rebuild the sprites and previews with `python -B tools/build_beastmaster_merchant_skin.py`. The build reads the outlined body and cuff art loaded by the game.

## Concept art

The built-in ImageGen tool used both attached material references and the [Merchant idle sprites](../../modular/merchant-body-idle-4dir.png).

> Design an original Beastmaster Merchant clothing skin for The Last Lantern. Images 1 and 2 provide only a material mood and palette: rust-orange fur, warm brown leather, moss-green metal patina, muted ochre accents. Image 3 defines the original compact Merchant character, short hair, empty hands, and southeast diagonal pose. Invent an original beast-handler traveling outfitter: a short shaggy russet shoulder mantle with cream-tipped fur, spruce-green collar and hammered bronze-patina fittings, belted dark brown leather work coat with a small fastening strap, and sturdy boot gaiters. Preserve the existing face and compact proportions. Fur belongs to the garments, with chunky readable embroidery and trim, keep the existing human face. One full-body sprite, hard square pixel clusters matching a 35px game sprite scaled up. Genuine transparent background. No existing game character identity, no weapons, no axes, no tail, no horns or ears, no animals, no background, no logo or lettering.
