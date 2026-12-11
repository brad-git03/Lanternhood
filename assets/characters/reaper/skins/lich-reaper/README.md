# Lich Reaper

A clothing skin for the Reaper with a plum cowl, violet crest and ragged hems, and pale bone-colored trim.

The `modular/` folder contains 14 transparent replacement sheets, one body and one cuff sheet for each of the Reaper’s seven clips. Use the original animation manifest, frame timings, anchors, equipment sheets, and effects in the Reaper’s `modular/` folder. The skin uses the same 88 × 88 cells and SE, SW, NW, NE row order. Layer the original hand-scythe sheet over the matching Lich Reaper cuff sheet for the equipped pose.

The animation preview runs through all seven clips. The upper row shows the weaponless body and the lower row shows the costume with the default scythe. Each row shows the four original facings in order.

Rebuild the sprite sheets and previews with `python -B tools/build_lich_reaper_skin.py`.

## Concept art

The built-in ImageGen tool generated the concept using the attached lich illustration and the original Reaper preview. The sprite sheets use the existing animation pixels as their base.

> Create one original Lich Reaper pixel-art costume concept for The Last Lantern. First image is thematic inspiration only (violet fire, angular bone trim, black plum fabric). Second image is the game's original Reaper sprite guide. Show the same game's compact chibi proportions in one large crisp southeast isometric standing pose, in the spirit of a 36-pixel-tall sprite scaled up with nearest-neighbor. Clothing only: a deep plum cowl with a short pointed violet crest, pale lavender bone-like edging on angular shoulder armor and a rib-shaped embroidered clasp, dark layered plum robes with ragged luminous violet hems. Purple light should feel like dye or embroidery with flat clusters. Keep the open hood and eyes, forearm wraps, boots and pose of the game sprite. Empty hands, no scythe, no floating objects, no weapon, no text, no ground or shadow. Center a full-body silhouette on transparent background with hard square pixels, limited palette, strong readability at 36 pixels tall.
