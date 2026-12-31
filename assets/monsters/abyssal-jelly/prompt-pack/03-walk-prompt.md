# 03 · Walk Sheet (8 frames × 2 rows) — Abyssal Jelly (`abyssal-jelly`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `384×96` (`8` cols × `2` rows of `48×48` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/abyssal-jelly/source/turnaround.png`  
**Save output to**: `assets/monsters/abyssal-jelly/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Abyssal Jelly performing its WALK animation: 8-frame seamless locomotion cycle (8-frame rhythmic jellyfish bell-pulse swimming cycle).

EXACT GRID LAYOUT (8 columns x 2 rows = 384x96 pixels, 48x48 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 bell relaxed wide -> F2 bell begins contracting -> F3 tight contraction propulsion (body rises, tentacles trail straight) -> F4 peak glide -> F5 bell expands wide again -> F6 gentle drift downward -> F7 tentacles curl lightly -> F8 smooth pulse reset into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Abyssal Jelly (Cursed Atlantis, Floating deep-sea stinger):
- Silhouette: compact floating deep-sea jellyfish with ridged glowing umbrella bell, dark staring core eyes, and four chunky trailing pixel tentacles.
- Palette: deep abyssal-indigo dome bell, glowing bioluminescent seafoam-cyan rim and veins, pale ghost-teal stinging tentacles, dark navy outline.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
