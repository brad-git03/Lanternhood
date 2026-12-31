# 04 · Attack Sheet (8 frames × 2 rows) — Frost Yeti (`frost-yeti`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Attach**: `style-reference-sheet.png` + `assets/monsters/frost-yeti/source/turnaround.png`  
**Save output to**: `assets/monsters/frost-yeti/source/attack.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Frost Yeti performing its ATTACK animation: 8-frame crisp combat attack (raises both heavy ice-crusted fists high in windup, slams them down-forward in a crushing ground-pound on impact, rises back to hunch).

EXACT GRID LAYOUT (8 columns x 2 rows, evenly spaced cells, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 ready stance -> F2 anticipation windup -> F3 coiled peak windup -> F4 IMPACT STRIKE (fast snap forward, optional tiny 2-3px pixel-art motion smear) -> F5 follow-through -> F6 recoil -> F7 recover -> F8 return to ready stance.
IMPORTANT: Frame 4 (index 3) MUST be the clear peak hit/impact pose.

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
