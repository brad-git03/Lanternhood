# 03 · Walk Sheet (8 frames × 2 rows) — Trench Colossus (`trench-colossus`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `768×192` (`8` cols × `2` rows of `96×96` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/trench-colossus/source/turnaround.png`  
**Save output to**: `assets/monsters/trench-colossus/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Trench Colossus performing its WALK animation: 8-frame seamless locomotion cycle (8-frame colossal seafloor-shaking stomp (footfalls on F1 and F5) dragging the heavy iron anchor).

EXACT GRID LAYOUT (8 columns x 2 rows = 768x192 pixels, 96x96 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 right heavy bronze boot stomp -> F2 colossal weight settle -> F3 left leg heaves forward, anchor swings -> F4 lumbering rise -> F5 left heavy bronze boot stomp -> F6 colossal weight settle -> F7 right leg heaves forward -> F8 smooth shift into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Trench Colossus (Cursed Atlantis, Heavy sunken anchor brute):
- Silhouette: hulking broad-shouldered Atlantean bronze diving-golem filling a 96x96 canvas: domed caged porthole helm with glowing cyan core, barnacle-crusted pauldrons, dragging a massive corroded iron ship-anchor in its right gauntlet.
- Palette: heavy corroded verdigris-bronze diving-golem plate, chalky barnacle-crusted shoulders, rusted dark-iron ship anchor, glowing seafoam-cyan porthole visor.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
