# 05 · Attack Sheet (10 frames × 2 rows) — Skarr, the Glacial Monarch (`skarr`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `1800×360` (`10` cols × `2` rows of `180×180` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/skarr/source/turnaround.png`  
**Save output to**: `assets/monsters/skarr/source/attack.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Skarr, the Glacial Monarch performing its ATTACK animation: 10-frame crisp combat attack (draws massive glacial greataxe wide back in commanding windup, then unleashes a devastating downward-sweeping cleave on F5 impact, following through into warlord guard).

EXACT GRID LAYOUT (10 columns x 2 rows = 1800x360 pixels, 180x180 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 10 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 10 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 10):
F1 ready stance -> F2 anticipation windup -> F3 deep windup -> F4 coiled apex windup -> F5 IMPACT STRIKE (heavy snap forward, optional crisp pixel-art motion smear) -> F6 heavy follow-through -> F7 hold follow-through -> F8 recoil -> F9 recover -> F10 return to ready stance.
IMPORTANT: Frame 5 (index 4) MUST be the clear peak hit/impact pose.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Skarr, the Glacial Monarch (Wild Bosses, Frost Boss · Armored Glacial Warlord):
- Silhouette: towering armored ice-king colossus filling a 180x180 pixel canvas: jagged glacier-spiked crown and shoulders, heavy frost-iron gauntlets gripping a massive glacial greataxe, tattered frost-rimmed mantle.
- Palette: dark frost-forged iron plate armor, jagged glacial-cyan ice pauldrons and crown spikes, tattered navy winter war-cloak, glowing ice-white visor eyes, massive crystalline frost greataxe/maul, crisp 1px dark ink outline.

BOSS SCALE & PIXEL DENSITY:
- Native cell size: 180x180 pixels per frame (matching this boss's monumental in-game scale).
- Keep the EXACT same crisp 1px dark outline and clean pixel-art cluster shading as style-reference-sheet.png (do NOT make it painterly or blurry).

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
