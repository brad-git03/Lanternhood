# 04 · Attack Sheet (10 frames × 2 rows) — Sanctum Bulwark (`sanctum-bulwark`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `960×192` (`10` cols × `2` rows of `96×96` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/sanctum-bulwark/source/turnaround.png`  
**Save output to**: `assets/monsters/sanctum-bulwark/source/attack.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Sanctum Bulwark performing its ATTACK animation: 10-frame crisp combat attack (braces massive tower shield while hoisting heavy gilded warhammer high behind right shoulder (F2-F4), crashes the warhammer straight down-forward on F5 impact with full armored weight, holds impact and heaves hammer back up (F6-F10)).

EXACT GRID LAYOUT (10 columns x 2 rows = 960x192 pixels, 96x96 per cell, evenly spaced, NO borders or grid lines):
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

CREATURE DESIGN — Sanctum Bulwark (Holy Astral Temple, Heavy temple mini-boss brute):
- Silhouette: towering broad-shouldered temple colossus knight filling a 96x96 canvas: arched cathedral-style pauldrons, massive marble-and-gold tower shield on left arm, heavy gilded warhammer in right gauntlet.
- Palette: carved alabaster-marble colossus plate, heavy tarnished-gold cathedral trim, deep astral-indigo tabard, glowing starlight-cyan visor slit and hammer core.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
