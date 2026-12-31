# 04 · Attack Sheet (8 frames × 2 rows) — Gilded Hound (`gilded-hound`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `384×96` (`8` cols × `2` rows of `48×48` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/gilded-hound/source/turnaround.png`  
**Save output to**: `assets/monsters/gilded-hound/source/attack.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Gilded Hound performing its ATTACK animation: 8-frame crisp combat attack (crouches low in windup, springs forward in a snappy gilded jaw-bite lunge on F4 impact, recoils cleanly to ready stance).

EXACT GRID LAYOUT (8 columns x 2 rows = 384x96 pixels, 48x48 per cell, evenly spaced, NO borders or grid lines):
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

CREATURE DESIGN — Gilded Hound (Holy Astral Temple, Fast melee chaser):
- Silhouette: sleek sculpted marble-and-gold temple guardian hound with pointed sculpted ears, floating golden halo-collar, and crisp dark joints.
- Palette: carved alabaster-marble fur-plates, tarnished antique-gold mane collar and paw guards, glowing astral-cyan etched rune stripes, bright cyan eyes.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
