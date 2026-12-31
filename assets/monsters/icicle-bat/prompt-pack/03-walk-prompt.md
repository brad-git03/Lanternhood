# 03 · Walk Sheet (8 frames × 2 rows) — Icicle Bat (`icicle-bat`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Attach**: `style-reference-sheet.png` + `assets/monsters/icicle-bat/source/turnaround.png`  
**Save output to**: `assets/monsters/icicle-bat/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Icicle Bat performing its WALK animation: 8-frame seamless locomotion cycle (8-frame crisp single wingbeat flight cycle matching Earthliar flight clarity).

EXACT GRID LAYOUT (8 columns x 2 rows, evenly spaced cells, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 wings raised high (body slightly low) -> F2 crisp downstroke start -> F3 wings sweeping wide (body rising) -> F4 full down-forward stroke (body at peak) -> F5 wings tuck inward to recover -> F6 wings lifting back up -> F7 wings nearly raised (body dipping slightly) -> F8 top of upstroke looping smoothly into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Icicle Bat (Frostveil Field, Flying frost diver):
- Silhouette: winged frost bat matching Earthliar silhouette clarity, jagged icicle wing tips and pointed tufted ears.
- Palette: slate-blue fur, pale ice-cyan crystalline wing edges, frosty white ear tufts, bright cyan eyes, dark frost-navy outline.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
