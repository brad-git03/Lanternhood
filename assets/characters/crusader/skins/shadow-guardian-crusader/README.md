# Shadow Guardian Crusader

An original Crusader outfit with midnight plate, frost-blue inlays, a closed cyan visor, and short swept helmet horns.

The `modular/` folder contains one transparent replacement body sheet for each of the seven clips in the [original animation manifest](../../modular/animation-and-equipment.json). They use 64 × 56 cells, the original ground anchor at (32, 49), and SE, SW, NW, NE row order. They reuse the original mace, shield, grip placement, effects, and animation timing. The horn pixels fit inside the existing cells. The animated preview shows the armor in all four directions.

Rebuild the sprites and previews with `python -B tools/build_shadow_guardian_crusader_skin.py`. The build reads the outlined base body sheets loaded by the game.

## Concept art

The built-in ImageGen tool used both attached images for the material palette and the game's [Crusader idle sprites](../../modular/crusader-body-idle-4dir.png) for the character and stance.

> Design one original Shadow Guardian armor costume for the Crusader in The Last Lantern. Images 1 and 2 are inspiration only for midnight indigo plate armor and icy cyan edging. Image 3 is the existing game sprite and defines its compact proportions, southeast diagonal angle and short tabard. Design a distinctive squat fortress guard with midnight-blue plate, a closed horizontal cyan visor, short outward-swept dark steel helm horns, stepped square pauldrons and frost-blue edge inlays, and a deep indigo waistcloth with a narrow cyan stripe. Keep the small sturdy proportions and stance of the Crusader sprite. Empty hands, armor only, no mace, shield or other weapons, no trailing flame, no aura, no wings, no text or logos, no recognizable character design from the inspirations. Pixel-art clusters like a 35-pixel-tall native game sprite scaled up with nearest neighbor. Single centered full-body sprite, genuine transparent background.
