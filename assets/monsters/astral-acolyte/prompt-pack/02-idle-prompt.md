# 02 · Idle Sheet (6 frames × 2 rows) — Astral Acolyte (`astral-acolyte`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `288×96` (`6` cols × `2` rows of `48×48` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/astral-acolyte/source/turnaround.png`  
**Save output to**: `assets/monsters/astral-acolyte/source/idle.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Astral Acolyte performing its IDLE animation: 6-frame seamless breathing/idle loop.

EXACT GRID LAYOUT (6 columns x 2 rows = 288x96 pixels, 48x48 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 6 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 6 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 6):
Frames 1-6: subtle breathing/weight shift (F1 neutral -> F2-F3 slight inhale/rise -> F4 peak -> F5-F6 settle back to neutral, loops seamlessly to F1).
IMPORTANT: Subtle pixel-crisp motion only; feet/body anchor stays locked in place.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Astral Acolyte (Holy Astral Temple, Ranged temple caster):
- Silhouette: compact hooded temple sentinel in ivory-and-indigo robes wearing a smooth golden mask and gripping a star-ringed astrolabe staff.
- Palette: warm ivory ceremonial robes, deep astral-indigo hood lining and stole, tarnished gold sun-mask visor and astrolabe staff, glowing starlight-cyan orb.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
