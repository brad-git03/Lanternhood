# 03 · Walk Sheet (8 frames × 2 rows) — Vaelthorn, the Antlered Gloam (`vaelthorn`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `1152×288` (`8` cols × `2` rows of `144×144` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/vaelthorn/source/turnaround.png`  
**Save output to**: `assets/monsters/vaelthorn/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Vaelthorn, the Antlered Gloam performing its WALK animation: 8-frame seamless locomotion cycle (8-frame ominous heavy stalking stride with towering antlers swaying steadily).

EXACT GRID LAYOUT (8 columns x 2 rows = 1152x288 pixels, 144x144 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 right root-hoof heavy plant -> F2 towering body settles low -> F3 left leg lifts and swings through -> F4 rising heavy shift -> F5 left root-hoof heavy plant -> F6 towering body settles low -> F7 right leg lifts and swings through -> F8 smooth stalking reset into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Vaelthorn, the Antlered Gloam (Wild Bosses, Forest Boss · Cursed Antlered Forest Sovereign):
- Silhouette: imposing towering cursed woodland stag-treant boss filling a 144x144 pixel canvas: hulking hunched root-and-bark torso, massive branching thorny antlers, hanging moss cloak, glowing amber-pyre heart, long clawed wooden arms.
- Palette: gnarled charcoal-bark hide, weathered bone-ivory crown antlers, smoldering amber-gold hollow eyes and chest core, tattered dark forest-moss mantle, crisp 1px dark ink outline.

BOSS SCALE & PIXEL DENSITY:
- Native cell size: 144x144 pixels per frame (matching this boss's monumental in-game scale).
- Keep the EXACT same crisp 1px dark outline and clean pixel-art cluster shading as style-reference-sheet.png (do NOT make it painterly or blurry).

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
