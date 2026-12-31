# 03 · Walk Sheet (8 frames × 2 rows) — Seraph Lancer (`seraph-lancer`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `576×144` (`8` cols × `2` rows of `72×72` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/seraph-lancer/source/turnaround.png`  
**Save output to**: `assets/monsters/seraph-lancer/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Seraph Lancer performing its WALK animation: 8-frame seamless locomotion cycle (8-frame disciplined armored sentinel march with folded wings shifting gently).

EXACT GRID LAYOUT (8 columns x 2 rows = 576x144 pixels, 72x72 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 right armored boot contact -> F2 stately settle -> F3 left leg strides forward, halberd shifts -> F4 gentle rise -> F5 left armored boot contact -> F6 stately settle -> F7 right leg strides forward -> F8 smooth march loop into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Seraph Lancer (Holy Astral Temple, Elite winged melee piercer):
- Silhouette: tall armored winged temple knight filling a 72x72 canvas: plumed celestial helm, folded ivory wings behind broad gold pauldrons, gripping a long gilded astral halberd.
- Palette: ivory-marble plate armor, tarnished antique-gold trim and plumed helm, warm cream feathered wings, deep astral-indigo tabard, glowing starlight-cyan halberd tip.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
