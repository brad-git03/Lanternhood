# 05 · Death Sheet (8 frames × 2 rows) — Seraph Lancer (`seraph-lancer`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `576×144` (`8` cols × `2` rows of `72×72` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/seraph-lancer/source/turnaround.png`  
**Save output to**: `assets/monsters/seraph-lancer/source/death.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Seraph Lancer performing its DEATH animation: 8-frame defeat/collapse sequence (staggers back dropping halberd to the side, wings droop limp, falls to one knee and collapses forward onto the marble).

EXACT GRID LAYOUT (8 columns x 2 rows = 576x144 pixels, 72x72 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 hit recoil -> F2 stagger back -> F3 losing balance -> F4 falling -> F5 ground impact -> F6 small settle/bounce -> F7 slackening -> F8 final resting defeated pose on the ground.
IMPORTANT: Final frame (Frame 8) stays flat and still as the held corpse pose.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Seraph Lancer (Holy Astral Temple, Elite winged melee piercer):
- Silhouette: tall armored winged temple knight filling a 72x72 canvas: plumed celestial helm, folded ivory wings behind broad gold pauldrons, gripping a long gilded astral halberd.
- Palette: ivory-marble plate armor, tarnished antique-gold trim and plumed helm, warm cream feathered wings, deep astral-indigo tabard, glowing starlight-cyan halberd tip.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
