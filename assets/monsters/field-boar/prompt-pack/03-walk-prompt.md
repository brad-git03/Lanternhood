# 03 · Walk Sheet (8 frames × 2 rows) — Field Boar (`field-boar`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Attach**: `style-reference-sheet.png` + `assets/monsters/field-boar/source/turnaround.png`  
**Save output to**: `assets/monsters/field-boar/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Field Boar performing its WALK animation: 8-frame seamless locomotion cycle (crisp 8-frame quadruped trot with alternating front/rear hoof contacts, slight head bob and ear flick).

EXACT GRID LAYOUT (8 columns x 2 rows, evenly spaced cells, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 right contact -> F2 down/squash -> F3 passing -> F4 up/push -> F5 left contact -> F6 down/squash -> F7 passing -> F8 up/push (loops seamlessly to F1).
IMPORTANT: Keep stride centered in each cell (in-place walk cycle, no horizontal drift across cells).

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Field Boar (Emberstead Fields, Charging melee beast):
- Silhouette: compact stocky wild boar in chibi-isometric proportions, curved ivory tusks, bristled spine crest, small fierce amber eyes, sturdy trotting hooves.
- Palette: warm mud-brown bristled hide, dusty ochre tusks, dark espresso hooves and back ridge, subtle moss flecks on shoulders.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
