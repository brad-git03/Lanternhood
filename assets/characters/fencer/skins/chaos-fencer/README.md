# Chaos Fencer

A Fencer cosmetic with swept silver hair, gunmetal armor, a violet belt and a rust-red half cape.

The `modular/` folder holds 18 body and cuff sheets for the nine clips in the [original animation manifest](../../modular/animation-and-equipment.json). Use the original 96 × 96 cells, ground anchor at (48, 70), SE, SW, NW, NE order, timings, rapier layers and effects. The preview shows the body above the equipped pose.

Rebuild the sheets and previews with `python -B tools/build_chaos_fencer_skin.py`.

## Concept art

The built-in ImageGen tool used the supplied illustration as a material reference and the [Fencer preview](../../fencer-preview.png) as the pose and character reference.

> Create one original Chaos Fencer costume concept for The Last Lantern. Image 1 is a palette and material reference only: ash-silver hair, weathered gunmetal, rust-red flowing cloth. Image 2 defines the project's Fencer, compact chibi build, side-swept short hair, existing face and southeast diagonal stance. Design a weathered fantasy duelist with swept ash-silver hair, a fitted slate doublet, one bright steel shoulder pauldron, charcoal gloves, steel greaves and a short torn rust-red half cape with a muted violet belt. The silhouette should stay compact and readable at 35 game pixels. Preserve the original game's face and proportions. Centered full body, empty hands, crisp square pixel clusters enlarged nearest neighbor. Transparent backdrop. No weapons, no floor, no floating ribbons, no magic, no text, no copied character identity or costume geometry.
