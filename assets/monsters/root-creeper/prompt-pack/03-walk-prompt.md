# 03 · Walk Sheet (8 frames × 2 rows) — Root Creeper (`root-creeper`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Attach**: `style-reference-sheet.png` + `assets/monsters/root-creeper/source/turnaround.png`  
**Save output to**: `assets/monsters/root-creeper/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Root Creeper performing its WALK animation: 8-frame seamless locomotion cycle (8-frame heavy creeping root-crawl with alternating tangled root-tendrils).

EXACT GRID LAYOUT (8 columns x 2 rows, evenly spaced cells, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 front-right & back-left root-legs planted -> F2 body pulls forward low -> F3 front-left & back-right roots reach out -> F4 mid-shift -> F5 front-left & back-right roots planted -> F6 body pulls forward low -> F7 front-right & back-left roots reach out -> F8 smooth shift back into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Root Creeper (Gloamroot Forest, Ambush vine-stalker):
- Silhouette: hunched tangled root-creature with four gnarled root-legs, mossy hunched back, glowing sap eyes peering under a woody brow.
- Palette: dark twisted bark-brown roots, damp forest-moss patches, pale bioluminescent sap eyes, thorny dark vines.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
