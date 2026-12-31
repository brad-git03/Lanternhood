# 03 · Walk Sheet (8 frames × 2 rows) — Cactus Golem (`cactus-golem`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Attach**: `style-reference-sheet.png` + `assets/monsters/cactus-golem/source/turnaround.png`  
**Save output to**: `assets/monsters/cactus-golem/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Cactus Golem performing its WALK animation: 8-frame seamless locomotion cycle (8-frame heavy stomping bipedal march with slight side-to-side sway).

EXACT GRID LAYOUT (8 columns x 2 rows, evenly spaced cells, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 right foot stomp contact -> F2 heavy down/squash -> F3 left leg swings through -> F4 rise/shift -> F5 left foot stomp contact -> F6 heavy down/squash -> F7 right leg swings through -> F8 rise/shift looping smoothly into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Cactus Golem (Sunscar Steppe, Spiky armored bruiser):
- Silhouette: chunky bipedal saguaro-cactus golem with thick spiny arms, stubby root-feet, and a small red desert bloom atop its head.
- Palette: dusty sage-green ribbed cactus flesh, pale ivory needle clusters, terracotta-red desert flower on crown, glowing yellow eyes.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
