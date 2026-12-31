# 04 · Attack Sheet (10 frames × 2 rows) — Nautilus Dreadnought (`nautilus-dreadnought`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `720×144` (`10` cols × `2` rows of `72×72` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/nautilus-dreadnought/source/turnaround.png`  
**Save output to**: `assets/monsters/nautilus-dreadnought/source/attack.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Nautilus Dreadnought performing its ATTACK animation: 10-frame crisp combat attack (tilts spiral shell back curling tentacles tight around mouth in windup (F2-F4), snaps shell forward whipping tentacles wide on F5 impact in a pressurized lunge, settles back to hover (F6-F10)).

EXACT GRID LAYOUT (10 columns x 2 rows = 720x144 pixels, 72x72 per cell, evenly spaced, NO borders or grid lines):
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

CREATURE DESIGN — Nautilus Dreadnought (Cursed Atlantis, Floating armored artillery):
- Silhouette: giant levitating ancient spiral nautilus shell filling a 72x72 canvas: bronze-banded ribbed shell, glowing cyan eyes peering from the dark opening, cluster of whipping deep-sea tentacles.
- Palette: weathered ivory-ochre spiral nautilus shell, corroded verdigris-bronze armor bands, deep abyssal-teal tentacles, glowing seafoam-cyan eyes inside shell opening.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
