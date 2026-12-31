# 03 · Walk Sheet (8 frames × 2 rows) — Basilisk (`two-headed-serpent`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `768×192` (`8` cols × `2` rows of `96×96` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/two-headed-serpent/source/turnaround.png`  
**Save output to**: `assets/monsters/two-headed-serpent/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Basilisk performing its WALK animation: 8-frame seamless locomotion cycle (8-frame heavy regal S-curve serpent slither with twin heads swaying smoothly in counterbalance).

EXACT GRID LAYOUT (8 columns x 2 rows = 768x192 pixels, 96x96 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 S-curve coil pushes right, heads sway left -> F2 wave travels down heavy body -> F3 mid-coil sweeps -> F4 tail gathers -> F5 reverse S-curve pushes left, heads sway right -> F6 wave travels down body -> F7 mid-coil sweeps -> F8 smooth slither loop into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Basilisk (Wild Bosses, Field Boss · Dual-Headed Fire/Ice Serpent):
- Silhouette: towering coiled two-headed fantasy basilisk boss filling a 96x96 pixel canvas: twin sinuous horned serpent necks rising from a heavy armored coiled tail — one head crowned with jagged ember spines, the other with crystalline frost horns.
- Palette: deep obsidian-slate scales, molten ember-orange left crest & fangs, glacial ice-cyan right crest & fangs, pale ash underbelly, crisp 1px dark ink outline.

BOSS SCALE & PIXEL DENSITY:
- Native cell size: 96x96 pixels per frame (matching this boss's monumental in-game scale).
- Keep the EXACT same crisp 1px dark outline and clean pixel-art cluster shading as style-reference-sheet.png (do NOT make it painterly or blurry).

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
