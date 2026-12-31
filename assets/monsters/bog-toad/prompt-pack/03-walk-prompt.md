# 03 · Walk Sheet (8 frames × 2 rows) — Bog Toad (`bog-toad`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Attach**: `style-reference-sheet.png` + `assets/monsters/bog-toad/source/turnaround.png`  
**Save output to**: `assets/monsters/bog-toad/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Bog Toad performing its WALK animation: 8-frame seamless locomotion cycle (8-frame SINGLE continuous heavy swamp hop (one complete arc across all 8 frames, NOT two mini-hops)).

EXACT GRID LAYOUT (8 columns x 2 rows, evenly spaced cells, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 deep squat/compress (feet planted, throat puffed) -> F2 hind-leg push-off launch -> F3 rising arc (airborne 4px, hind legs trailing together) -> F4 apex hang (body level, feet neatly tucked) -> F5 descending reach (front feet extending down) -> F6 front-feet touch-down -> F7 heavy belly/landing squash (hind feet land) -> F8 settle smoothly back into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Bog Toad (Mirewood Fen, Leaping tongue striker):
- Silhouette: chunky warty swamp toad with wide flat jaw, puffed throat sac, and strong webbed hind legs.
- Palette: murky swamp-green warty skin, muddy brown spots, pale yellow bloated throat sac, dull gold eyes, dark webbed feet.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
