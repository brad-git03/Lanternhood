# 03 · Walk Sheet (8 frames × 2 rows) — Astral Acolyte (`astral-acolyte`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `384×96` (`8` cols × `2` rows of `48×48` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/astral-acolyte/source/turnaround.png`  
**Save output to**: `assets/monsters/astral-acolyte/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Astral Acolyte performing its WALK animation: 8-frame seamless locomotion cycle (8-frame measured robed temple stride with subtle hem sway and staff bob).

EXACT GRID LAYOUT (8 columns x 2 rows = 384x96 pixels, 48x48 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 right step contact -> F2 slight robe settle -> F3 left foot passing under hem -> F4 gentle rise -> F5 left step contact -> F6 slight robe settle -> F7 right foot passing under hem -> F8 gentle rise looping smoothly into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Astral Acolyte (Holy Astral Temple, Ranged temple caster):
- Silhouette: compact hooded temple sentinel in ivory-and-indigo robes wearing a smooth golden mask and gripping a star-ringed astrolabe staff.
- Palette: warm ivory ceremonial robes, deep astral-indigo hood lining and stole, tarnished gold sun-mask visor and astrolabe staff, glowing starlight-cyan orb.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
