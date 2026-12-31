# 05 · Death Sheet (8 frames × 2 rows) — Frost Yeti (`frost-yeti`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Attach**: `style-reference-sheet.png` + `assets/monsters/frost-yeti/source/turnaround.png`  
**Save output to**: `assets/monsters/frost-yeti/source/death.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Frost Yeti performing its DEATH animation: 8-frame defeat/collapse sequence (staggers back clutching chest, drops to knees, collapses face-down into a snowy heap).

EXACT GRID LAYOUT (8 columns x 2 rows, evenly spaced cells, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 hit recoil -> F2 stagger back -> F3 losing balance -> F4 falling -> F5 ground impact -> F6 small settle/bounce -> F7 slackening -> F8 final resting defeated pose on the ground.
IMPORTANT: Frame 8 stays flat and still as the held corpse pose.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Frost Yeti (Frostveil Field, Slamming ice bruiser):
- Silhouette: hunched chunky chibi-yeti bruiser with broad furry shoulders, oversized heavy ice-crusted fists, short curved horns, and sturdy stomping feet.
- Palette: shaggy frost-white and cool gray-blue fur, pale ice-blue horned brow and fists, dark slate face, fierce glowing cyan eyes.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
