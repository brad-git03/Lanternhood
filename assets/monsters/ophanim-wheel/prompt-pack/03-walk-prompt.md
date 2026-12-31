# 03 · Walk Sheet (8 frames × 2 rows) — Ophanim Wheel (`ophanim-wheel`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `576×144` (`8` cols × `2` rows of `72×72` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/ophanim-wheel/source/turnaround.png`  
**Save output to**: `assets/monsters/ophanim-wheel/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Ophanim Wheel performing its WALK animation: 8-frame seamless locomotion cycle (8-frame hypnotic continuous gyroscope ring rotation with smooth vertical levitation).

EXACT GRID LAYOUT (8 columns x 2 rows = 576x144 pixels, 72x72 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 outer ring vertical, inner ring 0 deg -> F2 rings rotate 45 deg, slight rise -> F3 rings 90 deg, peak hover -> F4 rings 135 deg -> F5 rings 180 deg, slight dip -> F6 rings 225 deg -> F7 rings 270 deg -> F8 rings 315 deg looping seamlessly into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Ophanim Wheel (Holy Astral Temple, Floating astral artillery):
- Silhouette: iconic floating celestial Ophanim filling a 72x72 canvas: two interlocking golden temple rings studded with glowing cyan eyes orbiting a levitating astral-indigo star core, flanked by four small ivory wing-fins.
- Palette: burnished antique-gold interlocking gyroscope rings, dark bronze bevels, glowing starlight-cyan eyes studded around the rims, pulsing deep astral-indigo central orb.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
