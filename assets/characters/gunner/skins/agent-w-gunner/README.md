# Agent-W Gunner

An original clothing skin with a brass-edged charcoal tricorn, steel-gray shoulder details, and a scarlet coat panel.

The `modular/` folder contains one transparent body sheet for each of the seven clips in the original [animation manifest](../../modular/animation-and-equipment.json). The sheets use the original 64 × 56 cells, SE, SW, NW, NE row order, and ground anchor at (32, 49). They reuse the original animation timing, carbine layer, grip data, and effects. The animated preview shows the outfit in all four directions.

Rebuild the sheets and previews with `python -B tools/build_agent_w_gunner_skin.py`. The build uses the outlined base body sheets loaded by the game.

## Concept art

The built-in ImageGen tool used the attached palette reference and the game's [Gunner idle sprites](../../modular/gunner-body-idle-4dir.png).

> Design Agent-W, an original clothing skin for The Last Lantern's Gunner. Reference 1 is only for charcoal and slate fabric, fine antique-gold piping, and a little scarlet. Reference 2 defines the original game character's small isometric southeast-facing pose, short tricorn hat, short split coat, and silhouette. Invent a distinct fantasy field agent outfit with a charcoal tricorn with brass piping, a charcoal split-tail field coat with steel-gray shoulder facing, a scarlet inner lapel and one scarlet cloth panel on the side, a fine brass seam, and dark practical trousers and boots. Preserve the game's face, stance, and hands. Clean pixel-cluster art with hard square pixels at about 36 native pixels tall, enlarged nearest-neighbor, centered full-body. Genuinely transparent background. Clothing only, empty hands, no gun, no tech hardware, no existing character identity, no modern logos, no text, no aura, no shadow.
