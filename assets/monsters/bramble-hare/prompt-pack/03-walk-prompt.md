# 03 · Walk Sheet (8 frames × 2 rows) — Bramble Hare (`bramble-hare`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Attach**: `style-reference-sheet.png` + `assets/monsters/bramble-hare/source/turnaround.png`  
**Save output to**: `assets/monsters/bramble-hare/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Bramble Hare performing its WALK animation: 8-frame seamless locomotion cycle (8-frame SINGLE continuous bounding rabbit hop (one complete arc across all 8 frames, NOT two mini-hops)).

EXACT GRID LAYOUT (8 columns x 2 rows, evenly spaced cells, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 coiled crouch (all paws planted, body compressed, ears swept back) -> F2 explosive push-off (both hind legs pushing together, front paws lifting) -> F3 rising stretch (airborne 4-5px off ground, body angled forward-up) -> F4 apex hang (highest point of hop, paws neatly tucked, ears trailing) -> F5 descending reach (front paws extending down-forward toward ground) -> F6 front-paw touch-down (front paws land, hind legs swinging under) -> F7 landing squash (hind paws land beside front paws, body absorbs weight) -> F8 gather/recoil smoothly back into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Bramble Hare (Emberstead Fields, Fast hopping skirmisher):
- Silhouette: compact fierce wild hare with tall notched ears entwined in tiny dark thorns, muscular hind legs, stubby tufted tail.
- Palette: tawny field-brown fur, cream belly, dark thorny bramble vines wrapped around ears and tail, bright amber eyes.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
