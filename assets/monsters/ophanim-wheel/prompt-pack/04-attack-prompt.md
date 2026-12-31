# 04 · Attack Sheet (10 frames × 2 rows) — Ophanim Wheel (`ophanim-wheel`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `720×144` (`10` cols × `2` rows of `72×72` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/ophanim-wheel/source/turnaround.png`  
**Save output to**: `assets/monsters/ophanim-wheel/source/attack.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Ophanim Wheel performing its ATTACK animation: 10-frame crisp combat attack (rings spin tight and align vertically framing the central orb in windup (F2-F4), rings snap wide open on F5 impact as the central star orb pulses forward, rings resume steady orbit (F6-F10)).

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

CREATURE DESIGN — Ophanim Wheel (Holy Astral Temple, Floating astral artillery):
- Silhouette: iconic floating celestial Ophanim filling a 72x72 canvas: two interlocking golden temple rings studded with glowing cyan eyes orbiting a levitating astral-indigo star core, flanked by four small ivory wing-fins.
- Palette: burnished antique-gold interlocking gyroscope rings, dark bronze bevels, glowing starlight-cyan eyes studded around the rims, pulsing deep astral-indigo central orb.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
