# 03 · Walk Sheet (8 frames × 2 rows) — Censer Wisp (`censer-wisp`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `384×96` (`8` cols × `2` rows of `48×48` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/censer-wisp/source/turnaround.png`  
**Save output to**: `assets/monsters/censer-wisp/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Censer Wisp performing its WALK animation: 8-frame seamless locomotion cycle (8-frame rhythmic floating pendulum glide with gentle vertical bob and trailing chains).

EXACT GRID LAYOUT (8 columns x 2 rows = 384x96 pixels, 48x48 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 centered hover, chains trailing -> F2 gentle rise, body tilts slightly forward -> F3 peak hover, chains sweep back -> F4 smooth forward glide -> F5 slight dip, chains swing under -> F6 low float -> F7 gentle lift -> F8 smooth hover reset into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Censer Wisp (Holy Astral Temple, Hovering astral caster):
- Silhouette: ornate floating temple incense censer hovering in mid-air with spiked golden crown lid, short dangling bronze chains, and a pulsing astral-indigo star core inside.
- Palette: tarnished antique-gold filigree lantern-censer, deep astral-indigo inner fire core, pale starlight-cyan flame rim, dark bronze hanging chains.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
