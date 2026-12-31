# 03 · Walk Sheet (8 frames × 2 rows) — Trench Angler (`trench-angler`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `384×96` (`8` cols × `2` rows of `48×48` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/trench-angler/source/turnaround.png`  
**Save output to**: `assets/monsters/trench-angler/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Trench Angler performing its WALK animation: 8-frame seamless locomotion cycle (8-frame sinuous tail-fin swimming cycle with bobbing golden brow lantern).

EXACT GRID LAYOUT (8 columns x 2 rows = 384x96 pixels, 48x48 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 tail sweeps left, body level -> F2 tail pushes center, slight rise -> F3 tail sweeps right, lantern bobs -> F4 forward swim glide -> F5 tail sweeps left again, slight dip -> F6 tail pushes center -> F7 tail sweeps right -> F8 smooth swim loop into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Trench Angler (Cursed Atlantis, Swimming ambush chaser):
- Silhouette: compact snarling deep-sea anglerfish hovering/swimming mid-air with wide fanged underbite jaw, jagged fins, and a bright golden lantern-lure dangling over its brow.
- Palette: dark abyssal slate-blue hide, pale bone needle fangs, tattered teal dorsal fins, glowing golden-amber angler lantern bulb on curved stalk.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
