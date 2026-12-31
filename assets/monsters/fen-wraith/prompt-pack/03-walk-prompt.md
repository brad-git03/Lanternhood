# 03 · Walk Sheet (8 frames × 2 rows) — Fen Wraith (`fen-wraith`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Attach**: `style-reference-sheet.png` + `assets/monsters/fen-wraith/source/turnaround.png`  
**Save output to**: `assets/monsters/fen-wraith/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Fen Wraith performing its WALK animation: 8-frame seamless locomotion cycle (8-frame eerie hovering glide with gentle vertical float and billowing tattered hem).

EXACT GRID LAYOUT (8 columns x 2 rows, evenly spaced cells, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 floating neutral (hem trailing) -> F2 gentle rise, tattered hem ripples left -> F3 peak hover, wisps curl -> F4 forward lean glide -> F5 slight dip, hem ripples right -> F6 low float -> F7 gentle lift, wisps gather -> F8 smooth hover reset into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Fen Wraith (Mirewood Fen, Floating mist caster):
- Silhouette: hunched floating swamp spirit draped in tattered moss-fringed rags with wispy spectral tail hovering above the bog.
- Palette: tattered peat-gray moss cloak, pale sickly seafoam spectral wisps, dark hood cavity, two eerie mint-green glowing eyes.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
